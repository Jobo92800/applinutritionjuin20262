/*
  Rejoue les scripts SQL de production sur un vrai PostgreSQL (PGlite, en
  mémoire), à partir du schéma tel qu'il est en ligne.

  Le but n'est pas de tester la base de production : c'est de ne plus envoyer
  un script qui échoue à la troisième ligne. Deux l'ont fait — un type de
  colonne, puis un index unique partiel que le `on conflict` ne nommait pas.
  Les deux auraient été attrapés ici.
*/
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const W = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const db = new PGlite();

// Le squelette de `recipes` tel que les migrations v1 l'ont laissé.
await db.exec(`
  create table recipes (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    description text,
    image text,
    difficulty text not null check (difficulty in ('facile','moyen','difficile')),
    prep_time integer not null,
    servings integer not null,
    category text not null,
    ingredients jsonb not null default '[]',
    steps text[] not null default '{}',
    nutrition jsonb not null default '{}',
    created_by uuid,
    created_at timestamptz default now(),
    updated_at timestamptz default now(),
    categories text[] default '{}',
    dietary_preferences text[] default '{}',
    variants jsonb default '[]'::jsonb
  );
  create table profiles (id uuid primary key default gen_random_uuid());

  create table podcasts (
    id uuid primary key default gen_random_uuid(),
    title text not null,
    description text,
    audio_url text not null,
    duration integer not null default 0,
    category text not null,
    display_order integer not null default 0,
    consigne text,
    filtres jsonb not null default '{}'::jsonb
  );
`);

/*
  Les étapes du parcours telles qu'elles sont en production : trois ne portent
  que des catégories de repas (semaines 2, 3 et 4), les trois autres trient
  vraiment. C'est exactement ce que le script 4 doit distinguer.
*/
await db.exec(`
  insert into podcasts (title, audio_url, category, display_order, consigne, filtres) values
   ('Introduction','a','parcours',0,'Posez les bases.',
     '{"preferences":["Sans féculent"],"categories":["Déjeuner","Dîner"],"caloriesMax":400}'),
   ('Semaine 1','a','parcours',1,'Sans féculent le soir.',
     '{"preferences":["Sans féculent"]}'),
   ('Semaine 2','a','parcours',2,'Les féculents au déjeuner, pas au dîner.',
     '{"categories":["Déjeuner","Dîner","Plat principal"]}'),
   ('Semaine 3','a','parcours',3,'Gardez le rythme.',
     '{"categories":["Déjeuner","Plat principal"]}'),
   ('Semaine 4','a','parcours',4,'Variez les sources.',
     '{"categories":["Dîner","Plat principal"]}'),
   ('Semaine 5','a','parcours',5,'Allégez le soir.',
     '{"caloriesMax":450}');
`);

// Deux recettes v1, pour vérifier que la migration ne les abîme pas.
await db.exec(`
  insert into recipes (title, difficulty, prep_time, servings, category, steps)
  values ('Ancienne 1','facile',10,1,'Déjeuner', array['étape']),
         ('Ancienne 2','moyen',15,2,'Dîner', array['étape']);
`);

const lire = (f) => readFileSync(join(W, 'docs', 'sql-production', f), 'utf8');

// Les politiques RLS et les `grant` n'ont pas de sens ici : on les retire.
const sansRls = (sql) => sql
  .replace(/\bdrop policy[\s\S]*?;/gi, '')
  .replace(/\bcreate policy[\s\S]*?;/gi, '')
  .replace(/\balter table \w+ enable row level security\s*;/gi, '')
  .replace(/\bgrant [\s\S]*?;/gi, '');

const SCRIPTS = [
  ['4', '4 - Filtres de semaine sans effet.sql'],
  ['5', '5 - Recettes au format v2.sql'],
  ['6', '6 - Deux premieres recettes v2.sql'],
  ['7', '7 - Vingt recettes v2.sql'],
  ['8', '8 - Saison et cuisson des recettes v1.sql'],
  ['9', '9 - Nombre de personnes du foyer.sql'],
];

/*
  Chaque script tourne dans sa propre session, parce que c'est ainsi qu'il
  sera passé : un Run dans l'éditeur SQL de Supabase ouvre une session neuve.
  Ici la session est la même d'un bout à l'autre, et les tables temporaires
  qu'un script crée survivraient à sa fin — `discard temp` remet l'état que
  le script trouvera en vrai.
*/
const jouer = async (nom, fichier, passe = '') => {
  try {
    await db.exec('discard temp;');
    await db.exec(sansRls(lire(fichier)));
    console.log(`  ok    script ${nom}${passe}`);
  } catch (e) {
    console.log(`  ÉCHEC script ${nom}${passe} : ${e.message}`);
    process.exit(1);
  }
};

for (const [nom, fichier] of SCRIPTS) await jouer(nom, fichier);

/* Rejouables : une seconde passe ne doit rien changer. */
for (const [nom, fichier] of SCRIPTS) await jouer(nom, fichier, ' (rejoué)');

/* Script 4 : les filtres qui ne triaient rien sont vides, les autres intacts. */
const f = await db.query(`
  select title, filtres::text as filtres, consigne
    from podcasts order by display_order
`);
const parTitre = Object.fromEntries(f.rows.map((r) => [r.title, r]));
const videes = ['Semaine 2', 'Semaine 3', 'Semaine 4']
  .every((t) => parTitre[t].filtres === '{}');
const gardees = ['Introduction', 'Semaine 1', 'Semaine 5']
  .every((t) => parTitre[t].filtres !== '{}');
const consignes = f.rows.every((r) => r.consigne && r.consigne.length > 0);
console.log(`\nScript 4 — filtres sans effet vidés : ${videes ? 'oui' : 'NON'}`);
console.log(`Script 4 — filtres qui trient gardés : ${gardees ? 'oui' : 'NON'}`);
console.log(`Script 4 — consignes conservées : ${consignes ? '6/6' : 'PERDUES'}`);

const r = await db.query(`
  select reference, status, format, array_length(steps,1) as etapes,
         array_length(categories,1) as cats,
         jsonb_object_keys_count(tiers) as x
  from recipes where format='v2' order by reference
`).catch(async () => db.query(`
  select reference, status, format,
         array_length(steps,1) as etapes,
         array_length(categories,1) as cats,
         (select count(*) from jsonb_object_keys(tiers)) as paliers
  from recipes where format='v2' order by reference
`));
console.table(r.rows);

/*
  Combien de recettes v2 les scripts prétendent-ils insérer ?

  On compte les références qu'ils portent au lieu d'écrire le nombre ici :
  le jour où un lot de recettes s'ajoute, le banc suit tout seul. Un nombre
  recopié à la main, lui, serait oublié une fois sur deux — et un banc qu'on
  doit corriger après chaque ajout finit par être corrigé sans être lu.
*/
const attendues = new Set();
for (const [, fichier] of SCRIPTS) {
  for (const m of lire(fichier).matchAll(/values \('(REC-\d+)'/g)) attendues.add(m[1]);
}

/*
  Script 8 — la saison et la cuisson des recettes v1.

  Ses `update` visent les identifiants de la production, que ce banc ne
  contient pas : les rejouer ici ne touche aucune ligne, et le banc ne
  prouverait que la syntaxe. Or ce qui peut casser est ailleurs. Le script
  FUSIONNE un bloc jsonb dans `filters` (`||`) au lieu de l'écraser, parce
  que douze recettes v1 porteront bientôt des exclusions posées à la main
  dans l'écran d'administration. Un `set filters = '{…}'` les effacerait
  sans un mot.

  On prend donc le premier `update` du script, on lui fabrique une recette
  qui porte son identifiant ET un bloc `filters` préexistant, et on vérifie
  qu'après passage le bloc d'origine est toujours là.
*/
const script8 = lire('8 - Saison et cuisson des recettes v1.sql');
const premier = script8.match(/^update recipes[\s\S]*?where id = '([0-9a-f-]{36})';/m);
let fusionOk = false, saisonsOk = false;
if (!premier) {
  console.log('\nScript 8 — AUCUN update trouvé : le script a changé de forme.');
} else {
  await db.exec(`
    insert into recipes (id, title, difficulty, prep_time, servings, category, steps, filters)
    values ('${premier[1]}', 'Témoin v1', 'facile', 10, 1, 'Déjeuner', array['étape'],
            '{"exclusions": ["Sans gluten"], "budget": "Économique"}'::jsonb);
  `);
  await db.exec(sansRls(premier[0]));
  const t = await db.query(`select filters from recipes where id = '${premier[1]}'`);
  const f = t.rows[0].filters;
  fusionOk = Array.isArray(f.exclusions) && f.exclusions[0] === 'Sans gluten'
    && f.budget === 'Économique';
  saisonsOk = Array.isArray(f.seasons) && f.seasons.length > 0
    && Array.isArray(f.cookingModes) && f.cookingModes.length > 0;
  console.log(`\nScript 8 — exclusions et budget préservés : ${fusionOk ? 'oui' : 'NON'}`);
  console.log(`Script 8 — saison et cuisson posées : ${saisonsOk ? 'oui' : 'NON'}`);
}

/*
  Et les quarante-deux lignes doivent viser quarante-deux recettes
  distinctes : un identifiant répété voudrait dire qu'une recette a pris la
  saison d'une autre.
*/
const ids8 = [...script8.matchAll(/where id = '([0-9a-f-]{36})'/g)].map((m) => m[1]);
const ids8Uniques = new Set(ids8).size === ids8.length;
console.log(`Script 8 — ${ids8.length} recettes, identifiants distincts : ${ids8Uniques ? 'oui' : 'NON'}`);

/*
  Script 9 — le nombre de personnes du foyer.

  Ce qu'on vérifie n'est pas que la colonne existe (un `add column` qui
  échoue ferait tomber le script bien avant), mais que sa contrainte MORD.
  Une borne déclarée et non appliquée est pire qu'aucune borne : le code
  cesse de s'en méfier, et un 0 arrivé par une autre porte viderait la liste
  de courses de toutes ses quantités.
*/
await db.exec(`insert into profiles (id) values (gen_random_uuid())`);
const parDefaut = await db.query(`select foyer_personnes as n from profiles limit 1`);
console.log(`\nScript 9 — défaut à 1 personne : ${parDefaut.rows[0].n === 1 ? 'oui' : 'NON'}`);

let borneTient = false;
try {
  await db.exec(`insert into profiles (id, foyer_personnes) values (gen_random_uuid(), 5)`);
} catch {
  borneTient = true;
}
let zeroRefuse = false;
try {
  await db.exec(`insert into profiles (id, foyer_personnes) values (gen_random_uuid(), 0)`);
} catch {
  zeroRefuse = true;
}
console.log(`Script 9 — 5 personnes refusées : ${borneTient ? 'oui' : 'NON'}`);
console.log(`Script 9 — 0 personne refusée : ${zeroRefuse ? 'oui' : 'NON'}`);

const v1 = await db.query(`select count(*)::int as n from recipes where format='v1'`);
const tot = await db.query(`select count(*)::int as n from recipes`);
const manquantes = [...attendues].filter((ref) => !r.rows.some((x) => x.reference === ref));
const ok = v1.rows[0].n === 3 && tot.rows[0].n === 3 + attendues.size
  && r.rows.length === attendues.size && manquantes.length === 0
  && r.rows.every((x) => Number(x.paliers) === 4)
  && videes && gardees && consignes
  && fusionOk && saisonsOk && ids8Uniques
  && parDefaut.rows[0].n === 1 && borneTient && zeroRefuse;
if (manquantes.length) console.log(`  références absentes : ${manquantes.join(', ')}`);
console.log(`\nv1 intactes : ${v1.rows[0].n}/3 · total : ${tot.rows[0].n}/${3 + attendues.size} · recettes v2 : ${r.rows.length}/${attendues.size}`);
console.log(ok ? 'Les scripts SQL passent sur PostgreSQL.' : 'ÉCHEC : le résultat ne correspond pas.');
process.exit(ok ? 0 : 1);
