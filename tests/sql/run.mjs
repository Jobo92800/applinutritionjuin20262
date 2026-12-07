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

const v1 = await db.query(`select count(*)::int as n from recipes where format='v1'`);
const tot = await db.query(`select count(*)::int as n from recipes`);
const manquantes = [...attendues].filter((ref) => !r.rows.some((x) => x.reference === ref));
const ok = v1.rows[0].n === 2 && tot.rows[0].n === 2 + attendues.size
  && r.rows.length === attendues.size && manquantes.length === 0
  && r.rows.every((x) => Number(x.paliers) === 4)
  && videes && gardees && consignes;
if (manquantes.length) console.log(`  références absentes : ${manquantes.join(', ')}`);
console.log(`\nv1 intactes : ${v1.rows[0].n}/2 · total : ${tot.rows[0].n}/${2 + attendues.size} · recettes v2 : ${r.rows.length}/${attendues.size}`);
console.log(ok ? 'Les scripts SQL passent sur PostgreSQL.' : 'ÉCHEC : le résultat ne correspond pas.');
process.exit(ok ? 0 : 1);
