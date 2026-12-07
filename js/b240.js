// mypocketclub · bêta 2.4.0 (Gaël, 5 décembre 2026, 13 h 39 ; chantier claude/80, lot 1 ; n° 346)
//   2.4.1 (Gaël, 16 h 19) : « + Dépense » et « + Recette » à la place de « Ajouter une ligne » (mot de comptable), sur tous les écrans ;
//   le téléphone ajoute, modifie et supprime une ligne et note le paiement des heures ; comptes et virements restent sur tablette et ordinateur ;
//   catégorie « Frais bancaires ».
//   2.5.0 (lot 2, n° 347) : relevé de banque, pointage et justificatifs : js/b250.js.
//   2.6.0 (lot 3, n° 348) : exercice, budget, bilan, actions, export, clôture : js/b260.js ; la « saison » des comptes devient l'exercice du club.
//   Comptes du club « en direct » : onglet « Comptes » de l'espace Trésorier (et de la page de la fonction chez le président).
//   Comptes (banque, caisse, livret) avec un solde de départ ; lignes de recettes et de dépenses ; virement entre deux comptes.
//   Arrive tout seul : chaque versement de cotisation noté dans l'application est une recette (rien n'est recopié, tout est additionné
//   à l'affichage) ; un relevé d'heures validé devient une dépense quand la trésorerie note son paiement.
//   Qui écrit est décidé par la base (accounts_can_write).
//   L'argent ne passe jamais par mypocketclub : ici, on note.
import { S, sb, esc, run, toast, render, hooks, ACTIONS, FORMS, armed, isArmed, name, num, SEASON, teamName, plural, sportEx } from './core.js';
import { icon, field } from './ui.js';
import { todoTiles, klink } from './b110.js';
import { analyse, bankBlock, importPanel, receiptField, attachReceipt, dropReceipts } from './b250.js';
import { fyStartOf, isClosedDay, closedUntil, budgetView, bilanView } from './b260.js';

const REC = ['Cotisations', 'Subventions', 'Buvette et événements', 'Sponsors et dons', 'Autres recettes'];
const DEP = ['Licences et fédération', 'Heures des coachs', 'Arbitrage', 'Matériel', 'Déplacements', 'Salles et assurances', 'Frais bancaires', 'Autres dépenses'];
const TRANSFER = 'Virement entre comptes';
const KINDS = { banque: 'Banque', caisse: 'Caisse', livret: 'Livret' };
const iso = (d) => new Date(d).toLocaleDateString('sv-SE');
const today = () => iso(new Date());
const seasonStart = () => fyStartOf(today()); // 2.6.0 : début de l'exercice du club (1er juillet par défaut)
const r2 = (n) => Math.round((+n || 0) * 100) / 100;
const fmt = (n) => r2(Math.abs(n)).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const money = (n) => (n < 0 ? '− ' : '') + fmt(n);
const signed = (n) => (n < 0 ? '− ' : '+ ') + fmt(n);
const dshort = (d) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const dlong = (d) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const pname = (p) => [p.first_name, p.last_name].filter(Boolean).join(' ');
const ui = () => (S.cptUI = S.cptUI || { form: null, edit: null, acc: null, more: 30 });

// ---------- lecture (une seule à la fois : la promesse en cours est gardée, piège du n° 338) ----------
let pending = null;
async function load() {
  const c = S.clubId;
  const [a, l, st, rt, w, bk, bo, bu] = await Promise.all([
    sb.from('club_accounts').select('*').eq('club_id', c),
    sb.from('club_ledger').select('*').eq('club_id', c).order('day', { ascending: false }).limit(3000),
    sb.from('coach_statements').select('id,user_id,month,total_minutes').eq('club_id', c).eq('status', 'validated').gte('month', iso(Date.now() - 548 * 864e5)), // 18 mois : un relevé validé non payé reste à payer d'un exercice à l'autre
    sb.from('coach_rates').select('user_id,rate').eq('club_id', c),
    sb.rpc('accounts_can_write', { p_club: c }),
    sb.from('club_bank_lines').select('*').eq('club_id', c).order('day', { ascending: false }).limit(5000),
    sb.from('club_books').select('*').eq('club_id', c).maybeSingle(),
    sb.from('club_budget').select('*').eq('club_id', c),
  ]);
  S.cpt = { club: c, err: !!(a.error || l.error), accounts: a.data || [], lines: l.data || [], statements: st.data || [],
    rates: Object.fromEntries((rt.data || []).map((x) => [x.user_id, +x.rate])), write: w.data === true, bank: bk.data || [], books: bo.data || null, budget: bu.data || [] };
}
const empty = (c) => ({ club: c, err: true, accounts: [], lines: [], statements: [], rates: {}, write: false, bank: [], books: null, budget: [] });
function ready() {
  if (S.cpt && S.cpt.club === S.clubId) return true;
  if (!pending) { const c = S.clubId; pending = load().catch((e) => { console.error(e); S.cpt = empty(c); }).finally(() => { pending = null; render(true); }); }
  return false;
}
async function reload() { try { await load(); } catch (e) { console.error(e); } render(true); }

// ---------- calcul : soldes, saison, catégories, heures à payer ----------
export function model() {
  const d = S.cpt;
  const acc = [...d.accounts].sort((a, b) => (a.position || 0) - (b.position || 0) || String(a.created_at).localeCompare(String(b.created_at)));
  const def = acc.find((a) => a.is_default) || acc[0] || null;
  const own = (pid) => (S.players || []).find((p) => p.id === pid && !p.from_partner);
  // cotisations : chaque versement noté, depuis le solde de départ du compte par défaut
  const auto = def ? (S.payments || []).map((x) => ({ x, p: own(x.player_id) })).filter((o) => o.p && iso(o.x.paid_at) >= def.opening_day)
    .map(({ x, p }) => ({ id: 'pay-' + x.id, payId: x.id, auto: 'cotis', account_id: def.id, day: iso(x.paid_at), created_at: x.paid_at, label: 'Cotisation · ' + pname(p), sub: [teamName(p.team_id), x.method].filter(Boolean).join(' · '), category: 'Cotisations', amount: +x.amount })) : [];
  const manual = d.lines.map((l) => ({ ...l, amount: +l.amount, auto: l.source === 'heures' ? 'heures' : null }));
  const all = [...manual, ...auto].sort((a, b) => b.day.localeCompare(a.day) || String(b.created_at || '').localeCompare(String(a.created_at || '')));
  const bal = Object.fromEntries(acc.map((a) => [a.id, +a.opening || 0]));
  all.forEach((l) => { if (bal[l.account_id] != null) bal[l.account_id] = r2(bal[l.account_id] + l.amount); });
  const total = r2(acc.reduce((s, a) => s + bal[a.id], 0)), opening = r2(acc.reduce((s, a) => s + (+a.opening || 0), 0));
  const ss = seasonStart(), season = all.filter((l) => l.day >= ss && l.category !== TRANSFER);
  const rec = r2(season.filter((l) => l.amount > 0).reduce((s, l) => s + l.amount, 0)), dep = r2(season.filter((l) => l.amount < 0).reduce((s, l) => s - l.amount, 0));
  const by = (cats, sign) => cats.map((c) => ({ l: c, n: r2(season.filter((l) => l.category === c).reduce((s, l) => s + sign * l.amount, 0)) })).filter((x) => x.n !== 0).sort((a, b) => b.n - a.n);
  // heures : relevés validés de la saison pas encore payés
  const paid = new Set(d.lines.filter((l) => l.source === 'heures').map((l) => l.source_ref));
  const due = d.statements.filter((s) => !paid.has(s.id)).map((s) => { const rate = d.rates[s.user_id]; return { s, rate, amount: rate != null ? r2(((+s.total_minutes || 0) / 60) * rate) : null }; });
  const toPay = due.filter((x) => x.amount > 0), noRate = due.filter((x) => x.amount == null && (+x.s.total_minutes || 0) > 0);
  const cotis = r2(auto.filter((l) => l.day >= ss).reduce((s, l) => s + l.amount, 0));
  const hpaid = r2(manual.filter((l) => l.auto === 'heures' && l.day >= ss).reduce((s, l) => s - l.amount, 0));
  const out = { acc, def, all, bal, total, opening, rec, dep, res: r2(rec - dep), recBy: by(REC, 1), depBy: by(DEP, -1), toPay, noRate, toPaySum: r2(toPay.reduce((s, x) => s + x.amount, 0)), cotis, hpaid };
  out.bank = analyse(out, d); // 2.5.0 : relevé de banque (pointé, à pointer, reconnues, à ranger)
  const ss2 = seasonStart();
  out.noRcpt = all.filter((l) => !l.auto && !l.pair && l.amount < 0 && !l.receipt_path && l.day >= ss2 && !['Frais bancaires', 'Heures des coachs'].includes(l.category));
  return out;
}

// ---------- formulaires (tablette et ordinateur) ----------
const accOpts = (acc, sel) => acc.map((a) => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
function lineForm(m, id, sens) {
  const l = id ? S.cpt.lines.find((x) => x.id === id) : null, cat = l?.category || '';
  const dep = l ? +l.amount < 0 : sens !== 'rec', list = dep ? DEP : REC.filter((c) => c !== 'Cotisations' || cat === c);
  const opts = list.map((c) => `<option ${c === cat ? 'selected' : ''}>${esc(c)}</option>`).join('');
  const t = l ? (dep ? 'Modifier la dépense' : 'Modifier la recette') : dep ? 'Nouvelle dépense' : 'Nouvelle recette';
  const del = l ? `<button class="btn small danger ${isArmed('cptdel' + l.id) ? 'armed' : ''}" type="button" data-act="cptdel" data-id="${l.id}">${isArmed('cptdel' + l.id) ? 'Confirmer la suppression' : 'Supprimer'}</button>` : '';
  return `<form id="cptline" class="card" data-sens="${dep ? 'dep' : 'rec'}" ${l ? `data-id="${l.id}"` : ''}><div class="kick">${t}</div><div class="fgrid">
    ${field('cl3', dep ? 'Montant payé (€)' : 'Montant reçu (€)', `<input id="cl3" name="amount" type="text" inputmode="decimal" autocomplete="off" required placeholder="0,00" value="${l ? String(Math.abs(+l.amount)).replace('.', ',') : ''}">`)}
    ${field('cl2', 'Catégorie', `<select id="cl2" name="category" required><option value="">Choisir…</option>${opts}</select>`)}
    ${field('cl4', 'Libellé', `<input id="cl4" name="label" type="text" maxlength="80" autocomplete="off" required placeholder="${dep ? 'ex. 12 ballons taille 5' : 'ex. Subvention de la mairie'}" value="${esc(l?.label || '')}">`)}
    ${field('cl1', 'Date', `<input id="cl1" name="day" type="date" required value="${l?.day || today()}">`)}
    ${m.acc.length > 1 ? field('cl5', 'Compte', `<select id="cl5" name="account">${accOpts(m.acc, l?.account_id || m.def?.id)}</select>`) : `<input type="hidden" name="account" value="${m.def?.id || ''}">`}
    ${field('cl7', 'Action (facultatif, pour une subvention)', `<input id="cl7" name="action" type="text" maxlength="40" autocomplete="off" list="cptacts" placeholder="${sportEx('action')}" value="${esc(l?.action || '')}"><datalist id="cptacts">${[...new Set(S.cpt.lines.map((x) => x.action).filter(Boolean))].sort().map((x) => `<option value="${esc(x)}"></option>`).join('')}</datalist>`)}
    ${receiptField(l)}
  </div>${dep ? '' : '<p class="note">Les cotisations se notent dans l’onglet Cotisations : elles arrivent ici toutes seules.</p>'}
  <div class="btns"><button class="btn main small" type="submit">${l ? 'Enregistrer' : dep ? 'Ajouter la dépense' : 'Ajouter la recette'}</button><button class="btn ghost small" type="button" data-act="cptform" data-v="">Annuler</button>${del}</div></form>`;
}
function transferForm(m) {
  const other = m.acc.find((a) => a.id !== m.def?.id);
  return `<form id="cpttr" class="card"><div class="kick">Virement entre deux comptes du club</div><div class="fgrid">
    ${field('ct1', 'Du compte', `<select id="ct1" name="from">${accOpts(m.acc, other?.id)}</select>`)}
    ${field('ct2', 'Vers le compte', `<select id="ct2" name="to">${accOpts(m.acc, m.def?.id)}</select>`)}
    ${field('ct3', 'Montant (€)', `<input id="ct3" name="amount" type="text" inputmode="decimal" autocomplete="off" required placeholder="0,00">`)}
    ${field('ct4', 'Date', `<input id="ct4" name="day" type="date" required value="${today()}">`)}
    ${field('ct5', 'Libellé', `<input id="ct5" name="label" type="text" maxlength="80" autocomplete="off" placeholder="ex. Dépôt de la caisse">`)}
  </div><p class="note">Un virement entre tes comptes ne compte ni en recette ni en dépense.</p>
  <div class="btns"><button class="btn main small" type="submit">Noter le virement</button><button class="btn ghost small" type="button" data-act="cptform" data-v="">Annuler</button></div></form>`;
}
function accForm(a) {
  return `<form id="cptacc" class="card flat" ${a ? `data-id="${a.id}"` : ''}><div class="kick">${a ? 'Modifier le compte' : 'Nouveau compte'}</div><div class="fgrid">
    ${field('ca1', 'Nom du compte', `<input id="ca1" name="name" type="text" maxlength="40" autocomplete="off" required placeholder="ex. Compte courant" value="${esc(a?.name || '')}">`)}
    ${field('ca2', 'Type', `<select id="ca2" name="kind">${Object.entries(KINDS).map(([k, l]) => `<option value="${k}" ${a?.kind === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
    ${field('ca3', 'Solde de départ (€)', `<input id="ca3" name="opening" type="text" inputmode="decimal" autocomplete="off" required value="${a ? String(+a.opening).replace('.', ',') : ''}" placeholder="0,00">`)}
    ${field('ca4', 'À la date du', `<input id="ca4" name="opening_day" type="date" required value="${a?.opening_day || seasonStart()}">`)}
  </div><p class="note">Le solde de départ est ce qu’il y avait sur le compte ce jour-là. Tout ce qui vient après s’ajoute ou se retire.</p>
  <div class="btns"><button class="btn main small" type="submit">${a ? 'Enregistrer' : 'Créer le compte'}</button>${S.cpt.accounts.length ? '<button class="btn ghost small" type="button" data-act="cptacc" data-id="">Annuler</button>' : ''}</div></form>`;
}
function accountsPanel(m) {
  const u = ui();
  const rows = m.acc.map((a) => `<div class="arow"><span><b>${esc(a.name)}</b> <span class="pill">${KINDS[a.kind] || ''}</span>${a.is_default ? ' <span class="pill blue">Par défaut</span>' : ''}<br><span class="det">${money(+a.opening)} au ${dlong(a.opening_day)}</span></span>
    <span class="btns"><button class="btn ghost small" data-act="cptacc" data-id="${a.id}">Modifier</button>${a.is_default ? '' : `<button class="btn ghost small" data-act="cptaccdef" data-id="${a.id}">Par défaut</button><button class="btn small danger ${isArmed('cptaccdel' + a.id) ? 'armed' : ''}" data-act="cptaccdel" data-id="${a.id}">${isArmed('cptaccdel' + a.id) ? 'Confirmer' : 'Supprimer'}</button>`}</span></div>`).join('');
  const f = u.acc === 'new' ? accForm(null) : u.acc ? accForm(m.acc.find((a) => a.id === u.acc)) : `<button class="btn ghost small" data-act="cptacc" data-id="new">${icon('plus', 18)}Ajouter un compte</button>`;
  return `<section class="card"><div class="kh"><h3>Comptes du club</h3><button class="klink" data-act="cptform" data-v="">Fermer</button></div>${rows}<p class="note">Les cotisations et les heures des coachs vont sur le compte « par défaut ».</p>${f}</section>`;
}

// ---------- blocs ----------
const autoPill = (l) => (l.auto ? ' <span class="pill blue">Auto</span>' : '');
function payBlock(m, w) {
  if (!m.toPay.length && !m.noRate.length) return '';
  const mois = (s) => new Date(s.month + 'T12:00:00').toLocaleDateString('fr-FR', { month: 'long' });
  const hh = (s) => (Math.round((+s.total_minutes || 0) / 6) / 10).toLocaleString('fr-FR') + ' h';
  const rows = m.toPay.map((x) => `<div class="arow"><span><b>${esc(name(x.s.user_id))}</b> · ${esc(mois(x.s))}<br><span class="det">relevé validé · ${hh(x.s)} · ${fmt(x.amount)}</span></span>${w ? `<button class="btn small ${isArmed('cptpay' + x.s.id) ? 'main' : 'ghost'}" data-act="cptpay" data-id="${x.s.id}">${isArmed('cptpay' + x.s.id) ? 'Confirmer : payé' : 'Noter le paiement'}</button>` : `<b class="amt">${fmt(x.amount)}</b>`}</div>`).join('');
  const nr = m.noRate.map((x) => `<div class="arow"><span><b>${esc(name(x.s.user_id))}</b> · ${esc(mois(x.s))}<br><span class="det">relevé validé · ${hh(x.s)} · pas de taux horaire</span></span><span class="pill wait">Taux manquant</span></div>`).join('');
  return `<section class="card" id="cptpayblk"><div class="kh"><h3>Heures des coachs à payer</h3><span class="pill blue">Auto</span></div>${rows}${nr}<p class="note">Un relevé validé est une dépense prévue. Elle entre dans les comptes quand tu notes son paiement${m.def ? ` (compte « ${esc(m.def.name)} », à la date du jour)` : ''}.${m.noRate.length ? ' Sans taux horaire, pas de montant : règle-le dans l’onglet Heures des coachs.' : ''}</p></section>`;
}
function linesBlock(m, w) {
  const u = ui(), accName = (id) => m.acc.find((a) => a.id === id)?.name || '—';
  if (!m.all.length) return `<section class="card"><div class="kh"><h3>Dernières lignes</h3></div><p class="empty">Aucune ligne pour l’instant. Les versements de cotisations arriveront ici tout seuls.</p></section>`;
  const flt = u.filter === 'norcpt', src = flt ? m.noRcpt : m.all, l = src.slice(0, u.more);
  const st = (x) => (x.bank === 'ok' ? ' <span class="pill ok">Pointé</span>' : x.bank === 'wait' ? ' <span class="pill wait">À pointer</span>' : '');
  const rc = (x) => (x.receipt_path ? ` <button class="klink" data-act="cptrcptview" data-p="${esc(x.receipt_path)}">Justificatif</button>` : '');
  const acts = (x) => (!w || x.auto === 'cotis' || isClosedDay(x.day) ? (isClosedDay(x.day) && !x.auto ? '<span class="pill">Clos</span>' : '') : `<span class="btns">${x.auto || x.pair ? '' : `<button class="btn ghost small" data-act="cptedit" data-id="${x.id}">Modifier</button>`}<button class="btn small danger ${isArmed('cptdel' + x.id) ? 'armed' : ''}" data-act="cptdel" data-id="${x.id}">${isArmed('cptdel' + x.id) ? 'Confirmer' : 'Supprimer'}</button></span>`);
  const amt = (x) => `<span class="amt ${x.amount > 0 ? 'pos' : ''}">${signed(x.amount)}</span>`;
  const tb = `<div class="cpt-pc" style="overflow-x:auto"><table class="ptable"><thead><tr><th scope="col">Date</th><th scope="col">Ligne</th><th scope="col" class="cwide">Catégorie</th><th scope="col" class="cwide">Compte</th><th scope="col" class="r">Montant</th>${w ? '<th scope="col"><span class="sr">Actions</span></th>' : ''}</tr></thead><tbody>${l.map((x) => `<tr><td>${dshort(x.day)}</td><td><b>${esc(x.label)}</b>${autoPill(x)}${st(x)}${rc(x)}${x.sub ? `<small>${esc(x.sub)}</small>` : ''}${x.action ? `<small>Action : ${esc(x.action)}</small>` : ''}<small class="cnarrow">${esc(x.category)} · ${esc(accName(x.account_id))}</small></td><td class="cwide">${esc(x.category)}</td><td class="cwide">${esc(accName(x.account_id))}</td><td class="r">${amt(x)}</td>${w ? `<td class="r">${acts(x)}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
  const inner = (x) => `<span class="g"><span>${esc(x.label)}${autoPill(x)}${st(x)}</span><small>${dshort(x.day)} · ${esc(x.category)} · ${esc(accName(x.account_id))}${x.receipt_path ? ' · justificatif joint' : ''}</small></span>${amt(x)}`;
  const li = `<div class="list cpt-tel">${l.map((x) => (w && !x.auto && !x.pair && !isClosedDay(x.day) ? `<button type="button" class="row" data-act="cptedit" data-id="${x.id}" aria-label="Modifier : ${esc(x.label)}">${inner(x)}</button>` : `<div class="row static">${inner(x)}</div>`)).join('')}</div>`;
  const more = src.length > u.more ? `<button class="btn ghost small" data-act="cptmore">Voir plus (${src.length - u.more})</button>` : '';
  if (flt && !src.length) { u.filter = null; return linesBlock(m, w); }
  return `<section class="card" id="cptlines"><div class="kh"><h3>${flt ? 'Dépenses sans justificatif' : 'Dernières lignes'}</h3>${flt ? '<button class="klink" data-act="cptall">Tout afficher</button>' : `<span class="kcap">${plural(m.all.length, 'ligne', 'lignes')}</span>`}</div>${tb}${li}${more}<p class="note">« Auto » : la ligne vient d’ailleurs dans l’application (un versement de cotisation, un relevé d’heures payé). Un versement se corrige dans l’onglet Cotisations.${w ? '<span class="cpt-tel"> Touche une ligne pour la modifier.</span>' : ''}</p></section>`;
}

// ---------- la page ----------
function body(key, mine) {
  if (!ready()) return '<div class="card"><p class="note" style="margin:0">Lecture des comptes…</p></div>';
  const d = S.cpt, u = ui(), w = d.write, go = (id) => `data-k="${esc(key || '')}" data-v="${id}"`;
  if (d.err) return `<div class="card"><p class="note">Les comptes n’ont pas pu être lus. Vérifie ta connexion.</p><button class="btn ghost small" data-act="cptreload">Réessayer</button></div>`;
  const ro = w ? '' : `<p class="note">${icon('lock', 16)} Lecture seule : les comptes sont tenus par le trésorier.</p>`;
  const tel = w ? '<p class="note cpt-tel">Les comptes et les virements entre comptes se gèrent sur tablette ou ordinateur.</p>' : '';
  if (!d.accounts.length) {
    return `<div class="cpt" data-cpt="vide"><section class="card"><div class="kh"><h3>Les comptes du club, en direct</h3></div><p>Note ce que le club a en banque et en caisse, puis ses recettes et ses dépenses. Les cotisations et les heures des coachs arrivent toutes seules.</p><p class="note">L’argent ne passe jamais par mypocketclub : ici, on note.</p>${w ? '<p class="note cpt-tel">Pour créer le premier compte, ouvre mypocketclub sur une tablette ou un ordinateur.</p>' : '<p class="note">Aucun compte n’est encore créé. C’est le trésorier qui les crée.</p>'}</section>${w ? `<div class="cpt-pc">${accForm(null)}</div>` : ''}<span data-pro="1" hidden></span></div>`;
  }
  const m = model();
  const bar = w ? `<div class="btns cptbar"><button class="btn main small add" data-act="cptform" data-v="dep">${icon('plus', 18)}Dépense</button><button class="btn main small add" data-act="cptform" data-v="rec">${icon('plus', 18)}Recette</button>${m.acc.length > 1 ? '<button class="btn ghost small cpt-pc" data-act="cptform" data-v="transfer">Virement entre comptes</button>' : ''}<button class="btn ghost small cpt-pc" data-act="cptform" data-v="import">Charger un relevé</button><button class="btn ghost small cpt-pc" data-act="cptform" data-v="accounts">Gérer les comptes</button></div>` : '';
  const form = !w ? '' : u.form === 'dep' || u.form === 'rec' || u.form === 'edit' ? lineForm(m, u.form === 'edit' ? u.edit : null, u.form) : `<div class="cpt-pc">${u.form === 'transfer' ? transferForm(m) : u.form === 'accounts' ? accountsPanel(m) : u.form === 'import' ? importPanel(m) : ''}</div>`;
  const tiles = [
    { n: m.bank.recog.length, l: 'Lignes de banque reconnues', s: 'à valider', act: 'cptgo', attrs: 'data-v="cptbank"' },
    { n: m.bank.toSort.length, l: 'Lignes de banque à ranger', s: 'une catégorie à choisir', act: 'cptgo', attrs: 'data-v="cptbank"' },
    { n: m.toPay.length, l: 'Heures des coachs à payer', s: fmt(m.toPaySum) + ' validés', act: 'cptgo', attrs: 'data-v="cptpayblk"' },
    { n: m.noRcpt.length, l: 'Dépenses sans justificatif', s: fmt(m.noRcpt.reduce((t, l) => t - l.amount, 0)) + ' à justifier', act: 'cptnorcpt', attrs: '' },
    { n: m.noRate.length, l: 'Relevés sans taux horaire', s: 'pas de montant', act: 'ftab', attrs: go('heures') }].filter((t) => t.n);
  const todo = tiles.length ? `<div class="dsec"><div class="kick">À traiter</div>${todoTiles(tiles)}</div>` : '';
  const caisse = `<section class="card kcard" data-k="caisse"><div class="kh"><h3>En caisse aujourd’hui</h3></div><div class="khero">${money(m.total)}</div><div class="kcap">${plural(m.acc.length, 'compte', 'comptes')}</div>${m.acc.map((a) => `<div class="arow"><span>${esc(a.name)}</span><b class="amt">${money(m.bal[a.id])}</b></div>`).join('')}</section>`;
  const mx = Math.max(m.rec, m.dep, 1);
  const res = `<section class="card kcard" data-k="resultat"><div class="kh"><h3>Résultat de l’exercice</h3></div><div class="khero ${m.res >= 0 ? 'pos' : ''}">${signed(m.res)}</div><div class="kcap">depuis le ${dlong(seasonStart())}</div>
    <div class="arow"><span>Recettes</span><b class="amt">${fmt(m.rec)}</b></div><div class="cbar"><span class="rec" style="width:${((100 * m.rec) / mx).toFixed(1)}%"></span></div>
    <div class="arow nob"><span>Dépenses</span><b class="amt">${fmt(m.dep)}</b></div><div class="cbar"><span style="width:${((100 * m.dep) / mx).toFixed(1)}%"></span></div></section>`;
  const autoc = `<section class="card kcard" data-k="auto"><div class="kh"><h3>Arrive tout seul</h3><span class="pill blue">Auto</span></div><div class="kcap">Ce que tu notes ailleurs dans l’appli entre ici sans ressaisie.</div>
    <div class="arow"><span><b>Cotisations</b><br><span class="det">${fmt(m.cotis)} encaissés cette saison</span></span>${klink('Cotisations', 'ftab', go('cotis'))}</div>
    <div class="arow"><span><b>Heures des coachs</b><br><span class="det">${fmt(m.hpaid)} payés${m.toPay.length ? ' · ' + fmt(m.toPaySum) + ' à payer' : ''}</span></span>${klink('Heures', 'ftab', go('heures'))}</div></section>`;
  const cat = (t, items, rec) => `<section class="card"><div class="kh"><h3>${t}</h3></div>${items.length ? `<div class="cbars">${items.map((x) => `<div class="cb"><span class="cl">${esc(x.l)}${x.l === 'Cotisations' || x.l === 'Heures des coachs' ? ' <span class="pill blue">Auto</span>' : ''}</span><span class="cbar"><span class="${rec ? 'rec' : ''}" style="width:${((100 * x.n) / Math.max(1, items[0].n)).toFixed(1)}%"></span></span><b class="amt">${fmt(x.n)}</b></div>`).join('')}</div>` : '<p class="empty">Rien pour l’instant.</p>'}</section>`;
  const view = u.view || 'live', chip = (v, t) => `<button class="chip ${view === v ? 'on' : ''}" data-act="cptview" data-v="${v}" aria-pressed="${view === v}">${t}</button>`;
  const views = `<div class="cptviews" role="group" aria-label="Vue des comptes">${chip('live', 'En direct')}${chip('budget', 'Budget')}${chip('bilan', 'Bilan')}</div>`;
  if (view === 'budget') return `<div class="cpt" data-cpt="budget">${ro}${views}${budgetView(m, w)}<span data-pro="1" hidden></span></div>`;
  if (view === 'bilan') return `<div class="cpt" data-cpt="bilan">${ro}${views}${bilanView(m, w)}<span data-pro="1" hidden></span></div>`;
  return `<div class="cpt" data-cpt="ok">${ro}${views}${bar}${form}${todo}<div class="kgrid">${caisse}${res}${autoc}</div>${payBlock(m, w)}${bankBlock(m, w)}<div class="cgrid cpt-pc grid">${cat('Recettes par catégorie', m.recBy, true)}${cat('Dépenses par catégorie', m.depBy)}</div>${linesBlock(m, w)}${tel}<p class="note">L’argent ne passe jamais par mypocketclub : ici, on note et on suit.</p><span data-pro="1" hidden></span></div>`;
}
hooks.comptesBody = body;
hooks.cptReload = () => reload();
hooks.cptModel = () => model();
hooks.cptUi = () => ui();
hooks.cptCats = { REC, DEP };

// ---------- actions ----------
const prevFtab = ACTIONS.ftab; // ouvrir l'onglet relit les comptes (un relevé d'heures a pu être validé entre-temps)
ACTIONS.ftab = (el, d) => { if (d.v === 'comptes' && !pending) S.cpt = null; return prevFtab(el, d); };
const canWrite = () => !!S.cpt?.write;
Object.assign(ACTIONS, {
  cptform: (el, d) => { const u = ui(); u.form = d.v || null; u.edit = null; u.acc = null; if (d.v === 'import' || !d.v) u.imp = null; render(true); if (d.v === 'dep' || d.v === 'rec') requestAnimationFrame(() => { const f = document.getElementById('cptline'); f?.scrollIntoView({ block: 'center' }); f?.querySelector('#cl3')?.focus({ preventScroll: true }); }); },
  cptedit: (el, d) => { const u = ui(); u.form = 'edit'; u.edit = d.id; render(true); requestAnimationFrame(() => document.getElementById('cptline')?.scrollIntoView({ block: 'center' })); },
  cptacc: (el, d) => { const u = ui(); u.form = 'accounts'; u.acc = d.id || null; render(true); },
  cptmore: () => { ui().more += 30; render(true); },
  cptgo: (el, d) => { requestAnimationFrame(() => document.getElementById(d.v || 'cptpayblk')?.scrollIntoView({ block: 'start' })); },
  cptnorcpt: () => { const u = ui(); u.filter = 'norcpt'; u.more = 30; render(true); requestAnimationFrame(() => document.getElementById('cptlines')?.scrollIntoView({ block: 'start' })); },
  cptall: () => { ui().filter = null; render(true); },
  cptreload: () => { S.cpt = null; render(true); },
  cptdel: async (el, d) => {
    if (!canWrite() || !armed('cptdel' + d.id)) return;
    const l = S.cpt.lines.find((x) => x.id === d.id); if (!l) return;
    const q = l.pair ? sb.from('club_ledger').delete().eq('pair', l.pair) : sb.from('club_ledger').delete().eq('id', l.id);
    const files = l.pair ? S.cpt.lines.filter((x) => x.pair === l.pair).map((x) => x.receipt_path) : [l.receipt_path];
    if (await run(q, l.pair ? 'Virement supprimé.' : 'Ligne supprimée.')) { await dropReceipts(files); const u = ui(); if (u.edit === l.id) { u.edit = null; u.form = null; } await reload(); }
  },
  cptaccdel: async (el, d) => {
    if (!canWrite() || !armed('cptaccdel' + d.id)) return;
    if (S.cpt.lines.some((l) => l.account_id === d.id)) return toast('Ce compte a des lignes : supprime-les d’abord, ou garde le compte.');
    if (await run(sb.from('club_accounts').delete().eq('id', d.id), 'Compte supprimé.')) await reload();
  },
  cptaccdef: async (el, d) => { if (canWrite() && await run(sb.from('club_accounts').update({ is_default: true }).eq('id', d.id), 'Compte par défaut changé.')) await reload(); },
  cptpay: async (el, d) => {
    if (!canWrite() || !armed('cptpay' + d.id)) return;
    const m = model(), x = m.toPay.find((y) => y.s.id === d.id); if (!x || !m.def) return;
    const mois = new Date(x.s.month + 'T12:00:00').toLocaleDateString('fr-FR', { month: 'long' });
    const row = { club_id: S.clubId, account_id: m.def.id, day: today(), label: ('Heures · ' + name(x.s.user_id) + ' · ' + mois).slice(0, 80), category: 'Heures des coachs', amount: -x.amount, source: 'heures', source_ref: x.s.id };
    if (await run(sb.from('club_ledger').insert(row), 'Paiement de ' + fmt(x.amount) + ' noté.')) await reload();
  },
});

Object.assign(FORMS, {
  cptline: async (v, f) => {
    if (!canWrite()) return;
    const amount = num(v.amount), cat = v.category, label = (v.label || '').trim(), dep = f.dataset.sens !== 'rec';
    if (!(dep ? DEP : REC).includes(cat)) return toast('Choisis une catégorie.');
    if (!amount || amount <= 0) return toast('Indique un montant.');
    if (!label) return toast('Indique un libellé.');
    const a = S.cpt.accounts.find((x) => x.id === v.account); if (!a) return toast('Choisis un compte.');
    if (!v.day || v.day < a.opening_day) return toast('Cette date est avant le solde de départ du compte (' + dlong(a.opening_day) + ').');
    if (isClosedDay(v.day)) return toast('Cette date est dans un exercice clos (jusqu’au ' + dlong(closedUntil()) + ').');
    const row = { account_id: a.id, day: v.day, label: label.slice(0, 80), category: cat, amount: r2(dep ? -amount : amount), action: (v.action || '').trim().slice(0, 40) || null };
    const id = f.dataset.id, file = f.querySelector('#cl6')?.files?.[0], old = id ? S.cpt.lines.find((x) => x.id === id) : null;
    const saved = id ? await run(sb.from('club_ledger').update(row).eq('id', id).select('id,club_id,receipt_path').single(), dep ? 'Dépense modifiée.' : 'Recette modifiée.')
      : await run(sb.from('club_ledger').insert({ club_id: S.clubId, ...row }).select('id,club_id,receipt_path').single(), dep ? 'Dépense ajoutée.' : 'Recette ajoutée.');
    if (!saved) return;
    if (old && (r2(old.amount) !== row.amount || old.account_id !== row.account_id)) await sb.from('club_bank_lines').update({ ledger_id: null }).eq('ledger_id', id);
    if (file && saved.id && await attachReceipt({ id: saved.id, club_id: saved.club_id || S.clubId, receipt_path: saved.receipt_path || old?.receipt_path || null }, file)) toast('Justificatif joint.');
    const u = ui(); u.form = null; u.edit = null; await reload();
  },
  cpttr: async (v) => {
    if (!canWrite()) return;
    const amount = num(v.amount), from = S.cpt.accounts.find((x) => x.id === v.from), to = S.cpt.accounts.find((x) => x.id === v.to);
    if (!from || !to || from.id === to.id) return toast('Choisis deux comptes différents.');
    if (!amount || amount <= 0) return toast('Indique un montant.');
    if (!v.day || v.day < from.opening_day || v.day < to.opening_day) return toast('Cette date est avant le solde de départ d’un des deux comptes.');
    if (isClosedDay(v.day)) return toast('Cette date est dans un exercice clos.');
    const pair = crypto.randomUUID(), label = ((v.label || '').trim() || `Virement ${from.name} → ${to.name}`).slice(0, 80), base = { club_id: S.clubId, day: v.day, label, category: TRANSFER, pair };
    if (await run(sb.from('club_ledger').insert([{ ...base, account_id: from.id, amount: -r2(amount) }, { ...base, account_id: to.id, amount: r2(amount) }]), 'Virement noté.')) { ui().form = null; await reload(); }
  },
  cptacc: async (v, f) => {
    if (!canWrite()) return;
    const nm = (v.name || '').trim(), opening = num(v.opening);
    if (!nm) return toast('Donne un nom au compte.');
    if (opening == null) return toast('Indique le solde de départ (0 si le compte est vide).');
    if (!v.opening_day || v.opening_day > today()) return toast('La date du solde de départ ne peut pas être dans le futur.');
    const row = { name: nm.slice(0, 40), kind: KINDS[v.kind] ? v.kind : 'banque', opening: r2(opening), opening_day: v.opening_day }, id = f.dataset.id;
    const ok = id ? await run(sb.from('club_accounts').update(row).eq('id', id), 'Compte modifié.')
      : await run(sb.from('club_accounts').insert({ club_id: S.clubId, position: S.cpt.accounts.length, is_default: !S.cpt.accounts.length, ...row }), 'Compte créé.');
    if (ok) { const u = ui(); u.acc = null; if (!id && S.cpt.accounts.length === 0) u.form = null; await reload(); }
  },
});
