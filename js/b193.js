// mypocketclub · bêta 1.9.3 (Gaël, 30 novembre 2026, réponses de 17 h 31 à 17 h 35, claude/22c)
//   N° 308 · Admin › Coûts et quotas : consommation des e-mails et de l'IA, moyenne par jour, graphique (jour, semaine, mois),
//            seuil d'alerte à 80 % ; les alertes (notification + e-mail) partent de la base (quota_check, toutes les heures).
//   N° 309 · Admin › Usage : audience par jour de la semaine et par heure (réponses, messages, appels), tous les clubs ou un club.
import { S, sb, esc, hooks, render, ACTIONS, plural } from './core.js';

const arr = (x) => (Array.isArray(x) ? x : []);
const Q = () => (S.admQuo ||= { seg: 'jour', aud: null, club: '', busy: false });
const NEED = '<p class="note">Lance le script beta_1_9_3.sql dans Supabase pour voir ce suivi.</p>';
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const monday = (s) => { const d = new Date(s + 'T12:00:00Z'); return addDays(s, -((d.getUTCDay() + 6) % 7)); };
const short = (s) => new Date(s + 'T12:00:00Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const monthLbl = (s) => new Date(s + '-15T12:00:00Z').toLocaleDateString('fr-FR', { month: 'short', timeZone: 'UTC' });
const usd = (v) => (+v || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $';

async function loadQuota() {
  const q = Q(); q.busy = true;
  let r; try { r = await sb.rpc('admin_quota_stats'); } catch (e) { r = { error: e }; }
  q.data = r.error ? { missing: /function|fonction|schema cache/i.test(r.error.message || '') } : r.data; q.busy = false; render(true);
}
async function loadAudience() {
  const q = Q(); q.abusy = true;
  let r; try { r = await sb.rpc('admin_audience', { p_club: q.club || null, p_weeks: 8 }); } catch (e) { r = { error: e }; }
  q.aud = r.error ? { missing: /function|fonction|schema cache/i.test(r.error.message || '') } : r.data; q.abusy = false; render(true);
}

// Regroupe une série jour par jour en barres : 30 jours, 12 semaines ou 12 mois (zéro les jours sans envoi)
function buckets(series, seg, today, key = 'n') {
  const m = new Map(arr(series).map((x) => [x.d, +x[key] || 0]));
  const day = (s) => m.get(s) || 0;
  if (seg === 'jour') return Array.from({ length: 30 }, (_, i) => { const d = addDays(today, i - 29); return { lbl: short(d), v: day(d), tick: i % 5 === 4 || i === 29 }; });
  if (seg === 'semaine') {
    const w = monday(today);
    return Array.from({ length: 12 }, (_, i) => { const s = addDays(w, (i - 11) * 7); let v = 0; for (let k = 0; k < 7; k++) v += day(addDays(s, k)); return { lbl: 'sem. du ' + short(s), v, tick: i % 3 === 2 }; });
  }
  const [y, mo] = today.split('-').map(Number);
  return Array.from({ length: 12 }, (_, i) => {
    const dt = new Date(Date.UTC(y, mo - 1 - (11 - i), 1)); const pre = iso(dt).slice(0, 7);
    let v = 0; for (const [d, n] of m) if (d.startsWith(pre)) v += n;
    return { lbl: monthLbl(pre), v, tick: true };
  });
}
// Barres SVG : une seule série (bleu de la marque), ligne pointillée du seuil d'alerte, infobulle au survol
function bars(b, limit, unit, fmt = (v) => String(v)) {
  const W = 600, H = 150, top = 12, bot = 22, n = b.length, gap = 2, bw = (W - gap * (n - 1)) / n;
  const max = Math.max(1, limit || 0, ...b.map((x) => x.v));
  const y = (v) => top + (H - top - bot) * (1 - v / max);
  const rect = (x, i) => { const h = Math.max(x.v ? 2 : 0, H - bot - y(x.v)); const X = i * (bw + gap);
    return `<g><title>${esc(x.lbl)} : ${esc(fmt(x.v))} ${esc(unit)}</title><rect x="${X}" y="${top}" width="${bw}" height="${H - top - bot}" fill="transparent"/>${h ? `<path d="M${X},${H - bot} V${H - bot - h + Math.min(4, h)} q0,-${Math.min(4, h)} ${Math.min(4, bw / 2)},-${Math.min(4, h)} H${X + bw - Math.min(4, bw / 2)} q${Math.min(4, bw / 2)},0 ${Math.min(4, bw / 2)},${Math.min(4, h)} V${H - bot} Z" fill="var(--pc-action)"/>` : ''}</g>`; };
  const ticks = b.map((x, i) => (x.tick ? `<text x="${i * (bw + gap) + bw / 2}" y="${H - 6}" text-anchor="middle" font-size="11" fill="var(--pc-texte-doux)">${esc(x.lbl.replace('sem. du ', ''))}</text>` : '')).join('');
  const lim = limit ? `<line x1="0" x2="${W}" y1="${y(limit * 0.8)}" y2="${y(limit * 0.8)}" stroke="var(--pc-non-texte)" stroke-width="1.5" stroke-dasharray="5 4"/><text x="${W}" y="${y(limit * 0.8) - 4}" text-anchor="end" font-size="11" fill="var(--pc-non-texte)">alerte 80 % (${Math.round(limit * 0.8)})</text>` : '';
  return `<svg class="qchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Consommation (${esc(unit)})" preserveAspectRatio="none"><line x1="0" x2="${W}" y1="${H - bot}" y2="${H - bot}" stroke="var(--pc-trait)"/>${b.map(rect).join('')}${lim}${ticks}</svg>`;
}

hooks.quotaCard = () => {
  const q = Q();
  if (q.data === undefined) { if (!q.busy) loadQuota(); return '<section class="card"><div class="kick">Consommation des quotas</div><p class="empty">Chargement…</p></section>'; }
  const x = q.data; if (!x) return '';
  if (x.missing) return `<section class="card"><div class="kick">Consommation des quotas</div>${NEED}</section>`;
  const t = x.today, L = x.limits || {}, seg = q.seg;
  const mSeries = arr(x.mails), sum = (days) => { let v = 0; for (let i = 0; i < days; i++) v += (mSeries.find((s) => s.d === addDays(t, -i))?.n || 0); return v; };
  const avg7 = sum(7) / 7, avg30 = sum(30) / 30, lim = seg === 'jour' ? L.jour : seg === 'semaine' ? L.semaine : L.mois;
  const pct = (v, l) => (l ? Math.round((v / l) * 100) : 0);
  const aiS = arr(x.ai), aiSum = (days) => { let v = 0; for (let i = 0; i < days; i++) v += +(aiS.find((s) => s.d === addDays(t, -i))?.usd || 0); return v; };
  const spent = aiS.reduce((a, s) => a + (+s.usd || 0), 0), cr = +x.ai_credit || 0, aiAvg = aiSum(30) / 30;
  const left = x.ai_credit == null ? null : Math.max(0, cr - spent);
  const days = left != null && aiAvg > 0 ? Math.floor(left / aiAvg) : null;
  const segBtns = [['jour', 'Jour'], ['semaine', 'Semaine'], ['mois', 'Mois']].map(([k, l]) => `<button data-act="qseg" data-k="${k}" aria-pressed="${seg === k}">${l}</button>`).join('');
  const alerts = arr(x.alerts);
  return `<section class="card" data-anchor="quotas"><div class="kick">Consommation des quotas</div>
  <div class="seg" role="group" aria-label="Période">${segBtns}</div>
  <b style="margin-top:4px">E-mails envoyés</b>
  ${bars(buckets(mSeries, seg, t), lim, 'e-mails')}
  <div class="admnums three"><div><div class="big">${avg7.toFixed(1).replace('.', ',')}</div><div class="det">par jour (7 j) · ${pct(avg7, L.jour)} % de ${L.jour}</div></div><div><div class="big">${avg30.toFixed(1).replace('.', ',')}</div><div class="det">par jour (30 j) · ${pct(avg30, L.jour)} %</div></div><div><div class="big">${sum(7)}</div><div class="det">sur 7 jours · limite ${L.semaine}</div></div></div>
  ${x.ai_credit == null ? '' : `<b>IA · exercices</b>
  ${bars(buckets(aiS, seg, t, 'usd'), 0, '$', (v) => usd(v))}
  <div class="admnums three"><div><div class="big">${usd(aiAvg)}</div><div class="det">par jour (30 j)</div></div><div><div class="big">${cr ? pct(spent, cr) : 0} %</div><div class="det">du crédit dépensé · alerte à 80 %</div></div><div><div class="big">${days == null ? '—' : plural(days, 'jour')}</div><div class="det">de solde au rythme actuel</div></div></div>`}
  <p class="note">Alerte à 80 % de la limite (e-mails : ${L.jour} par jour, ${L.semaine} par semaine, ${L.mois} par mois ; IA : crédit acheté) : notification et e-mail aux administrateurs, une fois par période. Ce site compte ses propres e-mails : la limite de Resend est partagée avec l’autre site (test ou vrai).</p>
  ${alerts.length ? `<div class="kick">Dernières alertes</div><div class="list">${alerts.map((a) => `<div class="row static"><span class="g">${esc(a.title)}<small>${esc(new Date(a.at).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}${a.mailed ? ' · e-mail parti' : ''}</small></span></div>`).join('')}</div>` : ''}
  </section>`;
};
ACTIONS.qseg = (el) => { Q().seg = el.dataset.k; render(true); };

// ---------- n° 309 · audience ----------
const DAYS = ['Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.', 'Dim.'];
const FULL = ['Le lundi', 'Le mardi', 'Le mercredi', 'Le jeudi', 'Le vendredi', 'Le samedi', 'Le dimanche'];
hooks.audienceCard = () => {
  const q = Q();
  if (q.aud == null) { if (!q.abusy) loadAudience(); return '<section class="card"><div class="kick">Meilleurs jours et heures</div><p class="empty">Chargement…</p></section>'; }
  if (q.aud.missing) return `<section class="card"><div class="kick">Meilleurs jours et heures</div>${NEED}</section>`;
  const cells = arr(q.aud.cells), grid = Array.from({ length: 7 }, () => Array(24).fill(0)), det = {};
  cells.forEach((c) => { const v = (+c.rep || 0) + (+c.msg || 0) + (+c.appel || 0); grid[c.dow - 1][c.h] = v; det[`${c.dow}-${c.h}`] = c; });
  const max = Math.max(0, ...grid.flat()), total = grid.flat().reduce((a, b) => a + b, 0);
  const byDay = grid.map((r) => r.reduce((a, b) => a + b, 0)), byHour = Array.from({ length: 24 }, (_, h) => grid.reduce((a, r) => a + r[h], 0));
  const top = grid.flatMap((r, d) => r.map((v, h) => ({ d, h, v }))).filter((c) => c.v).sort((a, b) => b.v - a.v).slice(0, 3);
  const bestDay = total ? byDay.indexOf(Math.max(...byDay)) : -1, bestH = total ? byHour.indexOf(Math.max(...byHour)) : -1;
  const H0 = 6, hours = Array.from({ length: 24 - H0 }, (_, i) => i + H0);
  const clubs = arr(q.aud.clubs);
  const cell = (d, h) => { const v = grid[d][h], c = det[`${d + 1}-${h}`] || {}, o = max ? v / max : 0;
    return `<span class="hm" style="--o:${o.toFixed(2)}" title="${DAYS[d]} ${h} h : ${v} (${+c.rep || 0} réponses, ${+c.msg || 0} messages, ${+c.appel || 0} appels)"></span>`; };
  const night = grid.reduce((a, r) => a + r.slice(0, H0).reduce((x, y) => x + y, 0), 0);
  return `<section class="card" data-anchor="audience"><div class="kick">Meilleurs jours et heures</div>
  <label class="field" style="margin:0"><span>Clubs</span><select data-qclub="1"><option value="">Tous les clubs</option>${clubs.map((c) => `<option value="${esc(c.id)}" ${q.club === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
  ${total ? `<p style="margin:4px 0"><b>${FULL[bestDay]}</b> est le jour le plus actif, et <b>${bestH} h</b> l’heure la plus active.${top.length ? ` Meilleurs moments : ${top.map((c) => `${DAYS[c.d]} ${c.h} h`).join(', ')}.` : ''}</p>
  <div class="hmwrap" role="img" aria-label="Activité par jour et par heure"><div class="hmgrid" style="grid-template-columns:40px repeat(${hours.length},minmax(0,1fr))"><span></span>${hours.map((h) => `<span class="hmh">${h % 3 === 0 ? h : ''}</span>`).join('')}${DAYS.map((dl, d) => `<span class="hmd">${dl}</span>${hours.map((h) => cell(d, h)).join('')}`).join('')}</div></div>
  <p class="note">${plural(total, 'action')} sur ${q.aud.weeks} semaines (réponses aux rendez-vous, messages envoyés, appels faits), heure de Paris${night ? ` ; ${night} entre minuit et ${H0} h, non affichées` : ''}. Chiffres groupés : jamais par personne.</p>`
  : '<p class="empty">Pas encore d’activité sur ces 8 semaines.</p>'}
  </section>`;
};
document.addEventListener('change', (e) => { const t = e.target; if (!t?.dataset?.qclub) return; const q = Q(); q.club = t.value; q.aud = null; render(true); });
