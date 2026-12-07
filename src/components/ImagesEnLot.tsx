/*
  Déposer les photos de plusieurs recettes d'un coup.

  POURQUOI CET ÉCRAN EXISTE
  Une recette sans photo se reconnaît d'un coup d'œil dans la liste : c'est
  la carte grise au milieu des autres. Les ajouter une par une — ouvrir la
  recette, Importer, choisir le fichier, enregistrer, fermer — fait quatre
  gestes par recette. Pour un lot de vingt, c'est quatre-vingts gestes et
  autant d'occasions de se tromper de fichier.

  Ici, on dépose les vingt fichiers ensemble. Le rapprochement se fait sur
  la RÉFÉRENCE lue dans le nom du fichier (« REC-0003-porridge.jpg » va à
  la recette REC-0003), jamais sur l'ordre ni sur une ressemblance de
  titre : un rapprochement approximatif qui se trompe met la photo d'un
  poisson sur une compote, et personne ne le voit avant une cliente.

  Rien n'est envoyé tant que le tableau n'a pas été relu : l'écran montre
  d'abord ce qu'il a compris, et attend.
*/
import { useMemo, useRef, useState } from 'react';
import { Images, Upload, Check, AlertTriangle, X, RefreshCw } from 'lucide-react';
import { useData } from '../contexts/DataContext';
import { Recipe } from '../types';
import { indexerParReference, rapprocher } from '../lib/imagesEnLot';

type Etat = 'prêt' | 'envoi' | 'fait' | 'erreur' | 'sans recette';

interface Ligne {
  fichier: File;
  reference: string | null;
  recette: Recipe | null;
  etat: Etat;
  message: string;
}

export default function ImagesEnLot() {
  const { recipes, updateRecipe, uploadRecipeImage } = useData();
  const [lignes, setLignes] = useState<Ligne[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [survol, setSurvol] = useState(false);
  const champ = useRef<HTMLInputElement>(null);

  /* Les recettes par référence, pour un rapprochement exact et instantané. */
  const parReference = useMemo(() => indexerParReference(recipes), [recipes]);

  const accepter = (fichiers: FileList | null) => {
    if (!fichiers) return;
    const nouvelles: Ligne[] = Array.from(fichiers)
      .filter((f) => f.type.startsWith('image/'))
      .map((fichier) => {
        const { reference, recette, probleme } = rapprocher(fichier.name, parReference);
        return {
          fichier,
          reference,
          recette: (recette as Recipe) || null,
          etat: recette ? ('prêt' as Etat) : ('sans recette' as Etat),
          message: probleme,
        };
      });
    setLignes((avant) => [...avant, ...nouvelles]);
  };

  const majLigne = (i: number, maj: Partial<Ligne>) =>
    setLignes((avant) => avant.map((l, n) => (n === i ? { ...l, ...maj } : l)));

  /*
    L'envoi se fait une image après l'autre, pas toutes à la fois.

    Vingt dépôts simultanés vers Supabase Storage partent parfois en erreur
    de débit, et surtout on ne sait plus laquelle a échoué. En file, chaque
    ligne porte son propre résultat, et un échec n'emporte pas les autres :
    il suffit de relancer.
  */
  const envoyer = async () => {
    setEnCours(true);
    for (let i = 0; i < lignes.length; i++) {
      const l = lignes[i];
      if (!l.recette || l.etat === 'fait') continue;
      majLigne(i, { etat: 'envoi', message: '' });
      try {
        const url = await uploadRecipeImage(l.fichier);
        await updateRecipe(l.recette.id, { image: url });
        majLigne(i, { etat: 'fait', message: 'Photo en ligne' });
      } catch (e: unknown) {
        majLigne(i, {
          etat: 'erreur',
          message: e instanceof Error ? e.message : String(e),
        });
      }
    }
    setEnCours(false);
  };

  const aEnvoyer = lignes.filter((l) => l.recette && l.etat !== 'fait').length;
  const remplacements = lignes.filter(
    (l) => l.recette?.image && l.etat === 'prêt',
  ).length;
  const faites = lignes.filter((l) => l.etat === 'fait').length;
  const echecs = lignes.filter((l) => l.etat === 'erreur').length;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-800 flex items-center gap-2">
          <Images className="w-5 h-5 text-marine-600" />
          Photos des recettes, en lot
        </h2>
        <p className="text-sm text-gray-600 mt-1">
          Nommez chaque fichier avec la référence de sa recette —{' '}
          <code className="px-1 py-0.5 rounded bg-gray-100 text-gray-700">
            REC-0003-porridge.jpg
          </code>{' '}
          — puis déposez-les tous ici. Le rapprochement se fait sur cette
          référence, jamais sur l'ordre des fichiers.
        </p>
      </div>

      {/* Zone de dépôt */}
      <div
        onDragOver={(e) => { e.preventDefault(); setSurvol(true); }}
        onDragLeave={() => setSurvol(false)}
        onDrop={(e) => { e.preventDefault(); setSurvol(false); accepter(e.dataTransfer.files); }}
        onClick={() => champ.current?.click()}
        className={`rounded-2xl border-2 border-dashed p-10 text-center cursor-pointer transition-colors ${
          survol ? 'border-marine-400 bg-marine-50' : 'border-gray-300 hover:border-marine-300'
        }`}
      >
        <Upload className="w-8 h-8 mx-auto text-marine-600 mb-3" />
        <p className="font-medium text-gray-800">
          Glissez vos photos ici, ou cliquez pour les choisir
        </p>
        <p className="text-sm text-gray-500 mt-1">
          Plusieurs fichiers à la fois. Rien n'est envoyé avant votre
          confirmation.
        </p>
        <input
          ref={champ}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => { accepter(e.target.files); e.target.value = ''; }}
        />
      </div>

      {lignes.length > 0 && (
        <>
          {/* Ce que l'écran a compris */}
          <div className="rounded-2xl border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="text-left px-4 py-2 font-medium">Fichier</th>
                  <th className="text-left px-4 py-2 font-medium">Recette</th>
                  <th className="text-left px-4 py-2 font-medium">État</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {lignes.map((l, i) => (
                  <tr key={`${l.fichier.name}-${i}`} className="bg-white">
                    <td className="px-4 py-2 text-gray-800">
                      {l.fichier.name}
                      <span className="text-gray-400 ml-2">
                        {Math.round(l.fichier.size / 1024)} Ko
                      </span>
                    </td>
                    <td className="px-4 py-2">
                      {l.recette ? (
                        <span className="text-gray-800">
                          {l.recette.title}
                          {l.recette.image && l.etat === 'prêt' && (
                            <span className="ml-2 text-xs rounded-full bg-amber-100 text-amber-800 px-2 py-0.5">
                              remplace la photo actuelle
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2">
                      <Etiquette etat={l.etat} message={l.message} />
                    </td>
                    <td className="px-4 py-2 text-right">
                      {!enCours && l.etat !== 'fait' && (
                        <button
                          onClick={() => setLignes((a) => a.filter((_, n) => n !== i))}
                          className="text-gray-400 hover:text-gray-700"
                          title="Retirer ce fichier de la liste"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {remplacements > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <span>
                {remplacements === 1
                  ? 'Une recette a déjà une photo : elle sera remplacée.'
                  : `${remplacements} recettes ont déjà une photo : elles seront remplacées.`}{' '}
                L'ancienne reste dans le stockage, mais la recette ne la
                montrera plus.
              </span>
            </div>
          )}

          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-600">
              {faites > 0 && <span className="text-green-700 font-medium">{faites} en ligne. </span>}
              {echecs > 0 && <span className="text-red-700 font-medium">{echecs} en échec. </span>}
              {aEnvoyer > 0
                ? `${aEnvoyer} photo${aEnvoyer > 1 ? 's' : ''} à envoyer.`
                : 'Rien à envoyer.'}
            </p>
            <div className="flex items-center gap-3">
              {!enCours && faites + echecs > 0 && (
                <button
                  onClick={() => setLignes([])}
                  className="px-4 py-2 text-sm text-gray-600 hover:text-gray-900"
                >
                  Vider la liste
                </button>
              )}
              <button
                onClick={envoyer}
                disabled={enCours || aEnvoyer === 0}
                className="px-5 py-2.5 rounded-full font-medium text-white bg-rose-600 hover:bg-rose-700 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {enCours ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Envoi en cours…
                  </>
                ) : (
                  <>
                    <Upload className="w-4 h-4" />
                    {echecs > 0
                      ? 'Relancer les manquantes'
                      : aEnvoyer === 0
                        ? 'Envoyer les photos'
                        : `Envoyer ${aEnvoyer} photo${aEnvoyer > 1 ? 's' : ''}`}
                  </>
                )}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function Etiquette({ etat, message }: { etat: Etat; message: string }) {
  const styles: Record<Etat, string> = {
    'prêt': 'bg-marine-50 text-marine-700',
    'envoi': 'bg-blue-50 text-blue-700',
    'fait': 'bg-green-50 text-green-700',
    'erreur': 'bg-red-50 text-red-700',
    'sans recette': 'bg-gray-100 text-gray-600',
  };
  return (
    <span className="inline-flex flex-col gap-0.5">
      <span className={`inline-flex items-center gap-1 w-fit rounded-full px-2 py-0.5 text-xs font-medium ${styles[etat]}`}>
        {etat === 'fait' && <Check className="w-3 h-3" />}
        {etat === 'erreur' && <AlertTriangle className="w-3 h-3" />}
        {etat}
      </span>
      {message && <span className="text-xs text-gray-500">{message}</span>}
    </span>
  );
}
