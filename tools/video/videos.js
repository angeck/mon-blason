// mypocketclub · tutos en vidéo : le déroulé de chaque vidéo (bêta 1.18.0). Temps en secondes, depuis le début de la scène.
// tap : le doigt va sur la zone (data-k) et la touche à l'instant t ; then : ce que l'écran devient ; scroll : la page défile ; toast : le message blanc.
const $k = (r, k) => r.querySelector(`[data-k="${k}"]`);
const show = (r, k) => $k(r, k).classList.remove('hide'), hide = (r, k) => $k(r, k).classList.add('hide');
const txt = (r, k, s) => { const e = $k(r, k); e.textContent = s; e.classList.remove('e'); };
const pill = (r, k, s, c) => { const e = $k(r, k); e.textContent = s; e.className = 'pill ' + c; };
const repondu = (r) => { hide(r, 'pair'); show(r, 'fait'); pill(r, 'st', 'Léa vient', 'ok'); };
const sceneReponse = (dur) => ({ ecran: 'accueilParent', dur, ops: [{ t: 3.2, tap: 'oui', then: repondu }, { t: 3.7, toast: 'Réponse enregistrée : le coach la voit', dur: 3 }] });

const VIDEOS = {
  'tuto-famille': { role: 'Famille', chapitres: [
    { titre: 'Dis si ton enfant vient', sous: 'Une carte jaune sur l’Accueil : une touche, et le coach le sait.', scenes: [sceneReponse(9.5)] },
    { titre: 'Remplis la fiche de ton enfant', sous: 'Le bouton jaune « Joueur » ouvre l’espace joueur : contact d’urgence et autorisations.', scenes: [
      { ecran: 'accueilParent', dur: 3.4, init: repondu, ops: [{ t: 2.4, tap: 'fam' }] },
      { ecran: 'enfants', dur: 13, ops: [
        { t: 2.2, tap: 'u1', then: (r) => txt(r, 'u1', 'Paul Martin (papa)') },
        { t: 3.9, tap: 'u2', then: (r) => { txt(r, 'u2', '06 00 00 00 00'); pill(r, 'urgp', 'Complet', 'ok'); } },
        { t: 5.8, tap: 'a4', then: (r) => $k(r, 'a4').classList.add('on') },
        { t: 6.6, scroll: 150, dur: 0.9 },
        { t: 8.6, tap: 'save' }, { t: 9, toast: 'Fiche de Léa enregistrée', dur: 3 }] }] },
    { titre: 'Suis l’équipe et son classement', sous: 'L’onglet Équipe montre la page de l’équipe. Le classement vient de la fédération.', scenes: [
      { ecran: 'equipeFam', dur: 12.5, ops: [{ t: 2.6, scroll: 250, dur: 2.2 }, { t: 6.4, scroll: 520, dur: 2 }] }] },
    { titre: 'Résultats et matchs du club', sous: 'L’Accueil garde les résultats 36 heures. Dans l’Agenda, « Le club » montre tous les matchs.', scenes: [
      { ecran: 'accueilResultats', dur: 7.2, ops: [{ t: 2.6, tap: 'r2', then: (r) => { $k(r, 'r1').classList.remove('on'); $k(r, 'r2').classList.add('on'); hide(r, 'mine'); show(r, 'all'); } }, { t: 6.3, tap: 't1' }] },
      { ecran: 'agendaClub', dur: 7.5, ops: [{ t: 3.2, scroll: 130, dur: 1.6 }] }] },
  ] },
  'tuto-president': { role: 'Président', chapitres: [
    { titre: 'Tout le club sur une page', sous: 'La Vue d’ensemble dit ce qui t’attend. Une tuile mène à sa liste.', scenes: [
      { ecran: 'presVue', dur: 6.4, ops: [{ t: 5.4, tap: 'dem' }] },
      { ecran: 'presDemandes', dur: 8.4, ops: [
        { t: 2.3, tap: 'ok1', then: (r) => { hide(r, 'd1'); $k(r, 'cnt').textContent = '1'; $k(r, 'd2').classList.add('hl'); } }, { t: 2.7, toast: 'Sophie Bernard validée : elle voit l’équipe', dur: 2 },
        { t: 5.3, tap: 'ok2', then: (r) => { hide(r, 'd2'); $k(r, 'cnt').textContent = '0'; } }, { t: 5.7, toast: 'Karim Haddad validé', dur: 2.2 }] }] },
    { titre: 'Importe tout le club d’un coup', sous: 'Un fichier Excel : les équipes et les joueurs. Rien n’est créé en double.', scenes: [
      { ecran: 'presEquipes', dur: 5.6, ops: [{ t: 1.8, scroll: 70, dur: 1 }, { t: 4.6, tap: 'imp' }] },
      { ecran: 'presImport', dur: 9.4, ops: [{ t: 3.4, scroll: 170, dur: 1.4 }, { t: 6.6, tap: 'go' }, { t: 7, toast: 'Import terminé : 6 équipes créées, 137 joueurs ajoutés', dur: 2.4 }] }] },
    { titre: 'Donne les fonctions du bureau', sous: 'Chacun reçoit les accès de sa fonction. Le gestionnaire de l’appli t’aide au quotidien.', scenes: [
      { ecran: 'presBureau', dur: 11, ops: [{ t: 1.6, scroll: 90, dur: 1 },
        { t: 4, tap: 'gnom', then: (r) => txt(r, 'gnom', 'Karim Haddad') },
        { t: 6, tap: 'nom', then: (r) => { $k(r, 'gest').textContent = 'Karim Haddad · équipes, événements, annonces, vitrine'; pill(r, 'gesp', 'Tenu', 'ok'); hide(r, 'gsel'); hide(r, 'nom'); } },
        { t: 6.4, toast: 'Karim Haddad est gestionnaire de l’appli', dur: 3 }] }] },
    { titre: 'Mets la vitrine du club en ligne', sous: 'La page publique se remplit seule. Les familles demandent un essai sans créer de compte.', scenes: [
      { ecran: 'presVitrine', dur: 6.2, ops: [{ t: 3, tap: 'on', then: (r) => $k(r, 'on').classList.add('on') }, { t: 3.4, toast: 'Vitrine en ligne : mypocketclub.fr/bc-des-tilleuls', dur: 2.4 }] },
      { ecran: 'vitrine', dur: 9, ops: [{ t: 2.6, scroll: 150, dur: 1.6 }, { t: 5.6, scroll: 400, dur: 1.8 }] }] },
  ] },
  'tuto-decouverte': { role: 'En 1 minute', chapitres: [
    { titre: 'Les familles répondent en un geste', sous: 'Une carte jaune, une touche. Le coach sait qui vient.', scenes: [sceneReponse(8)] },
    { titre: 'Le coach fait l’appel en 10 secondes', sous: 'Les annoncés d’un seul geste, puis une touche pour les autres.', scenes: [
      { ecran: 'appel', dur: 10.5, ops: [
        { t: 2.6, tap: 'all', then: (r) => { r.querySelectorAll('[data-k="t9"] div').forEach((d, i) => { if (i !== 4 && i !== 9) d.classList.add('p'); }); $k(r, 'n').textContent = $k(r, 'n2').textContent = '10'; } },
        { t: 4.8, tap: 'j9', then: (r) => { $k(r, 'j9').classList.add('p'); $k(r, 'n').textContent = $k(r, 'n2').textContent = '11'; } },
        { t: 7, tap: 'fin' }, { t: 7.4, toast: 'Appel terminé : 11 présents, 1 excusé', dur: 2.6 }] }] },
    { titre: 'Le bureau voit tout le club', sous: 'Demandes, cotisations, équipes sans coach : tout est sur une page.', scenes: [
      { ecran: 'presVue', dur: 8.5, ops: [{ t: 3.2, scroll: 170, dur: 2 }] }] },
    { titre: 'Le club a sa vitrine et son classement', sous: 'Une page publique qui se remplit seule, avec le classement de la fédération.', scenes: [
      { ecran: 'vitrine', dur: 10, ops: [{ t: 2.6, scroll: 150, dur: 1.8 }, { t: 6, scroll: 400, dur: 2 }] }] },
  ] },
};
