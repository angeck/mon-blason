// mypocketclub · tutos en vidéo de la bêta 2.2.0 (chantier claude/76, lot 4) : le déroulé des vidéos des autres rôles et du coach redessiné.
// Mêmes règles que videos.js. En plus (moteur.js) : { t, type: 'k', text, dur } tape un texte lettre par lettre ; tick(r, tl) anime la scène.
const on = (r, k) => $k(r, k).classList.add('on');
const lerp = (a, b, k) => a + (b - a) * k, ease2 = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
// la tactique : positions de chaque pion à chaque étape (repère 300 × 280 du terrain dessiné)
const TAC = {
  at: [1, 3.8, 6.6, 9.4],
  txt: ['Étape 1 : le 1 remet en jeu derrière la ligne de fond.', 'Étape 2 : le 5 fait écran, le 2 sort vers la raquette.', 'Étape 3 : passe du 1 au 2, qui se retourne face au panier.', 'Étape 4 : le 4 coupe sous le panier et marque !'],
  pos: {
    p1: [[200, 14], [200, 14], [200, 14], [200, 14]], p2: [[60, 80], [60, 80], [150, 112], [150, 112]], p3: [[150, 175], [150, 175], [150, 175], [150, 175]],
    p4: [[250, 95], [250, 95], [250, 95], [172, 46]], p5: [[105, 45], [105, 45], [92, 82], [92, 82]],
    ball: [[188, 22], [188, 22], [188, 22], [140, 104]], d0: [[178, 62], [178, 62], [140, 80], [150, 70]], d1: [[228, 112], [228, 112], [228, 112], [200, 70]], d2: [[78, 104], [78, 104], [120, 120], [125, 118]],
  },
};
// étape 4 : la balle va du 2 au 4, puis au panier
const BALL4 = [[140, 104], [165, 52], [150, 30]];
function tickTactique(r, tl) {
  let s = 0; TAC.at.forEach((a, i) => { if (tl >= a) s = i; });
  const k = ease2((tl - TAC.at[s]) / 1.4);
  for (const [id, P] of Object.entries(TAC.pos)) {
    const el = $k(r, id); if (!el) continue;
    let a = P[Math.max(0, s - 1)], b = P[s];
    if (s === 0) a = b;
    let x = lerp(a[0], b[0], k), y = lerp(a[1], b[1], k);
    if (id === 'ball' && s === 3) { const k2 = ease2((tl - TAC.at[3] - 1.4) / 1.2); x = k2 > 0 ? lerp(BALL4[1][0], BALL4[2][0], k2) : lerp(BALL4[0][0], BALL4[1][0], k); y = k2 > 0 ? lerp(BALL4[1][1], BALL4[2][1], k2) : lerp(BALL4[0][1], BALL4[1][1], k); }
    el.setAttribute('transform', `translate(${x} ${y})`);
  }
  $k(r, 'step').textContent = `Étape ${s + 1} sur 4`; $k(r, 'txt').textContent = TAC.txt[s];
}
const appelOps = [
  { t: 2.4, tap: 'all', then: (r) => { r.querySelectorAll('[data-k="t9"] div').forEach((d, i) => { if (i !== 4 && i !== 9) d.classList.add('p'); }); $k(r, 'n').textContent = $k(r, 'n2').textContent = '10'; } },
  { t: 4.6, tap: 'j9', then: (r) => { $k(r, 'j9').classList.add('p'); $k(r, 'n').textContent = $k(r, 'n2').textContent = '11'; } },
  { t: 6.6, tap: 'fin' }, { t: 7, toast: 'Appel terminé : 11 présents, 1 excusé', dur: 2.6 }];

Object.assign(VIDEOS, {
  'tuto-joueur': { role: 'Joueur', chapitres: [
    { titre: 'Dis si tu viens', sous: 'Une carte jaune sur l’Accueil : une touche, et le coach le sait.', scenes: [
      { ecran: 'accueilJoueur', dur: 7.5, ops: [{ t: 2.8, tap: 'oui', then: (r) => { hide(r, 'pair'); show(r, 'fait'); pill(r, 'st', 'Je viens', 'ok'); } }, { t: 3.3, toast: 'Réponse enregistrée : le coach la voit', dur: 2.8 }] }] },
    { titre: 'Ta fiche, au même endroit', sous: 'Le bouton jaune « Joueur » : contact d’urgence, numéro, poste et taille.', scenes: [
      { ecran: 'accueilJoueur', dur: 2.8, init: (r) => { hide(r, 'pair'); show(r, 'fait'); pill(r, 'st', 'Je viens', 'ok'); }, ops: [{ t: 1.9, tap: 'fam' }] },
      { ecran: 'monProfil', dur: 10.5, ops: [
        { t: 1.8, tap: 'u1' }, { t: 2, type: 'u1', text: 'Nora Morel (sœur)', dur: 1 },
        { t: 3.6, tap: 'u2' }, { t: 3.8, type: 'u2', text: '06 00 00 00 00', dur: 0.9, then: (r) => pill(r, 'urgp', 'Complet', 'ok') },
        { t: 5.6, tap: 'tm', then: (r) => on(r, 'tm') },
        { t: 7.4, tap: 'save' }, { t: 7.8, toast: 'Ta fiche est enregistrée', dur: 2.4 }] }] },
    { titre: 'Ton équipe et son classement', sous: 'L’onglet Équipe : les entraînements, les matchs, le classement de la fédération.', scenes: [
      { ecran: 'equipeSeniors', dur: 10.5, ops: [{ t: 2.2, scroll: 240, dur: 2 }, { t: 5.6, scroll: 470, dur: 2 }] }] },
    { titre: 'Parle avec l’équipe', sous: 'Covoiturage, matériel : la discussion du rendez-vous. L’organisation y publie ses annonces.', scenes: [
      { ecran: 'evJoueur', dur: 12.5, ops: [{ t: 1.8, scroll: 230, dur: 1.6 },
        { t: 4.4, tap: 'txt' }, { t: 4.6, type: 'txt', text: 'Je peux prendre 3 personnes à la gare…', dur: 1.8 },
        { t: 7.2, tap: 'send', then: (r) => { show(r, 'mine'); $k(r, 'txt').textContent = 'Écrire un message…'; $k(r, 'txt').classList.add('e'); } },
        { t: 7.6, toast: 'Message envoyé à l’équipe', dur: 2.4 }] }] },
  ] },
  'tuto-supporteur': { role: 'Supporteur', chapitres: [
    { titre: 'Suis les équipes que tu aimes', sous: 'Onglet Club : touche une équipe, puis « Suivre cette équipe ».', scenes: [
      { ecran: 'clubApp', dur: 4.6, ops: [{ t: 3.4, tap: 'u15' }] },
      { ecran: 'equipeSup', dur: 7.4, ops: [{ t: 2.4, tap: 'suivre', then: (r) => { const b = $k(r, 'suivre'); b.textContent = 'Ne plus suivre'; b.classList.add('g'); } }, { t: 2.8, toast: 'Tu suis les U15 : leurs matchs sont dans ton agenda', dur: 3 }] }] },
    { titre: 'Tous les matchs du club', sous: 'Dans l’Agenda, « Le club » montre les matchs de toutes les équipes. Pas de réponse à donner.', scenes: [
      { ecran: 'agendaSup', dur: 8.5, ops: [{ t: 3.2, scroll: 120, dur: 1.6 }] }] },
    { titre: 'Les résultats et les nouvelles', sous: 'L’Accueil garde les résultats 36 heures, avec les annonces du club.', scenes: [
      { ecran: 'accueilSup', dur: 9, ops: [{ t: 3.6, scroll: 110, dur: 1.6 }] }] },
  ] },
  'tuto-tresorier': { role: 'Trésorier', chapitres: [
    { titre: 'Fixe les tarifs une fois', sous: 'Colle une grille ou choisis un fichier : chaque joueur sait ce qu’il doit.', scenes: [
      { ecran: 'tresTarifs', dur: 11, ops: [
        { t: 1.4, tap: 'grille' }, { t: 1.6, type: 'grille', text: 'U9 ; 120 ; 35\nU11 ; 140 ; 45\nU13 ; 140 ; 45\nU15 ; 170 ; 60\nSeniors ; 170 ; 60', dur: 1.8 },
        { t: 4.4, tap: 'verif', then: (r) => show(r, 'res') }, { t: 7.6, tap: 'add' }, { t: 8, toast: '5 tarifs ajoutés : les montants dus sont calculés', dur: 2.8 }] }] },
    { titre: 'Tiens les comptes du club', sous: 'Dépenses et recettes en direct, même depuis le téléphone. Les cotisations arrivent toutes seules.', scenes: [
      { ecran: 'tresComptes', dur: 11, ops: [
        { t: 1.6, tap: 'dep', then: (r) => show(r, 'form') }, { t: 2.4, type: 'mt', text: '96', dur: 0.6 }, { t: 3.4, type: 'lib', text: '12 ballons taille 5', dur: 1.4 },
        { t: 5.8, tap: 'save', then: (r) => { hide(r, 'form'); show(r, 'new'); $k(r, 'tot').textContent = '2 322 €'; $k(r, 'cc').textContent = '2 277 €'; } },
        { t: 6.2, toast: 'Dépense ajoutée, avec la photo du ticket', dur: 2.6 }] },
      { ecran: 'tresBilan', dur: 7, ops: [{ t: 3.6, tap: 'pdf' }, { t: 4, toast: 'Le bilan pour l’assemblée générale, en PDF', dur: 2.4 }] }] },
    { titre: 'Note un versement', sous: 'La famille voit sa cotisation payée. L’attestation de paiement est prête en PDF.', scenes: [
      { ecran: 'tresCotis', dur: 3.8, ops: [{ t: 2.6, tap: 'tom' }] },
      { ecran: 'tresJoueur', dur: 10, ops: [
        { t: 1.6, tap: 'ch', then: (r) => on(r, 'ch') },
        { t: 3.4, tap: 'ok', then: (r) => { pill(r, 'st', 'Cotisation payée', 'ok'); $k(r, 'paye').textContent = '120 €'; $k(r, 'reste').textContent = '0 €'; hide(r, 'vers'); show(r, 'att'); } },
        { t: 3.8, toast: 'Versement de 70 € noté : cotisation payée', dur: 2.2 },
        { t: 6.6, tap: 'att' }, { t: 7, toast: 'Attestation de paiement prête (PDF)', dur: 2.6 }] }] },
    { titre: 'Relance en une touche', sous: 'Un rappel dans l’application à chaque famille qui doit encore. Jamais deux fois la même semaine.', scenes: [
      { ecran: 'tresCotis', dur: 8, ops: [
        { t: 2.4, tap: 'rel', then: (r) => { const b = $k(r, 'rel'); b.textContent = 'Confirmer : relancer 14 familles'; b.classList.remove('g'); } },
        { t: 4.4, tap: 'rel', then: (r) => { const b = $k(r, 'rel'); b.textContent = 'Relance faite aujourd’hui'; b.classList.add('g'); } },
        { t: 4.8, toast: '14 familles relancées dans l’application', dur: 2.8 }] }] },
    { titre: 'Valide les heures des coachs', sous: 'Chaque coach envoie son relevé du mois. Tu valides ou tu refuses.', scenes: [
      { ecran: 'tresHeures', dur: 8, ops: [
        { t: 2.4, tap: 'v1', then: (r) => { hide(r, 'h1'); $k(r, 'cnt').textContent = '1'; $k(r, 'h2').classList.add('hl'); } }, { t: 2.8, toast: 'Relevé de Julien Roux validé : 168 €', dur: 2.6 }] }] },
  ] },
  'tuto-secretariat': { role: 'Secrétariat', chapitres: [
    { titre: 'Valide les nouveaux membres', sous: 'Joueurs, parents, supporteurs et coachs : tant que tu n’as pas validé, ils ne voient rien.', scenes: [
      { ecran: 'secApercu', dur: 4.6, ops: [{ t: 3.4, tap: 'dem' }] },
      { ecran: 'secFiches', dur: 8, ops: [
        { t: 1.8, tap: 'ok1', then: (r) => { hide(r, 'd1'); $k(r, 'cnt').textContent = '2'; $k(r, 'd2').classList.add('hl'); } }, { t: 2.2, toast: 'Claire Fontaine validée : elle voit l’équipe', dur: 2 },
        { t: 4.8, tap: 'ok2', then: (r) => { hide(r, 'd2'); $k(r, 'cnt').textContent = '1'; } }, { t: 5.2, toast: 'Sarah Lemoine validée comme coach', dur: 2.4 }] }] },
    { titre: 'Importe la liste des joueurs', sous: 'Un fichier Excel ou une liste collée. Une fiche qui existe déjà est reliée, jamais recréée.', scenes: [
      { ecran: 'secImport', dur: 10.5, ops: [{ t: 2.2, tap: 'verif', then: (r) => show(r, 'res') }, { t: 5, tap: 'rel', then: (r) => pill(r, 'rel', 'Reliée', 'ok') },
        { t: 7, tap: 'ok' }, { t: 7.4, toast: 'Import terminé : 9 joueuses ajoutées, 1 reliée', dur: 2.8 }] }] },
    { titre: 'Tiens les licences à jour', sous: 'Filtre « Licence à finir », puis la licence, le numéro et le certificat (oui ou non).', scenes: [
      { ecran: 'secLicences', dur: 4.2, ops: [{ t: 3, tap: 'manon' }] },
      { ecran: 'secLicFiche', dur: 9.5, ops: [
        { t: 1.6, tap: 'val', then: (r) => on(r, 'val') },
        { t: 3.2, tap: 'num' }, { t: 3.4, type: 'num', text: 'VT 123456', dur: 0.9 },
        { t: 5, tap: 'oui', then: (r) => $k(r, 'oui').classList.remove('g') },
        { t: 6.6, tap: 'save' }, { t: 7, toast: 'Licence de Manon Petit à jour', dur: 2.4 }] }] },
  ] },
  'tuto-dt': { role: 'Directeur technique', chapitres: [
    { titre: 'Vois où en sont les équipes', sous: 'L’Aperçu dit ce qui attend, et la présence de chaque équipe.', scenes: [
      { ecran: 'dtApercu', dur: 7.5, ops: [{ t: 3, scroll: 120, dur: 1.8 }] }] },
    { titre: 'Nomme les coachs', sous: 'Touche une équipe : son coach se nomme dans « Réglages ».', scenes: [
      { ecran: 'dtEquipes', dur: 3.8, ops: [{ t: 2.6, tap: 'u13' }] },
      { ecran: 'dtReglages', dur: 8, ops: [
        { t: 1.6, tap: 'nom', then: (r) => { $k(r, 'nom').textContent = 'Sarah Lemoine'; $k(r, 'nom').classList.remove('e'); } },
        { t: 3.6, tap: 'ok', then: (r) => { $k(r, 'cst').textContent = 'Sarah Lemoine'; hide(r, 'sel'); hide(r, 'ok'); } }, { t: 4, toast: 'Sarah Lemoine est coach des U13 F', dur: 2.6 }] }] },
    { titre: 'Valide les exercices du club', sous: 'Les coachs proposent, tu valides : l’exercice rejoint la banque du club.', scenes: [
      { ecran: 'dtExos', dur: 7.5, ops: [{ t: 2.6, tap: 'v1', then: (r) => { hide(r, 'x1'); $k(r, 'cnt').textContent = '1'; } }, { t: 3, toast: 'Exercice validé : il est dans la banque du club', dur: 2.8 }] }] },
    { titre: 'Joue avec un autre club', sous: 'Les ententes : une équipe commune avec un club voisin, quand il manque des joueurs.', scenes: [
      { ecran: 'dtEntentes', dur: 7.5, ops: [{ t: 2.6, tap: 'ok', then: (r) => { hide(r, 'btns'); pill(r, 'st', 'Active', 'ok'); } }, { t: 3, toast: 'Entente acceptée avec Val Vert Basket', dur: 2.8 }] }] },
  ] },
  'tuto-gestionnaire': { role: 'Gestionnaire de l’appli', chapitres: [
    { titre: 'Crée les événements du club', sous: 'Une image, tout le club prévenu, et une discussion si tu veux.', scenes: [
      { ecran: 'gesEvent', dur: 13, ops: [
        { t: 1.4, tap: 'tit' }, { t: 1.6, type: 'tit', text: 'Fête de Noël du club', dur: 1 },
        { t: 3.6, tap: 'img', then: (r) => { hide(r, 'img'); show(r, 'hero'); } },
        { t: 5.6, scroll: 120, dur: 1 },
        { t: 7.4, tap: 'disc', then: (r) => on(r, 'disc') },
        { t: 9.2, tap: 'save' }, { t: 9.6, toast: 'Rendez-vous créé : tout le club est prévenu', dur: 3 }] }] },
    { titre: 'Publie une annonce', sous: 'Elle reste en haut de l’Accueil de chacun jusqu’à ce qu’il l’ait lue.', scenes: [
      { ecran: 'gesAnnonce', dur: 10, ops: [
        { t: 1.4, tap: 'tit' }, { t: 1.6, type: 'tit', text: 'Gymnase fermé samedi', dur: 1 },
        { t: 3.2, tap: 'txt' }, { t: 3.4, type: 'txt', text: 'Les entraînements du samedi 19 sont annulés. Bonnes fêtes à tous !', dur: 1.8 },
        { t: 6.4, tap: 'pub' }, { t: 6.8, toast: 'Annonce publiée pour tout le club', dur: 2.8 }] }] },
    { titre: 'Fais vivre la vitrine', sous: 'La page publique du club : textes, tarifs, pièces à fournir, partenaires.', scenes: [
      { ecran: 'gesVitrine', dur: 8.5, ops: [
        { t: 1.6, tap: 'pres' }, { t: 1.8, type: 'pres', text: 'Le basket pour tout le monde, de 5 à 77 ans. Viens essayer avant de t’inscrire !', dur: 1.8 },
        { t: 5, tap: 'save' }, { t: 5.4, toast: 'Vitrine à jour : mypocketclub.fr/bc-des-tilleuls', dur: 2.6 }] },
      { ecran: 'vitrine', dur: 5, ops: [{ t: 1.6, scroll: 150, dur: 1.6 }] }] },
    { titre: 'Qui est qui dans le club', sous: 'La liste des membres, avec une recherche. Ni argent, ni licences.', scenes: [
      { ecran: 'gesMembres', dur: 7, ops: [{ t: 1.8, tap: 'q' }, { t: 2, type: 'q', text: 'coach', dur: 0.7 },
        { t: 3, then: (r) => r.querySelectorAll('[data-k="all"] .row').forEach((x) => { if (!/^o\d$/.test(x.dataset.k || '')) x.classList.add('hide'); else x.classList.remove('sep'); }) }] }] },
  ] },
  'tuto-coach': { role: 'Coach', chapitres: [
    { titre: 'Crée ton entraînement', sous: 'Une seule fois : il revient chaque samedi et les familles sont prévenues.', scenes: [
      { ecran: 'agendaCoach', dur: 3.2, ops: [{ t: 2, tap: 'add' }] },
      { ecran: 'evForm', dur: 9.5, ops: [
        { t: 1.4, tap: 'h' }, { t: 1.6, type: 'h', text: '14 h 00 – 15 h 30', dur: 0.8 },
        { t: 3, tap: 'lieu' }, { t: 3.2, type: 'lieu', text: 'Gymnase des Tilleuls', dur: 0.8 },
        { t: 4.8, tap: 'rep', then: (r) => on(r, 'rep') },
        { t: 6.6, tap: 'save' }, { t: 7, toast: 'Rendez-vous créé : « Tu viens ? » envoyé à 20 familles', dur: 2.5 }] }] },
    { titre: 'Choisis les exercices', sous: 'Pioche dans ta banque, celle du club, ou demande à l’IA. La durée se calcule seule.', scenes: [
      { ecran: 'agendaCoach', dur: 3.4, init: (r) => show(r, 'new'), ops: [{ t: 2.2, tap: 'prep' }] },
      { ecran: 'seance', dur: 8.5, ops: [
        { t: 1.6, tap: 'a1', then: (r) => { const b = $k(r, 'a1'); b.textContent = 'Ajouté ✓'; b.classList.add('done'); $k(r, 'ms').textContent = '1 exercice · 7 min · reste 1 h 23'; } },
        { t: 3.6, tap: 'a2', then: (r) => { const b = $k(r, 'a2'); b.textContent = 'Ajouté ✓'; b.classList.add('done'); $k(r, 'ms').textContent = '2 exercices · 17 min · reste 1 h 13'; } },
        { t: 4, toast: 'Ajouté à ta séance (2 exercices, 17 min)', dur: 2.6 }] }] },
    { titre: 'Fais l’appel en 10 secondes', sous: 'Les annoncés d’un seul geste, puis une touche pour les retardataires.', scenes: [
      { ecran: 'appelU9', dur: 10, ops: appelOps }] },
    { titre: 'Montre une tactique', sous: 'Animée étape par étape, sur ton téléphone, au bord du terrain.', scenes: [
      { ecran: 'tactique', dur: 13.5, tick: tickTactique }] },
    { titre: 'Remplis les fiches des joueurs', sous: 'Numéro, poste, taille : prêt pour la feuille de match et la commande de maillots.', scenes: [
      { ecran: 'ficheCoach', dur: 9.5, ops: [
        { t: 1.4, tap: 'num' }, { t: 1.6, type: 'num', text: '7', dur: 0.3 },
        { t: 3, tap: 'po', then: (r) => on(r, 'po') }, { t: 4.6, tap: 'ta', then: (r) => on(r, 'ta') },
        { t: 6.4, tap: 'save' }, { t: 6.8, toast: 'Fiche d’Adam enregistrée', dur: 2.4 }] }] },
    { titre: 'Préviens tout le monde', sous: 'Tes annonces arrivent à chacun. Les familles s’organisent dans la discussion.', scenes: [
      { ecran: 'evCoach', dur: 10.5, ops: [
        { t: 1.6, tap: 'txt' }, { t: 1.8, type: 'txt', text: 'Départ 9 h 15 devant le gymnase des Tilleuls…', dur: 1.6 },
        { t: 4.2, tap: 'go', then: (r) => { show(r, 'pub'); $k(r, 'txt').textContent = 'Écrire une annonce…'; $k(r, 'txt').classList.add('e'); } },
        { t: 4.6, toast: 'Annonce envoyée : une notification à chacun', dur: 2.6 },
        { t: 7.4, scroll: 160, dur: 1.4 }] }] },
  ] },
});
