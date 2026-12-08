/*
  Calculer à la main la fin de cure d'une vraie cliente.

  Sert à répondre à une seule question : la date que l'application nutrition
  calcule tombe-t-elle au bon moment pour cette cliente-là ?

  On ouvre sa fiche dans l'application thérapeute, on relève deux choses — la
  date de signature de la cure et son parcours audio —, on les passe ici, et
  on compare. Aucune connexion, aucun mot de passe, aucune base : ce sont les
  fonctions réellement déployées qui calculent, pas une copie.

  Exemple :
    node tests/acces/a-la-main.mjs --signature 2026-10-07 --parcours 6 --derniere 2026-11-25

    --signature   la date de validation du programme (AAAA-MM-JJ)
    --parcours    3 ou 6, la durée du parcours audio lue sur la fiche
    --derniere    la date de sa dernière séance venue (facultatif)
*/
import {
  moisAccordes,
  ajouterMois,
  MARGE_APRES_DERNIERE_SEANCE_JOURS,
} from '../../netlify/lib/cure-v2.js';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  args[String(process.argv[i]).replace(/^--/, '')] = process.argv[i + 1];
}

const signature = args.signature;
const derniere = args.derniere;

/* On accepte ce que la thérapeute lit à l'écran — « 6 mois », « 6 » — et le
   code brut de la V2, « B » ou « C », pour qui regarde la base. */
const brut = String(args.parcours ?? '').trim().toUpperCase();
const mois = moisAccordes({
  parcoursAudio: brut === 'B' || brut === 'C' ? brut : null,
  cure: /^[136]$/.test(brut.replace(/\s*MOIS$/, '')) ? `${brut.replace(/\s*MOIS$/, '')}_month` : null,
});

if (!signature || !mois) {
  console.error(
    "\nIl manque la date de signature ou le parcours.\n\n"
      + "  node tests/acces/a-la-main.mjs --signature 2026-10-07 --parcours 6 --derniere 2026-11-25\n\n"
      + "  --signature  la date de validation du programme (AAAA-MM-JJ)\n"
      + "  --parcours   3 ou 6 (ou le code B / C de la base)\n"
      + "  --derniere   la dernière séance venue (facultatif)\n",
  );
  process.exit(1);
}

const jour = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '—');

const finParcours = ajouterMois(new Date(`${signature}T00:00:00Z`), mois);

let finSeance = null;
if (derniere) {
  const d = new Date(`${derniere}T00:00:00Z`);
  if (!Number.isNaN(d.getTime())) {
    finSeance = new Date(d.getTime() + MARGE_APRES_DERNIERE_SEANCE_JOURS * 86400000);
  }
}

const candidates = [
  { nom: 'le parcours (signature + durée)', date: finParcours },
  { nom: 'le filet    (dernière séance + 1 mois)', date: finSeance },
].filter((c) => c.date);

const gagnante = candidates.reduce((a, b) => (b.date > a.date ? b : a));

console.log('');
console.log(`  Cure signée le .......... ${jour(signature)}`);
console.log(`  Parcours accordé ........ ${mois} mois`);
console.log('');
for (const c of candidates) {
  console.log(`  ${c.nom.padEnd(40)} ${jour(c.date)}${c === gagnante ? '   <-- c\'est celle-ci qui gagne' : ''}`);
}
if (!finSeance) {
  console.log("  le filet    (dernière séance + 1 mois)   — aucune séance donnée");
}
console.log('');
console.log(`  L'application est comprise dans sa cure jusqu'au ${jour(gagnante.date)}.`);
console.log('');
console.log("  Si cette date ne tombe pas au bon moment pour cette cliente,");
console.log("  dites-le : c'est la règle qu'il faut corriger, pas la fiche.");
console.log('');
