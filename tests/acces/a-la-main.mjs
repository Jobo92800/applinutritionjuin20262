/*
  Calculer à la main la fin de cure d'une vraie cliente.

  Sert à répondre à une seule question : la règle de durée que l'application
  nutrition applique colle-t-elle encore à la réalité des cures ?

  On ouvre la fiche d'une cliente dans l'application thérapeute, on relève
  quatre chiffres, on les passe ici, et on compare la date obtenue à ce qu'on
  sait de cette cliente. Aucune connexion, aucun mot de passe, aucune base :
  ce sont les fonctions réellement déployées qui calculent, pas une copie.

  Exemple :
    node tests/acces/a-la-main.mjs --signature 2026-08-22 --seances 16 --soins 2 --derniere 2026-12-01

    --signature   la date de validation du programme (AAAA-MM-JJ)
    --seances     le nombre de séances prévues du soin qui en a le plus
    --soins       combien de soins principaux (sans relax, psio, hydroporation)
    --derniere    la date de sa dernière séance venue (facultatif)
*/
import {
  dureeCureEnMois,
  ajouterMois,
  MARGE_APRES_DERNIERE_SEANCE_JOURS,
} from '../../netlify/lib/cure-v2.js';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) {
  args[String(process.argv[i]).replace(/^--/, '')] = process.argv[i + 1];
}

const signature = args.signature;
const seances = Number(args.seances);
const soins = Number(args.soins);
const derniere = args.derniere;

if (!signature || !Number.isFinite(seances) || !Number.isFinite(soins)) {
  console.error(
    "\nIl manque un chiffre.\n\n" +
      "  node tests/acces/a-la-main.mjs --signature 2026-08-22 --seances 16 --soins 2 --derniere 2026-12-01\n\n" +
      "  --signature  la date de validation du programme (AAAA-MM-JJ)\n" +
      "  --seances    les séances prévues du soin le plus long\n" +
      "  --soins      combien de soins principaux (sans relax, psio, hydroporation)\n" +
      "  --derniere   la dernière séance venue (facultatif)\n",
  );
  process.exit(1);
}

const jour = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '—');

const mois = dureeCureEnMois(seances, soins);
const finContrat = ajouterMois(new Date(`${signature}T00:00:00Z`), mois);

let finSeance = null;
if (derniere) {
  const d = new Date(`${derniere}T00:00:00Z`);
  if (!Number.isNaN(d.getTime())) {
    finSeance = new Date(d.getTime() + MARGE_APRES_DERNIERE_SEANCE_JOURS * 86400000);
  }
}

const candidates = [
  { nom: 'le contrat  (signature + durée)', date: finContrat },
  { nom: 'la réalité  (dernière séance + 1 mois)', date: finSeance },
].filter((c) => c.date);

const gagnante = candidates.reduce((a, b) => (b.date > a.date ? b : a));

console.log('');
console.log(`  Cure signée le ................... ${jour(signature)}`);
console.log(`  Séances du soin le plus long ..... ${seances}`);
console.log(`  Soins principaux ................. ${soins}${soins >= 3 ? '  (3 ou plus : un mois de plus)' : ''}`);
console.log(`  Durée calculée ................... ${mois} mois`);
console.log('');
for (const c of candidates) {
  console.log(`  ${c.nom.padEnd(40)} ${jour(c.date)}${c === gagnante ? '   <-- c\'est celle-ci qui gagne' : ''}`);
}
if (!finSeance) {
  console.log("  la réalité  (dernière séance + 1 mois)   — aucune séance donnée");
}
console.log('');
console.log(`  L'application est comprise dans sa cure jusqu'au ${jour(gagnante.date)}.`);
console.log('');
console.log("  Si cette date vous paraît trop tôt pour cette cliente, dites-le :");
console.log("  c'est la règle de durée qu'il faut corriger, pas la fiche.");
console.log('');
