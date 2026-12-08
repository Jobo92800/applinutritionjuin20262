/*
  L'accès : jusqu'à quand l'application est ouverte à cette cliente.

  Le serveur (`/api/acces`) va lire la cure dans la base de l'application
  thérapeute, inscrit la date de fin sur le profil, et renvoie les deux
  droits — la cure et l'abonnement. C'est `acces.ts` qui dit ensuite si la
  porte est ouverte : ici, on ne fait que transporter les faits.

  Une règle à garder : cet appel ne doit jamais empêcher quoi que ce soit.
  S'il échoue — réseau coupé, serveur en panne, base thérapeute injoignable —
  la fonction renvoie `null` et l'application continue comme si de rien
  n'était. Ne pas savoir n'est pas une raison de fermer la porte.
*/
import { supabase } from './supabase';
import type { DroitsDacces } from './acces';

export interface OrigineDeLaCure {
  /* D'où vient la date : `v2` (lue dans la base thérapeute), `base` (celle
     déjà inscrite sur le profil), `sans-cure`, `v2-eteinte`, `v2-indisponible`. */
  origine: string;
  cures: number;
  derniereSeance: string | null;
  /* Les mois accordés par le parcours de la V2 : 3, 6, ou `null` si inconnu. */
  mois: number | null;
}

export interface EtatDacces extends DroitsDacces {
  cure?: OrigineDeLaCure;
}

async function jeton(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || null;
}

/*
  Relève l'état de l'accès. Renvoie `null` si on n'a pas pu savoir — jamais
  une exception, jamais un objet à moitié rempli.
*/
export async function releverLAcces(): Promise<EtatDacces | null> {
  try {
    const acces = await jeton();
    if (!acces) return null;
    const reponse = await fetch('/api/acces', {
      headers: { Authorization: `Bearer ${acces}` },
    });
    if (!reponse.ok) return null;
    return (await reponse.json()) as EtatDacces;
  } catch {
    return null;
  }
}
