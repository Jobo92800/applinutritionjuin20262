/*
  Contrôles du scan photo : node tests/scan-photo/run.mjs

  CE QUI SE JOUE ICI, c'est une facture chez OpenAI et des photos de clientes.

  Le 18 décembre 2026, en sondant la production, j'ai trouvé la porte ouverte :
  Supabase refusait bien les appels sans jeton, mais acceptait LA CLÉ PUBLIQUE
  DU NAVIGATEUR — celle qui est écrite en clair dans le fichier JavaScript du
  site, lisible par quiconque ouvre l'application. N'importe qui pouvait donc
  appeler la fonction autant de fois qu'il voulait, et chaque appel était
  facturé sur le compte de MAbeautyplus.

  L'écran était caché ; la fonction, elle, était vivante. C'est la leçon à ne
  pas perdre : cacher un bouton ne ferme pas une porte.

  Ces contrôles lisent les fichiers. Ils ne remplacent pas la sonde en
  production — ils garantissent que la vérification n'est pas retirée par
  mégarde, et qu'aucune photo ne repart en base.
*/
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ICI = dirname(fileURLToPath(import.meta.url));
const lire = (p) => readFileSync(join(ICI, '../..', p), 'utf8');

const T = [];
const p = (nom, ok, detail) => T.push([nom, !!ok, detail]);

const fonction = lire('supabase/functions/analyze-food/index.ts');
const ecran = lire('src/components/FoodAnalysis.tsx');
const migration = lire('supabase/migrations/20261218120000_scan_photo_quota.sql');

/* --- 1. La porte ------------------------------------------------------- */
/*
  Un jeton signé par le projet ne suffit pas : la clé publique du navigateur
  en est un. Il faut demander à Supabase À QUI il appartient — la clé publique
  n'appartient à personne.
*/
p('la fonction demande à qui appartient le jeton',
  /\/auth\/v1\/user/.test(fonction));
p('et refuse si ce n\'est pas une vraie cliente',
  /pas-une-cliente/.test(fonction));
p('elle refuse aussi un appel sans jeton du tout',
  /jeton-absent/.test(fonction));
p('l\'identité vient de la réponse de Supabase, pas du corps de la requête',
  /const userId[^=]*= qui\?\.id/.test(fonction));

/* --- 2. Trois par jour -------------------------------------------------- */
p('la limite est de trois',
  /SCANS_PAR_JOUR = 3/.test(fonction));
p('le compteur est interrogé avant d\'appeler OpenAI',
  fonction.indexOf('scans_photo?select=id') < fonction.indexOf('api.openai.com'));
p('un dépassement répond 429 et non une erreur muette',
  /json\(429, \{\s*error: "quota-du-jour"/.test(fonction));
p('le scan n\'est décompté qu\'APRÈS la réponse d\'OpenAI',
  fonction.indexOf('api.openai.com') < fonction.lastIndexOf('db("scans_photo"'));
p('le jour compté est celui de Paris, pas le jour UTC',
  /timeZone: "Europe\/Paris"/.test(fonction));

/*
  LA TABLE DU COMPTEUR N'A AUCUNE POLITIQUE. Une cliente qui pourrait y
  écrire se redonnerait des scans ; une cliente qui pourrait y effacer aussi.
  Seule la clé de service y touche.
*/
p('le compteur est protégé par RLS',
  /alter table scans_photo enable row level security/.test(migration));
p('et aucune politique ne l\'ouvre aux clientes',
  !/create policy[^;]*scans_photo/i.test(migration));

/* --- 3. Les photos ------------------------------------------------------ */
/*
  `image_url` ne contenait pas une adresse mais la photo elle-même, en base64,
  dans une colonne texte. Jonathan, le 18 décembre 2026 : une question posée
  devant un rayon n'a pas besoin de survivre à la réponse.
*/
p('les photos déjà enregistrées sont effacées',
  /update food_analyses set image_url = ''/.test(migration));
/*
  ET LA MIGRATION NE DOIT PAS ÉCHOUER LÀ OÙ LA TABLE N'EXISTE PAS. En
  production, `food_analyses` n'a jamais été créée : sa migration est dans le
  dépôt mais n'a jamais été passée. Le nettoyage est donc gardé.
*/
p('le nettoyage est gardé par une vérification d\'existence',
  /to_regclass\('public\.food_analyses'\) is not null/.test(migration));
p('l\'application n\'écrit plus la photo en base',
  !/image_url: imagePreview/.test(ecran));
p('et ne l\'affiche plus dans l\'historique',
  !/src=\{item\.image_url\}/.test(ecran));

/* --- 4. Le coût --------------------------------------------------------- */
/*
  Le levier de coût est la TAILLE ENVOYÉE, pas le nom du modèle : les mesures
  de 2026 montrent que les modèles « mini » facturent les images avec un
  multiplicateur de jetons bien plus élevé, et qu'une même photo peut y coûter
  plus cher. 1024 px, et pas moins : il faut pouvoir lire une étiquette.
*/
p('la photo est réduite avant l\'envoi',
  /const reduire = /.test(ecran) && /cote = 1024/.test(ecran));
p('c\'est bien la photo réduite qui part, pas l\'aperçu d\'origine',
  /await reduire\(imageFile\)/.test(ecran) && !/imagePreview\.split\(','\)\[1\]/.test(ecran));
p('la consommation réelle de chaque appel est enregistrée',
  /jetons_envoyes: usage\.prompt_tokens/.test(fonction));
p('la table garde de quoi mesurer le coût',
  /jetons_envoyes integer/.test(migration) && /modele text/.test(migration));

/* --- 5. L'outil à usage unique ------------------------------------------ */
/*
  Jonathan, le 18 décembre 2026 : « outil à usage unique, on verra pour
  améliorer plus tard une fois qu'elle sera en ligne et testée par les
  utilisateurs ».

  L'historique n'a JAMAIS fonctionné — la table `food_analyses` n'a jamais été
  créée dans ce projet. On ne retire donc rien à personne. Ces contrôles
  garantissent qu'on ne le remet pas par réflexe : tant qu'aucune cliente n'a
  dit en avoir besoin, l'écran ne doit rien écrire en base.
*/
p('l\'écran n\'écrit plus rien en base',
  !/supabase\.from\('food_analyses'\)/.test(ecran));
p('il n\'y a plus d\'onglet historique',
  !/tab === 'history'/.test(ecran) && !/setTab/.test(ecran));
p('ni de bouton de sauvegarde',
  !/Sauvegarder dans l/.test(ecran));
p('le seul geste qui reste est de reprendre une photo',
  /Nouvelle photo/.test(ecran));

/* --- 6. L'écran est bien ouvert ------------------------------------------ */
/*
  Rouvert le 18 décembre 2026, après la porte fermée, le quota posé et
  l'avertissement de Flora mis en haut de l'écran. Si quelqu'un repasse le
  drapeau à `false`, ces contrôles le diront plutôt que de laisser l'écran
  disparaître en silence.
*/
const drapeaux = readFileSync(new URL('../../src/lib/fonctionnalites.ts', import.meta.url), 'utf8');
const aide = readFileSync(new URL('../../src/components/Aide.tsx', import.meta.url), 'utf8');
const guide = readFileSync(new URL('../../docs/guide-cliente/guide.html', import.meta.url), 'utf8');

p('l\'écran est ouvert aux clientes',
  /export const ANALYSE_PHOTO = true/.test(drapeaux));
p('l\'aide de l\'application explique l\'écran',
  /Analyse calorique par photo/.test(aide) && /Trois analyses par jour/.test(aide));
p('le guide cliente aussi, sans parler d\'un historique disparu',
  /Analyse calorique par photo/.test(guide) && !/Sauvegarder dans l'historique/.test(guide));

/* --- 7. Ce qui est dit à la cliente ------------------------------------- */
p('l\'avertissement de Flora est là',
  /C'est une estimation, pas une mesure/.test(ecran));
p('le prompt demande de LIRE l\'étiquette plutôt que de deviner',
  /UTILISE LES VALEURS QUI Y SONT ÉCRITES/.test(fonction));
/*
  ET L'ÉCRAN DOIT LE DIRE. « 94 kcal, c'est écrit sur le pot » et « environ
  94 kcal, à vue de nez » s'affichent avec les mêmes chiffres et la même
  assurance. Sans cette ligne, la cliente ne peut pas savoir lequel des deux
  elle regarde — et c'est ce qui décide si elle doit s'y fier.

  (Ce contrôle-là était une tautologie à sa première écriture, et il cachait
  que l'écran ignorait purement et simplement la réponse de la fonction.)
*/
p('la fonction dit si l\'étiquette a été lue ou estimée',
  /etiquetteLue/.test(fonction));
p('et l\'écran le montre à la cliente',
  /Valeurs lues sur l/.test(ecran) && /Valeurs estimées/.test(ecran));
p('le quota se dit en français, pas en code',
  /analyses du jour/.test(ecran));

/* --- résultat ----------------------------------------------------------- */
let echecs = 0;
for (const [nom, ok, detail] of T) {
  if (!ok) echecs++;
  console.log(`${ok ? '  ok  ' : '  ÉCHEC'} ${nom}${detail && !ok ? ` — ${detail}` : ''}`);
}
console.log(`\n${T.length - echecs}/${T.length} contrôles passés.`);
process.exit(echecs ? 1 : 0);
