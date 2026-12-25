// mypocketclub · n° 102 (alpha 3.8.0) · lecture « intelligente » d'une liste d'équipes (copier-coller, Excel/CSV, texte lu sur une photo).
// Reconnaît : en-tête n'importe où dans les 10 premières lignes (équipe, catégorie, genre, gymnase, jour, heure, créneau), ou lignes libres
// (« U11 F ; Mercredi 14 h – 15 h 30 ; gymnase Jean-Moulin »). Une ligne par équipe ou par créneau : les lignes d'une même équipe sont regroupées.
// Aucune donnée n'est envoyée ici, aucun nom de personne n'est attendu. Fichier sans dépendance (testé par tests/import.test.mjs).
// n° 368 : les catégories viennent de la fiche de chaque sport (js/sports.js, sans dépendance non plus)
import { SPORTS, ficheSport, catDeAge } from './sports.js';
export const CATS = [...new Set(SPORTS.flatMap((s) => ficheSport(s).cats))];
// bêta 1.15.0 · n° 336 : catégories du sport du club ; une catégorie de l'autre sport (U13 dans un club de volley, M13 au basket) est refusée,
// avec la catégorie qui lui correspond proposée (U13 → M13, Vétérans → Masters, et l'inverse)
export const catsOf = (sport) => ficheSport(sport).cats;
export function catFix(cat, sport) {
  const { cats: L, lettre } = ficheSport(sport);
  if (!cat || !sport || L.includes(cat)) return '';
  if (/\(baby\)/i.test(cat)) return L.find((x) => x === lettre + '7') || ''; // n° 369 : « U7 (baby) » (basket) → « U7 » ou « M7 »
  const m = /^([UM])(\d{1,2})\b/.exec(cat);
  if (m && m[1] !== lettre && L.includes(lettre + +m[2])) return lettre + +m[2]; // n° 373 : « M17 » → « U17 » si le sport l'a
  if (m && ficheSport(sport).alias?.[cat]) return ficheSport(sport).alias[cat];
  if (m && m[1] !== lettre) { const n = +m[2] === 17 ? 18 : +m[2] === 20 ? 21 : +m[2], c = lettre + n; return L.find((x) => x === c || x.startsWith(c + ' ')) || ''; } // « U7 (baby) »
  if (cat === 'Vétérans' && L.includes('Masters')) return 'Masters';
  if (cat === 'Masters' && L.includes('Vétérans')) return 'Vétérans';
  return '';
}
// n° 380 : une équipe nouvelle a toujours une catégorie de la liste de son sport. catHint = la catégorie à proposer (« U14 » au basket → U15, « M13 » au rugby → M14)
export const catOk = (cat, sport) => catsOf(sport).includes(cat);
export function catHint(cat, sport, genre = '') {
  if (!cat || catOk(cat, sport)) return '';
  const f = catFix(cat, sport); if (f) return f;
  const n = +(/^[UM](\d{1,2})\b/.exec(cat)?.[1] || 0), L = catsOf(sport);
  if (n) return catDeAge(n, sport, genre) || catDeAge(n, sport, 'Masculine');
  return /^(Vétérans|Masters)$/.test(cat) && L.includes('Loisirs') ? 'Loisirs' : '';
}
// Nom proposé d'après la catégorie et le genre (même règle que autoName de equipe.js, n° 28)
export const autoName = (cat, gen) => ((cat || '').replace(' (baby)', '') + (gen === 'Féminine' ? ' F' : gen === 'Masculine' ? ' M' : '')).trim();
const strip = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const DAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const HEAD = {
  name: /^(equipe|nom( de l'?equipe)?|intitule|team)$/,
  category: /^(categorie|cat\.?|age|tranche d'?age|niveau)$/,
  gender: /^(genre|sexe|fille\/garcon|f\/m|m\/f)$/,
  gym: /^(gymnase|salle|lieu|terrain|equipement|installation|complexe)$/,
  day: /^(jour|jours)$/,
  time: /^(heure|heures|horaire|horaires)$/,
  slot: /^(creneau|creneaux|entrainement|entrainements|seance|seances)$/,
};
const RX_TIME = /\b\d{1,2}\s?(?:h|:)\s?(?:\d{2})?(?:\s?(?:-|–|à|a)\s?\d{1,2}\s?(?:h|:)\s?(?:\d{2})?)?/i;
const RX_GYM = /\b(gymnase|salle|complexe|halle|stade|terrain|dojo|palais des sports|cosec)\b[^,;|\t]*/i;
// Catégorie : « U13 », « U 13 », « -13 ans », « moins de 13 ans », « Seniors », « Loisirs », « Vétérans », « Baby »
// n° 369 : avec le sport du club, le nom est celui de sa fédération (« U7 » et « Baby hand » au hand, « U7 (baby) » au basket)
export function teamCategory(t, sport) {
  // n° 373 : le nombre écrit est gardé si c'est une catégorie du sport (« U17 », « U12 » au foot), sinon rangé où sa fédération le range (« U8 » → U9)
  if (sport) { const L = catsOf(sport), n = ageOf(strip(t)), A = ficheSport(sport).alias || {}; if (n && L.includes('U' + n)) return 'U' + n; if (n && A['U' + n]) return A['U' + n]; }
  const c = teamCategory0(t); if (!sport || c !== 'U7 (baby)') return c;
  const L = catsOf(sport), baby = /\bbaby\b/.test(strip(t)) && L.find((x) => /^baby/i.test(x));
  return baby || (L.includes(c) ? c : L.includes('U7') ? 'U7' : c);
}
const ageM = (s) => s.match(/\bu\s?-?\s?(\d{1,2})\b/) || s.match(/\bu(\d{1,2})[fm]\b/) || s.match(/(?:^|\s)-\s?(\d{1,2})\s?ans\b/) || s.match(/\bmoins de (\d{1,2}) ans\b/);
const ageOf = (s) => +(ageM(s)?.[1] || 0);
function teamCategory0(t) {
  const s = strip(t);
  let m = ageM(s);
  if (m) { const c = 'U' + +m[1]; return c === 'U7' ? 'U7 (baby)' : c === 'U17' ? 'U18' : c === 'U20' ? 'U21' : c; } // n° 226 : U17 → U18, U20 → U21
  // 5.9.0 · n° 226 : volley « M15 », « M 18 »
  m = s.match(/\bm\s?-?\s?(\d{1,2})\b/) || s.match(/\bm(\d{1,2})[fm]\b/);
  if (m && CATS.includes('M' + +m[1])) return 'M' + +m[1];
  if (/\bmaster/.test(s)) return 'Masters';
  if (/\bbaby\b/.test(s)) return 'U7 (baby)';
  if (/\bsenior/.test(s)) return 'Seniors';
  if (/\bloisir/.test(s)) return 'Loisirs';
  if (/\bveteran/.test(s)) return 'Vétérans';
  return '';
}
export function teamGender(t) {
  const s = strip(t);
  if (/\bmixte?s?\b/.test(s)) return 'Mixte';
  if (/\b(feminine?s?|filles?|fem|dames|femmes)\b/.test(s) || /\b[um]\s?\d{1,2}\s?f\b/.test(s) || /(^|\s)f$/.test(s)) return 'Féminine';
  if (/\b(masculins?e?s?|garcons?|gars|masc|hommes)\b/.test(s) || /\b[um]\s?\d{1,2}\s?m\b/.test(s) || /(^|\s)m$/.test(s)) return 'Masculine';
  return '';
}
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
export function teamSlot(t) {
  const s = String(t ?? '');
  const days = DAYS.filter((d) => new RegExp('\\b' + d, 'i').test(strip(s))).map(cap);
  const tm = s.match(RX_TIME);
  const time = tm ? tm[0].replace(/\s*[:h]\s*(\d{2})/gi, ' h $1').replace(/(\d)\s*[:h](?!\s*\d)/gi, '$1 h').replace(/\s*(-|–|à|a)\s*/g, ' – ').replace(/\s+/g, ' ').replace(/ h 00\b/g, ' h').trim() : '';
  return [days.join(' et '), time].filter(Boolean).join(' ');
}
const teamGym = (t) => (String(t ?? '').match(RX_GYM)?.[0] || '').replace(/\s+/g, ' ').trim();
// bêta 1.13.0 · n° 335 : une cellule date d'Excel devient « 2020-11-11 » (jamais lue comme une heure : c'était le « 23 h 59 ») ; une heure seule reste « 17:30 »
const cellText = (c) => {
  if (!(c instanceof Date)) return String(c ?? '').trim();
  const d = new Date(c.getTime() + 30e3); // Excel arrondit à la seconde près (« 23:59:59 » pour minuit)
  if (d.getFullYear() <= 1900) return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  return new Date(c.getTime() + 12 * 3600e3).toISOString().slice(0, 10);
};
export function toRows(input) {
  if (Array.isArray(input)) return input.map((r) => (Array.isArray(r) ? r : [r]).map(cellText));
  return String(input || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => (/\t/.test(l) ? l.split('\t') : /;/.test(l) ? l.split(';') : /\s\|\s/.test(l) ? l.split('|') : [l]).map((c) => c.trim()));
}
// Une ligne par équipe (ou par créneau : les lignes d'une même équipe sont regroupées, créneaux mis bout à bout)
export function parseTeams(input, sport) {
  const rows = toRows(input).filter((r) => r.some((c) => /\p{L}{2,}|\d/u.test(c)));
  let head = -1, cols = {};
  for (let i = 0; i < Math.min(10, rows.length) && head < 0; i++) {
    const m = {}; rows[i].forEach((c, j) => { const k = Object.keys(HEAD).find((x) => HEAD[x].test(strip(c))); if (k && m[k] === undefined) m[k] = j; });
    if (Object.keys(m).length >= 2) { head = i; cols = m; }
  }
  const out = [];
  rows.slice(head + 1).forEach((r) => {
    const all = r.join(' ');
    if (/^\s*(total|sous-total)\b/i.test(strip(all))) return;
    const get = (k) => (cols[k] !== undefined ? r[cols[k]] || '' : '');
    const nameCell = head >= 0 ? get('name') : '';
    const catSrc = head >= 0 ? get('category') || nameCell : all, genSrc = head >= 0 ? get('gender') || nameCell || get('category') : all;
    const category = teamCategory(catSrc, sport) || (head >= 0 && get('category') ? get('category').trim() : '');
    const gender = teamGender(genSrc);
    let slot = head >= 0 ? (get('slot') ? teamSlot(get('slot')) || get('slot').trim() : teamSlot(get('day') + ' ' + get('time'))) : teamSlot(all);
    const gym = head >= 0 ? get('gym').trim() || teamGym(get('slot')) : teamGym(all);
    if (head >= 0 && !get('slot') && !get('day') && !get('time')) slot = teamSlot(all);
    let name = nameCell.trim();
    if (!name) name = autoName(category, gender);
    if (!name && !category) return;
    const where = [slot, gym].filter(Boolean).join(', ');
    const key = strip(name) + '|' + category + '|' + gender;
    const prev = out.find((x) => x.key === key);
    if (prev) { if (where && !prev.slots.split(' ; ').includes(where)) prev.slots = [prev.slots, where].filter(Boolean).join(' ; '); return; }
    out.push({ key, name, category, gender, slots: where });
  });
  return out.map(({ key, ...x }) => x);
}
// Cases douteuses (en orange) : catégorie inconnue, genre absent, créneau absent
export function teamDoubts(t, sport) {
  const d = new Set();
  if (!t.category || !(sport ? catsOf(sport) : CATS).includes(t.category)) d.add('category');
  if (!t.gender) d.add('gender');
  if (!t.slots) d.add('slots');
  return d;
}

