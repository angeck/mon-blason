// mypocketclub · bêta 1.13.0 · n° 334 « Importer le club » (Gaël, 2 décembre 2026, 19 h 07 : « il faut prévoir dès maintenant l'import du club » ;
// règles de 15 h 49 : garder les fiches existantes, récapitulatif « x nouveaux, x déjà sur le site », les informations et l'historique suivent la fiche).
// Un fichier (Excel, OpenDocument ou CSV) : un onglet des équipes (facultatif : équipe, catégorie, genre, gymnase, jour, heure) et un onglet des
// licenciés avec une colonne « Équipe ». Les équipes manquantes sont créées (mode fantôme), puis les joueurs sont importés équipe par équipe avec
// les règles de l'import d'une équipe (n° 267 : même n° de licence → fiche reliée d'office ; mêmes prénom, nom et date de naissance → reliée ;
// simple ressemblance → la personne choisit). Une fiche reliée n'est jamais recréée : elle garde son historique, ses cases vides sont complétées.
import {
  S, sb, esc, toast, render, refresh, ACTIONS, CHANGES, SEASON, norm, plural, isPresident, hasArea, hooks, club, G, catsFor } from './core.js';
import { icon, field, header } from './ui.js';
import { VIE_VIEWS, currentCasq, casqTabs, roleKicker } from './vie.js';
import { loadXlsx } from './equipe.js';
import { parseTeams, teamCategory, teamGender, autoName, catHint, catOk, toRows } from './equipes_import.js';
import { ficheSport, placeAge } from './sports.js';
import { analyse, fromMapping, decodeText, sheetsOf, pickSheet, sheetLooks } from './importer.js';

const live = () => S.teams.filter((t) => !t.deleted_at && t.state !== 'Archivée' && !t.foreign);
// créer les équipes (président, Technique) et importer les joueurs (président, Secrétariat) : les deux droits à la fois
export const canClubImport = () => isPresident() || (hasArea('technique') && hasArea('secretariat'));
const stripH = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');

export function clubImportButton() {
  return canClubImport() ? `<button class="btn" data-act="cimport">${icon('down', 20)}Importer le club (équipes et joueurs, un seul fichier)</button>` : '';
}

// ---------- lecture ----------
function build() {
  const C = S.cimp, sh = C.sheets;
  C.err = ''; C.teams = []; C.players = [];
  const P = sh[C.pSheet];
  const a = P && analyse(P.rows);
  if (!a) { C.err = 'Aucun joueur reconnu dans l’onglet « ' + (P?.name || '?') + ' ».'; return; }
  const tcol = a.columns.find((c) => /^(equipe|equipes|team|nomdelequipe)$/.test(stripH(c.head)));
  if (!tcol) { C.err = 'L’onglet « ' + P.name + ' » n’a pas de colonne « Équipe » : ajoute-la (une équipe par joueur), ou importe les joueurs depuis la fiche de chaque équipe.'; return; }
  if (!a.columns.some((c) => ['name', 'first', 'last'].includes(c.k))) { C.err = 'Colonnes du nom et du prénom introuvables dans l’onglet « ' + P.name + ' ».'; return; }
  // équipes : celles de l'onglet des équipes, puis celles nommées par les joueurs
  const add = (t, fromSheet) => {
    const key = norm(t.name); if (!key) return null;
    let e = C.teams.find((x) => x.key === key);
    if (!e) { const ex = live().find((x) => norm(x.name) === key && (x.season || SEASON) === SEASON) || live().find((x) => norm(x.name) === key); e = { key, name: t.name.trim(), category: t.category || teamCategory(t.name, club()?.sport), gender: t.gender || teamGender(t.name), slots: t.slots || '', existing: ex?.id || null, fromSheet }; C.teams.push(e); }
    else if (fromSheet && !e.slots && t.slots) e.slots = t.slots;
    return e;
  };
  if (C.tSheet >= 0) parseTeams(sh[C.tSheet].rows, club()?.sport).forEach((t) => add(t, true));
  a.body.forEach((r) => {
    const x = fromMapping([r], a.columns, false)[0]; if (!x) return;
    const label = String(r[tcol.idx] ?? '').trim();
    const e = label ? add({ name: label }, false) : null;
    C.players.push({ ...x, team: e?.key || '', action: 'create', existing: null, auto: false, ms: [] });
  });
  if (!C.players.length) C.err = 'Aucun joueur reconnu dans l’onglet « ' + P.name + ' ».';
}
async function check() {
  const C = S.cimp;
  build(); render();
  if (C.err) return;
  const tid = (k) => C.teams.find((t) => t.key === k)?.existing || null;
  const { data, error } = await sb.rpc('match_players', { p_club: S.clubId, p_rows: C.players.map((x) => ({ first_name: x.first_name, last_name: x.last_name, birth_date: x.birth_date || null, licence: x.licence || null, team_id: tid(x.team) })) });
  if (error) { C.err = 'Vérification impossible : ' + (error.message || 'erreur inconnue'); return render(); }
  (data || []).forEach((m) => { const p = C.players[m.idx]; if (p) p.ms.push(m); });
  C.players.forEach((x, i) => {
    const twin = C.players.findIndex((y, j) => j < i && norm(y.first_name) === norm(x.first_name) && norm(y.last_name) === norm(x.last_name) && (y.birth_date || '') === (x.birth_date || ''));
    const best = x.ms[0];
    if (twin >= 0) { x.action = 'skip'; x.twin = true; }
    else if (!x.team) x.action = '';
    else if (best && best.kind === 'licence') { x.action = 'link'; x.existing = best.player_id; x.auto = true; }
    else if (best && best.kind === 'certain') { x.action = 'link'; x.existing = best.player_id; x.auto = !!(x.birth_date && best.label.includes(x.birth_date.split('-').reverse().join('/'))); } // mêmes prénom, nom (et naissance) : reliée
    else x.action = x.ms.length ? '' : 'create';
  });
  C.step = 'preview'; render();
}
async function readFile(file) {
  const C = S.cimp;
  try {
    const buf = await file.arrayBuffer();
    if (/\.(csv|txt)$/i.test(file.name) || /^text\//.test(file.type)) C.sheets = [{ name: file.name, rows: toRows(decodeText(buf)) }];
    else {
      let X; try { X = await loadXlsx(); } catch { return toast("Lecture d'Excel impossible pour l'instant (connexion ?). Réessaie, ou enregistre le fichier en .csv."); }
      C.sheets = sheetsOf(X, X.read(buf, { type: 'array', cellDates: true }));
    }
  } catch (e) { console.error(e); return toast('Fichier illisible : choisis un fichier Excel (.xlsx, .xls), OpenDocument (.ods) ou CSV.'); }
  if (!C.sheets.length) return toast('Le fichier est vide.');
  C.fileName = file.name;
  C.pSheet = pickSheet(C.sheets, 'players');
  const t = pickSheet(C.sheets, 'teams');
  C.tSheet = t !== C.pSheet && sheetLooks(C.sheets[t]).teams ? t : -1;
  await check();
}

// ---------- écran ----------
const chip = (t, c) => `<span class="pill ${c}">${esc(t)}</span>`;
function statusOf(x) {
  if (x.action === 'skip') return chip(x.twin ? 'En double dans le fichier' : 'Pas importé', 'st');
  if (x.action === 'create') return chip('Nouveau', 'ok');
  if (x.action === 'link') return chip('Déjà sur le site', 'blue');
  return chip('À vérifier', 'wait');
}
function rowHtml(x, i) {
  const d = x.birth_date ? x.birth_date.split('-').reverse().join('/') : '';
  let h = `<div class="row static cimprow"><span class="g"><b>${esc(x.first_name)} ${esc(x.last_name)}</b><small>${[d, x.licence].filter(Boolean).map(esc).join(' · ')}${x.action === 'link' && x.ms[0] ? ' · fiche de ' + esc(x.ms.find((m) => m.player_id === x.existing)?.team_name || '') : ''}</small></span>${statusOf(x)}</div>`;
  if (x.action === '' || (x.ms.length && !x.auto && !x.twin)) {
    const opts = [`<option value="" ${x.action === '' ? 'selected' : ''}>Choisis…</option>`]
      .concat(x.ms.map((m) => `<option value="link:${m.player_id}" ${x.action === 'link' && x.existing === m.player_id ? 'selected' : ''}>Même personne : ${esc(m.label)} (${esc(m.team_name)})</option>`))
      .concat([`<option value="create" ${x.action === 'create' ? 'selected' : ''}>Nouvelle personne</option>`, `<option value="skip" ${x.action === 'skip' ? 'selected' : ''}>Ne pas importer</option>`]);
    h += field(`ci${i}`, 'Que faire ?', `<select id="ci${i}" data-cimpact="${i}" class="${x.action === '' ? 'doubt' : ''}">${opts.join('')}</select>`);
  }
  return h + ageNote(x);
}
// n° 380 : une équipe nouvelle prend une catégorie de la liste du sport du club
const ko = (t) => !t.existing && !catOk(t.category, club()?.sport);
function catPick(t) {
  const L = catsFor(club()?.sport), bad = ko(t), fx = bad && catHint(t.category, club()?.sport, t.gender), id = 'cc' + S.cimp.teams.indexOf(t);
  return `${bad ? `<p class="note warn">${t.category ? `« ${esc(t.category)} » n’est pas une catégorie du ${ficheSport(club()?.sport).mot}.` : 'Catégorie pas reconnue.'} ${fx ? `<button type="button" class="btn link" data-act="cimpfix" data-k="${esc(t.key)}">Mettre ${esc(fx)}</button> ou choisis-la dans la liste.` : 'Choisis-la dans la liste.'}</p>` : ''}${field(id, 'Catégorie', `<select id="${id}" data-cimpcat="${esc(t.key)}" class="${bad ? 'doubt' : ''}"><option value="">Choisis…</option>${L.map((c) => `<option ${c === t.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`)}`;
}
const ageNote = (x) => { const t = S.cimp.teams.find((y) => y.key === x.team), e = t && (S.teams.find((y) => y.id === t.existing) || { ...t, season: SEASON }); return e && x.action !== 'skip' ? ageWarn(x.birth_date, e, club()?.sport) : ''; };
// À l'import d'un joueur : l'âge ne va pas avec l'équipe. Dit, jamais bloqué (surclassé, ou erreur de date ou d'équipe)
export function ageWarn(naissance, equipe, sport) {
  const p = placeAge(naissance, equipe, sport, equipe.season || SEASON); if (!p.signal) return '';
  return `<p class="note agew" style="margin:4px 0 0"><b>Né en ${esc(String(naissance).slice(0, 4))}, ${p.ou === 'plus' ? 'plus âgé' : 'plus jeune'} que l’équipe ${esc(equipe.category)}${p.cat ? ` : sa catégorie est ${esc(p.cat)}` : ''}.</b> ${p.ou === 'plus' ? 'Vérifie la date ou l’équipe.' : 'S’il est surclassé, tu peux continuer ; sinon, vérifie la date ou l’équipe.'}</p>`;
}
const sheetChips = (C, act, cur, none) => `<div class="chips">${none ? `<button class="chip" data-act="${act}" data-i="-1" aria-pressed="${cur < 0}">Aucun</button>` : ''}${C.sheets.map((s, i) => `<button class="chip" data-act="${act}" data-i="${i}" aria-pressed="${i === cur}">${esc(s.name)}</button>`).join('')}</div>`;
export function clubImportPage() {
  if (!canClubImport()) return '<p class="empty">Réservé au président (ou à une personne du bureau qui a les accès Technique et Secrétariat).</p>';
  const C = S.cimp || (S.cimp = { step: 'file' });
  if (C.step === 'file' || !C.sheets) {
    return `<div class="card lift"><p style="margin-top:0"><b>Un seul fichier pour tout le club</b> : les équipes et leurs joueurs, créés ou complétés en une fois.</p>
      <p class="note">Excel, OpenDocument ou CSV. Un onglet des licenciés avec une colonne <b>Équipe</b> (puis prénom, nom, date de naissance, n° de licence, e-mail et téléphone du parent), et si tu veux un onglet des équipes (équipe, catégorie, genre, ${G('gymnase')}, jour, heure). Les joueurs déjà sur le site sont reconnus : leur fiche est complétée, jamais recréée.</p>
      ${field('cif', 'Choisir le fichier', '<input id="cif" type="file" data-cimpfile="1" accept=".xlsx,.xls,.ods,.csv,.txt,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,application/vnd.oasis.opendocument.spreadsheet">')}</div>`;
  }
  let h = `<div class="card flat"><p class="note" style="margin:0">Fichier : <b>${esc(C.fileName || '')}</b></p>`;
  if (C.sheets.length > 1) h += `<div class="kick">Joueurs lus dans l’onglet</div>${sheetChips(C, 'cimppsheet', C.pSheet)}<div class="kick">Équipes lues dans l’onglet</div>${sheetChips(C, 'cimptsheet', C.tSheet, true)}`;
  h += '</div>';
  if (C.err) return h + `<div class="card warn"><p style="margin:0">${esc(C.err)}</p></div><button class="btn ghost" data-act="cimpreset">Choisir un autre fichier</button>`;
  const P = C.players, nNew = P.filter((x) => x.action === 'create').length, nOld = P.filter((x) => x.action === 'link').length, nOpen = P.filter((x) => x.action === '').length, nSkip = P.filter((x) => x.action === 'skip').length;
  const used = C.teams.filter((t) => t.fromSheet || P.some((x) => x.team === t.key && x.action !== 'skip'));
  const tNew = used.filter((t) => !t.existing).length, tOld = used.length - tNew;
  h += `<div class="card lift cimpsum"><div class="kick">Récapitulatif</div><div class="tvnums">
    <div><b>${tNew}</b><small>${tNew > 1 ? 'équipes à créer' : 'équipe à créer'}</small></div><div><b>${tOld}</b><small>${tOld > 1 ? 'équipes déjà là' : 'équipe déjà là'}</small></div>
    <div><b>${nNew}</b><small>${nNew > 1 ? 'nouveaux joueurs' : 'nouveau joueur'}</small></div><div><b>${nOld}</b><small>déjà sur le site</small></div></div>
    ${nOpen ? `<p class="note warn" style="margin:8px 0 0"><b>${plural(nOpen, 'joueur à vérifier', 'joueurs à vérifier')}</b> : il ressemble à une fiche du club, choisis « Que faire ? » avant d’importer.</p>` : ''}
    ${nSkip ? `<p class="note" style="margin:8px 0 0">${plural(nSkip, 'ligne pas importée', 'lignes pas importées')} (en double dans le fichier, ou mises de côté).</p>` : ''}</div>`;
  const noTeam = P.map((x, i) => [x, i]).filter(([x]) => !x.team);
  used.forEach((t) => {
    const l = P.map((x, i) => [x, i]).filter(([x]) => x.team === t.key);
    const a = l.filter(([x]) => x.action === 'create').length, b = l.filter(([x]) => x.action === 'link').length, o = l.filter(([x]) => x.action === '').length, ag = l.filter(([x]) => ageNote(x)).length;
    h += `<details class="card"${o || ko(t) || t.choisi ? ' open' : ''}><summary><b>${esc(t.name)}</b> · ${t.existing ? 'déjà là' : 'nouvelle équipe'} · ${plural(a, 'nouveau', 'nouveaux')}, ${b} déjà sur le site${o ? ` · <b>${o} à vérifier</b>` : ''}${ko(t) ? ' · <b>catégorie à choisir</b>' : ''}${ag ? ` · <b>${plural(ag, 'âge à vérifier', 'âges à vérifier')}</b>` : ''}</summary>
      ${!t.existing ? `<p class="note">${esc([t.category, t.gender, t.slots].filter(Boolean).join(' · ') || 'Sans créneau : à compléter dans les réglages de l’équipe.')} · créée en préparation</p>` : ''}
      ${ko(t) || t.choisi ? catPick(t) : ''}
      <div class="list">${l.map(([x, i]) => rowHtml(x, i)).join('') || '<p class="empty">Aucun joueur dans le fichier pour cette équipe.</p>'}</div></details>`;
  });
  if (noTeam.length) h += `<details class="card" open><summary><b>Sans équipe dans le fichier</b> · ${noTeam.length}</summary><p class="note">Ajoute l’équipe dans le fichier, ou mets ces lignes de côté.</p><div class="list">${noTeam.map(([x, i]) => rowHtml(x, i)).join('')}</div></details>`;
  const go = nNew + nOld + tNew;
  return h + `<button class="btn main" data-act="cimpok" ${go ? '' : 'disabled'}>${go ? `Importer : ${plural(tNew, 'équipe', 'équipes')} à créer, ${plural(nNew + nOld, 'joueur', 'joueurs')}` : 'Rien à importer'}</button><button class="btn ghost" data-act="cimpreset">Choisir un autre fichier</button>`;
}

hooks.clubImportBtn = clubImportButton; hooks.ageWarn = ageWarn;
VIE_VIEWS.cimport = () => { currentCasq(); return { head: header({ back: true, kicker: roleKicker('Équipes'), title: 'Importer le club', casq: casqTabs() }), body: clubImportPage() }; };

Object.assign(ACTIONS, {
  cimport: () => { S.cimp = { step: 'file' }; S.view = { type: 'cimport' }; render(); },
  cimpfix: (el, d) => { const t = S.cimp?.teams?.find((x) => x.key === d.k); const c = t && catHint(t.category, club()?.sport, t.gender); if (!c) return; t.category = c; render(true); }, // n° 336
  cimpreset: () => { S.cimp = { step: 'file' }; render(); },
  cimppsheet: async (el, d) => { const C = S.cimp; if (!C.sheets[+d.i]) return; C.pSheet = +d.i; if (C.tSheet === C.pSheet) C.tSheet = -1; await check(); },
  cimptsheet: async (el, d) => { const C = S.cimp; C.tSheet = +d.i >= 0 && +d.i !== C.pSheet ? +d.i : -1; await check(); },
  cimpok: async (el) => {
    const C = S.cimp, P = C.players;
    const open = P.filter((x) => x.action === '').length;
    if (open) return toast(open > 1 ? open + ' joueurs sont à vérifier : choisis « Que faire ? » pour chacun.' : 'Un joueur est à vérifier : choisis « Que faire ? ».');
    if (el) el.disabled = true;
    try {
      // 1. les équipes qui manquent (mode fantôme, comme « Importer des équipes »)
      const need = C.teams.filter((t) => !t.existing && (t.fromSheet || P.some((x) => x.team === t.key && x.action !== 'skip')));
      if (need.some(ko)) return toast(`Choisis une catégorie du ${ficheSport(club()?.sport).mot} pour chaque nouvelle équipe.`); // n° 336, n° 380
      if (need.length) {
        const rows = need.map((t) => ({ club_id: S.clubId, name: t.name, category: t.category, gender: t.gender || '', slots: t.slots || '', season: SEASON }));
        const { data, error } = await sb.from('teams').insert(rows).select('id,name');
        if (error) { console.error(error); return toast('Équipes refusées : ' + (error.message || 'erreur inconnue') + '. Rien n’a été importé.'); }
        (data || []).forEach((d) => { const t = need.find((x) => norm(x.name) === norm(d.name) && !x.existing); if (t) t.existing = d.id; });
      }
      // 2. les joueurs, équipe par équipe (règles de l'import d'une équipe : fiche reliée complétée, jamais recréée)
      let n = 0; const fails = [];
      for (const t of C.teams) {
        const rows = P.filter((x) => x.team === t.key && x.action && x.action !== 'skip').map((x) => ({ first_name: x.first_name, last_name: x.last_name, birth_date: x.birth_date || null, licence: x.licence || null, action: x.action, existing: x.existing || null, email: x.email || null, phone: x.phone || null }));
        if (!rows.length || !t.existing) continue;
        for (let k = 0; k < rows.length; k += 300) {
          const { data, error } = await sb.rpc('import_players', { p_club: S.clubId, p_team: t.existing, p_rows: rows.slice(k, k + 300) });
          if (error) { console.error(error); fails.push(t.name); break; }
          n += data || 0;
        }
      }
      toast(`${plural(need.length, 'équipe créée', 'équipes créées')}${need.length ? ' en préparation' : ''}, ${plural(n, 'joueur ajouté ou complété', 'joueurs ajoutés ou complétés')}.${need.length ? ' Quand tout est prêt : « Rendre visibles toutes les équipes ».' : ''}` + (fails.length ? ' Refusé pour : ' + fails.join(', ') + '.' : ''));
      S.cimp = null; S.view = (S.stack || []).pop() || { type: 'espace' }; delete S.view._y; S.noStack = true; await refresh();
    } finally { if (el) el.disabled = false; }
  },
});
CHANGES.push(async (t) => {
  if (t.dataset.cimpfile && t.files?.[0]) { const f = t.files[0]; t.value = ''; await readFile(f); return true; }
  if (t.dataset.cimpcat !== undefined) { const x = S.cimp.teams.find((y) => y.key === t.dataset.cimpcat); if (x) { x.category = t.value; x.choisi = true; } render(true); return true; }
  if (t.dataset.cimpact !== undefined) { const x = S.cimp.players[+t.dataset.cimpact], v = t.value; x.auto = false; if (v.startsWith('link:')) { x.action = 'link'; x.existing = v.slice(5); } else { x.action = v; x.existing = null; } render(true); return true; }
  return false;
});
export { autoName };
