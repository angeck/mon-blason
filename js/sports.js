// mypocketclub · bêta 2.9.17 · n° 368 (chantier claude/85 et 85b) : LA fiche de réglages de chaque sport.
// Tout ce qui change d'un sport à l'autre est ici, et seulement ici : le reste de l'application lit la fiche du sport du club.
// Ajouter un sport = une fiche de plus ci-dessous, son ballon dans img/, et son entrée dans sport_rules() (base, beta_2_9_17.sql) :
// mêmes noms de sport et mêmes catégories des deux côtés (contrôlé par tests/maj_2_9_17.py).
// Un sport sans fiche reçoit la fiche neutre : jamais celle du basket. Sans sport (vieille donnée) : basket, comme avant.
// Fichier sans dépendance : lu par l'application, la vitrine publique et les tests.
const L = 'fill="none" stroke="#9AA6C0" stroke-width="1.2"';                       // traits du terrain (éditeur)
const M = 'stroke="#B9C2D6" stroke-width=".6" fill="none"';                        // traits du petit terrain (vignettes d'avant la 5.10)
const VPOS = [['4', 72, 138], ['3', 180, 138], ['2', 288, 138], ['5', 72, 330], ['6', 180, 420], ['1', 288, 330]];

export const FICHES_SPORT = {
  'Basket-ball': {
    court: 'Basket', mot: 'basket', rx: /basket/i, ballon: 'basket',               // « club de basket », « catégorie du basket »
    lettre: 'U', cats: ['U7 (baby)', 'U9', 'U11', 'U13', 'U15', 'U18', 'U21', 'Seniors', 'Loisirs', 'Vétérans'], // n° 226 : FFBB 2026-2027
    feds: ['FFBB'], fedRx: /ffbb|basket/i, sets: false,
    modules: { carnet: true, classement: true },
    postes: ['Meneur', 'Arrière', 'Ailier', 'Ailier fort', 'Pivot'],
    // Carnet du coach
    tags: ['Dribble', 'Rebond', 'Panier', 'Tir', 'Défense de zone', 'U7', 'U9', 'U11', 'U13', 'U15', 'U18'],
    gestes: ['p', 'r', 'd', 's'], ecran: true, adverse: 'Défenseur', plus: [], poseY: 320, tactique: 'Remise en jeu',
    terrain: `<rect x="14" y="10" width="332" height="470" ${L}/><rect x="135" y="10" width="90" height="140" ${L}/><path d="M135 150 A45 45 0 0 0 225 150" ${L}/><path d="M40 10 V70 A140 140 0 0 0 320 70 V10" ${L}/><line x1="160" y1="22" x2="200" y2="22" stroke="#11162E" stroke-width="2.4"/><circle cx="180" cy="36" r="11" fill="none" stroke="#E0522B" stroke-width="2.4"/>`,
    petit: `<rect x="4" y="4" width="92" height="62" ${M}/><rect x="38" y="4" width="24" height="24" ${M}/><circle cx="50" cy="28" r="7" ${M}/><path d="M12 4v12a38 38 0 0 0 76 0V4" ${M}/><circle cx="50" cy="9" r="1.6" stroke="#E2711D" stroke-width=".7" fill="none"/><line x1="46" y1="6.5" x2="54" y2="6.5" stroke="#0B2416" stroke-width=".8"/><path d="M38 66a12 12 0 0 1 24 0" ${M}/>`,
    balle: '<circle r="7" fill="#F2A23A" stroke="#7A4A0E" stroke-width="1.2"/>',
    depart: { joueurs: [['a1', '1', 180, 300], ['a2', '2', 300, 190]], balle: [192, 292] },
    departTac: { joueurs: [['a1', '1', 180, 420], ['a2', '2', 70, 330], ['a3', '3', 290, 330], ['a4', '4', 110, 200], ['a5', '5', 250, 200]], balle: [194, 410] },
    // exemples des champs (jamais l'exemple d'un autre sport)
    ex: { team: 'Ex. U13 F, Reines', group: 'Ex. U9 · Parents et coachs', lead: 'Ex. Le basket pour tout le monde, de 5 à 77 ans.', action: 'ex. École de basket',
      list: 'U11 F ; Mercredi 14 h – 15 h 30 ; gymnase Jean-Moulin&#10;Seniors M ; Jeudi 20 h ; salle Coubertin', cats: 'U9, U13, Seniors…',
      grille: 'U9;150;45&#10;U11;160;45&#10;Équipe Reines;200', age: 'U11',
      resultats: ['Seniors · 78 – 64 · Victoire', 'U13 · 42 – 45 · Défaite', 'U11 · 30 – 22 · Victoire'],
      tactique: 'une remise en jeu', consigne: 'le meneur fixe à gauche, le pivot monte l’écran', gestes: '« Passe », « Rebond », « Dribble » (un rebond tous les quelques pas) ou « Shoot » ; un joueur peut aussi faire un « Écran »', arrivee: 'mypocketclub le met à jour à la main, il peut avoir quelques jours de retard' },
  },
  'Volley-ball': {
    court: 'Volley', mot: 'volley', rx: /volley/i, ballon: 'volley',
    lettre: 'M', cats: ['M7', 'M9', 'M11', 'M13', 'M15', 'M18', 'M21', 'Seniors', 'Loisirs', 'Masters'], // n° 336 : FFVolley, Loisirs aussi
    feds: ['FFVolley'], fedRx: /ffv|volley/i, sets: true,                            // n° 294 : les sets donnent le score du match
    modules: { carnet: true, classement: true },
    postes: ['Passeur', 'Réceptionneur-attaquant', 'Central', 'Pointu', 'Libéro'],
    tags: ['Réception', 'Service', 'Manchette', 'Passe haute', 'Attaque', 'Smash', 'Contre', 'Rotation', 'Filet', 'M7', 'M9', 'M11', 'M13', 'M15', 'M18', 'M21'],
    gestes: ['p', 'v', 'x', 'a', 'o', 'f'], ecran: false, adverse: 'Adversaire', plus: [['l', '+ Libéro']], poseY: 300, tactique: 'Réception à 5',
    terrain: `<rect x="18" y="20" width="324" height="90" ${L}/><rect x="18" y="110" width="324" height="360" ${L}/><line x1="18" y1="230" x2="342" y2="230" stroke="#9AA6C0" stroke-width="1.2" stroke-dasharray="5 5"/><line x1="6" y1="110" x2="354" y2="110" stroke="#11162E" stroke-width="3.2"/>`,
    petit: `<rect x="4" y="4" width="92" height="62" ${M}/><line x1="50" y1="2" x2="50" y2="68" stroke="#0B2416" stroke-width="1.2"/><line x1="35" y1="4" x2="35" y2="66" ${M}/><line x1="65" y1="4" x2="65" y2="66" ${M}/>`,
    balle: '<circle r="7" fill="#FFC93C" stroke="#11162E" stroke-width="1.4"/><path d="M-3 -6Q2 0 -3 6M3 -6Q-2 0 3 6" fill="none" stroke="#11162E" stroke-width="1"/>', // ballon de la charte
    depart: { joueurs: VPOS.map(([n, x, y]) => ['v' + n, n, x, y]), balle: [196, 412] },
    departTac: { joueurs: VPOS.map(([n, x, y]) => ['a' + n, n, x, y]), balle: [196, 412] },
    ex: { team: 'Ex. M13 F, Reines', group: 'Ex. M11 · Parents et coachs', lead: 'Ex. Le volley pour tout le monde, de 7 à 77 ans.', action: 'ex. École de volley',
      list: 'M11 F ; Mercredi 14 h – 15 h 30 ; gymnase Jean-Moulin&#10;Seniors M ; Jeudi 20 h ; salle Coubertin', cats: 'M9, M13, Seniors…',
      grille: 'M11;150;45&#10;M13;160;45&#10;Équipe Loisirs;120', age: 'M11',
      resultats: ['Seniors · 3 – 1 · Victoire', 'M13 · 1 – 3 · Défaite', 'M11 · 2 – 0 · Victoire'],
      tactique: 'une réception à 5', consigne: 'le passeur pénètre, le libéro réceptionne', gestes: '« Passe », « Service », « Réception », « Attaque », « Contre » ou « Défense »', arrivee: 'il est relu chaque nuit' },
  },
  // bêta 2.9.18 · n° 369 : handball (FFHandball 2026-2027 ; sources et calcul de l'âge : claude/85b). Carnet du coach pas encore prêt :
  // « bientot » = la carte montrée aux coachs à sa place. Terrain, gestes et tags attendent le Carnet : à faire relire par un entraîneur de hand.
  'Handball': {
    court: 'Handball', mot: 'handball', rx: /hand/i, ballon: 'hand',
    lettre: 'U', cats: ['Baby hand', 'U7', 'U9', 'U11', 'U13', 'U15', 'U18', 'Seniors', 'Loisirs'],
    feds: ['FFHandball'], fedRx: /ffhb|ffh\b|hand/i, sets: false,
    modules: { carnet: false, classement: false },
    bientot: { mot: 'hand', dessin: `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="-6 -12 212 130"><rect x="-6" y="-12" width="212" height="130" fill="#2F5BFF"/><path d="M25 0A60 60 0 0 0 85 60H115A60 60 0 0 0 175 0Z" fill="#1F47DB"/><g fill="none" stroke="#FFFFFF" stroke-width="2"><path d="M0 112V0H200V112M0 112H200"/><path d="M25 0A60 60 0 0 0 85 60H115A60 60 0 0 0 175 0"/><path stroke-dasharray="6 5" d="M0 29.6A90 90 0 0 0 85 90H115A90 90 0 0 0 200 29.6"/><path d="M95 70H105M98 40H102"/></g><path d="M85 0V-8H115V0" fill="none" stroke="#FFC93C" stroke-width="3.4" stroke-linejoin="round"/></svg>` },
    postes: ['Gardien', 'Ailier gauche', 'Arrière gauche', 'Demi-centre', 'Pivot', 'Arrière droit', 'Ailier droit'],
    tags: [], gestes: ['p', 'r', 'd', 's'], ecran: true, adverse: 'Défenseur', plus: [], poseY: 320, tactique: 'Attaque placée',
    terrain: `<rect x="14" y="10" width="332" height="470" ${L}/><path d="M55 10 A100 100 0 0 0 155 110 H205 A100 100 0 0 0 305 10" ${L}/><path d="M14 58 A149 149 0 0 0 155 159 H205 A149 149 0 0 0 346 58" ${L} stroke-dasharray="7 6"/><line x1="172" y1="126" x2="188" y2="126" ${L}/><line x1="155" y1="10" x2="205" y2="10" stroke="#11162E" stroke-width="3.2"/>`,
    petit: `<rect x="4" y="4" width="92" height="62" ${M}/><path d="M16 4 A28 28 0 0 0 44 32 H56 A28 28 0 0 0 84 4" ${M}/><line x1="43" y1="4" x2="57" y2="4" stroke="#0B2416" stroke-width="1.2"/>`,
    balle: '<circle r="6" fill="#FFC93C" stroke="#11162E" stroke-width="1.4"/>',
    depart: { joueurs: [['a1', '1', 180, 300], ['a2', '2', 300, 190]], balle: [192, 292] },
    departTac: { joueurs: [['a1', '1', 180, 330], ['a2', '2', 70, 260], ['a3', '3', 290, 260], ['a4', '4', 34, 70], ['a5', '5', 326, 70], ['a6', '6', 180, 135]], balle: [194, 320] },
    ex: { team: 'Ex. U13 F, Reines', group: 'Ex. U9 · Parents et coachs', lead: 'Ex. Le handball pour tout le monde, dès 3 ans.', action: 'ex. École de hand',
      list: 'U11 F ; Mercredi 14 h – 15 h 30 ; gymnase Jean-Moulin&#10;Seniors M ; Jeudi 20 h ; salle Coubertin', cats: 'U9, U13, Seniors…',
      grille: 'U9;150;45&#10;U11;160;45&#10;Équipe Reines;200', age: 'U11',
      resultats: ['Seniors · 28 – 24 · Victoire', 'U13 · 17 – 19 · Défaite', 'U11 · 14 – 11 · Victoire'] },
  },
  // bêta 2.9.21 · n° 373 : football (FFF 2026-2027 ; sources et règles des renforts : claude/85b). Carnet du coach pas encore prêt, comme au hand.
  // « lieu » = le mot qui remplace « gymnase » (enLieu) ; « alias » = catégories de la fédération rangées dans une autre (U8 joue en U9) ;
  // « renfortLibre » = un renfort monte sans blocage, avec un avertissement (reinforcement_checks, base).
  'Football': {
    court: 'Football', mot: 'football', rx: /foot/i, ballon: 'foot', lieu: 'terrain',
    lettre: 'U', cats: ['U7', 'U9', 'U10', 'U11', 'U12', 'U13', 'U14', 'U15', 'U16', 'U17', 'U18', 'U19', 'Seniors', 'Vétérans', 'Loisirs'],
    alias: { U6: 'U7', U8: 'U9', U20: 'U19' }, renfortLibre: true,
    feds: ['FFF'], fedRx: /\bfff\b|foot/i, sets: false,
    modules: { carnet: false, classement: false },
    bientot: { mot: 'foot', dessin: `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="-6 -12 212 130"><rect x="-6" y="-12" width="212" height="130" fill="#2F5BFF"/><path d="M40.7 0V48.5H159.3V0Z" fill="#1F47DB"/><g fill="none" stroke="#FFFFFF" stroke-width="2"><path d="M0 112V0H200V112"/><path d="M40.7 0V48.5H159.3V0M73.1 0V16.2H126.9V0"/><path d="M78.5 48.5A26.9 26.9 0 0 0 121.5 48.5"/><path d="M0 111.8H200M73.1 111.8A26.9 26.9 0 0 1 126.9 111.8"/></g><circle cx="100" cy="32.3" r="2" fill="#FFFFFF"/><path d="M89.2 0V-8H110.8V0" fill="none" stroke="#FFC93C" stroke-width="3.4" stroke-linejoin="round"/></svg>` },
    postes: ['Gardien', 'Latéral', 'Défenseur central', 'Milieu défensif', 'Milieu', 'Milieu offensif', 'Ailier', 'Avant-centre'],
    tags: [], gestes: ['p', 'd', 's'], ecran: false, adverse: 'Adversaire', plus: [], poseY: 320, tactique: 'Coup de pied arrêté',
    terrain: `<rect x="14" y="10" width="332" height="470" ${L}/><path d="M82 10V91H278V10M135 10V37H225V10" ${L}/><path d="M144 91A45 45 0 0 0 216 91" ${L}/><line x1="162" y1="10" x2="198" y2="10" stroke="#11162E" stroke-width="3.2"/>`,
    petit: `<rect x="4" y="4" width="92" height="62" ${M}/><path d="M23 4V26H77V4M38 4V11H62V4" ${M}/><line x1="45" y1="4" x2="55" y2="4" stroke="#0B2416" stroke-width="1.2"/>`,
    balle: '<circle r="6" fill="#FFC93C" stroke="#11162E" stroke-width="1.4"/>',
    depart: { joueurs: [['a1', '1', 180, 300], ['a2', '2', 300, 190]], balle: [192, 292] },
    departTac: { joueurs: [['a1', '1', 180, 330], ['a2', '2', 70, 260], ['a3', '3', 290, 260], ['a4', '4', 110, 150], ['a5', '5', 250, 150]], balle: [194, 320] },
    ex: { team: 'Ex. U13 F, Reines', group: 'Ex. U9 · Parents et coachs', lead: 'Ex. Le football pour tout le monde, dès 5 ans.', action: 'ex. École de foot',
      list: 'U11 F ; Mercredi 14 h – 15 h 30 ; stade Jean-Moulin&#10;Seniors M ; Jeudi 20 h ; terrain des Prés', cats: 'U9, U13, Seniors…',
      grille: 'U9;150;45&#10;U11;160;45&#10;Équipe Reines;200', age: 'U11',
      resultats: ['Seniors · 2 – 1 · Victoire', 'U13 · 1 – 3 · Défaite', 'U11 · 4 – 2 · Victoire'] },
  },
  // bêta 2.9.22 · n° 379 : rugby (FFR 2026-2027, article 239 ; sources : claude/85b). Carnet du coach pas encore prêt, comme au hand et au foot.
  // « ages » = âges couverts (année de fin de saison moins année de naissance) quand ils ne se déduisent pas de la liste ; « agesG » = équipe masculine ;
  // « parGenre » = catégories propres aux filles (F) et aux garçons (G) ; « rappel » = la phrase sous un renfort à signaler.
  'Rugby': {
    court: 'Rugby', mot: 'rugby', rx: /rugby/i, ballon: 'rugby', lieu: 'terrain',
    lettre: 'M', cats: ['Baby rugby', 'M6', 'M8', 'M10', 'M12', 'M14', 'M15', 'M16', 'M18', 'M19', 'Seniors', 'Loisirs'],
    ages: { M6: [5, 6], M14: [13, 14], M15: [13, 15], M16: [15, 16], M18: [16, 18], M19: [17, 19] }, agesG: { M15: [15, 15], M18: [17, 18] },
    parGenre: { F: ['M15', 'M18'], G: ['M14', 'M16', 'M19'] },
    renfortLibre: true, rappel: 'Au rugby, monter de catégorie demande l’accord de la fédération.',
    feds: ['FFR'], fedRx: /\bffr\b|rugby/i, sets: false,
    modules: { carnet: false, classement: false },
    bientot: { mot: 'rugby', dessin: `<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="-6 -12 212 130"><rect x="-6" y="-12" width="212" height="130" fill="#2F5BFF"/><rect x="0" y="-2.9" width="200" height="22.9" fill="#1F47DB"/><g fill="none" stroke="#FFFFFF" stroke-width="2"><path d="M0 112V-2.9H200V112M0 112H200M0 20H200M0 82.9H200"/><path stroke-dasharray="6 5" stroke-width="1.4" d="M14.3 34.3H185.7M14.3 23.0V110M42.9 23.0V110M157.1 23.0V110M185.7 23.0V110"/></g><path d="M92.0 20V-9M108.0 20V-9M92.0 9H108.0" fill="none" stroke="#FFC93C" stroke-width="3.4" stroke-linecap="round"/></svg>` },
    postes: ['Pilier', 'Talonneur', 'Deuxième ligne', 'Troisième ligne aile', 'Numéro 8', 'Demi de mêlée', 'Demi d’ouverture', 'Centre', 'Ailier', 'Arrière'],
    tags: [], gestes: ['p', 'd'], ecran: false, adverse: 'Adversaire', plus: [], poseY: 320, tactique: 'Lancement de jeu',
    terrain: `<rect x="14" y="10" width="332" height="470" ${L}/><path d="M14 48H346M14 152H346" ${L}/><path d="M38 72H322" ${L} stroke-dasharray="7 6"/><path d="M167 48V14M193 48V14M167 34H193" fill="none" stroke="#11162E" stroke-width="3.2"/>`,
    petit: `<rect x="4" y="4" width="92" height="62" ${M}/><path d="M4 14H96M4 42H96" ${M}/><path d="M46 14V5M54 14V5M46 10H54" fill="none" stroke="#0B2416" stroke-width="1.2"/>`,
    balle: '<ellipse rx="8" ry="5.2" transform="rotate(-35)" fill="#FFC93C" stroke="#11162E" stroke-width="1.4"/>',
    depart: { joueurs: [['a1', '1', 180, 300], ['a2', '2', 300, 190]], balle: [192, 292] },
    departTac: { joueurs: [['a1', '9', 90, 300], ['a2', '10', 150, 340], ['a3', '12', 210, 370], ['a4', '13', 270, 400], ['a5', '14', 325, 430]], balle: [102, 292] },
    ex: { team: 'Ex. M14, Les Mousquetaires', group: 'Ex. M10 · Parents et coachs', lead: 'Ex. Le rugby pour tout le monde, dès 3 ans.', action: 'ex. École de rugby',
      list: 'M12 ; Mercredi 14 h – 15 h 30 ; stade Jean-Moulin&#10;Seniors M ; Jeudi 20 h ; terrain des Prés', cats: 'M10, M14, Seniors…',
      grille: 'M10;150;45&#10;M12;160;45&#10;Équipe Loisirs;120', age: 'M12',
      resultats: ['Seniors · 24 – 17 · Victoire', 'M16 · 10 – 15 · Défaite', 'M19 · 31 – 12 · Victoire'] },
  },
};

// Sport sans fiche : rien d'inventé (ni panier, ni poste, ni classement), Carnet du coach fermé
const NEUTRE = {
  ballon: '', lettre: 'U', cats: ['Enfants', 'Jeunes', 'Seniors', 'Loisirs', 'Vétérans'], feds: [], fedRx: null, sets: false,
  modules: { carnet: false, classement: false }, postes: [],
  tags: [], gestes: ['p'], ecran: false, adverse: 'Adversaire', plus: [], poseY: 320, tactique: 'Mise en place',
  terrain: `<rect x="14" y="10" width="332" height="470" ${L}/>`, petit: `<rect x="4" y="4" width="92" height="62" ${M}/>`,
  balle: '<circle r="7" fill="#FFC93C" stroke="#11162E" stroke-width="1.4"/>',
  depart: { joueurs: [['a1', '1', 180, 300], ['a2', '2', 300, 190]], balle: [192, 292] }, departTac: { joueurs: [['a1', '1', 180, 300], ['a2', '2', 300, 190]], balle: [192, 292] },
  ex: { team: 'Ex. Jeunes F', group: 'Ex. Jeunes · Parents et coachs', lead: 'Ex. Le sport pour tout le monde.', action: 'ex. École de sport',
    list: 'Jeunes F ; Mercredi 14 h – 15 h 30 ; gymnase Jean-Moulin&#10;Seniors M ; Jeudi 20 h ; salle Coubertin', cats: 'Jeunes, Seniors…', grille: 'Jeunes;150;45&#10;Seniors;160;45', age: 'Jeunes',
    resultats: ['Seniors · Victoire', 'Jeunes · Défaite', 'Loisirs · Victoire'] },
};

export const SPORTS = Object.keys(FICHES_SPORT);                                    // sports ouverts (création d'un club, recherche, invitation)
const DEFAUT = 'Basket-ball', TOUS = 'Tous les sports';
// La fiche d'un sport (« Volley-ball », « Volley »…) ; .nom = le nom enregistré dans la base
export function ficheSport(sport) {
  const s = String(sport || '').trim();
  const nom = !s || s === TOUS ? DEFAUT : FICHES_SPORT[s] ? s : SPORTS.find((k) => FICHES_SPORT[k].rx.test(s));
  if (nom) return { nom, ...FICHES_SPORT[nom] };
  return { ...NEUTRE, nom: s, court: s, mot: s.toLowerCase(), sets: /tennis/i.test(s) };
}
// n° 373 : « gymnase(s) » devient le mot du sport (« terrain(s) » au football) ; basket, volley, hand : inchangé. Texte de l'application seulement,
// jamais ce qu'une personne a écrit. Deux mots masculins qui commencent par une consonne : les phrases restent justes.
export const enLieu = (s, sport) => { const w = ficheSport(sport).lieu; return !w ? s : String(s ?? '').replace(/(g)ymnase/gi, (m, g) => (g === 'G' ? w[0].toUpperCase() + w.slice(1) : w)); };
// ---------- n° 380 : l'âge et la catégorie, une seule règle pour tous les sports ----------
const numCat = (c) => +(/^[UM](\d{1,2})\b/.exec(c || '')?.[1] || 0);
// Âges couverts par une catégorie : [min, max] ; null = pas d'âge (Seniors, Loisirs, Baby…). Sans « ages » dans la fiche : du nombre d'avant + 1 au nombre écrit
export function agesDe(cat, sport, genre = '') {
  const f = ficheSport(sport), n = numCat(cat); if (!n || !f.cats.includes(cat)) return null;
  const own = (genre === 'Masculine' && f.agesG?.[cat]) || f.ages?.[cat]; if (own) return own;
  const av = Math.max(0, ...f.cats.map(numCat).filter((x) => x && x < n));
  return [av ? av + 1 : n - 1, n];
}
export const ageSaison = (naissance, saison) => { const y = +String(naissance || '').slice(0, 4), fin = +(String(saison || '').split('-')[1] || 0); return y && fin ? fin - y : 0; };
// La catégorie de cet âge ; '' si on ne sait pas la dire sans se tromper (au rugby, 15 ans dans une équipe mixte : M16 ou M15 F)
export function catDeAge(n, sport, genre = '') {
  const f = ficheSport(sport);
  const un = (g) => { const hors = f.parGenre ? f.parGenre[g === 'Féminine' ? 'G' : 'F'] : []; return f.cats.find((c) => { const a = !hors.includes(c) && agesDe(c, sport, g); return a && n >= a[0] && n <= a[1]; }) || ''; };
  if (!f.parGenre || genre === 'Féminine' || genre === 'Masculine') return un(genre);
  const a = un('Féminine'), b = un('Masculine'); return a === b ? a : '';
}
// Où se place un joueur dans une équipe : dans l'âge (1re, 2e, 3e année), plus jeune, plus âgé. « label » = la tuile de l'appel ; « signal » = à dire à l'import
export function placeAge(naissance, equipe, sport, saison) {
  const n = ageSaison(naissance, saison || equipe?.season), g = equipe?.gender || '', a = agesDe(equipe?.category, sport, g);
  if (!(n > 0) || !a) return { ou: '', label: '', cat: '', signal: false };
  const un = a[0] === a[1];
  if (n >= a[0] && n <= a[1]) return { ou: 'dans', label: un ? equipe.category : n - a[0] ? n - a[0] + 1 + 'e année' : '1re année', cat: equipe.category, signal: false };
  const cat = catDeAge(n, sport, g);
  if (n > a[1]) return { ou: 'plus', label: cat, cat, signal: true };
  const c = cat && agesDe(cat, sport, g), seul = c && c[0] === c[1];
  return { ou: 'moins', label: !cat ? '' : seul ? cat : 'Surclassé ' + cat, cat, signal: (!un || a[1] - n > 2) && ficheSport(sport).cats.some((x) => (agesDe(x, sport, g) || a)[0] < a[0]) }; // une catégorie d'un an réunit souvent deux années (foot) : signalé au-delà de deux ans
}
export const moduleSport = (k, sport) => ficheSport(sport).modules[k] !== false;    // « carnet », « classement »
// « basket et volley » ; à trois : « basket, volley et handball »
export const sportsEnPhrase = () => { const l = SPORTS.map((k) => FICHES_SPORT[k].mot); return l.length > 1 ? l.slice(0, -1).join(', ') + ' et ' + l[l.length - 1] : l.join(''); };
// Schéma de départ (exercice : v 2 ; tactique : v 1)
export function schemaDepart(sport, tac = false) {
  const f = ficheSport(sport), d = tac ? f.departTac : f.depart;
  return { v: tac ? 1 : 2, sport, items: d.joueurs.map(([id, n]) => ({ id, k: 'a', n })).concat([{ id: 'b1', k: 'b', n: '' }]),
    frames: [{ c: tac ? '' : 'Mise en place.', p: Object.fromEntries(d.joueurs.map(([id, , x, y]) => [id, [x, y]]).concat([['b1', d.balle]])) }] };
}
