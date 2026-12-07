/*
  La barre de tri des recettes.

  CE QUI N'ALLAIT PAS AVANT
  Quatre menus déroulants à choix unique. On ne pouvait pas demander « sans
  gluten ET végan », ni « petit-déjeuner OU collation ». Le menu fermé ne
  disait pas combien de recettes se cachaient derrière chaque choix, et deux
  des quatre listes proposaient des options qu'aucune recette ne portait
  (« Air Fryer », « Robot de cuisine ») : on cliquait pour tomber sur rien.
  Un cinquième bouton « Filtres » ne faisait rien du tout.

  CE QUI LE REMPLACE
  Une rangée de pilules qu'on coche, chacune avec le nombre de recettes
  derrière elle, et un panneau pour le reste. Trois principes tenus partout :

   1. Le compte avant le clic. Toute option affiche son résultat, calculé
      en tenant compte des autres filtres posés. On ne clique jamais à
      l'aveugle.
   2. Rien ne disparaît. Une option à zéro est grisée, pas retirée : si la
      liste se réorganisait à chaque coche, le doigt arriverait sur une
      autre pilule que celle visée.
   3. Ce qui est posé est visible et se retire d'un geste, sans rouvrir le
      panneau où on l'a mis.

  Les options sont lues dans le catalogue, jamais écrites ici : une recette
  qui arrive avec un thème nouveau le fait apparaître toute seule, et une
  valeur que plus personne ne porte s'en va.
*/
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, SlidersHorizontal, X, Check, ArrowUpDown, Info } from 'lucide-react';
import type { Recipe } from '../types';
import {
  Criteres, CRITERES_VIDES, Dimension, Tri,
  options, basculer, nombreActifs, actifs, compteInterrupteur, muettes,
} from '../lib/filtresRecettes';

interface Props {
  recettes: Recipe[];
  favoris: string[];
  criteres: Criteres;
  onChange: (c: Criteres) => void;
  nombreResultats: number;
}

/*
  Un pictogramme par moment de la journée.

  Lire « Petit-déjeuner » prend un demi-regard de plus que reconnaître un
  bol. Sur une rangée qui défile au pouce, ce demi-regard est tout ce qui
  sépare une barre qu'on utilise d'une barre qu'on subit.
*/
const PICTO: Record<string, string> = {
  'Petit-déjeuner': '🥣', 'Déjeuner': '🥗', 'Dîner': '🍽️', 'Collation': '🍎',
  'Entrée': '🥄', 'Plat principal': '🍲', 'Dessert': '🍮', 'Boisson': '🥤',
};

const TRIS: { valeur: Tri; libelle: string }[] = [
  { valeur: 'defaut', libelle: 'Ordre du catalogue' },
  { valeur: 'alpha', libelle: 'De A à Z' },
  { valeur: 'calories', libelle: 'Les plus légères' },
  { valeur: 'temps', libelle: 'Les plus rapides' },
];

/** La pilule : l'unique forme cliquable de cet écran, cochée ou non. */
function Pilule({ libelle, nombre, actif, surClic, picto }: {
  libelle: string; nombre?: number; actif: boolean; surClic: () => void; picto?: string;
}) {
  const vide = nombre === 0 && !actif;
  return (
    <button
      type="button"
      onClick={surClic}
      disabled={vide}
      aria-pressed={actif}
      className={`inline-flex flex-shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2
        text-sm font-medium transition-colors ${
        actif
          ? 'border-marine-250 bg-marine-100 text-mab-aqua-texte'
          : vide
            ? 'cursor-not-allowed border-mab-filet bg-white text-ardoise-300'
            : 'border-mab-filet bg-white text-ardoise-700 hover:border-marine-250 hover:bg-marine-50'
      }`}
    >
      {picto && <span aria-hidden="true">{picto}</span>}
      <span>{libelle}</span>
      {typeof nombre === 'number' && (
        <span className={`tabular-nums text-xs ${actif ? 'text-mab-aqua-texte/70' : 'text-ardoise-400'}`}>
          {nombre}
        </span>
      )}
      {actif && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
    </button>
  );
}

function Section({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-mab-filet px-5 py-5 first:border-t-0">
      <p className="surtitre mb-3">{titre}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export default function FiltresRecettes({ recettes, favoris, criteres, onChange, nombreResultats }: Props) {
  const [panneauOuvert, setPanneauOuvert] = useState(false);
  const [triOuvert, setTriOuvert] = useState(false);
  const zoneTri = useRef<HTMLDivElement>(null);

  const poses = nombreActifs(criteres);
  const etiquettes = actifs(criteres);
  const sansInfo = muettes(recettes, criteres, favoris);

  const opt = (d: Dimension) => options(recettes, criteres, favoris, d);
  const coche = (d: Dimension, v: string) => onChange(basculer(criteres, d, v));

  const moments = useMemo(() => opt('categories'), [recettes, criteres, favoris]);

  /* Les bornes du curseur se lisent dans le catalogue, par pas de 50. */
  const plafond = useMemo(() => {
    const max = Math.max(200, ...recettes.map(r => r.nutrition?.calories || 0));
    return Math.ceil(max / 50) * 50;
  }, [recettes]);

  /* Échap ferme ce qui est ouvert, en commençant par le plus récent. */
  useEffect(() => {
    const auClavier = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (triOuvert) setTriOuvert(false);
      else if (panneauOuvert) setPanneauOuvert(false);
    };
    document.addEventListener('keydown', auClavier);
    return () => document.removeEventListener('keydown', auClavier);
  }, [triOuvert, panneauOuvert]);

  /* Un clic à côté referme le menu de tri — sinon il reste ouvert dans le dos. */
  useEffect(() => {
    if (!triOuvert) return;
    const ailleurs = (e: MouseEvent) => {
      if (!zoneTri.current?.contains(e.target as Node)) setTriOuvert(false);
    };
    document.addEventListener('mousedown', ailleurs);
    return () => document.removeEventListener('mousedown', ailleurs);
  }, [triOuvert]);

  /* Le panneau est un calque : le fond ne doit pas défiler derrière lui. */
  useEffect(() => {
    if (!panneauOuvert) return;
    const avant = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = avant; };
  }, [panneauOuvert]);

  const triActuel = TRIS.find(t => t.valeur === criteres.tri) || TRIS[0];

  return (
    <div data-visite="recettes-recherche" className="space-y-3">
      <div className="rounded-2xl border border-mab-filet bg-white p-4 md:p-5">
        {/* Chercher, trier, filtrer */}
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ardoise-400" aria-hidden="true" />
            <input
              type="search"
              value={criteres.recherche}
              onChange={e => onChange({ ...criteres, recherche: e.target.value })}
              placeholder="Un plat, un ingrédient…"
              aria-label="Rechercher une recette"
              className="w-full rounded-full border border-mab-filet bg-mab-wash py-3 pl-12 pr-4
                         text-[15px] text-ardoise-800 placeholder:text-ardoise-400
                         focus:border-marine-250 focus:bg-white focus:outline-none focus:ring-2 focus:ring-marine-200"
            />
          </div>

          <div className="flex gap-2">
            <div className="relative" ref={zoneTri}>
              <button
                type="button"
                onClick={() => setTriOuvert(o => !o)}
                aria-expanded={triOuvert}
                aria-haspopup="listbox"
                className="inline-flex h-full items-center gap-2 rounded-full border border-mab-filet
                           bg-white px-4 py-3 text-sm font-medium text-ardoise-700
                           transition-colors hover:border-marine-250 hover:bg-marine-50"
              >
                <ArrowUpDown className="h-4 w-4" aria-hidden="true" />
                <span className="hidden lg:inline">{triActuel.libelle}</span>
                <span className="lg:hidden">Trier</span>
              </button>
              {triOuvert && (
                <ul
                  role="listbox"
                  /*
                    Ancré à gauche sur téléphone, à droite ensuite.

                    Sur téléphone le bouton « Trier » est le premier de sa
                    ligne : un menu aligné à droite déborderait par le bord
                    gauche de l'écran et couperait ses propres libellés. À
                    partir de `sm` le groupe passe à droite de la barre, et
                    c'est l'inverse qui est vrai.
                  */
                  className="absolute left-0 z-30 mt-2 w-56 overflow-hidden rounded-2xl border
                             border-mab-filet bg-white py-1 shadow-flottante sm:left-auto sm:right-0"
                >
                  {TRIS.map(t => (
                    <li key={t.valeur}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={criteres.tri === t.valeur}
                        onClick={() => { onChange({ ...criteres, tri: t.valeur }); setTriOuvert(false); }}
                        className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm
                          ${criteres.tri === t.valeur
                            ? 'bg-marine-50 font-semibold text-mab-aqua-texte'
                            : 'text-ardoise-700 hover:bg-mab-wash'}`}
                      >
                        {t.libelle}
                        {criteres.tri === t.valeur && <Check className="h-4 w-4" aria-hidden="true" />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button
              type="button"
              onClick={() => setPanneauOuvert(true)}
              className={`inline-flex h-full items-center gap-2 rounded-full border px-4 py-3
                text-sm font-semibold transition-colors ${
                poses > 0
                  ? 'border-marine-250 bg-marine-100 text-mab-aqua-texte'
                  : 'border-mab-filet bg-white text-ardoise-700 hover:border-marine-250 hover:bg-marine-50'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Filtres
              {poses > 0 && (
                <span className="ml-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full
                                 bg-marine-500 px-1.5 text-xs font-bold tabular-nums text-white">
                  {poses}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* L'accès direct : mes favoris, puis les moments de la journée */}
        <div className="rangee-filante -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 md:-mx-5 md:px-5">
          <Pilule
            libelle="Mes favoris"
            picto="♥"
            nombre={compteInterrupteur(recettes, criteres, favoris, 'favorisSeuls')}
            actif={criteres.favorisSeuls}
            surClic={() => onChange({ ...criteres, favorisSeuls: !criteres.favorisSeuls })}
          />
          <span className="my-1 w-px flex-shrink-0 bg-mab-filet" aria-hidden="true" />
          {moments.map(o => (
            <Pilule
              key={o.valeur}
              libelle={o.valeur}
              picto={PICTO[o.valeur]}
              nombre={o.nombre}
              actif={criteres.categories.includes(o.valeur)}
              surClic={() => coche('categories', o.valeur)}
            />
          ))}
        </div>
      </div>

      {/* Ce qui est posé, et comment l'enlever */}
      {etiquettes.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {etiquettes.map(e => (
            <button
              key={e.cle}
              type="button"
              onClick={() => onChange(e.retirer(criteres))}
              className="inline-flex items-center gap-1.5 rounded-full border border-marine-250
                         bg-marine-100 py-1.5 pl-3 pr-2 text-sm font-medium text-mab-aqua-texte
                         transition-colors hover:bg-marine-200"
            >
              {e.libelle}
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">Retirer ce filtre</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => onChange({ ...CRITERES_VIDES, recherche: criteres.recherche, tri: criteres.tri })}
            className="rounded-full px-3 py-1.5 text-sm font-semibold text-ardoise-500 underline
                       underline-offset-2 transition-colors hover:text-ardoise-800"
          >
            Tout effacer
          </button>
        </div>
      )}

      {/*
        Pourquoi le résultat a fondu.

        Sans cette phrase, cocher « Hiver » fait passer le catalogue de 64 à
        6 recettes sans explication, et on en conclut qu'il est pauvre. Il ne
        l'est pas : 42 recettes n'ont pas encore de saison renseignée.
      */}
      {sansInfo > 0 && (
        <p className="flex items-start gap-2 rounded-2xl border border-mab-filet bg-mab-wash
                      px-4 py-3 text-sm text-ardoise-600">
          <Info className="mt-0.5 h-4 w-4 flex-shrink-0 text-mab-aqua-texte" aria-hidden="true" />
          <span>
            {sansInfo} recette{sansInfo > 1 ? 's' : ''} de l'ancien catalogue {sansInfo > 1 ? 'sont mises' : 'est mise'} de
            côté : {sansInfo > 1 ? 'elles ne portent' : 'elle ne porte'} pas encore cette information.
          </span>
        </p>
      )}

      {/* Le panneau */}
      {panneauOuvert && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="absolute inset-0 bg-ardoise-900/40"
            onClick={() => setPanneauOuvert(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Filtrer les recettes"
            className="relative flex h-full w-full max-w-md flex-col bg-white shadow-flottante
                       md:rounded-l-3xl"
          >
            <div className="flex items-center justify-between border-b border-mab-filet px-5 py-4">
              <h2 className="titre-2">Filtres</h2>
              <button
                type="button"
                onClick={() => setPanneauOuvert(false)}
                className="rounded-full p-2 text-ardoise-500 transition-colors hover:bg-mab-wash"
              >
                <X className="h-5 w-5" aria-hidden="true" />
                <span className="sr-only">Fermer</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              <Section titre="Régime et exclusions">
                {opt('preferences').map(o => (
                  <Pilule key={o.valeur} libelle={o.valeur} nombre={o.nombre}
                    actif={criteres.preferences.includes(o.valeur)}
                    surClic={() => coche('preferences', o.valeur)} />
                ))}
              </Section>

              <Section titre="Moment du repas">
                {opt('categories').map(o => (
                  <Pilule key={o.valeur} libelle={o.valeur} picto={PICTO[o.valeur]} nombre={o.nombre}
                    actif={criteres.categories.includes(o.valeur)}
                    surClic={() => coche('categories', o.valeur)} />
                ))}
              </Section>

              <Section titre="Temps en cuisine">
                {opt('temps').map(o => (
                  <Pilule key={o.valeur} libelle={o.valeur} nombre={o.nombre}
                    actif={criteres.temps.includes(o.valeur)}
                    surClic={() => coche('temps', o.valeur)} />
                ))}
              </Section>

              <Section titre="Saison">
                {opt('saisons').map(o => (
                  <Pilule key={o.valeur} libelle={o.valeur} nombre={o.nombre}
                    actif={criteres.saisons.includes(o.valeur)}
                    surClic={() => coche('saisons', o.valeur)} />
                ))}
              </Section>

              <Section titre="Mode de cuisson">
                {opt('cuissons').map(o => (
                  <Pilule key={o.valeur} libelle={o.valeur} nombre={o.nombre}
                    actif={criteres.cuissons.includes(o.valeur)}
                    surClic={() => coche('cuissons', o.valeur)} />
                ))}
              </Section>

              <Section titre="Objectif">
                {opt('themes').map(o => (
                  <Pilule key={o.valeur} libelle={o.valeur} nombre={o.nombre}
                    actif={criteres.themes.includes(o.valeur)}
                    surClic={() => coche('themes', o.valeur)} />
                ))}
              </Section>

              <Section titre="Budget">
                {opt('budgets').map(o => (
                  <Pilule key={o.valeur} libelle={o.valeur} nombre={o.nombre}
                    actif={criteres.budgets.includes(o.valeur)}
                    surClic={() => coche('budgets', o.valeur)} />
                ))}
              </Section>

              <Section titre="Praticité">
                <Pilule libelle="Batch cooking"
                  nombre={compteInterrupteur(recettes, criteres, favoris, 'batchCooking')}
                  actif={criteres.batchCooking}
                  surClic={() => onChange({ ...criteres, batchCooking: !criteres.batchCooking })} />
                <Pilule libelle="À emporter"
                  nombre={compteInterrupteur(recettes, criteres, favoris, 'aEmporter')}
                  actif={criteres.aEmporter}
                  surClic={() => onChange({ ...criteres, aEmporter: !criteres.aEmporter })} />
                <Pilule libelle="Mes favoris"
                  nombre={compteInterrupteur(recettes, criteres, favoris, 'favorisSeuls')}
                  actif={criteres.favorisSeuls}
                  surClic={() => onChange({ ...criteres, favorisSeuls: !criteres.favorisSeuls })} />
              </Section>

              {/* La difficulté reste accessible, mais en bas : 63 recettes sur 64 sont « facile ». */}
              <Section titre="Difficulté">
                {opt('difficultes').map(o => (
                  <Pilule key={o.valeur} libelle={o.valeur} nombre={o.nombre}
                    actif={criteres.difficultes.includes(o.valeur)}
                    surClic={() => coche('difficultes', o.valeur)} />
                ))}
              </Section>

              <div className="border-t border-mab-filet px-5 py-5">
                <div className="mb-3 flex items-baseline justify-between">
                  <p className="surtitre">Calories</p>
                  <p className="text-sm font-semibold text-ardoise-700">
                    {criteres.caloriesMax === null
                      ? 'Sans limite'
                      : `Jusqu'à ${criteres.caloriesMax} kcal`}
                  </p>
                </div>
                <input
                  type="range"
                  min={100}
                  max={plafond}
                  step={50}
                  value={criteres.caloriesMax ?? plafond}
                  aria-label="Calories maximum par portion"
                  onChange={e => {
                    const v = Number(e.target.value);
                    onChange({ ...criteres, caloriesMax: v >= plafond ? null : v });
                  }}
                  className="w-full accent-mab-aqua"
                />
                <div className="mt-1 flex justify-between text-xs text-ardoise-400">
                  <span>100 kcal</span>
                  <span>Sans limite</span>
                </div>
              </div>
            </div>

            {/* Le pied : la seule action rose de l'écran. */}
            <div className="flex items-center gap-3 border-t border-mab-filet px-5 py-4">
              <button
                type="button"
                onClick={() => onChange({ ...CRITERES_VIDES, recherche: criteres.recherche, tri: criteres.tri })}
                disabled={poses === 0}
                className="rounded-full px-4 py-2 text-sm font-semibold text-ardoise-600
                           transition-colors hover:text-ardoise-900 disabled:text-ardoise-300"
              >
                Tout effacer
              </button>
              <button
                type="button"
                onClick={() => setPanneauOuvert(false)}
                className="bouton-action flex-1"
              >
                {nombreResultats === 0
                  ? 'Aucune recette'
                  : `Voir ${nombreResultats} recette${nombreResultats > 1 ? 's' : ''}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
