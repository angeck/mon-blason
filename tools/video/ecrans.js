// mypocketclub · tutos en vidéo : les écrans dessinés (bêta 1.18.0). Ils suivent les écrans de la bêta 1.17.0, en thème sombre.
// Club fictif « BC des Tilleuls » ; tous les noms et les chiffres sont inventés.
const I = {
  loupe: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  moi: '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c1-4 4-5.5 7-5.5s6 1.5 7 5.5"/></svg>',
  roles: '<svg viewBox="0 0 24 24" fill="#fff"><rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/></svg>',
  maillot: '<svg viewBox="0 0 24 24" fill="none" stroke="#11162E" stroke-width="2.2" stroke-linejoin="round"><path d="M8 4l-5 3 2 4 2-1v10h10V10l2 1 2-4-5-3c-.6 1.6-1.8 2.4-4 2.4S8.600 5.600 8 4z"/></svg>',
  back: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M4 11l8-7 8 7v9H4z"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
  msg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M4 5h16v11H10l-5 4v-4H4z"/></svg>',
  team: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="9" cy="9" r="3"/><circle cx="17" cy="10" r="2.3"/><path d="M3 19c.8-3.300 3-4.500 6-4.500s5.200 1.200 6 4.500M16 14.600c2.300 0 4 1 4.800 3.400"/></svg>',
  club: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M5 4h14v8c0 4-3.500 6.500-7 8-3.500-1.500-7-4-7-8z"/></svg>',
};
const WM = '<span class="wm"><span class="my">my</span>p<img src="../../img/ballon-mypocketclub-etoile.svg" alt="">cket<span class="cl">club</span></span>';
// en-tête : o.fam = bouton jaune « Joueur » (compte famille), o.roles = les quatre carrés ; o.back = page ouverte ; o.tabs = onglets d'un rôle
function hd(o) {
  const btn = o.fam ? `<span class="rb j" data-k="fam">${I.maillot}${o.dot ? `<span class="dot">${o.dot}</span>` : ''}</span>` : o.roles ? `<span class="rb" data-k="roles">${I.roles}${o.dot ? `<span class="dot">${o.dot}</span>` : ''}</span>` : '';
  const l1 = `<div class="l1"><span style="display:flex;align-items:center">${o.back ? `<span class="back">${I.back}</span>` : ''}${WM}</span><span class="hb"><span class="rb">${I.loupe}</span>${btn}<span class="rb" data-k="moi">${I.moi}</span></span></div>`;
  const club = o.kicker ? `<div class="club"><span class="crest">${M.sigle}</span><span><b>${o.kicker}</b><small>${M.club} · saison 2026-2027</small></span></div>` : `<div class="club"><span class="crest">${M.sigle}</span><span><b>${M.club}</b><small>${o.sub || ''}</small></span></div>`;
  const tabs = o.tabs ? `<div class="tt">${o.tabs.map((t) => `<span data-k="tab-${t}" class="${t === o.on ? 'on' : ''}">${t}</span>`).join('')}</div>` : '';
  return `<div class="hd">${l1}${club}<h2>${o.title}</h2>${tabs}</div>`;
}
function tabbar(on, n) {
  const T = [['Accueil', I.home], ['Agenda', I.cal], ['Messages', I.msg], ['Équipe', I.team], ['Club', I.club]];
  return `<div class="tabbar">${T.map(([l, s], i) => `<div data-k="t${i}" class="${i === on ? 'on' : ''}">${s}${l}${n && n[i] ? `<span class="n">${n[i]}</span>` : ''}</div>`).join('')}</div>`;
}
const pg = (h, tb) => `<div class="pg">${h}</div>${tb || ''}`;
const day = (j, n) => `<span class="day"><small>${j}</small>${n}</span>`;
const PARENT = 'Parent de Léa · U11';

const E = {
  // ---------- famille ----------
  accueilParent: () => pg(hd({ fam: true, dot: 1, sub: PARENT, title: 'Salut Camille !' }) + `<div class="bd">
    <div class="card y" data-k="rep"><span class="kick" style="color:#4A3A00">À répondre</span><b class="t">Entraînement U11</b><small>Samedi 5 décembre · 14 h 00 · Gymnase des Tilleuls</small>
      <div class="pair" data-k="pair"><span class="btn ink" data-k="oui">Léa vient</span><span class="btn ink2" data-k="non">Léa ne vient pas</span></div>
      <div class="row hide" data-k="fait"><span class="pill" style="background:#11162E;color:#fff">✓ Léa vient</span><small>Tu peux changer ta réponse.</small></div></div>
    <div class="sec"><h3>Prochains rendez-vous</h3><span>Agenda</span></div>
    <div class="card"><div class="row">${day('SAM', 5)}<span class="g"><b>Entraînement U11</b><small>14 h 00 – 15 h 30 · Gymnase des Tilleuls</small></span><span class="pill w" data-k="st">à répondre</span></div>
      <div class="row sep">${day('DIM', 13)}<span class="g"><b>Match U11 contre l’AS des Peupliers</b><small>10 h 30 · à domicile</small></span><span class="pill ok">Léa vient</span></div></div>
    <div class="sec"><h3>Annonces</h3></div>
    <div class="card"><b>Photo de l’équipe samedi</b><small>Pense au maillot du club. Rendez-vous 13 h 45.</small></div></div>`, tabbar(0, { 1: 1 })),
  enfants: () => pg(hd({ fam: true, back: true, kicker: 'Espace joueur · Mes enfants', title: 'Léa Martin' }) + `<div class="bd">
    <div class="chips"><span class="chip on">Léa</span><span class="chip">Hugo</span></div>
    <div class="card hl" data-k="urg"><div class="row"><span class="g"><b>Contact d’urgence</b><small>Qui appeler si Léa se blesse</small></span><span class="pill w" data-k="urgp">À compléter</span></div>
      <div class="fld">Prénom et nom<i class="e" data-k="u1">…</i></div><div class="fld">Téléphone<i class="e" data-k="u2">…</i></div></div>
    <div class="card"><b>Autorisations</b>
      <div class="sw on" data-k="a1"><u></u>Droit à l’image</div>
      <div class="sw" data-k="a2"><u></u>Rentre seule après l’entraînement</div>
      <div class="sw on" data-k="a3"><u></u>Soins d’urgence</div>
      <div class="sw" data-k="a4"><u></u>Covoiturage</div>
      <div class="sw" data-k="a5"><u></u>Photo sur la fiche (vue dans le club seulement)</div></div>
    <span class="btn" data-k="save">Enregistrer</span>
    <div class="sec"><h3>Équipes de Léa</h3><span>1 équipe</span></div>
    <div class="card"><div class="row"><span class="g"><b>U11</b><small>Équipe principale</small></span><span class="pill ok">Principale</span></div><span class="btn g s">+ Ajouter une équipe</span></div></div>`),
  equipeFam: () => pg(hd({ fam: true, sub: PARENT, title: 'U11' }) + `<div class="bd">
    <div class="chips"><span class="chip on">U11</span><span class="chip">U15 · Suivie</span></div>
    <div class="card"><span class="kick">Mixte · l’équipe recrute</span><b class="t">U11</b><div class="nums"><div><b>12</b><small>joueurs</small></div><div><b>2</b><small>entraînements par semaine</small></div><div><b>3</b><small>matchs à venir</small></div></div></div>
    <div class="sec"><h3>Prochain rendez-vous</h3><span>Tout l’agenda</span></div>
    <div class="card"><div class="row">${day('SAM', 5)}<span class="g"><b>Entraînement U11</b><small>14 h 00 – 15 h 30 · Gymnase des Tilleuls</small></span><span class="pill ok">Léa vient</span></div></div>
    <div class="sec"><h3>Calendrier des matchs</h3></div>
    <div class="card"><div class="row">${day('DIM', 13)}<span class="g"><b>AS des Peupliers</b><small>10 h 30 · à domicile · Gymnase des Tilleuls</small></span></div>
      <div class="row sep">${day('SAM', 19)}<span class="g"><b>Étoile du Plateau</b><small>15 h 00 · à l’extérieur</small></span></div></div>
    <div class="sec" data-k="cl"><h3>Classement</h3></div>
    <div class="card hl"><b>Départementale mixte U11 · Division 2</b><small>Poule B</small>
      <table class="st"><tr><th class="n">#  Équipe</th><th>Pts</th><th>J</th><th>G</th><th>P</th></tr>
      <tr><td class="n">1  Étoile du Plateau</td><td>10</td><td>5</td><td>5</td><td>0</td></tr>
      <tr class="me"><td class="n">2  BC des Tilleuls</td><td>9</td><td>5</td><td>4</td><td>1</td></tr>
      <tr><td class="n">3  Rives de l’Orge BC</td><td>7</td><td>5</td><td>2</td><td>3</td></tr>
      <tr><td class="n">4  AS des Peupliers</td><td>5</td><td>5</td><td>0</td><td>5</td></tr></table>
      <small>Mis à jour le 2 décembre · source FFBB</small></div>
    <div class="sec"><h3>Derniers résultats</h3></div>
    <div class="card"><div class="row"><span class="g"><b>BC des Tilleuls 42 – 31 Rives de l’Orge BC</b><small>Sam. 28 novembre</small></span><span class="pill ok">Victoire</span></div></div></div>`, tabbar(3)),
  accueilResultats: () => pg(hd({ fam: true, sub: PARENT, title: 'Salut Camille !' }) + `<div class="bd">
    <div class="sec"><h3>Résultats</h3></div>
    <div class="card hl"><div class="chips"><span class="chip on" data-k="r1">Mon équipe</span><span class="chip" data-k="r2">Tout le club</span></div>
      <div data-k="mine"><div class="row"><span class="g"><b>U11 · BC des Tilleuls 42 – 31 Rives de l’Orge</b><small>Samedi · à domicile</small></span><span class="pill ok">Victoire</span></div></div>
      <div data-k="all" class="hide" style="display:flex;flex-direction:column;gap:8px"><div class="row"><span class="g"><b>U11 · BC des Tilleuls 42 – 31 Rives de l’Orge</b><small>Samedi · à domicile</small></span><span class="pill ok">Victoire</span></div>
        <div class="row sep"><span class="g"><b>U15 · Val Vert Basket 55 – 48 BC des Tilleuls</b><small>Samedi · à l’extérieur</small></span><span class="pill ko">Défaite</span></div>
        <div class="row sep"><span class="g"><b>Seniors · BC des Tilleuls 71 – 64 US du Moulin</b><small>Dimanche · à domicile</small></span><span class="pill ok">Victoire</span></div></div></div>
    <div class="sec"><h3>Prochains rendez-vous</h3><span>Agenda</span></div>
    <div class="card"><div class="row">${day('DIM', 13)}<span class="g"><b>Match U11 contre l’AS des Peupliers</b><small>10 h 30 · à domicile</small></span><span class="pill ok">Léa vient</span></div></div></div>`, tabbar(0)),
  agendaClub: () => pg(hd({ fam: true, sub: PARENT, title: 'Agenda' }) + `<div class="bd">
    <div class="chips"><span class="chip" data-k="ag1">Mon agenda</span><span class="chip on" data-k="ag2">Le club</span></div>
    <div class="chips"><span class="chip on">Tous</span><span class="chip">Matchs</span><span class="chip">Événements</span></div>
    <span class="kick">Samedi 12 décembre</span>
    <div class="card"><div class="row">${day('SAM', 12)}<span class="g"><b>U15 contre Val Vert Basket</b><small>Match · 14 h 00 · Gymnase des Tilleuls</small></span></div>
      <div class="row sep" data-k="m2">${day('SAM', 12)}<span class="g"><b>Seniors contre l’US du Moulin</b><small>Match · 20 h 30 · Gymnase des Tilleuls</small></span></div></div>
    <span class="kick">Dimanche 13 décembre</span>
    <div class="card"><div class="row">${day('DIM', 13)}<span class="g"><b>U11 contre l’AS des Peupliers</b><small>Match · 10 h 30 · Gymnase des Tilleuls</small></span><span class="pill ok">Léa vient</span></div>
      <div class="row sep">${day('DIM', 13)}<span class="g"><b>Plateau U9</b><small>Plateau · 14 h 00 · chez l’AS des Peupliers</small></span></div></div>
    <span class="kick">Vendredi 18 décembre</span>
    <div class="card"><div class="row">${day('VEN', 18)}<span class="g"><b>Fête de Noël du club</b><small>Événement · 19 h 00 · Club-house</small></span></div></div></div>`, tabbar(1)),
  // ---------- coach ----------
  appel: () => pg(hd({ roles: true, back: true, kicker: 'Coach · U11', title: 'Entraînement U11', tabs: ['Planifier', 'Carnet du coach', 'Effectif', 'Stats'], on: 'Planifier' }) + `<div class="bd">
    <div class="card"><span class="big"><span data-k="n">0</span><small> / 12 présents</small></span><small>10 annoncés · 1 excusé · 1 sans réponse</small></div>
    <span class="btn" data-k="all">✓ Les annoncés présents sont là</span>
    <div class="t9" data-k="t9">${['Adam', 'Chloé', 'Emma', 'Ethan', 'Gabriel', 'Jade', 'Léa', 'Liam', 'Lina', 'Louise', 'Malo', 'Manon'].map((n, i) => `<div data-k="j${i}" class="${i === 4 ? 'a' : ''}">${n}<small>${i === 4 ? 'excusé' : i === 9 ? 'sans réponse' : 'annoncé'}</small></div>`).join('')}</div>
    <span class="btn g" data-k="fin"><span>Terminer l’appel · <span data-k="n2">0</span> / 12</span></span></div>`),
  // ---------- président ----------
  presVue: () => pg(hd({ roles: true, dot: 2, back: true, kicker: 'Espace Président', title: 'Président', tabs: ['Vue d’ensemble', 'Demandes', 'Bureau', 'Équipes', 'Effectif'], on: 'Vue d’ensemble' }) + `<div class="bd">
    <div class="card"><span class="kick">Carte d’identité du club</span><b class="t">BC des Tilleuls</b><small>Basket · FFBB · saison 2026-2027</small>
      <div class="nums"><div><b>148</b><small>licenciés</small></div><div><b>9</b><small>équipes</small></div><div><b>11</b><small>coachs</small></div></div></div>
    <span class="kick">À traiter</span>
    <div class="tiles"><div class="tile a" data-k="dem"><b data-k="demn">2</b><span>Demandes à valider<small>2 parents</small></span></div><div class="tile a"><b>14</b><span>Cotisations à relancer<small>1 260 € restent dus</small></span></div>
      <div class="tile"><b>1</b><span>Équipe sans coach<small>U13 F</small></span></div><div class="tile"><b>1</b><span>Fonction sans titulaire<small>Secrétaire</small></span></div></div>
    <span class="kick">Les chiffres du club</span>
    <div class="card"><div class="row"><span class="g"><b>Présence aux entraînements</b><small>Appel fait pour 16 entraînements sur 18</small></span><b style="font-size:20px">84 %</b></div>
      <div class="row sep"><span class="g"><b>Cotisations</b><small>134 payées sur 148</small></span><b style="font-size:20px">91 %</b></div></div></div>`),
  presDemandes: () => pg(hd({ roles: true, dot: 2, back: true, kicker: 'Espace Président', title: 'Président', tabs: ['Vue d’ensemble', 'Demandes', 'Bureau', 'Équipes', 'Effectif'], on: 'Demandes' }) + `<div class="bd">
    <div class="sec"><h3>Demandes à valider</h3><span data-k="cnt">2</span></div>
    <div class="card hl" data-k="d1"><div class="row"><span class="g"><b>Sophie Bernard</b><small>Parent de Tom · U9</small></span></div><div class="pair"><span class="btn s" data-k="ok1">Valider</span><span class="btn g s">Refuser</span></div></div>
    <div class="card" data-k="d2"><div class="row"><span class="g"><b>Karim Haddad</b><small>Parent de Inès · U13 F</small></span></div><div class="pair"><span class="btn s" data-k="ok2">Valider</span><span class="btn g s">Refuser</span></div></div>
    <div class="sec"><h3>Demandes de la vitrine</h3><span>1</span></div>
    <div class="card"><div class="row"><span class="g"><b>Venir faire un essai · U11</b><small>Enfant né en 2016 · reçue hier</small></span></div><div class="pair"><span class="btn g s">Répondre</span><span class="btn g s">Traitée</span></div></div></div>`),
  presEquipes: () => pg(hd({ roles: true, back: true, kicker: 'Espace Président', title: 'Président', tabs: ['Vue d’ensemble', 'Demandes', 'Bureau', 'Équipes', 'Effectif'], on: 'Équipes' }) + `<div class="bd">
    <span class="btn s" style="align-self:flex-start">+ Créer une équipe</span>
    <div class="chips"><span class="chip on">Toutes 3</span><span class="chip">Sans coach 1</span><span class="chip">Mode fantôme</span></div>
    <div class="card"><div class="row"><span class="g"><b>U9</b><small>Coach : Julien R. · 11 joueurs</small></span><span class="pill ok">Visible</span></div>
      <div class="row sep"><span class="g"><b>U11</b><small>Coach : Nadia B. · 12 joueurs</small></span><span class="pill ok">Visible</span></div>
      <div class="row sep"><span class="g"><b>U13 F</b><small>Sans coach · 9 joueuses</small></span><span class="pill w">Sans coach</span></div></div>
    <span class="kick">Créer, importer</span>
    <span class="btn g">Importer des équipes (Excel, liste ou photo)</span>
    <span class="btn g" data-k="imp" style="border-color:var(--jaune)">Importer le club (équipes et joueurs, un seul fichier)</span></div>`),
  presImport: () => pg(hd({ roles: true, back: true, kicker: 'Président · Équipes', title: 'Importer le club' }) + `<div class="bd">
    <div class="card"><div class="row"><span class="g"><b>club-2026-2027.xlsx</b><small>Onglet « Équipes » et onglet « Licenciés » lus</small></span><span class="pill ok">Lu</span></div></div>
    <div class="card hl"><b class="t">9 équipes · 148 joueurs</b>
      <div class="row"><span class="g"><b>6 équipes à créer</b><small>En mode fantôme, à rendre visibles ensuite</small></span><span class="pill b">Nouvelles</span></div>
      <div class="row sep"><span class="g"><b>137 joueurs nouveaux</b><small>Rangés équipe par équipe</small></span><span class="pill b">Nouveaux</span></div>
      <div class="row sep"><span class="g"><b>11 joueurs déjà sur le site</b><small>Reliés à leur fiche, jamais recréés</small></span><span class="pill ok">Reliés</span></div></div>
    <div class="card"><div class="row"><span class="g"><b>U15 · 14 joueurs</b><small>14 nouveaux</small></span></div><div class="row sep"><span class="g"><b>U18 · 12 joueurs</b><small>10 nouveaux · 2 déjà sur le site</small></span></div><div class="row sep"><span class="g"><b>Seniors · 16 joueurs</b><small>16 nouveaux</small></span></div></div>
    <span class="btn" data-k="go">Valider l’import</span></div>`),
  presBureau: () => pg(hd({ roles: true, back: true, kicker: 'Espace Président', title: 'Président', tabs: ['Vue d’ensemble', 'Demandes', 'Bureau', 'Équipes', 'Effectif'], on: 'Bureau' }) + `<div class="bd">
    <span class="btn s" style="align-self:flex-start">Nommer, retirer, accès en plus</span>
    <div class="card"><div class="row"><span class="g"><b>Trésorier</b><small>Nadia Benali · cotisations, tarifs, heures des coachs</small></span><span class="pill ok">Tenu</span></div></div>
    <div class="card"><div class="row"><span class="g"><b>Directeur technique</b><small>Julien Roux · équipes, coachs, exercices</small></span><span class="pill ok">Tenu</span></div></div>
    <div class="card hl" data-k="ges"><div class="row"><span class="g"><b>Gestionnaire de l’appli</b><small data-k="gest">Personne pour l’instant · équipes, événements, annonces, vitrine</small></span><span class="pill w" data-k="gesp">Libre</span></div>
      <div class="fld" data-k="gsel">Nommer quelqu’un<i data-k="gnom" class="e">Choisir un membre du club</i></div><span class="btn s" data-k="nom">Nommer</span></div>
    <div class="card"><div class="row"><span class="g"><b>Secrétaire</b><small>Personne pour l’instant · licences, fiches, import</small></span><span class="pill w">Libre</span></div></div></div>`),
  presVitrine: () => pg(hd({ roles: true, back: true, kicker: 'Espace Président', title: 'Président', tabs: ['Équipes', 'Effectif', 'Réglages', 'Vitrine', 'Journal'], on: 'Vitrine' }) + `<div class="bd">
    <div class="card"><b>La page publique du club</b><small>Remplie avec ce que tu gères déjà ici : équipes, créneaux, gymnases, matchs à domicile. Jamais un nom de joueur, jamais une coordonnée.</small>
      <b style="font-size:14px">mypocketclub.fr/bc-des-tilleuls</b>
      <div class="pair"><span class="btn g s">Voir l’aperçu</span><span class="btn g s">Éditer la page</span></div>
      <div class="sw" data-k="on" style="border:1.5px solid var(--jaune);border-radius:14px;padding:9px 10px"><u></u><b>Mettre la vitrine en ligne</b></div></div>
    <div class="card"><b>Demandes reçues</b><div class="row"><span class="g"><b>Venir faire un essai · U11</b><small>Arrive chez le contact licences</small></span><span class="pill w">Nouvelle</span></div></div></div>`),
  vitrine: () => `<div class="pg"><div class="vit"><div class="vh"><span class="row" style="justify-content:space-between"><span class="crest">${M.sigle}</span><span class="hb"><span class="pill" style="background:rgba(255,255,255,.2);color:#fff">Se connecter</span><span class="pill" style="background:#fff;color:#B5281C">S’inscrire</span></span></span>
    <h2>BC des Tilleuls</h2><p>Le basket pour tout le monde. Viens essayer avant de t’inscrire.</p></div>
    <div class="vb"><div class="nums"><div><b>9</b><small>équipes</small></div><div><b>148</b><small>licenciés</small></div><div><b>2</b><small>gymnases</small></div></div>
    <div class="sec"><h3>Nos équipes</h3></div>
    <div class="card"><div class="row"><span class="g"><b>U9</b><small>Mercredi 17 h 30 · Gymnase des Tilleuls</small></span><span class="pill ok">On recrute</span></div>
      <div class="row sep"><span class="g"><b>U11</b><small>Mardi 18 h 00 · samedi 14 h 00</small></span><span class="pill ok">On recrute</span></div>
      <div class="row sep"><span class="g"><b>U15</b><small>Jeudi 18 h 00 · Salle du Moulin</small></span><span class="pill">Complet</span></div></div>
    <div class="pair"><span class="btn" data-k="essai">Venir faire un essai</span><span class="btn g">Écrire au club</span></div>
    <div class="sec" data-k="vcl"><h3>Classement</h3></div>
    <div class="card"><b>Départementale mixte U11 · Division 2</b>
      <table class="st"><tr><th class="n">#  Équipe</th><th>Pts</th><th>J</th><th>G</th><th>P</th></tr>
      <tr><td class="n">1  Étoile du Plateau</td><td>10</td><td>5</td><td>5</td><td>0</td></tr>
      <tr class="me"><td class="n">2  BC des Tilleuls</td><td>9</td><td>5</td><td>4</td><td>1</td></tr>
      <tr><td class="n">3  Rives de l’Orge BC</td><td>7</td><td>5</td><td>2</td><td>3</td></tr></table></div>
    <div class="sec"><h3>À venir au club</h3></div>
    <div class="card"><div style="height:112px;border-radius:12px;background:linear-gradient(135deg,#B5281C,#2F5BFF);display:flex;flex-direction:column;justify-content:flex-end;padding:12px;color:#fff"><small style="opacity:.85">Samedi 19 décembre</small><b style="font-size:21px">Tournoi de Noël</b></div>
      <div class="row"><span class="g"><b>Tournoi de Noël des U11</b><small>Samedi 19 décembre · 14 h 00 · Gymnase des Tilleuls</small></span><span class="pill ok">Public</span></div>
      <div class="row sep"><span class="g"><b>U11 contre l’AS des Peupliers</b><small>Dimanche 13 décembre · 10 h 30 · à domicile</small></span></div></div>
    <div class="sec"><h3>Nos gymnases</h3></div>
    <div class="card"><div class="row"><span class="g"><b>Gymnase des Tilleuls</b><small>1 rue Imaginaire, Exempleville</small></span><span class="pill">Itinéraire</span></div><div class="row sep"><span class="g"><b>Salle du Moulin</b><small>2 avenue Modèle, Exempleville</small></span><span class="pill">Itinéraire</span></div></div>
    <div class="sec"><h3>S’inscrire</h3></div>
    <div class="card"><div class="row"><span class="g"><b>Cotisation de la saison</b><small>Essais gratuits pendant 2 semaines</small></span><b>150 €</b></div></div></div></div></div>`,
};
