// mypocketclub · bêta 2.9.0 · n° 353 (idée de Gaël, « Go » le 7 décembre 2026 à 11 h 27 ; maquette validée « Parfait » à 11 h 38 :
// https://claude.ai/artifact/1bDWCkHM1jEcAuMEDLfwwN ; « oui oui » à 11 h 40) : tableau « Qui fait quoi au bureau ? ».
//   Président › Bureau (et la page Bureau du vice-président) : bouton « Qui fait quoi ? » à côté de « Nommer, retirer, accès en plus ».
//   La page, en lecture seule, dans l'espace : une ligne par fonction, 8 colonnes (Argent, Secrétariat, Licences, Équipes,
//   Rendez-vous, Annonces, Vitrine, Bureau). Le tableau est tiré des mêmes règles que les droits (FONCTION_AREAS = table
//   fonction_areas de la base, plus les règles propres au président et au vice-président), jamais d'une liste à part.
//   Il remplace le dépliant « Ce que donne chaque fonction » (rightsNote).
import { S, esc, hooks, ACTIONS, render, name, fl, FONCTIONS } from './core.js';
import { icon } from './ui.js';
import { FONCTION_AREAS } from './vie.js';

const COLS = [['argent', 'Argent'], ['secretariat', 'Secrétariat'], ['licences', 'Licences'], ['equipes', 'Équipes'], ['rdv', 'Rendez-vous'], ['annonces', 'Annonces'], ['vitrine', 'Vitrine'], ['bureau', 'Bureau']];
// ce que chaque colonne lit dans les rubriques d'une fonction
const AREA_OF = { argent: 'tresorerie', secretariat: 'secretariat', equipes: 'technique', rdv: 'evenements', annonces: 'communication', vitrine: 'vitrine' };
// une précision courte sous certaines fonctions (le détail des droits reste dans les règles)
const DETAIL = {
  'Président': 'Tout. Seul à nommer le bureau, à mettre la vitrine en ligne et à supprimer le club.',
  'Vice-président': 'Comme le président, sauf la vitrine ; voit le bureau sans nommer.',
  'Correspondant rencontres': 'Matchs, plateaux, tournois, convocations.',
  'Responsable événements': 'Événements du club, bénévoles.',
  'Responsable vitrine': 'Textes, blocs, saison ; pas la mise en ligne ni l’adresse.',
  'Gestionnaire de l\'appli': 'Fait vivre l’appli : ni argent, ni licences, ni bureau.',
  'Responsable sponsoring': 'Pas d’espace pour l’instant.',
  'Membre du bureau': 'Seulement les accès que tu ouvres en plus.',
};

// ✓ tout · « part » en partie · « read » lecture · '' rien
export function cell(f, col) {
  if (f === 'Président') return 'all';
  const a = FONCTION_AREAS[f] || [];
  if (col === 'bureau') return f === 'Vice-président' ? 'read' : '';
  if (col === 'licences') return a.includes('secretariat') || f === 'Correspondant licences' ? 'all' : '';
  if (col === 'vitrine') return a.includes('vitrine') ? 'part' : ''; // la mise en ligne et l'adresse restent au président
  return a.includes(AREA_OF[col]) ? 'all' : '';
}
const ORDER = ['Vice-président', 'Trésorier', 'Trésorier adjoint', 'Secrétaire', 'Secrétaire adjoint', 'Correspondant licences', 'Directeur technique', 'Correspondant rencontres', 'Responsable événements', 'Chargé de communication', 'Responsable vitrine', 'Gestionnaire de l\'appli', 'Responsable sponsoring', 'Membre du bureau'];
// l'ordre de la maquette ; une fonction ajoutée plus tard à FONCTIONS vient avant « Membre du bureau »
export const ROWS = () => { const o = ORDER.filter((f) => FONCTIONS.includes(f)), extra = FONCTIONS.filter((f) => !o.includes(f)); return ['Président', ...o.slice(0, -1), ...extra, ...o.slice(-1)]; };

const holders = (f) => {
  const ms = (S.members || []).filter((m) => m.status === 'active' && (f === 'Président' ? m.role === 'president' : m.role === 'bureau' && (m.fonction || 'Membre du bureau') === f));
  return [...new Set(ms.map((m) => m.user_id))].map(name);
};
const EYE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const mark = (v) => (v === 'all' ? `<span class="qf ok" title="peut tout faire">${icon('check', 14, 'currentColor', 3)}<span class="sr">tout</span></span>`
  : v === 'part' ? '<span class="qf part" title="une partie seulement"><span class="lg">en partie</span><span class="sm" aria-hidden="true">½</span><span class="sr">en partie</span></span>'
    : v === 'read' ? `<span class="qf read" title="voit sans changer"><span class="lg">lecture</span><span class="sm" aria-hidden="true">${EYE}</span><span class="sr">lecture</span></span>`
      : '<span class="qf no" title="pas d’accès">—<span class="sr">pas d’accès</span></span>');

function page() {
  const open = S.qfOpen || (S.qfOpen = {});
  const rows = ROWS().map((f) => {
    const hs = holders(f), who = hs.length ? hs.join(', ') : 'Personne', det = DETAIL[f] || '';
    return `<tr${open[f] ? ' class="open"' : ''}><th scope="row"><button type="button" class="qfn" data-act="qfrow" data-v="${esc(f)}" aria-expanded="${!!open[f]}"><b>${esc(fl(f))}</b><small>${esc(who)}${det ? `<span class="qfd"> · ${esc(det)}</span>` : ''}</small></button></th>${COLS.map(([k]) => `<td>${mark(cell(f, k))}</td>`).join('')}</tr>`;
  }).join('');
  return `<div class="dash qfp" data-pro="1" data-qf="1">
    <button class="btn small qfback" data-act="qfclose">${icon('back', 16)}Bureau</button>
    <h2 class="qft">Qui fait quoi au bureau ?</h2>
    <p class="note">Ce que chaque fonction ouvre dans l’appli. Les droits s’additionnent quand une personne a plusieurs fonctions. Tout le monde garde la partie Commun (agenda, messages, équipe). ${hooks.vpMode && hooks.vpMode() ? 'Le président peut ouvrir un accès en plus à quelqu’un.' : 'Tu peux ouvrir un accès en plus à quelqu’un dans « Nommer, retirer, accès en plus ».'}</p>
    <div class="qfleg">${mark('all')} <span>peut tout faire</span> ${mark('part')} <span>une partie seulement</span> ${mark('read')} <span>voit sans changer</span> <span class="qf no">—</span> <span>pas d’accès</span></div>
    <p class="note qftel">Touche une fonction pour lire le détail.</p>
    <div class="card qfwrap"><table class="qftab"><caption class="sr">Ce que chaque fonction du bureau ouvre dans l’appli</caption><thead><tr><th scope="col">Fonction</th>${COLS.map(([, l]) => `<th scope="col"><span>${l}</span></th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
    <p class="note">Ce tableau est lu dans les mêmes règles que les droits de l’appli : il dit toujours vrai.</p></div>`;
}

// ---------- branchements dans l'onglet Bureau (président et vice-président) ----------
const BTN = `<button class="btn small" data-act="qfopen">${icon('team', 18)}Qui fait quoi ?</button>`;
const presBureau = hooks.presBureau;
hooks.presBureau = (qui = '', ro = false) => {
  if (S.qfShow) return page();
  const h = presBureau(qui, ro);
  if (!ro) return h.replace(/(Nommer, retirer, accès en plus<\/button>)/, '$1' + BTN);
  return h.replace('</p><div class="fgrid">', `</p><div class="bhead">${BTN}</div><div class="fgrid">`);
};
const membersBlock = hooks.membersBlock;
hooks.membersBlock = () => (S.qfShow ? '' : membersBlock ? membersBlock() : '');

const ptab = ACTIONS.ptab;
Object.assign(ACTIONS, {
  ptab: (el, d) => { S.qfShow = false; return ptab(el, d); },
  qfopen: (el) => { ptab(el, { v: 'bureau' }); S.qfShow = true; window.scrollTo(0, 0); render(true); },
  qfclose: () => { S.qfShow = false; window.scrollTo(0, 0); render(true); },
  qfrow: (el, d) => { const o = S.qfOpen || (S.qfOpen = {}); o[d.v] = !o[d.v]; render(true); },
});
