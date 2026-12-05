// mypocketclub · bêta 2.6.0 (Gaël, 5 décembre 2026, « Tout me va. go. », 17 h 06 ; chantier claude/80, lot 3 ; n° 348)
//   Exercice du club (début réglable, 1er juillet par défaut), budget par catégorie comparé au réel, bilan pour l'AG (recettes et
//   dépenses par catégorie, budget, exercice d'avant, soldes des comptes au début et à la fin, actions), impression en PDF par le
//   navigateur, export Excel inscrit au journal, clôture d'un exercice terminé par le trésorier, réouverture par le président seul.
//   Les écrans de ce fichier sont appelés par js/b240.js (onglet « Comptes », vues « Budget » et « Bilan »).
import { S, sb, esc, run, toast, render, hooks, ACTIONS, FORMS, CHANGES, armed, isArmed, plural, num, isPresident, club, download } from './core.js';
import { loadXlsx } from './equipe.js';

const ui = () => hooks.cptUi();
const r2 = (n) => Math.round((+n || 0) * 100) / 100;
const fmt = (n) => r2(Math.abs(n)).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const money = (n) => (n < 0 ? '− ' : '') + fmt(n);
const signed = (n) => (n < 0 ? '− ' : '+ ') + fmt(n);
const dlong = (d) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const iso = (d) => new Date(d).toLocaleDateString('sv-SE');
const today = () => iso(new Date());
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const TRANSFER = 'Virement entre comptes';

// ---------- exercice ----------
export const fyMonth = () => +(S.cpt?.books?.fy_start_month) || 7;
export function fyStartOf(d) {
  const t = new Date(d + 'T12:00:00'), m = fyMonth(); let y = t.getFullYear();
  if (t.getMonth() + 1 < m) y--;
  return `${y}-${String(m).padStart(2, '0')}-01`;
}
export function fyEnd(start) { const t = new Date(start + 'T12:00:00'); t.setFullYear(t.getFullYear() + 1); t.setDate(t.getDate() - 1); return iso(t); }
const fyPrev = (start) => { const t = new Date(start + 'T12:00:00'); t.setFullYear(t.getFullYear() - 1); return iso(t); };
export const fyLabel = (start) => { const y = +start.slice(0, 4); return fyMonth() === 1 ? String(y) : `${y}-${y + 1}`; };
export const closedUntil = () => S.cpt?.books?.closed_until || null;
export const isClosedDay = (d) => !!closedUntil() && d <= closedUntil();
export function fyList(m) {
  const first = [...m.acc.map((a) => a.opening_day), ...m.all.map((l) => l.day)].filter(Boolean).sort()[0] || today();
  const out = []; let s = fyStartOf(today());
  const stop = fyStartOf(first);
  while (s >= stop && out.length < 30) { out.push(s); s = fyPrev(s); }
  return out;
}

// ---------- chiffres d'un exercice ----------
export function figures(m, start) {
  const end = fyEnd(start), until = end < today() ? end : today();
  const lines = m.all.filter((l) => l.day >= start && l.day <= end && l.category !== TRANSFER);
  const by = (cats, sign) => Object.fromEntries(cats.map((c) => [c, r2(lines.filter((l) => l.category === c).reduce((s, l) => s + sign * l.amount, 0))]));
  const { REC, DEP } = hooks.cptCats;
  const rec = by(REC, 1), dep = by(DEP, -1);
  const tr = Object.values(rec).reduce((a, b) => a + b, 0), td = Object.values(dep).reduce((a, b) => a + b, 0);
  const bal = (a, d) => r2((a.opening_day <= d ? +a.opening : 0) + m.all.filter((l) => l.account_id === a.id && l.day >= a.opening_day && l.day < d).reduce((s, l) => s + l.amount, 0));
  const next = iso(new Date(new Date(until + 'T12:00:00').getTime() + 864e5));
  const accounts = m.acc.map((a) => ({ a, start: a.opening_day > start && a.opening_day <= end ? +a.opening : bal(a, start), end: bal(a, next), late: a.opening_day > start }));
  const acts = {};
  lines.filter((l) => l.action).forEach((l) => { const x = (acts[l.action] = acts[l.action] || { name: l.action, rec: 0, dep: 0, lines: [] }); if (l.amount > 0) x.rec += l.amount; else x.dep -= l.amount; x.lines.push(l); });
  const budget = Object.fromEntries((S.cpt.budget || []).filter((b) => b.fy_start === start).map((b) => [b.category, +b.amount]));
  return { start, end, until, lines, rec, dep, tr: r2(tr), td: r2(td), res: r2(tr - td), accounts, acts: Object.values(acts).sort((a, b) => a.name.localeCompare(b.name)), budget,
    bRec: r2(REC.reduce((s, c) => s + (budget[c] || 0), 0)), bDep: r2(DEP.reduce((s, c) => s + (budget[c] || 0), 0)), hasBudget: Object.keys(budget).length > 0 };
}
const stateOf = (f) => (isClosedDay(f.end) ? 'clos' : f.end < today() ? 'fini' : 'cours');
const statePill = (f) => ({ clos: `<span class="pill ok">Clos</span>`, fini: `<span class="pill wait">Terminé, à clore</span>`, cours: `<span class="pill blue">En cours</span>` })[stateOf(f)];

// ---------- choix de l'exercice ----------
function fySelect(m, cur) {
  const list = fyList(m);
  return `<label class="sr" for="cptfy">Exercice</label><select id="cptfy" class="cptfy">${list.map((s) => `<option value="${s}" ${s === cur ? 'selected' : ''}>Exercice ${fyLabel(s)}</option>`).join('')}</select>`;
}
const curFy = (m) => { const u = ui(), l = fyList(m); return l.includes(u.fy) ? u.fy : l[0]; };
CHANGES.push(async (t) => { if (t?.id !== 'cptfy') return false; ui().fy = t.value; ui().bdPre = null; render(true); return true; });

// ---------- budget ----------
export function budgetView(m, w) {
  const start = curFy(m), f = figures(m, start), p = figures(m, fyPrev(start)), u = ui(), { REC, DEP } = hooks.cptCats;
  const edit = w && stateOf(f) !== 'clos', pre = u.bdPre;
  const val = (c) => (pre ? pre[c] : f.budget[c]);
  const row = (c, real, isRec) => {
    const b = f.budget[c] || 0, gap = isRec ? real - b : b - real, pct = b ? Math.min(100, (100 * real) / b) : 0;
    const v = val(c);
    return `<tr><th scope="row">${esc(c)}</th><td class="r">${edit ? `<label class="sr" for="bd-${esc(c)}">Prévu pour ${esc(c)}</label><input class="bdin" id="bd-${esc(c)}" name="b:${esc(c)}" type="text" inputmode="decimal" autocomplete="off" placeholder="0" value="${v ? String(r2(v)).replace('.', ',') : ''}">` : b ? fmt(b) : '—'}</td>
      <td class="r">${real ? fmt(real) : '—'}</td><td class="r cwide">${b ? `<span class="${gap < 0 ? 'neg' : 'pos'}">${gap < 0 ? (isRec ? 'il manque ' : 'dépassé de ') : (isRec ? 'en plus ' : 'reste ')}${fmt(gap)}</span>` : ''}</td>
      <td class="cwide"><span class="cbar"><span class="${isRec ? 'rec' : gap < 0 ? 'over' : ''}" style="width:${pct.toFixed(1)}%"></span></span></td></tr>`;
  };
  const table = (t, cats, real, isRec) => `<table class="ptable bdt"><thead><tr><th scope="col">${t}</th><th scope="col" class="r">Prévu</th><th scope="col" class="r">Réel</th><th scope="col" class="r cwide">Écart</th><th scope="col" class="cwide"><span class="sr">Avancement</span></th></tr></thead>
    <tbody>${cats.map((c) => row(c, real[c] || 0, isRec)).join('')}</tbody></table>`;
  const copy = edit && !f.hasBudget && !pre && (p.tr || p.td) ? `<button type="button" class="btn ghost small" data-act="bdcopy">Partir du réel de l’exercice ${fyLabel(p.start)}</button>` : '';
  const head = `<div class="kh"><h3>Budget</h3>${statePill(f)}</div><div class="bdhead">${fySelect(m, start)}<span class="kcap">du ${dlong(f.start)} au ${dlong(f.end)}</span></div>`;
  const sum = `<div class="kgrid bdsum"><div class="card flat"><div class="kcap">Recettes</div><b class="amt">${fmt(f.tr)}</b><div class="kcap">sur ${fmt(f.bRec)} prévues</div></div>
    <div class="card flat"><div class="kcap">Dépenses</div><b class="amt">${fmt(f.td)}</b><div class="kcap">sur ${fmt(f.bDep)} prévues</div></div>
    <div class="card flat"><div class="kcap">Résultat</div><b class="amt ${f.res >= 0 ? 'pos' : ''}">${signed(f.res)}</b><div class="kcap">prévu : ${signed(r2(f.bRec - f.bDep))}</div></div></div>`;
  const body = `${table('Recettes', REC, f.rec, true)}${table('Dépenses', DEP, f.dep, false)}`;
  return `<section class="card" id="cptbudget">${head}${sum}${edit ? `<form id="cptbud" data-fy="${start}">${copy}<div style="overflow-x:auto">${body}</div>
    <div class="btns"><button class="btn main small" type="submit">Enregistrer le budget</button>${pre ? '<button type="button" class="btn ghost small" data-act="bdcancel">Annuler</button>' : ''}</div>${pre ? '<p class="note">Montants repris du réel de l’exercice d’avant : corrige-les, puis enregistre.</p>' : ''}</form>`
    : `<div style="overflow-x:auto">${body}</div>${!f.hasBudget ? '<p class="note">Aucun budget prévu pour cet exercice.</p>' : ''}`}
    <p class="note">Le budget se vote d’habitude à l’assemblée générale. Les virements entre comptes n’y entrent pas.</p></section>`;
}

// ---------- bilan ----------
export function bilanView(m, w) {
  const start = curFy(m), f = figures(m, start), p = figures(m, fyPrev(start)), u = ui(), st = stateOf(f), { REC, DEP } = hooks.cptCats;
  const showP = p.tr || p.td;
  const table = (t, cats, real, prev, total, btotal, ptotal) => {
    const rows = cats.filter((c) => real[c] || f.budget[c] || prev[c]);
    return `<table class="ptable bilt"><thead><tr><th scope="col">${t}</th><th scope="col" class="r">Réel</th>${f.hasBudget ? '<th scope="col" class="r">Budget</th>' : ''}${showP ? `<th scope="col" class="r">${fyLabel(p.start)}</th>` : ''}</tr></thead>
      <tbody>${rows.length ? rows.map((c) => `<tr><th scope="row">${esc(c)}</th><td class="r">${fmt(real[c] || 0)}</td>${f.hasBudget ? `<td class="r">${f.budget[c] ? fmt(f.budget[c]) : '—'}</td>` : ''}${showP ? `<td class="r">${prev[c] ? fmt(prev[c]) : '—'}</td>` : ''}</tr>`).join('') : `<tr><td colspan="4" class="empty">Rien pour cet exercice.</td></tr>`}
      <tr class="tot"><th scope="row">Total</th><td class="r">${fmt(total)}</td>${f.hasBudget ? `<td class="r">${fmt(btotal)}</td>` : ''}${showP ? `<td class="r">${fmt(ptotal)}</td>` : ''}</tr></tbody></table>`;
  };
  const accs = `<table class="ptable bilt"><thead><tr><th scope="col">Compte</th><th scope="col" class="r">Au ${dlong(f.start)}</th><th scope="col" class="r">${st === 'cours' ? 'Aujourd’hui' : 'Au ' + dlong(f.end)}</th></tr></thead>
    <tbody>${f.accounts.map((x) => `<tr><th scope="row">${esc(x.a.name)}${x.late ? `<small>ouvert le ${dlong(x.a.opening_day)}</small>` : ''}</th><td class="r">${money(x.start)}</td><td class="r">${money(x.end)}</td></tr>`).join('')}
    <tr class="tot"><th scope="row">Total</th><td class="r">${money(f.accounts.reduce((s, x) => s + x.start, 0))}</td><td class="r">${money(f.accounts.reduce((s, x) => s + x.end, 0))}</td></tr></tbody></table>`;
  const acts = f.acts.length ? `<h4 class="bilh">Actions</h4><p class="note">Pour le compte rendu d’une subvention : recettes et dépenses de chaque action, à recopier dans le formulaire de la subvention.</p>
    <div style="overflow-x:auto"><table class="ptable bilt"><thead><tr><th scope="col">Action</th><th scope="col" class="r">Recettes</th><th scope="col" class="r">Dépenses</th><th scope="col" class="r">Solde</th></tr></thead><tbody>${f.acts.map((a) => `<tr><th scope="row"><button class="klink" data-act="bilact" data-v="${esc(a.name)}" aria-expanded="${u.bilAct === a.name}">${esc(a.name)}</button></th><td class="r">${fmt(a.rec)}</td><td class="r">${fmt(a.dep)}</td><td class="r">${signed(r2(a.rec - a.dep))}</td></tr>${u.bilAct === a.name ? `<tr class="sub"><td colspan="4">${a.lines.map((l) => `<div class="arow"><span>${new Date(l.day + 'T12:00:00').toLocaleDateString('fr-FR')} · ${esc(l.label)} <small>${esc(l.category)}</small></span><b class="amt">${signed(l.amount)}</b></div>`).join('')}</td></tr>` : ''}`).join('')}</tbody></table></div>` : '';
  // points à vérifier avant de clore
  const inFy = (l) => l.day >= f.start && l.day <= f.end;
  const wait = m.all.filter((l) => inFy(l) && l.bank === 'wait').length, sortB = (m.bank?.toSort || []).filter(({ b }) => inFy(b)).length + (m.bank?.recog || []).filter(({ b }) => inFy(b)).length;
  const noR = m.all.filter((l) => inFy(l) && !l.auto && !l.pair && l.amount < 0 && !l.receipt_path && !['Frais bancaires', 'Heures des coachs'].includes(l.category)).length;
  const checks = st !== 'clos' && (wait || sortB || noR) ? `<div class="bilchk"><h4 class="bilh">À vérifier avant de clore</h4>${wait ? `<div class="arow"><span>Lignes « À pointer »</span><b>${wait}</b></div>` : ''}${sortB ? `<div class="arow"><span>Lignes du relevé pas encore rangées</span><b>${sortB}</b></div>` : ''}${noR ? `<div class="arow"><span>Dépenses sans justificatif</span><b>${noR}</b></div>` : ''}</div>` : '';
  // clôture et réouverture
  const cu = closedUntil(), prevOpen = m.all.some((l) => l.day < f.start && (!cu || l.day > cu));
  let close = '';
  if (st === 'fini' && w) close = prevOpen ? `<p class="note">Clos d’abord l’exercice ${fyLabel(fyPrev(f.start))}.</p>` : `<button class="btn ${isArmed('fyclose') ? 'main' : 'ghost'} small" data-act="fyclose" data-v="${f.end}">${isArmed('fyclose') ? 'Confirmer : clore l’exercice ' + fyLabel(f.start) : 'Clore l’exercice ' + fyLabel(f.start)}</button><p class="note">Une fois clos, les lignes de l’exercice ne se modifient plus. Seul le président peut rouvrir.</p>`;
  if (st === 'clos') close = `<p class="note">Exercice clos${S.cpt.books?.closed_at && cu === f.end ? ' le ' + dlong(iso(S.cpt.books.closed_at)) : ''}.</p>${cu === f.end && isPresident() ? `<button class="btn ${isArmed('fyreopen') ? 'main' : 'ghost'} small" data-act="fyreopen">${isArmed('fyreopen') ? 'Confirmer : rouvrir l’exercice' : 'Rouvrir l’exercice'}</button>` : ''}`;
  if (st === 'cours') close = `<p class="note">L’exercice se clôt après le ${dlong(f.end)}.</p>`;
  const startSet = w && !cu ? `<form id="cptfystart" class="bilset">${'<label for="cfm">Début de l’exercice du club</label>'}<select id="cfm" name="m">${MONTHS.map((x, i) => `<option value="${i + 1}" ${fyMonth() === i + 1 ? 'selected' : ''}>1er ${x}</option>`).join('')}</select><button class="btn ghost small" type="submit">Changer</button></form>` : `<p class="note">Début de l’exercice : 1er ${MONTHS[fyMonth() - 1]}.</p>`;
  return `<section class="card" id="cptbilan"><div class="kh"><h3>Bilan</h3>${statePill(f)}</div><div class="bdhead">${fySelect(m, start)}<span class="kcap">du ${dlong(f.start)} au ${dlong(f.end)}</span></div>
    <div class="kgrid bdsum"><div class="card flat"><div class="kcap">Recettes</div><b class="amt">${fmt(f.tr)}</b></div><div class="card flat"><div class="kcap">Dépenses</div><b class="amt">${fmt(f.td)}</b></div><div class="card flat"><div class="kcap">Résultat</div><b class="amt ${f.res >= 0 ? 'pos' : ''}">${signed(f.res)}</b>${showP ? `<div class="kcap">${fyLabel(p.start)} : ${signed(p.res)}</div>` : ''}</div></div>
    <div class="btns"><button class="btn ghost small" data-act="bilprint">Imprimer ou enregistrer en PDF</button><button class="btn ghost small" data-act="bilxlsx">Exporter en Excel</button></div>
    <h4 class="bilh">Recettes</h4><div style="overflow-x:auto">${table('Catégorie', REC, f.rec, p.rec, f.tr, f.bRec, p.tr)}</div>
    <h4 class="bilh">Dépenses</h4><div style="overflow-x:auto">${table('Catégorie', DEP, f.dep, p.dep, f.td, f.bDep, p.td)}</div>
    <h4 class="bilh">Comptes</h4><div style="overflow-x:auto">${accs}</div>${acts}${checks}
    <h4 class="bilh">Clôture</h4>${close}${startSet}</section>`;
}

// ---------- impression (le navigateur propose « Enregistrer en PDF ») ----------
function printHtml(m, f, p) {
  const { REC, DEP } = hooks.cptCats, cname = club()?.name || '', showP = p.tr || p.td;
  const t = (title, cats, real, prev, total, bt, pt) => `<h2>${title}</h2><table><tr><th>Catégorie</th><th>Réel</th>${f.hasBudget ? '<th>Budget</th>' : ''}${showP ? `<th>${fyLabel(p.start)}</th>` : ''}</tr>${cats.filter((c) => real[c] || f.budget[c] || prev[c]).map((c) => `<tr><td>${esc(c)}</td><td>${fmt(real[c] || 0)}</td>${f.hasBudget ? `<td>${f.budget[c] ? fmt(f.budget[c]) : '—'}</td>` : ''}${showP ? `<td>${prev[c] ? fmt(prev[c]) : '—'}</td>` : ''}</tr>`).join('')}<tr class="t"><td>Total</td><td>${fmt(total)}</td>${f.hasBudget ? `<td>${fmt(bt)}</td>` : ''}${showP ? `<td>${fmt(pt)}</td>` : ''}</tr></table>`;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Bilan ${esc(cname)} ${fyLabel(f.start)}</title><style>
    body{font-family:system-ui,sans-serif;color:#11162E;margin:24px;font-size:12pt}h1{font-size:20pt;margin:0 0 4px}h2{font-size:14pt;margin:22px 0 6px}p{margin:0 0 8px;color:#4A5068}
    table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #D8DCEA;padding:6px 8px;text-align:right}th:first-child,td:first-child{text-align:left}tr.t td{font-weight:700;border-top:2px solid #11162E}
    .r{font-size:14pt;font-weight:700}@page{margin:15mm}</style></head><body>
    <h1>${esc(cname)} · bilan de l’exercice ${fyLabel(f.start)}</h1><p>Du ${dlong(f.start)} au ${dlong(f.end)}${stateOf(f) === 'cours' ? ' (exercice en cours, chiffres au ' + dlong(today()) + ')' : stateOf(f) === 'clos' ? ' · exercice clos' : ''}.</p>
    <p class="r">Recettes ${fmt(f.tr)} · Dépenses ${fmt(f.td)} · Résultat ${signed(f.res)}</p>
    ${t('Recettes', REC, f.rec, p.rec, f.tr, f.bRec, p.tr)}${t('Dépenses', DEP, f.dep, p.dep, f.td, f.bDep, p.td)}
    <h2>Comptes</h2><table><tr><th>Compte</th><th>Au ${dlong(f.start)}</th><th>${stateOf(f) === 'cours' ? 'Au ' + dlong(today()) : 'Au ' + dlong(f.end)}</th></tr>${f.accounts.map((x) => `<tr><td>${esc(x.a.name)}</td><td>${money(x.start)}</td><td>${money(x.end)}</td></tr>`).join('')}</table>
    ${f.acts.length ? `<h2>Actions</h2><table><tr><th>Action</th><th>Recettes</th><th>Dépenses</th><th>Solde</th></tr>${f.acts.map((a) => `<tr><td>${esc(a.name)}</td><td>${fmt(a.rec)}</td><td>${fmt(a.dep)}</td><td>${signed(r2(a.rec - a.dep))}</td></tr>`).join('')}</table>` : ''}
    <p style="margin-top:24px">Comptabilité de trésorerie tenue dans mypocketclub. L’argent ne passe pas par mypocketclub.</p></body></html>`;
}

// ---------- export Excel ----------
async function exportXlsx(m, f) {
  let X; try { X = await loadXlsx(); } catch { return toast('Export impossible pour l’instant (connexion ?). Réessaie.'); }
  const accName = (id) => m.acc.find((a) => a.id === id)?.name || '';
  const lines = m.all.filter((l) => l.day >= f.start && l.day <= f.end).sort((a, b) => a.day.localeCompare(b.day));
  const lg = await sb.rpc('log_export', { p_club: S.clubId, p_kind: 'comptes', p_rows: lines.length });
  if (lg.error) return toast('Export refusé : ' + (lg.error.message || 'réservé à la trésorerie') + '.');
  const { REC, DEP } = hooks.cptCats, cname = club()?.name || '';
  const L = [[`${cname} · comptes de l’exercice ${fyLabel(f.start)} (du ${dlong(f.start)} au ${dlong(f.end)})`], [], ['Date', 'Libellé', 'Catégorie', 'Action', 'Compte', 'Recette (€)', 'Dépense (€)', 'Pointé', 'Justificatif']];
  lines.forEach((l) => L.push([new Date(l.day + 'T12:00:00').toLocaleDateString('fr-FR'), l.label, l.category, l.action || '', accName(l.account_id), l.amount > 0 ? r2(l.amount) : '', l.amount < 0 ? r2(-l.amount) : '', l.bank === 'ok' ? 'oui' : 'non', l.receipt_path ? 'oui' : (l.auto ? '' : 'non')]));
  const B = [[`${cname} · bilan de l’exercice ${fyLabel(f.start)}`], [], ['Catégorie', 'Sens', 'Réel (€)', 'Budget (€)']];
  REC.forEach((c) => B.push([c, 'Recette', f.rec[c] || 0, f.budget[c] ?? '']));
  DEP.forEach((c) => B.push([c, 'Dépense', f.dep[c] || 0, f.budget[c] ?? '']));
  B.push([], ['Total des recettes', '', f.tr, f.bRec], ['Total des dépenses', '', f.td, f.bDep], ['Résultat', '', f.res, r2(f.bRec - f.bDep)]);
  const C = [['Compte', `Au ${dlong(f.start)} (€)`, `${stateOf(f) === 'cours' ? 'Aujourd’hui' : 'Au ' + dlong(f.end)} (€)`]];
  f.accounts.forEach((x) => C.push([x.a.name, x.start, x.end]));
  const A = [['Action', 'Recettes (€)', 'Dépenses (€)', 'Solde (€)']];
  f.acts.forEach((a) => A.push([a.name, r2(a.rec), r2(a.dep), r2(a.rec - a.dep)]));
  const wb = X.utils.book_new(), add = (rows, name, cols) => { const ws = X.utils.aoa_to_sheet(rows); ws['!cols'] = cols.map((w) => ({ wch: w })); X.utils.book_append_sheet(wb, ws, name); };
  add(L, 'Lignes', [11, 36, 22, 18, 18, 12, 12, 8, 11]); add(B, 'Bilan', [26, 10, 12, 12]); add(C, 'Comptes', [24, 18, 18]); if (f.acts.length) add(A, 'Actions', [24, 14, 14, 14]);
  download(new Blob([X.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `Comptes ${cname.replace(/[^\p{L}\p{N} _-]+/gu, '')} ${fyLabel(f.start)}.xlsx`);
  toast('Export prêt. Il est inscrit au journal du club.');
}

// ---------- actions ----------
const W8 = () => !!S.cpt?.write;
Object.assign(ACTIONS, {
  cptview: (el, d) => { const u = ui(); u.view = d.v || 'live'; u.form = null; render(true); },
  bdcopy: () => { const m = hooks.cptModel(), p = figures(m, fyPrev(curFy(m))); ui().bdPre = { ...p.rec, ...p.dep }; render(true); },
  bdcancel: () => { ui().bdPre = null; render(true); },
  bilact: (el, d) => { const u = ui(); u.bilAct = u.bilAct === d.v ? null : d.v; render(true); },
  bilprint: () => {
    const m = hooks.cptModel(), start = curFy(m), html = printHtml(m, figures(m, start), figures(m, fyPrev(start)));
    const w = window.open('', '_blank'); if (!w) return toast('Autorise les fenêtres de mypocketclub pour imprimer le bilan.');
    w.document.open(); w.document.write(html); w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch (e) { console.error(e); } }, 400);
  },
  bilxlsx: async () => { const m = hooks.cptModel(); await exportXlsx(m, figures(m, curFy(m))); },
  fyclose: async (el, d) => {
    if (!W8() || !armed('fyclose')) return;
    if (await run(sb.rpc('books_close', { p_club: S.clubId, p_end: d.v }), 'Exercice clos.')) await hooks.cptReload();
  },
  fyreopen: async () => {
    if (!armed('fyreopen')) return;
    if (await run(sb.rpc('books_reopen', { p_club: S.clubId }), 'Exercice rouvert.')) await hooks.cptReload();
  },
});
Object.assign(FORMS, {
  cptbud: async (v, f) => {
    if (!W8()) return;
    const fy = f.dataset.fy, rows = [];
    for (const [k, x] of Object.entries(v)) {
      if (!k.startsWith('b:') || String(x).trim() === '') continue;
      const n = num(x); if (n == null || n < 0) return toast('Montant illisible pour « ' + k.slice(2) + ' ».');
      if (n > 0) rows.push({ club_id: S.clubId, fy_start: fy, category: k.slice(2), amount: r2(n) });
    }
    if (!(await run(sb.from('club_budget').delete().eq('club_id', S.clubId).eq('fy_start', fy)))) return;
    if (rows.length && !(await run(sb.from('club_budget').insert(rows)))) { await hooks.cptReload(); return; }
    ui().bdPre = null; toast('Budget enregistré.'); await hooks.cptReload();
  },
  cptfystart: async (v) => {
    if (!W8()) return;
    if (await run(sb.rpc('books_set_start', { p_club: S.clubId, p_month: +v.m }), 'Début de l’exercice changé.')) { ui().fy = null; await hooks.cptReload(); }
  },
});
