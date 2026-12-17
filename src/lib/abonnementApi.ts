/*
  L'abonnement, côté navigateur : deux portes vers Stripe.

  Ce fichier ne sait rien faire d'autre que demander une adresse au serveur
  et y envoyer la cliente. **Aucun numéro de carte, aucune clé Stripe, aucun
  montant** ne passe par ici — la page de paiement appartient à Stripe, et
  le prix vit dans son catalogue.

  Et surtout : rien ici n'ouvre un accès. La cliente revient de Stripe sur
  une page de remerciement qui ne prouve rien ; seul le webhook, appelé par
  Stripe avec une signature, inscrit une date.
*/
import { supabase } from './supabase';

async function jeton(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || null;
}

export interface Refus {
  /* `deja-abonnee`, `comprise-dans-la-cure`, `jamais-abonnee`, ou autre. */
  erreur: string;
  message?: string;
  jusqu_au?: string;
}

/*
  Le résultat d'une demande : soit une adresse où aller, soit un refus
  explicable à la cliente, soit `null` quand on n'a pas pu savoir.
*/
export type Depart = { url: string } | { refus: Refus } | null;

async function demander(route: string, charge: object = {}): Promise<Depart> {
  try {
    const acces = await jeton();
    if (!acces) return null;
    const reponse = await fetch(route, {
      method: 'POST',
      headers: { Authorization: `Bearer ${acces}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(charge),
    });
    const corps = await reponse.json().catch(() => null);
    if (reponse.ok && corps?.url) return { url: corps.url as string };
    if (corps?.erreur) return { refus: corps as Refus };
    return null;
  } catch {
    return null;
  }
}

/*
  Ouvre une page de paiement Stripe.

  `renonciation` porte la demande expresse d'exécution immédiate et la
  reconnaissance de la perte du droit de rétractation (L221-28). Le serveur
  refuse le paiement sans elle — ce n'est pas l'écran qui décide, parce qu'un
  écran se contourne et qu'il s'agit du consentement d'une cliente.
*/
export const ouvrirLePaiement = () =>
  demander('/api/abonnement-creer', { renonciation: true });

/** Ouvre le portail Stripe : factures, carte, résiliation. */
export const ouvrirLePortail = () => demander('/api/abonnement-portail');
