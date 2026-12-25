
// bêta 1.2.0 · n° 245 : contacts fictifs du mini-CRM (personnes imaginaires, jamais de vraies données)
(() => {
  const d = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('sv-SE');
  window.__CRMEV = { 'k-1': [{ id: 'e-1', at: new Date().toISOString(), kind: 'presentation_live', summary: 'Présentation en direct, intérêt fort', source: 'claude' }, { id: 'e-0', at: new Date(Date.now() - 3 * 864e5).toISOString(), kind: 'mail_envoye', summary: 'Premier e-mail', source: 'manuel' }], 'k-2': [], 'k-3': [], 'k-4': [] };
  window.__crmSeed = () => [
    { id: 'k-1', org: 'Club Exemple Volley', contact_name: 'Camille Test', contact_role: 'présidente', contact_email: '', sport: 'Volley', city: 'Exempleville', stage: 'prospect', interest: 2, current_tool: 'Outil A', wants: '1 équipe, 1 saison', next_action: 'Proposer le test', next_at: d(7), lost_reason: '', club_id: null, created_at: '2026-11-01T10:00:00Z', updated_at: '2026-11-10T10:00:00Z' },
    { id: 'k-2', org: 'Basket Imaginaire', contact_name: 'Alex Fictif', contact_role: '', contact_email: '', sport: 'Basket', city: '', stage: 'prospect', interest: 1, current_tool: 'Outil B', wants: '', next_action: 'Relancer par e-mail', next_at: d(-3), lost_reason: '', club_id: null, created_at: '2026-11-02T10:00:00Z', updated_at: '2026-11-10T10:00:00Z' },
    { id: 'k-3', org: 'Association Modèle', contact_name: '', contact_role: '', contact_email: '', sport: 'Basket', city: '', stage: 'prospect', interest: 0, current_tool: '', wants: '', next_action: '', next_at: null, lost_reason: '', club_id: null, created_at: '2026-11-03T10:00:00Z', updated_at: '2026-11-03T10:00:00Z' },
    { id: 'k-4', org: 'Club Perdu', contact_name: 'Sam Exemple', contact_role: '', contact_email: '', sport: 'Volley', city: '', stage: 'perdu', interest: 1, current_tool: 'Outil A', wants: '', next_action: '', next_at: null, lost_reason: 'Reste sur son outil', club_id: null, created_at: '2026-10-03T10:00:00Z', updated_at: '2026-10-03T10:00:00Z' }];
})();
// Faux client Supabase pour tester les écrans dans un navigateur sans réseau (données fictives, en mémoire).
// Ne vérifie aucun droit : les droits sont testés sur la vraie base par tests/vie_de_club.py.
const uid = () => crypto.randomUUID();
const now = Date.now(), at = (d, h = 18) => { const x = new Date(now + d * 864e5); x.setHours(h, 0, 0, 0); return x.toISOString(); };
const ME = 'u-me', C = 'c-1', T9 = 't-u9', T11 = 't-u11', T13 = 't-u13';
const people = { 'u-me': ['Gaël', 'Test'], 'u-pres': ['Céline', 'Présidente'], 'u-c11': ['Karim', 'Coach'], 'u-p1': ['Nina', 'Parent'], 'u-p2': ['Hugo', 'Parent'], 'u-s1': ['Léa', 'Supportrice'] };
const D = {
  profiles: Object.entries(people).map(([id, [f, l]]) => ({ id, first_name: f, last_name: l, full_name: f + ' ' + l, nickname: null, phone: id === ME ? '06 00 00 00 00' : '06 11 22 33 44', cgu_version: '1.8-2026-12-04', optin_emails: false, show_all_club: false, deleted_at: null })),
  clubs: [{ id: 'c-3', name: 'Palaiseau Basket', city: 'Palaiseau', sport: 'Basket-ball', color1: '#123A7A', color2: '#E2001A', crest_bg: null, logo: null, custom_header: false, join_code: 'PP3CD4EF', public_listed: true, created_at: at(-90) }, { id: 'c-2', name: 'Volley Ailleurs', city: 'Ailleurs', sport: 'Volley-ball', color1: '#0F1A3A', color2: '#FF5B14', crest_bg: null, logo: null, custom_header: false, join_code: 'ZZ3CD4EF', created_at: at(-60) }, { id: C, default_missions: [{ label: 'Arbitre', slots: 2 }, { label: 'Table de marque', slots: 2 }, { label: 'Aide', slots: 2 }, { label: 'Buvette', slots: 2 }], coach_sees_fees: true, public_listed: true, name: 'BC Testville', city: 'Testville', sport: 'Basket-ball', color1: '#C2410C', color2: '#FFC93C', crest_bg: null, logo: null, custom_header: false, join_code: 'AB3CD4EF', created_at: at(-60) }],
  teams: [
    { id: T9, club_id: C, name: 'U9', category: 'U9', gender: 'Mixte', state: 'Visible', season: '2026-2027', slots: 'Mercredi 17 h 30, gymnase', deleted_at: null },
    { id: T11, club_id: C, name: 'U11', category: 'U11', gender: 'Mixte', state: 'Visible', season: '2026-2027', slots: '', deleted_at: null },
    { id: 't-u15', club_id: C, name: 'U15', category: 'U15', gender: 'Masculine', state: 'Visible', season: '2026-2027', slots: 'Jeudi 18 h', deleted_at: null },
    { id: T13, club_id: C, name: 'U13 F', category: 'U13', gender: 'Féminine', state: 'Fantôme', season: '2026-2027', slots: '', deleted_at: null },
  ],
  memberships: [
    { id: 'm1', club_id: C, user_id: ME, role: 'bureau', fonction: 'Trésorier', team_id: null, status: 'active', created_at: at(-50) },
    { id: 'm9', club_id: 'c-2', user_id: ME, role: 'joueur', team_id: null, status: 'active', created_at: at(-20) },
    { id: 'm2', club_id: C, user_id: ME, role: 'coach', team_id: T9, status: 'active', created_at: at(-50), assistant: false },
    { id: 'm3', club_id: C, user_id: ME, role: 'parent', team_id: T11, player_id: 'p-lily', status: 'active', created_at: at(-50) },
    { id: 'm4', club_id: C, user_id: 'u-pres', role: 'president', team_id: null, status: 'active', created_at: at(-60) },
    { id: 'm5', club_id: C, user_id: 'u-c11', role: 'coach', team_id: T11, status: 'active', created_at: at(-40) },
    { id: 'm6', club_id: C, user_id: 'u-p1', role: 'parent', team_id: T9, player_id: 'p-tom', status: 'active', created_at: at(-30) },
    { id: 'm7', club_id: C, user_id: 'u-p2', role: 'parent', team_id: T9, child_first: 'Zoé', child_last: 'Martin', status: 'pending', created_at: at(-1) },
    { id: 'm8', club_id: C, user_id: 'u-s1', role: 'supporteur', team_id: null, status: 'active', created_at: at(-10) },
  ],
  players: [
    { id: 'p-lily', club_id: C, team_id: T11, first_name: 'Lily', last_name: 'Test', birth_date: '2016-03-12', consents: {}, deleted_at: null, created_at: at(-50) },
    { id: 'p-tom', club_id: C, team_id: T9, first_name: 'Tom', last_name: 'Dupont', birth_date: null, consents: { image: { ok: true, at: at(-5) } }, parent_email: 'parent@exemple.fr', parent_phone: '06 12 34 56 78', deleted_at: null, created_at: at(-30) },
    { id: 'p-me', club_id: C, team_id: T11, user_id: ME, first_name: 'Gaël', last_name: 'Test', birth_date: '1985-05-05', consents: {}, deleted_at: null, created_at: at(-50) },
    { id: 'p-ana', club_id: C, team_id: T9, first_name: 'Ana', last_name: 'Leroy', birth_date: '2018-07-01', consents: {}, deleted_at: null, created_at: at(-30) },
  ],
  player_parents: [{ player_id: 'p-me', user_id: ME }, { player_id: 'p-lily', user_id: ME }, { player_id: 'p-tom', user_id: 'u-p1' }],
  player_admin: [{ player_id: 'p-lily', licence_state: 'Licencié', licence_number: 'VT123456', health_doc: true, fee_amount: 160, fee_paid: 160, fee_method: 'Chèque' }, { player_id: 'p-tom', licence_state: 'Préinscrit club', health_doc: false, fee_amount: 150, fee_paid: 50 }, { player_id: 'p-ana', licence_state: 'Préinscrit fédé', health_doc: true, fee_amount: null, fee_paid: 0 }],
  player_teams: [], player_discount: [], fee_grid: [{ id: 'f1', club_id: C, category: 'U9', amount: 150, fed_part: 45, team_id: null }], club_docs: [],
  event_series: [{ id: 's1', club_id: C }, { id: 's2', club_id: C }],
  events: [
    { id: 'e1', club_id: C, audience: 'team', team_ids: [T9], people: [], type: 'Entraînement', title: 'Entraînement U9', starts_at: at(1, 17), place: 'Gymnase de Testville', opponents: '', series_id: 's1', cancelled: false, created_by: ME, updated_at: at(-2) },
    { id: 'e1b', club_id: C, audience: 'team', team_ids: [T9], people: [], type: 'Entraînement', title: 'Entraînement U9', starts_at: at(8, 17), place: 'Gymnase de Testville', opponents: '', series_id: 's1', cancelled: false, created_by: ME, updated_at: at(-2) },
    { id: 'e2', club_id: C, audience: 'team', team_ids: [T11], people: [], type: 'Match', title: 'Match contre Val Vert', starts_at: at(3, 10), place: 'Gymnase de Testville', opponents: 'Val Vert', series_id: null, cancelled: false, created_by: 'u-c11', updated_at: at(-2) },
    { id: 'e3', club_id: C, audience: 'club', team_ids: [], people: [], type: 'AG', title: 'Assemblée générale', starts_at: at(10, 19), place: 'Salle des fêtes', opponents: '', series_id: null, cancelled: false, created_by: 'u-pres', updated_at: at(-2) },
    { id: 'e4', club_id: C, audience: 'team', team_ids: [T9, T11], people: [], type: 'Événement', title: 'Photo U9 et U11', starts_at: at(5, 14), place: '', opponents: '', series_id: null, cancelled: false, created_by: 'u-pres', updated_at: at(-2) },
    { id: 'e6', club_id: C, audience: 'team', team_ids: [T11], people: [], type: 'Entraînement', title: 'Entraînement U11', starts_at: at(2, 18), place: 'Gymnase', opponents: '', series_id: 's2', cancelled: false, created_by: 'u-c11', updated_at: at(-2) },
    { id: 'e6b', club_id: C, audience: 'team', team_ids: [T11], people: [], type: 'Entraînement', title: 'Entraînement U11', starts_at: at(16, 18), place: 'Gymnase', opponents: '', series_id: 's2', cancelled: false, created_by: 'u-c11', updated_at: at(-2) },
    { id: 'e9a', club_id: C, audience: 'team', team_ids: [T11], people: [], type: 'Entraînement', title: 'Entraînement U11 libre', starts_at: at(22, 18), place: 'Gymnase', opponents: '', series_id: null, cancelled: false, created_by: 'u-c11', updated_at: at(-2) },
    { id: 'e9b', club_id: C, audience: 'team', team_ids: [T11], people: [], type: 'Entraînement', title: 'Entraînement U11 libre', starts_at: at(29, 18), place: 'Gymnase', opponents: '', series_id: null, cancelled: false, created_by: 'u-c11', updated_at: at(-2) },
    { id: 'e9c', club_id: C, audience: 'team', team_ids: [T11], people: [], type: 'Entraînement', title: 'Entraînement U11 libre', starts_at: at(36, 18), place: 'Gymnase', opponents: '', series_id: null, cancelled: false, created_by: 'u-c11', updated_at: at(-2) },
    { id: 'e7', club_id: C, audience: 'team', team_ids: [T9], people: [], type: 'Entraînement', title: 'Entraînement U9 passé', starts_at: at(-6, 17), place: 'Gymnase', opponents: '', series_id: null, cancelled: false, created_by: ME, updated_at: at(-8) },
    { id: 'e8', club_id: C, audience: 'team', team_ids: [T9], people: [], type: 'Entraînement', title: 'Entraînement U9 spécial', starts_at: at(4, 17), place: 'Gymnase', opponents: '', series_id: null, cancelled: false, created_by: ME, updated_at: at(-2) },
    { id: 'e5', club_id: C, audience: 'board', team_ids: [], people: [], type: 'Réunion', title: 'Réunion de bureau', starts_at: at(-3, 20), place: '', opponents: '', series_id: null, cancelled: false, created_by: 'u-pres', updated_at: at(-5) },
  ],
  event_responses: [{ id: 'r1', event_id: 'e1', user_id: 'u-p1', player_id: 'p-tom', answer: 'oui' }],
  event_hidden: [], attendance: [],
  groups: [{ id: 'g1', club_id: C, name: 'U9 · Parents et coachs', created_by: ME, created_at: at(-20), last_message_at: at(-1, 9) }, { id: 'g2', club_id: C, name: 'Bureau · trésorerie', created_by: ME, created_at: at(-10), last_message_at: at(-5, 9) }],
  group_members: [{ group_id: 'g2', user_id: ME, muted: false, last_read_at: at(-1) }, { group_id: 'g1', user_id: ME, muted: false, last_read_at: at(-2) }, { group_id: 'g1', user_id: 'u-p1', muted: false, last_read_at: at(-2) }],
  team_follows: [], hours_checks: [], hours_confirms: [], user_prefs: [], player_payments: [{ id: 'pay1', player_id: 'p-tom', amount: 50, method: 'Chèque', paid_at: at(-3) }], club_contacts: [],
  messages: [{ id: 1, group_id: 'g1', user_id: 'u-p1', body: 'Qui peut faire le covoiturage samedi ?', created_at: at(-1, 9) }, { id: 2, group_id: 'g2', user_id: 'u-pres', body: 'Point sur les cotisations jeudi', created_at: at(-5, 9) }],
  polls: [{ id: 'q1', group_id: 'g1', question: 'Présent au plateau ?', created_by: ME, created_at: at(-1), deleted_at: null }],
  poll_votes: [{ poll_id: 'q1', user_id: 'u-p1', answer: 'Présent' }],
  exercises: [
    { id: 'x1', club_id: C, created_by: 'u-c11', sport: 'Basket-ball', title: 'Tirs en ligne', category: 'Technique', duration_min: 15, level: 'U11', description: 'Deux files, tir après dribble.', diagram: [{ k: 'a', x: 30, y: 40 }, { k: 'p', x: 30, y: 40, x2: 50, y2: 20 }], sharing: 'club', public_state: 'none', origin: 'perso', source: '', certified: true, up_count: 1, down_count: 5, deleted_at: null, updated_at: at(-3) },
    { id: 'x2', club_id: 'c-autre', created_by: 'u-autre', sport: 'Tous les sports', title: 'Échauffement en musique', category: 'Échauffement', duration_min: 10, level: '', description: 'Course libre, arrêt au signal.', diagram: [], sharing: 'public', public_state: 'validated', origin: 'ia', source: '', certified: true, up_count: 4, down_count: 0, deleted_at: null, updated_at: at(-9) },
    { id: 'x3', club_id: C, created_by: 'u-c11', sport: 'Basket-ball', title: 'Défense 1 contre 1', category: 'Tactique', duration_min: 20, level: '', description: 'Défense en glissés.', diagram: [], sharing: 'public', public_state: 'pending', origin: 'adapte', source: 'Formation fédérale', certified: true, up_count: 0, down_count: 0, deleted_at: null, updated_at: at(-1) },
  ],
  announcements: [{ id: 'a1', club_id: C, audience: 'club', team_ids: [], people: [], kind: 'annonce', event_id: null, title: 'Gymnase fermé samedi', body: 'Travaux : entraînements déplacés.', created_by: 'u-pres', created_at: at(-1, 12), deleted_at: null }],
  announcement_reads: [], event_missions: [], mission_signups: [], mission_youth_signups: [], board_areas: [],
  exercise_votes: [], exercise_reports: [], training_plans: [], coach_hours: [{ id: 'h0', club_id: C, user_id: 'u-c11', team_id: T11, day: at(-4).slice(0, 10), minutes: 90, kind: 'Entraînement', note: '' }],
  club_requests: [], club_outreach: [],
  coach_statements: [{ id: 'st1', club_id: C, user_id: 'u-c11', month: (() => { const d = new Date(); return d.toLocaleDateString('sv-SE').slice(0, 8) + '01'; })(), status: 'submitted', total_minutes: 90, whole: true }], // whole : ancien relevé « tout le mois »
};
// Le relevé de Karim porte sur le mois des dernières séances passées (le test ne dépend pas du jour où il tourne)
{ const p = D.events.filter((e) => e.type === 'Entraînement' && new Date(e.starts_at) < Date.now()).map((e) => new Date(e.starts_at)).sort((a, b) => b - a)[0]; if (p) { D.coach_statements[0].month = p.toLocaleDateString('sv-SE').slice(0, 8) + '01'; D.coach_hours[0].day = p.toLocaleDateString('sv-SE'); } } // les heures de Karim sont dans le même mois que son relevé, quel que soit le jour du test
window.__FAKE = D; window.__CALLS = [];
const clone = (x) => JSON.parse(JSON.stringify(x));
window.__FD = D; // 4.5.0 : les tests ajoutent des données au besoin
class Q {
  constructor(t) { this.t = t; this.f = []; this.op = 'select'; this.one = false; }
  select(c, o) { if (this.op === 'insert' || this.op === 'update') this.ret = true; if (o?.head) this.head = true; return this; }
  eq(k, v) { this.f.push((r) => r[k] === v); return this; }
  in(k, v) { this.f.push((r) => v.includes(r[k])); return this; }
  gte(k, v) { this.f.push((r) => r[k] >= v); return this; }
  gt(k, v) { this.f.push((r) => r[k] > v); return this; }
  lt(k, v) { this.f.push((r) => r[k] < v); return this; }
  is(k, v) { this.f.push((r) => (r[k] ?? null) === v); return this; }
  not(k, op, v) { this.f.push((r) => (r[k] ?? null) !== v); return this; }
  neq(k, v) { this.f.push((r) => r[k] !== v); return this; }
  // bêta 1.6.0 · n° 78 : « col.eq.val,col2.eq.val » (une des conditions) et chevauchement de listes
  or(x) { const c = String(x).split(',').map((p) => p.split('.eq.')); this.f.push((r) => c.some(([k, v]) => String(r[k] ?? '') === v)); return this; }
  overlaps(k, v) { this.f.push((r) => (r[k] || []).some((x) => v.includes(x))); return this; }
  order() { return this; } limit() { return this; }
  single() { this.one = true; return this; } maybeSingle() { this.one = true; return this; }
  insert(v) { this.op = 'insert'; this.v = v; return this; }
  upsert(v) { this.op = 'upsert'; this.v = v; return this; }
  update(v) { this.op = 'update'; this.v = v; return this; }
  delete() { this.op = 'delete'; return this; }
  then(ok, ko) { return Promise.resolve(this.exec()).then(ok, ko); }
  exec() {
    const T = (D[this.t] = D[this.t] || []), m = (r) => this.f.every((f) => f(r));
    window.__CALLS.push([this.t, this.op, this.v]);
    if (this.op === 'select') { const r = T.filter(m).map(clone); if (this.head) return { data: null, count: r.length, error: null }; return { data: this.one ? r[0] || null : r, error: null }; }
    if (this.op === 'insert' || this.op === 'upsert') {
      const rows = (Array.isArray(this.v) ? this.v : [this.v]).map((r) => ({ id: r.id || uid(), created_at: new Date().toISOString(), ...(this.t === 'tactics' ? { created_by: ME, deleted_at: null } : {}), ...(this.t === 'exercises' ? { created_by: ME, up_count: 0, down_count: 0, deleted_at: null, public_state: r.sharing === 'public' ? 'pending' : 'none' } : {}), ...r }));
      rows.forEach((r) => { const i = this.op === 'upsert' ? T.findIndex((x) => (r.player_id && x.player_id === r.player_id && (!r.event_id || x.event_id === r.event_id) && (!r.poll_id || x.poll_id === r.poll_id)) || (r.poll_id && x.poll_id === r.poll_id && x.user_id === r.user_id)) : -1; if (i >= 0) T[i] = { ...T[i], ...r }; else T.push(r); });
      return { data: this.one ? clone(rows[0]) : clone(rows), error: null };
    }
    if (this.op === 'update') { const u = T.filter(m); u.forEach((r) => Object.assign(r, this.v, this.t === 'exercises' && this.v.sharing === 'public' ? { public_state: 'pending' } : {})); return { data: this.ret ? (this.one ? clone(u[0] || null) : clone(u)) : null, error: null }; }
    if (this.op === 'delete') { D[this.t] = T.filter((r) => !m(r)); return { data: null, error: null }; }
  }
}
const roster = () => D.memberships.filter((m) => m.status === 'active' && ['president', 'bureau', 'coach'].includes(m.role)).map((m) => { const p = D.profiles.find((x) => x.id === m.user_id); return { kind: 'membre', ref: m.id, user_id: m.user_id, first_name: p.first_name, last_name: p.last_name, role: m.role, team_id: m.team_id, assistant: !!m.assistant, since: m.created_at, referent: !!m.referent }; })
  .concat(D.players.filter((x) => !x.deleted_at).map((x) => ({ kind: 'joueur', ref: x.id, user_id: x.user_id || null, first_name: x.first_name, last_name: x.last_name, role: 'joueur', team_id: x.team_id, assistant: false, since: x.created_at })));
const rxRows = (ids) => { const m = {}; (window.__RX || []).filter((x) => ids.includes(x.event_id)).forEach((x) => { const k = x.event_id + '|' + x.emoji; const o = m[k] || (m[k] = { event_id: x.event_id, emoji: x.emoji, n: 0, mine: false }); o.n++; if (x.user_id === 'u-me') o.mine = true; }); return Object.values(m); };
const RPC = {
  // bêta 2.4.0 · chantier 80 : comptes du club (window.__CPTW = false : lecture seule)
  accounts_can_write: () => window.__CPTW !== false,
  // bêta 2.1.0 · chantier 78 : discussions des rendez-vous (window.__EVCHATS), relances par équipe
  event_chats: () => window.__EVCHATS || [],
  // bêta 2.9.7 · n° 356 : réactions (window.__RX = [{ event_id, user_id, emoji }] ; nombres seulement, comme la base)
  event_reactions_read: ({ p_ids }) => rxRows(p_ids || []),
  event_react: ({ p_event, p_emoji }) => { window.__RX = (window.__RX || []).filter((x) => !(x.event_id === p_event && x.user_id === 'u-me')); if (p_emoji) window.__RX.push({ event_id: p_event, user_id: 'u-me', emoji: p_emoji }); return rxRows([p_event]); },
  event_team_reminded: () => window.__EVTREM || [],
  remind_event_team: () => 2,
  reported_messages: () => [],
  my_profile: () => D.profiles.find((p) => p.id === ME),
  club_roster: roster, phones_for: () => D.profiles.map((p) => ({ id: p.id, phone: p.phone })),
  purge_trash: () => 0, remove_my_device: ({ p_device }) => { D.user_devices = (D.user_devices || []).filter((d) => d.device_id !== p_device); return null; }, club_trash: () => D.players.filter((p) => p.deleted_at).map((p) => ({ kind: 'player', id: p.id, label: p.first_name + ' ' + p.last_name, deleted_at: p.deleted_at, deleted_by: 'Gaël Test', purge_at: new Date(Date.parse(p.deleted_at) + 30 * 864e5).toISOString() })),
  respond_event: ({ p_event, p_player, p_answer }) => { D.event_responses = D.event_responses.filter((r) => !(r.event_id === p_event && (p_player ? r.player_id === p_player : r.user_id === ME && !r.player_id))); if (p_answer) D.event_responses.push({ id: uid(), event_id: p_event, user_id: ME, player_id: p_player, answer: p_answer }); return null; },
  create_events: ({ p }) => { p.starts.forEach((s) => D.events.push({ id: uid(), club_id: p.club_id, audience: p.audience, team_ids: p.team_ids || [], people: p.people || [], type: p.type, title: p.title, starts_at: s, place: p.place, opponents: p.opponents, series_id: p.series ? 's-new' : null, cancelled: false, created_by: ME, updated_at: new Date().toISOString() })); return p.starts.length; },
  delete_events: ({ p_event, p_mode, p_dry }) => { const e = D.events.find((x) => x.id === p_event); const del = p_mode === 'one' || !e.series_id ? [e] : D.events.filter((x) => x.series_id === e.series_id && new Date(x.starts_at) >= Date.now()); if (!p_dry) D.events = D.events.filter((x) => !del.includes(x)); return del.length; },
  delete_event_list: ({ p_ids }) => { const n = D.events.filter((e) => p_ids.includes(e.id)).length; D.events = D.events.filter((e) => !p_ids.includes(e.id)); return n; },
  trash_item: ({ p_kind, p_id }) => { if (p_kind === 'team') D.teams.find((t) => t.id === p_id).deleted_at = new Date().toISOString(); if (p_kind === 'player') D.players.find((p) => p.id === p_id).deleted_at = new Date().toISOString(); if (p_kind === 'poll') { const q = D.polls.find((p) => p.id === p_id); q.deleted_at = new Date().toISOString(); q.deleted_by = ME; } return null; },
  restore_item: ({ p_kind, p_id }) => { if (p_kind === 'player') D.players.find((p) => p.id === p_id).deleted_at = null; if (p_kind === 'poll') D.polls.find((p) => p.id === p_id).deleted_at = null; return null; },
  club_teams: () => D.teams.filter((t) => !t.deleted_at).map((t) => ({ ...t, coach: t.id === 't-u9' ? 'Gaël T.' : null, coach_ref: t.id === 't-u9' && D.memberships.some((m) => m.team_id === 't-u9' && m.role === 'coach' && m.referent), coaches: 1, players: D.players.filter((p) => p.team_id === t.id && !p.deleted_at).length, followed: D.team_follows.some((f) => f.team_id === t.id) })),
  club_contacts_list: () => [{ kind: 'president', user_id: 'u-pres', name: 'Céline P.', fonction: 'Président' }].concat(D.club_contacts.filter((c) => c.for_licence || c.for_matches).map((c) => ({ kind: 'contact', user_id: c.user_id, name: 'Gaël Test', fonction: 'Membre du bureau', for_licence: c.for_licence, for_matches: c.for_matches, phone: c.show_phone ? '06 00 00 00 00' : null, email: null }))),
  mark_paid: ({ p_player, p_paid }) => { const a = D.player_admin.find((x) => x.player_id === p_player); if (p_paid) { D.player_payments.push({ id: uid(), player_id: p_player, amount: a.fee_amount - a.fee_paid, method: 'Solde validé à la main', paid_at: new Date().toISOString() }); a.fee_paid = a.fee_amount; } else { D.player_payments = D.player_payments.filter((x) => x.player_id !== p_player); a.fee_paid = 0; } return null; },
  import_fee_grid: ({ p_rows }) => { let up = 0, ad = 0; p_rows.forEach((r) => { const g = D.fee_grid.find((x) => (r.team_id ? x.team_id === r.team_id : (x.category || '').toLowerCase() === (r.category || '').toLowerCase())); if (g) { if (+g.amount !== +r.amount) up++; g.amount = r.amount; } else { ad++; D.fee_grid.push({ id: uid(), club_id: C, category: r.category, team_id: r.team_id, amount: r.amount, fed_part: r.fed }); } }); return { updated: up, added: ad, deleted: 0 }; },
  update_member_profile: ({ p_user, p_first, p_last }) => { const p = D.profiles.find((x) => x.id === p_user); p.first_name = p_first; p.last_name = p_last; p.full_name = p_first + ' ' + p_last; return null; },
  message_president: () => { D.groups.push({ id: 'g-pres', club_id: C, name: 'Message au président · Gaël Test', created_by: ME }); D.group_members.push({ group_id: 'g-pres', user_id: ME, last_read_at: new Date().toISOString() }); return 'g-pres'; },
  message_contact: () => { D.groups.push({ id: 'g-pres', club_id: C, name: 'Message au président · Gaël Test', created_by: ME }); D.group_members.push({ group_id: 'g-pres', user_id: ME, last_read_at: new Date().toISOString() }); return 'g-pres'; },
  group_previews: () => { const r = {}; D.messages.forEach((m) => { if (!r[m.group_id] || r[m.group_id].created_at < m.created_at) r[m.group_id] = { group_id: m.group_id, user_id: m.user_id, body: m.body, created_at: m.created_at, kind: 'message' }; }); return Object.values(r); },
  // alpha 4.2.0 · n° 122 : contact du club selon la fonction ; n° 109, 112 : envois des convocations
  contact_card: () => ({ view: 'membre', can_write: true, licences: { user_id: 'u-sec', name: 'Sonia Secrétaire', fonction: 'Correspondant licences', phone: '06 00 00 00 00', email: 'sonia@exemple.invalid', confirmed: true },
    rencontres: { user_id: 'u-ren', name: 'Rémi Rencontres', fonction: 'Correspondant rencontres', phone: null, email: null, confirmed: false },
    bureau: [{ user_id: 'u-sec', name: 'Sonia Secrétaire', fonction: 'Secrétaire, Correspondant licences', phone: '06 00 00 00 00', email: null, confirmed: true }] }),
  my_contact_state: () => (window.__CSTATE === undefined ? { roles: ['Président'], confirmed: true, show_phone: true, show_email: false } : window.__CSTATE),
  convocation_prepare: () => ({ version: window.__CVERSION || 1, email_left: window.__CLEFT ?? 20, can_send: window.__CANSEND ?? true }),
  // alpha 4.3.0 · n° 124 : état d'envoi, clubs à valider (administrateur) ; n° 126 : profils de test rangés dans la base
  my_send_state: () => window.__SENDSTATE ?? { can_send: true, validated: true, me_president: false, reason: 'test', ends_at: null, period_over: false },
  admin_clubs: () => window.__ACLUBS || [
    { club_id: 'c-9', name: 'ES Nouveau Club', city: 'Ailleurs', sport: 'Basket-ball', color1: '#2F5BFF', created_at: at(-2), president_id: 'u-np', president_name: 'Nadia Présidente', president_email: 'nadia@exemple.invalid', members: 3, reason: null, ends_at: null, note: '', validated_at: null },
    { club_id: C, name: 'BC Testville', city: 'Testville', sport: 'Basket-ball', color1: '#C2410C', created_at: at(-90), president_id: 'u-pres', president_name: 'Céline Présidente', president_email: 'celine@exemple.invalid', members: 9, reason: 'test', ends_at: null, note: '', validated_at: at(-1) }],
  admin_validate_sender: (a) => { window.__AVAL = a; const l = RPC.admin_clubs(); const x = l.find((y) => y.club_id === a.p_club); if (x) { x.reason = a.p_reason; x.ends_at = a.p_ends; x.validated_at = new Date().toISOString(); } window.__ACLUBS = l; return null; },
  admin_unvalidate_sender: (a) => { window.__AUNVAL = a; return null; },
  my_test_profiles: () => window.__TESTPROFILES || [],
  convocation_sends_of: () => window.__CSENDS || [],
  convocations_received: () => window.__CRECEIVED || [],
  convocation_open: () => ({ step: 'C', version: 2, data: { club: { name: 'Palaiseau Basket', color1: '#123A7A', color2: '#E2001A', sport: 'Basket-ball' }, from: '2026-11-14', to: '2026-11-15', correspondent: { name: 'Rémi Rencontres' }, events: [] } }),
  public_search_clubs: ({ p_query, p_sport }) => D.clubs.filter((c) => c.public_listed !== false && (!p_sport || c.sport === p_sport) && (c.name + ' ' + c.city).toLowerCase().includes(String(p_query).toLowerCase())).map((c) => ({ id: c.id, name: c.name, city: c.city, postal_code: c.postal_code || '', sport: c.sport, logo: c.logo, crest_bg: c.crest_bg, color1: c.color1, crest_outline: 'auto', vitrine: c.vitrine || null })),
  public_club: ({ p_club }) => { const c = D.clubs.find((x) => x.id === p_club); return c && { id: c.id, name: c.name, city: c.city, postal_code: c.postal_code || '', sport: c.sport, logo: c.logo, color1: c.color1, vitrine: c.vitrine_slug || null, teams: D.teams.filter((t) => t.state === 'Visible').map((t) => ({ id: t.id, name: t.name, category: t.category, gender: t.gender, slots: t.slots })) }; },
  join_club_by_id: ({ p_club, p_role }) => { D.memberships.push({ id: uid(), club_id: p_club, user_id: ME, role: p_role, status: 'active', created_at: new Date().toISOString() }); return p_club; },
  match_players: ({ p_rows }) => (window.__MATCH ? window.__MATCH(p_rows) : []), notify_plan_staff: (a) => { window.__NOTIFY = a; return window.__NOTIFYN ?? 2; }, import_players: ({ p_rows }) => { window.__IMPROWS = p_rows; p_rows.filter((r) => r.action !== 'skip').forEach((r) => D.players.push({ id: uid(), club_id: C, team_id: T9, first_name: r.first_name, last_name: r.last_name, birth_date: r.birth_date, consents: {}, created_at: new Date().toISOString() })); return p_rows.filter((r) => r.action !== 'skip').length; },
  exercise_authors: ({ p_ids }) => p_ids.map((id) => ({ id, author: id === 'x2' ? 'Paul R.' : 'Karim C.', club_name: id === 'x2' ? 'Volley Ailleurs' : 'BC Testville' })),
  validate_exercise: ({ p_id, p_ok }) => { D.exercises.find((e) => e.id === p_id).public_state = p_ok ? 'validated' : 'refused'; return null; },
  trash_exercise: ({ p_id, p_restore }) => { D.exercises.find((e) => e.id === p_id).deleted_at = p_restore ? null : new Date().toISOString(); return null; },
  team_stats: () => [{ player_id: 'p-tom', first_name: 'Tom', last_name: 'Dupont', sessions: 1, present: 0, late: 0, absent: 1, answered: 1, yes_absent: 1, no_present: 0 }, { player_id: 'p-ana', first_name: 'Ana', last_name: 'Leroy', sessions: 1, present: 1, late: 0, absent: 0, answered: 0, yes_absent: 0, no_present: 0 }],
  team_attendance: () => [{ event_id: 'e7', starts_at: at(-6, 17), title: 'Entraînement U9 passé', type: 'Entraînement', player_id: 'p-tom', first_name: 'Tom', last_name: 'Dupont', status: 'absent', answer: 'oui' }, { event_id: 'e7', starts_at: at(-6, 17), title: 'Entraînement U9 passé', type: 'Entraînement', player_id: 'p-ana', first_name: 'Ana', last_name: 'Leroy', status: 'present', answer: null }],
  fill_coach_hours: () => { D.coach_hours.push({ id: uid(), club_id: C, user_id: ME, team_id: T9, event_id: 'e7', day: at(-6).slice(0, 10), minutes: 90, kind: 'Entraînement', note: '' }); return 1; },
  submit_coach_month: ({ p_month }) => { D.coach_statements.push({ id: uid(), club_id: C, user_id: ME, month: p_month, status: 'submitted', total_minutes: 90 }); const ks = D.hours_checks.filter((k) => String(k.month).slice(0, 7) === String(p_month).slice(0, 7)).map((k) => k.id); D.hours_confirms.filter((x) => x.user_id === ME && ks.includes(x.check_id)).forEach((x) => { x.confirmed_at = x.confirmed_at || new Date().toISOString(); }); return null; }, // n° 276 : l'envoi répond à la demande
  submit_coach_team: ({ p_month, p_team }) => { D.coach_statements.push({ id: uid(), club_id: C, user_id: ME, month: p_month, status: 'submitted', total_minutes: 90, team_id: p_team || null, whole: false }); const ks = D.hours_checks.filter((k) => String(k.month).slice(0, 7) === String(p_month).slice(0, 7)).map((k) => k.id); D.hours_confirms.filter((x) => x.user_id === ME && ks.includes(x.check_id) && (x.team_id || null) === (p_team || null)).forEach((x) => { x.confirmed_at = x.confirmed_at || new Date().toISOString(); }); return null; }, // bêta 1.5.1 · n° 284 : par équipe
  decide_coach_month: ({ p_statement, p_ok, p_comment }) => { const s = D.coach_statements.find((x) => x.id === p_statement); s.status = p_ok ? 'validated' : 'refused'; s.comment = p_comment; s.decided_by = ME; s.decided_at = new Date().toISOString(); return null; },
  convocation_data: ({ p_event }) => { const e = D.events.find((x) => x.id === p_event); const d = new Date(e.starts_at).toLocaleDateString('sv-SE');
    return { president: !!window.__CPRES, gyms: window.__CGYMS || [], gym_asked_at: window.__GYMASKED || null, club: { id: C, name: 'BC Testville', city: 'Testville', sport: 'Basket-ball', color1: '#C2410C', color2: '#FFD400', logo: null }, from: d, to: d, correspondent: window.__CORR !== undefined ? window.__CORR : { name: 'Rémi Contact', phone: '0600000009', email: 'remi@exemple.invalid' }, // 5.13.0 · n° 234 : contact complet par défaut
      events: [{ id: e.id, type: e.type, title: e.title, starts_at: e.starts_at, place: e.place, opponents: e.opponents, cancelled: false, team: { name: 'U11', category: 'U11' }, coach: { name: 'Karim Coach', id: 'u-karim', phone: window.__COACHANS === false ? null : '0600000001', email: window.__COACHANS === false ? null : 'karim@exemple.invalid', answered: window.__COACHANS !== false, refused: !!window.__CREFUSE, skip: !!window.__CSKIP, asked_at: window.__ASKED || null, last_at: window.__ASKED || null, asks: window.__ASKS || (window.__ASKED ? 1 : 0) } },
        { id: 'x9', type: 'Plateau', title: 'Plateau U9', starts_at: e.starts_at, place: window.__X9PLACE || '', opponents: 'Étampes', cancelled: false, team: { name: 'U9', category: 'U9' }, coach: null }] }; },
  // bêta 1.9.0 · n° 311 : vitrine du club (président par défaut)
  vitrine_get: () => ({ exists: false, enabled: false, slug: null, suggest: 'bc-testville-91', season: '2026-2027', next_season: '2027-2028', next_teams: 0, seasons: ['2026-2027'], content: window.__VITC || {}, layout: {}, slots_hidden: [], team_status: {}, essai_to: null, ecrire_to: null, essai_real: ME, ecrire_real: ME, holders: [ME], president: true, encart: !!window.__VITENC, rentree_monday: '2026-09-07', remind_after: null, has_logo: false }),
  vitrine_save: (x) => { if (x.p_patch && x.p_patch.content) window.__VITC = x.p_patch.content; return RPC.vitrine_get(); },
  my_areas: () => window.__AREAS || ['communication', 'evenements', 'secretariat', 'technique', 'tresorerie'],
  my_clubs_overview: () => [{ club_id: C, name: 'BC Testville', sport: 'Basket-ball', color1: '#C2410C', roles: ['bureau'], next_events: [], unread: 0 }, { club_id: 'c-2', name: 'Volley Ailleurs', sport: 'Volley-ball', color1: '#0F1A3A', roles: ['joueur'], next_events: [{ id: 'v1', title: 'Match 4x4', type: 'Match', starts_at: at(2, 20) }], unread: 2 }],
  add_default_missions: ({ p_event }) => { const c = D.clubs.find((x) => x.id === C); c.default_missions.forEach((m, i) => D.event_missions.push({ id: uid(), event_id: p_event, label: m.label, slots: m.slots, position: i + 1, created_at: new Date().toISOString() })); return c.default_missions.length; },
  volunteer: ({ p_mission, p_on }) => { if (p_on) D.mission_signups.push({ mission_id: p_mission, user_id: ME, added_by: ME }); else D.mission_signups = D.mission_signups.filter((x) => !(x.mission_id === p_mission && x.user_id === ME)); return null; },
  assign_volunteer: ({ p_mission, p_user, p_on }) => { if (p_on) D.mission_signups.push({ mission_id: p_mission, user_id: p_user, added_by: ME }); else D.mission_signups = D.mission_signups.filter((x) => !(x.mission_id === p_mission && x.user_id === p_user)); return null; },
  // 4.5.0 : n° 136 (adultes du club pour nommer un coach), n° 142 (relance de l'encart, jeunes dès U13)
  // bêta 2.9.10 · n° 358 : coach, coach assistant ou référent
  set_team_coach: ({ p_team, p_user, p_assistant, p_referent }) => { const m = D.memberships.find((x) => x.user_id === p_user && x.role === 'coach' && x.team_id === p_team);
    if (m) Object.assign(m, { assistant: !!p_assistant && !p_referent, referent: !!p_referent, status: 'active' }); else D.memberships.push({ id: uid(), club_id: C, user_id: p_user, role: 'coach', team_id: p_team, status: 'active', created_at: new Date().toISOString(), assistant: !!p_assistant && !p_referent, referent: !!p_referent }); return null; },
  // bêta 2.9.12 : créer son club (lien d'invitation) et relier la demande de test
  create_club: ({ p_name, p_city, p_sport, p_c1, p_c2 }) => { const id = 'c-cree'; if (!D.clubs.some((c) => c.id === id)) D.clubs.push({ id, name: p_name, city: p_city, sport: p_sport, color1: p_c1, color2: p_c2, crest_bg: null, logo: null, custom_header: false, join_code: 'CREE0001' });
    D.memberships.push({ id: uid(), club_id: id, user_id: 'u-me', role: 'president', team_id: null, status: 'active', created_at: new Date().toISOString() }); window.__CREATED = { p_name, p_sport }; return id; },
  club_invite_use: ({ p_token, p_club }) => { window.__INVUSE = { p_token, p_club }; return true; },
  coach_candidates: ({ p_team }) => { window.__CCANDS = p_team; return [{ uid: 'u-pres', label: 'Céline Présidente' }, { uid: 'u-p1', label: 'Nina Parent' }, { uid: 'u-s1', label: 'Léa Supportrice' }]; },
  volunteer_ask_state: () => window.__VASK || { bureau: 1, supporters: 2, asked_at: null },
  ask_volunteers: (a) => { window.__VASKED = a; window.__VASK = { bureau: 1, supporters: 2, asked_at: new Date().toISOString() }; return 3; },
  volunteer_youth: ({ p_mission, p_player, p_on }) => { window.__YVOL = { p_mission, p_player, p_on }; if (p_on) D.mission_youth_signups.push({ mission_id: p_mission, player_id: p_player, added_by: ME }); else D.mission_youth_signups = D.mission_youth_signups.filter((x) => !(x.mission_id === p_mission && x.player_id === p_player)); return null; },
  unassign_youth: ({ p_mission, p_player }) => { D.mission_youth_signups = D.mission_youth_signups.filter((x) => !(x.mission_id === p_mission && x.player_id === p_player)); return null; },
  remind_missions: (a) => { window.__MREM = a; return '2 aide, 2 buvette'; }, volunteer_optouts: () => ['u-c11'], volunteer_stats: () => ({ members: { yes: [ME, 'u-pres'], no: ['u-c11'], cats: { bureau: [2, 0], coachs: [0, 1] } }, supporters: D.clubs[0].supporters_volunteer ? { yes: [], no: [], none: ['u-sup'] } : null }), set_supporters_volunteer: ({ p_on }) => { D.clubs[0].supporters_volunteer = p_on; return null; }, set_supporter_volunteer: ({ p_on }) => { window.__SUPVOL = p_on; return null; }, set_volunteer: ({ p_on }) => { window.__VOL = p_on; return null; }, remind_event: () => 3, remind_fee: () => 1,
  delete_announcement: ({ p_id }) => { D.announcements.find((a) => a.id === p_id).deleted_at = new Date().toISOString(); return null; },
  set_bureau_fonction: ({ p_user, p_fonction, p_membership }) => { if (p_membership) D.memberships.find((m) => m.id === p_membership).fonction = p_fonction; else D.memberships.push({ id: uid(), club_id: C, user_id: p_user, role: 'bureau', fonction: p_fonction, status: 'active' }); return null; },
  set_board_area: ({ p_user, p_area, p_on }) => { if (p_on) D.board_areas.push({ club_id: C, user_id: p_user, area: p_area }); else D.board_areas = D.board_areas.filter((x) => !(x.user_id === p_user && x.area === p_area)); return null; },
  club_log: () => [{ at: at(-1), actor: 'Céline Présidente', target: 'Tom Dupont', action: 'versement ajouté', detail: { montant: 50 } }],
  request_bureau: () => C,
  // bêta 1.7.0 : n° 289, 292, 295
  event_push_now: ({ p_event }) => { const e = D.events.find((x) => x.id === p_event); if (e) e.pushed_at = new Date().toISOString(); return 3; },
  report_event: () => 'r-170',
  club_loans: () => (window.__LOANS || []),
  set_player_loan: ({ p_player, p_dir, p_name, p_pfirst, p_plast }) => { (window.__LOANS = window.__LOANS || []).push({ id: 'l-171', player_id: p_player, direction: p_dir, other_name: p_name || 'Club', season: '2026-2027', notice: 'email', mail_status: window.__LOANMAIL || 'envoye', mail_error: window.__LOANMAIL === 'echec' ? 'domaine refusé' : null, mail_at: new Date().toISOString(), pres_name: p_pfirst ? p_pfirst + ' ' + p_plast : 'Paul M.' }); return 'l-171'; },
  end_player_loan: ({ p_player }) => { window.__LOANS = (window.__LOANS || []).filter((l) => l.player_id !== p_player); return null; },
  entente_group_fill: () => 2,
  event_reports_list: () => [],
  my_coach_contact: () => ({ show_phone: false, show_sms: false, show_email: false, refused: !!window.__CCREF, answered: window.__CCANS !== false }), // bêta 1.8.0 · n° 300
  active_theme: () => window.__FETE || null, // bêta 1.8.0 · n° 296
  coach_contact_remind: () => { window.__ASKED = new Date().toISOString(); return window.__ASKED; },
  coach_contact_skip: () => { window.__CSKIP = true; return null; }, // bêta 1.9.1 · n° 307
  set_coach_refuse: () => null,
  my_logo_requests: () => window.__LOGOREQ || [],
  admin_logo_requests: () => window.__ADMLOGO || [],
  admin_test_requests: () => window.__ADMTEST || [], // bêta 1.9.2
  coach_help_mine: () => window.__CHELP || null, coach_help_send: (a) => { window.__CHELP = { body: a.p_body, review: a.p_review }; window.__CHELPS = a; return null; }, // bêta 2.9.18 · n° 369
  admin_coach_helps: () => window.__ADMHELPS || [], admin_coach_help_done: ({ p_id }) => { window.__ADMHELPDONE = p_id; return null; },
  admin_test_done: ({ p_id }) => { window.__ADMTESTDONE = p_id; return null; },
  // bêta 1.8.2 · n° 304 à 306
  convocation_ask_coaches: () => 0,
  set_event_place: ({ p_event, p_name, p_address, p_save }) => { const pl = [p_name, p_address].filter(Boolean).join(', '); if (p_event === 'x9') window.__X9PLACE = pl; const e = D.events.find((x) => x.id === p_event); if (e) e.place = pl; window.__SETPLACE = { p_event, p_name, p_address, p_save }; return pl; },
  gyms_ask_president: () => { window.__GYMASKED = new Date().toISOString(); return window.__GYMASKED; },
  admin_theme_get: () => ({ theme: null, enabled: false, active: null }), admin_loan_mails: () => [], admin_loan_day_get: () => null,
  set_coach_contact: () => null,
  set_score: ({ p_event, p_lines }) => { const e = D.events.find((x) => x.id === p_event); e.score_edited = !!e.scores; e.scores = p_lines; e.score_at = new Date().toISOString(); return p_lines.length; },
  confirm_hours: ({ p_check, p_team }) => { D.hours_confirms.filter((x) => x.check_id === p_check && x.user_id === ME && (!p_team || x.team_id === p_team)).forEach((c) => { c.confirmed_at = new Date().toISOString(); }); return 0; }, // bêta 1.5.0 · n° 276 : par équipe
  ask_hours_check: ({ p_month }) => { const id = uid(); D.hours_checks.unshift({ id, club_id: C, month: p_month }); D.hours_confirms.push({ check_id: id, user_id: 'u-c11', minutes: 120, confirmed_at: null }); return 1; },
  relance_hours: () => 1,
  set_team_partner: ({ p_team, p_club, p_name }) => { const t = D.teams.find((x) => x.id === p_team); t.partner_state = p_club ? 'demandee' : p_name ? 'invitee' : 'aucune'; t.partner_name = p_name || (p_club ? 'Volley Ailleurs' : ''); return t.partner_state; },
  entente_names: () => D.teams.filter((t) => t.partner_state === 'acceptee' && t.club_id !== C).map((t) => ({ team_id: t.id, other_club: 'ES Voisins', host: false })), // bêta 1.6.0 · n° 78
  partner_teams: () => [{ team_id: 't-x', team_name: 'U15 M', host_club: 'ES Voisins', state: 'demandee', coaches: 'Paul R.', my_players: ['Ana L.'], players_count: 9 }],
  top_followed_teams: () => window.__TOP || [],
  request_club: (a) => { const id = uid(); D.club_requests.unshift({ id, created_at: new Date().toISOString(), first_name: a.p_first, last_name: a.p_last, email: a.p_email, club_name: a.p_club, city: a.p_city, sport: a.p_sport, age_ok: a.p_age_ok, consent: a.p_consent, user_id: null, status: 'new' }); return id; },
  set_club_request: ({ p_id, p_status }) => { D.club_requests.find((r) => r.id === p_id).status = p_status; return null; },
  // alpha 4.4.0 · n° 114 : coordonnées et licences lues par des fonctions ; exports, relance, saison
  player_contacts: () => (window.__NOCONTACTS ? [] : D.players.filter((p) => !p.deleted_at).map((p) => ({ id: p.id, parent_email: p.parent_email || null, parent_phone: p.parent_phone || null, emergency_name: p.emergency_name || null, emergency_phone: p.emergency_phone || null }))),
  club_licences: () => D.players.filter((p) => !p.deleted_at).map((p) => { const a = (window.__PADMIN || D.player_admin).find((x) => x.player_id === p.id) || {}; return { player_id: p.id, licence_state: a.licence_state || 'Préinscrit club', licence_number: a.licence_number || null, health_doc: !!a.health_doc, fee_ok: window.__FEEOK ? a.fee_amount != null && +a.fee_paid >= +a.fee_amount : null }; }),
  set_licence: (a) => { window.__SETLIC = a; const r = (window.__PADMIN || D.player_admin).find((x) => x.player_id === a.p_player); if (r) Object.assign(r, { licence_state: a.p_state, licence_number: a.p_number, health_doc: a.p_health }); return null; },
  remind_fees: () => { window.__FEEALL = (window.__FEEALL || 0) + 1; return { sent: 1, people: 2, skipped: 0 }; },
  export_members: () => { window.__EXPMEM = (window.__EXPMEM || 0) + 1; return [{ team: 'U9', first_name: 'Tom', last_name: 'Dupont', birth_date: '2017-03-02', licence_state: 'Préinscrit club', licence_number: '', health_doc: false, parents: 'Gaël Test', emails: 'gael@exemple.fr', phones: '06 00 00 00 00', emergency: '' }]; },
  log_export: (a) => { window.__LOGEXP = a; return null; },
  renew_club_season: (a) => { window.__SEASON = a; return { teams: D.teams.filter((t) => !t.deleted_at && t.state !== 'Archivée').length, kept: 0, volunteers: 1 }; },
  // 5.4.0 : rappels de validation (n° 182), demandes de conversation (n° 201), transfert d'une convocation
  validation_reminders_pending: () => window.__VREM ?? false, my_group_requests: () => window.__GRQ || [], group_minor_check: () => window.__GMC || [],
  request_minor_group: (a) => { window.__RMG = a; return { id: 'gr-9', invitation_id: a.p_email ? 'inv-9' : null }; }, forward_convocation: (a) => { window.__FWD = a; return (a.p_users || []).length; },
  membership_attestation: (a) => { window.__ATT = a; return { club: 'BC Testville', city: 'Testville', sport: 'Basket-ball', first_name: 'Tom', last_name: 'Dupont', birth_date: '2017-03-02', team: 'U9', season: '2026-2027', paid: 50, payments: [{ amount: 50, paid_at: '2026-11-09T10:00:00Z', method: 'Chèque' }], signer: 'Gaël Test', signer_role: 'Président' }; },
  // 5.6.0 · n° 202 : espace admin (window.__ADMACCT : compte administrateur sans le code ; window.__ISADM : faux = pas encore de code)
  admin_account: () => window.__ADMACCT ?? true, is_app_admin: () => window.__ISADM ?? true,
  admin_ai_stats: () => ({ enabled: true, alert_usd: 2, club_cap_usd: 11, per_day: 20, credit: 5, spent_total: 3.4, spent_month: 1.2, count_total: 130, count_month: 46, fails: 2, balance: 1.6, credits: [{ at: '2026-11-13T09:00:00Z', amount: 5, note: 'Premier achat' }], clubs: [{ name: 'AS Test Basket', spent: 1.1, n: 42, cap: 11 }] }),
  admin_overview: () => ({ clubs: 3, accounts: 48, players: 61, active7: 22, to_validate: 1, club_requests: 2, schemas: 0, duplicates: 1, reports: 1, sub_test: 2, sub_free: 0, sub_paid: 1, due_cents: 24000, last_purge: null, loans_out: 2, loans_in: 3, loans_clubs: 2, loans_top: { club: 'US Fictive', n: 2, players: 18 } }),
  admin_club_list: () => window.__ACL || (window.__ACL = [
    { id: 'ac-1', name: 'Basket Saint-Exemple', city: 'Exempleville', sport: 'Basket-ball', color1: '#123A7A', created_at: '2026-11-12T10:00:00Z', deleted_at: null, valid_by: new Date(Date.now() + 20 * 864e5).toISOString(), president_id: 'u-p1', president_name: 'Paul Président', president_email: 'paul@exemple.invalid', members: 3, teams: 1, players: 9, reason: null, status: 'test', free_teams: 1, paying: 0, due_cents: null, snote: '' },
    { id: 'ac-2', name: 'Volley Test', city: 'Testville', sport: 'Volley-ball', color1: '#2F5BFF', created_at: '2026-10-01T10:00:00Z', deleted_at: null, president_id: 'u-p2', president_name: 'Vera Volley', president_email: 'vera@exemple.invalid', members: 14, teams: 2, players: 120, reason: 'test', ends_at: '2027-06-30', validated_at: '2026-10-02T10:00:00Z', status: 'payant', rate_cents: 200, free_teams: 1, paying: 120, due_cents: 24000, snote: '' },
    { id: 'ac-3', name: 'Club Ancien', city: 'Ailleurs', sport: 'Football', created_at: '2026-01-01T10:00:00Z', deleted_at: '2026-11-01T10:00:00Z', president_id: 'u-p3', president_name: 'Ancien', president_email: 'ancien@exemple.invalid', members: 1, teams: 0, players: 0, reason: null, status: 'test', free_teams: 1, paying: 0 }]),
  // bêta 1.2.0 · n° 245 : cockpit et mini-CRM (window.__CRM : contacts ; window.__CRMEV : échanges ; window.__RPCERR : script pas encore lancé)
  admin_crm_inbox_list: () => (window.__CRMINB = window.__CRMINB || [{ id: 'i-1', at: '2026-11-17T21:00:00Z', body: 'Visio avec Dourdan Volley jeudi, veulent un devis 6 équipes' }]),
  admin_crm_inbox_add: (a) => { const l = (window.__CRMINB = window.__CRMINB || []); const id = 'i-' + (l.length + 2); l.unshift({ id, at: new Date().toISOString(), body: a.p_body }); return id; },
  admin_crm_inbox_delete: (a) => { window.__CRMINB = (window.__CRMINB || []).filter((x) => x.id !== a.p_id); return null; },
  admin_crm_overview: () => { const l = window.__CRM || (window.__CRM = window.__crmSeed()), t = new Date().toLocaleDateString('sv-SE'), st = {}; l.forEach((k) => { st[k.stage] = (st[k.stage] || 0) + 1; });
    const tools = {}; l.filter((k) => k.stage !== 'perdu').forEach((k) => { const n = k.current_tool ? k.current_tool : 'Pas renseigné'; tools[n] = (tools[n] || 0) + 1; });
    return { total: l.length, stages: st, late: l.filter((k) => k.next_at && k.next_at < t && k.stage !== 'perdu').length, today: l.filter((k) => k.next_at === t && k.stage !== 'perdu').length,
      relances: l.filter((k) => k.next_at && k.stage !== 'perdu').sort((a, b) => a.next_at.localeCompare(b.next_at)).slice(0, 8).map((k) => ({ id: k.id, org: k.org, next_at: k.next_at, next_action: k.next_action })),
      tools: Object.entries(tools).map(([tool, n]) => ({ tool, n })), presentations30: 2 }; },
  admin_usage: () => ({ clubs: 3, feats: [{ k: 'agenda', n: 3 }, { k: 'appel', n: 3 }, { k: 'messages', n: 2 }, { k: 'convocations', n: 2 }, { k: 'exercices', n: 1 }, { k: 'tactiques', n: 1 }] }),
  admin_parc: () => [{ id: 'ac-2', name: 'Volley Test', sport: 'Volley-ball', city: 'Testville', status: 'test', teams: 4, accounts: 38, coaches: 4, last_at: new Date().toISOString(), weeks: [1, 2, 2, 3, 4, 6, 9, 12] },
    { id: 'ac-1', name: 'Basket Saint-Exemple', sport: 'Basket-ball', city: 'Exempleville', status: 'payant', teams: 1, accounts: 6, coaches: 1, last_at: new Date(Date.now() - 19 * 864e5).toISOString(), weeks: [8, 5, 3, 1, 0, 0, 0, 0] }],
  admin_crm_list: () => { const l = window.__CRM || (window.__CRM = window.__crmSeed()); return l.map((k) => ({ ...k, events_n: (window.__CRMEV[k.id] || []).length, last_at: (window.__CRMEV[k.id] || [])[0]?.at || null, last_kind: (window.__CRMEV[k.id] || [])[0]?.kind || null, club_name: null })); },
  admin_crm_events: (a) => (window.__CRMEV[a.p_contact] || []),
  admin_crm_save: (a) => { const l = window.__CRM || (window.__CRM = window.__crmSeed()); window.__CRMSAVE = a; let k = a.p_id ? l.find((x) => x.id === a.p_id) : null; if (!k) { k = { id: 'k-new', org: '', contact_name: '', contact_role: '', contact_email: '', sport: '', city: '', stage: 'prospect', interest: 0, current_tool: '', wants: '', next_action: '', next_at: null, lost_reason: '', club_id: null, people: [], contact_phone: '', created_at: new Date().toISOString(), updated_at: new Date().toISOString() }; l.push(k); window.__CRMEV[k.id] = []; } Object.assign(k, a.p_data, { next_at: a.p_data.next_at || null }); return k.id; },
  admin_crm_event_add: (a) => { window.__CRMEVADD = a; const l = window.__CRM, k = l.find((x) => x.id === a.p_contact); (window.__CRMEV[a.p_contact] = window.__CRMEV[a.p_contact] || []).unshift({ id: 'e-' + Date.now(), at: a.p_at || new Date().toISOString(), kind: a.p_kind, summary: a.p_summary, source: 'manuel' }); if (a.p_next_at) k.next_at = a.p_next_at; if (a.p_next_action != null) k.next_action = a.p_next_action; if (a.p_stage) k.stage = a.p_stage; return 'e-new'; },
  admin_crm_relance_done: (a) => { window.__CRMDONE = a; const k = window.__CRM.find((x) => x.id === a.p_contact); (window.__CRMEV[a.p_contact] = window.__CRMEV[a.p_contact] || []).unshift({ id: 'e-d', at: new Date().toISOString(), kind: 'note', summary: 'Relance faite : ' + k.next_action, source: 'manuel' }); k.next_at = null; k.next_action = ''; return null; },
  admin_crm_inbox_file: (a) => { window.__CRMFILE = a; const k = window.__CRM.find((x) => x.id === a.p_contact), i = (window.__CRMINB || []).find((x) => x.id === a.p_id); (window.__CRMEV[a.p_contact] = window.__CRMEV[a.p_contact] || []).unshift({ id: 'e-f', at: i.at, kind: a.p_kind, summary: i.body, source: 'dictee' }); if (a.p_next_at) k.next_at = a.p_next_at; if (a.p_next_action) k.next_action = a.p_next_action; window.__CRMINB = window.__CRMINB.filter((x) => x.id !== a.p_id); return 'e-f'; },
  admin_crm_merge: (a) => { window.__CRMMERGE = a; window.__CRM = window.__CRM.filter((x) => x.id !== a.p_from); (window.__CRMEV[a.p_into] = window.__CRMEV[a.p_into] || []).unshift({ id: 'e-m', at: new Date().toISOString(), kind: 'note', summary: 'Fiche rattachée à cette fiche.', source: 'manuel' }); return a.p_into; }, // 2.9.15 · n° 364
  admin_crm_delete: (a) => { window.__CRMDEL = a; window.__CRM = window.__CRM.filter((x) => x.id !== a.p_contact); return null; },
  admin_reports: () => window.__AREP || [{ report_id: 'rep-1', club_id: 'ac-2', club_name: 'Volley Test', group_name: 'Seniors', body: 'Message signalé fictif', author_name: 'Membre Fictif', reason: 'Pas adapté', forwarded_at: '2026-11-12T09:00:00Z', president_email: 'vera@exemple.invalid', admin_done_at: null, admin_note: null }],
  admin_purge_preview: () => [{ item: 'messages à effacer', n: 0 }, { item: 'présences à anonymiser', n: 3 }, { item: 'comptes inactifs à prévenir par e-mail', n: 2 }],
  // bêta 1.9.3 · n° 308 et 309
  admin_quota_stats: () => { const t = new Date().toISOString().slice(0, 10), d = (k) => { const x = new Date(t + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() - k); return x.toISOString().slice(0, 10); };
    return { today: t, mails: [{ d: d(2), n: 12 }, { d: d(1), n: 30 }, { d: t, n: 85 }], ai: [{ d: d(3), n: 4, usd: 0.08 }, { d: t, n: 2, usd: 0.04 }], ai_credit: 5,
      limits: { jour: 100, semaine: 700, mois: 3000, seuil: 0.8 }, alerts: [{ title: 'E-mails : 80 % de la limite', body: '85 sur 100', at: new Date().toISOString(), mailed: true }] }; },
  admin_audience: ({ p_club }) => ({ weeks: 8, club: p_club, clubs: [{ id: 'c-a', name: 'AS Test Basket' }],
    cells: p_club ? [{ dow: 3, h: 18, rep: 2, msg: 0, appel: 0 }] : [{ dow: 3, h: 18, rep: 20, msg: 5, appel: 1 }, { dow: 6, h: 10, rep: 4, msg: 2, appel: 3 }, { dow: 1, h: 2, rep: 1, msg: 0, appel: 0 }] }),
  admin_mail_stats: () => ({ jour: 85, mois: 410, limite_jour: 100, limite_mois: 3000, types: { convocation: { jour: 3, mois: 40, echecs: 1 }, attestation: { jour: 2, mois: 5, echecs: 0 } } }), // 5.11.0 · n° 228
  admin_purge_run: () => { window.__PURGED = true; return [{ item: 'messages à effacer', n: 0 }, { item: 'présences à anonymiser', n: 3 }]; },
  admin_log_list: () => [{ at: '2026-11-12T09:30:00Z', admin_name: 'Gaël Test', action: 'abonnement modifié', club_name: 'Volley Test', detail: {} }],
  admin_set_subscription: (a) => { window.__SUB = a; return null; }, admin_extend_validation: (a) => { window.__EXT = a; return '2027-01-11'; },
  admin_report_done: (a) => { window.__REPDONE = a; return null; }, forward_report: (a) => { window.__REPFWD = a; return null; },
  // 5.7.0 · n° 204 et 207 : attestations de paiement
  attestation_settings: () => window.__ASET || { legal_id: '', address: '', phone: '', email: '', footer: '', stamp: null, city: 'Testville' },
  set_attestation_settings: (a) => { window.__ASETW = a; window.__ASET = { ...(window.__ASET || {}), legal_id: a.p_legal_id, address: a.p_address, phone: a.p_phone, email: a.p_email, footer: a.p_footer, city: 'Testville' }; return null; },
  set_club_stamp: (a) => { window.__STAMP = a; return null; }, my_signature: () => window.__SIG ?? null, set_my_signature: (a) => { window.__SIG = a.p_img; return null; },
  attestation_data: (a) => { window.__ATTD = a; return { club: 'BC Testville', city: 'Testville', sport: 'Basket-ball', first_name: 'Tom', last_name: 'Dupont', birth_date: '2017-03-02', team: 'U9', category: 'U9', season: '2026-2027', paid: 50, payments: [{ amount: 50, paid_at: '2026-11-09T10:00:00Z', method: 'Chèque' }], signer: 'Gaël Test', signer_role: 'Président', requester: a.p_requester, legal_id: a.p_legal_id || '', address: '1 rue du Test\n00000 Testville', phone: '0100000000', email: 'club@exemple.invalid', footer: 'Association loi 1901', stamp: null, signature: null }; },
  club_attestation_requests: () => window.__AREQ || [], my_attestation_players: () => window.__AMINE || [],
  request_attestation: (a) => { window.__AREQUEST = a; (window.__AMINE || []).forEach((x) => { if (x.player_id === a.p_player) x.status = 'attente'; }); return 'req-new'; },
  deliver_attestation: (a) => { window.__ADELIV = a; return null; }, refuse_attestation: (a) => { window.__AREFUSE = a; return null; },
  attestation_pdf: () => 'JVBERi0xLjQK',
  // bêta 1.10.0 : cartes de l'équipe, présence de la saison (window.__TCARDS, window.__PSTATS)
  // bêta 1.11.0 : la vitrine dans les onglets Club et Équipe (données fictives tirées du faux club ; window.__VITIN pour la remplacer)
  vitrine_member: (a) => {
    if (window.__VITIN) return window.__VITIN;
    const c = D.clubs.find((x) => x.id === a.p_club) || {}, ts = D.teams.filter((t) => t.club_id === a.p_club && t.state === 'Visible' && !t.deleted_at);
    const np = (tid) => D.players.filter((p) => p.team_id === tid && !p.deleted_at).length;
    const ms = D.events.filter((e) => e.club_id === a.p_club && ['Match', 'Plateau', 'Tournoi'].includes(e.type) && !e.cancelled && new Date(e.starts_at) >= Date.now() - 3 * 3600e3)
      .map((e) => ({ at: e.starts_at, type: e.type, opponents: e.opponents || '', home: e.at_home !== false, team_ids: e.team_ids || [], teams: (e.team_ids || []).map((i) => (D.teams.find((t) => t.id === i) || {}).name).join(' · '), gym: e.at_home !== false ? (e.place || '').split(',')[0] || null : null }));
    return { club: { id: c.id, name: c.name, city: c.city, sport: c.sport, logo: c.logo, color1: c.color1 || '#2F5BFF', color2: c.color2 || '#FFC93C', mpc: !c.logo }, slug: null, enabled: false, season: '2026-2027', logged: true, can_edit: false,
      content: { lead: 'Le basket pour tout le monde. Viens essayer avant de t’inscrire.' }, layout: {},
      teams: ts.map((t) => ({ id: t.id, name: t.name, category: t.category, players: np(t.id), status: t.id === 't-u15' ? 'complet' : 'recrute', slots_hidden: false, fee: t.id === T9 ? 120 : 150 })),
      slots: [{ team: T9, day: 3, start: '17:30', min: 90, gym: 'Gymnase Inventé' }, { team: T11, day: 2, start: '18:00', min: 90, gym: 'Gymnase Inventé' }, { team: 't-u15', day: 4, start: '18:00', min: 90, gym: 'Salle Fictive' }],
      counts: { teams: ts.length, players: D.players.filter((p) => p.club_id === a.p_club && !p.deleted_at).length, gyms: 2 },
      gyms: [{ name: 'Gymnase Inventé', address: '1 rue Imaginaire, Exempleville' }, { name: 'Salle Fictive', address: '2 avenue Modèle, Exempleville' }],
      matches: ms.filter((m) => m.home).slice(0, 6), team_matches: ms, results: [], standings: clone(window.__STAND || {}) }; // bêta 1.12.0
  },
  // bêta 1.12.0 : espace admin › Classements (window.__ADST remplace la liste)
  standings_admin_list: () => window.__ADST || D.teams.filter((t) => t.state === 'Visible' && !t.deleted_at).map((t) => { const c = D.clubs.find((x) => x.id === t.club_id) || {};
    return { team_id: t.id, club_id: t.club_id, club: c.name, city: c.city, sport: c.sport, team: t.name, category: t.category, gender: t.gender, season: t.season, st: null }; }),
  standings_save: (a) => { window.__SAVED = (window.__SAVED || []).concat([a]); return { ok: true }; },
  team_cards: (a) => (window.__TCARDS || {})[a.p_team] || [], player_season_stats: (a) => (window.__PSTATS || {})[a.p_player] || { season: '2026-2027', train: { n: 0, ok: 0, late: 0 }, match: { n: 0, ok: 0, late: 0 } },
  export_my_data: () => ({ profil: D.profiles[0] }), validate_membership: ({ mid }) => { D.memberships.find((m) => m.id === mid).status = 'active'; return null; },
};
window.__RPC = RPC; // 4.6.0 : les tests d'écrans ajoutent des réponses (admin_list…)
export function createClient() {
  let cb = null; let session = { user: { id: ME, email: window.__EMAIL || 'gael@exemple.fr' }, access_token: 'tok:' + (window.__EMAIL || 'gael@exemple.fr'), refresh_token: 'ref:' + (window.__EMAIL || 'gael@exemple.fr') };
  return {
    auth: { mfa: {
      listFactors: async () => ({ data: { all: window.__FACTORS || [], totp: (window.__FACTORS || []).filter((f) => f.status === 'verified') }, error: null }),
      enroll: async (a) => { window.__ENROLL = a; return { data: { id: 'f-new', type: 'totp', totp: { qr_code: 'data:image/svg+xml;utf-8,<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>', secret: 'ABCDEF234567', uri: 'otpauth://totp/x' } }, error: null }; },
      unenroll: async (a) => { window.__UNENROLL = a; return { data: {}, error: null }; },
      challengeAndVerify: async (a) => { window.__MFAV = a; if (a.code !== '123456') return { data: null, error: { message: 'Invalid TOTP code entered' } }; window.__ISADM = true; return { data: {}, error: null }; },
    }, onAuthStateChange: (f) => { cb = f; setTimeout(() => f('SIGNED_IN', window.__LOGGED_OUT ? null : session), 0); return { data: { subscription: { unsubscribe() {} } } }; }, signInWithPassword: async () => { cb('SIGNED_IN', session); return { data: {}, error: null }; }, signUp: async (a) => { window.__SIGNUP = a; return { data: { session: null }, error: null }; }, signOut: async (o) => { window.__SIGNOUT = o || {}; cb('SIGNED_OUT', null); return { error: null }; }, setSession: async (t) => { window.__SET = t; if (/bad/.test(t.refresh_token)) return { data: {}, error: { message: 'refresh token invalide' } }; const em = t.access_token.slice(4); session = { user: { id: ME, email: em }, access_token: t.access_token, refresh_token: t.refresh_token }; cb('SIGNED_IN', session); return { data: { session }, error: null }; }, resetPasswordForEmail: async () => ({ error: null }), updateUser: async (o) => { window.__UPD = o; return { error: null }; } },
    from: (t) => new Q(t),
    // comme la vraie bibliothèque : un objet « then » seulement (pas de .catch), pour attraper ce genre d'erreur (4.4.1)
    rpc: (n, a) => { const p = (async () => { window.__CALLS.push(['rpc', n, a]); const er = (window.__RPCERR || {})[n]; if (er) return { data: null, error: { message: er } }; /* 4.9.0 : refus de la base imité */ return RPC[n] ? { data: clone(RPC[n](a || {}) ?? null), error: null } : { data: true, error: null }; })(); return { then: (f, r) => p.then(f, r) }; },
    // bêta 1.10.0 : stockage imité (photos des joueurs) ; une fausse image de 4 px
    storage: { from: (bk) => ({
      upload: async (path, file, o) => { window.__CALLS.push(['upload', bk, path, o]); return { data: { path }, error: null }; },
      copy: async (a, b) => { window.__CALLS.push(['copy', bk, a, b]); return { data: {}, error: null }; }, // bêta 2.9.18
      remove: async (paths) => { window.__CALLS.push(['remove', bk, paths]); return { data: [], error: null }; },
      createSignedUrls: async (paths) => ({ data: paths.map((path) => ({ path, signedUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>' })), error: null }),
    }) },
    channel: () => { const c = { on: () => c, subscribe: () => c }; return c; }, removeChannel: () => {},
    functions: { invoke: async (n, o) => { window.__CALLS.push(['functions', n, o?.body]);
      // 5.10.0 · n° 161 : fausse IA (window.__AIRESP remplace la réponse)
      // bêta 1.12.0 : fausse lecture d'une capture (window.__LECTURES : une réponse par capture, dans l'ordre)
      if (n === 'recommander-club' && o?.body?.mode === 'demande') return { data: { demande: '11111111-2222-3333-4444-555555555555' }, error: null }; // bêta 2.9.14 · S6
      if (n === 'lire-classement') { const l = window.__LECTURES || []; return { data: clone(l.length ? l.shift() : { ok: false, message: 'Pas de classement ni de score lisible sur cette capture.' }), error: null }; }
      if (n === 'generer-exercice') return { data: clone(window.__AIRESP || { ok: true, left_today: 19, steps: { v: 1, sport: o?.body?.sport, items: [{ id: 'a1', k: 'a', n: '1' }, { id: 'a2', k: 'a', n: '2' }, { id: 'b', k: 'b', n: '' }], frames: [{ c: 'Le 1 a le ballon.', p: { a1: [180, 260], a2: [300, 190], b: [192, 252] } }, { c: 'Passe au 2.', p: { b: [292, 184] } }, { c: 'Le 1 coupe, double pas.', p: { a1: [170, 70], b: [176, 62] } }] } }), error: null };
      // n° 124 : window.__MAILFAIL = { status, erreur, code } imite un refus de la fonction (compte non validé, limite, Resend)
      const f = window.__MAILFAIL; if (f && o?.body?.convocation && (!f.to || f.to === o.body.convocation.to?.email)) return { data: null, error: { message: 'Edge Function returned a non-2xx status code', context: new Response(JSON.stringify({ erreur: f.erreur, code: f.code }), { status: f.status || 502 }) } };
      if (o?.body?.loan_mail && window.__LOANMAIL === 'echec') return { data: null, error: { message: 'Edge Function returned a non-2xx status code', context: new Response(JSON.stringify({ erreur: 'Le service d’e-mails a refusé l’envoi' }), { status: 502 }) } }; // bêta 1.8.0 · n° 298
      return { data: { envoye: true, to: window.__EMAIL || 'gael@exemple.fr' }, error: null }; } },
  };
}
