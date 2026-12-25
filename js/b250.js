// mypocketclub · bêta 2.5.0 (Gaël, 5 décembre 2026, « Ok pour tout », 16 h 22 ; chantier claude/80, lot 2 ; n° 347)
//   Relevé de banque : la trésorerie charge le fichier CSV ou Excel téléchargé sur le site de sa banque (mypocketclub ne se connecte
//   jamais à la banque). Les colonnes sont choisies une fois par compte, puis retenues. Une ligne du relevé de même montant qu'une
//   ligne déjà notée (ou qu'un versement de cotisation), à 7 jours près, est proposée comme « pointée » ; les autres sont « à ranger »,
//   avec une catégorie proposée (apprise des libellés déjà rangés, sinon quelques mots connus). « Cotisation d'un joueur… » note le
//   versement dans Cotisations. Justificatifs : photo réduite à 500 Ko au plus, ou PDF d'1 Mo au plus, espace privé « club-receipts ».
//   Chargement : tablette et ordinateur. Ranger, valider, joindre un justificatif : tous les écrans.
//   Les écrans de ce fichier sont appelés par js/b240.js (onglet « Comptes ») ; il lui demande la relecture par hooks.cptReload.
import { S, sb, esc, run, toast, render, hooks, ACTIONS, FORMS, CHANGES, armed, isArmed, plural, teamName, refresh } from './core.js';
import { field } from './ui.js';
import { decodeText, sheetsOf } from './importer.js';
import { loadXlsx } from './equipe.js';

export const RECEIPT_BUCKET = 'club-receipts';
const ui = () => hooks.cptUi();
const r2 = (n) => Math.round((+n || 0) * 100) / 100;
const fmt = (n) => r2(Math.abs(n)).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const signed = (n) => (n < 0 ? '− ' : '+ ') + fmt(n);
const dshort = (d) => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const iso = (d) => new Date(d).toLocaleDateString('sv-SE');
const days = (a, b) => Math.abs((new Date(a + 'T12:00:00') - new Date(b + 'T12:00:00')) / 864e5);
const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]).join('');

// ---------- libellés : une clé courte pour apprendre (« CB DECATHLON 2711 PARIS » → « DECATHLON » : le premier mot qui compte, souvent le commerçant) ----------
const NOISE = new Set('CB CARTE PAIEMENT PRLV PRELEVEMENT PRELEV SEPA VIR VIREMENT VIRT RECU EMIS INST INSTANTANE DE DU DES LA LE LES ET EN AU AUX PAR POUR FACTURE FACT REF REFERENCE MOTIF ECH NUM NO N ID DATE CHQ CHEQUE REMISE'.split(' '));
export const labelKey = (s) => plain(s).replace(/[^A-Z ]+/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !NOISE.has(w))[0] || '';
const RULES = [
  [/FRAIS|COMMISSION|COTIS(ATION)? CARTE|TENUE DE COMPTE|ABONNEMENT (BANC|OFFRE|PACK)|AGIOS|INTERETS DEBIT/, 'Frais bancaires', -1],
  [/SUBV|MAIRIE|COMMUNE|DEPARTEMENT|CONSEIL DEP|REGION|AGENCE NAT|\bANS\b|CNDS|PREFECTURE|DDCS|SDJES/, 'Subventions', 1],
  [/FFBB|\bFFF\b|FFVB|FFVOLLEY|FFHANDBALL|FFTT|LIGUE|COMITE|FEDERATION|\bCD9|\bCD\d\d/, 'Licences et fédération', -1],
  [/DECATHLON|INTERSPORT|SPORT ?2000|GO SPORT|CASAL|BASKETSTORE|SPORTEXPERT|SPALDING|MOLTEN|MIKASA/, 'Matériel', -1],
  [/ARBITR/, 'Arbitrage', -1],
  [/SNCF|TOTAL|ESSO|SHELL|CARBURANT|ESSENCE|PEAGE|AUTOROUTE|SANEF|APRR|VINCI|AVIA|INTERMARCHE CARB|LOCATION (VEHICULE|MINIBUS)|\bRATP\b/, 'Déplacements', -1],
  [/ASSURANCE|MAIF|MACIF|MATMUT|ALLIANZ|\bAXA\b|GROUPAMA|SMACL|\bMMA\b|LOYER|GYMNASE/, 'Salles et assurances', -1],
  [/SPONSOR|MECENAT|PARTENARIAT|\bDON\b|\bDONS\b/, 'Sponsors et dons', 1],
  [/BUVETTE|TOMBOLA|LOTO|BILLETTERIE|TOURNOI/, 'Buvette et événements', 1],
];

// ---------- lecture d'un fichier : tableau de lignes (CSV : séparateur deviné ; Excel : l'onglet le plus rempli) ----------
function csvRows(text) {
  const first = text.split(/\r?\n/).slice(0, 15).join('\n'), count = (c) => (first.match(new RegExp(c === '\t' ? '\t' : '\\' + c, 'g')) || []).length;
  const sep = [';', '\t', ','].sort((a, b) => count(b) - count(a))[0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"' && cell === '') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => String(x).trim()));
}
export async function readRows(file) {
  const buf = await file.arrayBuffer();
  if (/\.(csv|txt)$/i.test(file.name) || /^text\//.test(file.type)) return csvRows(decodeText(buf));
  const X = await loadXlsx();
  const sh = sheetsOf(X, X.read(buf, { type: 'array', cellDates: true }));
  return (sh.sort((a, b) => b.rows.length - a.rows.length)[0]?.rows || []).filter((r) => r.some((x) => String(x ?? '').trim()));
}

// ---------- valeurs : date et montant écrits à la française (ou à l'anglaise) ----------
export function parseDay(v) {
  if (v instanceof Date && !isNaN(v)) return iso(v);
  if (typeof v === 'number' && v > 20000 && v < 80000) return iso(new Date(Math.round((v - 25569) * 864e5) + 12 * 36e5)); // numéro de jour d'Excel
  const s = String(v ?? '').trim();
  let m = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? 2000 + +m[3] : +m[3]; return ok(y, +m[2], +m[1]); }
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return ok(+m[1], +m[2], +m[3]);
  return null;
  function ok(y, mo, d) { const t = new Date(y, mo - 1, d, 12); return t.getMonth() === mo - 1 && y > 1990 && y < 2100 ? iso(t) : null; }
}
export function parseAmount(v) {
  if (typeof v === 'number') return isFinite(v) ? r2(v) : null;
  let s = String(v ?? '').trim().replace(/[\s  €]|EUR/gi, '').replace(/−/g, '-');
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (/-$/.test(s)) { neg = true; s = s.slice(0, -1); }
  if (s.startsWith('+')) s = s.slice(1);
  if (s.startsWith('-')) { neg = !neg; s = s.slice(1); }
  const c = s.lastIndexOf(','), d = s.lastIndexOf('.');
  if (c > d) s = s.replace(/\./g, '').replace(',', '.'); else if (d > c && c >= 0) s = s.replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  return r2(neg ? -+s : +s);
}

// ---------- colonnes : devinées à partir des titres, sinon du contenu ----------
const W = (r) => r.map((c) => plain(c instanceof Date ? '' : c).trim());
export function guessMap(rows) {
  const look = rows.slice(0, 20);
  let header = -1;
  for (let i = 0; i < look.length; i++) {
    const h = W(look[i]);
    if (h.filter((x) => /^DATE|LIBELLE|MONTANT|DEBIT|CREDIT|OPERATION|DESCRIPTION|DETAIL/.test(x)).length >= 2) { header = i; break; }
  }
  const map = { header, date: -1, label: -1, amount: -1, debit: -1, credit: -1 };
  const n = Math.max(...rows.slice(0, 40).map((r) => r.length), 0);
  if (header >= 0) {
    const h = W(rows[header]), find = (rx, not) => h.findIndex((x) => rx.test(x) && !(not && not.test(x)));
    map.date = find(/^DATE( (D.)?OPERATION| COMPTABLE)?$/); if (map.date < 0) map.date = find(/DATE/, /VALEUR/); if (map.date < 0) map.date = find(/DATE/);
    map.label = find(/LIBELLE|DESCRIPTION|DETAIL|OPERATION|NATURE/, /DATE|TYPE/);
    map.debit = find(/DEBIT/); map.credit = find(/CREDIT/);
    map.amount = map.debit >= 0 && map.credit >= 0 ? -1 : find(/MONTANT|AMOUNT|SOMME|VALEUR$/, /DATE/);
  }
  const body = rows.slice(header + 1, header + 41);
  const score = (f) => Array.from({ length: n }, (_, k) => body.filter((r) => f(r[k])).length);
  if (map.date < 0) { const s = score((x) => parseDay(x)); map.date = s.indexOf(Math.max(...s)); }
  if (map.amount < 0 && (map.debit < 0 || map.credit < 0)) {
    map.debit = map.credit = -1;
    const s = score((x) => typeof x === 'number' || (parseAmount(x) != null && !parseDay(x))).map((v, k) => (k === map.date ? -1 : v));
    map.amount = s.indexOf(Math.max(...s));
  }
  if (map.label < 0) {
    const s = Array.from({ length: n }, (_, k) => ([map.date, map.amount, map.debit, map.credit].includes(k) ? -1 : body.reduce((t, r) => t + String(r[k] ?? '').replace(/[\d\s.,-]/g, '').length, 0)));
    map.label = s.indexOf(Math.max(...s));
  }
  return map;
}
export const mapOk = (m) => m && m.date >= 0 && m.label >= 0 && (m.amount >= 0 || (m.debit >= 0 && m.credit >= 0));
export function applyMap(rows, map) {
  const out = [], bad = [], seen = {};
  rows.slice(map.header + 1).forEach((r) => {
    const day = parseDay(r[map.date]);
    let amount = null;
    if (map.amount >= 0) amount = parseAmount(r[map.amount]);
    else { const d = parseAmount(r[map.debit]), c = parseAmount(r[map.credit]); amount = (c ? Math.abs(c) : 0) - (d ? Math.abs(d) : 0); amount = amount ? r2(amount) : null; }
    const label = String(r[map.label] ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!day || !amount) { if (r.some((x) => String(x ?? '').trim())) bad.push(r); return; }
    const base = `${day}|${amount.toFixed(2)}|${plain(label).replace(/[^A-Z0-9]+/g, '').slice(0, 120)}`;
    seen[base] = (seen[base] || 0) + 1;
    out.push({ day, amount, label, hash: base + '|' + seen[base] });
  });
  return { lines: out, bad };
}

// ---------- rapprochement et rangement (appelé par model() de b240) ----------
export function analyse(m, d) {
  const bank = d.bank || [], linkedL = new Set(bank.map((b) => b.ledger_id).filter(Boolean)), linkedP = new Set(bank.map((b) => b.payment_id).filter(Boolean));
  const last = {}; bank.forEach((b) => { if (!last[b.account_id] || b.day > last[b.account_id]) last[b.account_id] = b.day; });
  // état de chaque ligne des comptes : pointée, à pointer (avant le dernier jour du relevé de son compte), ou rien
  m.all.forEach((l) => {
    const pointed = l.auto === 'cotis' ? linkedP.has(l.payId) : linkedL.has(l.id);
    l.bank = pointed ? 'ok' : last[l.account_id] && l.day <= last[l.account_id] && l.category !== 'Virement entre comptes' ? 'wait' : '';
  });
  const open = bank.filter((b) => !b.ledger_id && !b.payment_id && !b.ignored);
  // proposition : même compte, même montant, 7 jours au plus, la plus proche d'abord ; chaque ligne une seule fois
  const cand = m.all.filter((l) => !l.bank || l.bank === 'wait').filter((l) => (l.auto === 'cotis' ? !linkedP.has(l.payId) : !linkedL.has(l.id)));
  const pairs = [];
  open.filter((b) => !b.no_match).forEach((b) => cand.forEach((l) => { if (l.account_id === b.account_id && r2(l.amount) === r2(b.amount) && days(l.day, b.day) <= 7) pairs.push([days(l.day, b.day), b, l]); }));
  pairs.sort((a, b) => a[0] - b[0]);
  const usedB = new Set(), usedL = new Set(), recog = [];
  pairs.forEach(([, b, l]) => { if (usedB.has(b.id) || usedL.has(l.id)) return; usedB.add(b.id); usedL.add(l.id); recog.push({ b, l }); });
  // catégorie apprise : libellés déjà rangés (le plus récent l'emporte), sinon les mots connus
  const learned = {};
  bank.filter((b) => b.ledger_id).sort((a, b) => a.day.localeCompare(b.day)).forEach((b) => {
    const l = d.lines.find((x) => x.id === b.ledger_id); if (!l || l.source) return;
    const k = labelKey(b.label); if (!k) return;
    learned[k] = l.category === 'Virement entre comptes' ? 'tr:' + (d.lines.find((x) => x.pair === l.pair && x.id !== l.id)?.account_id || '') : l.category;
  });
  const REC = hooks.cptCats.REC, DEP = hooks.cptCats.DEP;
  const fits = (c, amt) => (c?.startsWith('tr:') ? m.acc.some((a) => 'tr:' + a.id === c) : (amt > 0 ? REC : DEP).includes(c) && c !== 'Cotisations');
  const guess = (b) => {
    const k = labelKey(b.label);
    if (k && fits(learned[k], b.amount)) return { cat: learned[k], why: 'appris' };
    const p = plain(b.label);
    if (/RETRAIT|\bDAB\b|\bGAB\b/.test(p) && b.amount < 0) { const c = m.acc.find((a) => a.kind === 'caisse' && a.id !== b.account_id); if (c) return { cat: 'tr:' + c.id, why: 'mot' }; }
    if (/VERSEMENT ESPECES|DEPOT ESPECES|REMISE ESPECES/.test(p) && b.amount > 0) { const c = m.acc.find((a) => a.kind === 'caisse' && a.id !== b.account_id); if (c) return { cat: 'tr:' + c.id, why: 'mot' }; }
    const r = RULES.find(([rx, , s]) => rx.test(p) && Math.sign(b.amount) === s);
    return r ? { cat: r[1], why: 'mot' } : null;
  };
  const toSort = open.filter((b) => !usedB.has(b.id)).map((b) => ({ b, g: guess(b) }));
  return { recog, toSort, ignored: bank.filter((b) => b.ignored && !b.ledger_id && !b.payment_id), last, count: bank.length };
}

// ---------- écran : le relevé (lignes reconnues, à ranger, écartées) ----------
export function bankBlock(m, w) {
  const a = m.bank, u = ui();
  if (!a || (!a.count && !w)) return '';
  if (!a.recog.length && !a.toSort.length && !a.ignored.length) {
    return a.count ? `<section class="card" id="cptbank"><div class="kh"><h3>Relevé de banque</h3><span class="pill ok">Tout est rangé</span></div><p class="note">${plural(a.count, 'ligne chargée', 'lignes chargées')}, toutes pointées ou écartées.${lastImport(m, w)}</p></section>` : '';
  }
  const acc = (id) => m.acc.find((x) => x.id === id)?.name || '';
  const many = m.acc.length > 1;
  const head = (b) => `<span class="g"><b>${esc(b.label || '(sans libellé)')}</b><small>${dshort(b.day)}${many ? ' · ' + esc(acc(b.account_id)) : ''}</small></span><b class="amt ${b.amount > 0 ? 'pos' : ''}">${signed(b.amount)}</b>`;
  const found = (l) => (l.auto === 'cotis' ? esc(l.label) : `${esc(l.label)} · ${esc(l.category)}`) + ` · ${dshort(l.day)}`;
  const rec = a.recog.length ? `<div class="bksub"><h4>Reconnues toutes seules · ${a.recog.length}</h4>${a.recog.map(({ b, l }) => `<div class="bk">${head(b)}<div class="bkf"><span>${found(l)}</span>${w ? `<button class="klink" data-act="bknot" data-id="${b.id}">Ce n’est pas ça</button>` : ''}</div></div>`).join('')}
    ${w ? `<div class="btns"><button class="btn main small" data-act="bkokall">Valider les ${a.recog.length} lignes</button></div>` : ''}</div>` : '';
  const opts = (b, sel) => {
    const list = (b.amount > 0 ? hooks.cptCats.REC.filter((c) => c !== 'Cotisations') : hooks.cptCats.DEP);
    const tr = m.acc.filter((x) => x.id !== b.account_id).map((x) => `<option value="tr:${x.id}" ${sel === 'tr:' + x.id ? 'selected' : ''}>${b.amount < 0 ? 'Virement vers' : 'Virement depuis'} « ${esc(x.name)} »</option>`).join('');
    return `<option value="">Choisir…</option>${list.map((c) => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('')}${tr}${b.amount > 0 ? `<option value="cotis" ${sel === 'cotis' ? 'selected' : ''}>Cotisation d’un joueur…</option>` : ''}`;
  };
  const players = (b) => {
    const p = plain(b.label), own = (S.players || []).filter((x) => !x.from_partner && !x.deleted_at);
    const hit = (x) => x.last_name && p.includes(plain(x.last_name)) ? (x.first_name && p.includes(plain(x.first_name)) ? 2 : 1) : 0;
    const list = own.map((x) => ({ x, s: hit(x) })).sort((a, c) => c.s - a.s || plain(a.x.last_name).localeCompare(plain(c.x.last_name)));
    return `<option value="">Choisir le joueur…</option>${list.map(({ x, s }, i) => `<option value="${x.id}" ${s && i === 0 ? 'selected' : ''}>${esc([x.last_name, x.first_name].filter(Boolean).join(' '))}${x.team_id ? ' · ' + esc(teamName(x.team_id)) : ''}</option>`).join('')}`;
  };
  const sortRow = ({ b, g }) => {
    const sel = u.bkSel?.[b.id] ?? g?.cat ?? '';
    const cot = u.bkSel?.[b.id] === 'cotis';
    return `<div class="bk" data-bk="${b.id}">${head(b)}${w ? `<div class="bka"><label class="sr" for="bkc-${b.id}">Catégorie de la ligne ${esc(b.label)}</label><select id="bkc-${b.id}" data-bk="${b.id}">${opts(b, sel)}</select>
      ${cot ? `<label class="sr" for="bkp-${b.id}">Joueur</label><select id="bkp-${b.id}">${players(b)}</select><button class="btn main small" data-act="bkcotis" data-id="${b.id}">Noter le versement</button>` : `<button class="btn main small" data-act="bkrank" data-id="${b.id}">Ranger</button>`}
      <button class="btn ghost small" data-act="bkign" data-id="${b.id}">Écarter</button></div>${g && !u.bkSel?.[b.id] ? `<small class="bkg">${g.why === 'appris' ? 'Proposé : comme la dernière fois' : 'Proposé d’après le libellé'}</small>` : ''}` : ''}</div>`;
  };
  const withGuess = a.toSort.filter((x) => x.g && !x.g.cat.startsWith('tr:'));
  const sort = a.toSort.length ? `<div class="bksub"><h4>À ranger · ${a.toSort.length}</h4>${a.toSort.slice(0, u.bkMore || 40).map(sortRow).join('')}
    ${a.toSort.length > (u.bkMore || 40) ? `<button class="btn ghost small" data-act="bkmore">Voir plus (${a.toSort.length - (u.bkMore || 40)})</button>` : ''}
    ${w && withGuess.length > 1 ? `<div class="btns"><button class="btn ghost small ${isArmed('bkallg') ? 'armed' : ''}" data-act="bkallg">${isArmed('bkallg') ? `Confirmer : ranger ${withGuess.length} lignes` : `Ranger les ${withGuess.length} lignes proposées`}</button></div>` : ''}
    <p class="note">Une ligne rangée sert de modèle : la prochaine fois, le même libellé recevra la même catégorie.</p></div>` : '';
  const ign = a.ignored.length ? `<div class="bksub"><button class="klink" data-act="bkshowign">${u.bkIgn ? 'Cacher' : 'Revoir'} ${plural(a.ignored.length, 'ligne écartée', 'lignes écartées')}</button>${u.bkIgn ? a.ignored.map((b) => `<div class="bk">${head(b)}${w ? `<div class="bka"><button class="btn ghost small" data-act="bkunign" data-id="${b.id}">Remettre à ranger</button></div>` : ''}</div>`).join('') : ''}</div>` : '';
  return `<section class="card" id="cptbank"><div class="kh"><h3>Relevé de banque</h3><span class="kcap">${plural(a.count, 'ligne chargée', 'lignes chargées')}</span></div>${rec}${sort}${ign}${lastImport(m, w)}</section>`;
}
function lastImport(m, w) {
  const bank = S.cpt.bank || []; if (!bank.length || !w) return '';
  const lastId = [...bank].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0].import_id;
  const n = bank.filter((b) => b.import_id === lastId).length;
  return `<p class="note cpt-pc">Dernier chargement : ${plural(n, 'ligne', 'lignes')}. <button class="klink ${isArmed('bkundo') ? 'armed' : ''}" data-act="bkundo" data-v="${lastId}">${isArmed('bkundo') ? 'Confirmer : retirer ces lignes du relevé' : 'Annuler ce chargement'}</button></p>`;
}

// ---------- écran : charger un relevé (tablette et ordinateur) ----------
const L = (k) => (k < 26 ? String.fromCharCode(65 + k) : 'A' + String.fromCharCode(65 + k - 26));
export function importPanel(m) {
  const u = ui(), im = u.imp || {}, acc = m.acc.find((a) => a.id === im.acc) || m.def;
  const close = '<button class="btn ghost small" type="button" data-act="cptform" data-v="">Fermer</button>';
  if (!im.rows) {
    return `<form id="cptimpf" class="card"><div class="kick">Charger un relevé de banque</div>
      <p class="note">Sur le site de ta banque, télécharge le relevé du compte en <b>CSV</b> ou en <b>Excel</b>, puis choisis-le ici. mypocketclub ne se connecte jamais à ta banque. Tu peux charger plusieurs fois la même période : les lignes déjà chargées sont reconnues.</p>
      <div class="fgrid">${m.acc.length > 1 ? `${field('ci1', 'Compte', `<select id="ci1" name="acc">${m.acc.map((a) => `<option value="${a.id}" ${a.id === acc?.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>`)}` : `<input type="hidden" name="acc" value="${acc?.id || ''}">`}
      ${field('ci2', 'Fichier du relevé', '<input id="ci2" name="file" type="file" accept=".csv,.txt,.xls,.xlsx,.ods,text/csv" required>')}</div>
      <div class="btns"><button class="btn main small" type="submit">Lire le relevé</button>${close}</div></form>`;
  }
  const map = im.map || {}, n = Math.max(...im.rows.slice(0, 40).map((r) => r.length), 1);
  if (im.step === 'map') {
    const colSel = (id, k, label, opt) => field(id, label, `<select id="${id}" name="${k}">${opt ? '<option value="-1">— aucune —</option>' : ''}${Array.from({ length: n }, (_, i) => `<option value="${i}" ${map[k] === i ? 'selected' : ''}>Colonne ${L(i)}${map.header >= 0 && im.rows[map.header][i] ? ' · ' + esc(String(im.rows[map.header][i]).slice(0, 24)) : ''}</option>`).join('')}</select>`);
    const prev = im.rows.slice(0, 8);
    return `<form id="cptimpm" class="card"><div class="kick">Les colonnes de « ${esc(im.name)} »</div>
      <p class="note">Dis-moi quelle colonne contient quoi. C’est retenu pour le compte « ${esc(acc?.name || '')} » : la prochaine fois, tu n’auras rien à choisir.</p>
      <div style="overflow-x:auto"><table class="ptable bkprev"><thead><tr><th scope="col">Ligne</th>${Array.from({ length: n }, (_, i) => `<th scope="col">${L(i)}</th>`).join('')}</tr></thead><tbody>${prev.map((r, j) => `<tr${j === map.header ? ' class="hd"' : ''}><td>${j + 1}</td>${Array.from({ length: n }, (_, i) => `<td>${esc(r[i] instanceof Date ? iso(r[i]) : String(r[i] ?? '').slice(0, 30))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="fgrid">
        ${field('cm0', 'Ligne des titres', `<select id="cm0" name="header"><option value="-1">Pas de ligne de titres</option>${prev.map((_, j) => `<option value="${j}" ${map.header === j ? 'selected' : ''}>Ligne ${j + 1}</option>`).join('')}</select>`)}
        ${colSel('cm1', 'date', 'Date', false)}${colSel('cm2', 'label', 'Libellé', false)}${colSel('cm3', 'amount', 'Montant (une seule colonne)', true)}${colSel('cm4', 'debit', 'Ou : Débit', true)}${colSel('cm5', 'credit', 'Et : Crédit', true)}
      </div><div class="btns"><button class="btn main small" type="submit">Voir le résultat</button>${close}</div></form>`;
  }
  // step 'check'
  const res = im.res, nNew = res.fresh.length;
  return `<section class="card" id="cptimpc"><div class="kick">Relevé « ${esc(im.name)} » · ${esc(acc?.name || '')}</div>
    <div class="arow"><span>Lignes lues</span><b>${res.lines.length}</b></div>
    ${res.dup ? `<div class="arow"><span>Déjà chargées (ignorées)</span><b>${res.dup}</b></div>` : ''}
    ${res.before ? `<div class="arow"><span>Avant le solde de départ du compte (ignorées)</span><b>${res.before}</b></div>` : ''}
    ${res.bad.length ? `<div class="arow"><span>Sans date ou sans montant (ignorées)</span><b>${res.bad.length}</b></div>` : ''}
    <div class="arow"><span><b>Nouvelles lignes</b></span><b>${nNew}</b></div>
    ${nNew ? `<div class="list">${res.fresh.slice(0, 6).map((b) => `<div class="row static"><span class="g"><span>${esc(b.label)}</span><small>${dshort(b.day)}</small></span><b class="amt ${b.amount > 0 ? 'pos' : ''}">${signed(b.amount)}</b></div>`).join('')}</div>${nNew > 6 ? `<p class="note">… et ${nNew - 6} autres.</p>` : ''}` : '<p class="note">Rien de nouveau dans ce fichier.</p>'}
    <div class="btns">${nNew ? `<button class="btn main small" data-act="cptimpgo">Ajouter les ${nNew} lignes au relevé</button>` : ''}<button class="btn ghost small" data-act="cptimpmap">Changer les colonnes</button>${close}</div></section>`;
}
function check(im, acc) {
  const r = applyMap(im.rows, im.map), have = new Set((S.cpt.bank || []).filter((b) => b.account_id === acc.id).map((b) => b.hash));
  const before = r.lines.filter((b) => b.day < acc.opening_day).length, ok = r.lines.filter((b) => b.day >= acc.opening_day);
  const fresh = ok.filter((b) => !have.has(b.hash));
  return { lines: r.lines, bad: r.bad, before, dup: ok.length - fresh.length, fresh };
}

// ---------- justificatifs ----------
async function shrink(file) {
  const img = await createImageBitmap(file);
  for (const [px, q] of [[1600, 0.75], [1400, 0.7], [1200, 0.65], [1000, 0.6], [800, 0.55]]) {
    const k = Math.min(1, px / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise((ok) => c.toBlob((x) => ok(x), 'image/jpeg', q));
    if (b && b.size <= 500000) return b;
  }
  throw new Error('trop lourde');
}
export async function attachReceipt(line, file) {
  const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  let blob = file;
  if (pdf) { if (file.size > 1048576) { toast('Ce PDF dépasse 1 Mo : ajoute plutôt une photo du justificatif.'); return false; } }
  else if (/^image\//.test(file.type)) { try { blob = await shrink(file); } catch { toast('Cette image n’a pas pu être réduite. Essaie une autre photo.'); return false; } }
  else { toast('Choisis une photo ou un PDF.'); return false; }
  const path = `${line.club_id}/${line.id}/${rnd()}.${pdf ? 'pdf' : 'jpg'}`;
  const up = await sb.storage.from(RECEIPT_BUCKET).upload(path, blob, { contentType: pdf ? 'application/pdf' : 'image/jpeg', cacheControl: '3600' });
  if (up.error) { console.error(up.error); toast('Le justificatif n’a pas pu être envoyé.'); return false; }
  if (!(await run(sb.from('club_ledger').update({ receipt_path: path }).eq('id', line.id)))) { sb.storage.from(RECEIPT_BUCKET).remove([path]).then(() => {}, () => {}); return false; }
  if (line.receipt_path) sb.storage.from(RECEIPT_BUCKET).remove([line.receipt_path]).then(() => {}, () => {});
  return true;
}
export function receiptField(l) {
  const has = l?.receipt_path;
  return field('cl6', has ? 'Remplacer le justificatif' : 'Justificatif (photo ou PDF, facultatif)', `<input id="cl6" name="receipt" type="file" accept="image/*,application/pdf">`) + `
    ${has ? `<span class="det">Un justificatif est joint. <button class="klink" type="button" data-act="cptrcptview" data-p="${esc(l.receipt_path)}">Voir</button> · <button class="klink ${isArmed('rcptdel' + l.id) ? 'armed' : ''}" type="button" data-act="cptrcptdel" data-id="${l.id}">${isArmed('rcptdel' + l.id) ? 'Confirmer : retirer' : 'Retirer'}</button></span>` : ''}`;
}
export async function dropReceipts(paths) { const p = paths.filter(Boolean); if (p.length) { try { await sb.storage.from(RECEIPT_BUCKET).remove(p); } catch (e) { console.error(e); } } }

// ---------- actions ----------
const W8 = () => !!S.cpt?.write;
const bankById = (id) => (S.cpt.bank || []).find((b) => b.id === id);
async function linkAll(list) {
  const res = await Promise.all(list.map(({ id, v }) => sb.from('club_bank_lines').update(v).eq('id', id)));
  const err = res.find((r) => r.error); if (err) { console.error(err.error); toast(err.error.message || 'Oups, une erreur.'); }
  return res.filter((r) => !r.error).length;
}
async function rank(b, cat) {
  const m = hooks.cptModel();
  if (cat.startsWith('tr:')) {
    const other = m.acc.find((a) => 'tr:' + a.id === cat); if (!other) return false;
    if (b.day < other.opening_day) { toast('Cette date est avant le solde de départ de « ' + other.name + ' ».'); return false; }
    const pair = crypto.randomUUID(), base = { club_id: S.clubId, day: b.day, label: (b.label || 'Virement').slice(0, 80), category: 'Virement entre comptes', pair };
    const r = await run(sb.from('club_ledger').insert([{ ...base, account_id: b.account_id, amount: r2(b.amount) }, { ...base, account_id: other.id, amount: -r2(b.amount) }]).select('id,account_id'));
    const mine = Array.isArray(r) ? r.find((x) => x.account_id === b.account_id) : null; if (!mine) return false;
    return !!(await run(sb.from('club_bank_lines').update({ ledger_id: mine.id }).eq('id', b.id)));
  }
  const r = await run(sb.from('club_ledger').insert({ club_id: S.clubId, account_id: b.account_id, day: b.day, label: (b.label || cat).slice(0, 80), category: cat, amount: r2(b.amount) }).select('id').single());
  if (!r?.id) return false;
  return !!(await run(sb.from('club_bank_lines').update({ ledger_id: r.id }).eq('id', b.id)));
}
Object.assign(ACTIONS, {
  bkokall: async () => {
    if (!W8()) return;
    const a = hooks.cptModel().bank, n = await linkAll(a.recog.map(({ b, l }) => ({ id: b.id, v: l.auto === 'cotis' ? { payment_id: l.payId } : { ledger_id: l.id } })));
    if (n) toast(plural(n, 'ligne pointée', 'lignes pointées') + '.');
    await hooks.cptReload();
  },
  bknot: async (el, d) => { if (W8() && await run(sb.from('club_bank_lines').update({ no_match: true }).eq('id', d.id))) await hooks.cptReload(); },
  bkign: async (el, d) => { if (W8() && await run(sb.from('club_bank_lines').update({ ignored: true }).eq('id', d.id), 'Ligne écartée.')) await hooks.cptReload(); },
  bkunign: async (el, d) => { if (W8() && await run(sb.from('club_bank_lines').update({ ignored: false, no_match: true }).eq('id', d.id))) await hooks.cptReload(); },
  bkshowign: () => { const u = ui(); u.bkIgn = !u.bkIgn; render(true); },
  bkmore: () => { const u = ui(); u.bkMore = (u.bkMore || 40) + 40; render(true); },
  bkrank: async (el, d) => {
    if (!W8()) return;
    const b = bankById(d.id), cat = document.getElementById('bkc-' + d.id)?.value || '';
    if (!b) return;
    if (!cat) return toast('Choisis une catégorie.');
    const u = ui();
    if (cat === 'cotis') { u.bkSel = { ...(u.bkSel || {}), [b.id]: 'cotis' }; render(true); return; }
    if (await rank(b, cat)) { if (u.bkSel) delete u.bkSel[b.id]; toast('Ligne rangée.'); await hooks.cptReload(); }
  },
  bkcotis: async (el, d) => {
    if (!W8()) return;
    const b = bankById(d.id), pid = document.getElementById('bkp-' + d.id)?.value;
    if (!b) return; if (!pid) return toast('Choisis le joueur.');
    const p = await run(sb.from('player_payments').insert({ player_id: pid, amount: r2(b.amount), method: 'Virement', paid_at: b.day + 'T12:00:00', created_by: S.me.id }).select('id').single(), 'Versement de ' + fmt(b.amount) + ' noté dans Cotisations.');
    if (!p?.id) return;
    await run(sb.from('club_bank_lines').update({ payment_id: p.id }).eq('id', b.id));
    const u = ui(); if (u.bkSel) delete u.bkSel[b.id];
    await refresh(); await hooks.cptReload();
  },
  bkallg: async () => {
    if (!W8() || !armed('bkallg')) return;
    const list = hooks.cptModel().bank.toSort.filter((x) => x.g && !x.g.cat.startsWith('tr:'));
    const ins = await run(sb.from('club_ledger').insert(list.map(({ b, g }) => ({ club_id: S.clubId, account_id: b.account_id, day: b.day, label: (b.label || g.cat).slice(0, 80), category: g.cat, amount: r2(b.amount) }))).select('id'));
    if (!Array.isArray(ins) || ins.length !== list.length) { await hooks.cptReload(); return; }
    const n = await linkAll(list.map(({ b }, i) => ({ id: b.id, v: { ledger_id: ins[i].id } })));
    toast(plural(n, 'ligne rangée', 'lignes rangées') + '.'); await hooks.cptReload();
  },
  bkundo: async (el, d) => {
    if (!W8() || !armed('bkundo')) return;
    if (await run(sb.from('club_bank_lines').delete().eq('import_id', d.v).eq('club_id', S.clubId), 'Chargement annulé : ces lignes ne sont plus dans le relevé.')) await hooks.cptReload();
  },
  cptimpmap: () => { const u = ui(); if (u.imp) u.imp.step = 'map'; render(true); },
  cptimpgo: async () => {
    if (!W8()) return;
    const u = ui(), im = u.imp; if (!im?.res?.fresh.length) return;
    const acc = S.cpt.accounts.find((a) => a.id === im.acc); if (!acc) return;
    const imp = crypto.randomUUID();
    const rows = im.res.fresh.map((b) => ({ club_id: S.clubId, account_id: acc.id, day: b.day, label: b.label, amount: b.amount, hash: b.hash, import_id: imp }));
    for (let i = 0; i < rows.length; i += 500) { if (!(await run(sb.from('club_bank_lines').insert(rows.slice(i, i + 500))))) { await hooks.cptReload(); return; } }
    const headers = im.map.header >= 0 ? im.rows[im.map.header].map((x) => String(x ?? '')) : null;
    await run(sb.from('club_accounts').update({ import_map: { ...im.map, headers } }).eq('id', acc.id));
    toast(plural(rows.length, 'ligne ajoutée', 'lignes ajoutées') + ' au relevé.');
    u.imp = null; u.form = null; await hooks.cptReload();
    requestAnimationFrame(() => document.getElementById('cptbank')?.scrollIntoView({ block: 'start' }));
  },
  cptrcptview: async (el, d) => {
    const w = window.open('', '_blank');
    const r = await sb.storage.from(RECEIPT_BUCKET).createSignedUrls([d.p], 300);
    const url = r.data?.[0]?.signedUrl;
    if (!url) { w?.close(); return toast('Le justificatif n’a pas pu être ouvert.'); }
    if (w) w.location.href = url; else window.location.href = url;
  },
  cptrcptdel: async (el, d) => {
    if (!W8() || !armed('rcptdel' + d.id)) return;
    const l = S.cpt.lines.find((x) => x.id === d.id); if (!l?.receipt_path) return;
    if (await run(sb.from('club_ledger').update({ receipt_path: null }).eq('id', l.id), 'Justificatif retiré.')) { await dropReceipts([l.receipt_path]); await hooks.cptReload(); }
  },
});
CHANGES.push(async (t) => {
  if (!t?.matches?.('select[data-bk]')) return false;
  const u = ui(), id = t.dataset.bk, was = u.bkSel?.[id];
  u.bkSel = { ...(u.bkSel || {}), [id]: t.value };
  if (t.value === 'cotis' || was === 'cotis') render(true);
  return true;
});
Object.assign(FORMS, {
  cptimpf: async (v, f) => {
    if (!W8()) return;
    const file = f.querySelector('#ci2')?.files?.[0]; if (!file) return toast('Choisis le fichier du relevé.');
    if (file.size > 5 * 1048576) return toast('Ce fichier est très gros (plus de 5 Mo). Télécharge une période plus courte.');
    const acc = S.cpt.accounts.find((a) => a.id === v.acc); if (!acc) return toast('Choisis un compte.');
    let rows;
    try { rows = await readRows(file); } catch (e) { console.error(e); return toast('Fichier illisible : choisis un fichier CSV ou Excel (.xlsx, .xls, .ods).'); }
    if (!rows.length) return toast('Ce fichier est vide.');
    const saved = acc.import_map, same = saved && mapOk(saved) && (saved.header < 0 || JSON.stringify((rows[saved.header] || []).map((x) => String(x ?? ''))) === JSON.stringify(saved.headers || []));
    const map = same ? { header: saved.header, date: saved.date, label: saved.label, amount: saved.amount, debit: saved.debit, credit: saved.credit } : guessMap(rows);
    const u = ui(), im = (u.imp = { acc: acc.id, name: file.name, rows, map, step: same ? 'check' : 'map' });
    if (same) im.res = check(im, acc);
    render(true);
  },
  cptimpm: async (v) => {
    const u = ui(), im = u.imp; if (!im) return;
    const map = { header: +v.header, date: +v.date, label: +v.label, amount: +v.amount, debit: +v.debit, credit: +v.credit };
    if (map.amount >= 0) { map.debit = -1; map.credit = -1; }
    if (!mapOk(map)) return toast('Choisis la colonne du montant, ou les deux colonnes Débit et Crédit.');
    im.map = map; im.step = 'check'; im.res = check(im, S.cpt.accounts.find((a) => a.id === im.acc));
    if (!im.res.lines.length) { im.step = 'map'; return toast('Aucune ligne lue avec ces colonnes : vérifie la date et le montant.'); }
    render(true);
  },
});
