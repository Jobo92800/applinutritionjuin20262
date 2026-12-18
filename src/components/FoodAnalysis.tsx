import React, { useState, useRef } from 'react';
import {
  Camera, Upload, Zap,
  Flame, Beef, Wheat, Droplets, AlertCircle,
  Image, X
} from 'lucide-react';
import { supabase } from '../lib/supabase';

interface FoodItem {
  name: string;
  portionGrams: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

interface AnalysisResult {
  mealName: string;
  foods: FoodItem[];
  totalCalories: number;
  totalProtein: number;
  totalCarbs: number;
  totalFat: number;
  /*
    L'analyse a-t-elle LU une étiquette, ou deviné à l'œil ?

    C'est la différence entre « 94 kcal, c'est écrit sur le pot » et « environ
    94 kcal, à vue de nez ». Les deux s'affichent avec les mêmes chiffres et
    la même assurance ; sans le dire, la cliente ne peut pas savoir lequel des
    deux elle regarde.
  */
  etiquetteLue?: boolean;
  notes?: string;
}

/*
  PLUS D'HISTORIQUE, PLUS DE TYPE `SavedAnalysis`, PLUS D'ONGLETS.

  Décision de Jonathan, le 18 décembre 2026 : « outil à usage unique, on
  verra pour améliorer plus tard une fois qu'elle sera en ligne et testée
  par les utilisateurs ».

  Ce n'est pas une coupe par défaut, c'est la bonne forme pour l'usage réel :
  une cliente devant un rayon pose une question et veut la réponse. Une
  question posée devant un rayon n'a pas besoin de survivre à sa réponse.

  Et l'historique n'a JAMAIS fonctionné : la table `food_analyses` n'a jamais
  été créée dans ce projet Supabase, sa migration n'a jamais été passée. On
  ne retire donc rien à personne — il n'y avait aucun utilisateur à décevoir,
  et aucune photo n'a jamais été stockée.

  Si le besoin d'un suivi apparaît à l'usage, il reviendra avec ce que les
  clientes en auront dit, et non avec ce qu'on aura supposé.
*/

export default function FoodAnalysis() {
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  /*
    Ce qu'il lui reste aujourd'hui. Null tant qu'elle n'a rien analysé : la
    cliente ne peut pas lire le compteur elle-même (la table n'a aucune
    politique de lecture, c'est ce qui l'empêche de se redonner des scans),
    donc c'est la fonction qui le lui dit dans sa réponse.
  */
  const [restants, setRestants] = useState<number | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);


  const handleFileSelect = (file: File) => {
    setImageFile(file);
    setResult(null);
    setError(null);
    const reader = new FileReader();
    reader.onload = (e) => setImagePreview(e.target?.result as string);
    reader.readAsDataURL(file);
  };

  /*
    RÉDUIRE LA PHOTO AVANT DE L'ENVOYER.

    C'est le seul levier de coût qui ne repose sur aucun pari. OpenAI découpe
    l'image en tuiles facturées une à une : une photo d'iPhone de 12 Mpx en
    produit une quantité, la même scène en 1024 px en produit une poignée.
    Changer de modèle, non : les mesures de 2026 montrent que les modèles
    « mini » facturent les images avec un multiplicateur de jetons bien plus
    élevé, et qu'une même photo peut y coûter PLUS cher.

    1024 px, et pas moins : il faut pouvoir lire une étiquette au dos d'un
    paquet. C'est tout l'intérêt du scan au magasin.
  */
  const reduire = (fichier: File, cote = 1024): Promise<{ base64: string; mimeType: string }> =>
    new Promise((resoudre, rejeter) => {
      const url = URL.createObjectURL(fichier);
      /* `document.createElement` et non `new Image()` : ce fichier importe
         déjà une icône nommée `Image`, qui prendrait le pas sur celle du
         navigateur. */
      const img = document.createElement('img');
      img.onload = () => {
        URL.revokeObjectURL(url);
        const facteur = Math.min(1, cote / Math.max(img.width, img.height));
        const l = Math.round(img.width * facteur);
        const h = Math.round(img.height * facteur);
        const toile = document.createElement('canvas');
        toile.width = l; toile.height = h;
        const ctx = toile.getContext('2d');
        if (!ctx) { rejeter(new Error('canvas indisponible')); return; }
        ctx.drawImage(img, 0, 0, l, h);
        const donnees = toile.toDataURL('image/jpeg', 0.82);
        resoudre({ base64: donnees.split(',')[1], mimeType: 'image/jpeg' });
      };
      img.onerror = () => { URL.revokeObjectURL(url); rejeter(new Error('image illisible')); };
      img.src = url;
    });

  const handleAnalyze = async () => {
    if (!imageFile || !imagePreview) return;
    setIsAnalyzing(true);
    setError(null);
    setResult(null);

    try {
      /* La photo réduite part ; l'originale ne quitte pas le téléphone. */
      const { base64, mimeType } = await reduire(imageFile);

      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const response = await fetch(`${supabaseUrl}/functions/v1/analyze-food`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ imageBase64: base64, mimeType }),
      });

      const data = await response.json();

      /*
        Les erreurs de la fonction ne sont plus des codes jetés à l'écran.
        « quota-du-jour » n'est pas une panne : c'est une règle, et elle se
        dit en français. Le compteur se met à jour même dans ce cas-là, pour
        que la cliente comprenne pourquoi le bouton ne répond plus.
      */
      if (response.status === 429) {
        setRestants(0);
        throw new Error(data.message || 'Vous avez utilisé vos analyses du jour. Elles reviennent demain.');
      }

      if (!response.ok || data.error) {
        const messages: Record<string, string> = {
          'pas-une-cliente': 'Reconnectez-vous pour utiliser l\'analyse.',
          'jeton-absent': 'Reconnectez-vous pour utiliser l\'analyse.',
          'image-absente': 'Choisissez une photo avant de lancer l\'analyse.',
          'analyse-indisponible': 'L\'analyse est momentanément indisponible. Réessayez dans un instant.',
          'analyse-vide': 'L\'analyse n\'a rien renvoyé. Réessayez avec une photo plus nette.',
          'reponse-illisible': 'L\'analyse n\'a rien renvoyé d\'exploitable. Réessayez avec une photo plus nette.',
        };
        throw new Error(messages[data.error] || data.message || 'Erreur lors de l\'analyse');
      }

      if (typeof data.restants === 'number') setRestants(data.restants);

      // Normalisation défensive : un JSON incomplet ne doit jamais faire planter l'affichage.
      const num = (v: unknown): number => {
        const n = typeof v === 'string' ? parseFloat(v) : Number(v);
        return Number.isFinite(n) ? n : 0;
      };
      const foods: FoodItem[] = Array.isArray(data?.foods)
        ? data.foods.map((f: any) => ({
            name: typeof f?.name === 'string' && f.name.trim() ? f.name : 'Aliment',
            portionGrams: num(f?.portionGrams),
            calories: num(f?.calories),
            protein: num(f?.protein),
            carbs: num(f?.carbs),
            fat: num(f?.fat),
          }))
        : [];
      const normalized: AnalysisResult = {
        mealName: typeof data?.mealName === 'string' ? data.mealName : 'Photo analysée',
        foods,
        totalCalories: data?.totalCalories !== undefined ? num(data.totalCalories) : foods.reduce((s, f) => s + f.calories, 0),
        totalProtein: data?.totalProtein !== undefined ? num(data.totalProtein) : foods.reduce((s, f) => s + f.protein, 0),
        totalCarbs: data?.totalCarbs !== undefined ? num(data.totalCarbs) : foods.reduce((s, f) => s + f.carbs, 0),
        totalFat: data?.totalFat !== undefined ? num(data.totalFat) : foods.reduce((s, f) => s + f.fat, 0),
        etiquetteLue: data?.etiquetteLue === true,
        notes: typeof data?.notes === 'string' ? data.notes : undefined,
      };
      setResult(normalized);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue');
    } finally {
      setIsAnalyzing(false);
    }
  };


  const reset = () => {
    setImageFile(null);
    setImagePreview(null);
    setResult(null);
    setError(null);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="titre-1">Analyse calorique <b>par photo</b></h1>
        <p className="text-gray-500 mt-1 text-sm">
          Au magasin, au marché ou devant votre assiette : photographiez, et
          obtenez un ordre de grandeur.
        </p>
      </div>

      {/*
        LA PHRASE QUE FLORA A DEMANDÉE (§3.6).

        Une estimation affichée à la calorie près se lit comme une mesure. Ces
        chiffres sont produits par une IA qui regarde une photo : devant une
        étiquette elle lit, devant une assiette elle devine. Le dire une fois,
        au-dessus, vaut mieux que de le faire deviner.

        Elle n'est pas discrète, et c'est voulu : c'est le seul endroit de
        l'application où un chiffre affiché n'a pas été calculé à partir d'un
        aliment pesé.
      */}
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
        <p className="text-sm leading-6 text-amber-900">
          <b>C'est une estimation, pas une mesure.</b> L'analyse lit l'étiquette
          quand elle est visible ; sinon elle évalue à l'œil, et elle peut se
          tromper. Fiez-vous à l'emballage quand il y en a un, et gardez ces
          chiffres comme un ordre de grandeur — pas comme une pesée.
        </p>
        {restants !== null && (
          <p className="mt-2 text-xs font-medium text-amber-800">
            {restants === 0
              ? 'Vous avez utilisé vos analyses du jour. Elles reviennent demain.'
              : `Il vous reste ${restants} ${restants > 1 ? 'analyses' : 'analyse'} aujourd'hui.`}
          </p>
        )}
      </div>

      <div className="space-y-5">
        {/* Image upload zone */}
          {!imagePreview ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-gray-200 rounded-2xl p-12 flex flex-col items-center justify-center gap-4 cursor-pointer hover:border-green-400 hover:bg-green-50/30 transition-all group"
            >
              <div className="w-16 h-16 bg-green-100 rounded-2xl flex items-center justify-center group-hover:bg-green-200 transition-colors">
                <Image className="w-8 h-8 text-green-600" />
              </div>
              <div className="text-center">
                <p className="font-semibold text-gray-700">Importer une photo</p>
                <p className="text-sm text-gray-400 mt-1">Cliquez pour choisir depuis votre galerie</p>
              </div>
              <div className="flex gap-3">
                <button
                  onClick={(e) => { e.stopPropagation(); cameraInputRef.current?.click(); }}
                  className="flex items-center gap-2 px-4 py-2 bg-marine-700 text-white rounded-lg text-sm font-medium hover:bg-marine-800 transition-colors"
                >
                  <Camera className="w-4 h-4" />
                  Prendre une photo
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); fileInputRef.current?.click(); }}
                  className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
                >
                  <Upload className="w-4 h-4" />
                  Galerie
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
              />
            </div>
          ) : (
            <div className="rounded-2xl overflow-hidden border border-gray-200 bg-white">
              <div className="relative">
                <img
                  src={imagePreview}
                  alt="La photo à analyser"
                  className="w-full max-h-72 object-cover"
                />
                <button
                  onClick={reset}
                  className="absolute top-3 right-3 w-8 h-8 bg-black/50 hover:bg-black/70 text-white rounded-full flex items-center justify-center transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {!result && (
                <div className="p-4">
                  <button
                    onClick={handleAnalyze}
                    disabled={isAnalyzing}
                    className="w-full flex items-center justify-center gap-2 py-3 bg-marine-700 hover:bg-marine-800 disabled:bg-green-400 text-white rounded-xl font-semibold transition-colors"
                  >
                    {isAnalyzing ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        Analyse en cours...
                      </>
                    ) : (
                      <>
                        <Zap className="w-4 h-4" />
                        Analyser avec l'IA
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <p className="text-sm">{error}</p>
            </div>
          )}

          {/* Loading skeleton */}
          {isAnalyzing && (
            <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4 animate-pulse">
              <div className="h-5 bg-gray-200 rounded-lg w-2/3" />
              <div className="grid grid-cols-4 gap-3">
                {[...Array(4)].map((_, i) => (
                  <div key={i} className="h-20 bg-gray-100 rounded-xl" />
                ))}
              </div>
              <div className="space-y-3">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="h-14 bg-gray-100 rounded-xl" />
                ))}
              </div>
            </div>
          )}

          {/* Results */}
          {result && !isAnalyzing && (
            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              {/* Meal name header */}
              <div className="bg-degrade-profond px-6 py-4">
                <p className="text-green-100 text-xs font-medium uppercase tracking-wide">Ce que montre la photo</p>
                <h2 className="text-white text-xl font-bold mt-0.5">{result.mealName}</h2>
                {/*
                  D'où viennent les chiffres. « 94 kcal, c'est écrit sur le
                  pot » et « environ 94 kcal, à vue de nez » s'affichent de la
                  même façon et avec la même assurance. Sans cette ligne, la
                  cliente ne peut pas savoir lequel des deux elle regarde —
                  et c'est précisément ce qui décide si elle doit s'y fier.
                */}
                <p className="mt-1.5 text-xs text-green-100">
                  {result.etiquetteLue
                    ? '✓ Valeurs lues sur l\'étiquette du produit'
                    : '≈ Valeurs estimées à l\'œil, sans étiquette lisible'}
                </p>
              </div>

              {/* Macro totals */}
              <div className="grid grid-cols-4 gap-3 p-5 border-b border-gray-100">
                <MacroCard icon={Flame} label="Calories" value={Math.round(result.totalCalories)} unit="kcal" color="orange" />
                <MacroCard icon={Beef} label="Proteines" value={result.totalProtein} unit="g" color="red" />
                <MacroCard icon={Wheat} label="Glucides" value={result.totalCarbs} unit="g" color="amber" />
                <MacroCard icon={Droplets} label="Lipides" value={result.totalFat} unit="g" color="blue" />
              </div>

              {/* Food items */}
              <div className="p-5 space-y-3">
                <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wide">
                  Aliments identifies ({result.foods.length})
                </h3>
                {result.foods.map((food, i) => (
                  <FoodItemRow key={i} food={food} totalCalories={result.totalCalories} />
                ))}
              </div>

              {/* Notes */}
              {result.notes && (
                <div className="mx-5 mb-5 p-3 bg-blue-50 border border-blue-100 rounded-xl">
                  <p className="text-sm text-blue-700">{result.notes}</p>
                </div>
              )}

              {/* Actions */}
              <div className="px-5 pb-5 flex gap-3">
                <button
                  onClick={handleAnalyze}
                  className="flex items-center gap-2 px-4 py-2.5 border border-gray-200 text-gray-600 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors"
                >
                  <Zap className="w-4 h-4" />
                  Relancer
                </button>
                {/*
                  Il n'y a plus rien à sauvegarder : le résultat vit le temps
                  qu'elle le regarde. Le bouton « Nouvelle photo » remet
                  l'écran à zéro — c'est le seul geste qui reste.
                */}
                <button
                  onClick={reset}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold bg-marine-700 hover:bg-marine-800 text-white transition-colors"
                >
                  <Camera className="w-4 h-4" />
                  Nouvelle photo
                </button>
              </div>
            </div>
          )}
        </div>
    </div>
  );
}

function MacroCard({
  icon: Icon, label, value, unit, color,
}: {
  icon: React.ElementType; label: string; value: number; unit: string; color: string;
}) {
  const colors: Record<string, string> = {
    orange: 'bg-orange-50 text-orange-600',
    red: 'bg-red-50 text-red-600',
    amber: 'bg-amber-50 text-amber-600',
    blue: 'bg-blue-50 text-blue-600',
  };
  return (
    <div className="flex flex-col items-center gap-1.5 p-3 rounded-xl bg-gray-50">
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${colors[color]}`}>
        <Icon className="w-4 h-4" />
      </div>
      <span className="text-xs text-gray-500 font-medium">{label}</span>
      <span className="text-sm font-bold text-gray-800">
        {typeof value === 'number' ? (Number.isInteger(value) ? value : value.toFixed(1)) : value}
        <span className="text-xs font-normal text-gray-400 ml-0.5">{unit}</span>
      </span>
    </div>
  );
}

function FoodItemRow({ food, totalCalories }: { food: FoodItem; totalCalories: number }) {
  const pct = totalCalories > 0 ? Math.round((food.calories / totalCalories) * 100) : 0;
  return (
    <div className="p-3 bg-gray-50 rounded-xl">
      <div className="flex items-center justify-between mb-2">
        <div>
          <span className="font-medium text-gray-800 text-sm">{food.name}</span>
          <span className="text-xs text-gray-400 ml-2">~{food.portionGrams}g</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-bold text-orange-600">{Math.round(food.calories)} kcal</span>
          <span className="text-xs text-gray-400 bg-gray-200 rounded-full px-2 py-0.5">{pct}%</span>
        </div>
      </div>
      <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
        <div
          className="h-full bg-mab-aqua rounded-full transition-all duration-200"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="flex gap-4 mt-2 text-xs text-gray-500">
        <span><span className="font-medium text-red-600">{food.protein.toFixed(1)}g</span> prot.</span>
        <span><span className="font-medium text-amber-600">{food.carbs.toFixed(1)}g</span> gluc.</span>
        <span><span className="font-medium text-blue-600">{food.fat.toFixed(1)}g</span> lip.</span>
      </div>
    </div>
  );
}
