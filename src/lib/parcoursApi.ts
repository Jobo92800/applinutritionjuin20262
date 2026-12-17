/*
  Appels aux fonctions Netlify du parcours audio.

  Le navigateur ne parle jamais directement aux tables du parcours : il envoie
  son jeton Supabase, et c'est le serveur qui décide (déblocage, adresses
  signées, comptage). Même principe que `webpush.ts` pour les notifications.
*/
import { supabase } from './supabase';
import type { FiltresRecettes } from './consigneRecettes';
import type { Palier } from './palier';

export class ParcoursApiError extends Error {
  code: string;
  statut: number;
  constructor(code: string, statut: number) {
    super(code);
    this.code = code;
    this.statut = statut;
  }
}

async function jeton(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  return data?.session?.access_token || null;
}

async function appeler<T>(route: string, corps: Record<string, unknown>): Promise<T> {
  const acces = await jeton();
  const reponse = await fetch(`/api/${route}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(acces ? { Authorization: `Bearer ${acces}` } : {}),
    },
    body: JSON.stringify(corps),
  });
  const donnees = await reponse.json().catch(() => ({}));
  if (!reponse.ok) throw new ParcoursApiError(donnees.erreur || 'erreur', reponse.status);
  return donnees as T;
}

/* ---------------------------------------------------------- Côté cliente --- */

export interface EtapeParcours {
  numero: number;
  terminee: boolean;
  accessible: boolean;
  // Présents seulement quand l'étape est accessible.
  id?: string;
  titre?: string;
  description?: string;
  pointsCles?: string[];
  defis?: string[];
  supportPdf?: string | null;
  /** Une fiche récapitulative existe pour la cure de la cliente (signée à l'ouverture de l'étape). */
  fiche?: boolean;
  boutons?: { text: string; url: string; enabled: boolean }[];
  /** La consigne alimentaire de la semaine, telle que l'épisode la prononce. */
  consigne?: string;
  filtres?: FiltresRecettes;
  vignette?: string | null;
  dureeSec?: number | null;
  position?: number;
  taux?: number;
  couverture?: string;
}

export interface EtatParcours {
  cliente: { prenom: string; cure: string; premiereFois: boolean };
  etapes: EtapeParcours[];
  total: number;
  terminees: number;
  disponible: number;
  seuil: number;
}

export const parcoursApi = {
  etat: (appareil: string) => appeler<EtatParcours>('parcours', { appareil }),
  audio: (numero: number, appareil: string) =>
    appeler<{ url: string; expireDans: number; dureeSec: number | null; fichePdf?: string | null; fichier?: string | null }>('audio', { numero, appareil }),
  progression: (charge: { numero: number; appareil: string; couverture: string; position: number; duree: number }) =>
    appeler<{ taux: number; terminee: boolean; deja?: boolean }>('progression', charge),
};

/* ---------------------------------------------------- Côté administration --- */

export type Cure = '3_month' | '6_month';

export interface ClienteParcours {
  id: string;
  prenom: string;
  email: string;
  cure: Cure;
  cureNom: string;
  statut: 'actif' | 'suspendu';
  terminees: number;
  total: number;
  appareils: number;
  appareilsMax: number;
  /** Le Palier fixé en centre. `null` : aucun, l'application le déduit. */
  palier: Palier | null;
  /*
    De quoi recalculer le Palier déduit, avec la même fonction que
    l'application cliente.

    L'écran pourrait afficher « aucun Palier » et s'arrêter là. Mais la
    cliente, elle, en reçoit toujours un : sans ces quatre champs,
    l'administratrice ne saurait pas lequel, et ne pourrait pas juger s'il
    faut en poser un autre.
  */
  profilNutrition: {
    gender: string | null;
    age: string | null;
    activityLevel: string | null;
    metabolism: string | null;
  };
}

export const adminParcoursApi = {
  liste: () => appeler<{ clientes: ClienteParcours[] }>('admin-parcours', { action: 'liste' }),
  creer: (c: { prenom: string; nom?: string; email: string; parcours: Cure; motDePasse?: string }) =>
    appeler<{ cliente: { id: string }; invitation: { envoye: boolean; motDePasseDefini?: boolean }; existante?: boolean }>(
      'admin-parcours', { action: 'creer', ...c }
    ),
  modifier: (
    id: string,
    /* `palier: null` retire le Palier posé : la cliente repasse sur le déduit. */
    champs: { statut?: 'actif' | 'suspendu'; cure?: Cure; reinitialiserAppareils?: boolean; palier?: Palier | null },
  ) =>
    appeler<object>('admin-parcours', { action: 'modifier', id, ...champs }),
  validerEtape: (id: string) => appeler<{ numero: number }>('admin-parcours', { action: 'valider-etape', id }),
  renvoyerInvitation: (id: string) => appeler<object>('admin-parcours', { action: 'renvoyer-invitation', id }),
  urlEnvoi: (chemin: string) => appeler<{ url: string; chemin: string }>('admin-parcours', { action: 'url-envoi', chemin }),
  /*
    Chercher un compte de l'application par adresse ou par nom. Le terme
    vient de l'administratrice : le code ne devine jamais qui est un essai.
  */
  chercherComptes: (terme: string) =>
    appeler<{ comptes: Array<{
      id: string; email: string; nom: string | null;
      inscriteLe: string | null; role: string;
    }> }>('admin-parcours', { action: 'chercher', terme }),

  /*
    Marquer un compte comme thérapeute, ou le rendre à son état de cliente.
    Deux valeurs seulement : `admin` ne passe pas par ici, et le serveur
    refuse de toucher à un compte qui l'est déjà.
  */
  role: (id: string, role: 'user' | 'therapeute') =>
    appeler<{ id: string; role: string }>('admin-parcours', { action: 'role', id, role }),
  ficheMaj: (id: string, cure: Cure, fichier: string | null) =>
    appeler<{ fiches: Record<string, string> }>('admin-parcours', { action: 'fiche-maj', id, cure, fichier }),
  etapesAdmin: () =>
    appeler<{ etapes: { id: string; parcours_code: string; numero: number; titre: string; fichier: string | null; fiche: boolean }[] }>('admin-parcours', { action: 'parcours' }),
  etapeMaj: (id: string, champs: { fichier?: string; dureeSec?: number; actif?: boolean }) =>
    appeler<object>('admin-parcours', { action: 'etape-maj', id, ...champs }),
  ecouter: (id: string) => appeler<{ url: string; titre: string }>('admin-parcours', { action: 'ecouter', id }),
  importerClientes: () =>
    appeler<{ crees: number; completes: number; progressions: number; ignores: { email: string; raison: string }[]; echecs: { email: string; raison: string }[]; hachages: boolean }>(
      'admin-parcours', { action: 'importer-clientes' }
    ),
  migrerAudio: () =>
    appeler<{ copies: number; ignores: number; echecs: { id: string; titre: string; raison: string }[] }>('admin-parcours', { action: 'migrer-audio' }),
};
