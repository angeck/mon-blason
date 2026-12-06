// mypocketclub · tutos en vidéo : écrans dessinés de la bêta 2.2.0 (chantier claude/76, lot 4) : joueur, supporteur, trésorier,
// secrétariat, directeur technique, gestionnaire de l'appli et coach redessiné. Ils suivent les écrans de la bêta 2.1.2, en thème sombre.
// Mêmes outils que ecrans.js (hd, tabbar, pg, day, I). Club fictif « BC des Tilleuls » ; tous les noms et les chiffres sont inventés.
const JOUEUR = 'Joueur · Seniors', SUP = 'Supporteur', COACHU9 = 'Coach · U9 mixte';
const espace = (k, title, tabs, on, dot) => hd({ roles: true, dot, back: true, kicker: 'Espace ' + k, title, tabs, on });
const T_TRES = ['Aperçu', 'Comptes', 'Cotisations', 'Tarifs', 'Heures des coachs']; // bêta 2.8.0 : onglet « Comptes » (2.4.0)
const T_SEC = ['Aperçu', 'Licences', 'Fiches', 'Import / export'];
const T_DT = ['Aperçu', 'Équipes', 'Effectif', 'Exercices', 'Ententes'];
const T_GES = ['Événements', 'Annonces', 'Vitrine', 'Membres'];
const star = (x, y) => `<i style="left:${x}%;top:${y}%"></i>`;
const pic = (pts) => `<span class="pic">${pts.map(([x, y, o]) => `<i class="${o ? 'o' : ''}" style="left:${x}px;top:${y}px"></i>`).join('')}</span>`;

Object.assign(E, {
  // ---------- joueur ----------
  accueilJoueur: () => pg(hd({ fam: true, dot: 1, sub: JOUEUR, title: 'Salut Yanis !' }) + `<div class="bd">
    <div class="card y"><span class="kick" style="color:#4A3A00">À répondre</span><b class="t">Match Seniors contre l’US du Moulin</b><small>Samedi 12 décembre · 20 h 30 · Gymnase des Tilleuls</small>
      <div class="pair" data-k="pair"><span class="btn ink" data-k="oui">Je viens</span><span class="btn ink2">Je ne viens pas</span></div>
      <div class="row hide" data-k="fait"><span class="pill" style="background:#11162E;color:#fff">✓ Je viens</span><small>Tu peux changer ta réponse.</small></div></div>
    <div class="sec"><h3>Prochains rendez-vous</h3><span>Agenda</span></div>
    <div class="card"><div class="row">${day('MAR', 8)}<span class="g"><b>Entraînement Seniors</b><small>20 h 00 – 22 h 00 · Gymnase des Tilleuls</small></span><span class="pill ok">Je viens</span></div>
      <div class="row sep">${day('SAM', 12)}<span class="g"><b>Match contre l’US du Moulin</b><small>20 h 30 · à domicile</small></span><span class="pill w" data-k="st">à répondre</span></div></div>
    <div class="sec"><h3>Annonces</h3></div>
    <div class="card"><b>Nouveaux maillots</b><small>Essayage jeudi après l’entraînement.</small></div></div>`, tabbar(0, { 1: 1 })),
  monProfil: () => pg(hd({ fam: true, back: true, kicker: 'Espace joueur · Mon profil', title: 'Yanis Morel' }) + `<div class="bd">
    <div class="card hl"><div class="row"><span class="g"><b>Contact d’urgence</b><small>Qui appeler si tu te blesses</small></span><span class="pill w" data-k="urgp">À compléter</span></div>
      <div class="fld">Prénom et nom<i class="e" data-k="u1">…</i></div><div class="fld">Téléphone<i class="e" data-k="u2">…</i></div></div>
    <div class="card"><b>Pour l’équipe · Seniors</b>
      <div class="pair"><div class="fld">Numéro de maillot<i>7</i></div><div class="fld">Poste<i>Ailier</i></div></div>
      <div class="fld">Taille de vêtement</div><div class="chips"><span class="chip">S</span><span class="chip" data-k="tm">M</span><span class="chip">L</span><span class="chip">XL</span></div></div>
    <div class="card"><div class="row"><span class="g"><b>Licence et cotisation</b><small>Licence validée · cotisation payée</small></span><span class="pill ok">À jour</span></div></div>
    <span class="btn" data-k="save">Enregistrer</span></div>`),
  equipeSeniors: () => pg(hd({ fam: true, sub: JOUEUR, title: 'Seniors' }) + `<div class="bd">
    <div class="card"><span class="kick">Masculin · Départementale 2</span><b class="t">Seniors</b><div class="nums"><div><b>14</b><small>joueurs</small></div><div><b>2</b><small>entraînements par semaine</small></div><div><b>4</b><small>matchs à venir</small></div></div></div>
    <div class="sec"><h3>Prochain rendez-vous</h3><span>Tout l’agenda</span></div>
    <div class="card"><div class="row">${day('MAR', 8)}<span class="g"><b>Entraînement Seniors</b><small>20 h 00 – 22 h 00 · Gymnase des Tilleuls</small></span><span class="pill ok">Je viens</span></div></div>
    <div class="sec"><h3>Calendrier des matchs</h3></div>
    <div class="card"><div class="row">${day('SAM', 12)}<span class="g"><b>US du Moulin</b><small>20 h 30 · à domicile · Gymnase des Tilleuls</small></span></div>
      <div class="row sep">${day('SAM', 19)}<span class="g"><b>Val Vert Basket</b><small>20 h 00 · à l’extérieur</small></span></div></div>
    <div class="sec"><h3>Classement</h3></div>
    <div class="card hl"><b>Départementale masculine · Division 2</b><small>Poule A</small>
      <table class="st"><tr><th class="n">#  Équipe</th><th>Pts</th><th>J</th><th>G</th><th>P</th></tr>
      <tr><td class="n">1  Val Vert Basket</td><td>13</td><td>7</td><td>6</td><td>1</td></tr>
      <tr class="me"><td class="n">2  BC des Tilleuls</td><td>12</td><td>7</td><td>5</td><td>2</td></tr>
      <tr><td class="n">3  US du Moulin</td><td>11</td><td>7</td><td>4</td><td>3</td></tr>
      <tr><td class="n">4  Rives de l’Orge BC</td><td>9</td><td>7</td><td>2</td><td>5</td></tr></table>
      <small>Mis à jour le 2 décembre · source FFBB</small></div>
    <div class="sec"><h3>Derniers résultats</h3></div>
    <div class="card"><div class="row"><span class="g"><b>BC des Tilleuls 71 – 64 Rives de l’Orge BC</b><small>Sam. 28 novembre</small></span><span class="pill ok">Victoire</span></div></div></div>`, tabbar(3)),
  evJoueur: () => pg(hd({ fam: true, back: true, kicker: 'Agenda · Match', title: 'Seniors contre l’US du Moulin' }) + `<div class="bd">
    <div class="hero match"><span class="ball"></span>Le derby, à domicile</div>
    <div class="card"><div class="row">${day('SAM', 12)}<span class="g"><b>20 h 30 · Gymnase des Tilleuls</b><small>Rendez-vous 19 h 45</small></span><span class="pill ok">Je viens</span></div></div>
    <div class="sec"><h3>Annonces de l’organisation</h3></div>
    <div class="card"><div class="ann"><small>Coach Karim · hier</small><br>Maillots blancs. Échauffement à 19 h 50, soyez à l’heure !</div></div>
    <div class="sec"><h3>Discussion</h3><span>Dans Messages aussi</span></div>
    <div class="card"><div class="chat" data-k="chat">
      <div class="bub"><small>Hugo</small>Quelqu’un passe par la gare ?</div>
      <div class="bub"><small>Malik</small>J’apporte la pompe et les ballons.</div>
      <div class="bub me hide" data-k="mine"><small>Moi</small>Je peux prendre 3 personnes à la gare, départ 19 h 20.</div></div>
      <div class="inp"><div class="fld"><i class="e" data-k="txt">Écrire un message…</i></div><span class="send" data-k="send">➤</span></div></div></div>`),
  // ---------- supporteur ----------
  clubApp: () => pg(hd({ sub: SUP, title: 'BC des Tilleuls' }) + `<div class="bd">
    <div class="card"><span class="kick">Le club</span><b class="t">Le basket pour tout le monde</b><div class="nums"><div><b>9</b><small>équipes</small></div><div><b>148</b><small>licenciés</small></div><div><b>2</b><small>gymnases</small></div></div></div>
    <div class="sec"><h3>Nos équipes</h3></div>
    <div class="card"><div class="row"><span class="g"><b>U11</b><small>Mardi 18 h 00 · samedi 14 h 00</small></span><span class="pill">›</span></div>
      <div class="row sep" data-k="u15"><span class="g"><b>U15</b><small>Jeudi 18 h 00 · Salle du Moulin</small></span><span class="pill">›</span></div>
      <div class="row sep"><span class="g"><b>Seniors</b><small>Mardi et jeudi 20 h 00</small></span><span class="pill">›</span></div></div>
    <div class="sec"><h3>À venir au club</h3></div>
    <div class="card"><div style="height:96px;border-radius:12px;background:linear-gradient(135deg,#B5281C,#2F5BFF);display:flex;flex-direction:column;justify-content:flex-end;padding:12px;color:#fff"><small style="opacity:.85">Samedi 12 décembre · 20 h 30</small><b style="font-size:20px">Le derby, à domicile</b></div>
      <div class="row"><span class="g"><b>Seniors contre l’US du Moulin</b><small>Samedi 12 décembre · 20 h 30 · à domicile</small></span></div></div></div>`, tabbar(4)),
  equipeSup: () => pg(hd({ back: true, sub: SUP, title: 'U15' }) + `<div class="bd">
    <div class="card"><span class="kick">Masculin · Régionale</span><b class="t">U15</b><div class="nums"><div><b>13</b><small>joueurs</small></div><div><b>2</b><small>entraînements par semaine</small></div><div><b>3</b><small>matchs à venir</small></div></div>
      <span class="btn" data-k="suivre">Suivre cette équipe</span></div>
    <div class="sec"><h3>Calendrier des matchs</h3></div>
    <div class="card"><div class="row">${day('SAM', 12)}<span class="g"><b>Val Vert Basket</b><small>14 h 00 · à domicile · Gymnase des Tilleuls</small></span></div>
      <div class="row sep">${day('SAM', 19)}<span class="g"><b>Étoile du Plateau</b><small>15 h 30 · à l’extérieur</small></span></div></div>
    <div class="sec"><h3>Classement</h3></div>
    <div class="card"><b>Régionale U15 masculine · Poule C</b>
      <table class="st"><tr><th class="n">#  Équipe</th><th>Pts</th><th>J</th><th>G</th><th>P</th></tr>
      <tr><td class="n">1  Étoile du Plateau</td><td>11</td><td>6</td><td>5</td><td>1</td></tr>
      <tr class="me"><td class="n">2  BC des Tilleuls</td><td>10</td><td>6</td><td>4</td><td>2</td></tr></table></div></div>`, tabbar(3)),
  agendaSup: () => pg(hd({ sub: SUP, title: 'Agenda' }) + `<div class="bd">
    <div class="chips"><span class="chip" data-k="ag1">Mon agenda</span><span class="chip on" data-k="ag2">Le club</span></div>
    <span class="kick">Samedi 12 décembre</span>
    <div class="card"><div class="row">${day('SAM', 12)}<span class="g"><b>U15 contre Val Vert Basket</b><small>Match · 14 h 00 · Gymnase des Tilleuls</small></span><span class="pill b">Suivie</span></div>
      <div class="row sep">${day('SAM', 12)}<span class="g"><b>Seniors contre l’US du Moulin</b><small>Match · 20 h 30 · Gymnase des Tilleuls</small></span></div></div>
    <span class="kick">Dimanche 13 décembre</span>
    <div class="card"><div class="row">${day('DIM', 13)}<span class="g"><b>U11 contre l’AS des Peupliers</b><small>Match · 10 h 30 · Gymnase des Tilleuls</small></span></div></div>
    <span class="kick">Vendredi 18 décembre</span>
    <div class="card"><div class="row">${day('VEN', 18)}<span class="g"><b>Fête de Noël du club</b><small>Événement · 19 h 00 · Club-house</small></span></div></div></div>`, tabbar(1)),
  accueilSup: () => pg(hd({ sub: SUP, title: 'Salut Bernard !' }) + `<div class="bd">
    <div class="card y"><span class="kick" style="color:#4A3A00">Annonce · Bureau</span><b class="t">Fête de Noël du club</b><small>Vendredi 18 décembre, 19 h, au club-house. Tout le monde est invité !</small></div>
    <div class="sec"><h3>Résultats</h3></div>
    <div class="card hl"><div class="chips"><span class="chip">Mes équipes</span><span class="chip on">Tout le club</span></div>
      <div class="row"><span class="g"><b>U15 · BC des Tilleuls 58 – 51 Rives de l’Orge</b><small>Samedi · à domicile</small></span><span class="pill ok">Victoire</span></div>
      <div class="row sep"><span class="g"><b>Seniors · Val Vert Basket 66 – 62 BC des Tilleuls</b><small>Samedi · à l’extérieur</small></span><span class="pill ko">Défaite</span></div>
      <div class="row sep"><span class="g"><b>U11 · BC des Tilleuls 42 – 31 AS des Peupliers</b><small>Dimanche · à domicile</small></span><span class="pill ok">Victoire</span></div></div>
    <div class="sec"><h3>Prochains matchs</h3><span>Agenda</span></div>
    <div class="card"><div class="row">${day('SAM', 12)}<span class="g"><b>U15 contre Val Vert Basket</b><small>14 h 00 · à domicile</small></span></div></div></div>`, tabbar(0)),
  // ---------- trésorier ----------
  tresTarifs: () => pg(espace('Trésorier', 'Trésorier', T_TRES, 'Tarifs') + `<div class="bd">
    <div class="card"><b>Coller une grille</b><small>Une ligne par tarif : catégorie ; prix ; part fédération. Ou un fichier Excel.</small>
      <div class="fld"><i class="ta e" data-k="grille">…</i></div><span class="btn s" data-k="verif" style="align-self:flex-start">Vérifier</span></div>
    <div class="card hl hide" data-k="res"><b class="t">5 tarifs lus</b>
      <div class="row"><span class="g"><b>U9 · 120 €</b><small>dont 35 € pour la fédération</small></span><span class="pill ok">OK</span></div>
      <div class="row sep"><span class="g"><b>U11 et U13 · 140 €</b><small>dont 45 € pour la fédération</small></span><span class="pill ok">OK</span></div>
      <div class="row sep"><span class="g"><b>U15 à Seniors · 170 €</b><small>dont 60 € pour la fédération</small></span><span class="pill ok">OK</span></div>
      <span class="btn" data-k="add">Ajouter ces 5 tarifs</span></div></div>`),
  // bêta 2.8.0 : l'onglet « Comptes » (bêtas 2.4.0 à 2.6.0)
  tresComptes: () => pg(espace('Trésorier', 'Trésorier', T_TRES, 'Comptes') + `<div class="bd">
    <div class="chips"><span class="chip on">En direct</span><span class="chip">Budget</span><span class="chip">Bilan</span></div>
    <div class="pair"><span class="btn" data-k="dep">+ Dépense</span><span class="btn">+ Recette</span></div>
    <div class="card hl hide" data-k="form"><b>Nouvelle dépense</b>
      <div class="fld">Montant payé (€)<i class="e" data-k="mt">…</i></div>
      <div class="fld">Catégorie<i>Matériel</i></div>
      <div class="fld">Libellé<i class="e" data-k="lib">…</i></div>
      <div class="fld">Justificatif<i>Photo du ticket</i></div>
      <span class="btn" data-k="save">Ajouter la dépense</span></div>
    <div class="card"><span class="kick">En caisse aujourd’hui</span><b class="t" data-k="tot">2 418 €</b>
      <div class="row"><span class="g"><b>Compte courant</b></span><b data-k="cc">2 373 €</b></div><div class="row sep"><span class="g"><b>Caisse</b></span><b>45 €</b></div></div>
    <div class="sec"><h3>Dernières lignes</h3></div>
    <div class="card"><div class="row hide" data-k="new"><span class="g"><b>12 ballons taille 5</b><small>Aujourd’hui · Matériel · justificatif joint</small></span><span class="pill w">− 96 €</span></div>
      <div class="row sep"><span class="g"><b>Cotisation · Tom Bernard</b><small>Hier · arrivée toute seule</small></span><span class="pill ok">+ 70 €</span></div>
      <div class="row sep"><span class="g"><b>Subvention de la mairie</b><small>12 novembre · action École de basket</small></span><span class="pill ok">+ 800 €</span></div></div></div>`),
  tresBilan: () => pg(espace('Trésorier', 'Trésorier', T_TRES, 'Comptes') + `<div class="bd">
    <div class="chips"><span class="chip">En direct</span><span class="chip">Budget</span><span class="chip on">Bilan</span></div>
    <div class="card"><span class="kick">Exercice 2026-2027 · en cours</span><b class="t">+ 3 170 €</b>
      <div class="nums"><div><b>12 480 €</b><small>recettes</small></div><div><b>9 310 €</b><small>dépenses</small></div><div><b>82 %</b><small>du budget</small></div></div></div>
    <div class="card"><b>Par catégorie</b>
      <div class="row"><span class="g"><b>Cotisations</b><small>prévu 11 000 €</small></span><b>10 900 €</b></div>
      <div class="row sep"><span class="g"><b>Heures des coachs</b><small>prévu 5 000 €</small></span><b>4 120 €</b></div>
      <div class="row sep"><span class="g"><b>Matériel</b><small>prévu 1 200 €</small></span><b>1 096 €</b></div></div>
    <span class="btn g" data-k="pdf">Imprimer ou enregistrer en PDF</span><span class="btn g">Exporter en Excel</span></div>`),
  tresCotis: () => pg(espace('Trésorier', 'Trésorier', T_TRES, 'Cotisations') + `<div class="bd">
    <div class="nums"><div><b>134</b><small>payées</small></div><div><b>14</b><small>reste à payer</small></div><div><b>1 260 €</b><small>restent dus</small></div></div>
    <div class="chips"><span class="chip">Toutes</span><span class="chip on">Reste à payer 14</span></div>
    <div class="card"><div class="row" data-k="tom"><span class="g"><b>Tom Bernard · U9</b><small>Payé 50 € sur 120 €</small></span><span class="pill w">Reste 70 €</span></div>
      <div class="row sep"><span class="g"><b>Inès Haddad · U13 F</b><small>Payé 0 € sur 140 €</small></span><span class="pill w">Reste 140 €</span></div>
      <div class="row sep"><span class="g"><b>Noah Petit · U15</b><small>Payé 100 € sur 170 €</small></span><span class="pill w">Reste 70 €</span></div></div>
    <span class="btn g" data-k="rel">Relancer toutes les cotisations non réglées (14)</span>
    <span class="btn g">Exporter la liste des cotisations (Excel)</span></div>`),
  tresJoueur: () => pg(hd({ roles: true, back: true, kicker: 'Trésorier · Cotisations', title: 'Tom Bernard' }) + `<div class="bd">
    <div class="card"><div class="row"><span class="g"><b>Licence et cotisation</b><small>U9 · tarif 120 €</small></span><span class="pill w" data-k="st">Reste 70 €</span></div>
      <div class="nums"><div><b>120 €</b><small>dû</small></div><div><b data-k="paye">50 €</b><small>payé</small></div><div><b data-k="reste">70 €</b><small>reste</small></div></div>
      <span class="btn g s hide" data-k="att">Attestation de paiement (PDF)</span></div>
    <div class="card hl" data-k="vers"><b>Ajouter un versement</b>
      <div class="fld">Montant (€)<i>70</i></div>
      <div class="fld">Moyen</div><div class="chips"><span class="chip" data-k="ch">Chèque</span><span class="chip">Espèces</span><span class="chip">Virement</span><span class="chip">Pass’Sport</span></div>
      <span class="btn" data-k="ok">Ajouter le versement</span></div>
    <p class="s">L’argent ne passe jamais par mypocketclub : le club encaisse comme d’habitude.</p></div>`),
  tresHeures: () => pg(espace('Trésorier', 'Trésorier', T_TRES, 'Heures des coachs') + `<div class="bd">
    <div class="sec"><h3>Relevés à valider</h3><span data-k="cnt">2</span></div>
    <div class="card hl" data-k="h1"><div class="row"><span class="g"><b>Julien Roux · U9</b><small>Novembre · 14 h · 12 € de l’heure</small></span><b style="font-size:17px">168 €</b></div>
      <div class="pair"><span class="btn s" data-k="v1">Valider</span><span class="btn g s">Refuser</span></div></div>
    <div class="card" data-k="h2"><div class="row"><span class="g"><b>Nadia Benali · U11</b><small>Novembre · 10 h · 12 € de l’heure</small></span><b style="font-size:17px">120 €</b></div>
      <div class="pair"><span class="btn s" data-k="v2">Valider</span><span class="btn g s">Refuser</span></div></div>
    <p class="s">Refuser demande un commentaire. Ton propre relevé est validé par un autre membre du bureau.</p></div>`),
  // ---------- secrétariat ----------
  secApercu: () => pg(espace('Secrétariat', 'Secrétariat', T_SEC, 'Aperçu', 3) + `<div class="bd">
    <span class="kick">À traiter</span>
    <div class="tiles"><div class="tile a" data-k="dem"><b>3</b><span>Demandes à valider<small>2 parents, 1 coach</small></span></div><div class="tile a"><b>12</b><span>Licences à finir<small>sur 148</small></span></div>
      <div class="tile"><b>5</b><span>Certificats manquants<small>à demander</small></span></div><div class="tile"><b>4</b><span>Dates de naissance<small>à compléter</small></span></div></div>
    <div class="card"><b>Tes droits</b><small>Demandes, licences, fiches des joueurs, import et export. Le bureau, c’est le président qui le valide.</small></div></div>`),
  secFiches: () => pg(espace('Secrétariat', 'Secrétariat', T_SEC, 'Fiches', 3) + `<div class="bd">
    <div class="sec"><h3>Demandes à valider</h3><span data-k="cnt">3</span></div>
    <div class="card hl" data-k="d1"><div class="row"><span class="g"><b>Claire Fontaine</b><small>Parent de Hugo · U11</small></span></div><div class="pair"><span class="btn s" data-k="ok1">Valider</span><span class="btn g s">Refuser</span></div></div>
    <div class="card" data-k="d2"><div class="row"><span class="g"><b>Sarah Lemoine</b><small>Coach · U13 F</small></span></div><div class="pair"><span class="btn s" data-k="ok2">Valider</span><span class="btn g s">Refuser</span></div></div>
    <div class="card"><div class="row"><span class="g"><b>Paul Girard</b><small>Parent de Zoé · U9</small></span></div><div class="pair"><span class="btn s">Valider</span><span class="btn g s">Refuser</span></div></div></div>`),
  secImport: () => pg(espace('Secrétariat', 'Secrétariat', T_SEC, 'Import / export') + `<div class="bd">
    <div class="card"><b>Ajouter des joueurs</b><div class="fld">Équipe<i>U13 F</i></div>
      <div class="row"><span class="g"><b>licencies-u13f.xlsx</b><small>Fichier Excel choisi</small></span><span class="pill ok">Lu</span></div>
      <span class="btn s" data-k="verif" style="align-self:flex-start">Vérifier la liste</span></div>
    <div class="card hl hide" data-k="res"><b class="t">10 joueuses lues</b>
      <div class="row"><span class="g"><b>9 nouvelles</b><small>Nom, date de naissance, numéro de licence</small></span><span class="pill b">Nouvelles</span></div>
      <div class="row sep"><span class="g"><b>Inès Haddad</b><small>Ressemble à une fiche du club</small></span><span class="pill ok" data-k="rel">Relier à… </span></div>
      <span class="btn" data-k="ok">Valider l’import</span></div></div>`),
  secLicences: () => pg(espace('Secrétariat', 'Secrétariat', T_SEC, 'Licences') + `<div class="bd">
    <div class="fld"><i class="e">Chercher un nom</i></div>
    <div class="chips"><span class="chip on">Licence à finir 12</span><span class="chip">Certificat manquant 5</span><span class="chip">Toutes</span></div>
    <div class="card"><div class="row" data-k="manon"><span class="g"><b>Manon Petit · U13 F</b><small>Licence demandée · certificat : non</small></span><span class="pill w">À finir</span></div>
      <div class="row sep"><span class="g"><b>Lucas Martin · U9</b><small>Licence à faire</small></span><span class="pill w">À finir</span></div>
      <div class="row sep"><span class="g"><b>Jade Roche · U11</b><small>Licence demandée · certificat : oui</small></span><span class="pill w">À finir</span></div></div></div>`),
  secLicFiche: () => pg(hd({ roles: true, back: true, kicker: 'Secrétariat · Licences', title: 'Manon Petit' }) + `<div class="bd">
    <div class="card hl"><b>Licence · saison 2026-2027</b>
      <div class="lic"><span>À faire</span><span>Demandée</span><span data-k="val">Validée</span></div>
      <div class="fld">Numéro de licence<i class="e" data-k="num">…</i></div>
      <div class="fld">Certificat ou questionnaire de santé fourni</div><div class="pair"><span class="btn g s" data-k="oui">Oui</span><span class="btn g s">Non</span></div>
      <small>On note seulement oui ou non : le document lui-même n’est jamais déposé ici.</small></div>
    <span class="btn" data-k="save">Enregistrer</span></div>`),
  // ---------- directeur technique ----------
  dtApercu: () => pg(espace('Directeur technique', 'Directeur technique', T_DT, 'Aperçu', 2) + `<div class="bd">
    <span class="kick">À traiter</span>
    <div class="tiles"><div class="tile a"><b>1</b><span>Équipe sans coach<small>U13 F</small></span></div><div class="tile a"><b>1</b><span>Demande de coach<small>Sarah Lemoine</small></span></div>
      <div class="tile"><b>2</b><span>Exercices à valider<small>proposés par les coachs</small></span></div><div class="tile"><b>1</b><span>Entente reçue<small>Val Vert Basket</small></span></div></div>
    <div class="card"><b>Présence aux entraînements</b><small>Ce mois-ci, équipe par équipe</small>
      <div class="bars"><div>U9<u style="--w:88%"></u>88 %</div><div>U11<u style="--w:84%"></u>84 %</div><div>U13 F<u style="--w:71%"></u>71 %</div><div>U15<u style="--w:79%"></u>79 %</div><div>Seniors<u style="--w:64%"></u>64 %</div></div></div></div>`),
  dtEquipes: () => pg(espace('Directeur technique', 'Directeur technique', T_DT, 'Équipes', 2) + `<div class="bd">
    <div class="card"><div class="row"><span class="g"><b>U9 mixte</b><small>Coach : Julien Roux · 20 joueurs</small></span><span class="pill ok">Visible</span></div>
      <div class="row sep"><span class="g"><b>U11</b><small>Coach : Nadia Benali · 12 joueurs</small></span><span class="pill ok">Visible</span></div>
      <div class="row sep" data-k="u13"><span class="g"><b>U13 F</b><small>Sans coach · 10 joueuses</small></span><span class="pill w">Sans coach</span></div>
      <div class="row sep"><span class="g"><b>U15</b><small>Coach : Karim Haddad · 13 joueurs</small></span><span class="pill ok">Visible</span></div></div>
    <span class="btn g">Statistiques des équipes</span></div>`),
  dtReglages: () => pg(hd({ roles: true, back: true, kicker: 'Directeur technique · Équipes', title: 'U13 F', tabs: ['Planifier', 'Effectif', 'Stats', 'Réglages'], on: 'Réglages' }) + `<div class="bd">
    <div class="card hl"><b>Coach principal</b><small data-k="cst">Personne pour l’instant</small>
      <div class="fld" data-k="sel">Nommer<i class="e" data-k="nom">Choisir un membre du club</i></div><span class="btn s" data-k="ok" style="align-self:flex-start">Nommer</span></div>
    <div class="card"><b>Coach assistant</b><small>Personne pour l’instant</small></div>
    <div class="card"><b>Équipe visible</b><small>Les familles la trouvent et demandent à la rejoindre.</small><div class="sw on"><u></u>Rendre l’équipe visible</div></div></div>`),
  dtExos: () => pg(espace('Directeur technique', 'Directeur technique', T_DT, 'Exercices', 2) + `<div class="bd">
    <div class="sec"><h3>À valider</h3><span data-k="cnt">2</span></div>
    <div class="card hl" data-k="x1"><div class="ex">${pic([[8, 10], [36, 12], [22, 26, 1], [10, 38], [38, 36]])}<span class="g"><b>Le chat et la souris</b><small>Jeu · 8 min · U7-U9 · proposé par Julien Roux</small></span></div>
      <div class="pair"><span class="btn s" data-k="v1">Valider</span><span class="btn g s">Écrire au coach</span></div></div>
    <div class="card"><div class="ex">${pic([[10, 8], [38, 8], [24, 24], [10, 40, 1], [38, 40, 1]])}<span class="g"><b>Passe et suit</b><small>Technique · 10 min · U9-U11 · proposé par Nadia Benali</small></span></div>
      <div class="pair"><span class="btn s">Valider</span><span class="btn g s">Écrire au coach</span></div></div>
    <div class="sec"><h3>Banque du club</h3><span>46 exercices</span></div></div>`),
  dtEntentes: () => pg(espace('Directeur technique', 'Directeur technique', T_DT, 'Ententes', 2) + `<div class="bd">
    <div class="sec"><h3>Demande reçue</h3></div>
    <div class="card hl" data-k="dem"><div class="row"><span class="g"><b>Seniors F · avec Val Vert Basket</b><small>Val Vert Basket propose de jouer ensemble cette saison</small></span><span class="pill w" data-k="st">À répondre</span></div>
      <div class="pair" data-k="btns"><span class="btn s" data-k="ok">Accepter</span><span class="btn g s">Refuser</span></div></div>
    <div class="sec"><h3>Nos ententes</h3></div>
    <div class="card"><div class="row"><span class="g"><b>U18 · avec l’AS des Peupliers</b><small>Porteur : BC des Tilleuls · 12 joueurs</small></span><span class="pill ok">Active</span></div></div></div>`),
  // ---------- gestionnaire de l'appli ----------
  gesEvent: () => pg(hd({ roles: true, back: true, kicker: 'Gestionnaire · Événements', title: 'Nouveau rendez-vous' }) + `<div class="bd">
    <div class="fld">Type</div><div class="chips"><span class="chip">Match</span><span class="chip">Tournoi</span><span class="chip on">Événement</span><span class="chip">AG</span></div>
    <div class="fld">Titre<i class="e" data-k="tit">…</i></div>
    <div class="fld">Pour</div><div class="chips"><span class="chip on">Tout le club</span><span class="chip">Des équipes</span><span class="chip">Le bureau</span></div>
    <div class="pair"><div class="fld">Date<i>ven. 18 déc.</i></div><div class="fld">Heure<i>19 h 00</i></div></div>
    <div class="addimg" data-k="img">＋ Ajouter une image</div>
    <div class="hero noel hide" data-k="hero">${star(12, 18)}${star(30, 40)}${star(55, 15)}${star(72, 45)}${star(88, 22)}${star(44, 60)}Fête de Noël du club</div>
    <div class="sw" data-k="disc"><u></u><span><b>Ouvrir une discussion</b><br><small class="s">Les personnes prévenues échangent ici et dans Messages.</small></span></div>
    <span class="btn" data-k="save">Enregistrer</span></div>`),
  gesAnnonce: () => pg(hd({ roles: true, back: true, kicker: 'Gestionnaire · Annonces', title: 'Nouvelle annonce' }) + `<div class="bd">
    <div class="fld">Pour</div><div class="chips"><span class="chip on">Tout le club</span><span class="chip">Une ou plusieurs équipes</span></div>
    <div class="fld">Titre<i class="e" data-k="tit">…</i></div>
    <div class="fld">Texte<i class="ta e" data-k="txt">…</i></div>
    <span class="btn" data-k="pub">Publier l’annonce</span>
    <p class="s">Une annonce officielle reste en haut de l’Accueil des destinataires jusqu’à ce qu’ils l’aient lue.</p></div>`),
  gesVitrine: () => pg(hd({ roles: true, back: true, kicker: 'Espace Gestionnaire de l’appli', title: 'Gestionnaire de l’appli', tabs: T_GES, on: 'Vitrine' }) + `<div class="bd">
    <div class="card"><b>mypocketclub.fr/bc-des-tilleuls</b><small>En ligne · cachée des moteurs pendant la bêta</small></div>
    <div class="card hl"><b>Présentation</b><div class="fld"><i class="ta" data-k="pres">Le basket pour tout le monde.</i></div></div>
    <div class="card"><div class="row"><span class="g"><b>Tarifs</b><small>Repris de la trésorerie</small></span><span class="pill">Modifier</span></div>
      <div class="row sep"><span class="g"><b>Pièces à fournir</b><small>Certificat, photo, formulaire</small></span><span class="pill">Modifier</span></div>
      <div class="row sep"><span class="g"><b>Partenaires</b><small>3 logos</small></span><span class="pill">Modifier</span></div></div>
    <span class="btn" data-k="save">Enregistrer</span></div>`),
  gesMembres: () => pg(hd({ roles: true, back: true, kicker: 'Espace Gestionnaire de l’appli', title: 'Gestionnaire de l’appli', tabs: T_GES, on: 'Membres' }) + `<div class="bd">
    <div class="fld"><i class="e" data-k="q">Chercher un nom</i></div>
    <div class="card" data-k="all"><div class="row"><span class="g"><b>Sophie Bernard</b><small>Parent de Tom · U9</small></span></div>
      <div class="row sep"><span class="g"><b>Tom Bernard</b><small>Joueur · U9</small></span></div>
      <div class="row sep" data-k="o1"><span class="g"><b>Nadia Benali</b><small>Coach · U11 · Trésorière</small></span></div>
      <div class="row sep" data-k="o2"><span class="g"><b>Julien Roux</b><small>Coach · U9 mixte · Directeur technique</small></span></div>
      <div class="row sep" data-k="o3"><span class="g"><b>Karim Haddad</b><small>Coach · U15 · Gestionnaire de l’appli</small></span></div></div>
    <p class="s">La liste des membres du club : qui est qui. Ni argent, ni licences, ni certificats.</p></div>`),
  // ---------- coach (redessiné) ----------
  agendaCoach: () => pg(hd({ roles: true, sub: COACHU9, title: 'Agenda' }) + `<div class="bd">
    <span class="btn" data-k="add">＋ Ajouter un rendez-vous</span>
    <div class="chips"><span class="chip on">Tous</span><span class="chip">Entraînements</span><span class="chip">Matchs</span></div>
    <div class="card hide" data-k="new"><div class="row">${day('SAM', 5)}<span class="g"><b>Entraînement U9 mixte</b><small>14 h 00 – 15 h 30 · Gymnase des Tilleuls · chaque samedi</small></span></div>
      <div class="chips"><span class="pill ok">14 oui</span><span class="pill ko">2 non</span><span class="pill w">4 sans réponse</span></div>
      <span class="btn s" data-k="prep" style="background:var(--jaune)">Préparer la séance</span></div>
    <span class="kick">Mercredi 9 décembre</span>
    <div class="card"><div class="row">${day('MER', 9)}<span class="g"><b>Réunion des coachs</b><small>19 h 00 · Club-house</small></span></div></div>
    <span class="kick">Samedi 12 décembre</span>
    <div class="card"><div class="row">${day('SAM', 12)}<span class="g"><b>Plateau U9</b><small>10 h 00 · chez l’AS des Peupliers</small></span><span class="pill w">Convocation à envoyer</span></div></div></div>`, tabbar(1)),
  evForm: () => pg(hd({ roles: true, back: true, kicker: 'Coach · U9 mixte', title: 'Nouveau rendez-vous' }) + `<div class="bd">
    <div class="fld">Type</div><div class="chips"><span class="chip on">Entraînement</span><span class="chip">Match</span><span class="chip">Plateau</span><span class="chip">Événement</span></div>
    <div class="fld">Équipe<i>U9 mixte</i></div>
    <div class="fld">Nom<i>Entraînement U9 mixte</i></div>
    <div class="pair"><div class="fld">Date<i>sam. 5 déc.</i></div><div class="fld">Horaire<i class="e" data-k="h">…</i></div></div>
    <div class="fld">Lieu<i class="e" data-k="lieu">…</i></div>
    <div class="sw" data-k="rep"><u></u><span><b>Chaque semaine</b><br><small class="s">Jusqu’à la fin de la saison</small></span></div>
    <div class="sw on"><u></u><span><b>Demander qui vient</b><br><small class="s">« Tu viens ? » envoyé aux familles</small></span></div>
    <span class="btn" data-k="save">Enregistrer</span></div>`),
  seance: () => pg(hd({ roles: true, back: true, kicker: 'Carnet du coach · séance du sam. 5 déc.', title: 'Exercices' }) + `<div class="bd">
    <div class="chips"><span class="chip on">Ma banque</span><span class="chip">Le club</span><span class="chip">Avec l’IA</span></div>
    <div class="card"><div class="ex">${pic([[8, 10], [36, 12], [22, 26, 1], [10, 38], [38, 36]])}<span class="g"><b>Relais en dribble</b><small>Technique · 7 min · U8-U9</small></span><span class="btn s" data-k="a1">＋ Ajouter</span></div></div>
    <div class="card"><div class="ex">${pic([[10, 8], [38, 8], [24, 24], [10, 40, 1], [38, 40, 1]])}<span class="g"><b>Passe et suit</b><small>Technique · 10 min · U8-U9</small></span><span class="btn s" data-k="a2">＋ Ajouter</span></div></div>
    <div class="card"><div class="ex">${pic([[24, 8, 1], [8, 30], [40, 30], [24, 42]])}<span class="g"><b>Le chat et la souris</b><small>Jeu · 8 min · U7-U9</small></span><span class="btn s">＋ Ajouter</span></div></div>
    <div class="card hl"><div class="row"><span class="g"><b>Ma séance</b><small data-k="ms">Aucun exercice · 1 h 30 à remplir</small></span><span class="btn s g">Voir</span></div></div></div>`),
  appelU9: () => pg(hd({ roles: true, back: true, kicker: 'Coach · U9 mixte', title: 'Entraînement U9 mixte', tabs: ['Planifier', 'Carnet du coach', 'Effectif', 'Stats'], on: 'Planifier' }) + `<div class="bd">
    <div class="card"><span class="big"><span data-k="n">0</span><small> / 12 présents</small></span><small>10 annoncés · 1 excusé · 1 sans réponse</small></div>
    <span class="btn" data-k="all">✓ Les annoncés présents sont là</span>
    <div class="t9" data-k="t9">${['Adam', 'Chloé', 'Emma', 'Ethan', 'Gabriel', 'Jade', 'Léa', 'Liam', 'Lina', 'Louise', 'Malo', 'Manon'].map((n, i) => `<div data-k="j${i}" class="${i === 4 ? 'a' : ''}">${n}<small>${i === 4 ? 'excusé' : i === 9 ? 'sans réponse' : 'annoncé'}</small></div>`).join('')}</div>
    <span class="btn g" data-k="fin"><span>Terminer l’appel · <span data-k="n2">0</span> / 12</span></span></div>`),
  tactique: () => pg(hd({ roles: true, back: true, kicker: 'Carnet du coach · Tactiques', title: 'Remise en jeu (ligne de fond)' }) + `<div class="bd">
    <div class="court"><svg viewBox="0 0 300 280"><g fill="none" stroke="#9A7B4F" stroke-width="2.5">
      <rect x="6" y="6" width="288" height="268"/><path d="M110 6v110h80V6"/><circle cx="150" cy="116" r="34"/><path d="M28 6v52a122 122 0 0 0 244 0V6"/><circle cx="150" cy="30" r="9"/><path d="M135 20h30"/></g>
      <g font-family="DM Sans" font-weight="800" font-size="15" text-anchor="middle">
      ${[1, 2, 3, 4, 5].map((n) => `<g data-k="p${n}"><circle r="14" fill="#11162E"/><text y="5" fill="#fff">${n}</text></g>`).join('')}
      <g data-k="ball"><circle r="7" fill="#E0822F" stroke="#3A1E10" stroke-width="2"/></g>
      ${[0, 1, 2].map((i) => `<path data-k="d${i}" d="M0 -9 L8 6 L-8 6 Z" fill="#E0822F"/>`).join('')}</g></svg></div>
    <div class="tp"><span class="btn s">❚❚ Pause</span><span data-k="step">Étape 1 sur 4</span></div>
    <div class="card"><small data-k="txt">Étape 1 : le 1 remet en jeu derrière la ligne de fond.</small></div></div>`),
  ficheCoach: () => pg(hd({ roles: true, back: true, kicker: 'Coach · U9 mixte · Effectif', title: 'Adam Rousseau' }) + `<div class="bd">
    <div class="card hl"><b>Pour l’équipe · U9 mixte</b>
      <div class="fld">Numéro de maillot<i class="e" data-k="num">…</i></div>
      <div class="fld">Poste</div><div class="chips"><span class="chip" data-k="po">Meneur</span><span class="chip">Ailier</span><span class="chip">Pivot</span></div>
      <div class="fld">Taille de vêtement</div><div class="chips"><span class="chip">8 ans</span><span class="chip" data-k="ta">10 ans</span><span class="chip">12 ans</span><span class="chip">XS</span><span class="chip">S</span></div></div>
    <div class="card"><div class="row"><span class="g"><b>Présence de la saison</b><small>Entraînements 92 % · matchs 100 %</small></span></div></div>
    <div class="card"><div class="row"><span class="g"><b>Contact d’urgence</b><small>Renseigné par la famille</small></span><span class="pill ok">Complet</span></div></div>
    <span class="btn" data-k="save">Enregistrer</span></div>`),
  evCoach: () => pg(hd({ roles: true, back: true, kicker: 'Agenda · Plateau', title: 'Plateau U9 chez l’AS des Peupliers' }) + `<div class="bd">
    <div class="card"><div class="row">${day('SAM', 12)}<span class="g"><b>10 h 00 · Gymnase des Peupliers</b><small>Qui vient ? 11 oui · 1 non · 8 sans réponse</small></span><span class="pill w">Relancer</span></div></div>
    <div class="sec"><h3>Annonces de l’organisation</h3></div>
    <div class="card"><div class="ann hide" data-k="pub"><small>Toi · à l’instant</small><br>Départ 9 h 15 devant le gymnase des Tilleuls. Gourde et maillot !</div>
      <div class="fld"><i class="e" data-k="txt">Écrire une annonce…</i></div><span class="btn s" data-k="go" style="align-self:flex-start">Publier</span></div>
    <div class="sec"><h3>Discussion</h3><span>12 membres</span></div>
    <div class="card"><div class="chat"><div class="bub"><small>Maman de Léa</small>Je peux prendre 3 enfants, il me reste 2 places.</div>
      <div class="bub"><small>Papa d’Adam</small>Super, Adam et Malo avec toi ?</div></div></div></div>`),
});
