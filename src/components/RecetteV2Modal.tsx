/*
  Relire une recette v2, et corriger ses textes.

  Une recette v2 arrive par le script d'import : personne ne l'a tapée dans
  l'application, donc personne ne l'a encore vue. Cet écran existe pour ça —
  la relire Palier par Palier, telle qu'une cliente la verra, et vérifier que
  ce qui est en base correspond à ce que Flora a calculé.

  Ce qui se modifie ici : les textes communs aux 4 Paliers. Ce qui ne s'y
  modifie pas : les grammages, la nutrition, les filtres, le BioPortrait.
  Ceux-là viennent du classeur et y retournent — les retoucher à la main
  briserait le lien avec le calcul qui les a produits, et avec les contrôles
  que le script a passés dessus.
*/
import { useState } from 'react';
import { X, Save, AlertTriangle, ExternalLink, Lock, Upload } from 'lucide-react';
import { useData } from '../contexts/DataContext';
import { Recipe } from '../types';
import { PALIERS, Palier, CALORIES_DU_PALIER, contenuDuPalier, estVersionUnique, paliersPresents } from '../lib/palier';

interface Props {
  recipe: Recipe;
  isOpen: boolean;
  onClose: () => void;
}

/** Un bloc de lecture seule, avec la raison pour laquelle il l'est. */
function Verrou({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-gray-200 p-4">
      <h3 className="flex items-center gap-2 font-semibold text-gray-800 mb-3">
        <Lock className="w-3.5 h-3.5 text-gray-400" />
        {titre}
      </h3>
      {children}
    </section>
  );
}

function Etiquettes({ valeurs }: { valeurs?: string[] }) {
  if (!valeurs || valeurs.length === 0) return <span className="text-sm text-gray-400">—</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {valeurs.map((v) => (
        <span key={v} className="rounded-full bg-marine-50 px-2.5 py-0.5 text-xs text-marine-800">
          {v}
        </span>
      ))}
    </div>
  );
}

export default function RecetteV2Modal({ recipe, isOpen, onClose }: Props) {
  const { updateRecipe, uploadRecipeImage } = useData();
  const [palier, setPalier] = useState<Palier>(recipe.palierAffiche || 'P2');
  const [enCours, setEnCours] = useState(false);
  const [envoiImage, setEnvoiImage] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const [textes, setTextes] = useState({
    title: recipe.title || '',
    description: recipe.description || '',
    image: recipe.image || '',
    nutritionPoint: recipe.nutritionPoint || '',
    proNote: recipe.proNote || '',
  });

  if (!isOpen) return null;

  const contenu = contenuDuPalier(recipe.tiers, palier);

  /* Une seule version déclarée ? L'écran de relecture doit le dire. */
  const versionUnique = estVersionUnique(recipe.tiers);
  const n = contenu.nutrition;
  const controle = recipe.controle || {};
  const alertes = [
    ...(controle.valeurs_manquantes || []),
    ...(controle.conversions_cru_cuit_a_signaler || []).filter((x) => !/^aucune/i.test(x)),
    ...(controle.ecarts_entre_bases || []),
  ];

  const modifie =
    textes.title !== (recipe.title || '') ||
    textes.description !== (recipe.description || '') ||
    textes.image !== (recipe.image || '') ||
    textes.nutritionPoint !== (recipe.nutritionPoint || '') ||
    textes.proNote !== (recipe.proNote || '');

  const enregistrer = async () => {
    setEnCours(true);
    setErreur(null);
    try {
      await updateRecipe(recipe.id, { format: 'v2', ...textes });
      onClose();
    } catch (e: unknown) {
      setErreur(e instanceof Error ? e.message : String(e));
    } finally {
      setEnCours(false);
    }
  };

  const champ = 'w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-marine-400 focus:border-transparent';

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl max-w-5xl w-full max-h-[92vh] overflow-hidden shadow-flottante flex flex-col">

        {/* En-tête */}
        <div className="flex items-start justify-between gap-4 p-6 border-b border-gray-200">
          <div className="min-w-0">
            <p className="surtitre">
              Format v2 · {recipe.reference || 'sans référence'} · {recipe.status || 'brouillon'}
            </p>
            <h2 className="titre-2 mt-1 truncate">{recipe.title}</h2>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-colors flex-shrink-0">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 space-y-6">

          {/* ---- 1. La relecture, Palier par Palier ------------------------ */}
          <section>
            <h3 className="font-semibold text-gray-800 mb-1">Ce que voit la cliente</h3>
            <p className="text-sm text-gray-600 mb-3">
              {versionUnique
                ? 'Cette recette n\'a qu\'une version : toutes les clientes voient exactement ces quantités, quel que soit leur Palier.'
                : 'Choisissez un Palier : la recette s\'affiche exactement comme pour une cliente de ce Palier-là.'}
            </p>

            {/*
              VERSION UNIQUE : UN SEUL BOUTON, ET IL NE SE CLIQUE PAS.

              Afficher les quatre avec le même nombre de calories laisserait
              croire à Flora que la recette est déclinée alors qu'elle ne l'est
              pas. C'est l'écran de relecture : il doit montrer l'état réel de
              la recette, pas un état plausible.
            */}
            {versionUnique && (
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-4 py-2 text-sm text-gray-700">
                <span className="font-semibold">Version unique</span>
                <span className="text-xs text-gray-500">
                  {Math.round(contenuDuPalier(recipe.tiers, palier).nutrition.kcal)} kcal
                  {' · déclarée en '}
                  {paliersPresents(recipe.tiers).join(', ')}
                </span>
              </div>
            )}

            {!versionUnique && (
            <div className="flex flex-wrap gap-2 mb-4">
              {PALIERS.map((p) => {
                const kcal = Math.round(contenuDuPalier(recipe.tiers, p).nutrition.kcal);
                const actif = p === palier;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPalier(p)}
                    className={`rounded-full px-4 py-2 text-sm transition-colors border ${
                      actif
                        ? 'bg-marine-100 border-marine-250 text-marine-800 font-semibold'
                        : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    Palier {p.replace('P', '')}
                    <span className="ml-2 text-xs text-gray-500">
                      {kcal} kcal · {CALORIES_DU_PALIER[p]} kcal/j
                    </span>
                  </button>
                );
              })}
            </div>
            )}

            {/* Les 8 valeurs */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-gray-200 rounded-xl overflow-hidden border border-gray-200 mb-4">
              {([
                ['Énergie', `${Math.round(n.kcal)} kcal`],
                ['Protéines', `${n.protein.toFixed(1)} g`],
                ['Glucides', `${n.carbs.toFixed(1)} g`],
                ['dont sucres', `${n.sugars.toFixed(1)} g`],
                ['Lipides', `${n.fat.toFixed(1)} g`],
                ['dont AG saturés', `${n.saturates.toFixed(1)} g`],
                ['Fibres', `${n.fibre.toFixed(1)} g`],
                ['Sel', `${n.salt.toFixed(2)} g`],
              ] as Array<[string, string]>).map(([nom, valeur]) => (
                <div key={nom} className="bg-white px-3 py-2">
                  <p className="text-xs text-gray-500">{nom}</p>
                  <p className="font-semibold text-gray-900">{valeur}</p>
                </div>
              ))}
            </div>

            {/* Les ingrédients de ce Palier */}
            <div className="overflow-x-auto rounded-xl border border-gray-200">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">Ingrédient</th>
                    <th className="px-3 py-2 font-medium">Pesé</th>
                    <th className="px-3 py-2 font-medium">Équivalent ménager</th>
                    <th className="px-3 py-2 font-medium">Rayon</th>
                    <th className="px-3 py-2 font-medium">Ciqual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {contenu.ingredients.map((i) => (
                    <tr key={i.id}>
                      <td className="px-3 py-2 text-gray-900">
                        {i.name}
                        {i.partner && (
                          <span className="ml-2 rounded-full bg-rose-50 px-2 py-0.5 text-xs text-rose-600">
                            {i.partner.brand}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap font-medium text-gray-800">{i.grams} g</td>
                      <td className="px-3 py-2 text-gray-600">{i.household || '—'}</td>
                      <td className="px-3 py-2 text-gray-500">{i.aisle}</td>
                      <td className="px-3 py-2 text-gray-500">
                        <span className="font-mono text-xs">{i.ciqualCode}</span>
                        <span className="block text-xs text-gray-400">{i.ciqualName}</span>
                      </td>
                    </tr>
                  ))}
                  {contenu.ingredients.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-6 text-center text-gray-500">
                        Ce Palier n'a aucun ingrédient — la recette est abîmée, à réimporter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* ---- 2. Les contrôles du calcul -------------------------------- */}
          <Verrou titre="Les contrôles du calcul">
            <div className="grid md:grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs uppercase tracking-wide text-gray-500 mb-1">Écart à la cible</p>
                {controle.ecart_cible
                  ? PALIERS.map((p) => (
                      <p key={p} className="text-gray-700">
                        <span className="font-medium">{p}</span> · {controle.ecart_cible?.[p] || '—'}
                      </p>
                    ))
                  : <p className="text-gray-400">—</p>}
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-gray-500 mb-1">Contrôle Atwater</p>
                {controle.controle_atwater
                  ? PALIERS.map((p) => (
                      <p key={p} className="text-gray-700">
                        <span className="font-medium">{p}</span> · {controle.controle_atwater?.[p] || '—'}
                      </p>
                    ))
                  : <p className="text-gray-400">—</p>}
              </div>
            </div>

            {alertes.length > 0 && (
              <div className="mt-4 rounded-lg bg-marine-50 border border-marine-150 p-3">
                <p className="flex items-center gap-2 text-sm font-medium text-gray-800 mb-1">
                  <AlertTriangle className="w-4 h-4 text-marine-700" />
                  À savoir sur ce calcul
                </p>
                <ul className="list-disc pl-5 space-y-1 text-sm text-gray-700">
                  {alertes.map((a, i) => <li key={i}>{a}</li>)}
                </ul>
              </div>
            )}
          </Verrou>

          {/* ---- 3. Classement : filtres et BioPortrait --------------------- */}
          <div className="grid md:grid-cols-2 gap-4">
            <Verrou titre="Filtres">
              <dl className="space-y-2 text-sm">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-gray-500 mb-1">Exclusions</dt>
                  <dd><Etiquettes valeurs={recipe.filters?.exclusions} /></dd>
                </div>
                <div className="flex gap-6">
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-gray-500">Temps</dt>
                    <dd className="text-gray-800">{recipe.filters?.time || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-gray-500">Budget</dt>
                    <dd className="text-gray-800">{recipe.filters?.budget || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-gray-500">Batch</dt>
                    <dd className="text-gray-800">{recipe.filters?.batchCooking ? 'oui' : 'non'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-gray-500">À emporter</dt>
                    <dd className="text-gray-800">{recipe.filters?.takeAway ? 'oui' : 'non'}</dd>
                  </div>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-gray-500 mb-1">Saisons</dt>
                  <dd><Etiquettes valeurs={recipe.filters?.seasons} /></dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-gray-500 mb-1">Cuisson</dt>
                  <dd><Etiquettes valeurs={recipe.filters?.cookingModes} /></dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-gray-500 mb-1">Thèmes</dt>
                  <dd><Etiquettes valeurs={recipe.filters?.themes} /></dd>
                </div>
              </dl>
            </Verrou>

            <Verrou titre="BioPortrait">
              <dl className="space-y-2 text-sm">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-gray-500 mb-1">Terrains</dt>
                  <dd><Etiquettes valeurs={recipe.bioportrait?.terrains} /></dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-gray-500 mb-1">Profils</dt>
                  <dd><Etiquettes valeurs={recipe.bioportrait?.profils} /></dd>
                </div>
                {recipe.bioportrait?.internalNote && (
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-gray-500 mb-1">
                      Note interne — jamais affichée aux clientes
                    </dt>
                    <dd className="text-gray-700 leading-relaxed">{recipe.bioportrait.internalNote}</dd>
                  </div>
                )}
              </dl>
            </Verrou>
          </div>

          {/* ---- 4. Atouts et marques -------------------------------------- */}
          {((recipe.micronutrientHighlights?.length || 0) > 0 ||
            (recipe.partnerProducts?.length || 0) > 0) && (
            <Verrou titre="Atouts micronutritionnels et marques">
              {(recipe.micronutrientHighlights?.length || 0) > 0 && (
                <ul className="space-y-1 text-sm mb-3">
                  {recipe.micronutrientHighlights!.map((a, i) => (
                    <li key={i} className="text-gray-700">
                      <span className="font-medium">{a.nutrient}</span>
                      {a.claim && a.claim !== 'descriptif' && (
                        <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs">{a.claim}</span>
                      )}
                      {a.checkedOn && <span className="block text-xs text-gray-500">Vérifié sur : {a.checkedOn}</span>}
                    </li>
                  ))}
                </ul>
              )}
              {(recipe.partnerProducts?.length || 0) > 0 && (
                <div className="rounded-lg bg-gray-50 border border-gray-200 p-3">
                  <p className="text-xs uppercase tracking-wide text-gray-500 mb-1">
                    {recipe.partnerProducts![0]?.disclosure || 'Collaboration commerciale'}
                  </p>
                  {recipe.partnerProducts!.map((m, i) => (
                    <p key={i} className="text-sm text-gray-700">
                      <span className="font-medium">{m.brand}</span>
                      {m.promo && <span className="ml-2 text-rose-600 font-medium">{m.promo}</span>}
                    </p>
                  ))}
                </div>
              )}
            </Verrou>
          )}

          {/* ---- 5. Ce qui se modifie ici ---------------------------------- */}
          <section className="rounded-xl border border-marine-150 bg-marine-50 p-4">
            <h3 className="font-semibold text-gray-800 mb-1">Les textes</h3>
            <p className="text-sm text-gray-600 mb-4">
              Communs aux 4 Paliers, donc modifiables ici. Tout le reste vient du
              classeur : pour changer un grammage ou un filtre, corrigez le classeur
              et réimportez — la recette sera remplacée, pas dupliquée.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-sm text-gray-700 mb-1">Titre</label>
                <input
                  type="text"
                  value={textes.title}
                  onChange={(e) => setTextes({ ...textes, title: e.target.value })}
                  className={champ}
                />
              </div>
              <div>
                <label className="block text-sm text-gray-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={textes.description}
                  onChange={(e) => setTextes({ ...textes, description: e.target.value })}
                  className={champ}
                />
              </div>
              <div>
                <label className="block text-sm text-gray-700 mb-1">Image</label>
                {textes.image && (
                  <img
                    src={textes.image}
                    alt=""
                    className="w-full h-40 object-cover rounded-lg mb-2 border border-gray-200"
                  />
                )}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={textes.image}
                    onChange={(e) => setTextes({ ...textes, image: e.target.value })}
                    placeholder="https://… ou importez un fichier"
                    className={champ}
                  />
                  {/*
                    Le fichier part dans le bucket `recipe-images` de Supabase et
                    revient sous forme d'adresse publique. Une adresse collée à la
                    main marche aussi, mais celle d'un générateur d'images expire
                    au bout de quelques jours : mieux vaut déposer le fichier.
                  */}
                  <label className={`flex-shrink-0 flex items-center gap-2 px-3 py-2 rounded-lg text-sm cursor-pointer transition-colors ${
                    envoiImage ? 'bg-gray-100 text-gray-400' : 'bg-gray-100 hover:bg-gray-200 text-gray-700'}`}>
                    <Upload className="w-4 h-4" />
                    {envoiImage ? 'Envoi…' : 'Importer'}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={envoiImage}
                      className="hidden"
                      onChange={async (e) => {
                        const fichier = e.target.files?.[0];
                        if (!fichier) return;
                        setEnvoiImage(true);
                        setErreur(null);
                        try {
                          const url = await uploadRecipeImage(fichier);
                          setTextes((t) => ({ ...t, image: url }));
                        } catch (err: unknown) {
                          setErreur(err instanceof Error ? err.message : String(err));
                        } finally {
                          setEnvoiImage(false);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
              <div>
                <label className="block text-sm text-gray-700 mb-1">Le point nutrition</label>
                <textarea
                  rows={3}
                  value={textes.nutritionPoint}
                  onChange={(e) => setTextes({ ...textes, nutritionPoint: e.target.value })}
                  className={champ}
                />
              </div>
              <div>
                <label className="block text-sm text-gray-700 mb-1">Le conseil</label>
                <textarea
                  rows={3}
                  value={textes.proNote}
                  onChange={(e) => setTextes({ ...textes, proNote: e.target.value })}
                  className={champ}
                />
              </div>
            </div>
          </section>

          {erreur && (
            <p className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
              {erreur}
            </p>
          )}
        </div>

        {/* Pied */}
        <div className="flex items-center justify-between gap-4 p-4 border-t border-gray-200 bg-white">
          <p className="text-xs text-gray-500 flex items-center gap-1.5">
            <ExternalLink className="w-3.5 h-3.5" />
            Grammages, nutrition, filtres : docs/recettes/importer-recettes.py
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-full text-sm text-gray-700 hover:bg-gray-100 transition-colors"
            >
              Fermer
            </button>
            <button
              onClick={enregistrer}
              disabled={!modifie || enCours}
              className="flex items-center gap-2 bg-rose-500 text-white px-5 py-2 rounded-full text-sm font-medium hover:bg-rose-600 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed"
            >
              <Save className="w-4 h-4" />
              {enCours ? 'Enregistrement…' : 'Enregistrer les textes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
