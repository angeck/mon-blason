// mypocketclub · bêta 1.9.0 : blocs de la vitrine (partagés par la page publique js/vitrine.js et l'application js/b190.js)
export const BLOCKS = [
  ['presentation', 'Présentation'], ['planning', 'Calendrier des entraînements et équipes'], ['matchs', 'À venir au club (rendez-vous publics, matchs à domicile)'], ['resultats', 'Résultats (membres seulement)'],
  ['gymnases', 'Gymnases'], ['inscrire', 'S’inscrire'], ['cherche', 'On cherche'], ['palmares', 'Palmarès'], ['partenaires', 'Nos partenaires'],
  ['liens', 'Liens et réseaux'], ['rejoindre', 'Nous rejoindre'],
];
const LABEL = Object.fromEntries(BLOCKS);
export const blockLabel = (k) => LABEL[k];
const DEF = BLOCKS.map(([k]) => k);
// bêta 2.9.0 · n° 352 (Gaël, 7 décembre) : avec un rendez-vous public à venir, « À venir au club » passe juste avant le calendrier
// des entraînements, mais seulement dans l'ordre par défaut : l'ordre rangé à la main par le club reste prioritaire.
export const defaultOrder = (pub) => { if (!pub) return DEF.slice(); const o = DEF.filter((k) => k !== 'matchs'); o.splice(o.indexOf('planning'), 0, 'matchs'); return o; };
const stored = (layout) => (Array.isArray(layout?.order) ? layout.order : []).filter((k) => LABEL[k]);
// rangé à la main = un ordre enregistré différent de l'ordre par défaut (un ordre égal à l'ancien défaut, enregistré en cachant un bloc, ne compte pas)
export const isManual = (layout) => { const o = stored(layout); if (!o.length) return false; const d = DEF.filter((k) => o.includes(k)); return o.some((k, i) => k !== d[i]); };
export function orderOf(layout, pub) {
  return [...new Set([...(isManual(layout) ? stored(layout) : []), ...defaultOrder(pub)])];
}
export const sameAsDefault = (order, pub) => { const a = defaultOrder(pub), b = DEF; const eq = (x) => order.length === x.length && order.every((k, i) => k === x[i]); return eq(a) || eq(b); };
