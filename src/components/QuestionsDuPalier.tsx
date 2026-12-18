/*
  LES QUATRE QUESTIONS QUI DONNENT SON PALIER À UNE CLIENTE.

  POURQUOI CET ÉCRAN EXISTE. Le 18 décembre 2026, en comptant les profils
  en base : sur 207 clientes, 171 avaient un profil ENTIÈREMENT VIDE, et
  aucune n'avait de Palier fixé par une thérapeute.

  Ce que l'application leur donnait : les valeurs de repli (femme, 31-70,
  activité modérée) calculent 1 650 kcal ; or 1 650 est à égale distance
  de P1 (1 500) et de P2 (1 800), et la règle « à égalité, le plus léger »
  tranche pour P1. Ces 171 femmes voyaient donc les quantités du PALIER LE
  PLUS BAS — pas par décision, par le hasard d'une égalité.

  LA SOLUTION ÉCARTÉE. Poser P2 à tout le monde en une requête SQL. Jonathan
  a proposé mieux : demander à chacune. Une moyenne donne à 171 femmes le
  Palier de personne ; quatre questions donnent à chacune le sien.

  CE QUI REND ÇA POSSIBLE AUJOURD'HUI : le barème couvre les 36 combinaisons
  de ces quatre réponses, vérifié une par une — zéro repli. Quoi qu'elle
  réponde, elle obtient un vrai Palier. Rien à attendre de personne.

  POURQUOI ON NE PEUT PAS SE CONTENTER DE « Mon compte ». Les champs y sont
  depuis toujours. 171 profils vides disent ce que ça vaut : un champ qu'on
  peut ne pas remplir n'est pas rempli.

  POURQUOI AUCUN BOUTON POUR PASSER. Si elle peut passer, elle passera, et
  on retrouvera les profils vides dans un mois. Quatre questions courtes
  valent mieux qu'un formulaire qu'on repousse.

  CE QU'ON NE LUI DEMANDE PAS : son poids, sa taille, son objectif. Ils ont
  leurs écrans, et les redemander ici écraserait des mesures du centre.
*/
import { useState } from 'react';
import { Check } from 'lucide-react';
import { useAuth, type ReponsesDuPalier } from '../contexts/AuthContext';
import { palierDeduit } from '../lib/palierDuProfil';
import { CALORIES_DU_PALIER } from '../lib/palier';

type Champ = keyof ReponsesDuPalier;

interface Question {
  champ: Champ;
  titre: string;
  sous: string;
  choix: { valeur: string; titre: string; detail?: string }[];
}

/*
  Les intitulés sont ceux de « Mon compte » : une cliente qui a déjà vu ces
  mots ne doit pas en découvrir d'autres ici. Les exemples du métabolisme
  viennent de là aussi — sans eux, « ralentissement » ne veut rien dire.
*/
const QUESTIONS: Question[] = [
  {
    champ: 'gender',
    titre: 'Vous êtes',
    sous: 'Les besoins ne sont pas les mêmes.',
    choix: [
      { valeur: 'femme', titre: 'Une femme' },
      { valeur: 'homme', titre: 'Un homme' },
    ],
  },
  {
    champ: 'age',
    titre: 'Votre tranche d’âge',
    sous: 'Les besoins baissent avec les années.',
    choix: [
      { valeur: '18-30', titre: '18 à 30 ans' },
      { valeur: '31-70', titre: '31 à 70 ans' },
      { valeur: '71+', titre: '71 ans et plus' },
    ],
  },
  {
    champ: 'activityLevel',
    titre: 'Vos journées, en général',
    sous: 'Ce que vous faites vraiment, pas ce que vous aimeriez faire.',
    choix: [
      { valeur: 'faible', titre: 'Plutôt assise', detail: 'Peu de déplacements, pas de sport régulier.' },
      { valeur: 'moderee', titre: 'Assise et debout', detail: 'Vous bougez dans la journée, ou une activité légère régulière.' },
      { valeur: 'elevee', titre: 'Active', detail: 'Travail physique, ou sport modéré à intense régulier.' },
    ],
  },
  {
    champ: 'metabolism',
    titre: 'Une dernière',
    sous: 'Certaines situations ralentissent le métabolisme.',
    choix: [
      { valeur: 'normal', titre: 'Aucune de ces situations' },
      {
        valeur: 'ralentissement',
        titre: 'L’une d’elles me concerne',
        detail: 'Ménopause, SOPK, hypothyroïdie, diabète de type 2, perte musculaire.',
      },
    ],
  },
];

export default function QuestionsDuPalier({ onFini }: { onFini: () => void }) {
  const { enregistrerLeProfilNutrition } = useAuth();
  const [index, setIndex] = useState(0);
  const [reponses, setReponses] = useState<Partial<ReponsesDuPalier>>({});
  const [enregistre, setEnregistre] = useState(false);
  const [erreur, setErreur] = useState(false);
  const [fini, setFini] = useState<ReponsesDuPalier | null>(null);

  const question = QUESTIONS[index];

  const repondre = async (valeur: string) => {
    const suite = { ...reponses, [question.champ]: valeur } as Partial<ReponsesDuPalier>;
    setReponses(suite);

    if (index < QUESTIONS.length - 1) {
      setIndex(index + 1);
      return;
    }

    /* Dernière réponse : on enregistre avant d'annoncer quoi que ce soit. */
    const completes = suite as ReponsesDuPalier;
    setEnregistre(true);
    setErreur(false);
    const ok = await enregistrerLeProfilNutrition(completes);
    setEnregistre(false);
    if (!ok) {
      setErreur(true);
      return;
    }
    setFini(completes);
  };

  /* L'écran de fin : ce qu'on a compris d'elle, et ce qu'on en fait. */
  if (fini) {
    const palier = palierDeduit(fini);
    const kcal = CALORIES_DU_PALIER[palier];
    return (
      <Cadre>
        <div className="text-center space-y-5">
          <div className="mx-auto w-14 h-14 rounded-full bg-mab-wash-2 flex items-center justify-center">
            <Check className="w-7 h-7 text-mab-aqua-texte" />
          </div>
          <h1 className="titre-1">C’est noté, <b>merci</b></h1>
          {/*
            UN SEUL CHIFFRE, ET C'EST CELUI QUI S'APPLIQUE.

            La première version en annonçait deux : les calories calculées
            depuis ses réponses, puis celles de son Palier. Sur le banc
            d'aperçu, ça donnait « vos besoins tournent autour de 1 350 kcal.
            Vos menus sont calés sur ces quantités-là — environ 1 500 kcal ».
            Deux chiffres qui se contredisent dans la même phrase, et une
            question qu'on lui laisse sans réponse.

            Le calcul intermédiaire ne lui sert à rien : les Paliers sont au
            nombre de quatre, le sien est forcément arrondi à l'un d'eux. On
            ne dit donc que celui-là.
          */}
          <p className="text-[15px] leading-7 text-gray-600">
            D’après vos réponses, vos recettes et vos menus seront calés sur{' '}
            <b>environ {kcal} kcal par jour</b>.
          </p>
          <p className="text-sm leading-6 text-gray-500">
            Vous pouvez changer ces réponses quand vous voulez, dans
            <b> Mon compte</b>. Et si votre thérapeute fixe un autre niveau
            avec vous au centre, c’est le sien qui s’applique.
          </p>
          <button onClick={onFini} className="bouton-action w-full">
            Voir mes recettes
          </button>
        </div>
      </Cadre>
    );
  }

  return (
    <Cadre>
      <div className="space-y-6">
        {/* Où elle en est. Quatre questions, on le montre : ça se termine. */}
        <div className="flex gap-1.5">
          {QUESTIONS.map((q, i) => (
            <div
              key={q.champ}
              className={`h-1 flex-1 rounded-full ${i <= index ? 'bg-mab-aqua' : 'bg-gray-200'}`}
            />
          ))}
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-mab-aqua-texte">
            Question {index + 1} sur {QUESTIONS.length}
          </p>
          <h1 className="titre-1 mt-2">{question.titre}</h1>
          <p className="text-[15px] leading-7 text-gray-500 mt-1">{question.sous}</p>
        </div>

        <div className="space-y-3">
          {question.choix.map((c) => (
            <button
              key={c.valeur}
              onClick={() => repondre(c.valeur)}
              disabled={enregistre}
              className="w-full text-left rounded-2xl border border-gray-200 p-4 hover:border-mab-aqua hover:bg-mab-wash transition-colors disabled:opacity-50"
            >
              <span className="block font-semibold text-gray-800">{c.titre}</span>
              {c.detail && (
                <span className="block text-sm leading-6 text-gray-500 mt-0.5">{c.detail}</span>
              )}
            </button>
          ))}
        </div>

        {enregistre && (
          <p className="text-sm text-gray-500 text-center">Enregistrement…</p>
        )}
        {erreur && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <p className="text-sm leading-6 text-amber-900">
              <b>L’enregistrement n’a pas abouti.</b> Vérifiez votre connexion et
              appuyez à nouveau sur votre réponse.
            </p>
          </div>
        )}

        <p className="text-xs leading-5 text-gray-400 text-center">
          Ces réponses servent à calculer vos quantités. Vous pourrez les
          modifier dans Mon compte.
        </p>
      </div>
    </Cadre>
  );
}

function Cadre({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 bg-white overflow-y-auto">
      <div className="min-h-full flex items-center justify-center p-6">
        <div className="w-full max-w-md">{children}</div>
      </div>
    </div>
  );
}
