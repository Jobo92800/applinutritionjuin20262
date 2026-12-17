/*
  Le recalcul en masse des dates d'accès, côté administration.

  ───────────────────────────────────────────────────────────────────────────

  CE QUE CET ÉCRAN SERT À SAVOIR

  Avant d'ouvrir le verrou, une seule question compte : combien de clientes
  ont une cure retrouvable dans la V2 ? Le 17 décembre 2026, 204 comptes sur
  206 n'avaient aucune date, pour une raison bête — le calcul ne se fait
  qu'au moment où une cliente ouvre l'application, et le mécanisme n'avait
  que dix jours. Impossible de distinguer « elle n'est pas repassée » de
  « sa cure est introuvable ».

  Ce bouton tranche la question, en remplissant les dates pour tout le monde
  d'un coup.

  DEUX BOUTONS, ET L'ORDRE EST IMPOSÉ, PAS CONSEILLÉ

  « Simuler » ne touche à rien et donne le décompte complet. « Écrire »
  applique — et reste INACTIF tant qu'aucune simulation n'a été faite. Un
  conseil se contourne par inattention ; une opération sur deux cents
  profils qu'on ne défait pas d'un clic mérite mieux qu'un conseil.

  Le rose va donc à « Simuler », qui est la vraie première action de cet
  écran. Mettre le rose sur « Écrire » invitait à faire l'inverse de ce que
  tout le reste explique.

  ET LE SERVEUR NE RACCOURCIT JAMAIS un accès, même en mode écriture : une
  date calculée PLUS PROCHE que celle en base est comptée et montrée, pas
  appliquée. Prolonger à tort coûte quelques jours d'application ; fermer à
  tort coûte un appel au centre.
*/
import React from 'react';
import { RefreshCw, Loader2, AlertTriangle, Check } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { adminParcoursApi } from '../lib/parcoursApi';

interface Compte {
  prolongees: number; inchangees: number; raccourcies: number;
  sansCure: number; sansFiche: number; v2Muette: number;
}
interface Exemple {
  email: string; enBase: string | null; calculee: string;
  cures: number; mois: number | null;
}
interface Carte {
  id: string; email: string; nom: string | null; inscriteLe: string | null;
  /* Présent sur les résultats de recherche : le rôle déjà posé en base. */
  role?: string;
}

/*
  UN INDICE, PAS UN VERDICT. Ces motifs repèrent les comptes qui RESSEMBLENT
  à des essais. Ils ne décident rien et ne sont jamais utilisés pour filtrer
  ou pour écrire : ils mettent simplement une étiquette discrète, pour qu'un
  œil humain aille plus vite dans une liste de cinquante lignes. Une vraie
  cliente peut très bien s'appeler Testud.
*/
const SENT_LE_TEST = /test|essai|demo|exemple|jetable|\+/i;
const peutEtreUnTest = (c: Carte) =>
  SENT_LE_TEST.test(c.email) || SENT_LE_TEST.test(c.nom || '');

const enJour = (v: string | null) => (v ? v.slice(0, 10) : '—');

const VIDE: Compte = {
  prolongees: 0, inchangees: 0, raccourcies: 0, sansCure: 0, sansFiche: 0, v2Muette: 0,
};

const LIBELLES: Array<[keyof Compte, string, string]> = [
  ['prolongees', 'Date ouverte ou prolongée', 'une cure retrouvée, date plus lointaine qu\'en base'],
  ['inchangees', 'Déjà à jour', 'la date en base est exactement la bonne'],
  ['raccourcies', 'Calcul plus court', 'jamais appliqué — à regarder une par une'],
  ['sansCure', 'Fiche sans cure signée', 'la cliente existe dans la V2, aucun contrat validé'],
  ['sansFiche', 'Aucune fiche dans la V2', 'cet email n\'est rattaché à aucune cliente'],
  ['v2Muette', 'La V2 n\'a pas répondu', 'à relancer — rien n\'a été décidé pour celles-ci'],
];

/*
  Chercher un compte, pour marquer une thérapeute que les listes ne montrent
  pas.

  LE TROU QUE CE BLOC BOUCHE. Le recalcul ne liste que les comptes sans
  cure. Une thérapeute qui s'est créé une vraie fiche avec un contrat
  validé, pour essayer le parcours de bout en bout, a reçu une date de cure :
  elle est donc invisible dans les deux listes, et le jour où cette date
  expirera elle se retrouvera dehors sans que personne l'ait vue venir.

  LES DEUX RACCOURCIS VIENNENT DE JONATHAN, le 17 décembre 2026 : « souvent
  y a mabeautyplus dans leur mail ou un test à côté de leur prénom ». Ce
  sont des raccourcis de frappe, pas des règles : le serveur ne cherche que
  ce qu'on lui tape, et c'est un humain qui regarde la liste et décide.
*/
function ChercherUnCompte() {
  const [terme, setTerme] = React.useState('');
  const [cartes, setCartes] = React.useState<Carte[] | null>(null);
  const [enRoute, setEnRoute] = React.useState(false);
  const [souci, setSouci] = React.useState<string | null>(null);

  const chercher = async (mot: string) => {
    const propre = mot.trim();
    if (propre.length < 2) return;
    setEnRoute(true);
    setSouci(null);
    try {
      const r = await adminParcoursApi.chercherComptes(propre);
      setCartes(r.comptes);
    } catch (e) {
      setSouci(e instanceof Error ? e.message : 'Recherche impossible.');
      setCartes(null);
    } finally {
      setEnRoute(false);
    }
  };

  return (
    <div className="mb-6 rounded-2xl border border-mab-filet bg-mab-wash p-4">
      <p className="surtitre mb-2">Chercher un compte</p>
      <p className="mb-3 text-xs leading-relaxed text-ardoise-700">
        Pour marquer une thérapeute qui a une vraie fiche avec une cure
        signée : elle n'apparaît dans aucune des listes ci-dessous.
      </p>
      <form
        onSubmit={(e) => { e.preventDefault(); void chercher(terme); }}
        className="flex flex-wrap items-center gap-2"
      >
        <input
          type="search"
          value={terme}
          onChange={(e) => setTerme(e.target.value)}
          placeholder="Adresse e-mail ou prénom"
          className="min-w-56 flex-1 rounded-full border border-mab-filet bg-white px-4 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={enRoute || terme.trim().length < 2}
          className="rounded-full border border-mab-filet-aqua px-4 py-2 text-sm font-medium text-mab-aqua-texte hover:bg-white disabled:opacity-50"
        >
          {enRoute ? 'Recherche…' : 'Chercher'}
        </button>
        {['mabeautyplus', 'test'].map((mot) => (
          <button
            key={mot}
            type="button"
            disabled={enRoute}
            onClick={() => { setTerme(mot); void chercher(mot); }}
            className="rounded-full bg-mab-wash-2 px-3 py-1 text-xs text-mab-aqua-texte hover:bg-white disabled:opacity-50"
          >
            {mot}
          </button>
        ))}
      </form>

      {souci && <p className="mt-2 text-xs text-mab-rose-texte">{souci}</p>}

      {cartes && cartes.length === 0 && (
        <p className="mt-3 text-sm text-ardoise-700">Aucun compte ne correspond.</p>
      )}
      {cartes && cartes.length > 0 && (
        <div className="mt-3">
          <ListeDeComptes
            titre={`${cartes.length} compte${cartes.length > 1 ? 's' : ''} trouvé${cartes.length > 1 ? 's' : ''}`}
            aide="Les comptes d'administration ne sont jamais montrés ici. Au-delà de cinquante résultats, affinez le terme."
            cartes={cartes}
          />
        </div>
      )}
    </div>
  );
}

/*
  Une liste de comptes à trier, avec l'indice « peut-être un essai » et le
  bouton qui range un compte du bon côté.

  LE TRI SE FAIT LÀ OÙ ON REGARDE. Sortir la liste d'un côté et le réglage
  du rôle de l'autre obligerait à retrouver chaque adresse dans un second
  écran — cinquante fois. Le bouton est donc sur la ligne.

  LE RETOUR EN ARRIÈRE EST SUR LA LIGNE AUSSI, pour la même raison : une
  erreur de clic se répare là où elle a été faite, sans avoir à ouvrir la
  base.
*/
function ListeDeComptes({
  titre, aide, cartes,
}: { titre: string; aide: string; cartes: Carte[] }) {
  const essais = cartes.filter(peutEtreUnTest).length;
  /* Ce que cet écran a changé depuis le balayage, pour l'afficher aussitôt. */
  const [roles, setRoles] = React.useState<Record<string, 'user' | 'therapeute'>>({});
  const [enRoute, setEnRoute] = React.useState<string | null>(null);
  const [souci, setSouci] = React.useState<string | null>(null);

  const changer = async (c: Carte, role: 'user' | 'therapeute') => {
    setEnRoute(c.id);
    setSouci(null);
    try {
      await adminParcoursApi.role(c.id, role);
      setRoles((r) => ({ ...r, [c.id]: role }));
    } catch (e) {
      setSouci(e instanceof Error ? e.message : 'Changement impossible.');
    } finally {
      setEnRoute(null);
    }
  };
  return (
    <div className="mt-4">
      <p className="surtitre mb-2">{titre} — {cartes.length}</p>
      <p className="mb-2 max-w-texte text-xs leading-relaxed text-ardoise-700">{aide}</p>
      {essais > 0 && (
        <p className="mb-2 text-xs text-ardoise-700">
          {essais} ressemble{essais > 1 ? 'nt' : ''} à des comptes d'essai (adresse ou
          nom). C'est un indice, pas un verdict — vérifiez avant de conclure.
        </p>
      )}
      <div className="max-h-80 overflow-auto rounded-2xl border border-mab-filet">
        <table className="w-full text-xs">
          <thead className="sticky top-0 bg-mab-wash text-left text-mab-aqua-texte">
            <tr>
              <th className="p-2 font-semibold">Adresse</th>
              <th className="p-2 font-semibold">Nom</th>
              <th className="p-2 font-semibold">Inscrite le</th>
              <th className="p-2 font-semibold"> </th>
            </tr>
          </thead>
          <tbody>
            {cartes.map((c) => {
              /*
                Ce que cet écran vient de changer l'emporte sur ce que la
                base disait au moment du chargement — sinon un clic
                paraîtrait sans effet jusqu'à la prochaine recherche.
              */
              const estTherapeute = roles[c.id]
                ? roles[c.id] === 'therapeute'
                : c.role === 'therapeute';
              return (
                <tr key={c.email} className="border-t border-mab-filet">
                  <td className="p-2">{c.email}</td>
                  <td className="p-2">{c.nom || '—'}</td>
                  <td className="p-2 tabular-nums">{enJour(c.inscriteLe)}</td>
                  <td className="p-2">
                    <div className="flex items-center justify-end gap-2">
                      {peutEtreUnTest(c) && !estTherapeute && (
                        <span className="rounded-full bg-mab-wash-2 px-2 py-0.5 text-mab-aqua-texte">
                          essai ?
                        </span>
                      )}
                      {estTherapeute ? (
                        <>
                          <span className="rounded-full bg-mab-wash-2 px-2 py-0.5 font-semibold text-mab-aqua-texte">
                            thérapeute
                          </span>
                          <button
                            type="button"
                            disabled={enRoute === c.id}
                            onClick={() => void changer(c, 'user')}
                            className="text-mab-gris underline-offset-2 hover:underline disabled:opacity-50"
                          >
                            annuler
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={enRoute === c.id}
                          onClick={() => void changer(c, 'therapeute')}
                          className="whitespace-nowrap rounded-full border border-mab-filet-aqua px-3 py-1 font-medium text-mab-aqua-texte hover:bg-mab-wash disabled:opacity-50"
                        >
                          {enRoute === c.id ? '…' : 'C\'est une thérapeute'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {souci && (
        <p className="mt-2 text-xs text-mab-rose-texte">{souci}</p>
      )}
      <p className="mt-2 text-xs text-ardoise-700">
        Une thérapeute n'est jamais verrouillée, et ne gagne aucun pouvoir
        d'administration : elle voit l'application exactement comme une cliente.
      </p>
    </div>
  );
}

export default function RecalculDesAcces() {
  const [enCours, setEnCours] = React.useState<false | 'simulation' | 'ecriture'>(false);
  const [avancement, setAvancement] = React.useState(0);
  const [compte, setCompte] = React.useState<Compte | null>(null);
  const [exemples, setExemples] = React.useState<Exemple[]>([]);
  const [orphelines, setOrphelines] = React.useState<Carte[]>([]);
  const [sansContrat, setSansContrat] = React.useState<Carte[]>([]);
  const [erreur, setErreur] = React.useState<string | null>(null);
  const [mode, setMode] = React.useState<'simulation' | 'ecriture' | null>(null);
  /* Une simulation a-t-elle été menée à son terme ? Tant que non, on n'écrit pas. */
  const [simule, setSimule] = React.useState(false);

  const lancer = async (simulation: boolean) => {
    setEnCours(simulation ? 'simulation' : 'ecriture');
    setErreur(null);
    setCompte(null);
    setExemples([]);
    setOrphelines([]);
    setSansContrat([]);
    setAvancement(0);

    const cumul: Compte = { ...VIDE };
    const vus: Exemple[] = [];
    const sansFiche: Carte[] = [];
    const sansCure: Carte[] = [];
    let depuis: number | null = 0;

    try {
      const { data } = await supabase.auth.getSession();
      const jeton = data?.session?.access_token;
      if (!jeton) throw new Error('Session expirée. Reconnectez-vous.');

      /*
        On rappelle la route tant qu'elle annonce une suite. Le serveur
        avance par paquets parce que chaque cliente demande quatre lectures
        dans la V2 : deux cents d'un coup dépasseraient le temps accordé.
      */
      while (depuis !== null) {
        const reponse: Response = await fetch('/api/acces-recalcul', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jeton}` },
          body: JSON.stringify({ simulation, depuis }),
        });
        const resultat = await reponse.json();
        if (!reponse.ok) throw new Error(resultat?.erreur || 'Le recalcul a échoué.');

        for (const cle of Object.keys(cumul) as Array<keyof Compte>) {
          cumul[cle] += resultat.compte?.[cle] || 0;
        }
        for (const e of resultat.exemples || []) if (vus.length < 20) vus.push(e);
        for (const c of resultat.orphelines || []) sansFiche.push(c);
        for (const c of resultat.sansContrat || []) sansCure.push(c);

        setAvancement((n) => n + (resultat.traites || 0));
        setCompte({ ...cumul });
        setExemples([...vus]);
        setOrphelines([...sansFiche]);
        setSansContrat([...sansCure]);
        depuis = resultat.suivant;
      }
      setMode(simulation ? 'simulation' : 'ecriture');
      if (simulation) setSimule(true);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Le recalcul a échoué.');
    } finally {
      setEnCours(false);
    }
  };

  const total = compte
    ? Object.values(compte).reduce((s, n) => s + n, 0)
    : 0;

  return (
    <div className="rounded-2xl border border-mab-filet bg-white p-5">
      <div className="mb-2 flex items-center gap-2">
        <RefreshCw className="h-5 w-5 text-mab-aqua-texte" aria-hidden="true" />
        <h2 className="text-lg font-semibold text-ardoise-900">
          Recalculer les dates d'accès
        </h2>
      </div>
      <p className="mb-4 max-w-texte text-sm leading-relaxed text-ardoise-700">
        Relit la V2 pour chaque cliente et inscrit la date jusqu'à laquelle
        l'application est comprise dans sa cure. Commencez par simuler : rien
        n'est écrit, et vous voyez exactement ce qui changerait.
      </p>

      <div className="mb-4 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={enCours !== false}
          onClick={() => void lancer(true)}
          className="bouton-action px-6 disabled:opacity-60"
        >
          {enCours === 'simulation'
            ? <><Loader2 className="h-4 w-4 animate-spin" /> Simulation…</>
            : 'Simuler'}
        </button>
        <button
          type="button"
          disabled={enCours !== false || !simule}
          onClick={() => void lancer(false)}
          title={simule ? undefined : 'Simulez d\'abord : on regarde avant d\'écrire.'}
          className="bouton-second px-6 disabled:opacity-50"
        >
          {enCours === 'ecriture'
            ? <><Loader2 className="h-4 w-4 animate-spin" /> Écriture…</>
            : 'Écrire les dates'}
        </button>
      </div>

      {!simule && enCours === false && (
        <p className="mb-4 text-xs text-ardoise-700">
          « Écrire les dates » s'activera après une simulation complète.
        </p>
      )}

      <ChercherUnCompte />

      {enCours !== false && (
        <p className="mb-4 text-sm text-ardoise-700">
          {avancement} profil{avancement > 1 ? 's' : ''} parcouru{avancement > 1 ? 's' : ''}…
        </p>
      )}

      {erreur && (
        <div className="mb-4 flex gap-2 rounded-2xl border border-mab-filet-rose bg-mab-rose-wash p-3 text-sm text-mab-rose-texte">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{erreur}</span>
        </div>
      )}

      {compte && (
        <div>
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-ardoise-900">
            {enCours === false && <Check className="h-4 w-4 text-mab-succes" aria-hidden="true" />}
            {total} profil{total > 1 ? 's' : ''} parcouru{total > 1 ? 's' : ''}
            {mode === 'simulation' && enCours === false && ' — simulation, rien n\'a été écrit'}
          </p>

          <div className="overflow-hidden rounded-2xl border border-mab-filet">
            <table className="w-full text-sm">
              <tbody>
                {LIBELLES.map(([cle, titre, explication]) => (
                  <tr key={cle} className="border-b border-mab-filet last:border-0">
                    <td className="w-16 p-3 text-right align-top font-semibold tabular-nums text-ardoise-900">
                      {compte[cle]}
                    </td>
                    <td className="p-3">
                      <span className="font-medium text-ardoise-900">{titre}</span>
                      <span className="block text-xs text-ardoise-700">{explication}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {orphelines.length > 0 && (
            <ListeDeComptes
              titre="Aucune fiche dans la V2"
              aide={`Ces adresses ne correspondent à aucune cliente de la V2. Tant qu'elles n'ont pas été triées, le verrou ne doit pas s'ouvrir : une cliente de centre inscrite avec une autre adresse que celle de sa fiche se retrouverait dehors sans raison.`}
              cartes={orphelines}
            />
          )}

          {sansContrat.length > 0 && (
            <ListeDeComptes
              titre="Fiche trouvée, aucun contrat validé"
              aide="Elles existent bien dans la V2, mais aucune cure n'y est signée. À regarder au cas par cas."
              cartes={sansContrat}
            />
          )}

          {exemples.length > 0 && (
            <div className="mt-4">
              <p className="surtitre mb-2">Les calculs plus courts, à regarder</p>
              <div className="overflow-x-auto rounded-2xl border border-mab-filet-rose">
                <table className="w-full text-xs">
                  <thead className="bg-mab-rose-wash text-left text-mab-rose-texte">
                    <tr>
                      <th className="p-2 font-semibold">Cliente</th>
                      <th className="p-2 font-semibold">En base</th>
                      <th className="p-2 font-semibold">Calculé</th>
                      <th className="p-2 font-semibold">Cures</th>
                      <th className="p-2 font-semibold">Mois</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exemples.map((e) => (
                      <tr key={e.email} className="border-t border-mab-filet">
                        <td className="p-2">{e.email}</td>
                        <td className="p-2">{e.enBase?.slice(0, 10) || '—'}</td>
                        <td className="p-2">{e.calculee.slice(0, 10)}</td>
                        <td className="p-2">{e.cures}</td>
                        <td className="p-2">{e.mois ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-ardoise-700">
                Aucune de ces dates n'a été raccourcie. Elles sont montrées pour
                être vérifiées une par une dans la V2.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
