// mypocketclub · bêta 2.9.6 (Gaël, 7 décembre 2026, 23 h 34 ; réponses du questionnaire) : créneaux d'entraînement saisis par le bureau.
// Le président, le vice-président et la Technique (directeur technique, gestionnaire de l'appli) saisissent dans Réglages de l'équipe
// les créneaux de chaque équipe : jour, heure de début, heure de fin, gymnase. La vitrine et l'onglet Club les affichent ; une équipe
// sans créneaux garde les entraînements de l'agenda. Les coachs créent toujours leurs entraînements dans l'agenda (des écarts sont possibles).
// L'ancien texte libre « Créneaux et gymnase » reste affiché en gris tant que les créneaux ne sont pas saisis.
// Les droits et les valeurs sont vérifiés par la base (team_slots_save, supabase/beta_2_9_6.sql) : l'écran n'est qu'un confort.
import { S, sb, esc, hooks, ACTIONS, CHANGES, INPUTS, render, refresh, run, toast, team, isPresident, isVP, hasArea, G } from './core.js';
import { icon } from './ui.js';

export const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const hm = (x) => { const [h, m] = String(x || '').split(':'); return h ? `${+h} h${m && m !== '00' ? ' ' + m : ''}` : ''; };
const arr = (x) => (Array.isArray(x) ? x : []);

// texte d'un créneau, et des créneaux d'une équipe (structurés d'abord, sinon l'ancien texte)
export const slotText = (s) => `${DAYS[(+s.day || 1) - 1]} ${hm(s.start)} – ${hm(s.end)}${s.gym_name ? ' · ' + s.gym_name : ''}`;
export function slotsLabel(t) {
  const full = t ? team(t.id) || t : null; if (!full) return '';
  const l = arr(full.train_slots);
  return l.length ? l.map(slotText).join(' ; ') : (full.slots || '');
}
hooks.slotsLabel = slotsLabel;

// qui saisit : le président, le vice-président et la Technique (comme la base : has_area 'technique')
export const canSlots = (t) => !!t && !t.foreign && (isPresident() || isVP() || hasArea('technique'));

// gymnases proposés : ceux du club, et ceux du club partenaire pour une équipe en entente (team_gyms, n° 349)
function gymsOf(tid) {
  const c = (S.slotGyms = S.slotGyms || {});
  if (c[tid] === undefined) {
    c[tid] = null;
    sb.rpc('team_gyms', { p_team: tid }).then(({ data, error }) => { c[tid] = !error && Array.isArray(data) ? data : []; render(true); }).catch(() => { c[tid] = []; render(true); });
  }
  return c[tid];
}
const draftOf = (t) => {
  const d = (S.slotDraft = S.slotDraft || {});
  if (!d[t.id]) d[t.id] = arr(t.train_slots).map((s) => ({ day: String(s.day), start: s.start, end: s.end, gym: s.gym || '' }));
  return d[t.id];
};

export function slotsEditor(t) {
  const rows = draftOf(t), gyms = gymsOf(t.id) || [], two = gyms.some((g) => !g.host);
  const gopt = (v) => `<option value="">Lieu à préciser</option>${gyms.map((g) => `<option value="${g.id}" ${v === g.id ? 'selected' : ''}>${esc(g.name)}${two ? ' · ' + esc(g.club_name || '') : ''}</option>`).join('')}`;
  const row = (s, i) => `<div class="slotrow" data-i="${i}">
    <label class="slf">Jour<select data-slotf="day" data-id="${t.id}" data-i="${i}" aria-label="Jour">${DAYS.map((d, k) => `<option value="${k + 1}" ${String(k + 1) === String(s.day) ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
    <label class="slf">De<input type="time" step="300" data-slotf="start" data-id="${t.id}" data-i="${i}" value="${esc(s.start || '')}" aria-label="Heure de début"></label>
    <label class="slf">À<input type="time" step="300" data-slotf="end" data-id="${t.id}" data-i="${i}" value="${esc(s.end || '')}" aria-label="Heure de fin"></label>
    <label class="slf g">${G('Gymnase')}<select data-slotf="gym" data-id="${t.id}" data-i="${i}" aria-label="${G('Gymnase')}">${gopt(s.gym || '')}</select></label>
    <button class="btn ghost small" data-act="slotdel" data-id="${t.id}" data-i="${i}" aria-label="Retirer ce créneau"><span aria-hidden="true" style="font-size:20px;line-height:1">×</span></button></div>`;
  const old = !arr(t.train_slots).length && t.slots ? `<p class="note">Ancien texte : « ${esc(t.slots)} ». À recopier en créneaux : il disparaîtra ensuite.</p>` : '';
  return `<details class="card" open><summary>Créneaux d'entraînement</summary>
    <p class="note" style="margin:0">Ils s'affichent sur la vitrine et dans l'onglet Club. Les coachs créent toujours leurs entraînements dans l'agenda.</p>${old}
    ${rows.length ? `<div class="slotrows">${rows.map(row).join('')}</div>` : '<p class="empty">Aucun créneau pour l’instant.</p>'}
    ${gyms.length || gymsOf(t.id) === null ? '' : G('<p class="note">Aucun gymnase dans la liste du club : le président les ajoute dans Réglages › Gymnases.</p>')}
    <div class="btns"><button class="btn small" data-act="slotadd" data-id="${t.id}">${icon('plus', 18)}Ajouter un créneau</button>
    <button class="btn main small" data-act="slotsave" data-id="${t.id}">Enregistrer les créneaux</button></div></details>`;
}

// lecture seule (coach, autres fonctions du bureau)
export const slotsReadonly = (t) => `<div class="card"><div class="kick">Créneaux d'entraînement</div><div>${esc(slotsLabel(t) || 'Non renseignés')}</div>
  <p class="note" style="margin:0">Réglés par le bureau (président, directeur technique). Tes entraînements se créent dans l'agenda.</p></div>`;

const setF = (el) => {
  const f = el.dataset?.slotf; if (!f) return false;
  const rows = (S.slotDraft || {})[el.dataset.id]; if (!rows || !rows[+el.dataset.i]) return true;
  rows[+el.dataset.i][f] = el.value; return true;
};
CHANGES.push(async (el) => setF(el));
INPUTS.push((el) => setF(el));

ACTIONS.slotadd = (el, d) => {
  const t = team(d.id); if (!t) return;
  const rows = draftOf(t), last = rows[rows.length - 1];
  rows.push(last ? { ...last, day: String(Math.min(7, +last.day + 1)) } : { day: '1', start: '18:00', end: '19:30', gym: (gymsOf(t.id) || [])[0]?.id || '' });
  render(true);
};
ACTIONS.slotdel = (el, d) => { const rows = (S.slotDraft || {})[d.id]; if (rows) rows.splice(+d.i, 1); render(true); };
ACTIONS.slotsave = async (el, d) => {
  const rows = (S.slotDraft || {})[d.id] || [];
  const bad = rows.find((s) => !s.start || !s.end || s.end <= s.start);
  if (bad) return toast('Indique une heure de début et une heure de fin après le début, pour chaque créneau.');
  const r = await run(sb.rpc('team_slots_save', { p_team: d.id, p_slots: rows.map((s) => ({ day: +s.day, start: s.start, end: s.end, gym: s.gym || null })) }), 'Créneaux enregistrés : la vitrine et l’onglet Club sont à jour.');
  if (r === undefined || r === null || r === false) return;
  delete S.slotDraft[d.id];
  hooks.vitrineReset?.(); S.vitIn = undefined; S.vitInClub = null;
  await refresh();
};
