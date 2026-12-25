// mypocketclub · onglet Équipe, fiche d'équipe, ajout et import de joueurs (n° 7, 8, 26).
import {
  hooks, S, sb, esc, run, toast, render, refresh, armed, isArmed, ACTIONS, FORMS, INPUTS, CHANGES, catsFor, club, GENRES, SEASON, NEXT_SEASON, XLSX_URL, seasonAfter,
  active, isBoard, isPresident, isVP, hasArea, coachOf, team, teamName, myTeamIds, myPlayers, playersOfTeam, pname, adminOf, toValidate, niceFirst, niceLast, norm,
  loadJs, plural, fmtShort, evTeams, follows, mySelf, myKids, pl, G } from './core.js';
import { entTag, sportEx } from './core.js';
import { backAfterDelete } from './core.js';
export { importFile };
import { normPhone, smartParse, analyse, fromMapping, doubts, COLS, decodeText, sheetsOf, pickSheet } from './importer.js';
import { icon, delBtn, field, crest } from './ui.js';
import { evCard, upcoming } from './agenda.js';
import { slotsLabel, slotsEditor, slotsReadonly, canSlots } from './b296.js'; // bêta 2.9.6 : créneaux d'entraînement saisis par le bureau
import { partnerBlock } from './v35.js';
import { pendRows } from './club.js';
import { statusPills, presence } from './joueur.js';
import { plSearch, plMatch, plNone } from './b1140.js'; // bêta 1.14.0 · n° 332
import { coachEntry } from './coach.js';
import { seasonBlock } from './v410.js';
import { topFollowed } from './v37.js';
import { canTrashTeam, dupBtn } from './v38.js';

// ---------- mes enfants / ma fiche ----------
// n° 51 : « Moi » (ma fiche de joueur) puis « Mes enfants », séparés
export function kidsBlock() {
  const card = (p) => `<div class="card"><button class="row" style="border:0;padding:0" data-act="player" data-id="${p.id}"><span class="avatar">${esc((p.first_name[0] || '') + (p.last_name[0] || ''))}</span><span class="g">${esc(pname(p))}<small>${esc(teamName(p.team_id) || 'Sans équipe')} · fiche, autorisations, licence</small></span><span class="chev"></span></button><div class="chips">${statusPills(p)}</div></div>`;
  const me = mySelf(), kids = myKids();
  return (me.length ? `<div class="sec"><h2>Moi</h2></div>` + me.map(card).join('') : '') + (kids.length ? `<div class="sec"><h2>${kids.length > 1 ? 'Mes enfants' : 'Mon enfant'}</h2></div>` + kids.map(card).join('') : '');
}

// ---------- effectif ----------
function people(rows) {
  const map = new Map();
  rows.forEach((x) => { const key = x.user_id || 'p:' + x.ref; if (!map.has(key)) map.set(key, { name: (x.first_name + ' ' + (x.last_name || '')).trim(), first: x.first_name, last: x.last_name || '', tags: [], player: null }); const p = map.get(key); if (x.kind === 'joueur') p.player = x.ref; p.tags.push(x); });
  return [...map.values()];
}
// N° 31 : coachs et joueurs comptés à part (un joueur-entraîneur apparaît dans les deux)
export function teamRoster(tid) {
  const rows = S.roster.filter((x) => x.team_id === tid), coaches = staffSort(people(rows.filter((x) => x.role === 'coach'))), players = people(rows.filter((x) => x.kind === 'joueur')).sort((a, b) => a.first.localeCompare(b.first, 'fr'));
  if (!coaches.length && !players.length && !isBoard() && !coachOf(tid)) return '';
  const av = (p) => `<span class="avatar">${esc(p.name.split(' ').map((w) => w[0]).slice(0, 2).join(''))}</span>`;
  const line = (p, sub) => `<div class="row static">${av(p)}<span class="g">${esc(p.name)}<small>${sub}</small></span></div>`;
  // n° 118 : chaque joueur de l'Effectif ouvre sa fiche (modifiable dans l'espace de l'équipe, en lecture seule ailleurs)
  // n° 199 : les renforts de l'équipe sont signalés dans l'Effectif (mention « Renfort », état de la demande), vus de l'encadrement seulement
  const rf = hooks.renfortRows && (isBoard() || coachOf(tid)) ? hooks.renfortRows(tid) : { ids: new Set(), extra: () => '' };
  // bêta 1.11.0 : l'onglet Équipe est devenu la page de l'équipe ; l'encadrement retrouve ici photo, numéro, poste, présence et licence
  const staff = isBoard() || coachOf(tid);
  const extra = (p) => { if (!staff || !p.player || !pl(p.player)) return []; const pr = presence(p.player), a = adminOf(p.player), cs = hooks.teamCardSub ? hooks.teamCardSub(tid, p.player) : '';
    return [cs, pr.n ? 'présence ' + Math.round((100 * pr.ok) / pr.n) + ' %' : '', a?.licence_state || '', pl(p.player).birth_date ? '' : 'date de naissance à compléter']; };
  const sub = (p) => [p.player && rf.ids.has(p.player) ? 'Joueur · Renfort' : 'Joueur', ...extra(p)].filter(Boolean).join(' · ');
  const face = (p) => (staff && p.player && hooks.teamCardFace ? hooks.teamCardFace(tid, p.player, p.name.split(' ').map((w) => w[0]).slice(0, 2).join('')) : '');
  const pline = (p) => (p.player && pl(p.player) ? `<button class="row" data-act="player" data-id="${p.player}">${face(p) || av(p)}<span class="g">${esc(p.name)}<small>${sub(p)}</small></span><span class="chev"></span></button>` : line(p, sub(p)));
  const rfExtra = rf.extra(new Set(players.map((p) => p.player).filter(Boolean)));
  const shown = players.filter((p) => plMatch('team', p.name)), qOn = (S.plq_team || '').trim(); // bêta 1.14.0 · n° 332 : recherche dans l'effectif
  return `<div class="sec"><h2>Coachs</h2><span class="det">${coaches.length}</span></div><div class="card"><div class="list">${coaches.length ? coaches.map((p) => line(p, staffLabel(p))).join('') : '<p class="empty">Pas encore de coach.</p>'}</div></div>
  <div class="sec"><h2>Effectif</h2><span class="det">${plural(players.length, 'joueur')}</span></div>${plSearch('team', players.length)}<div class="card"><div class="list">${qOn ? shown.map(pline).join('') || plNone('team') : players.length || rfExtra ? players.map(pline).join('') + rfExtra : '<p class="empty">Aucun joueur pour l’instant.</p>'}</div></div><p class="note">Les parents figurent sur la fiche de leur enfant.${rf.ids.size || rfExtra ? ' Les renforts ne comptent ni dans les licenciés ni dans les cotisations.' : ''}</p>`;
}
const cteam = (tid) => S.cteams.find((x) => x.id === tid);
// Vue d'une équipe suivie ou d'une autre équipe du club (sans les joueurs ni leur nombre, n° 41)
function followView(tid) {
  const t = cteam(tid) || team(tid); if (!t) return '<p class="empty">Équipe introuvable.</p>';
  const evs = upcoming(S.events.filter((e) => evTeams(e).includes(tid) && ['Match', 'Plateau', 'Tournoi'].includes(e.type)));
  return `<div class="card lift"><div class="kick">${t.coach_ref ? 'Référent' : 'Coach'}</div><b>${esc(t.coach || 'Pas encore de coach')}</b><div class="kick">Créneaux d'entraînement</div><div>${esc(slotsLabel(t) || 'Non renseignés')}</div>${followBtn(tid)}</div>
  <div class="sec"><h2>Prochains matchs</h2></div>${evs.length ? evs.slice(0, 6).map((e) => evCard(e)).join('') : `<p class="empty">${follows(tid) ? 'Aucun match prévu pour l’instant.' : 'Suis l’équipe pour voir ses matchs dans ton agenda.'}</p>`}`;
}
export const followBtn = (tid) => (team(tid)?.state === 'Fantôme' ? '' : follows(tid) ? `<button class="btn small ghost" data-act="unfollow" data-id="${tid}">Ne plus suivre</button>` : `<button class="btn small main" data-act="follow" data-id="${tid}">Suivre cette équipe</button>`);
// N° 93 · une seule liste de personnes par équipe, selon mon rôle dans cette équipe (jamais « Joueurs » + « Effectif » ensemble)
// « Prénom N. » (le nom arrive déjà réduit pour les familles ; réduit ici aussi pour un membre du bureau qui regarde en parent)
const short = (p) => (p.first + (p.last ? ' ' + p.last.replace(/^[\s.'-]+/, '').charAt(0).toUpperCase() + '.' : '')).trim();
// bêta 2.9.10 · n° 358 : coach, coach assistant ou référent (droits du coach, sans Carnet du coach ni « Mes heures »)
const KINDS = `<fieldset class="field" style="border:0;padding:0;margin:0"><legend class="lab">Rôle dans l’équipe</legend>${[['coach', 'Coach', ''], ['assistant', 'Coach assistant', ''], ['referent', 'Référent', 'Gère l’équipe (rendez-vous, réponses, convocations, appel, effectif), sans le Carnet du coach. Pour une équipe sans coach.']]
  .map(([v, l, d], i) => `<label class="check" style="padding:4px 0"><input type="radio" name="kind" value="${v}" ${i ? '' : 'checked'}><span>${l}${d ? `<small style="display:block;font-weight:400;font-size:14px;color:var(--pc-texte-doux)">${d}</small>` : ''}</span></label>`).join('')}</fieldset>`;
// bêta 2.9.18 · n° 371 : coach (ou référent), puis coach assistant ; à rôle égal, par ordre alphabétique (même règle que coachIdsOf, core.js)
const staffRank = (p) => (p.tags.every((x) => x.assistant) ? 1 : 0), staffSort = (l) => l.sort((a, b) => staffRank(a) - staffRank(b) || a.name.localeCompare(b.name, 'fr'));
const isRef = (p) => p.tags.length > 0 && p.tags.every((x) => x.referent);
const staffLabel = (p) => (isRef(p) ? 'Référent' : p.tags.some((x) => x.assistant) ? 'Coach assistant' : 'Coach');
// Coachs de l'équipe en une ligne, sous la liste (« Prénom N. » pour les familles)
function coachLine(tid, full) {
  const cs = staffSort(people(S.roster.filter((x) => x.team_id === tid && x.role === 'coach')));
  if (!cs.length) return '<p class="note">Pas encore de coach.</p>';
  const refs = cs.every(isRef), head = refs ? (cs.length > 1 ? 'Référents' : 'Référent') : cs.length > 1 ? 'Coachs' : 'Coach';
  return `<p class="note">${head} : ${cs.map((p) => esc(full ? p.name : short(p)) + (!refs && isRef(p) ? ' (référent)' : p.tags.some((x) => x.assistant) ? ' (assistant)' : '')).join(' · ')}</p>`;
}
// Coach de l'équipe : liste « Joueurs » en noms complets, chiffres de l'effectif en une ligne au-dessus
// bêta 1.11.0 : les anciennes listes de l'onglet Équipe (coach, famille) sont retirées ; l'encadrement a l'effectif (teamRoster), la famille ses fiches (Mes enfants, Mon profil)
const initialsOf = (n) => String(n || '').split(' ').map((w) => w[0]).slice(0, 2).join('');
// Personne sans équipe (supporteur surtout) : message positif, équipes du club à suivre, top 5 des équipes les plus suivies
function startFollow() {
  const list = (S.cteams || []).filter((t) => t.state === 'Visible' && !t.followed && !follows(t.id));
  let h = `<div class="card lift"><b style="font-family:var(--pc-titre);font-size:22px;line-height:1.1">Tu veux commencer à suivre une équipe ?</b><p class="note" style="margin:0">Ses matchs, plateaux et tournois apparaîtront dans ton agenda.</p></div>`;
  h += `<div class="sec"><h2>Les équipes du club</h2><span class="det">${list.length || ''}</span></div><div class="card"><div class="list">${list.length ? list.map((t) => `<div class="row static"><button class="g" data-act="team" data-id="${t.id}" style="background:none;border:0;text-align:left;padding:0;min-height:44px;color:inherit">${esc(t.name)}${entTag(t.id)}<small>${esc([t.category !== t.name ? t.category : '', t.gender, t.slots].filter(Boolean).join(' · '))}</small></button><button class="btn small main" style="flex:none" data-act="follow" data-id="${t.id}">Suivre</button></div>`).join('') : '<p class="empty">Le club n’a pas encore d’équipe visible.</p>'}</div></div>`;
  return h + topFollowed();
}
export function teamTab() {
  const mine = myTeamIds().filter((t) => team(t)), fol = S.follows.filter((t) => team(t) && !mine.includes(t)), ids = mine.concat(fol);
  // bêta 1.11.0 : une équipe touchée dans l'onglet Club, ni à moi ni suivie : aperçu, avec « Suivre »
  const peek = S.teamPeek && team(S.teamPeek) && !ids.includes(S.teamPeek) ? S.teamPeek : null; if (!peek) S.teamPeek = null; else ids.push(peek);
  // bêta 1.11.0 (claude/75 E) : plus de fiches ici (elles sont dans les rôles Mon profil, Mes enfants, Coach et bureau) ;
  // l'onglet montre la vue simplifiée de la page de l'équipe de la vitrine, avec un bouton vers la page complète
  if (!ids.length) { S.teamSel = null; return startFollow() + '<button class="btn ghost" data-act="rqgo">Demander un rôle dans une équipe</button>'; }
  if (!ids.includes(S.teamSel)) S.teamSel = ids[0];
  const tid = S.teamSel;
  let h = ids.length > 1 ? `<div class="chips">${ids.map((i) => `<button class="chip" data-act="teamsel" data-id="${i}" aria-pressed="${i === tid}">${esc(teamName(i))}${fol.includes(i) ? ' · Suivie' : i === peek ? ' · Aperçu' : ''}</button>`).join('')}</div>` : '';
  if (hooks.teamView) h += hooks.teamView(tid);
  if (fol.includes(tid) || tid === peek) h += followBtn(tid);
  return h;
}

// ---------- fiche d'équipe ----------
export function teamForm(t, id) {
  const cat = t.category || '', gen = t.gender || '';
  return `<form id="${id}" data-id="${t.id || ''}" class="stack"><div class="grid2">${field(id + 'c', 'Catégorie', `<select id="${id}c" name="category" data-teamauto="1"><option value="">—</option>${catsFor(club()?.sport).map((x) => `<option ${cat === x ? 'selected' : ''}>${x}</option>`).join('')}${cat && !catsFor(club()?.sport).includes(cat) ? `<option selected>${esc(cat)}</option>` : ''}</select>`)}${field(id + 'g', 'Genre', `<select id="${id}g" name="gender" data-teamauto="1"><option value="">—</option>${GENRES.map((x) => `<option ${gen === x ? 'selected' : ''}>${x}</option>`).join('')}</select>`)}</div>
  ${field(id + 'n', "Nom de l'équipe (proposé d'après la catégorie)", `<input id="${id}n" name="name" value="${esc(t.name || '')}" maxlength="60" placeholder="${sportEx('team')}" data-teamname="1" ${t.id ? 'data-manual="1"' : ''}>`)}
  ${t.id ? '' : G('<p class="note" style="margin:0">Les créneaux d’entraînement (jour, heures, gymnase) se règlent ensuite dans Réglages de l’équipe.</p>')}
  <button class="btn main" type="submit">${t.id ? 'Enregistrer' : "Créer l'équipe"}</button></form>`;
}
async function loadCands(tid) {
  S.ccands = S.ccands || {}; S.ccands[tid] = null;
  const r = await sb.rpc('coach_candidates', { p_team: tid });
  S.ccands[tid] = !r.error && Array.isArray(r.data) ? r.data : []; render(true);
}
export function teamPage(tid, o = {}) { // bêta 2.9.1 · n° 354 : o = { part, inline } quand l'équipe est ouverte dans l'espace d'un rôle du bureau
  const t = team(tid); if (!t) return '<p class="empty">Équipe introuvable.</p>';
  // bêta 1.6.0 · n° 78 : équipe d'un autre club en entente : les réglages restent au club porteur, ses coachs gardent leurs droits
  const board = isBoard() && !t.foreign, coach = coachOf(tid), ct = cteam(tid);
  if (!board && !coach && !myTeamIds().includes(tid)) return followView(tid);
  // bêta 1.12.1 (claude/40b) : la fiche a deux onglets de la page de l'équipe, Effectif et Réglages ; ouverte d'ailleurs, elle montre tout
  const part = o.part || (S.view?.type === 'team' && S.view.id === tid ? S.view.part : null), E = part !== 'reglages', R = part !== 'effectif', inTeam = !!S.tsp || !!o.inline;
  // gérer l'équipe : son coach, et le bureau qui gère les équipes ou les licences ; les autres fonctions du bureau la voient en lecture
  const gest = coach || (board && (isPresident() || isVP() || hasArea('technique') || hasArea('secretariat')));
  let h = !E ? '' : `<div class="card lift">${ct && ct.coaches != null ? `<div class="chips"><span class="pill blue">Coachs : ${ct.coaches}</span><span class="pill blue">Effectif : ${plural(ct.players, 'joueur')}</span></div>` : ''}<div class="kick">Créneaux d'entraînement</div><div>${esc(slotsLabel(t) || 'Non renseignés')}</div>${t.state === 'Fantôme' ? `<span class="pill wait">En préparation · pas encore visible des familles</span><p class="note">Visible du bureau et de ses coachs seulement, aucune notification. Les familles la verront une fois validée.</p>` : t.state === 'Archivée' ? '<span class="pill">Archivée</span>' : ''}${!myTeamIds().includes(tid) ? followBtn(tid) : ''}</div>`;
  // bêta 1.17.0 (audit claude/21c, 2.6) : « Rendre l'équipe visible » passe dans Réglages (comme sur la maquette validée)
  if (R && t.state === 'Fantôme' && inTeam) h += `<div class="card">${E ? '' : '<span class="pill wait">En préparation · pas encore visible des familles</span>'}<button class="btn main ${isArmed('tv' + tid) ? 'ink' : ''}" data-act="tvisible" data-id="${tid}">${isArmed('tv' + tid) ? "Confirmer : l'équipe devient visible des familles" : "Rendre l'équipe visible"}</button></div>`;
  // n° 113 (n° 101 point 2) : la fiche reste consultable ; les boutons de gestion sont dans l'espace de l'équipe (onglet Effectif)
  const manage = gest && inTeam;
  // 5.2.1 : tant que l'équipe n'a pas de coach, « Nommer un coach » passe en haut de la page, déplié ; ensuite il reprend sa place plus bas
  const hasCoach = ct && ct.coaches != null ? ct.coaches > 0 : S.members.some((m) => m.team_id === tid && m.role === 'coach' && m.status === 'active');
  let nom = '';
  if (manage) {
    // n° 136 : tous les adultes du club (la base donne la liste ; coach et coach assistant sont réservés aux adultes)
    const cands = (S.ccands || {})[tid];
    if (cands === undefined) loadCands(tid);
    nom = `<details class="card"${hasCoach ? '' : ' open'}><summary>${board ? 'Nommer un coach ou un assistant' : 'Ajouter un coach assistant'}</summary><form id="coachf" data-id="${tid}" class="stack">${field('cfu', 'Adulte du club', `<select id="cfu" name="user" ${cands && cands.length ? '' : 'disabled'}>${cands ? cands.map((x) => `<option value="${x.uid}">${esc(x.label)}</option>`).join('') || '<option value="">Aucun autre adulte dans le club</option>' : '<option value="">Chargement…</option>'}</select>`)}${board ? KINDS : '<input type="hidden" name="kind" value="assistant">'}<button class="btn main" type="submit" ${cands && cands.length ? '' : 'disabled'}>Nommer</button><p class="note">Tous les adultes membres du club (ils ont rejoint avec le code). Coach, coach assistant et référent sont réservés aux adultes. Pour changer le rôle d’une personne déjà nommée, nomme-la de nouveau avec le bon choix.</p></form></details>`;
  }
  // bêta 2.9.1 · n° 354 : « Nommer un coach » dans l'onglet Effectif (avec la liste des coachs) ; la fiche complète (sans onglet) garde l'ancienne place
  if (manage && (part === 'effectif' || (!part && !hasCoach))) h += nom;
  if ((board || coach) && !inTeam) h += `<button class="btn" data-act="tsgo" data-id="${tid}" data-tab="effectif">${icon('shield', 20)}Gérer dans l'espace de l'équipe</button>`;
  const vp = toValidate().filter((m) => m.team_id === tid);
  if (E && manage && vp.length) h += `<div class="sec"><h2>Demandes à valider</h2><span class="pill wait">${vp.length}</span></div><div class="card">${pendRows(vp)}</div>`;
  // bêta 2.9.1 · n° 354 : dans l'onglet Réglages, « Réglages de l'équipe » (nom, catégorie, créneaux) passe en tête
  // bêta 2.9.6 : les créneaux d'entraînement (jour, heures, gymnase) sont saisis par le président, le vice-président et la Technique ; lecture seule pour les autres
  const pfs = t.partner_hidden && (t.partner_state || 'aucune') === 'aucune' ? `<button class="btn ghost small" data-act="pfshow" data-id="${tid}">Réafficher « Équipe en entente ? »</button>` : '';
  const tset = !(R && manage) ? '' : (board ? `<details class="card"${part === 'reglages' ? ' open' : ''}><summary>Réglages de l'équipe</summary>${teamForm(t, 'teamedit')}${pfs}</details>` : pfs)
    + (canSlots(t) ? slotsEditor(t) : slotsReadonly(t));
  if (part === 'reglages') h += tset;
  if (R && manage) h += (t.foreign ? `<div class="card pale"><b>Équipe en entente</b><p class="note" style="margin:0">Équipe de ${esc((S.entNames || {})[tid] || 'l’autre club')}, en entente avec ton club. Ses réglages et l’entente se gèrent dans ce club ; tu gardes tous tes droits de coach.</p></div>` : partnerBlock(t)) + (hooks.teamExtra ? hooks.teamExtra(tid) : '');
  if (E && manage) h += `<button class="btn main" data-act="import" data-id="${tid}">${icon('plus', 20)}Ajouter des joueurs (un seul, liste, Excel, photo)</button>`;
  if (R && manage) {
    if (part !== 'reglages') h += tset;
    if (hasCoach && !part) h += nom;
  }
  if (R && board && manage) h += `<div class="btns">${t.state === 'Visible' ? `<button class="btn ghost small" data-act="tstate" data-id="${tid}" data-v="Fantôme">Repasser en préparation</button>` : ''}${t.state !== 'Archivée' ? `<button class="btn ghost small ${isArmed('rn' + tid) ? 'danger armed' : ''}" data-act="trenew" data-id="${tid}">${isArmed('rn' + tid) ? `Confirmer : archiver et recréer pour ${seasonAfter(t.season)}` : `Archiver et reconduire pour ${seasonAfter(t.season)}`}</button>` : ''}</div>`;
  // n° 103 : « Supprimer (doublon) », séparé d'« Archiver », pour le président et le bureau Technique (corbeille 30 jours, restaurable)
  if (R && canTrashTeam() && manage) h += `<div class="sec"><h2>Équipe en double ?</h2></div><div class="card"><p class="note" style="margin:0">Pour une équipe créée deux fois. Elle part à la corbeille pendant 30 jours : le bureau peut la restaurer. Pour la fin de saison, utilise plutôt « Archiver et reconduire ».</p>${dupBtn(tid)}</div>`;
  if (part === 'reglages' && !manage) h += '<p class="empty">Les réglages de l’équipe sont gérés par son coach et le bureau.</p>';
  return h + (E && (board || coach) ? teamRoster(tid) : ''); // n° 93 : la liste des familles est dans l'onglet Équipe, pas en double ici
}

// ---------- ajout et import de joueurs ----------
// bêta 1.2.2 · n° 267 : carte d'une ligne qui ressemble à une ou plusieurs fiches du club ; choix « Relier », « Nouvelle personne », « Ne pas importer »
const DUP_TITLE = { licence: 'Fusion automatique : même n° de licence', licence_conflit: 'Même n° de licence qu’une autre fiche : erreur de saisie ?', certain: 'Déjà dans le club', possible: 'Ressemble à une fiche du club' };
function dupCard(r, i, dups, tid) {
  const auto = r.auto && r.action === 'link', k = dups[0].kind, open = !r.action;
  const where = (m) => m.same_team ? '' : m.team_archived ? ' (passe dans l’équipe ' + teamName(tid) + ')' : ' (ajouté aussi à l’équipe ' + teamName(tid) + ')';
  const opts = (open ? '<option value="" selected>— Choisis —</option>' : '')
    + dups.map((m) => `<option value="link:${m.player_id}" ${r.action === 'link' && r.existing === m.player_id ? 'selected' : ''}>Relier à ${esc(m.label)}${esc(where(m))}</option>`).join('')
    + `<option value="create" ${r.action === 'create' ? 'selected' : ''}>Nouvelle personne (homonyme)</option><option value="skip" ${r.action === 'skip' ? 'selected' : ''}>Ne pas importer cette ligne</option>`;
  return `<div class="card ${auto ? 'pale' : k === 'licence_conflit' ? 'alert' : 'warn'} dupc" data-dup="${k}">${auto ? '<span class="pill ok" style="align-self:flex-start">Fusionnée avec la fiche existante</span>' : ''}<b>${DUP_TITLE[auto ? 'licence' : k === 'licence' ? 'certain' : k]}</b>
    <div class="list">${dups.map((m) => `<div class="row static"><span class="g">${esc(m.label)}<small>${esc(m.team_name)}${m.team_archived && m.team_name !== 'sans équipe' ? ' · saison passée' : ''}${m.diff ? ' · ' + esc(m.diff) : ''}</small></span></div>`).join('')}</div>
    ${field(`ir${i}a`, open ? 'Que faire ? (à choisir avant de valider)' : 'Que faire ?', `<select id="ir${i}a" data-impact="${i}" class="${open ? 'doubt' : ''}">${opts}</select>`)}
    <p class="note" style="margin:0">Relier complète seulement les cases vides de la fiche : rien n’est effacé.</p></div>`;
}
async function checkImport(quiet) { // quiet (n° 370, un seul joueur) : pas de dessin ici, et rien ne continue si la recherche de doublons échoue
  const I = S.imp;
  if (!I.rows.length) { toast('Aucune ligne reconnue : vérifie que la liste contient bien des noms (un joueur par ligne).'); I.rows = null; return render(); }
  const r = await run(sb.rpc('match_players', { p_club: S.clubId, p_rows: I.rows.map((x) => ({ first_name: x.first_name, last_name: x.last_name, birth_date: x.birth_date || null, licence: x.licence || null, team_id: I.tid })) }));
  if (quiet && !r) return false;
  I.matches = {}; (r || []).forEach((m) => { (I.matches[m.idx] = I.matches[m.idx] || []).push(m); });
  I.rows.forEach((x, i) => {
    const inFile = I.rows.findIndex((y, j) => j < i && norm(y.first_name) === norm(x.first_name) && norm(y.last_name) === norm(x.last_name)) >= 0;
    // bêta 1.2.2 · n° 267 : même n° de licence (et même nom ou même date) → fusion automatique ; mêmes nom et prénom → « Relier » proposé ;
    // simple ressemblance ou licence en conflit → rien par défaut, la personne tranche avant « Valider l'import »
    const ms = I.matches[i] || [], best = ms[0];
    x.auto = false; x.existing = null;
    if (inFile) x.action = 'skip';
    else if (best && best.kind === 'licence') { x.action = 'link'; x.existing = best.player_id; x.auto = true; }
    else if (best && best.kind === 'certain') { x.action = 'link'; x.existing = best.player_id; }
    else x.action = ms.length ? '' : 'create';
  });
  if (quiet) return true;
  render();
}
// N° 47 : lecture d'un fichier, avec un message précis à chaque étape
export const XLSX_LOCAL = 'js/vendor/xlsx.bundle.js';
export async function loadXlsx() { if (window.XLSX) return window.XLSX; await loadJs(XLSX_LOCAL); if (!window.XLSX) throw new Error('xlsx'); return window.XLSX; }
async function importFile(file) {
  let table;
  try {
    const buf = await file.arrayBuffer();
    if (/\.(csv|txt)$/i.test(file.name) || /^text\//.test(file.type)) table = decodeText(buf);
    else {
      let X; try { X = await loadXlsx(); } catch { return toast("Lecture d'Excel impossible pour l'instant (connexion ?). Réessaie, ou enregistre le fichier en .csv."); }
      // bêta 1.13.0 · n° 335 : tous les onglets gardés ; celui de l'équipe (ou des joueurs) proposé d'abord, les autres au choix
      const sh = sheetsOf(X, X.read(buf, { type: 'array', cellDates: true })), k = pickSheet(sh, 'players', teamName(S.imp.tid));
      S.imp.sheets = sh.length > 1 ? sh : null; S.imp.sheet = k; table = sh[k]?.rows || [];
    }
  } catch (e) { console.error(e); return toast("Fichier illisible : choisis un fichier Excel (.xlsx, .xls), OpenDocument (.ods) ou CSV."); }
  S.imp.photo = false; S.imp.fileName = file.name;
  await readInput(table);
}
// Lecture d'une entrée (texte collé ou tableau Excel) : écran « Quelle colonne est quoi ? » seulement si la reconnaissance est incertaine
async function readInput(input) {
  const I = S.imp, a = analyse(input);
  if (a && a.unsure) { I.map = a; I.rows = null; return render(); }
  I.map = null; I.rows = smartParse(input, { swap: I.swap }); await checkImport();
}
function mappingScreen(I) {
  const a = I.map;
  return `<div class="card lift"><h3>Quelle colonne est quoi ?</h3><p class="note">Je ne suis pas sûr de toutes les colonnes. Vérifie la proposition, colonne par colonne. Les colonnes « Ignorer » (ville…) ne sont jamais enregistrées.</p>${a.columns.map((c, i) => `<div class="card flat"><div class="det">${c.head ? `En-tête : <b>${esc(c.head)}</b> · ` : ''}Exemples : ${c.sample.map(esc).join(' · ')}</div>${field('mc' + i, 'Cette colonne contient', `<select id="mc${i}" data-impcol="${i}" class="${c.sure ? '' : 'doubt'}">${COLS.map(([k, l]) => `<option value="${k}" ${c.k === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}</div>`).join('')}<button class="btn main" data-act="impmap">Continuer</button></div><button class="btn ghost" data-act="impback">Revenir à la liste</button>`;
}
// bêta 1.13.0 · n° 335 : « Onglet lu » quand le fichier en a plusieurs (aussi pour l'import des équipes)
export const sheetBar = (I, act) => (I && I.sheets && I.sheets.length > 1 ? `<div class="card flat sheetbar"><p class="note" style="margin:0">Le fichier a ${I.sheets.length} onglets. Onglet lu :</p><div class="chips">${I.sheets.map((x, i) => `<button class="chip" data-act="${act}" data-i="${i}" aria-pressed="${i === I.sheet}">${esc(x.name)}</button>`).join('')}</div></div>` : '');
export function importPage(tid) {
  const I0 = S.imp; return (I0 && (I0.map || I0.rows) ? sheetBar(I0, 'impsheet') : '') + importPage0(tid);
}
// bêta 2.9.18 · n° 370 (Gaël, 25 décembre 2026) : un formulaire pour un seul joueur ; même contrôle des doublons et même enregistrement que l'import
function oneForm(I) {
  const v = I.one, f = (k, label, type, more = '') => field('one' + k, label, `<input id="one${k}" name="${k}" type="${type}" value="${esc(v[k] || '')}" ${more}>`);
  return `<form id="onepl" class="card lift stack" novalidate>
  <div class="grid2">${f('first_name', 'Prénom', 'text', 'maxlength="60" autocomplete="off" required')}${f('last_name', 'Nom', 'text', 'maxlength="60" autocomplete="off" required')}</div>
  <div class="grid2">${f('birth_date', 'Date de naissance (facultatif)', 'date', `max="${new Date().toLocaleDateString('sv-SE')}"`)}${f('licence', 'N° de licence (facultatif)', 'text', 'maxlength="30" autocomplete="off" autocapitalize="characters"')}</div>
  <div class="grid2">${f('email', 'E-mail du parent (facultatif)', 'email', 'maxlength="160" autocomplete="off" spellcheck="false" autocapitalize="off"')}${f('phone', 'Téléphone du parent (facultatif)', 'tel', 'maxlength="20" autocomplete="off"')}</div>
  <p class="note" style="margin:0">L’e-mail et le téléphone du parent sont gardés sur la fiche pour l’inviter : le parent, le coach et le bureau les voient. Pour un joueur majeur, mets les siens.</p>
  <button class="btn main" type="submit">Ajouter ce joueur</button><button class="btn ghost" type="button" data-act="imponeoff">Ajouter plusieurs joueurs</button></form>`;
}
function importPage0(tid) {
  const I = S.imp || (S.imp = { tid, text: '', rows: null, matches: {} });
  let h = '';
  if (I.map && !I.rows) return mappingScreen(I);
  if (!I.rows) {
    if (I.one) return oneForm(I);
    return `<button class="btn main" data-act="impone">${icon('plus', 20)}Ajouter un seul joueur</button><div class="sec"><h2>Ou plusieurs d’un coup</h2></div><div class="card lift">${field('imt', 'Coller une liste', `<textarea id="imt" data-imptext="1" style="min-height:160px" placeholder="Une ligne par joueur&#10;Lily MARTIN;12/03/2018">${esc(I.text)}</textarea>`)}
    <p class="note">Une ligne par joueur. Colonnes acceptées dans n'importe quel ordre : nom, prénom, date de naissance, n° de licence, e-mail ou téléphone du parent.</p>
    ${field('imf', 'Ou choisir un fichier Excel ou CSV (le plus fiable)', '<input id="imf" type="file" accept=".xlsx,.xls,.ods,.csv,.txt,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.oasis.opendocument.spreadsheet" data-impfile="1">')}
    ${field('imo', "Ou une photo ou une capture d'écran de la liste", '<input id="imo" type="file" accept="image/*" data-ocr="1">')}
    <div class="card pale"><b>Le plus simple avec une photo</b><p class="note" style="color:var(--pc-texte-ecran)">Ouvre la photo avec l'appareil photo du téléphone, touche « Copier le texte » (Google Lens sur Android, « Texte en direct » sur iPhone), puis colle le texte dans la zone ci-dessus. C'est gratuit et bien plus fiable que la lecture ci-dessous.</p></div>
    <p class="note">La lecture directe de l'image est peu fiable sur les tableaux et l'écriture à la main ; l'image reste sur ton téléphone. Si tu as le fichier Excel d'origine, préfère-le.</p>
    <label class="check"><input type="checkbox" data-impswap="1" ${I.swap ? 'checked' : ''}><span>Inverser prénom et nom (listes « NOM Prénom » sans capitales)</span></label>
    <button class="btn main" data-act="impcheck">Vérifier la liste</button><p class="note">Rien n'est créé avant « Valider l'import ».</p></div>`;
  }
  const M = I.matches, hasContact = I.rows.some((r) => r.email || r.phone);
  h += `<div class="card lift"><div class="kick">${I.one ? 'Vérification' : 'Vérification · ' + plural(I.rows.length, 'ligne')}</div>${I.photo ? '<p class="note">Lu sur une photo : les cases en orange sont douteuses, vérifie-les.</p>' : ''}`;
  I.rows.forEach((r, i) => {
    const dups = M[i] || [], inFile = I.rows.findIndex((x, j) => j < i && norm(x.first_name) === norm(r.first_name) && norm(x.last_name) === norm(r.last_name)) >= 0, dz = I.photo ? doubts(r, true) : new Set();
    const inp = (k, label, type = 'text') => field(`ir${i}${k}`, label, `<input id="ir${i}${k}" type="${type}" data-imp="${i}" data-k="${k}" value="${esc(r[k] || '')}" class="${dz.has(k) ? 'doubt' : ''}">`);
    h += `<div class="card flat" style="${r.action === 'skip' ? 'opacity:.6' : ''}"><div class="grid2">${inp('first_name', 'Prénom')}${inp('last_name', 'Nom')}</div><div class="grid2">${inp('birth_date', 'Naissance', 'date')}${inp('licence', 'N° de licence')}</div>${(r.email || r.phone) && !I.noContacts ? `<div class="grid2">${inp('email', 'E-mail du parent', 'email')}${inp('phone', 'Téléphone du parent', 'tel')}</div>` : ''}`;
    if (inFile) h += '<span class="pill ko">Doublon dans la liste elle-même</span>';
    if (dups.length) h += dupCard(r, i, dups, tid);
    if (r.action !== 'skip' && hooks.ageWarn) h += hooks.ageWarn(r.birth_date, S.teams.find((x) => x.id === tid) || {}, club()?.sport); // n° 380
    h += (I.one ? '' : `<button class="btn link" data-act="impdel" data-i="${i}" style="align-self:flex-start">Retirer cette ligne</button>`) + '</div>';
  });
  h += '</div>';
  if (hasContact && !I.one) h += `<label class="check"><input type="checkbox" data-impnocontact="1" ${I.noContacts ? 'checked' : ''}><span><b>Ne pas importer les coordonnées</b><br><span class="det">Sinon, l'e-mail et le téléphone du parent sont gardés sur la fiche de l'enfant pour l'inviter (visibles du parent, du coach et du bureau).</span></span></label>`;
  if (I.one) return h + '<button class="btn main" data-act="impok">Ajouter ce joueur</button><button class="btn ghost" data-act="impback">Revenir au formulaire</button>'; // n° 370
  return h + `<button class="btn main" data-act="impok">Valider l'import</button><button class="btn ghost" data-act="impswapall">Inverser prénom et nom pour toute la liste</button><button class="btn ghost" data-act="impback">Modifier la liste</button>`;
}

Object.assign(ACTIONS, {
  teamsel: (el, d) => { S.teamSel = d.id; render(true); },
  // n° 113 : ouverte depuis un espace (président, bureau, rubrique), la fiche de l'équipe est son espace (onglet Effectif)
  team: (el, d) => { if (['espace', 'rub', 'tspace', 'fview'].includes(S.view?.type)) S.tsp = d.id; S.view = { type: 'team', id: d.id }; render(); },
  tvisible: async (el, d) => { if (!armed('tv' + d.id)) return; if (await run(sb.from('teams').update({ state: 'Visible' }).eq('id', d.id), 'Équipe visible : les familles peuvent la voir et la rejoindre.')) await refresh(); },
  follow: async (el, d) => { if (await run(sb.from('team_follows').insert({ user_id: S.me.id, team_id: d.id }), 'Équipe suivie : ses matchs apparaissent dans ton agenda.')) await refresh(); },
  unfollow: async (el, d) => { if (await run(sb.from('team_follows').delete().eq('user_id', S.me.id).eq('team_id', d.id), 'Tu ne suis plus cette équipe.')) await refresh(); },
  tstate: async (el, d) => { if (await run(sb.from('teams').update({ state: d.v }).eq('id', d.id), d.v === 'Visible' ? 'Équipe visible.' : 'Équipe repassée en préparation.')) await refresh(); },
  trenew: async (el, d) => { if (!armed('rn' + d.id)) return; const to = seasonAfter(S.teams.find((x) => x.id === d.id)?.season); const n = await run(sb.rpc('renew_team', { p_team: d.id, p_season: to }), `Équipe reconduite pour ${to} (en préparation).`); if (n) { S.view = { type: 'team', id: n }; await refresh(); } },
  tdel: async (el, d) => { if (!armed('t' + d.id)) return; if (await run(sb.rpc('trash_item', { p_kind: 'team', p_id: d.id }), 'Équipe mise à la corbeille. Le bureau peut la restaurer pendant 30 jours.')) { backAfterDelete('team', d.id); await refresh(); } },
  import: (el, d) => { S.imp = { tid: d.id, text: '', rows: null, matches: {}, map: null }; S.view = { type: 'import', id: d.id }; render(); },
  impcheck: async () => { S.imp.photo = S.imp.photo && !!S.imp.text; S.imp.sheets = null; await readInput(S.imp.text); },
  impsheet: async (el, d) => { const I = S.imp; if (!I?.sheets?.[+d.i]) return; I.sheet = +d.i; I.photo = false; I.rows = null; I.map = null; await readInput(I.sheets[+d.i].rows); },
  impmap: async () => { const I = S.imp; if (!I.map.columns.some((c) => ['name', 'first', 'last'].includes(c.k))) return toast('Indique au moins la colonne du nom.'); I.rows = fromMapping(I.map.body, I.map.columns, I.swap); I.map = null; await checkImport(); },
  impdel: (el, d) => { const I = S.imp, M = {}; I.rows.splice(+d.i, 1); Object.keys(I.matches).forEach((k) => { if (+k !== +d.i) M[+k > +d.i ? +k - 1 : +k] = I.matches[k]; }); I.matches = M; render(true); },
  impone: () => { S.imp.one = {}; render(); document.getElementById('onefirst_name')?.focus(); },
  imponeoff: () => { S.imp.one = null; S.imp.rows = null; render(); },
  impback: () => { if (S.imp.one && S.imp.rows?.[0]) S.imp.one = { ...S.imp.rows[0] }; S.imp.rows = null; S.imp.map = null; render(); },
  impswapall: async () => { const I = S.imp; I.rows.forEach((r) => { [r.first_name, r.last_name] = [r.last_name, r.first_name]; }); await checkImport(); toast('Prénom et nom inversés.'); },
  impok: async () => {
    const I = S.imp, rows = I.rows.map((r) => ({ first_name: niceFirst(r.first_name), last_name: niceLast(r.last_name), birth_date: r.birth_date || null, licence: r.licence || null, action: r.action ?? 'create', existing: r.existing || null, email: I.noContacts ? null : r.email || null, phone: I.noContacts ? null : r.phone || null, club: r.club || null }));
    const open = rows.filter((r) => !r.action).length; // bêta 1.2.2 · n° 267
    if (open) return toast(open > 1 ? open + ' lignes ressemblent à une fiche du club : choisis « Que faire ? » pour chacune.' : 'Une ligne ressemble à une fiche du club : choisis « Que faire ? ».');
    if (rows.some((r) => r.action !== 'skip' && (!r.first_name || !r.last_name))) return toast('Chaque ligne doit avoir un prénom et un nom.');
    const { data: n, error } = navigator.onLine ? await sb.rpc('import_players', { p_club: S.clubId, p_team: I.tid, p_rows: rows }) : { error: { message: 'pas de réseau' } };
    if (error) { console.error(error); return toast('Enregistrement refusé : ' + (error.message || 'erreur inconnue').replace(/^.*?: /, '') + '. Rien n’a été importé.'); }
    if (n !== null) { toast(plural(n, 'joueur ajouté ou complété', 'joueurs ajoutés ou complétés') + '.'); S.imp = null; S.view = { type: 'team', id: I.tid }; await refresh(); }
  },
});
Object.assign(FORMS, {
  onepl: async (v) => { // n° 370
    const I = S.imp, x = Object.fromEntries(['first_name', 'last_name', 'birth_date', 'licence', 'email', 'phone'].map((k) => [k, String(v[k] || '').trim()]));
    I.one = x;
    if (!x.first_name || !x.last_name) return toast('Écris le prénom et le nom.');
    if (x.email && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(x.email)) return toast('L’e-mail du parent est à vérifier.');
    if (x.birth_date && (x.birth_date > new Date().toLocaleDateString('sv-SE') || x.birth_date < '1920')) return toast('La date de naissance est à vérifier.');
    if (x.phone) { const p = normPhone(x.phone); if (!p) return toast('Le téléphone est à vérifier : 10 chiffres.'); x.phone = p; }
    x.email = x.email.toLowerCase(); I.rows = [{ ...x, club: '' }]; I.matches = {}; I.map = null; I.sheets = null; I.photo = false; I.noContacts = false;
    if (!(await checkImport(true))) { I.rows = null; return; } // recherche de doublons impossible : rien n'est créé, le formulaire reste
    if (hooks.ageWarn?.(x.birth_date, S.teams.find((y) => y.id === I.tid) || {}, club()?.sport)) return render(); // n° 380 : l'âge ne va pas avec l'équipe, on le montre avant d'ajouter
    if ((I.matches[0] || []).length) return render(); // ressemble à une fiche du club : on tranche avant d'enregistrer
    await ACTIONS.impok(); if (S.imp) S.imp.rows = null; // refus de la base : retour au formulaire rempli
  },
  teamnew: async (v) => {
    const nm = (v.name || '').trim() || autoName(v.category, v.gender);
    if (!catsFor(club()?.sport).includes(v.category)) return toast('Choisis la catégorie de l’équipe.'); // n° 380
    if (await run(sb.from('teams').insert({ club_id: S.clubId, name: nm, category: v.category, gender: v.gender || '', season: SEASON }), 'Équipe créée en préparation : rends-la visible quand elle est prête.')) { S.tcreate = false; await refresh(); } // n° 132 : le formulaire se replie après la création
  },
  teamedit: async (v, f) => { if (!v.category) return toast('Choisis la catégorie de l’équipe.'); if (await run(sb.from('teams').update({ name: (v.name || '').trim() || teamName(f.dataset.id), category: v.category || '', gender: v.gender || '' }).eq('id', f.dataset.id), 'Équipe enregistrée.')) await refresh(); },
  teamslots: async (v, f) => { if (await run(sb.from('teams').update({ slots: v.slots || '' }).eq('id', f.dataset.id), 'Créneaux enregistrés.')) await refresh(); },
  coachf: async (v, f) => { if (!v.user) return toast('Choisis un adulte du club.'); if (await run(sb.rpc('set_team_coach', { p_team: f.dataset.id, p_user: v.user, p_assistant: v.kind === 'assistant', p_referent: v.kind === 'referent' }), v.kind === 'referent' ? 'Référent nommé.' : 'Coach nommé.')) { delete (S.ccands || {})[f.dataset.id]; await refresh(); } },
});
// N° 28 : nom proposé d'après la catégorie et le genre (« U13 F », « U13 M », « U13 »), tant qu'il n'est pas modifié à la main
export const autoName = (cat, gen) => ((cat || '').replace(' (baby)', '') + (gen === 'Féminine' ? ' F' : gen === 'Masculine' ? ' M' : '')).trim();
INPUTS.push((t) => {
  if (t.dataset.teamname) { t.dataset.manual = t.value ? '1' : ''; return true; }
  if (t.dataset.imptext) { S.imp.text = t.value; return true; }
  if (t.dataset.imp) { S.imp.rows[+t.dataset.imp][t.dataset.k] = t.value; return true; }
  return false;
});
CHANGES.push(async (t) => {
  if (t.dataset.teamauto) { const f = t.closest('form'), n = f.querySelector('[data-teamname]'); if (n && !n.dataset.manual) n.value = autoName(f.querySelector('[name=category]').value, f.querySelector('[name=gender]').value); return true; }
  if (t.dataset.impact) { const r = S.imp.rows[+t.dataset.impact], v = t.value; r.auto = false; if (v.startsWith('link:')) { r.action = 'link'; r.existing = v.slice(5); } else { r.action = v; r.existing = null; } render(true); return true; }
  if (t.dataset.impcol) { S.imp.map.columns[+t.dataset.impcol].k = t.value; S.imp.map.columns[+t.dataset.impcol].sure = true; render(true); return true; }
  if (t.dataset.impnocontact) { S.imp.noContacts = t.checked; render(true); return true; }
  if (t.dataset.impswap) { S.imp.swap = t.checked; return true; }
  if (t.dataset.impfile && t.files?.[0]) {
    const file = t.files[0]; t.value = '';   // permet de choisir à nouveau le même fichier
    await importFile(file);
    return true;
  }
  if (t.dataset.ocr && t.files?.[0]) {
    toast("Lecture de l'image… (30 secondes environ la première fois)");
    try {
      await loadJs('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js');
      const r = await window.Tesseract.recognize(t.files[0], 'fra');
      const lines = (r.data.text || '').split(/\r?\n/).map((l) => l.replace(/[|_[\]{}]+/g, ' ').replace(/\s{2,}/g, ' ').trim()).filter((l) => /[A-Za-zÀ-ÿ]{2,}/.test(l));
      S.imp.text = (S.imp.text ? S.imp.text.trim() + '\n' : '') + lines.join('\n'); S.imp.photo = true; render(true);
      toast(lines.length ? lines.length + ' lignes lues : vérifie-les, puis « Vérifier la liste ».' : 'Aucun nom lu. Essaie une image plus nette.');
    } catch { toast('Lecture impossible (connexion ?). Essaie le copier-coller.'); }
    return true;
  }
  return false;
});
export { active };
