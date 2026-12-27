// mypocketclub · bêta 2.9.25 (chantier claude/86) : les mots des tutos selon le sport du club.
// Une seule base d'écrans (ecrans.js, ecrans2.js) et de déroulés (videos.js, videos2.js) ; ce qui change d'un sport à l'autre est ici.
// Sport choisi par l'adresse : scene.html?v=tuto-coach&sport=volley ; sans sport : basket (les vidéos .mp4 ne changent pas).
// Essai : seule la vidéo du coach est réglée en volley. Les textes du volley sont à faire relire par un entraîneur.
const SPORTS_TUTO = {
  basket: {
    nom: 'Basket', club: 'BC des Tilleuls', sigle: 'BT', petits: 'U9', balle: '#E0822F', bord: '#3A1E10',
    exos: [['Relais en dribble', 'Technique · 7 min · U8-U9'], ['Passe et suit', 'Technique · 10 min · U8-U9'], ['Le chat et la souris', 'Jeu · 8 min · U7-U9']],
    postes: ['Meneur', 'Ailier', 'Pivot'],
    tactique: 'Remise en jeu (ligne de fond)', joueurs: 5,
    terrain: '<rect x="6" y="6" width="288" height="268"/><path d="M110 6v110h80V6"/><circle cx="150" cy="116" r="34"/><path d="M28 6v52a122 122 0 0 0 244 0V6"/><circle cx="150" cy="30" r="9"/><path d="M135 20h30"/>',
    tac: {
      at: [1, 3.8, 6.6, 9.4],
      txt: ['Étape 1 : le 1 remet en jeu derrière la ligne de fond.', 'Étape 2 : le 5 fait écran, le 2 sort vers la raquette.', 'Étape 3 : passe du 1 au 2, qui se retourne face au panier.', 'Étape 4 : le 4 coupe sous le panier et marque !'],
      pos: {
        p1: [[200, 14], [200, 14], [200, 14], [200, 14]], p2: [[60, 80], [60, 80], [150, 112], [150, 112]], p3: [[150, 175], [150, 175], [150, 175], [150, 175]],
        p4: [[250, 95], [250, 95], [250, 95], [172, 46]], p5: [[105, 45], [105, 45], [92, 82], [92, 82]],
        ball: [[188, 22], [188, 22], [188, 22], [140, 104]], d0: [[178, 62], [178, 62], [140, 80], [150, 70]], d1: [[228, 112], [228, 112], [228, 112], [200, 70]], d2: [[78, 104], [78, 104], [120, 120], [125, 118]],
      },
      fin: [[140, 104], [165, 52], [150, 30]], // étape 4 : la balle va du 2 au 4, puis au panier
    },
  },
  volley: {
    nom: 'Volley', club: 'VB des Tilleuls', sigle: 'VT', petits: 'M11', balle: '#FFC93C', bord: '#11162E',
    exos: [['Passe haute à deux', 'Technique · 7 min · M9-M11'], ['Manchette et suit', 'Technique · 10 min · M9-M11'], ['Le ballon brûlant', 'Jeu · 8 min · M7-M11']],
    postes: ['Passeur', 'Central', 'Pointu'],
    tactique: 'Réception à 5', joueurs: 6,
    terrain: '<rect x="50" y="8" width="200" height="54"/><rect x="50" y="62" width="200" height="206"/><path d="M50 131h200" stroke-dasharray="6 6"/><path d="M40 62h220" stroke="#11162E" stroke-width="4"/>',
    tac: { // 3 : passeur au filet ; 4 et 2 devant, 6 au milieu, 5 et 1 derrière (réception en W)
      at: [1, 3.8, 6.6, 9.4],
      txt: ['Étape 1 : le 3 est au filet, les cinq autres se placent en W.', 'Étape 2 : l’adversaire sert, le 6 réceptionne en manchette.', 'Étape 3 : le ballon monte vers le 3, le 4 s’écarte sur l’aile.', 'Étape 4 : passe haute du 3, le 4 attaque !'],
      pos: {
        p1: [[196, 226], [196, 226], [196, 226], [180, 205]], p2: [[222, 158], [222, 158], [222, 158], [210, 146]], p3: [[166, 82], [166, 82], [166, 82], [166, 82]],
        p4: [[78, 158], [78, 158], [66, 128], [80, 86]], p5: [[104, 226], [104, 226], [104, 226], [98, 170]], p6: [[150, 180], [150, 184], [150, 180], [136, 156]],
        ball: [[214, 14], [150, 162], [166, 60], [98, 60]], d0: [[92, 36], [92, 36], [92, 36], [80, 50]], d1: [[150, 36], [150, 36], [150, 36], [106, 50]], d2: [[214, 30], [208, 36], [208, 36], [208, 36]],
      },
      fin: [[166, 60], [90, 66], [176, 22]], // étape 4 : passe du 3 au 4, puis attaque dans le terrain adverse
    },
  },
};
const SPORT = new URLSearchParams(location.search).get('sport') in SPORTS_TUTO ? new URLSearchParams(location.search).get('sport') : 'basket';
const M = SPORTS_TUTO[SPORT];
document.documentElement.style.setProperty('--balle', M.balle);
