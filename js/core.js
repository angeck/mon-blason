// mypocketclub · cœur de l'application : connexion à la base, état, outils, chargement des données, droits vus à l'écran.
// Rappel : l'écran n'est qu'un confort. Chaque droit est vérifié par la base (règles d'accès et fonctions).
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { ficheSport, moduleSport, enLieu } from './sports.js';
import { SUPABASE_URL, SUPABASE_KEY, VERSION } from '../config.js';

// N° 44 « Rester connecté » : la session est gardée sur l'appareil (localStorage) ou seulement le temps de l'onglet (sessionStorage)
export const remember = { get: () => { try { return localStorage.getItem('pc_remember') !== '0'; } catch { return true; } }, set: (v) => { try { localStorage.setItem('pc_remember', v ? '1' : '0'); } catch { /* */ } } };
const area = () => { try { return remember.get() ? localStorage : sessionStorage; } catch { return null; } };
const mem = {};
const authStorage = {
  getItem: (k) => { try { return area()?.getItem(k) ?? localStorage.getItem(k) ?? sessionStorage.getItem(k) ?? mem[k] ?? null; } catch { return mem[k] ?? null; } },
  setItem: (k, v) => { mem[k] = v; try { const a = area(); a.setItem(k, v); (a === localStorage ? sessionStorage : localStorage).removeItem(k); } catch { /* navigation privée */ } },
  removeItem: (k) => { delete mem[k]; try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch { /* */ } },
};
export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storage: authStorage } });
export const $ = (s) => document.querySelector(s);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const store = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* navigation privée */ } },
};

export const ROLES = { president: 'Président', bureau: 'Membre du bureau', coach: 'Coach', joueur: 'Joueur', parent: 'Parent de joueur', supporteur: 'Supporteur' };
// Libellé d'un profil : « Bureau · Trésorier » pour un membre du bureau (n° 54)
// n° 166 : un « Membre du bureau » peut porter un intitulé libre choisi par le président (« Responsable maillots »)
// 4.7.2 : « Correspondant licences / rencontres » s'affiche « Contact licences / rencontres » (la valeur gardée en base ne change pas)
export const fl = (f) => String(f ?? '').replace(/^Correspondant /, 'Contact ');
export const fonctionLabel = (m) => fl((m.fonction || 'Membre du bureau') === 'Membre du bureau' && m.title ? m.title : m.fonction || 'Membre du bureau');
export const roleLabel = (m) => (m.role === 'bureau' ? 'Bureau · ' + fonctionLabel(m) : ROLES[m.role]);
export const JOIN_ROLES = ['supporteur', 'parent', 'joueur', 'coach', 'bureau'];
// bêta 2.9.17 · n° 368 : tout ce qui change d'un sport à l'autre est dans js/sports.js (une fiche par sport)
export { SPORTS, ficheSport } from './sports.js';
export const G = (s) => enLieu(s, club()?.sport); // n° 373 : « gymnase » ou « terrain », selon le sport du club
export const fiche = () => ficheSport(club()?.sport);           // la fiche du sport du club
export const carnetSoon = (tid) => !moduleOn('carnet') && !!fiche().bientot && (tid ? coachOn(tid) : fullCoach()); // n° 369 : carte « Bientôt disponible », vue des coachs
export const moduleOn = (k) => moduleSport(k, club()?.sport);   // « carnet » (Carnet du coach), « classement »
export const TEAM_TYPES = ['Entraînement', 'Match', 'Plateau', 'Tournoi'];
// n° 226 et n° 336 : chaque sport a ses catégories (cats de sa fiche)
export const catsFor = (sport) => ficheSport(sport).cats;
// bêta 2.9.3 (cohérence entre sports) : les exemples des champs suivent le sport du club (jamais un exemple de basket dans un club de volley)
export const sportEx = (k, sport = club()?.sport) => ficheSport(sport).ex[k];
export const GENRES = ['Féminine', 'Masculine', 'Mixte'];
// 5.4.0 : la saison se calcule d'après la date (1er juillet au 30 juin) : « 2026-2027 », puis « 2027-2028 », etc.
export const seasonOf = (d = new Date()) => { const y = d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${y + 1}`; };
export const seasonAfter = (s) => { const y = +String(s || '').split('-')[0]; return y ? `${y + 1}-${y + 2}` : seasonAfter(seasonOf()); };
export const SEASON = seasonOf(), NEXT_SEASON = seasonAfter(SEASON);
// Passage de saison : vers la saison en cours si des équipes sont restées sur une ancienne (après le 1er juillet), sinon vers la suivante
export const passSeason = (teams) => ((teams || []).some((t) => (t.season || SEASON) < SEASON) ? SEASON : NEXT_SEASON);
export const HOLIDAYS_ZONE_C = [['2026-10-17', '2026-11-01'], ['2026-12-19', '2027-01-03'], ['2027-02-06', '2027-02-21'], ['2027-04-03', '2027-04-18'], ['2027-07-03', '2027-08-31']];
export const XLSX_URL = 'https://cdn.jsdelivr.net/npm/xlsx-js-style@1.2.0/dist/xlsx.bundle.js';

// ---------- état ----------
export const S = {
  session: null, me: null, mems: [], clubs: {}, clubId: store.get('pc_club'), tab: 0, view: null,
  members: [], names: {}, nicks: {}, phones: {}, teams: [], events: [], resp: [], groups: [], lastMsgs: [],
  msgs: [], polls: [], votes: [], gmembers: [], roster: [], players: [], pparents: [], padmin: [], att: [], pteams: [],
  docs: [], fees: [], areas: [], annonces: [], annRead: new Set(), missions: [], signups: [], overview: [], discounts: [], hidden: [], trash: [], previews: {}, payments: [], follows: [], cteams: [], unread: {}, myGroups: [], contacts: [], myContact: null,
  authMode: 'login', onb: null, join: { code: '', role: 'supporteur', teams: [] },
  rq: { role: 'joueur', team: '', open: false }, form: null, del: null, sel: null,
  updated: null, online: navigator.onLine, channel: null,
};

// ---------- registre des écrans et des actions (rempli par chaque module) ----------
export const ACTIONS = {}, FORMS = {}, INPUTS = [], CHANGES = [];
export const hooks = { render: () => {}, refresh: async () => {} };
export const render = (keep) => hooks.render(keep);
export const refresh = (msg) => hooks.refresh(msg);

// ---------- outils ----------
export function toast(m, ms = 3200) { const t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), ms); }
// 5.2.0 (n° 171) : « correspondant » devient « contact » dans les messages de la base
export async function run(p, ok) {
  if (!navigator.onLine) { toast('Hors connexion : réessaie quand le réseau revient.'); return null; }
  const { data, error } = await p;
  if (error) { console.error(error); toast(error.message ? error.message.replace(/^[A-Za-z0-9_]+: /, '').replace(/([Cc])orrespondants? (licences|rencontres)/g, (m, c, w) => (m.includes('ants') ? 'contacts ' : (c === 'C' ? 'Contact ' : 'contact ')) + w) : 'Action impossible'); return null; }
  if (ok) toast(ok);
  return data ?? true;
}
// Confirmation en deux temps : premier toucher = « Confirmer … », second = action
// (l'aiguillage des actions met de côté la confirmation en cours dans S.delPrev avant chaque toucher)
export function armed(key) { if (S.delPrev !== key) { S.del = key; render(true); return false; } S.del = null; return true; }
export const isArmed = (key) => S.del === key;

export const hm = (d = new Date()) => d.getHours() + ' h ' + String(d.getMinutes()).padStart(2, '0');
export const fmtDate = (iso) => { const s = new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); return s.charAt(0).toUpperCase() + s.slice(1) + ' · ' + hm(new Date(iso)); };
// N° 80 : durée d'un rendez-vous (par défaut selon le type) et heure de fin
export const DEF_DUR = { Entraînement: 90, Match: 120, Plateau: 180, Tournoi: 360, Événement: 120, Réunion: 120, AG: 120 };
export const durOf = (e) => (e.all_day ? null : +e.duration_min || DEF_DUR[e.type] || 120);
export const endOf = (e) => { if (e.all_day) { const d = new Date(e.starts_at); d.setHours(23, 59, 0, 0); return d; } return new Date(new Date(e.starts_at).getTime() + durOf(e) * 60000); };
export const timeRange = (e) => (e.all_day ? 'toute la journée' : hm(new Date(e.starts_at)) + ' – ' + hm(endOf(e)));
export const fmtDur = (m) => { const h = Math.floor(m / 60), r = m % 60; return h ? h + ' h' + (r ? ' ' + String(r).padStart(2, '0') : '') : r + ' min'; };
export const fmtShort = (iso) => { const d = new Date(iso); return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' + hm(d); };
export const fmtDay = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
export const localDay = (d) => d.toLocaleDateString('sv-SE');
export const inHolidays = (day) => HOLIDAYS_ZONE_C.some(([a, b]) => day >= a && day <= b);
export const toLocalInput = (d) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
export const num = (x) => { const s = String(x ?? '').replace(/[€\s]/g, '').replace(',', '.'); return s === '' || !isFinite(+s) ? null : +s; };
export const niceFirst = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
export const niceLast = (s) => { const t = String(s || '').trim().replace(/\s+/g, ' '); return t ? t[0].toUpperCase() + t.slice(1) : ''; };
export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
export const initials = (n) => String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
export function lum(hex) { const n = parseInt(String(hex).slice(1), 16), f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); }
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// Texte lisible sur une couleur de club : blanc si le contraste atteint 4,5:1, sinon encre
export const onColor = (hex) => (contrast(hex, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#11162E');
export function download(blob, fname) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
export function loadJs(u) { return new Promise((ok, ko) => { if (document.querySelector(`script[src="${u}"]`) && (window.XLSX || window.Tesseract)) return ok(); const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => ko(new Error('Bibliothèque non chargée')); document.head.appendChild(s); }); }
export const toDataUrl = (f) => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r.readAsDataURL(f); });
export const plural = (n, one, many) => n + ' ' + (n > 1 ? many || one + 's' : one);

// ---------- qui suis-je dans le club affiché ----------
export const club = () => S.clubs[S.clubId];
export const myMem = () => S.mems.filter((m) => m.club_id === S.clubId);
export const active = () => myMem().filter((m) => m.status === 'active');
export const isActive = () => active().length > 0;
export const activeIn = (cid) => S.mems.some((m) => m.club_id === cid && m.status === 'active'); // n° 378
export const isBoard = () => active().some((m) => ['president', 'bureau'].includes(m.role));
export const isPresident = () => active().some((m) => m.role === 'president');
export const coachTeams = () => [...new Set(active().filter((m) => m.role === 'coach' && m.team_id).map((m) => m.team_id))];
export const coachOf = (tid) => !!tid && coachTeams().includes(tid);
export const isCoach = () => active().some((m) => m.role === 'coach');
export const isStaff = () => isBoard() || isCoach();
// bêta 2.9.10 · n° 358 : le référent a une adhésion de coach (referent = true) : les droits du coach, sans Carnet du coach ni « Mes heures »
const coachMems = (tid) => active().filter((m) => m.role === 'coach' && (tid === undefined || m.team_id === tid));
// bêta 2.9.18 · n° 371 : les coachs d'une équipe, toujours dans le même ordre : coach (ou référent), puis coachs assistants ; à rôle égal, par ordre alphabétique
export const coachIdsOf = (tid) => {
  const rank = new Map(); S.members.filter((m) => m.role === 'coach' && m.status === 'active' && m.team_id === tid).forEach((m) => rank.set(m.user_id, Math.min(rank.get(m.user_id) ?? 1, m.assistant ? 1 : 0)));
  return [...rank.keys()].sort((a, b) => rank.get(a) - rank.get(b) || name(a).localeCompare(name(b), 'fr'));
};
export const refOn = (tid) => !!tid && coachMems(tid).length > 0 && coachMems(tid).every((m) => m.referent); // référent (et pas coach) de cette équipe
export const coachOn = (tid) => !!tid && coachMems(tid).some((m) => !m.referent); // vrai coach de cette équipe
export const carnetOn = (tid) => moduleOn('carnet') && coachOn(tid); // et le sport du club a un Carnet du coach (n° 368)
export const fullCoach = () => coachMems().some((m) => !m.referent); // vrai coach d'au moins une équipe
export const refOnly = () => isCoach() && !fullCoach(); // référent seulement
export const myTeamIds = () => [...new Set(active().filter((m) => m.team_id).map((m) => m.team_id).concat(myPlayers().flatMap((p) => teamsOfPlayer(p))))];
export const name = (id) => S.names[id] || 'Membre';
export const nick = (id) => S.nicks[id] || name(id);
export const shortName = (full) => { const p = String(full || '').trim().split(/\s+/); return p.length > 1 ? p[0] + ' ' + p[p.length - 1][0].toUpperCase() + '.' : p[0] || ''; };
export const team = (id) => S.teams.find((t) => t.id === id);
// 5.2.1 : tag « Entente » sur les équipes en entente avec un autre club (confirmée ou en attente)
const ENT = { acceptee: ['Entente', 'blue'], demandee: ['Entente · en attente', 'wait'], invitee: ['Entente · club invité', 'wait'] };
export const entTag = (id) => {
  const t = team(id), o = (S.entNames || {})[id]; // n° 78 : « Entente · Boissy Basket 91 » (le nom de l'autre club), dans les deux clubs
  if (t?.foreign || (o && t?.partner_state === 'acceptee')) return ` <span class="pill blue">Entente${o ? ' · ' + esc(o) : ''}</span>`;
  const e = ENT[t?.partner_state]; return e ? ` <span class="pill ${e[1]}">${e[0]}</span>` : '';
};
export const isForeignTeam = (id) => !!team(id)?.foreign; // équipe d'un autre club, en entente avec le nôtre
export const teamName = (id) => team(id)?.name || '';
export const teamsLabel = (ids) => (ids || []).map(teamName).filter(Boolean).join(', ');
// N° 109 et 111 : catégorie et genre d'une équipe (« U9 F »), jamais son nom, qui peut être un nom interne (« Les Reines »)
const GENRE = { Féminine: 'F', Masculine: 'M', Mixte: 'mixte' };
export const catGender = (t) => (t ? [String(t.category || '').trim(), GENRE[t.gender] || ''].filter(Boolean).join(' ') : '');
export const catsLabel = (ids) => [...new Set((ids || []).map((id) => catGender(team(id))).filter(Boolean))].join(', ');
export const pl = (id) => S.players.find((p) => p.id === id) || (S.xplayers || []).find((p) => p.id === id);
// bêta 1.6.0 · n° 78 : un joueur de l'autre club d'une équipe en entente s'affiche en « Prénom N. »
export const pname = (p) => (p.foreign ? shortName(p.first_name + ' ' + (p.last_name || '')) : (p.first_name + ' ' + (p.last_name || '')).trim());
export const adminOf = (pid) => S.padmin.find((a) => a.player_id === pid);
export const parentsOf = (pid) => S.pparents.filter((x) => x.player_id === pid).map((x) => x.user_id);
export const isParentOf = (pid) => parentsOf(pid).includes(S.me.id);
export const teamsOfPlayer = (p) => [p.team_id, ...S.pteams.filter((x) => x.player_id === p.id).map((x) => x.team_id)].filter(Boolean);
export const inTeam = (p, tid) => teamsOfPlayer(p).includes(tid);
export const myPlayers = () => S.players.filter((p) => isParentOf(p.id) || p.user_id === S.me.id);
// n° 51 : ma propre fiche n'est jamais « un enfant », même si un lien parent existe par erreur
export const myKids = () => S.players.filter((p) => isParentOf(p.id) && p.user_id !== S.me.id);
export const mySelf = () => S.players.filter((p) => p.user_id === S.me.id);
export const myKidsIn = (tids) => myKids().filter((p) => tids.some((t) => inTeam(p, t)));
export const iPlayIn = (tids) => active().some((m) => m.role === 'joueur' && tids.includes(m.team_id)) || S.players.some((p) => p.user_id === S.me.id && tids.some((t) => inTeam(p, t)));
export const playersOfTeam = (tid) => S.players.concat(S.xplayers || []).filter((p) => inTeam(p, tid)); // n° 78 : joueurs de l'autre club de l'entente compris
export const canManagePlayer = (p) => isBoard() || teamsOfPlayer(p).some(coachOf);
export function isMajor(p) {
  if (!p.birth_date) return false;   // mineur par défaut si la date manque
  const b = new Date(p.birth_date), n = new Date();
  return n.getFullYear() - b.getFullYear() - (n < new Date(n.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0) >= 18;
}
// N° 55 : rubriques du bureau (tresorerie, secretariat, technique, communication, evenements), calculées par la base
export const hasArea = (a) => (S.areas || []).includes(a);
// bêta 1.6.0 · n° 286 : les statistiques de toutes les équipes, dans l'espace président : président, vice-président, directeur technique (rubrique Technique)
export const isVP = () => active().some((m) => m.role === 'bureau' && m.fonction === 'Vice-président');
export const canAllStats = () => isPresident() || isVP() || hasArea('technique');
export const AREAS = { tresorerie: 'Trésorerie', secretariat: 'Secrétariat', technique: 'Technique', communication: 'Communication', evenements: 'Événements', vitrine: 'Vitrine' }; // bêta 1.9.0 · n° 311 : accès « vitrine »
export const FONCTIONS = ['Vice-président', 'Secrétaire', 'Secrétaire adjoint', 'Trésorier', 'Trésorier adjoint', 'Directeur technique', 'Correspondant rencontres', 'Correspondant licences', 'Chargé de communication', 'Responsable événements', 'Responsable sponsoring', 'Responsable vitrine', 'Gestionnaire de l\'appli', 'Membre du bureau']; // bêta 1.10.0 : « Gestionnaire de l'appli » (claude/75)
// Casquettes de l'espace (charte du 31 octobre) : Coach, Président, chaque fonction du bureau
// N° 100 : un coach de plusieurs équipes a une casquette par équipe (« Coach U9 », « Coach Reines », clé « coach:<équipe> ») ;
// un coach d'une seule équipe garde la casquette « coach », comme avant.
export function casquettes() {
  const l = [], ct = coachTeams().filter((t) => S.teams.some((x) => x.id === t && !x.deleted_at));
  // n° 113 (3.10.0) : une seule casquette « Coach » ; avec plusieurs équipes, elle ouvre la liste des équipes (niveau 2),
  // avec une seule équipe, l'espace de l'équipe directement (niveau 3)
  if (ct.length) l.push({ k: 'coach', label: refOnly() ? 'Référent' : 'Coach', pill: refOnly() ? 'Référent' : 'Coach', teams: ct }); // 5.8.0 · n° 211 : le bouton s'appelle « Coach » ; il ouvre l'équipe, ou la liste des équipes
  if (isPresident()) l.push({ k: 'president', label: 'Président', pill: 'Président' });
  active().filter((m) => m.role === 'bureau').forEach((m) => { const f = m.fonction || 'Membre du bureau'; if (!l.some((x) => x.k === 'f:' + f)) l.push({ k: 'f:' + f, label: fonctionLabel(m), pill: f === 'Membre du bureau' ? (m.title || 'Bureau') : f.replace(/ adjoint$/, '').replace('Responsable ', '').replace('Chargé de ', '') }); });
  // bêta 1.11.0 (claude/75 E) : « Mon profil » (joueur) et « Mes enfants » (parent de joueur) sont des rôles, rangés après les autres
  if (mySelf().length) l.push({ k: 'moi', label: 'Mon profil', pill: 'Mon profil' });
  if (myKids().length) l.push({ k: 'enfants', label: 'Mes enfants', pill: 'Mes enfants' });
  return l;
}
export const isCoachCasq = (k) => k === 'coach' || String(k || '').startsWith('coach:');
// 4.4.0 (n° 114) : coordonnées des familles masquées au Directeur technique par le président (vérifié aussi par la base)
export const contactsHidden = () => club()?.tech_sees_contacts === false && !isPresident() && myFonctions().includes('Directeur technique') && !['secretariat', 'tresorerie', 'licences'].some((a) => S.areas.includes(a));
export const myFonctions = () => active().filter((m) => m.role === 'bureau').map((m) => m.fonction || 'Membre du bureau');
export function canValidate(m) {
  if (m.user_id === S.me.id) return false;
  if (isPresident()) return true;
  if (['joueur', 'parent', 'supporteur'].includes(m.role) && hasArea('secretariat')) return true;
  if (m.role === 'coach' && (hasArea('secretariat') || hasArea('technique'))) return true;
  return ['joueur', 'parent'].includes(m.role) && !!m.team_id && coachOf(m.team_id);
}
// 5.2.1 : après une suppression, retour à l'écran d'avant (et non à l'Accueil) ; l'élément supprimé est aussi retiré de la pile
export function backAfterDelete(type, id) {
  S.stack = (S.stack || []).filter((v) => !(v.type === type && (id === undefined || v.id === id)));
  const v = S.stack.pop() || null; if (v) delete v._y;
  S.view = v; S.form = null; S.noStack = true;
}
export const toValidate = () => S.members.filter((m) => m.status === 'pending' && canValidate(m));
// N° 32 : rang dans le club (président 3, bureau 2, coach 1, autres 0), comme dans la base
const RANKS = { president: 3, bureau: 2, coach: 1 };
export const rankOf = (u) => Math.max(0, ...S.members.filter((m) => m.user_id === u && m.status === 'active').map((m) => RANKS[m.role] || 0));
export const myRank = () => Math.max(0, ...active().map((m) => RANKS[m.role] || 0));
export const outranks = (u) => !u || u === S.me.id || rankOf(u) < myRank();
export const canAdminPlayer = (p) => isBoard() && (!p.user_id || p.user_id === S.me.id || rankOf(p.user_id) < myRank());
export const follows = (tid) => S.follows.includes(tid);
export const evTeams = (e) => e.team_ids || [];

// ---------- chargement ----------
export async function loadNames(ids) {
  ids = [...new Set(ids)].filter((u) => u && !S.names[u]); if (!ids.length) return;
  const r = await sb.from('profiles').select('id,full_name,nickname').in('id', ids);
  (r.data || []).forEach((p) => { S.names[p.id] = p.full_name || 'Membre'; S.nicks[p.id] = p.nickname || ''; });
}
export async function loadMe() {
  const uid = S.session.user.id;
  const [prof, mems, adm, acct] = await Promise.all([sb.rpc('my_profile'), sb.from('memberships').select('*').eq('user_id', uid), sb.rpc('is_app_admin'), sb.rpc('admin_account')]);
  S.me = prof.data || { id: uid, full_name: '', first_name: '', last_name: '' };
  S.mems = mems.data || [];
  // bêta 1.2.0 : si une des deux vérifications échoue (réseau coupé un instant, jeton en cours de renouvellement),
  // on garde l'état d'avant au lieu de faire repasser l'administrateur sur l'écran « sans club »
  // bêta 1.3.0 · n° 269 : l'état gardé n'a de sens que pour le MÊME compte ; après un changement de profil de test, on redemande une fois
  let [a1, a2] = [adm, acct];
  if ((a1?.error || a2?.error) && S.adminUid !== uid) { await new Promise((r) => setTimeout(r, 700)); [a1, a2] = await Promise.all([sb.rpc('is_app_admin'), sb.rpc('admin_account')]); }
  if (!a1?.error && !a2?.error) {
    S.isAdmin = a1?.data === true; // n° 86 : administrateur mypocketclub (demandes de schéma, n° 96 : demandes de clubs)
    S.adminAcct = S.isAdmin || a2?.data === true; // 5.6.0 · n° 202 : compte administrateur ; S.isAdmin seulement après le code à 6 chiffres (double vérification)
    S.adminUid = uid;
  } else if (S.adminUid !== uid) { S.isAdmin = false; S.adminAcct = false; }
  const ids = [...new Set(S.mems.map((m) => m.club_id))];
  S.clubs = {};
  if (ids.length) { const { data } = await sb.from('clubs').select('*').in('id', ids); (data || []).forEach((c) => (S.clubs[c.id] = c)); }
  // bêta 2.9.20 · n° 378 : un club où ma demande attend encore ne s'ouvre pas à la place d'un club dont je suis membre
  if (!S.clubs[S.clubId] || !activeIn(S.clubId)) { const act = S.mems.find((m) => m.status === 'active' && S.clubs[m.club_id]); if (act) S.clubId = act.club_id; else if (!S.clubs[S.clubId]) S.clubId = ids[0] || null; }
  if (S.clubId) store.set('pc_club', S.clubId);
}
// 4.4.0 (n° 114) : la table des fiches ne donne plus les coordonnées (contact du parent importé, contact d'urgence)
const PLAYER_COLS = 'id,club_id,team_id,user_id,first_name,last_name,birth_date,consents,deleted_at,deleted_by,created_by,created_at,from_partner,position,apparel_size,photo_path'; // bêta 1.10.0 : poste, taille, photo
const inList = (q, col, ids) => (ids.length ? q.in(col, ids) : Promise.resolve({ data: [] }));
export async function loadClub() {
  if (!S.clubId || !isActive()) return;
  const cid = S.clubId, since = new Date(Date.now() - 30 * 864e5).toISOString();
  const [mem, teams, evs, grps, roster, plr, docs, fees, hid] = await Promise.all([
    sb.from('memberships').select('*').eq('club_id', cid),
    sb.from('teams').select('*').or(`club_id.eq.${cid},partner_club_id.eq.${cid}`).order('name'), // n° 78 : équipes en entente acceptée d'un autre club (la base ne donne que celles-là)
    sb.from('events').select('*').eq('club_id', cid).gte('starts_at', since).order('starts_at').limit(400),
    sb.from('groups').select('*').eq('club_id', cid).order('created_at', { ascending: false }),
    sb.rpc('club_roster', { p_club: cid }),
    sb.from('players').select(PLAYER_COLS).eq('club_id', cid).order('last_name'), // 4.4.0 : coordonnées lues par player_contacts
    sb.from('club_docs').select('id,kind,file_name,created_at').eq('club_id', cid),
    sb.from('fee_grid').select('*').eq('club_id', cid),
    sb.from('event_hidden').select('*').eq('user_id', S.me.id),
  ]);
  S.members = mem.data || []; S.teams = teams.data || []; S.events = evs.data || []; S.groups = grps.data || [];
  S.roster = roster.data || []; S.players = plr.data || []; S.docs = docs.data || []; S.fees = fees.data || []; S.hidden = hid.data || [];
  S.roster.forEach((x) => { if (x.user_id) S.names[x.user_id] = (x.first_name + ' ' + (x.last_name || '')).trim(); });
  // bêta 1.6.0 · n° 78 : équipe en entente, vue dans les deux clubs : ses rendez-vous (enregistrés au club porteur)
  // et les fiches de l'autre club (selon les droits de la base), à part de S.players (licences, cotisations, décomptes restent au club)
  S.teams = S.teams.filter((t) => t.club_id === cid || t.partner_state === 'acceptee');
  S.teams.forEach((t) => { t.foreign = t.club_id !== cid; });
  const xt = S.teams.filter((t) => t.foreign).map((t) => t.id), et = S.teams.filter((t) => t.partner_state === 'acceptee').map((t) => t.id);
  // bêta 1.7.1 · n° 78 : groupes d'équipe communs aux deux clubs (rangés au club qui porte l'équipe) et coordonnées des joueurs de l'autre club
  const xclubs = [...new Set(S.teams.filter((t) => t.partner_state === 'acceptee').map((t) => (t.foreign ? t.club_id : t.partner_club_id)).filter(Boolean))];
  const [xe, xp, en, xg, ...xpc] = await Promise.all([
    xt.length ? sb.from('events').select('*').overlaps('team_ids', xt).neq('club_id', cid).gte('starts_at', since).order('starts_at').limit(200) : Promise.resolve({ data: [] }),
    et.length ? sb.from('players').select(PLAYER_COLS).in('team_id', et).neq('club_id', cid).is('deleted_at', null).order('last_name') : Promise.resolve({ data: [] }),
    et.length ? sb.rpc('entente_names', { p_club: cid }) : Promise.resolve({ data: [] }),
    xt.length ? sb.from('groups').select('*').in('team_id', xt).order('created_at', { ascending: false }) : Promise.resolve({ data: [] }),
    ...xclubs.map((c) => sb.rpc('player_contacts', { p_club: c })),
  ]);
  if ((xg.data || []).length) { const seen = new Set(S.groups.map((g) => g.id)); S.groups = S.groups.concat((xg.data || []).filter((g) => !seen.has(g.id))); }
  if ((xe.data || []).length) { const seen = new Set(S.events.map((e) => e.id)); S.events = S.events.concat((xe.data || []).filter((e) => !seen.has(e.id))).sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at)); }
  const xpcm = new Map(xpc.flatMap((r) => (Array.isArray(r?.data) ? r.data : [])).map((x) => [x.id, x]));
  S.xplayers = (xp.data || []).map((p) => { const x = xpcm.get(p.id); return { ...p, foreign: true, parent_email: x?.parent_email || null, parent_phone: x?.parent_phone || null, emergency_name: x?.emergency_name || null, emergency_phone: x?.emergency_phone || null }; });
  S.entNames = Object.fromEntries((Array.isArray(en.data) ? en.data : []).map((x) => [x.team_id, x.other_club]));
  const pids = S.players.map((p) => p.id).concat(S.xplayers.map((p) => p.id)), eids = S.events.map((e) => e.id), gids = S.groups.map((g) => g.id);
  const [pp, pa, at, pt, rs, lm, dc, pay, fol, ct, mg, cl, gp, mc] = await Promise.all([
    inList(sb.from('player_parents').select('*'), 'player_id', pids),
    inList(sb.from('player_admin').select('*'), 'player_id', pids),
    inList(sb.from('attendance').select('*'), 'player_id', pids),
    inList(sb.from('player_teams').select('*'), 'player_id', pids),
    inList(sb.from('event_responses').select('*'), 'event_id', eids),
    gids.length ? sb.from('messages').select('*').in('group_id', gids).order('created_at', { ascending: false }).limit(10) : Promise.resolve({ data: [] }),
    isBoard() ? inList(sb.from('player_discount').select('*'), 'player_id', pids) : Promise.resolve({ data: [] }),
    inList(sb.from('player_payments').select('*').order('paid_at'), 'player_id', pids),
    sb.from('team_follows').select('team_id').eq('user_id', S.me.id),
    sb.rpc('club_teams', { p_club: cid }),
    gids.length ? sb.from('group_members').select('*').eq('user_id', S.me.id).in('group_id', gids) : Promise.resolve({ data: [] }),
    sb.rpc('club_contacts_list', { p_club: cid }),
    sb.rpc('group_previews', { p_club: cid }),
    sb.from('club_contacts').select('*').eq('club_id', cid).eq('user_id', S.me.id).maybeSingle(),
  ]);
  // bêta 1.12.1 · n° 325 (changement de club trop long) : les demandes indépendantes partent ensemble, en trois vagues au lieu d'une douzaine
  // (les convocations reçues sont lues par js/v42.js : la lecture en double d'ici est retirée)
  const clubIds = [...new Set(S.mems.filter((m) => m.status === 'active').map((m) => m.club_id))];
  const [ar, an, anr, mis, pc, hc, hf, up, ov, ccd, cst, pn] = await Promise.all([
    sb.rpc('my_areas', { c: cid }),
    sb.from('announcements').select('*').eq('club_id', cid).is('deleted_at', null).order('created_at', { ascending: false }).limit(60),
    sb.from('announcement_reads').select('announcement_id').eq('user_id', S.me.id),
    inList(sb.from('event_missions').select('*').order('position'), 'event_id', eids),
    sb.rpc('player_contacts', { p_club: cid }),
    sb.from('hours_checks').select('*').eq('club_id', cid).order('month', { ascending: false }).limit(12),
    sb.from('hours_confirms').select('*'),
    sb.from('user_prefs').select('*').eq('user_id', S.me.id),
    clubIds.length > 1 ? sb.rpc('my_clubs_overview') : Promise.resolve({ data: [] }),
    sb.rpc('contact_card', { p_club: cid }), // n° 122 : contact du club selon la fonction attribuée
    sb.rpc('my_contact_state', { p_club: cid }), // et mon choix de coordonnées pour mes fonctions du moment
    inList(sb.from('player_numbers').select('*'), 'player_id', pids), // bêta 1.10.0 : numéros de maillot
  ]);
  S.areas = ar.data || []; S.annonces = an.data || []; S.missions = mis.data || [];
  // 4.4.0 (n° 114) : coordonnées des fiches (sauf pour le Directeur technique si le président les masque) ;
  // licences du Secrétariat et du contact licences, sans les montants (« cotisation à jour » si le président l'active)
  const lic0 = (S.areas.includes('secretariat') || S.areas.includes('licences')) && !S.areas.includes('tresorerie');
  const evts = S.areas.includes('evenements'), none = Promise.resolve({ data: [] }), nul = Promise.resolve({ data: null });
  const mids = S.missions.map((m) => m.id), yids = S.missions.filter((m) => m.youth).map((m) => m.id);
  const [lc, pt2, sg, ys, oo, vs, va] = await Promise.all([
    lic0 ? sb.rpc('club_licences', { p_club: cid }) : none,
    isPresident() || S.areas.includes('technique') ? sb.rpc('partner_teams', { p_club: cid }) : none, // 3.5.0 : ententes reçues (n° 78)
    mids.length ? sb.from('mission_signups').select('*').in('mission_id', mids) : none,
    yids.length ? sb.from('mission_youth_signups').select('*').in('mission_id', yids) : none, // n° 142 : jeunes dès U13
    evts ? sb.rpc('volunteer_optouts', { p_club: cid }) : none, // n° 66 : rubrique Événements seulement
    evts ? sb.rpc('volunteer_stats', { p_club: cid }) : nul,
    evts ? sb.rpc('volunteer_ask_state', { p_club: cid }) : nul,
  ]);
  const pcm = new Map((Array.isArray(pc.data) ? pc.data : []).map((x) => [x.id, x]));
  S.players.forEach((p) => { const x = pcm.get(p.id); Object.assign(p, { parent_email: x?.parent_email || null, parent_phone: x?.parent_phone || null, emergency_name: x?.emergency_name || null, emergency_phone: x?.emergency_phone || null }); });
  S.licRows = Array.isArray(lc.data) ? lc.data : [];
  // 3.5.0 : vérification des heures (n° 75), ordre des blocs des espaces (n° 76), ententes reçues (n° 78)
  S.hchecks = hc.data || []; S.hconf = hf.data || []; S.partnerTeams = Array.isArray(pt2.data) ? pt2.data : [];
  S.prefs = {}; (up.data || []).forEach((x) => (S.prefs[x.key] = x.value)); S.annRead = new Set((anr.data || []).map((x) => x.announcement_id));
  S.signups = sg.data || []; S.ysignups = ys.data || [];
  S.optouts = Array.isArray(oo.data) ? oo.data : [];
  S.vstats = vs.data || null;
  S.vask = va.data && typeof va.data === 'object' ? va.data : null; // n° 142 : qui n'a pas répondu à l'encart bénévole
  S.overview = ov.data || [];
  S.payments = pay.data || []; S.follows = (fol.data || []).map((x) => x.team_id); S.cteams = ct.data || []; S.myGroups = mg.data || [];
  S.contacts = cl.data || []; S.myContact = mc.data || null;
  S.ccard = ccd.data && typeof ccd.data === 'object' ? ccd.data : null; S.cstate = cst.data && typeof cst.data === 'object' && Array.isArray(cst.data.roles) ? cst.data : null;
  S.previews = {}; (gp.data || []).forEach((x) => (S.previews[x.group_id] = x));
  S.pparents = pp.data || []; S.padmin = pa.data || []; S.att = at.data || []; S.pteams = pt.data || [];
  S.pnums = pn.error ? [] : pn.data || [];
  if (hooks.playerCacheReset) hooks.playerCacheReset();
  if (hooks.vitInReset) hooks.vitInReset(); // bêta 1.12.0 : la vitrine (classements, calendrier) est relue à chaque actualisation
  // 4.4.0 : une ligne de licence sans montant (nofee) pour chaque fiche dont la cotisation n'est pas lisible
  const seen = new Set(S.padmin.map((a) => a.player_id));
  S.licRows.forEach((r) => { if (!seen.has(r.player_id)) S.padmin.push({ player_id: r.player_id, licence_state: r.licence_state, licence_number: r.licence_number, health_doc: r.health_doc, fee_ok: r.fee_ok, nofee: true }); });
  S.resp = rs.data || []; S.lastMsgs = lm.data || []; S.discounts = dc.data || [];
  const uids = S.members.map((m) => m.user_id).concat(S.pparents.map((x) => x.user_id), S.lastMsgs.map((m) => m.user_id), S.resp.map((r) => r.user_id), S.signups.map((x) => x.user_id), S.annonces.map((a) => a.created_by), (gp.data || []).map((x) => x.user_id));
  // n° 36 : messages non lus par groupe (depuis la dernière ouverture) ; noms, téléphones : ensemble
  const since0 = S.myGroups.map((g) => g.last_read_at).sort()[0];
  const [un, ph] = await Promise.all([
    S.myGroups.length ? sb.from('messages').select('id,group_id,created_at,user_id').in('group_id', S.myGroups.map((g) => g.group_id)).gt('created_at', since0).neq('user_id', S.me.id).limit(500) : none,
    sb.rpc('phones_for', { p_ids: [...new Set(uids)] }),
    loadNames(uids),
  ]);
  S.unread = {};
  (un.data || []).forEach((m) => { const g = S.myGroups.find((x) => x.group_id === m.group_id); if (g && m.created_at > g.last_read_at) S.unread[m.group_id] = (S.unread[m.group_id] || 0) + 1; });
  S.phones = {}; (ph.data || []).forEach((x) => (S.phones[x.id] = x.phone));
  S.updated = hm();
}
export async function loadGroup(gid) {
  const [m, p, gm] = await Promise.all([
    sb.from('messages').select('*').eq('group_id', gid).order('created_at').limit(200),
    sb.from('polls').select('*').eq('group_id', gid).order('created_at'),
    sb.from('group_members').select('*').eq('group_id', gid),
  ]);
  S.msgs = m.data || []; S.polls = p.data || []; S.gmembers = gm.data || [];
  await loadNames(S.gmembers.map((x) => x.user_id).concat(S.msgs.map((x) => x.user_id), S.polls.map((x) => x.deleted_by), S.polls.map((x) => x.created_by)));
  const pids = S.polls.filter((x) => !x.deleted_at).map((x) => x.id);
  S.votes = pids.length ? ((await sb.from('poll_votes').select('*').in('poll_id', pids)).data || []) : [];
}
// Mise à jour automatique : si une nouvelle version est en ligne, l'application se recharge seule
export async function checkVersion() {
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' }), j = await r.json();
    if (j.version && j.version !== VERSION && !sessionStorage.getItem('pc_rl_' + j.version)) { sessionStorage.setItem('pc_rl_' + j.version, '1'); location.reload(); return true; }
  } catch { /* hors ligne */ }
  return false;
}
