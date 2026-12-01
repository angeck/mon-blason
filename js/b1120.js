// mypocketclub · maquette 1.12.0 (Gaël, 2 décembre 2026, 0 h 24 ; chantier claude/70) : scores et classements.
//   Page de l'équipe (onglet Équipe et vitrine) : bloc « Classement » de la poule et derniers résultats officiels (js/vitrine_render.js).
//   Onglet Club : la place de chaque équipe dans sa poule (« 2e sur 6 »).
//   Accueil : carte « Résultats » avec « Mes équipes » / « Tout le club » (idée de Gaël : faire groupe, le collectif).
//   MAQUETTE : les classements viennent de données inventées (window.__STAND) ; la vraie source (FFVolley, FFBB) n'est pas branchée.
import { S, esc, hooks, render, ACTIONS, store, myTeamIds, follows, team, teamName } from './core.js';

const arr = (x) => (Array.isArray(x) ? x : []);
hooks.standings = () => S.standings || window.__STAND || {};
const ord = (n) => (n === 1 ? '1er' : n + 'e');
const myRow = (st) => arr(st?.rows).find((x) => x.me);
hooks.rankOf = (tid) => { const st = hooks.standings()[tid], me = myRow(st); return me ? `${ord(me.r)} sur ${arr(st.rows).length}` : ''; };

// dernier résultat de chaque équipe : officiel (fédération) s'il y en a, sinon le score saisi par le coach
function lastOf(tid) {
  const st = hooks.standings()[tid], r = arr(st?.results)[0];
  if (r) { const us = r.me === 'home' ? r.sh : r.sa, them = r.me === 'home' ? r.sa : r.sh, opp = r.me === 'home' ? r.away : r.home;
    return { at: r.at, known: [r.at, st.at].sort().pop(), us, them, opp, home: r.me === 'home', sets: r.sets || '', k: us > them ? 'v' : us < them ? 'd' : 'n' }; }
  const e = S.events.filter((x) => (x.team_ids || []).includes(tid) && x.scores?.length).sort((a, b) => b.starts_at.localeCompare(a.starts_at))[0];
  if (!e) return null;
  const l = e.scores[0], us = +l.us, them = +l.them;
  return { at: e.starts_at, known: e.score_at || e.starts_at, us, them, opp: l.opponent || e.opponents || '', home: e.at_home !== false, sets: '', k: us > them ? 'v' : us < them ? 'd' : 'n' };
}
const VERD = { v: 'Victoire', d: 'Défaite', n: 'Nul' };
const day = (iso) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });

hooks.homeResults = () => {
  const mine = [...new Set([...myTeamIds(), ...S.follows])].filter((t) => team(t));
  const all = (S.teams || []).filter((t) => t.state === 'Visible' && !t.deleted_at).map((t) => t.id);
  const key = 'pc_resscope_' + S.clubId;
  let scope = store.get(key) || (mine.length ? 'mine' : 'club');
  if (!mine.length) scope = 'club';
  const ids = scope === 'mine' ? mine : all;
  // Gaël, 2 décembre 0 h 35 : comme l'ancien encart « Résultat », 36 h après que le résultat est connu, ou jusqu'à ce qu'on le touche
  const seenKey = (tid, r) => 'pc_res_' + tid + '_' + r.at;
  const rows = ids.map((tid) => ({ tid, r: lastOf(tid) })).filter((x) => x.r && Date.now() - new Date(x.r.known).getTime() < 36 * 3600e3 && !store.get(seenKey(x.tid, x.r)))
    .sort((a, b) => b.r.at.localeCompare(a.r.at));
  const anyClub = all.some((tid) => { const r = lastOf(tid); return r && Date.now() - new Date(r.known).getTime() < 36 * 3600e3 && !store.get(seenKey(tid, r)); });
  if (!rows.length && !anyClub) return '';
  const v = rows.filter((x) => x.r.k === 'v').length;
  const chips = mine.length ? `<div class="chips" style="margin:0"><button class="chip" data-act="resscope" data-v="mine" aria-pressed="${scope === 'mine'}">${mine.length > 1 ? 'Mes équipes' : 'Mon équipe'}</button><button class="chip" data-act="resscope" data-v="club" aria-pressed="${scope === 'club'}">Tout le club</button></div>` : '';
  const sum = scope === 'club' && rows.length > 1 ? `<p class="note" style="margin:0 0 2px">Ce week-end au club : <b>${v} victoire${v > 1 ? 's' : ''}</b> sur ${rows.length} match${rows.length > 1 ? 's' : ''}</p>` : '';
  return `<div class="sec"><h2>Résultats</h2></div>${chips}${sum}<div class="card"><div class="list">${rows.length ? rows.map(({ tid, r }) => `<button class="row hres" data-act="resseen" data-id="${tid}" data-k="${esc(seenKey(tid, r))}">
    <span class="hrk res-k-${r.k}">${r.k === 'v' ? 'V' : r.k === 'd' ? 'D' : 'N'}</span>
    <span class="g">${esc(teamName(tid))} · ${VERD[r.k]} ${r.us} – ${r.them}<small>${r.opp ? `${r.home ? 'Contre' : 'Chez'} ${esc(r.opp)} · ` : ''}${esc(day(r.at))}${hooks.rankOf(tid) ? ' · ' + hooks.rankOf(tid) : ''}${r.sets ? '<br>' + esc(r.sets) : ''}</small></span><span class="chev"></span></button>`).join('')
    : `<p class="empty">Pas de nouveau résultat pour ${mine.length > 1 ? 'tes équipes' : 'ton équipe'}.</p>`}</div></div>`;
};
// toucher un résultat : il est vu (il quitte l'Accueil) et la page de l'équipe s'ouvre
ACTIONS.resseen = (el, d) => { store.set(d.k, '1'); ACTIONS.clubteam(el, d); };
ACTIONS.resscope = (el, d) => { store.set('pc_resscope_' + S.clubId, d.v); render(true); };
