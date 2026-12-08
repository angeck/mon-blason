// mypocketclub · bêta 2.9.7 · n° 357 (Gaël, 8 décembre 2026, 9 h 07 : « Ok pour les 7 points ») : réactions.
//   Six smileys seulement (👍 💪 😭 ❤️ 🤞 👏), un par personne et par rendez-vous : un autre le remplace, le même le retire.
//   Sur un rendez-vous « Événement » ou « AG », et sur un match, un plateau ou un tournoi dont le score est mis ;
//   jamais sur un entraînement, une réunion, un rendez-vous annulé, ni sur la vitrine publique.
//   Toujours groupés par smiley (seuls ceux qui ont au moins une réaction) ; sa propre réaction est surlignée ;
//   jamais les noms ; aucune notification. Page du rendez-vous et encart « Résultats » de l'Accueil.
//   Base : event_reactions, event_reactions_read (nombres), event_react (beta_2_9_7.sql).
import { S, sb, esc, hooks, render, ACTIONS, toast } from './core.js';

export const RX = ['👍', '💪', '😭', '❤️', '🤞', '👏'];
const NAMES = { '👍': 'pouce levé', '💪': 'force', '😭': 'larmes', '❤️': 'cœur', '🤞': 'doigts croisés', '👏': 'bravo' };
const MATCHS = ['Match', 'Plateau', 'Tournoi'];
// mêmes règles que la base (event_reactable)
export const reactable = (e) => !!e && !e.cancelled && (['Événement', 'AG'].includes(e.type) || (MATCHS.includes(e.type) && Array.isArray(e.scores) && e.scores.length > 0));
hooks.reactable = reactable;

// ---------- données : une lecture par chargement du club ----------
S.rx = S.rx || {};
const fromRows = (rows) => {
  const out = {};
  for (const x of Array.isArray(rows) ? rows : []) {
    if (!x || !x.event_id || !RX.includes(x.emoji)) continue;
    const o = out[x.event_id] || (out[x.event_id] = { n: {}, mine: null });
    o.n[x.emoji] = +x.n || 0; if (x.mine) o.mine = x.emoji;
  }
  return out;
};
export async function loadB297() {
  if (!S.clubId) { S.rx = {}; return; }
  const ids = (S.events || []).filter(reactable).sort((a, b) => String(b.starts_at).localeCompare(String(a.starts_at))).slice(0, 500).map((e) => e.id);
  if (!ids.length) { S.rx = {}; return; }
  let r; try { r = await sb.rpc('event_reactions_read', { p_ids: ids }); } catch (e) { r = { data: [] }; }
  S.rx = fromRows(r && r.data);
}
hooks.loadB297 = loadB297;

// ---------- la barre : nombres groupés, puis « Réagir » qui ouvre les six smileys ----------
function bar(e, small) {
  if (!reactable(e)) return '';
  const st = S.rx[e.id] || { n: {}, mine: null }, open = S.rxOpen === e.id;
  const got = RX.filter((k) => (st.n[k] || 0) > 0);
  const chip = (k, withN) => `<button class="chip rxc${small ? ' sm' : ''}" data-act="rxset" data-id="${esc(e.id)}" data-v="${k}" aria-pressed="${st.mine === k}" aria-label="${esc(NAMES[k])}${withN ? ' : ' + st.n[k] : ''}${st.mine === k ? ', ta réaction (toucher pour la retirer)' : ''}"><span aria-hidden="true">${k}</span>${withN ? `<b>${st.n[k]}</b>` : ''}</button>`;
  const counts = got.map((k) => chip(k, true)).join('');
  const add = `<button class="chip rxc rxadd${small ? ' sm' : ''}" data-act="rxopen" data-id="${esc(e.id)}" aria-expanded="${open}" aria-label="${open ? 'Fermer les réactions' : 'Réagir'}">${open ? '×' : `<span aria-hidden="true">☺</span>${got.length ? '' : '<span>Réagir</span>'}`}</button>`;
  const pick = open ? `<div class="rxpick" role="group" aria-label="Choisir une réaction">${RX.map((k) => chip(k, false)).join('')}</div>` : '';
  return `<div class="rxbar${small ? ' sm' : ''}" data-rx="${esc(e.id)}">${counts}${add}${pick}</div>`;
}
hooks.rxBar = bar;

// page du rendez-vous : sous la carte « Tu viens ? » pour un événement, sous le score pour un match
hooks.evReact = (e, where) => {
  if (!reactable(e)) return '';
  const isMatch = MATCHS.includes(e.type);
  if ((where === 'score') !== isMatch) return '';
  return `<div class="card flat rxcard"><div class="kick">Réactions</div>${bar(e, false)}</div>`;
};

// ---------- actions ----------
ACTIONS.rxopen = (el, d) => { S.rxOpen = S.rxOpen === d.id ? null : d.id; render(true); };
ACTIONS.rxset = async (el, d) => {
  const e = (S.events || []).find((x) => x.id === d.id); if (!reactable(e) || !RX.includes(d.v)) return;
  if (!navigator.onLine) { toast('Hors connexion : réessaie quand le réseau revient.'); return; }
  const before = S.rx[e.id] ? { n: { ...S.rx[e.id].n }, mine: S.rx[e.id].mine } : { n: {}, mine: null };
  const now = { n: { ...before.n }, mine: before.mine === d.v ? null : d.v };
  if (before.mine) now.n[before.mine] = Math.max(0, (now.n[before.mine] || 0) - 1);
  if (now.mine) now.n[now.mine] = (now.n[now.mine] || 0) + 1;
  S.rx[e.id] = now; S.rxOpen = null; render(true); // tout de suite à l'écran, la base confirme ensuite
  let r; try { r = await sb.rpc('event_react', { p_event: e.id, p_emoji: now.mine }); } catch (x) { r = { error: x }; }
  if (r && r.error) { S.rx[e.id] = before; render(true); toast(String(r.error.message || 'Réaction impossible').replace(/^[A-Za-z0-9_]+: /, '')); return; }
  if (r && Array.isArray(r.data)) { S.rx[e.id] = fromRows(r.data)[e.id] || { n: {}, mine: null }; render(true); }
};
