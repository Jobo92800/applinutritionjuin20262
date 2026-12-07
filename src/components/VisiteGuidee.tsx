import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X, ChevronLeft, ChevronRight, Check } from 'lucide-react';
import {
  ETAPES, placerBulle, prochainIndex, sauterCetteEtape,
  type PositionBulle, type Rectangle,
} from '../lib/visiteGuidee';

/*
  La visite guidée, telle qu'elle s'affiche.

  Ce composant ne décide rien : le scénario et le placement sont dans
  `lib/visiteGuidee`, qui se teste sans navigateur. Ici, trois gestes et
  rien d'autre — ouvrir la bonne page, mesurer l'élément à éclairer, poser
  la bulle là où la bibliothèque le dit.

  TROIS PARTIS PRIS, POUR UNE CLIENTÈLE ÂGÉE

  1. « Suivant » est toujours disponible. La visite ne demande jamais de
     trouver le bon bouton pour continuer. Un tutoriel qui bloque est un
     tutoriel qu'on abandonne — et une cliente qui s'y perd croit que
     l'application est cassée, pas que le tutoriel l'est.

  2. Les clics sur la page sont neutralisés pendant la visite. C'est la
     conséquence du point 1 : si le geste était permis, « Composer ma
     semaine » composerait vraiment sa semaine, « Ajouter » ouvrirait une
     fenêtre par-dessus la bulle, et la visite se retrouverait à parler d'un
     écran qui n'est plus là. D'où le texte des étapes au futur — on décrit
     ce qui se passera, on ne fait pas semblant d'y inviter.

  3. Une seule chose éclairée à la fois, et deux phrases pour l'expliquer.

  LES NIVEAUX D'EMPILEMENT, dans l'ordre où ils se superposent :
    z-[60]  le capteur de clics, transparent (et assombrissant quand il n'y
            a rien à désigner) ;
    z-[61]  le halo — une boîte vide dont l'ombre portée géante assombrit
            tout le reste, ce qui laisse l'élément visible par le trou ;
    z-[62]  la bulle.
  Au-dessous : la barre latérale est à z-50, la bulle de message à z-40.
*/

interface Props {
  ouverte: boolean;
  /** Fin de la visite, qu'elle soit terminée ou abandonnée. */
  onFermer: () => void;
  onPageChange: (page: string) => void;
  /** Ouvrir ou refermer le menu latéral — caché sur téléphone. */
  onMenu: (ouvert: boolean) => void;
}

/** Le temps qu'on laisse à une page pour afficher la cible avant d'abandonner. */
const ATTENTE_MAX = 1400;
const PAS = 80;

/** L'air laissé autour de la cible, pour que le halo ne la rogne pas. */
const RESPIRATION = 8;

const tailleFenetre = () => ({
  largeur: typeof window === 'undefined' ? 1024 : window.innerWidth,
  hauteur: typeof window === 'undefined' ? 768 : window.innerHeight,
});

export default function VisiteGuidee({ ouverte, onFermer, onPageChange, onMenu }: Props) {
  const [index, setIndex] = useState(0);
  const [cible, setCible] = useState<Rectangle | null>(null);
  const [prete, setPrete] = useState(false);
  const [position, setPosition] = useState<PositionBulle | null>(null);

  /* Le sens de la dernière navigation : il décide de quel côté sauter une
     étape facultative dont la cible n'est pas là. */
  const sens = useRef<1 | -1>(1);
  const bulle = useRef<HTMLDivElement | null>(null);
  const suivant = useRef<HTMLButtonElement | null>(null);

  const etape = ETAPES[index];
  const derniere = index === ETAPES.length - 1;

  /*
    La fin de la visite, qu'elle soit terminée ou abandonnée.

    On raccompagne la cliente à l'accueil. La visite l'a promenée d'écran en
    écran sans qu'elle choisisse rien : la laisser sur le dernier, l'Aide,
    c'est la laisser là où le tutoriel s'est arrêté, pas là où elle commence
    sa journée. Même chose si elle quitte en cours de route — l'écran sous
    ses yeux à ce moment-là n'est pas un écran qu'elle a demandé.
  */
  const terminer = useCallback(() => {
    onMenu(false);
    onPageChange('dashboard');
    onFermer();
  }, [onMenu, onPageChange, onFermer]);

  /*
    Avancer ou reculer d'une étape.

    `index` est lu dans la fermeture du rendu courant : deux appuis dans la
    même image se confondent donc en un seul pas. C'est le bon sens pour
    cette clientèle — un double appui involontaire ne doit pas sauter une
    étape — et jamais l'inverse, qui serait un trou dans l'explication.
  */
  const aller = useCallback((vers: 1 | -1) => {
    sens.current = vers;
    const i = prochainIndex(index, vers);
    if (i === null) {
      // Après la dernière étape, la visite se termine. Avant la première,
      // il ne se passe rien : on ne ferme pas sur un geste de recul.
      if (vers === 1) terminer();
      return;
    }
    setIndex(i);
  }, [index, terminer]);

  /* Remettre la visite à son début chaque fois qu'elle s'ouvre : elle est
     relançable depuis l'Aide, et reprendre à l'étape 9 n'aurait aucun sens. */
  useEffect(() => {
    if (ouverte) {
      setIndex(0);
      sens.current = 1;
    }
  }, [ouverte]);

  /*
    Ouvrir la page de l'étape, puis chercher sa cible.

    La page met un instant à s'afficher, et certaines attendent leurs données
    (le parcours, les recettes). D'où la recherche répétée plutôt qu'une
    seule tentative : on redemande toutes les 80 ms pendant une seconde et
    demie avant de conclure à l'absence.
  */
  useEffect(() => {
    if (!ouverte) return;

    setPrete(false);
    setCible(null);

    if (etape.page) onPageChange(etape.page);
    onMenu(Boolean(etape.menu));

    if (!etape.cible) {
      setPrete(true);
      return;
    }

    let arrete = false;
    let passe = 0;

    const chercher = () => {
      if (arrete) return;
      const el = document.querySelector<HTMLElement>(`[data-visite="${etape.cible}"]`);

      if (el) {
        /*
          Défilement instantané, pas « smooth » : un défilement animé est
          encore en cours au moment où on mesure, et la bulle se poserait à
          côté. Le confort perdu est nul, la justesse gagnée est entière.
        */
        el.scrollIntoView({ block: 'center', inline: 'nearest' });
        requestAnimationFrame(() => {
          if (arrete) return;
          const r = el.getBoundingClientRect();
          setCible({
            haut: r.top - RESPIRATION,
            gauche: r.left - RESPIRATION,
            largeur: r.width + RESPIRATION * 2,
            hauteur: r.height + RESPIRATION * 2,
          });
          setPrete(true);
        });
        return;
      }

      passe += PAS;
      if (passe >= ATTENTE_MAX) {
        // La cible n'est pas venue. Soit on saute l'étape, soit on la montre
        // quand même, bulle au centre.
        if (sauterCetteEtape(etape, false)) {
          const i = prochainIndex(index, sens.current);
          if (i === null) { if (sens.current === 1) terminer(); else setPrete(true); }
          else setIndex(i);
          return;
        }
        setPrete(true);
        return;
      }
      window.setTimeout(chercher, PAS);
    };

    chercher();
    return () => { arrete = true; };
    // `onPageChange` et `onMenu` sont stables côté App ; les relire ici
    // relancerait la recherche à chaque rendu du parent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouverte, index]);

  /* Poser la bulle une fois qu'on connaît sa taille réelle : son texte fait
     deux ou quatre lignes selon l'étape et la largeur de l'écran. */
  useLayoutEffect(() => {
    if (!ouverte || !prete) return;

    const poser = () => {
      const b = bulle.current;
      const taille = b
        ? { largeur: b.offsetWidth, hauteur: b.offsetHeight }
        : { largeur: 340, hauteur: 220 };
      setPosition(placerBulle(cible, tailleFenetre(), taille));
    };

    poser();

    /* La page bouge encore sous la visite : barre d'adresse qui se rétracte
       sur téléphone, rotation, défilement par inertie. On remesure. */
    const suivre = () => {
      const el = etape.cible
        ? document.querySelector<HTMLElement>(`[data-visite="${etape.cible}"]`)
        : null;
      if (el) {
        const r = el.getBoundingClientRect();
        setCible({
          haut: r.top - RESPIRATION, gauche: r.left - RESPIRATION,
          largeur: r.width + RESPIRATION * 2, hauteur: r.height + RESPIRATION * 2,
        });
      }
      poser();
    };

    window.addEventListener('resize', suivre);
    window.addEventListener('scroll', suivre, true);
    return () => {
      window.removeEventListener('resize', suivre);
      window.removeEventListener('scroll', suivre, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ouverte, prete, index, cible?.haut, cible?.gauche, cible?.largeur, cible?.hauteur]);

  /* Le clavier : Échap quitte, les flèches et Entrée avancent. */
  useEffect(() => {
    if (!ouverte) return;
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); terminer(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); aller(1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); aller(-1); }
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [ouverte, aller, terminer]);

  /* Donner le clavier au bouton « Suivant » à chaque étape, sans défiler :
     un `focus()` ordinaire ramènerait la page sur la bulle et défricherait
     la cible qu'on vient d'éclairer. */
  useEffect(() => {
    if (ouverte && prete) suivant.current?.focus({ preventScroll: true });
  }, [ouverte, prete, index]);

  if (!ouverte) return null;

  const voileSeul = !cible;

  return (
    <>
      {/* Le capteur : il avale tous les clics destinés à la page. */}
      <div
        className={`fixed inset-0 z-[60] ${voileSeul ? 'bg-ardoise-900/70' : ''}`}
        onClick={(e) => e.stopPropagation()}
        aria-hidden="true"
      />

      {/* Le halo. Son ombre portée de 9999px assombrit tout sauf lui. */}
      {cible && (
        <div
          className="pointer-events-none fixed z-[61] rounded-2xl ring-2 ring-marine-300 transition-all duration-300"
          style={{
            top: cible.haut,
            left: cible.gauche,
            width: cible.largeur,
            height: cible.hauteur,
            /* Un halo carré autour d'un bouton rond se voit : la bulle de
               message, en bas à droite, est le cas réel. */
            borderRadius: Math.abs(cible.largeur - cible.hauteur) < 12 ? '9999px' : undefined,
            boxShadow: '0 0 0 9999px rgba(21, 43, 44, 0.72)',
          }}
          aria-hidden="true"
        />
      )}

      {/* La bulle. */}
      <div
        ref={bulle}
        role="dialog"
        aria-modal="true"
        aria-labelledby="visite-titre"
        className="fixed z-[62] w-[min(380px,calc(100vw-24px))] rounded-2xl bg-white p-5 shadow-flottante"
        style={{
          top: position?.haut ?? 0,
          left: position?.gauche ?? 0,
          // Tant que la bulle n'est pas placée, elle est mesurée mais pas
          // montrée : sinon elle apparaît une fraction de seconde en haut à
          // gauche avant de sauter à sa place.
          visibility: position ? 'visible' : 'hidden',
        }}
      >
        {/* La flèche, un carré pivoté collé au bord de la bulle. */}
        {position && position.cote !== 'centre' && (
          <span
            className="absolute h-3 w-3 rotate-45 bg-white"
            style={{
              left: position.fleche - 6,
              ...(position.cote === 'bas' ? { top: -6 } : { bottom: -6 }),
            }}
            aria-hidden="true"
          />
        )}

        <div className="flex items-start justify-between gap-3">
          <p className="surtitre">
            Visite guidée · étape {index + 1} sur {ETAPES.length}
          </p>
          <button
            type="button"
            onClick={terminer}
            aria-label="Quitter la visite guidée"
            className="-mr-1 -mt-1 rounded-full p-1.5 text-ardoise-400 transition-colors hover:bg-ardoise-100 hover:text-ardoise-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <h2 id="visite-titre" className="mt-2 text-xl font-semibold text-ardoise-800">
          {etape.titre}
        </h2>
        <p className="mt-2 text-[17px] leading-7 text-ardoise-700">{etape.texte}</p>

        {/* Où on en est : des points, parce qu'un chiffre seul ne donne pas
            le sentiment d'avancer. */}
        <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
          {ETAPES.map((e, i) => (
            <span
              key={e.id}
              className={`h-1.5 rounded-full transition-all ${
                i === index ? 'w-5 bg-rose-500' : i < index ? 'w-1.5 bg-marine-300' : 'w-1.5 bg-ardoise-200'
              }`}
            />
          ))}
        </div>

        <div className="mt-5 flex items-center gap-3">
          {index > 0 ? (
            <button
              type="button"
              onClick={() => aller(-1)}
              className="inline-flex items-center gap-1 rounded-full px-3 py-2 font-medium text-ardoise-600 transition-colors hover:bg-ardoise-100"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Précédent</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={terminer}
              className="rounded-full px-3 py-2 font-medium text-ardoise-600 transition-colors hover:bg-ardoise-100"
            >
              Plus tard
            </button>
          )}

          <button
            ref={suivant}
            type="button"
            onClick={() => aller(1)}
            className="bouton-action ml-auto !px-6"
          >
            <span>{derniere ? "J'ai terminé" : 'Suivant'}</span>
            {derniere ? <Check className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
          </button>
        </div>
      </div>
    </>
  );
}
