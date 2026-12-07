/*
  Contrôles du parcours audio : node tests/parcours/run.mjs
  Aucune connexion à Supabase. Voir serveur.mjs pour ce qui est simulé.
*/
import { journal, connecter, tables, parEmail, EXPORT, PORT } from './serveur.mjs';
await new Promise((r) => setTimeout(r, 300));

const B = `http://localhost:${PORT}`;
const T = []; const p = (n, r, d = '') => { T.push([n, r, d]); };
const post = async (r, c, h = {}) => {
  const x = await fetch(B + '/api/' + r, { method: 'POST', headers: { 'Content-Type': 'application/json', ...h }, body: JSON.stringify(c) });
  return { statut: x.status, ...(await x.json().catch(() => ({}))) };
};
const ADMIN = { 'x-mbp-code': 'test-2026' };
const auth = (t) => ({ Authorization: 'Bearer ' + t });
function pack(bits) { const o = new Uint8Array(Math.ceil(bits.length / 8)); for (let i = 0; i < bits.length; i++) if (bits[i]) o[i >> 3] |= 128 >> (i & 7); return Buffer.from(o).toString('base64'); }

let r;

// --- l'API d'administration ---
r = await post('admin-parcours', { action: 'liste' });
p('admin sans code refusé', r.statut === 401);
r = await post('admin-parcours', { action: 'liste' }, { 'x-mbp-code': 'faux' });
p('admin code erroné refusé', r.statut === 401);

// --- un administrateur connecté n'a pas de code à retaper ---
r = await post('admin-parcours', { action: 'creer', prenom: 'Admin', email: 'admin@exemple.fr', parcours: 'B', motDePasse: 'motdepasse-long' }, ADMIN);
tables.profiles.find((x) => x.email === 'admin@exemple.fr').role = 'admin';
r = await post('admin-parcours', { action: 'liste' }, auth(connecter('admin@exemple.fr')));
p('jeton d\'un compte admin accepté', r.statut === 200 && Array.isArray(r.clientes));
r = await post('admin-parcours', { action: 'creer', prenom: 'Simple', email: 'simple@exemple.fr', parcours: 'B', motDePasse: 'motdepasse-long' }, ADMIN);
r = await post('admin-parcours', { action: 'liste' }, auth(connecter('simple@exemple.fr')));
p('jeton d\'un compte non admin refusé', r.statut === 401);

// --- création de compte, comme la V2 le fait à la signature ---
r = await post('admin-parcours', { action: 'creer', prenom: 'Marie', nom: 'Dupont', email: 'MARIE@Exemple.FR', parcours: 'B', motDePasse: 'motdepasse-long' }, ADMIN);
p('création avec mot de passe (code B)', r.statut === 200 && r.invitation?.motDePasseDefini === true);
const marie = tables.profiles.find((x) => x.email === 'marie@exemple.fr');
p('profil créé par le trigger, cure 3 mois', marie?.subscription_tier === '3_month' && marie?.name === 'Marie Dupont');
p('e-mail en minuscules', r.cliente?.email === 'marie@exemple.fr');

r = await post('admin-parcours', { action: 'creer', prenom: 'Léa', email: 'lea@exemple.fr', parcours: '6_month' }, ADMIN);
p('création sans mot de passe = invitation (cure 6 mois)', r.statut === 200 && r.invitation?.envoye === true && journal.emails.at(-1)?.type === 'invite');
p('profil 6 mois', tables.profiles.find((x) => x.email === 'lea@exemple.fr')?.subscription_tier === '6_month');

r = await post('admin-parcours', { action: 'creer', prenom: 'X', email: 'marie@exemple.fr', parcours: 'B' }, ADMIN);
p('e-mail déjà utilisé sans mot de passe refusé', r.statut === 409 && r.erreur === 'email-deja-utilise');
r = await post('admin-parcours', { action: 'creer', prenom: 'Marie', email: 'marie@exemple.fr', parcours: 'C', motDePasse: 'nouveau-mdp-long' }, ADMIN);
p('compte existant + mot de passe = redéfini, cure changée', r.statut === 200 && r.existante === true && marie.subscription_tier === '6_month');
await post('admin-parcours', { action: 'modifier', id: marie.id, cure: '3_month' }, ADMIN);
p('cure remise à 3 mois par le centre', marie.subscription_tier === '3_month');

r = await post('admin-parcours', { action: 'creer', prenom: 'X', email: 'x@exemple.fr', parcours: 'A' }, ADMIN);
p('cure 1 mois refusée', r.statut === 400 && r.erreur === 'parcours-inconnu');
r = await post('admin-parcours', { action: 'creer', prenom: 'X', email: 'pas-un-email', parcours: 'B' }, ADMIN);
p('e-mail invalide refusé', r.statut === 400);
r = await post('admin-parcours', { action: 'creer', prenom: 'X', email: 'y@exemple.fr', parcours: 'B', motDePasse: 'court' }, ADMIN);
p('mot de passe trop court refusé', r.statut === 400 && r.erreur === 'mot-de-passe-court');

// --- relais de transition vers Mon Parcours ---
const relaisMarie = journal.relais.find((x) => x.action === 'creer' && x.email === 'marie@exemple.fr');
p('création relayée à Mon Parcours, même mot de passe, code B', relaisMarie?.motDePasse === 'motdepasse-long' && relaisMarie?.parcours === 'B' && relaisMarie?.code === 'code-podcast-test');
r = await post('admin-parcours', { action: 'creer', prenom: 'Nina', email: 'nina@exemple.fr', parcours: 'C', motDePasse: 'motdepasse-long' }, ADMIN);
p('relais signalé dans la réponse', r.statut === 200 && r.relaye?.statut === 200 && r.relaye?.dejaLa === false);
r = await post('admin-parcours', { action: 'creer', prenom: 'Refus', email: 'refus@exemple.fr', parcours: 'B', motDePasse: 'motdepasse-long' }, ADMIN);
p('Mon Parcours refuse → la thérapeute le voit, rien n\'est créé ici', r.statut === 502 && r.erreur === 'relais-refuse' && !tables.profiles.some((x) => x.email === 'refus@exemple.fr'));
r = await post('admin-parcours', { action: 'renvoyer-invitation', id: marie.id }, ADMIN);
p('renvoi relayé à Mon Parcours', r.statut === 200 && journal.relais.some((x) => x.action === 'renvoyer-invitation'));

// --- ouverture du parcours ---
r = await post('parcours', { appareil: 'ap1' });
p('parcours sans session refusé', r.statut === 401);
r = await post('parcours', { appareil: 'ap1' }, auth('jeton-bidon'));
p('jeton invalide refusé', r.statut === 401);

const acces = connecter('marie@exemple.fr');
r = await post('parcours', { appareil: 'ap1' }, auth(acces));
p('ouverture du parcours', r.statut === 200 && r.cliente?.prenom === 'Marie Dupont' && r.cliente?.cure === 'Cure 3 mois');
p('5 étapes pour la cure 3 mois (bonus « all » inclus, 1 mois et inactive exclues)', r.total === 5);
p('1 seule accessible', r.etapes.filter((e) => e.accessible).length === 1 && r.disponible === 0);
p('titre de l\'étape 1 visible', r.etapes[0].titre === 'Introduction' && r.etapes[0].id === 'p1');
p('titres verrouillés masqués', r.etapes.slice(1).every((e) => e.titre === undefined && e.id === undefined));
p('première fois signalée', r.cliente.premiereFois === true);

// --- audio ---
r = await post('audio', { numero: 1, appareil: 'ap1' }, auth(acces));
p('URL signée étape 1', r.statut === 200 && r.url.includes('/object/sign/parcours-audio/3_month/p1.mp3') && r.dureeSec === 900);
r = await post('audio', { numero: 3, appareil: 'ap1' }, auth(acces));
p('étape 3 verrouillée', r.statut === 403 && r.erreur === 'etape-verrouillee');
p('tentative journalisée', tables.parcours_acces_log.some((l) => l.action === 'etape-verrouillee' && l.user_id === marie.id));
r = await post('audio', { numero: 9, appareil: 'ap1' }, auth(acces));
p('étape inexistante', r.statut === 404);

// --- déblocage : c'est le serveur qui compte ---
const moitie = new Array(900).fill(0); for (let i = 0; i < 450; i++) moitie[i] = 1;
r = await post('progression', { numero: 1, appareil: 'ap1', couverture: pack(moitie), position: 450, duree: 900 }, auth(acces));
p('50 % écouté, non validé', r.statut === 200 && r.taux === 0.5 && r.terminee === false);
r = await post('progression', { numero: 1, appareil: 'ap1', couverture: pack(moitie), position: 900, duree: 900, terminee: true, taux: 1 }, auth(acces));
p('« terminee » forgé ignoré', r.terminee === false);
const presque = new Array(900).fill(0); for (let i = 0; i < 801; i++) presque[i] = 1;
r = await post('progression', { numero: 1, appareil: 'ap1', couverture: pack(presque), position: 801, duree: 900 }, auth(acces));
p('89 % : toujours verrouillé', r.terminee === false);
// Marie a activé les notifications sur deux appareils, dont un dont l'abonnement est périmé.
tables.push_subscriptions.push(
  { id: 'ps1', user_id: marie.id, endpoint: 'https://push.exemple/marie-telephone', p256dh: 'k', auth: 'a' },
  { id: 'ps2', user_id: marie.id, endpoint: 'https://push.exemple/marie-perime', p256dh: 'k', auth: 'a' },
);
const assez = new Array(900).fill(0); for (let i = 0; i < 815; i++) assez[i] = 1;
r = await post('progression', { numero: 1, appareil: 'ap1', couverture: pack(assez), position: 815, duree: 900 }, auth(acces));
p('90,6 % : étape validée', r.terminee === true);
const pushValidation = journal.pushs.at(-1);
p('notification « Étape validée » avec le titre de la suivante', pushValidation?.title === 'Étape validée 🎉' && pushValidation?.body.includes('« Semaine 1 »') && pushValidation?.tag === 'parcours' && pushValidation?.url === '/?page=podcasts');
p('abonnement périmé supprimé, l\'autre conservé', !tables.push_subscriptions.some((s) => s.id === 'ps2') && tables.push_subscriptions.some((s) => s.id === 'ps1'));
r = await post('parcours', { appareil: 'ap1' }, auth(acces));
p('étape 2 débloquée', r.disponible === 1 && r.etapes[1].accessible && r.etapes[1].titre === 'Semaine 1');
p('1 étape terminée', r.terminees === 1);
p('couverture effacée après validation', r.etapes[0].couverture === '');
r = await post('progression', { numero: 1, appareil: 'ap1', couverture: pack(moitie), position: 0, duree: 900 }, auth(acces));
p('étape validée le reste (deja)', r.deja === true && r.terminee === true);

// --- reprise sur un autre appareil, envoi à la fermeture (sendBeacon) ---
const tiers = new Array(600).fill(0); for (let i = 0; i < 200; i++) tiers[i] = 1;
r = await post('progression', { acces, appareil: 'ap2', numero: 2, couverture: pack(tiers), position: 200, duree: 600 });
p('sendBeacon accepté sans en-tête', r.statut === 200 && r.taux > 0.33 && r.taux < 0.34);
r = await post('parcours', { appareil: 'ap2' }, auth(acces));
p('couverture rendue pour reprise', !!r.etapes[1].couverture && r.etapes[1].position === 200);

// --- appareils ---
for (const ap of ['ap3', 'ap4']) { r = await post('parcours', { appareil: ap }, auth(acces)); }
p('4 appareils acceptés', r.statut === 200 && tables.parcours_appareils.filter((a) => a.user_id === marie.id).length === 4);
r = await post('parcours', { appareil: 'ap5' }, auth(acces));
p('5e appareil accepté, le plus ancien libéré', r.statut === 200 && tables.parcours_appareils.filter((a) => a.user_id === marie.id).length === 4);

// --- durée inconnue : figée à la première écoute ---
const lea = connecter('lea@exemple.fr');
r = await post('parcours', { appareil: 'l1' }, auth(lea));
p('cure 6 mois : 4 étapes (p1, p2, bonus, sans durée)', r.total === 4);
// Léa valide p1, p2 et le bonus pour atteindre l'étape sans durée.
for (const [numero, d] of [[1, 900], [2, 600], [3, 300]]) {
  const tout = new Array(d).fill(1);
  await post('progression', { numero, appareil: 'l1', couverture: pack(tout), position: d, duree: d }, auth(lea));
}
r = await post('progression', { numero: 4, appareil: 'l1', couverture: pack(new Array(100).fill(1)), position: 100, duree: 20 }, auth(lea));
p('durée client aberrante ignorée', r.statut === 202 && r.note === 'duree-inconnue');
r = await post('progression', { numero: 4, appareil: 'l1', couverture: pack(new Array(100).fill(1)), position: 100, duree: 400 }, auth(lea));
p('durée figée depuis le navigateur', r.statut === 200 && tables.podcasts.find((x) => x.id === 'p8').duration === 400 && r.taux === 0.25);

// --- un compte sans cure (inscription libre) ---
r = await post('admin-parcours', { action: 'creer', prenom: 'Zoé', email: 'zoe@exemple.fr', parcours: 'B', motDePasse: 'motdepasse-long' }, ADMIN);
tables.profiles.find((x) => x.email === 'zoe@exemple.fr').subscription_tier = 'user';
r = await post('parcours', { appareil: 'z1' }, auth(connecter('zoe@exemple.fr')));
p('compte sans parcours refusé', r.statut === 403 && r.erreur === 'compte-sans-parcours');

// --- actions du centre ---
r = await post('admin-parcours', { action: 'liste' }, ADMIN);
const fiche = r.clientes.find((c) => c.email === 'marie@exemple.fr');
p('progression visible côté centre', fiche?.terminees === 1 && fiche?.total === 5 && fiche?.cureNom === 'Cure 3 mois');
p('appareils comptés', fiche?.appareils === 4 && fiche?.appareilsMax === 4);
p('les comptes sans cure ne sont pas listés', !r.clientes.some((c) => c.email === 'zoe@exemple.fr'));

r = await post('admin-parcours', { action: 'valider-etape', id: marie.id }, ADMIN);
p('validation manuelle → étape 3', r.numero === 3);
r = await post('parcours', { appareil: 'ap1' }, auth(acces));
p('étape 3 accessible sans écoute', r.etapes[2].accessible === true && r.etapes[2].titre === 'Semaine 2');

await post('admin-parcours', { action: 'modifier', id: marie.id, statut: 'suspendu' }, ADMIN);
r = await post('parcours', { appareil: 'ap1' }, auth(acces));
p('accès suspendu bloqué', r.statut === 403 && r.erreur === 'acces-suspendu');
await post('admin-parcours', { action: 'modifier', id: marie.id, statut: 'actif', reinitialiserAppareils: true }, ADMIN);
p('appareils réinitialisés', tables.parcours_appareils.filter((a) => a.user_id === marie.id).length === 0);
r = await post('parcours', { appareil: 'ap9' }, auth(acces));
p('accès rétabli', r.statut === 200);

r = await post('admin-parcours', { action: 'renvoyer-invitation', id: marie.id }, ADMIN);
p('renvoi vers un compte existant = e-mail de réinitialisation', r.statut === 200 && journal.emails.at(-1)?.type === 'recovery');

// --- ce que la V2 thérapeute lit ---
r = await post('admin-parcours', { action: 'parcours' }, ADMIN);
p('liste des étapes au format V2 (B = 3 mois, C = 6 mois)', r.statut === 200 && r.etapes.filter((e) => e.parcours_code === 'B').length === 5 && r.etapes.filter((e) => e.parcours_code === 'C').length === 4);
p('numéros et fichiers présents', r.etapes.find((e) => e.parcours_code === 'C' && e.numero === 1)?.fichier === '3_month/p1.mp3');
r = await post('admin-parcours', { action: 'liste' }, ADMIN);
p('champs V2 sur la liste (parcoursCode, compteActive, derniereActivite)', fiche && r.clientes.find((c) => c.email === 'marie@exemple.fr').parcoursCode === 'B' && r.clientes.every((c) => c.compteActive === true) && !!r.clientes.find((c) => c.email === 'marie@exemple.fr').derniereActivite);

// --- migration des clientes de Mon Parcours ---
r = await post('admin-parcours', { action: 'importer-clientes' }, ADMIN);
const anais = tables.profiles.find((x) => x.email === 'anais@exemple.fr');
p('import : comptes créés avec le hachage du mot de passe', r.statut === 200 && r.crees === 1 && parEmail.get('anais@exemple.fr')?.hachage === '$2a$10$hache-anais' && anais?.subscription_tier === '3_month');
p('import : compte déjà présent complété (Léa → cure 6 mois, suspendue, 1 étape débloquée à la main)', r.completes === 1 && tables.profiles.find((x) => x.email === 'lea@exemple.fr')?.parcours_statut === 'suspendu' && tables.profiles.find((x) => x.email === 'lea@exemple.fr')?.parcours_debloque_manuel === 1);
p('import : progression recopiée sur les bons épisodes, sans écraser l\'existant', r.progressions === 2 && tables.parcours_progression.some((x) => x.user_id === anais.id && x.podcast_id === 'p1' && x.terminee === true) && tables.parcours_progression.some((x) => x.user_id === anais.id && x.podcast_id === 'p2' && x.position_sec === 120));
p('import : cure 1 mois et compte jamais activé ignorés', r.ignores.length === 2 && r.echecs.length === 0);
r = await post('admin-parcours', { action: 'importer-clientes' }, ADMIN);
p('import relancé : rien de recréé, rien de doublé', r.crees === 0 && r.completes === 2 && r.progressions === 0);
r = await post('parcours', { appareil: 'an1' }, auth(connecter('anais@exemple.fr')));
p('Anaïs ouvre son parcours là où elle en était', r.statut === 200 && r.disponible === 1 && r.etapes[1].position === 120);
// Anaïs a continué d'écouter sur Mon Parcours : l'import relancé rattrape, sans toucher au reste.
EXPORT.progression[1] = { ...EXPORT.progression[1], position_sec: 540, taux: 0.9, terminee: true, terminee_le: '2026-09-20T10:00:00Z', updated_at: '2026-09-20T10:00:00Z' };
r = await post('admin-parcours', { action: 'importer-clientes' }, ADMIN);
p('import relancé : l\'écoute plus récente de Mon Parcours remplace l\'ancienne', r.progressions === 1 && tables.parcours_progression.find((x) => x.user_id === anais.id && x.podcast_id === 'p2')?.terminee === true);
r = await post('parcours', { appareil: 'an1' }, auth(connecter('anais@exemple.fr')));
p('Anaïs voit l\'étape 3 débloquée', r.disponible === 2);

// --- rapatriement des anciens audios ---
r = await post('admin-parcours', { action: 'migrer-audio' }, ADMIN);
p('rapatriement : 1 copié, 1 échec (fichier absent), les autres ignorés', r.copies === 1 && r.echecs.length === 1 && r.echecs[0].id === 'p10' && r.ignores === 8);
p('copie demandée vers le bucket privé', journal.copies.some((c) => c.destinationBucket === 'parcours-audio' && c.sourceKey === '1700000000-semaine.mp3'));
p('chemin privé enregistré', tables.podcasts.find((x) => x.id === 'p9').fichier === 'episodes/1700000000-semaine.mp3');
r = await post('admin-parcours', { action: 'migrer-audio' }, ADMIN);
p('relancer ne recopie rien', r.copies === 0 && r.ignores === 9);

// --- fiches PDF, une par cure ---
r = await post('admin-parcours', { action: 'url-envoi', chemin: 'fiches/MAB_Cure3mois_S00_Bienvenue.pdf' }, ADMIN);
p('adresse d\'envoi signée pour une fiche PDF', r.statut === 200 && r.chemin === 'fiches/MAB_Cure3mois_S00_Bienvenue.pdf');
r = await post('admin-parcours', { action: 'fiche-maj', id: 'p1', cure: '3_month', fichier: 'fiches/MAB_Cure3mois_S00_Bienvenue.pdf' }, ADMIN);
r = await post('admin-parcours', { action: 'fiche-maj', id: 'p1', cure: '6_month', fichier: 'fiches/MAB_Cure6mois_S00_Bienvenue.pdf' }, ADMIN);
p('deux fiches sur le même épisode, une par cure', r.statut === 200 && r.fiches['3_month'].includes('Cure3mois') && r.fiches['6_month'].includes('Cure6mois'));
r = await post('admin-parcours', { action: 'fiche-maj', id: 'p1', cure: '3_month', fichier: '../secret.pdf' }, ADMIN);
p('chemin de fiche hors dossier refusé', r.statut === 400);
r = await post('audio', { numero: 1, appareil: 'ap1' }, auth(acces));
p('la cliente 3 mois reçoit la fiche de sa cure, signée', r.statut === 200 && r.fichePdf?.includes('MAB_Cure3mois_S00') && r.fichePdf?.includes('token=faux'));
r = await post('audio', { numero: 1, appareil: 'n1' }, auth(connecter('nina@exemple.fr')));
p('la cliente 6 mois reçoit la sienne', r.statut === 200 && r.fichePdf?.includes('MAB_Cure6mois_S00'));
r = await post('parcours', { appareil: 'ap1' }, auth(acces));
p('le parcours signale la fiche disponible', r.etapes[0].fiche === true && r.etapes[1].fiche === false);
r = await post('admin-parcours', { action: 'parcours' }, ADMIN);
p('la liste admin signale la fiche par cure', r.etapes.find((e) => e.parcours_code === 'B' && e.numero === 1)?.fiche === true && r.etapes.find((e) => e.parcours_code === 'B' && e.numero === 2)?.fiche === false);

// --- dépôt et écoute de contrôle ---
r = await post('admin-parcours', { action: 'url-envoi', chemin: '3_month/S01-1234.mp3' }, ADMIN);
p('URL d\'envoi signée', r.statut === 200 && r.url.includes('token=faux'));
r = await post('admin-parcours', { action: 'url-envoi', chemin: '../secret.env' }, ADMIN);
p('chemin d\'envoi malveillant refusé', r.statut === 400);
r = await post('admin-parcours', { action: 'etape-maj', id: 'p8', fichier: '6_month/p8-nouveau.mp3', dureeSec: 512 }, ADMIN);
const p8 = tables.podcasts.find((x) => x.id === 'p8');
p('fichier et durée rattachés', r.statut === 200 && p8.fichier === '6_month/p8-nouveau.mp3' && p8.duration === 512);
r = await post('admin-parcours', { action: 'ecouter', id: 'p8' }, ADMIN);
p('écoute de contrôle signée', r.statut === 200 && r.url.includes('p8-nouveau.mp3') && r.titre === 'Sans durée connue');
r = await post('admin-parcours', { action: 'ecouter', id: 'inexistant' }, ADMIN);
p('écoute d\'une étape inconnue refusée', r.statut === 404);
r = await post('admin-parcours', { action: 'etape-maj', id: 'p5', actif: false }, ADMIN);
r = await post('parcours', { appareil: 'ap9' }, auth(acces));
p('étape désactivée retirée du parcours', r.total === 4);

// --- rappels aux clientes silencieuses ---
const { rappelsParcours } = await import('../../netlify/lib/parcours-rappels.js');
const ilYA = (jours) => new Date(Date.now() - jours * 86400000).toISOString();
const nina = tables.profiles.find((x) => x.email === 'nina@exemple.fr');
// Nina : abonnée, a ouvert son parcours il y a 10 jours, rien depuis.
tables.push_subscriptions.push({ id: 'ps-nina', user_id: nina.id, endpoint: 'https://push.exemple/nina', p256dh: 'k', auth: 'a' });
tables.parcours_acces_log.push({ id: 9001, user_id: nina.id, action: 'ouverture', created_at: ilYA(10) });
// Sophie : abonnée aussi, mais n'a jamais ouvert son parcours ici (importée, écoute encore sur Mon Parcours).
r = await post('admin-parcours', { action: 'creer', prenom: 'Sophie', email: 'sophie@exemple.fr', parcours: 'C', motDePasse: 'motdepasse-long' }, ADMIN);
const sophie = tables.profiles.find((x) => x.email === 'sophie@exemple.fr');
tables.push_subscriptions.push({ id: 'ps-sophie', user_id: sophie.id, endpoint: 'https://push.exemple/sophie', p256dh: 'k', auth: 'a' });
const avantRappels = journal.pushs.length;
let bilan = await rappelsParcours();
const pushNina = journal.pushs.slice(avantRappels).find((x) => x.endpoints.includes('https://push.exemple/nina'));
p('rappel envoyé à Nina, silencieuse depuis 10 jours, avec son étape', bilan.rappelees === 1 && pushNina?.title === 'Votre parcours vous attend' && pushNina?.body.includes('« Introduction »'));
p('Marie (active cette semaine) et Sophie (jamais ouvert ici) ne sont pas rappelées', !journal.pushs.slice(avantRappels).some((x) => x.endpoints.some((e) => e.includes('marie') || e.includes('sophie'))));
p('rappel journalisé', tables.parcours_acces_log.some((l) => l.user_id === nina.id && l.action === 'rappel-parcours'));
bilan = await rappelsParcours();
p('pas de second rappel dans la semaine', bilan.rappelees === 0);

// --- la version de recette adaptée aux besoins de la cliente ---
{
  const { cibleDuRepas, versionLaPlusProche, choixUtile } = await import('../../src/lib/cibleRepas.ts');
  p('la cible dépend du repas visé',
    cibleDuRepas(2000, [], 'Petit-déjeuner') === 600
    && cibleDuRepas(2000, [], 'Déjeuner') === 800
    && cibleDuRepas(2000, [], 'Collation') === 240);
  p('sans repas connu, on prend le plus lourd que la recette revendique',
    cibleDuRepas(2000, ['Dîner', 'Déjeuner']) === 800 && cibleDuRepas(2000, ['Collation']) === 240);
  p('une recette sans catégorie de repas se juge sur un déjeuner', cibleDuRepas(2000, ['Plat principal']) === 800);

  const trois = [
    { id: null, nom: 'Version originale', calories: 460 },
    { id: 'v1', nom: 'Calories : faibles', calories: 370 },
    { id: 'v2', nom: 'Calories : élevées', calories: 550 },
  ];
  p('on retient la version la plus proche de la cible',
    versionLaPlusProche(trois, 380)?.id === 'v1'
    && versionLaPlusProche(trois, 470)?.id === null
    && versionLaPlusProche(trois, 600)?.id === 'v2');
  p('à égalité de distance, la plus légère gagne',
    versionLaPlusProche([{ id: 'a', nom: 'a', calories: 400 }, { id: 'b', nom: 'b', calories: 600 }], 500)?.id === 'a');
  p('une recette sans calories ne force aucun choix',
    versionLaPlusProche([{ id: null, nom: 'o', calories: 0 }], 500) === null
    && versionLaPlusProche(trois, 0) === null);
  p('on ne conseille rien quand les versions se valent',
    !choixUtile([{ id: null, nom: 'o', calories: 400 }, { id: 'v', nom: 'v', calories: 390 }])
    && choixUtile(trois)
    && !choixUtile([{ id: null, nom: 'o', calories: 400 }]));
}

// --- composer une semaine de repas ---
{
  const { composerLaSemaine } = await import('../../src/lib/composerSemaine.ts');
  const R = (id, cats, prefs, kcal) => ({ id, categories: cats, dietaryPreferences: prefs, nutrition: { calories: kcal } });
  const recettes = [
    R('dej-leger',  ['Déjeuner'], ['Sans féculent'], 380),
    R('dej-lourd',  ['Déjeuner'], [], 900),
    R('dej-autre',  ['Déjeuner'], ['Sans féculent'], 400),
    R('diner',      ['Dîner'],    ['Sans féculent'], 600),
    R('pdj',        ['Petit-déjeuner'], ['Sans gluten'], 350),
  ];
  const creneau = (date, repas, sousRepas, ...categories) => ({ date, repas, sousRepas, categories });

  let prop = composerLaSemaine({
    creneaux: [creneau('2026-10-05', 'déjeuner', 'plat', 'Déjeuner')],
    recettes, caloriesJournee: 2000,
  });
  p('composer : on choisit la recette la plus proche de la cible du repas',
    prop.length === 1 && prop[0].recetteId === 'dej-lourd' && prop[0].mealKey === 'déjeuner_plat');

  prop = composerLaSemaine({
    creneaux: [creneau('2026-10-05', 'déjeuner', 'plat', 'Déjeuner'), creneau('2026-10-06', 'déjeuner', 'plat', 'Déjeuner')],
    recettes, caloriesJournee: 1000, preferences: ['Sans féculent'],
  });
  p('composer : ses préférences sont respectées et on évite la répétition',
    prop.length === 2 && prop[0].recetteId !== prop[1].recetteId
    && prop.every((x) => ['dej-leger', 'dej-autre'].includes(x.recetteId)));

  prop = composerLaSemaine({
    creneaux: [creneau('2026-10-05', 'déjeuner', 'plat', 'Déjeuner')],
    recettes, caloriesJournee: 2000, consigne: { preferences: ['Sans féculent'] },
  });
  p('composer : la consigne de la semaine oriente le choix',
    prop[0]?.recetteId === 'dej-autre' || prop[0]?.recetteId === 'dej-leger');

  prop = composerLaSemaine({
    creneaux: [creneau('2026-10-05', 'déjeuner', 'plat', 'Déjeuner')],
    recettes, caloriesJournee: 2000, consigne: { preferences: ['Végan', 'Sans gluten'] },
  });
  p('composer : une consigne trop stricte s\'assouplit plutôt que de laisser vide', prop.length === 1);

  prop = composerLaSemaine({
    creneaux: [creneau('2026-10-05', 'déjeuner', 'plat', 'Déjeuner')],
    recettes, caloriesJournee: 2000, preferences: ['Végan'],
  });
  p('composer : ses préférences, elles, ne s\'assouplissent jamais', prop.length === 0);

  prop = composerLaSemaine({
    creneaux: [creneau('2026-10-05', 'déjeuner', 'plat', 'Déjeuner')],
    recettes, caloriesJournee: 2000, dejaServies: ['dej-lourd'],
  });
  p('composer : une recette déjà servie cette semaine passe son tour',
    prop[0]?.recetteId !== 'dej-lourd');

  p('composer : aucune case libre, aucune proposition',
    composerLaSemaine({ creneaux: [], recettes, caloriesJournee: 2000 }).length === 0);

  /*
    Chaque chose à sa place. Le dernier filet de sécurité lâchait la
    catégorie : un dessert pouvait atterrir en plat du dîner.
  */
  const carte = [
    ...recettes,
    R('entree-fraiche', ['Entrée'],   [], 120),
    R('entree-lourde',  ['Entrée'],   [], 300),
    R('dessert-leger',  ['Dessert'],  [], 150),
    R('plat-principal', ['Plat principal'], [], 550),
  ];

  prop = composerLaSemaine({
    creneaux: [creneau('2026-10-05', 'déjeuner', 'entree', 'Entrée')],
    recettes: carte, caloriesJournee: 2000,
  });
  p('composer : une case entrée ne reçoit qu\'une entrée',
    prop.length === 1 && prop[0].recetteId.startsWith('entree'), JSON.stringify(prop));
  p('composer : l\'entrée se juge sur une petite part, pas sur un repas entier',
    prop[0]?.recetteId === 'entree-fraiche', JSON.stringify(prop));

  prop = composerLaSemaine({
    creneaux: [creneau('2026-10-05', 'dîner', 'dessert', 'Dessert')],
    recettes: carte, caloriesJournee: 2000,
  });
  p('composer : une case dessert ne reçoit qu\'un dessert',
    prop.length === 1 && prop[0].recetteId === 'dessert-leger');

  // Aucune entrée au catalogue : la case reste vide plutôt que d'accueillir un plat.
  prop = composerLaSemaine({
    creneaux: [creneau('2026-10-05', 'déjeuner', 'entree', 'Entrée')],
    recettes, caloriesJournee: 2000,
  });
  p('composer : faute de recette de la bonne catégorie, la case reste vide',
    prop.length === 0, JSON.stringify(prop));

  /* ---- la rotation quand il y a moins de recettes que de cases ---- */

  /*
    Le cas qui tenait « Composer ma semaine » fermé. Quatorze cases d'entrée
    dans une semaine, quatre entrées au catalogue : il FAUT resservir. Ce qui
    comptait, c'est comment.

    Avant, le choix retombait sur l'ensemble des candidates et reprenait la
    plus proche de la cible — la même à chaque fois. Mesuré sur le catalogue
    réel, une soupe revenait onze fois dans la semaine d'une cliente pendant
    que trois autres entrées sortaient une seule fois.

    Maintenant on reprend parmi les MOINS servies. Avec quatre entrées pour
    quatorze cases, le minimum arithmétique est quatre répétitions
    (14 ÷ 4 = 3,5) : c'est ce qu'on doit obtenir, pas onze.
  */
  const quatreEntrees = [
    R('e1', ['Entrée'], [], 100),
    R('e2', ['Entrée'], [], 110),
    R('e3', ['Entrée'], [], 120),
    R('e4', ['Entrée'], [], 130),
  ];
  const quatorzeCases = [...Array(14)].map((_, i) =>
    creneau(`2026-10-${String(5 + (i % 7)).padStart(2, '0')}`, i < 7 ? 'déjeuner' : 'dîner', 'entree', 'Entrée'));

  const rotation = composerLaSemaine({
    creneaux: quatorzeCases, recettes: quatreEntrees, caloriesJournee: 2000,
  });
  const comptes = {};
  for (const x of rotation) comptes[x.recetteId] = (comptes[x.recetteId] || 0) + 1;
  const parus = Object.keys(comptes).length;
  const leplus = Math.max(...Object.values(comptes));

  p('composer : les quatorze cases sont remplies',
    rotation.length === 14, String(rotation.length));
  p('composer : les quatre entrées paraissent toutes, aucune n\'est oubliée',
    parus === 4, JSON.stringify(comptes));
  p('composer : aucune ne revient plus que le minimum arithmétique',
    leplus === 4, JSON.stringify(comptes));

  /*
    Ce qu'une cliente a déjà posé compte comme un tour de service. Sinon la
    composition lui remettrait d'abord ce qu'elle vient de choisir.
  */
  const avecDeja = composerLaSemaine({
    creneaux: [creneau('2026-10-05', 'déjeuner', 'entree', 'Entrée')],
    recettes: quatreEntrees, caloriesJournee: 2000, dejaServies: ['e1'],
  });
  p('composer : une recette déjà posée par la cliente passe son tour',
    avecDeja[0]?.recetteId !== 'e1', JSON.stringify(avecDeja));

  // Un dessert ne peut plus tomber en plat, même si c'est la seule recette.
  prop = composerLaSemaine({
    creneaux: [creneau('2026-10-05', 'dîner', 'plat', 'Dîner', 'Plat principal')],
    recettes: [R('dessert-seul', ['Dessert'], [], 200)], caloriesJournee: 2000,
  });
  p('composer : un dessert ne tombe jamais en plat', prop.length === 0, JSON.stringify(prop));

  // Une case plat accepte les deux façons de ranger une recette.
  prop = composerLaSemaine({
    creneaux: [creneau('2026-10-05', 'dîner', 'plat', 'Dîner', 'Plat principal')],
    recettes: carte, caloriesJournee: 2000,
  });
  p('composer : une case plat accepte « Dîner » comme « Plat principal »',
    ['diner', 'plat-principal'].includes(prop[0]?.recetteId), JSON.stringify(prop));
}

// --- ce que la thérapeute voit de l'activité d'une cliente ---
{
  const nina2 = tables.profiles.find((x) => x.email === 'marie@exemple.fr');
  const j = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  // Lundi de la semaine en cours, comme le calcule le serveur.
  const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const lundi = d.toISOString().slice(0, 10);

  tables.weight_entries.push(
    { id: 'w1', user_id: nina2.id, weight: 85, date: j(40) },
    { id: 'w2', user_id: nina2.id, weight: 82.5, date: j(6) },
  );
  tables.weekly_progress.push({
    id: 'wp1', user_id: nina2.id, week_start: lundi,
    // Les quatre objectifs cochés les deux premiers jours de la semaine.
    goals: {
      supplements: { completed: [true, true, false, false, false, false, false] },
      water:       { completed: [true, true, false, false, false, false, false] },
      podcast:     { completed: [true, true, false, false, false, false, false] },
      homecooking: { completed: [true, false, false, false, false, false, false] },
    },
  });
  tables.meal_plans.push(
    { id: 'mp1', user_id: nina2.id, date: lundi, meals: { 'petit-déjeuner': 'r1', 'déjeuner': 'r2' } },
    { id: 'mp2', user_id: nina2.id, date: lundi, meals: { 'dîner': 'r3' } },
  );

  r = await post('admin-parcours', { action: 'activite', email: 'MARIE@Exemple.fr' }, ADMIN);
  const a = r.activite || {};
  p('activité : le compte est trouvé quelle que soit la casse', r.statut === 200 && a.prenom === 'Marie Dupont');
  p('activité : le parcours dit l\'étape en cours et le total',
    a.parcours?.etapeEnCours >= 1 && a.parcours?.total > 0 && typeof a.parcours?.joursDepuisEcoute === 'number');
  p('activité : la pesée de la cliente, son écart et son ancienneté',
    a.poids?.nombre === 2 && a.poids?.dernier === 82.5 && a.poids?.ecart === -2.5 && a.poids?.joursDepuis === 6);
  p('activité : les cases cochées de la semaine, sur 28',
    a.objectifs?.cochees === 7 && a.objectifs?.total === 28);
  p('activité : un seul jour parfait sur les sept derniers', a.objectifs?.joursParfaits7 === 1);
  p('activité : les repas planifiés cette semaine sont comptés', a.repas?.planifiesCetteSemaine === 3);
  p('activité : on sait si elle est déjà venue', typeof a.jamaisVenue === 'boolean');

  r = await post('admin-parcours', { action: 'activite', email: 'personne@exemple.fr' }, ADMIN);
  p('activité : un email sans compte répond null, pas une erreur', r.statut === 200 && r.activite === null);
  r = await post('admin-parcours', { action: 'activite', email: 'pas-un-email' }, ADMIN);
  p('activité : un email invalide est refusé', r.statut === 400);
  r = await post('admin-parcours', { action: 'activite', email: 'marie@exemple.fr' });
  p('activité : sans le code, rien ne sort', r.statut === 401);
}

// --- les recettes de la semaine : la consigne portée par l'étape ---
const jetonMarieSem = connecter('marie@exemple.fr');
r = await post('parcours', { appareil: 'app-marie' }, auth(jetonMarieSem));
const intro = r.etapes?.[0];
p("l'étape ouverte livre sa consigne et son filtre",
  intro?.consigne?.startsWith('Cette semaine, pas de féculents')
  && JSON.stringify(intro?.filtres?.preferences) === '["Sans féculent"]');
p('une étape verrouillée ne livre ni consigne ni filtre',
  r.etapes?.filter((x) => !x.accessible).every((x) => x.consigne === undefined && x.filtres === undefined));

// On termine l'introduction : la Semaine 1 s'ouvre avec sa propre consigne.
tables.parcours_progression.push({ id: 'pr-sem', user_id: tables.profiles.find((x) => x.email === 'marie@exemple.fr').id, podcast_id: 'p1', terminee: true, taux: 1, couverture: '', position_sec: 900 });
r = await post('parcours', { appareil: 'app-marie' }, auth(jetonMarieSem));
const s1 = r.etapes?.find((x) => x.numero === 2);
p('la consigne suit l\'étape du moment, avec son plafond calorique',
  s1?.consigne === 'Cette semaine, pas de féculents le midi ni le soir.' && s1?.filtres?.caloriesMax === 500);

// Une étape qui ne dit rien n'annonce rien : le filtre reste vide.
tables.parcours_progression.push({ id: 'pr-sem2', user_id: tables.profiles.find((x) => x.email === 'marie@exemple.fr').id, podcast_id: 'p2', terminee: true, taux: 1, couverture: '', position_sec: 600 });
r = await post('parcours', { appareil: 'app-marie' }, auth(jetonMarieSem));
const s2 = r.etapes?.find((x) => x.numero === 3);
p("une étape sans consigne n'en annonce aucune", s2?.consigne === '' && JSON.stringify(s2?.filtres) === '{}');

// --- la règle « une recette respecte-t-elle la consigne » ---
const { respecteLaConsigne, filtreUtile } = await import('../../src/lib/consigneRecettes.ts');
const recetteA = { dietaryPreferences: ['Sans féculent', 'Sans gluten'], categories: ['Déjeuner', 'Dîner'], nutrition: { calories: 380 } };
const recetteB = { dietaryPreferences: ['Végétarien'], categories: ['Dessert'], nutrition: { calories: 520 } };
p('un filtre vide laisse tout passer', respecteLaConsigne(recetteA, {}) && respecteLaConsigne(recetteB, {}));
p('les préférences sont TOUTES exigées',
  respecteLaConsigne(recetteA, { preferences: ['Sans féculent', 'Sans gluten'] })
  && !respecteLaConsigne(recetteA, { preferences: ['Sans féculent', 'Végan'] }));
p('une seule catégorie suffit',
  respecteLaConsigne(recetteA, { categories: ['Dîner', 'Collation'] })
  && !respecteLaConsigne(recetteA, { categories: ['Dessert'] }));
p('le plafond calorique porte sur la version de base',
  respecteLaConsigne(recetteA, { caloriesMax: 400 }) && !respecteLaConsigne(recetteB, { caloriesMax: 400 }));
p('un filtre sans aucun critère est signalé comme inutile',
  !filtreUtile({}) && !filtreUtile({ preferences: [] }) && filtreUtile({ caloriesMax: 500 }));

// --- « Mon profil » : le BioPortrait lu dans la V2 ---
const get = async (r, h = {}) => {
  const x = await fetch(B + '/api/' + r, { headers: h });
  const type = x.headers.get('content-type') || '';
  return { statut: x.status, type, ...(type.includes('json') ? await x.json().catch(() => ({})) : { corps: Buffer.from(await x.arrayBuffer()) }) };
};
r = await get('profil');
p('profil sans session refusé', r.statut === 401);
const jetonMarie = connecter('marie@exemple.fr');
r = await get('profil', auth(jetonMarie));
p('profil de Marie lu par son email, quelle que soit la casse', r.statut === 200 && r.cliente?.prenom === 'Marie');
p('deux bilans terminés, le plus récent d\'abord ; l\'abandonné et l\'anti-âge écartés', r.bilans?.length === 2 && r.bilans[0].date === '2026-06-02' && r.bilans[1].date === '2025-01-10');
const b1 = r.bilans?.[0] || {};
p('profil et terrain dominants avec les mots du barème, sans balises', b1.profil?.nom === 'Émotionnelle' && b1.terrain?.nom === 'Hormonal' && b1.profil?.texte === 'Les émotions guident vos choix à table.' && b1.profil?.pourcentage === 82);
p('phrase de synthèse avec les forces secondaires (≥ 60 %)', b1.synthese === 'Votre BioPortrait associe un profil Émotionnelle à un terrain Hormonal. Deux forces secondaires la nuancent : pressée et digestif. Cette combinaison est la vôtre, et elle seule guide votre parcours.');
p('dix jauges triées, dominant et présence marqués', b1.jauges?.profils?.length === 5 && b1.jauges.profils[0].code === 'P1' && b1.jauges.profils[0].dominant === true && b1.jauges.profils[1].present === true && b1.jauges.profils[2].present === false && b1.jauges.terrains?.[0].code === 'T1');
p('« aussi présent » = les secondaires au-dessus du seuil', JSON.stringify(b1.aussiPresents) === JSON.stringify([{ nom: 'Pressée', pourcentage: 64 }, { nom: 'Digestif', pourcentage: 61 }]));
p('mesures InBody et complément, texte libre', b1.inbody?.length === 2 && b1.complement?.nom === 'SOS / Sauveur' && b1.complement?.raison === 'Pour accompagner les cycles.' && b1.texteLibre === 'Retrouver de l’énergie le matin.');
p('le PDF est signalé sans être chargé dans la liste', b1.document === true && r.bilans[1].document === false && !('bioportrait_pdf' in b1));
p('mensurations dans l\'ordre du temps, avec la date', r.mensurations?.length === 2 && r.mensurations[0].date === '2026-06-02' && r.mensurations[1].taille === 80.5 && !('date_mesure' in r.mensurations[0]));

p('pesées de séance dans l\'ordre, en nombre, sans les séances sans poids', r.poids?.length === 2 && r.poids[0].date === '2026-06-02' && r.poids[0].poids === 84.5 && r.poids[1].poids === 83.2);

r = await get('profil?document=11111111-1111-4111-8111-111111111111', auth(jetonMarie));
p('le PDF de son bilan est servi en PDF', r.statut === 200 && r.type === 'application/pdf' && r.corps.toString().startsWith('%PDF-1.4 faux'));
r = await get('profil?document=55555555-5555-4555-8555-555555555555', auth(jetonMarie));
p('le PDF du bilan d\'une autre cliente est refusé', r.statut === 404);
r = await get('profil?document=22222222-2222-4222-8222-222222222222', auth(jetonMarie));
p('un bilan sans PDF répond document-absent', r.statut === 404 && r.erreur === 'document-absent');

r = await get('profil', auth(connecter('sophie@exemple.fr')));
p('sans fiche V2 : cliente null, rien d\'autre', r.statut === 200 && r.cliente === null && r.bilans.length === 0 && r.poids.length === 0);

// --- garder un épisode hors connexion : la dégradation gracieuse ---
{
  const hl = await import('../../src/lib/audioHorsLigne.ts');
  // Node n'a pas IndexedDB : c'est exactement le cas d'un navigateur privé
  // ou d'un stockage refusé. Rien ne doit lever, l'application reste entière.
  p('hors connexion : le stockage se déclare indisponible sans IndexedDB', hl.stockageDisponible() === false);
  p('hors connexion : lire un son absent rend null plutôt que de lever', (await hl.sonGarde(1)) === null);
  p('hors connexion : la liste rend un tableau vide plutôt que de lever',
    Array.isArray(await hl.episodesGardes()) && (await hl.episodesGardes()).length === 0);
  await hl.oublier(1);   // ne doit pas lever
  p('hors connexion : oublier un épisode absent ne lève pas', true);
  p('hors connexion : les tailles s\'écrivent en mégaoctets, à la française',
    hl.enMo(7_340_032) === '7,0 Mo' && hl.enMo(921_600) === '0,9 Mo');

  // La place gardée est bornée, et la mesure ne lève pas sans stockage.
  p('hors connexion : une limite d\'épisodes est fixée',
    Number.isInteger(hl.EPISODES_MAX) && hl.EPISODES_MAX > 0 && hl.EPISODES_MAX < 24,
    String(hl.EPISODES_MAX));
  const place = await hl.placeGardee();
  p('hors connexion : mesurer la place sans stockage rend zéro plutôt que de lever',
    place.nombre === 0 && place.octets === 0, JSON.stringify(place));
}

// --- le rappel du jour de pesée ---
{
  const { rappelsPesee } = await import('../../netlify/lib/rappels-pesee.js');
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const compte = (email) => tables.profiles.find((x) => x.email === email);

  // Trois clientes qui ont choisi le mardi.
  for (const [email, prenom] of [['pesee-ok@exemple.fr', 'Pesée'], ['pesee-faite@exemple.fr', 'Déjà'], ['pesee-muette@exemple.fr', 'Muette']]) {
    await post('admin-parcours', { action: 'creer', prenom, email, parcours: 'B', motDePasse: 'motdepasse-long' }, ADMIN);
    compte(email).jour_pesee = 2;
  }
  // Une quatrième n'a rien choisi, une cinquième est suspendue.
  await post('admin-parcours', { action: 'creer', prenom: 'Sans jour', email: 'pesee-sans@exemple.fr', parcours: 'B', motDePasse: 'motdepasse-long' }, ADMIN);
  await post('admin-parcours', { action: 'creer', prenom: 'Suspendue', email: 'pesee-susp@exemple.fr', parcours: 'B', motDePasse: 'motdepasse-long' }, ADMIN);
  Object.assign(compte('pesee-susp@exemple.fr'), { jour_pesee: 2, parcours_statut: 'suspendu' });

  // Seules trois sont abonnées aux notifications.
  for (const email of ['pesee-ok@exemple.fr', 'pesee-faite@exemple.fr', 'pesee-susp@exemple.fr']) {
    tables.push_subscriptions.push({ id: 'ps-' + email, user_id: compte(email).id, endpoint: 'https://push.exemple/' + email, p256dh: 'k', auth: 'a' });
  }
  // « Déjà » s'est pesée ce matin.
  tables.weight_entries.push({ id: 'wp-deja', user_id: compte('pesee-faite@exemple.fr').id, weight: 70, date: aujourdhui });

  const avant = journal.pushs.length;
  let bilan = await rappelsPesee(2, aujourdhui);
  const envois = journal.pushs.slice(avant);
  p('pesée : seule la cliente abonnée, non pesée et non suspendue est rappelée',
    bilan.rappelees === 1 && envois.length === 1 && envois[0].title === 'C’est votre jour de pesée');
  p('pesée : le rappel ouvre la page du suivi', envois[0]?.url === '/?page=progress' && envois[0]?.tag === 'pesee');
  p('pesée : celle qui s\'est déjà pesée ce matin ne reçoit rien',
    !envois.some((x) => x.endpoints.some((e) => e.includes('pesee-faite'))));
  p('pesée : une cliente suspendue n\'est jamais rappelée',
    !envois.some((x) => x.endpoints.some((e) => e.includes('pesee-susp'))));
  p('pesée : une cliente sans abonnement n\'est pas comptée comme rappelée',
    !envois.some((x) => x.endpoints.some((e) => e.includes('pesee-muette'))));

  bilan = await rappelsPesee(2, aujourdhui);
  p('pesée : pas de second rappel dans la semaine', bilan.rappelees === 0);

  bilan = await rappelsPesee(4, aujourdhui);
  p('pesée : un autre jour ne réveille personne', bilan.examinees === 0 && bilan.rappelees === 0);
  bilan = await rappelsPesee(null, aujourdhui);
  p('pesée : sans jour, rien ne part', bilan.rappelees === 0);
}

/* ------------------------------------------------- dates et semaines --- */
{
  const { isoLocal, aujourdhuiIso, lundiDeLaSemaine } = await import('../../src/lib/dateLocale.ts');

  // Le piège d'origine : toISOString() rend la date UTC, donc la veille à Paris.
  const nuit = new Date(2026, 9, 15, 0, 30);          // 15 octobre, 0 h 30 local
  p('date : minuit passé reste le bon jour', isoLocal(nuit) === '2026-10-15',
    isoLocal(nuit));
  p('date : toISOString donnait bien la veille',
    nuit.toISOString().split('T')[0] !== isoLocal(nuit));
  p('date : un mois et un jour à un chiffre sont complétés',
    isoLocal(new Date(2026, 0, 5, 12, 0)) === '2026-01-05');
  p('date : aujourd\'hui est au format attendu', /^\d{4}-\d{2}-\d{2}$/.test(aujourdhuiIso()));

  // Le dimanche doit revenir de six jours, pas avancer d'un.
  const lundiAttendu = '2026-10-12';
  const jours = [12, 13, 14, 15, 16, 17, 18];         // du lundi 12 au dimanche 18
  p('semaine : les sept jours renvoient au même lundi',
    jours.every((j) => isoLocal(lundiDeLaSemaine(new Date(2026, 9, j, 14, 0))) === lundiAttendu),
    jours.map((j) => isoLocal(lundiDeLaSemaine(new Date(2026, 9, j, 14, 0)))).join(' '));
  p('semaine : le dimanche ne saute pas à la semaine suivante',
    isoLocal(lundiDeLaSemaine(new Date(2026, 9, 18, 14, 0))) === lundiAttendu);
  p('semaine : le lundi suivant ouvre bien une nouvelle semaine',
    isoLocal(lundiDeLaSemaine(new Date(2026, 9, 19, 14, 0))) === '2026-10-19');
  p('semaine : le lundi est pris à minuit, heure locale',
    lundiDeLaSemaine(new Date(2026, 9, 15, 23, 45)).getHours() === 0);
}

/* ------------------------------------------ la recette derrière une case --- */
{
  const { decomposer, composerCle, resoudreRepas, ingredientsDuRepas } =
    await import('../../src/lib/repasPlanifie.ts');

  const base = [{ name: 'Poulet', quantity: 150, unit: 'g', category: 'boucherie-charcuterie' }];
  const legere = [{ name: 'Poulet', quantity: 100, unit: 'g', category: 'boucherie-charcuterie' }];
  const recettes = [{
    id: 'r1', ingredients: base,
    variants: [{ id: 'v1', name: 'Version légère', ingredients: legere }, { id: 'v2', name: 'Version copieuse' }],
  }];

  p('repas : une case sans version rend la recette',
    decomposer('r1').varianteId === null && resoudreRepas('r1', recettes)?.variante === null);
  p('repas : la clé d\'une version se relit',
    decomposer(composerCle('r1', { id: 'v1' })).varianteId === 'v1');
  p('repas : un nom de version avec tiret bas n\'est plus tronqué',
    decomposer('r1_variant_Version_tres_legere').varianteId === 'Version_tres_legere');

  // Le défaut principal : les ingrédients d'un repas posé en version.
  p('courses : un repas posé en version livre ses ingrédients',
    ingredientsDuRepas('r1_variant_v1', recettes)[0]?.quantity === 100,
    JSON.stringify(ingredientsDuRepas('r1_variant_v1', recettes)));
  p('courses : une version sans ingrédients propres reprend ceux de la recette',
    ingredientsDuRepas('r1_variant_v2', recettes)[0]?.quantity === 150);
  p('courses : une version disparue retombe sur la recette, le repas ne s\'évapore pas',
    ingredientsDuRepas('r1_variant_supprimee', recettes)[0]?.quantity === 150
      && resoudreRepas('r1_variant_supprimee', recettes)?.recette.id === 'r1');
  p('courses : une recette retirée du catalogue ne rend rien',
    ingredientsDuRepas('inconnue_variant_v1', recettes).length === 0
      && resoudreRepas('inconnue', recettes) === null);
  p('repas : une version repérée par son rang se retrouve encore',
    resoudreRepas('r1_variant_0', recettes)?.variante?.id === 'v1');

  /*
    L'addition elle-même, telle que la liste de courses l'appelle : c'est le
    défaut d'origine, une semaine entière de repas posés en version ne
    produisait aucune ligne.
  */
  const { listeDeCourses } = await import('../../src/lib/repasPlanifie.ts');
  const semaine = [
    { meals: { 'déjeuner_plat': 'r1', 'dîner_plat': 'r1_variant_v1' } },
    { meals: { 'déjeuner_plat': 'r1_variant_v1', 'dîner_plat': null } },
  ];
  const lignes = listeDeCourses(semaine, recettes);
  p('courses : une semaine mêlant recette et versions produit une seule ligne additionnée',
    lignes.length === 1 && lignes[0].name === 'Poulet' && lignes[0].quantity === 350,
    JSON.stringify(lignes));
  p('courses : la ligne garde son unité et son rayon',
    lignes[0]?.unit === 'g' && lignes[0]?.category === 'boucherie-charcuterie');
  p('courses : avant la correction, les deux versions ne pesaient rien',
    listeDeCourses([{ meals: { a: 'r1_variant_v1' } }], recettes)[0]?.quantity === 100);
  p('courses : une case vide ou nulle ne casse pas l\'addition',
    listeDeCourses([{ meals: { a: null, b: undefined, c: '' } }], recettes).length === 0);
  p('courses : deux unités différentes font deux lignes',
    listeDeCourses([{ meals: { a: 'r2' } }], [...recettes, {
      id: 'r2',
      ingredients: [
        { name: 'Tomates', quantity: 2, unit: 'pièce', category: 'fruits-legumes' },
        { name: 'Tomates', quantity: 200, unit: 'g', category: 'fruits-legumes' },
      ],
    }]).length === 2);

  /* ---- la liste pour plusieurs personnes ---- */

  const { nombreDePersonnes, PERSONNES_MAX } = await import('../../src/lib/repasPlanifie.ts');

  p('courses : sans argument, rien ne change — une personne',
    listeDeCourses(semaine, recettes)[0].quantity === 350);
  p('courses : pour deux, les quantités doublent',
    listeDeCourses(semaine, recettes, 2)[0].quantity === 700);
  p('courses : pour quatre, elles quadruplent',
    listeDeCourses(semaine, recettes, 4)[0].quantity === 1400);

  /*
    La multiplication ne doit pas défaire le regroupement : trois repas de
    la même recette restent UNE ligne, pas trois. Un bug qui multiplierait
    avant d'additionner le ferait encore passer — celui-ci va plus loin et
    vérifie le total.
  */
  const troisFois = listeDeCourses(
    [{ meals: { a: 'r1', b: 'r1', c: 'r1' } }], recettes, 2,
  );
  /* r1 porte 150 g de poulet : trois repas font 450 g, doublés 900 g. */
  p('courses : le regroupement survit à la multiplication',
    troisFois.length === 1 && troisFois[0].quantity === 900,
    JSON.stringify(troisFois));

  /*
    Le nombre de personnes est borné, et une valeur absurde ne doit jamais
    vider la liste ni la rendre délirante. Zéro est le cas qui fait mal : il
    mettrait toutes les quantités à 0 et une cliente partirait faire ses
    courses avec « 0 g de poulet ».
  */
  p('courses : zéro personne est ramené à une, pas à rien',
    listeDeCourses(semaine, recettes, 0)[0].quantity === 350);
  p('courses : un nombre négatif aussi',
    listeDeCourses(semaine, recettes, -3)[0].quantity === 350);
  p('courses : au-delà du maximum, on plafonne',
    listeDeCourses(semaine, recettes, 99)[0].quantity === 350 * PERSONNES_MAX);
  p('courses : une valeur qui n\'est pas un nombre vaut une personne',
    listeDeCourses(semaine, recettes, NaN)[0].quantity === 350
    && listeDeCourses(semaine, recettes, undefined)[0].quantity === 350);
  p('courses : un nombre à virgule est arrondi, pas tronqué',
    nombreDePersonnes(2.6) === 3 && nombreDePersonnes(2.4) === 2);
  p('courses : la borne vaut aussi pour le réglage lu dans le profil',
    nombreDePersonnes(null) === 1 && nombreDePersonnes('3') === 3 && nombreDePersonnes('x') === 1);

  /*
    Les décimales ne doivent pas déraper — y compris SANS multiplication.

    Ce défaut-là existait avant le réglage du foyer : trois cuillerées de
    0,1 l posées dans la semaine donnaient « 0.30000000000000004 l » dans la
    liste de courses, affiché tel quel à la cliente. L'addition seule suffit
    à le produire, c'est pourquoi le premier contrôle ci-dessous est à une
    personne.
  */
  const RECETTE_HUILE = {
    id: 'r3',
    ingredients: [{ name: 'Huile', quantity: 0.1, unit: 'l', category: 'epicerie-salee' }],
  };
  const troisCuillerees = [{ meals: { a: 'r3', b: 'r3', c: 'r3' } }];
  p('courses : pas de dérive en virgule flottante, même à une personne',
    listeDeCourses(troisCuillerees, [...recettes, RECETTE_HUILE])[0].quantity === 0.3,
    String(listeDeCourses(troisCuillerees, [...recettes, RECETTE_HUILE])[0].quantity));
  p('courses : ni après multiplication',
    listeDeCourses([{ meals: { a: 'r3' } }], [...recettes, RECETTE_HUILE], 3)[0].quantity === 0.3);
}

/* --------------------------------------------- les rayons de la liste --- */
{
  const { rangerParRayon, RAYON_AUTRES } = await import('../../src/lib/rayons.ts');
  const CONNUS = ['fruits-legumes', 'poisson', 'epicerie-salee', RAYON_AUTRES];

  const liste = [
    { name: 'Tomates', category: 'fruits-legumes' },
    { name: 'Thon', category: 'poisson' },
    { name: 'Sel', category: 'epicerie-salee' },
    { name: 'Sauce soja', category: 'sauces' },        // rayon qui n'existe pas
    { name: 'Curcuma', category: 'epices' },           // idem
    { name: 'Ajouté à la main', category: RAYON_AUTRES },
    { name: 'Sans rayon', category: null },
    { name: 'Rayon vide', category: '' },
  ];
  const range = rangerParRayon(liste, CONNUS);
  const total = range.reduce((n, r) => n + r.articles.length, 0);

  // La garantie qui compte : « 3 / 15 articles cochés » ne peut plus mentir.
  p('rayons : aucun article ne se perd', total === liste.length, `${total} sur ${liste.length}`);
  p('rayons : les rayons inconnus tombent dans « Autres »',
    range.find((r) => r.cle === RAYON_AUTRES)?.articles.length === 5,
    JSON.stringify(range.map((r) => [r.cle, r.articles.length])));
  p('rayons : un article sans rayon du tout est rattrapé',
    range.find((r) => r.cle === RAYON_AUTRES)?.articles.some((a) => a.name === 'Sans rayon'));
  p('rayons : « Autres » vient toujours en dernier',
    range[range.length - 1]?.cle === RAYON_AUTRES);
  p('rayons : l\'ordre des rayons connus est respecté',
    range.map((r) => r.cle).join(',') === `fruits-legumes,poisson,epicerie-salee,${RAYON_AUTRES}`);
  p('rayons : un rayon sans article n\'apparaît pas',
    !rangerParRayon([{ category: 'poisson' }], CONNUS).some((r) => r.cle === 'fruits-legumes'));
  p('rayons : sans rien d\'inconnu, « Autres » ne s\'affiche pas',
    !rangerParRayon([{ category: 'poisson' }], CONNUS).some((r) => r.cle === RAYON_AUTRES));
  p('rayons : une liste vide ne rend aucun rayon', rangerParRayon([], CONNUS).length === 0);

  // Replié, un rayon ne montre plus ses articles : sa ligne doit tout dire.
  const { resumeDuRayon } = await import('../../src/lib/rayons.ts');
  p('rayon replié : rien de coché, on annonce le nombre',
    resumeDuRayon([{}, {}, {}]) === '3 articles');
  p('rayon replié : un seul article reste au singulier',
    resumeDuRayon([{}]) === '1 article');
  p('rayon replié : en cours, on reprend la forme de l\'en-tête de page',
    resumeDuRayon([{ checked: true }, {}, {}]) === '1 / 3 cochés');
  p('rayon replié : terminé, on le dit sans chiffre',
    resumeDuRayon([{ checked: true }, { checked: true }]) === 'Tout est coché');
  p('rayon replié : un rayon vide ne compte rien', resumeDuRayon([]) === '0 article');
}

/* ------------------------------------------------------------- l'IMC --- */
{
  const { imc, imcAffiche, categorieImc, SANS_TAILLE } = await import('../../src/lib/imc.ts');

  p('IMC : sans la taille, on n\'annonce rien',
    imc(60) === null && categorieImc(imc(60)) === null && imcAffiche(imc(60)) === '—');
  p('IMC : la taille inventée de 1,70 m donnait une catégorie fausse',
    imc(60, 155) === 25 && Number((60 / 1.7 ** 2).toFixed(1)) === 20.8);
  p('IMC : 60 kg pour 1,55 m, c\'est « Surpoids »', categorieImc(imc(60, 155)).texte === 'Surpoids');
  p('IMC : les seuils de l\'OMS sont respectés',
    categorieImc(18.4).texte === 'Insuffisance pondérale'
      && categorieImc(18.5).texte === 'Poids normal'
      && categorieImc(24.9).texte === 'Poids normal'
      && categorieImc(25).texte === 'Surpoids'
      && categorieImc(30).texte === 'Obésité');
  p('IMC : la virgule est française', imcAffiche(imc(60, 155)) === '25,0');
  p('IMC : un poids ou une taille absurde ne produit pas de chiffre',
    imc(0, 170) === null && imc(60, 0) === null && imc(60, -5) === null);
  p('IMC : l\'invitation à renseigner la taille existe', SANS_TAILLE.includes('taille'));
}

let ko = 0;
for (const [n, ok, d] of T) { if (!ok) ko++; console.log((ok ? '  OK  ' : '  KO  ') + n + (d && !ok ? ' -> ' + d : '')); }
console.log(`\n${T.length - ko} contrôle${T.length - ko > 1 ? 's' : ''} passe${T.length - ko > 1 ? 'nt' : ''}` + (ko ? `, ${ko} en échec` : ''));
process.exit(ko ? 1 : 0);
