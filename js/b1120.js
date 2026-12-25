// mypocketclub · bêta 1.12.0 (Gaël, 2 décembre 2026 ; chantier claude/70) : scores et classements des fédérations.
//   Page de l'équipe (onglet Équipe et vitrine) : classement de la poule et derniers résultats (js/vitrine_render.js).
//   Onglet Club : place de chaque équipe dans sa poule ; derniers résultats de toutes les équipes.
//   Accueil : carte « Résultats » : « Mon équipe » / « Mes équipes » / « Tout le club » ; un résultat reste 36 h, ou jusqu'à ce qu'on le touche.
//   Admin › À traiter › Classements : basket par captures d'écran lues par l'IA (fonction « lire-classement ») et vérifiées ;
//   volley : adresse de la page de la poule FFVolley, lue chaque nuit par la base.
import { S, sb, esc, hooks, render, ACTIONS, store, myTeamIds, team, teamName, run, toast, moduleOn } from './core.js';
import { header } from './ui.js';
import { V37_TOP } from './v37.js';

const arr = (x) => (Array.isArray(x) ? x : []);
// les classements arrivent avec la vitrine du club (vitrine_member), une seule lecture pour l'Accueil, le Club et l'Équipe
hooks.standings = () => { if (!moduleOn('classement')) return {}; const d = hooks.vitData ? hooks.vitData() : null; return (d && d.standings) || {}; };
const ord = (n) => (n === 1 ? '1er' : n + 'e');
hooks.rankOf = (tid) => { const st = hooks.standings()[tid], me = arr(st?.rows).find((x) => x.me); return me ? `${ord(me.r)} sur ${arr(st.rows).length}` : ''; };

// ---------- Accueil : carte « Résultats » ----------
const VERD = { v: 'Victoire', d: 'Défaite', n: 'Nul' };
const kOf = (us, them) => (us > them ? 'v' : us < them ? 'd' : 'n');
function lastOf(tid) {
  const st = hooks.standings()[tid], r = arr(st?.results).find((x) => x.me);
  if (r) { const us = r.me === 'home' ? r.sh : r.sa, them = r.me === 'home' ? r.sa : r.sh;
    // bêta 2.9.7 · n° 357 : le match de l'agenda du même jour (score recopié), pour les réactions
    const dd = (x) => new Date(x).toDateString(), ev = [...S.events, ...(S.agClub || [])].find((x) => (x.team_ids || []).includes(tid) && x.scores?.length && dd(x.starts_at) === dd(r.at)); // 2.9.9 : aussi les matchs des autres équipes
    return { at: r.at, known: r.added_at || st.at || r.at, us, them, opp: r.me === 'home' ? r.away : r.home, home: r.me === 'home', sets: r.sets || '', k: kOf(us, them), ev }; }
  // sinon : le score saisi par le coach (n° 77)
  const seen = new Set(S.events.map((x) => x.id)); // 2.9.9 : aussi les matchs des autres équipes du club (club_matches)
  const e = [...S.events, ...(S.agClub || []).filter((x) => !seen.has(x.id))].filter((x) => (x.team_ids || []).includes(tid) && x.scores?.length).sort((a, b) => b.starts_at.localeCompare(a.starts_at))[0];
  if (!e) return null;
  // bêta 1.17.0 : un plateau ou un tournoi (plusieurs rencontres) : le bilan, comme l'ancien encart (« 2 victoires, 1 défaite ») ;
  // un match de volley saisi par le coach : ses sets (ils manquaient depuis la 1.12.0)
  if (e.scores.length > 1) {
    const L = e.scores, w = L.filter((x) => +x.us > +x.them).length, lo = L.filter((x) => +x.us < +x.them).length, d = L.length - w - lo;
    const pl = (n, a) => n + ' ' + a + (n > 1 ? 's' : '');
    return { ev: e, at: e.starts_at, known: e.score_at || e.starts_at, multi: [e.type, [pl(w, 'victoire'), pl(lo, 'défaite'), d ? pl(d, 'nul') : ''].filter(Boolean).join(', ')].join(' · '), opp: '', home: e.at_home !== false, sets: '', k: w > lo ? 'v' : lo > w ? 'd' : 'n' };
  }
  const l = e.scores[0], us = +l.us, them = +l.them;
  const sets = Array.isArray(l.sets) ? l.sets.filter((x) => Array.isArray(x) && x.length === 2).map((x) => x[0] + '-' + x[1]).join(' · ') : '';
  return { ev: e, at: e.starts_at, known: e.score_at || e.starts_at, us, them, opp: l.opponent || e.opponents || '', home: e.at_home !== false, sets, k: kOf(us, them) };
}
const day = (iso) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
const seenKey = (tid, r) => 'pc_res_' + tid + '_' + String(r.at).slice(0, 16);
const fresh = (tid, r) => r && Date.now() - new Date(r.known).getTime() < 36 * 3600e3 && !store.get(seenKey(tid, r));

hooks.homeResults = () => {
  const mine = [...new Set([...myTeamIds(), ...S.follows])].filter((t) => team(t));
  const all = (S.teams || []).filter((t) => t.state === 'Visible' && !t.deleted_at).map((t) => t.id);
  let scope = store.get('pc_resscope_' + S.clubId) || (mine.length ? 'mine' : 'club');
  if (!mine.length) scope = 'club';
  const pick = (ids) => ids.map((tid) => ({ tid, r: lastOf(tid) })).filter((x) => fresh(x.tid, x.r)).sort((a, b) => String(b.r.at).localeCompare(String(a.r.at)));
  const rows = pick(scope === 'mine' ? mine : all);
  if (!rows.length && !pick(all).length) return '';
  const v = rows.filter((x) => x.r.k === 'v').length;
  const chips = mine.length ? `<div class="chips" style="margin:0"><button class="chip" data-act="resscope" data-v="mine" aria-pressed="${scope === 'mine'}">${mine.length > 1 ? 'Mes équipes' : 'Mon équipe'}</button><button class="chip" data-act="resscope" data-v="club" aria-pressed="${scope === 'club'}">Tout le club</button></div>` : '';
  const sum = scope === 'club' && rows.length > 1 ? `<p class="note" style="margin:0 0 2px">Ce week-end au club : <b>${v} victoire${v > 1 ? 's' : ''}</b> sur ${rows.length} match${rows.length > 1 ? 's' : ''}</p>` : '';
  return `<div class="sec"><h2>Résultats</h2></div>${chips}${sum}<div class="card"><div class="list">${rows.length ? rows.map(({ tid, r }) => `<button class="row hres" data-act="resseen" data-id="${tid}" data-k="${esc(seenKey(tid, r))}">
    <span class="hrk res-k-${r.k}" aria-hidden="true">${r.k === 'v' ? 'V' : r.k === 'd' ? 'D' : 'N'}</span>
    <span class="g">${esc(teamName(tid))} · ${r.multi ? esc(r.multi) : `${VERD[r.k]} ${r.us} – ${r.them}`}<small>${r.opp ? `${r.home ? 'Contre' : 'Chez'} ${esc(r.opp)} · ` : ''}${esc(day(r.at))}${hooks.rankOf(tid) ? ' · ' + hooks.rankOf(tid) : ''}${r.sets ? '<br>' + esc(r.sets) : ''}</small></span><span class="chev"></span></button>${r.ev && hooks.rxBar ? hooks.rxBar(r.ev, true) : ''}`).join('')
    : `<p class="empty">Pas de nouveau résultat pour ${mine.length > 1 ? 'tes équipes' : 'ton équipe'}.</p>`}</div></div>`;
};
// toucher un résultat : il est vu (il quitte l'Accueil) et la page de l'équipe s'ouvre
ACTIONS.resseen = (el, d) => { store.set(d.k, '1'); ACTIONS.clubteam(el, d); };
ACTIONS.resscope = (el, d) => { store.set('pc_resscope_' + S.clubId, d.v); render(true); };

// ---------- Admin › Classements ----------
const STOP = new Set(['CLUB', 'CLUBS', 'VOLLEY', 'BALL', 'VB', 'VBC', 'BASKET', 'BASKETBALL', 'BC', 'BB', 'AS', 'US', 'ES', 'CS', 'SC', 'CO', 'AC', 'FC', 'SPORT', 'SPORTS', 'SPORTIVE', 'SPORTIF',
  'ASSOCIATION', 'AMICALE', 'ENTENTE', 'UNION', 'OLYMPIQUE', 'DE', 'DU', 'DES', 'LA', 'LE', 'LES', 'ET', 'EN', 'SUR', 'SOUS', 'OMNISPORTS', 'OMNISPORT', 'SECTION']);
export const norm = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
const toks = (t) => norm(t).split(' ').filter((w) => w.length > 1 && !STOP.has(w) && !/^\d{2}$/.test(w));
export const same = (a, b) => { const x = norm(a), y = norm(b); return !!x && !!y && (x === y || (Math.min(x.length, y.length) >= 8 && (x.startsWith(y + ' ') || y.startsWith(x + ' ')))); };
// mêmes contrôles que la base (standings_check) : on les montre avant d'enregistrer
export function check(sport, rows) {
  if (rows.length < 2) return 'Moins de deux équipes dans le classement.';
  let pr = 0, pp = 1e9, sg = 0, sp = 0, full = true;
  for (const x of rows) {
    if (x.r < pr) return `Les rangs ne se suivent pas (${x.team}).`;
    if (x.pts > pp) return `Les points ne descendent pas avec le rang (${x.team}).`;
    pr = x.r; pp = x.pts;
    if (x.j != null && x.g != null && x.p != null) {
      if (x.j !== x.g + x.p) return `Joués ≠ gagnés + perdus pour ${x.team}.`;
      if (sport === 'basket' && x.pts > 2 * x.g + x.p) return `Trop de points pour ${x.team} (2 par victoire, 1 par défaite).`;
      sg += x.g; sp += x.p;
    } else full = false;
  }
  if (full && sg !== sp) return `Le total des victoires (${sg}) n’égale pas celui des défaites (${sp}).`;
  return '';
}
// bêta 1.12.1 · n° 326 : le classement coupe les noms (« BOISSY BASKETBA ») : on les complète avec le seul nom des matchs qui commence pareil
// (même règle que la base : standings_full) ; deux noms possibles (équipes - 1 et - 2) ou aucun : le nom reste coupé
export const full = (name, games) => {
  const n = norm(name); if (n.length < 4) return name;
  const c = [...new Set(arr(games).flatMap((m) => [m.home, m.away]).filter((x) => x && norm(x) !== n && norm(x).startsWith(n)))];
  return new Set(c.map(norm)).size === 1 ? c.sort()[0] : name;
};
export function fill(lec) { arr(lec.classement).forEach((r) => { r.team = full(r.team, lec.rencontres); }); return lec; }
// contrôle avec les matchs (même règle que la base : standings_check_me)
export function checkMe(sport, rows, games, me) {
  if (!me || !arr(games).length) return '';
  const mine = games.filter((m) => same(m.home, me) || same(m.away, me));
  if (!mine.length) return `Notre équipe (${me}) n’apparaît dans aucun match lu : vérifie le nom choisi.`;
  const w = mine.filter((m) => (same(m.home, me) ? m.sh > m.sa : m.sa > m.sh)).length, l = mine.filter((m) => (same(m.home, me) ? m.sh < m.sa : m.sa < m.sh)).length;
  const r = arr(rows).find((x) => same(x.team, me)); if (!r) return '';
  if (r.g != null && r.p != null) return w > r.g || l > r.p ? `Les matchs donnent ${w} victoire(s) et ${l} défaite(s) : plus que le classement de ${me}.` : '';
  return sport === 'basket' && r.pts < 2 * w + l ? `Les matchs donnent ${w} victoire(s) et ${l} défaite(s), donc au moins ${2 * w + l} points ; le classement en donne ${r.pts}.` : '';
}
// le club et l'équipe d'une capture : noms du classement et des matchs, catégorie, genre, numéro (« - 1 »)
export function guess(lec, list) {
  const names = [...arr(lec.classement).map((r) => r.team), ...arr(lec.rencontres).flatMap((m) => [m.home, m.away])];
  const clubs = new Map(); arr(list).filter((t) => /^Basket/.test(t.sport || 'Basket')).forEach((t) => clubs.set(t.club_id, t.club));
  let best = 0, bestClub = null, meName = '', tie = false;
  for (const [cid, cname] of clubs) {
    const ct = toks(cname); if (!ct.length) continue;
    for (const n of names) {
      const nt = new Set(toks(n)), sc = ct.filter((w) => nt.has(w)).length;
      if (sc > best) { best = sc; bestClub = cid; meName = n; tie = false; } else if (sc === best && sc > 0 && cid !== bestClub) tie = true;
    }
  }
  if (!bestClub || tie) return { team_id: '', me: '' };
  // nom le plus complet de notre équipe (le classement coupe les noms)
  const full = names.filter((n) => same(n, meName)).sort((a, b) => b.length - a.length)[0] || meName;
  const num = (/-\s*(\d)\s*$/.exec(full) || [])[1] || '';
  const cat = norm(lec.categorie || (/\bU\d{1,2}\b/.exec(norm(lec.competition)) || [])[0] || ''), g = (lec.genre || '')[0] || '';
  let ts = arr(list).filter((t) => t.club_id === bestClub);
  if (cat) { const c = ts.filter((t) => norm(t.category + ' ' + t.team).split(' ').includes(cat)); if (c.length) ts = c; }
  if (g && ts.length > 1) { const c = ts.filter((t) => !t.gender || (t.gender || '')[0] === g || norm(t.team).split(' ').some((w) => w === g || w === g + num)); if (c.length) ts = c; }
  if (num && ts.length > 1) { const c = ts.filter((t) => new RegExp(`(^|[^0-9])${num}$`).test(norm(t.team))); if (c.length) ts = c; }
  const me = (arr(lec.classement).find((r) => same(r.team, full)) || {}).team || full;
  return { team_id: ts.length === 1 ? ts[0].team_id : '', me };
}

const A = () => (S.adClass = S.adClass || { list: undefined, caps: [] });
const loadList = () => { const a = A(); a.list = null; sb.rpc('standings_admin_list').then((r) => { a.list = r.error ? [] : r.data || []; if (r.error) a.err = r.error.message; render(true); }); };
hooks.standTodo = () => { const a = A(); if (a.list === undefined) loadList(); return arr(a.list).filter((t) => t.st && ['erreur', 'a_verifier'].includes(t.st.status)).length; };
const when = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' à ' + new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ') : '');
const PILL = { ok: ['À jour', 'ok'], a_verifier: ['À vérifier', 'wait'], erreur: ['Erreur', 'ko'], vide: ['En attente', 'wait'] };
const tname = (t) => `${t.team} · ${t.club}`;

// une capture lue : aperçu, équipe trouvée (modifiable), contrôles
function capCard(c, i, list) {
  if (c.state === 'lecture') return `<div class="row static"><span class="g">${esc(c.name)}<small>Lecture par l’IA…</small></span></div>`;
  if (c.state === 'erreur') return `<div class="row static"><span class="g">${esc(c.name)}<small style="color:var(--pc-non-texte)">${esc(c.msg)}</small></span><button class="btn small ghost" data-act="capdrop" data-i="${i}">Retirer</button></div>`;
  const L = c.lecture, basket = arr(list).filter((t) => /^Basket/.test(t.sport || 'Basket'));
  const chk = L.classement.length ? check('basket', L.classement) || checkMe('basket', L.classement, L.rencontres, c.me) : '';
  const rows = L.classement.map((r) => `<tr class="${same(r.team, c.me) ? 'me' : ''}"><td>${r.r}</td><td class="tn">${esc(r.team)}</td><td><b>${r.pts}</b></td>${r.j != null ? `<td>${r.j}</td><td>${r.g ?? ''}</td><td>${r.p ?? ''}</td>` : ''}</tr>`).join('');
  const games = L.rencontres.map((m) => `<div class="det">${esc(m.date.split('-').reverse().slice(0, 2).join('/'))} · ${esc(m.home)} <b>${m.sh} – ${m.sa}</b> ${esc(m.away)}</div>`).join('');
  return `<div class="card capc ${c.state === 'enregistre' ? 'done' : ''}" style="gap:8px">
    <div class="kick">${esc([L.code, L.categorie, L.genre].filter(Boolean).join(' · ') || c.name)}</div><b>${esc(L.competition || 'Compétition')}${L.poule ? ' · ' + esc(L.poule) : ''}</b>
    <label class="field"><span>Équipe</span><select data-capteam="${i}"><option value="">Choisir l’équipe…</option>${basket.map((t) => `<option value="${t.team_id}" ${t.team_id === c.team_id ? 'selected' : ''}>${esc(tname(t))}</option>`).join('')}</select></label>
    ${L.classement.length ? `<label class="field"><span>Notre équipe dans le classement</span><select data-capme="${i}">${L.classement.map((r) => `<option ${same(r.team, c.me) ? 'selected' : ''}>${esc(r.team)}</option>`).join('')}</select></label>
      <div class="vitin" style="margin:0;gap:0"><div class="carte stand"><table><tr><th>#</th><th class="tn">Équipe</th><th>Pts</th>${L.classement[0].j != null ? '<th>J</th><th>G</th><th>P</th>' : ''}</tr>${rows}</table></div></div>` : '<p class="note">Pas de classement sur cette capture : seuls les scores seront ajoutés.</p>'}
    ${games ? `<div>${games}</div>` : ''}
    ${chk ? `<p class="note" style="color:var(--pc-non-texte)"><b>À vérifier :</b> ${esc(chk)}</p>` : L.classement.length ? '<p class="note" style="color:var(--pc-oui-texte)">Chiffres cohérents.</p>' : ''}
    ${L.remarque ? `<p class="note">L’IA signale : ${esc(L.remarque)}</p>` : ''}
    <div class="btns">${c.state === 'enregistre' ? '<span class="pill ok">Enregistré</span>' : `<button class="btn small main" data-act="capsave" data-i="${i}" ${!c.team_id || chk ? 'disabled' : ''}>Enregistrer</button>`}<button class="btn small ghost" data-act="capdrop" data-i="${i}">Retirer</button></div></div>`;
}
function volleyBlock(list) {
  const vt = arr(list).filter((t) => /^Volley/.test(t.sport || ''));
  if (!vt.length) return '<p class="note">Aucune équipe de volley sur mypocketclub pour l’instant.</p>';
  return `<div class="list">${vt.map((t) => { const st = t.st, pl = st ? PILL[st.status] : null;
    return `<div class="row static" style="flex-wrap:wrap;gap:8px"><span class="g">${esc(tname(t))}<small>${st?.src_url ? `${st.poule ? esc(st.poule) + ' · ' : ''}${st.updated_at ? 'lu le ' + esc(when(st.updated_at)) : 'pas encore lu'}${st.msg ? ' · ' + esc(st.msg) : ''}` : 'Pas de page FFVolley'}</small></span>${pl ? `<span class="pill ${pl[1]}">${pl[0]}</span>` : ''}
      <input type="url" data-vurl="${t.team_id}" value="${esc(st?.src_url || '')}" placeholder="Adresse de la page de la poule (ffvbbeach.org/ffvbapp/resu/vbspo_calendrier.php?…)" style="flex:1 1 100%">
      ${st && arr(st.rows).length ? `<label class="field" style="flex:1 1 100%"><span>Notre équipe</span><select data-vme="${t.team_id}"><option value="">—</option>${arr(st.rows).map((r) => `<option ${r.team === st.src_team ? 'selected' : ''}>${esc(r.team)}</option>`).join('')}</select></label>` : ''}
      <div class="btns" style="flex:1 1 100%"><button class="btn small main" data-act="vsave" data-id="${t.team_id}">Enregistrer</button>${st?.src_url ? `<button class="btn small ghost" data-act="vread" data-id="${t.team_id}">Relire maintenant</button><button class="btn small ghost" data-act="stclear" data-id="${t.team_id}">Effacer</button>` : ''}</div></div>`; }).join('')}</div>`;
}
function basketState(list) {
  const bt = arr(list).filter((t) => /^Basket/.test(t.sport || 'Basket') && t.st);
  if (!bt.length) return '<p class="note">Aucun classement de basket enregistré.</p>';
  return `<div class="list">${bt.map((t) => `<div class="row static"><span class="g">${esc(tname(t))}<small>${esc([t.st.comp, t.st.poule].filter(Boolean).join(' · '))}${t.st.updated_at ? ' · mis à jour le ' + esc(when(t.st.updated_at)) : ''}</small></span><button class="btn small ghost" data-act="stclear" data-id="${t.team_id}">Effacer</button></div>`).join('')}</div>`;
}
V37_TOP.admclass = () => {
  const a = A(); if (a.list === undefined) loadList();
  const body = !S.isAdmin ? '<p class="empty">Réservé à l’administrateur.</p>' : a.list === null ? '<p class="empty">Chargement…</p>' : `
    ${a.err ? `<div class="card alert"><b>${esc(a.err)}</b></div>` : ''}
    <div class="sec"><h2>Basket · captures FFBB</h2></div>
    <section class="card" style="gap:10px"><p class="note" style="margin:0">Sur competitions.ffbb.com, ouvre la page de la compétition (matchs et classement), fais une capture d’écran, puis dépose-la ici. Tu peux en déposer plusieurs d’un coup. L’IA lit chaque capture ; mypocketclub retrouve le club et l’équipe, vérifie les chiffres, et tu enregistres. Les captures ne sont pas gardées.</p>
      <label class="btn main" style="cursor:pointer">Déposer des captures<input type="file" accept="image/*" multiple data-capfiles hidden></label>
      ${a.caps.length ? a.caps.map((c, i) => capCard(c, i, a.list)).join('') : ''}
      ${a.caps.filter((c) => c.state === 'lu' && c.team_id).length > 1 ? `<button class="btn main" data-act="capall">Tout enregistrer</button>` : ''}</section>
    <div class="sec"><h2>Basket · classements enregistrés</h2></div><section class="card">${basketState(a.list)}</section>
    <div class="sec"><h2>Volley · lecture automatique</h2></div><section class="card" style="gap:10px"><p class="note" style="margin:0">Colle l’adresse de la page de la poule sur le site de la FFVolley : mypocketclub la lit tout de suite, puis chaque nuit. Ni IA ni capture.</p>${volleyBlock(a.list)}</section>`;
  return header({ back: true, kicker: 'Administration', title: 'Classements' }) + `<main class="bd adm">${body}</main>`;
};
ACTIONS.admclass = () => { A().list = undefined; S.view = { type: 'admclass' }; render(); };

// lecture des captures : réduites dans le navigateur, puis une par une à l'IA
async function toB64(file) {
  const img = await createImageBitmap(file), k = Math.min(1, 2000 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85).split(',')[1];
}
document.addEventListener('change', async (e) => {
  const el = e.target;
  if (el.matches?.('[data-capfiles]')) {
    const a = A(), files = [...el.files].slice(0, 12); el.value = '';
    const start = a.caps.length; files.forEach((f) => a.caps.push({ name: f.name || 'Capture', state: 'lecture' })); render(true);
    for (let i = 0; i < files.length; i++) {
      const c = a.caps[start + i];
      try {
        const image = await toB64(files[i]);
        const { data, error } = await sb.functions.invoke('lire-classement', { body: { image, type: 'image/jpeg' } });
        if (error || !data?.ok) Object.assign(c, { state: 'erreur', msg: data?.message || 'La lecture a échoué. Réessaie.' });
        else { const lec = fill(data.lecture), g = guess(lec, a.list); Object.assign(c, { state: 'lu', lecture: lec, team_id: g.team_id, me: g.me }); }
      } catch { Object.assign(c, { state: 'erreur', msg: 'Image illisible.' }); }
      render(true);
    }
  } else if (el.matches?.('[data-capteam]')) { const c = A().caps[+el.dataset.capteam]; if (c) { c.team_id = el.value; render(true); } }
  else if (el.matches?.('[data-capme]')) { const c = A().caps[+el.dataset.capme]; if (c) { c.me = el.value; render(true); } }
  else if (el.matches?.('[data-vme]')) { if (await run(sb.rpc('standings_admin_me', { p_team: el.dataset.vme, p_src_team: el.value }), 'Équipe choisie.')) loadList(); }
});
const atOf = (m) => new Date(`${m.date}T${m.heure || '12:00'}:00`).toISOString();
// plusieurs captures de la même équipe (matchs + classement) : un seul enregistrement
async function saveTeam(tid) {
  const a = A(), caps = a.caps.filter((c) => c.state === 'lu' && c.team_id === tid);
  const withRows = caps.filter((c) => c.lecture.classement.length).sort((x, y) => (y.lecture.classement[0].j != null) - (x.lecture.classement[0].j != null))[0];
  const rows = withRows ? withRows.lecture.classement : [], me = (withRows || caps[0]).me || caps.map((c) => c.me).find(Boolean) || '';
  const results = caps.flatMap((c) => c.lecture.rencontres.map((m) => ({ at: atOf(m), home: m.home, away: m.away, sh: m.sh, sa: m.sa })));
  const L = (withRows || caps[0]).lecture;
  const r = await sb.rpc('standings_save', { p_team: tid, p_comp: L.competition || '', p_poule: L.poule || '', p_rows: rows, p_results: results, p_me: me });
  if (r.error || !r.data?.ok) { toast(r.data?.msg || r.error?.message || 'Enregistrement refusé.'); return false; }
  caps.forEach((c) => { c.state = 'enregistre'; });
  return true;
}
Object.assign(ACTIONS, {
  capsave: async (el, d) => { const c = A().caps[+d.i]; if (c && await saveTeam(c.team_id)) { toast('Classement enregistré.'); hooks.vitInReset && hooks.vitInReset(); loadList(); } },
  capall: async () => { const ids = [...new Set(A().caps.filter((c) => c.state === 'lu' && c.team_id && !(c.lecture.classement.length && (check('basket', c.lecture.classement) || checkMe('basket', c.lecture.classement, c.lecture.rencontres, c.me)))).map((c) => c.team_id))];
    let n = 0; for (const id of ids) if (await saveTeam(id)) n++; toast(`${n} équipe${n > 1 ? 's' : ''} mise${n > 1 ? 's' : ''} à jour.`); hooks.vitInReset && hooks.vitInReset(); loadList(); },
  capdrop: (el, d) => { A().caps.splice(+d.i, 1); render(true); },
  vsave: async (el, d) => { const url = (document.querySelector(`[data-vurl="${d.id}"]`)?.value || '').trim();
    if (await run(sb.rpc('standings_admin_volley', { p_team: d.id, p_url: url, p_comp: '' }), url ? 'Adresse enregistrée : lecture dans une minute ou deux.' : 'Lecture automatique arrêtée.')) loadList(); },
  vread: async (el, d) => { if (await run(sb.rpc('standings_admin_refresh', { p_team: d.id }), 'Lecture demandée : résultat dans quelques minutes.')) loadList(); },
  stclear: async (el, d) => { if (await run(sb.rpc('standings_admin_clear', { p_team: d.id }), 'Classement effacé.')) { hooks.vitInReset && hooks.vitInReset(); loadList(); } },
});
