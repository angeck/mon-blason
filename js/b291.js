// bêta 2.9.1 · n° 354 (Gaël, 7 décembre, 12 h 55 à 13 h 01 : « si le président n'est pas le coach de l'équipe ça devrait
// apparaître directement dans président » ; « Ok pour coder maintenant ») :
// une équipe touchée dans une liste du bureau s'ouvre DANS l'espace d'où l'on vient, sans passer par la page du coach :
//   - Président et vice-président : onglet « Équipes » (et tuiles d'équipes de la Vue d'ensemble) ;
//   - Directeur technique et gestionnaire de l'appli (et le président qui ouvre leur page) : onglet « Équipes » de la fonction.
// En tête : « ‹ Toutes les équipes », le nom de l'équipe, puis ses onglets Effectif · Réglages · Stats · Rendez-vous
// (ouverture sur Effectif). Effectif : créneaux, « Nommer un coach », « Ajouter des joueurs », coachs et joueurs.
// Réglages : nom, catégorie, créneaux, contact, entente, état. Stats : présence de l'équipe. Rendez-vous : « Nouveau rendez-vous » et la liste.
// Depuis le rôle Coach, rien ne change (page du coach, ouverte sur « Planifier »).
import { S, ACTIONS, hooks, render, esc, team } from './core.js';
import { icon } from './ui.js';
import { teamPage } from './equipe.js';
import { planifierBody, presK } from './v310.js';
import { statsPage, loadStats } from './coach.js';

const TABS = [['effectif', 'Effectif'], ['reglages', 'Réglages'], ['stats', 'Stats'], ['rdv', 'Rendez-vous']];
// bêta 2.9.2 · page Rencontres (« Pages des équipes ») : les rendez-vous d'abord, l'effectif en lecture
const TABS_RENC = [['rdv', 'Rendez-vous'], ['effectif', 'Effectif']];
const tabsOf = (q) => (q.ftab === 'renc' ? TABS_RENC : TABS);
const FN_EQ = 'equipes'; // onglet « Équipes » des pages Technique et Gestionnaire (js/v44.js)

// D'où vient le toucher ? 'pres' (espace Président ou Vice-président), la clé d'une page de fonction ('f:…' ou 'v:…'), sinon null
function ctxOf() {
  const v = S.view || {};
  const ft = document.querySelector('main [data-act=ftab][aria-current=page], [data-act=ftab][aria-current=page]');
  if (ft && ['espace', 'fview', 'rub'].includes(v.type)) {
    if (ft.dataset.v === FN_EQ || ft.dataset.v === 'renc') return ft.dataset.k;
    // l'Aperçu de la Technique (tableau des équipes) : l'équipe s'ouvre dans l'onglet Équipes de la même page
    if (ft.dataset.v === 'ap_technique' && document.querySelector(`[data-act=ftab][data-k="${CSS.escape(ft.dataset.k)}"][data-v=${FN_EQ}]`)) { S.ftabs = S.ftabs || {}; S.ftabs[ft.dataset.k] = FN_EQ; return ft.dataset.k; }
    return null;
  }
  if (v.type === 'espace' && S.casq === presK()) return 'pres';
  return null;
}
// Stats : chargées une fois à l'ouverture de l'onglet (hors du dessin de la page)
function statsLoad(tid) {
  S.st = { team: tid, period: S.st?.team === tid ? S.st.period || 'saison' : 'saison', all: true };
  S.cload = true;
  setTimeout(async () => { try { await loadStats(); } finally { S.cload = false; render(true); } }, 0);
}

function page(q) {
  const t = team(q.id);
  if (!t || t.deleted_at) { S.peq = null; return ''; }
  const nav = `<div class="chips peqtabs" role="tablist" aria-label="Onglets de l’équipe ${esc(t.name)}">${tabsOf(q).map(([k, l]) => `<button class="chip" role="tab" data-act="peqtab" data-v="${k}" aria-pressed="${q.tab === k}" aria-selected="${q.tab === k}">${l}</button>`).join('')}</div>`;
  const sub = [t.category && t.category !== t.name ? t.category : '', t.state === 'Fantôme' ? 'en préparation' : t.state === 'Archivée' ? 'archivée' : ''].filter(Boolean).join(' · ');
  let body;
  if (q.tab === 'reglages') body = teamPage(q.id, { part: 'reglages', inline: true });
  else if (q.tab === 'stats') { if (S.st?.team !== q.id || !S.st?.all) statsLoad(q.id); body = `<div class="peqstats">${statsPage()}</div>`; }
  else if (q.tab === 'rdv') body = planifierBody(q.id);
  else body = teamPage(q.id, { part: 'effectif', inline: true });
  return `<div class="peq stack" data-peq="${esc(q.id)}"><button class="btn ghost small peqback" data-act="peqclose">${icon('back', 16)}Toutes les équipes</button>
    <div class="peqhead"><h2 class="h2" style="margin:0">${esc(t.name)}</h2>${sub ? `<span class="det">${esc(sub)}</span>` : ''}</div>${nav}<div class="stack">${body}</div></div>`;
}

// Espace Président et Vice-président : onglet « Équipes »
const presEquipes0 = hooks.presEquipes;
hooks.presEquipes = (...a) => (S.peq && S.peq.ctx === 'pres' && team(S.peq.id) ? `<div class="dash" data-pro="1">${page(S.peq)}</div>` : presEquipes0(...a));

// Pages Technique et Gestionnaire de l'appli : onglet « Équipes » ; page Rencontres : « Pages des équipes » (bêta 2.9.2)
const fnSpace0 = hooks.fnSpace;
hooks.fnSpace = (f, mine) => {
  const o = fnSpace0(f, mine);
  const key = (mine ? 'f:' : 'v:') + f;
  if (o && S.peq && S.peq.ctx === key && (S.ftabs || {})[key] === S.peq.ftab && team(S.peq.id)) o.body = page(S.peq) + '<span data-pro="1" hidden></span>';
  return o;
};

const tsopen0 = ACTIONS.tsopen;
const ptab0 = ACTIONS.ptab, ftab0 = ACTIONS.ftab, stteam0 = ACTIONS.stteam, stper0 = ACTIONS.stper;
const top = () => { try { window.scrollTo({ top: 0 }); } catch { /* rien */ } };
Object.assign(ACTIONS, {
  tsopen: (el, d) => {
    const ctx = ctxOf();
    if (!ctx || !team(d.id)) { S.peq = null; return tsopen0(el, d); }
    if (ctx === 'pres') S.ptab = 'equipes'; // une tuile d'équipe de la Vue d'ensemble ouvre l'équipe dans l'onglet Équipes
    const ftab = ctx === 'pres' ? null : (S.ftabs || {})[ctx] || FN_EQ;
    S.peq = { ctx, ftab, id: d.id, tab: ftab === 'renc' ? 'rdv' : 'effectif' }; S.sel = null; S.tsp = null;
    render(); top();
  },
  peqtab: (el, d) => { if (!S.peq) return; S.peq.tab = d.v; S.sel = null; render(); },
  peqclose: () => { S.peq = null; S.sel = null; render(); top(); },
  ptab: (el, d) => { S.peq = null; return ptab0(el, d); },
  ftab: (el, d) => { S.peq = null; return ftab0 ? ftab0(el, d) : undefined; },
  // Stats d'une équipe ouverte ici : la période change sur place (sans quitter l'espace)
  stper: async (el, d) => { if (S.peq?.tab === 'stats' && S.st) { S.st.period = d.v; S.st.team = S.peq.id; S.cload = true; render(true); try { await loadStats(); } finally { S.cload = false; render(true); } return; } return stper0(el, d); },
  stteam: (el, d) => { if (S.peq?.tab === 'stats') return; return stteam0(el, d); },
});
// Changer de rôle ou d'écran principal referme l'équipe ouverte
hooks.peqReset = () => { S.peq = null; };
