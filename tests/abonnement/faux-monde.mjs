/*
  Un faux monde : une base façon PostgREST et un faux Stripe, en mémoire.

  Le webhook ne sait pas qu'il est en essai. Il appelle `fetch` comme en
  production ; c'est `fetch` qu'on remplace, et rien d'autre. Aucun réseau,
  aucune clé réelle, aucune donnée de cliente.

  CE QUE LA FAUSSE BASE REPRODUIT FIDÈLEMENT, ET POURQUOI

  Deux comportements de PostgREST nous ont déjà coûté un bogue chacun :

   1. `Prefer: resolution=ignore-duplicates` renvoie une liste VIDE quand la
      clé existait déjà. C'est ce qui rend l'inscription d'un événement
      atomique.

   2. Un PATCH filtré applique son filtre AUSSI aux lignes qu'il renvoie.
      Une ligne qu'on vient de porter à la bonne date ne satisfait donc plus
      « vide ou plus ancienne », et la réponse est VIDE même quand
      l'écriture a réussi. C'est précisément ce qui avait rendu le filet du
      webhook aveugle le 17 décembre 2026.

  Si cette imitation s'écartait du vrai PostgREST sur ces deux points, le
  banc d'essai mentirait. Ils sont donc reproduits exprès, et commentés.
*/

export function fauxMonde({ profils = [], abonnements = {} } = {}) {
  const base = {
    profiles: profils.map((p) => ({ ...p })),
    stripe_evenements: [],
    parcours_acces_log: [],
  };
  const appels = [];

  const valeurFiltre = (v) => decodeURIComponent(v).replace(/^"|"$/g, '');

  /* Le sous-ensemble de PostgREST dont le webhook se sert réellement. */
  const correspond = (ligne, params) => {
    for (const [cle, brut] of params) {
      if (cle === 'select' || cle === 'limit' || cle === 'order' || cle === 'on_conflict') continue;
      if (cle === 'or') {
        const groupe = brut.replace(/^\(|\)$/g, '').split(',');
        const ok = groupe.some((cond) => {
          const [col, op, ...reste] = cond.split('.');
          const val = reste.join('.');
          if (op === 'is' && val === 'null') return ligne[col] == null;
          if (op === 'lt') {
            if (ligne[col] == null) return false;
            return new Date(ligne[col]).getTime() < new Date(valeurFiltre(val)).getTime();
          }
          throw new Error(`faux PostgREST : opérateur non géré « ${op} »`);
        });
        if (!ok) return false;
        continue;
      }
      const [op, ...reste] = brut.split('.');
      const val = reste.join('.');
      if (op === 'eq') { if (String(ligne[cle]) !== valeurFiltre(val)) return false; continue; }
      throw new Error(`faux PostgREST : opérateur non géré « ${op} »`);
    }
    return true;
  };

  const faux = async (url, options = {}) => {
    const u = new URL(String(url));
    const methode = (options.method || 'GET').toUpperCase();
    appels.push({ url: u.href, methode });

    /* ---------------------------------------------------------- Stripe --- */
    if (u.hostname === 'api.stripe.com') {
      const m = u.pathname.match(/^\/v1\/subscriptions\/(.+)$/);
      if (m) {
        const abo = abonnements[m[1]];
        if (!abo) {
          return new Response(JSON.stringify({ error: { message: 'No such subscription' } }),
            { status: 404, headers: { 'Content-Type': 'application/json' } });
        }
        return new Response(JSON.stringify(abo),
          { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      throw new Error(`faux Stripe : chemin non géré ${u.pathname}`);
    }

    /* -------------------------------------------------------- Supabase --- */
    const table = u.pathname.replace('/rest/v1/', '');
    if (!(table in base)) throw new Error(`fausse base : table inconnue « ${table} »`);
    const params = [...u.searchParams.entries()];
    const prefer = (options.headers?.Prefer || options.headers?.prefer || '');
    const corps = options.body ? JSON.parse(options.body) : null;
    const lignes = base[table];

    if (methode === 'GET') {
      const trouvees = lignes.filter((l) => correspond(l, params));
      return new Response(JSON.stringify(trouvees), { status: 200 });
    }

    if (methode === 'POST') {
      const neuves = Array.isArray(corps) ? corps : [corps];
      const ajoutees = [];
      for (const n of neuves) {
        const cle = u.searchParams.get('on_conflict');
        const existe = cle && lignes.some((l) => String(l[cle]) === String(n[cle]));
        if (existe && prefer.includes('ignore-duplicates')) continue; /* voir l'en-tête */
        lignes.push({ ...n });
        ajoutees.push({ ...n });
      }
      return new Response(JSON.stringify(ajoutees), { status: 200 });
    }

    if (methode === 'PATCH') {
      const touchees = lignes.filter((l) => correspond(l, params));
      for (const l of touchees) Object.assign(l, corps);
      /*
        Le filtre est réappliqué APRÈS modification pour construire la
        réponse — exactement comme le vrai PostgREST. C'est ce qui rend la
        réponse vide quand la ligne ne satisfait plus sa propre condition.
      */
      const renvoyees = touchees.filter((l) => correspond(l, params));
      return new Response(JSON.stringify(renvoyees), { status: 200 });
    }

    if (methode === 'DELETE') {
      const restantes = lignes.filter((l) => !correspond(l, params));
      base[table] = restantes;
      return new Response('[]', { status: 200 });
    }

    throw new Error(`fausse base : méthode non gérée ${methode}`);
  };

  return { base, appels, faux };
}
