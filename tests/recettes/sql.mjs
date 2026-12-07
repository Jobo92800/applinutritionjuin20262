/*
  Rejoue, sur un PostgreSQL réel (PGlite, en mémoire), le schéma des recettes
  tel qu'il est en production, puis les scripts 5 et 6. Le but n'est pas de
  tester la base de Jonathan : c'est de ne plus lui envoyer un script qui
  échoue à la troisième ligne.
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

for (const [nom, fichier] of [
  ['5', '5 - Recettes au format v2.sql'],
  ['6', '6 - Deux premieres recettes v2.sql'],
]) {
  try {
    await db.exec(sansRls(lire(fichier)));
    console.log(`  ok    script ${nom}`);
  } catch (e) {
    console.log(`  ÉCHEC script ${nom} : ${e.message}`);
    process.exit(1);
  }
}

// Rejouable : le 6 une seconde fois ne doit pas dupliquer.
await db.exec(sansRls(lire('6 - Deux premieres recettes v2.sql')));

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

const v1 = await db.query(`select count(*)::int as n from recipes where format='v1'`);
const tot = await db.query(`select count(*)::int as n from recipes`);
const ok = v1.rows[0].n === 2 && tot.rows[0].n === 4 && r.rows.length === 2
  && r.rows.every((x) => Number(x.paliers) === 4);
console.log(`\nv1 intactes : ${v1.rows[0].n}/2 · total : ${tot.rows[0].n}/4 · recettes v2 : ${r.rows.length}/2`);
console.log(ok ? 'Les scripts SQL passent sur PostgreSQL.' : 'ÉCHEC : le résultat ne correspond pas.');
process.exit(ok ? 0 : 1);
