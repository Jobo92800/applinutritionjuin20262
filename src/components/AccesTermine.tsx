/*
  L'écran de fin d'accès — celui qu'on voit quand la porte s'est refermée.

  ───────────────────────────────────────────────────────────────────────────

  CE N'EST PAS UN MUR, C'EST UN SEUIL

  Une cliente qui arrive ici n'a rien fait de mal : sa cure est terminée, ou
  son abonnement s'est arrêté. Elle a passé des mois à peser ses repas et à
  noter son poids dans cette application. L'écran doit donc dire trois
  choses, dans cet ordre :

    1. ce qui s'est passé, avec la date, sans détour ;
    2. que SES DONNÉES SONT LÀ, intactes, et qu'elles le resteront ;
    3. comment rouvrir, si elle le veut.

  Et rien d'autre. Pas de compte à rebours, pas de « dernière chance », pas
  de rappel de ce qu'elle rate. Elle décide, on ne la presse pas.

  LA PROMESSE DU POINT 2 EST TENUE DANS LA BASE, PAS ICI

  Rien ne se supprime jamais à l'expiration — c'est une décision prise le
  8 décembre 2026, et elle est structurelle : l'accès est une date sur le
  profil, pas un interrupteur qui efface. Une cliente qui revient six mois
  plus tard retrouve sa courbe de poids. Si un jour quelqu'un ajoute une
  purge des comptes expirés, c'est cette phrase à l'écran qui devient un
  mensonge.

  CE QUI RESTE ACCESSIBLE DEPUIS CET ÉCRAN

  Se réabonner, et se déconnecter. Pas le reste de l'application : si on
  laissait une seule page ouverte « parce qu'elle est inoffensive », le
  verrou ne voudrait plus rien dire et la question reviendrait à chaque
  nouvelle page.
*/
import { Lock, ShieldCheck, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import MonAbonnement from './MonAbonnement';
import type { EtatDacces } from '../lib/accesApi';
import { finDAcces } from '../lib/acces';

const enFrancais = (d: Date) =>
  d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/*
  `etat` peut valoir `null` dans la signature, et c'est volontaire : cela
  évite de réécrire ailleurs la règle « ne pas savoir n'est pas une raison de
  fermer », qui vit dans `verrouiller()` et nulle part ailleurs. En pratique
  cet écran n'est jamais rendu avec `null` — mais si cela arrivait un jour,
  il affiche une phrase juste plutôt que de planter.
*/
export default function AccesTermine({ etat }: { etat: EtatDacces | null }) {
  const { logout } = useAuth();

  /*
    La date à afficher est la plus lointaine des deux droits — celle à
    laquelle la porte s'est effectivement refermée. On la prend de `acces.ts`
    pour ne pas recalculer ici une règle qui vit ailleurs.
  */
  const fin = finDAcces(etat);

  return (
    <div className="min-h-screen bg-ardoise-100 bg-halo-haut px-4 py-10">
      <div className="mx-auto w-full max-w-lg">

        <div className="mb-8 flex justify-center">
          <img src="/logo.svg" alt="MAbeautyplus" className="h-12 w-auto" />
        </div>

        <div className="rounded-2xl border border-mab-filet bg-white p-6 md:p-8">

          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-mab-wash-2">
            <Lock className="h-5 w-5 text-mab-aqua-texte" aria-hidden="true" />
          </div>

          <h1 className="titre-1 mb-3">
            Votre accès est arrivé <b>à son terme</b>
          </h1>

          <p className="chapeau mb-6">
            {fin
              ? <>L'application vous était ouverte jusqu'au {enFrancais(fin)}.</>
              : <>L'application n'est plus ouverte sur ce compte.</>}
          </p>

          {/*
            Le point qui compte le plus sur cet écran. Il est mis en avant
            visuellement parce que c'est la première inquiétude : « est-ce
            que j'ai tout perdu ? »
          */}
          <div className="mb-8 flex gap-3 rounded-2xl border border-mab-filet-aqua bg-mab-wash p-4">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-mab-aqua-texte" aria-hidden="true" />
            <p className="text-sm leading-relaxed text-ardoise-700">
              <b className="font-semibold text-ardoise-900">Vos données sont conservées.</b>{' '}
              Votre courbe de poids, vos repas et votre parcours vous attendent,
              exactement là où vous les avez laissés. Rien n'est supprimé.
            </p>
          </div>

          {/*
            La proposition d'abonnement, telle quelle. C'est le même composant
            que sur l'écran du compte : un seul endroit décide de ce qui est
            proposé, du prix affiché et du retour de Stripe. Deux copies
            auraient fini par diverger sur le montant — et le montant est une
            promesse.
          */}
          <MonAbonnement />

        </div>

        <div className="mt-6 text-center">
          <button
            type="button"
            onClick={() => { void logout(); }}
            className="inline-flex items-center gap-2 text-sm font-medium text-ardoise-700 underline-offset-4 hover:underline"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Se déconnecter
          </button>
        </div>

        <p className="mt-8 text-center text-xs leading-relaxed text-ardoise-700">
          Une question&nbsp;? Votre centre MAbeautyplus reste votre premier
          interlocuteur.
        </p>

      </div>
    </div>
  );
}
