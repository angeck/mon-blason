// mypocketclub · bêta 1.14.0 (Gaël, 2 décembre 2026, 20 h 04 : « Ok pour 333, 329 et 332 », sans maquette)
//   N° 332 : un champ de recherche en haut de chaque liste de joueurs (prénom ou nom, sans accents ni majuscules).
//   N° 329 : un contact d'urgence dans le compte de chaque adulte ; le même que sur sa fiche de joueur s'il en a une ;
//            lu par tout le bureau et par le coach d'une équipe de la personne (Gaël, 20 h 25).
//   N° 333 : « Demander un autre rôle » commence par « Pour qui ? » (Moi / chaque enfant relié / Nouvel enfant) ;
//            l'équipe demandée pour un enfant déjà relié s'ajoute à sa fiche ; le parent choisit l'équipe principale.
import { S, sb, esc, run, toast, render, refresh, hooks, ACTIONS, FORMS, CHANGES, norm, myMem, isBoard, coachTeams, myKids, isPresident, team, teamName, teamsOfPlayer, isParentOf, canManagePlayer, plural } from './core.js';
import { icon, field } from './ui.js';

// ---------- n° 332 · recherche dans les listes de joueurs ----------
// k = clé de la liste (une recherche par liste), gardée tant que l'application est ouverte
export const plSearch = (k, n) => (n > 0 || (S['plq_' + k] || '').trim()
  ? field('plq' + k, '<span class="sr">Rechercher un joueur</span>', `<input id="plq${k}" data-cq="plq_${k}" type="search" placeholder="Rechercher un joueur (prénom ou nom)" value="${esc(S['plq_' + k] || '')}" autocomplete="off">`)
  : '');
// nom = texte du nom (« Prénom Nom ») ; vrai si la recherche est vide ou si chaque mot tapé est dans le nom
export const plMatch = (k, nom) => {
  const q = String(S['plq_' + k] || '').trim(); if (!q) return true;
  const n = norm(nom); return q.split(/\s+/).every((w) => n.includes(norm(w)));
};
export const plNone = (k) => `<p class="empty">Aucun joueur ne correspond à « ${esc(S['plq_' + k] || '')} ».</p>`;

// ---------- n° 329 · contact d'urgence de l'adulte ----------
const readsAdultEm = () => isBoard() || coachTeams().length > 0; // la base ne répond que pour les membres de ses équipes
// bêta 2.1.1 · n° 338 : une seule lecture à la fois ; un second dessin de Mon compte attend la même lecture
// (avant : il recevait une promesse déjà tenue, redessinait aussitôt, et ainsi de suite : l'application se figeait tant que la réponse n'était pas là)
let myEmP = null;
export function loadMyEm() {
  if (myEmP) return myEmP;
  myEmP = (async () => {
    try { const r = await sb.from('user_emergency').select('name, phone').maybeSingle(); S.myEm = r && !r.error && r.data && typeof r.data === 'object' ? r.data : {}; }
    catch { S.myEm = {}; }
    myEmP = null;
  })();
  return myEmP;
}
hooks.accountEmergency = () => {
  const e = S.myEm; if (e === undefined && !myEmP) { loadMyEm().then(() => { if (S.view?.type === 'account') render(true); }); } // n° 338 : pas de second appel pendant la lecture
  const em = String(e?.name || '').split(' '), empty = !e?.phone;
  return `<div class="sec" id="myem"><h2>Mon contact d'urgence</h2>${empty ? '<span class="pill wait">À compléter</span>' : ''}</div><form id="myemf" class="card">
  <p class="note" style="margin:0">Facultatif. La personne à prévenir si tu te blesses au club. Vue par le bureau de tes clubs et par le coach de tes équipes. Jamais d'information médicale.</p>
  <div class="grid2">${field('mye1', 'Prénom', `<input id="mye1" name="em_first" value="${esc(em[0] || '')}" maxlength="40" autocomplete="off">`)}${field('mye2', 'Nom', `<input id="mye2" name="em_last" value="${esc(em.slice(1).join(' '))}" maxlength="40" autocomplete="off">`)}</div>
  ${field('mye3', "Téléphone d'urgence", `<input id="mye3" autocomplete="off" name="em_phone" type="tel" value="${esc(e?.phone || '')}" maxlength="30">`)}
  <button class="btn main" type="submit">Enregistrer mon contact d'urgence</button></form>`;
};
FORMS.myemf = async (v) => {
  const nm = ((v.em_first || '').trim() + ' ' + (v.em_last || '').trim()).trim(), ph = (v.em_phone || '').trim();
  if (nm && !ph) return toast('Ajoute le téléphone du contact d’urgence.');
  if (await run(sb.rpc('set_my_emergency', { p_name: nm || null, p_phone: ph || null }), ph ? 'Contact d’urgence enregistré.' : 'Contact d’urgence retiré.')) { S.myEm = { name: nm || null, phone: ph || null }; await refresh(); }
};
// Fiche d'un membre (président, secrétariat) : son contact d'urgence, lu à la demande
hooks.memberExtra = (u) => {
  if (!readsAdultEm() || !S.clubId) return '';
  S.memEm = S.memEm || {}; const k = S.clubId + ':' + u;
  if (!(k in S.memEm)) {
    S.memEm[k] = undefined;
    sb.rpc('member_emergency', { p_club: S.clubId, p_user: u }).then(({ data }) => { S.memEm[k] = data && typeof data === 'object' ? data : null; render(true); }).catch(() => { S.memEm[k] = null; render(true); });
  }
  const e = S.memEm[k];
  if (e === undefined) return '<div class="card"><div class="kick">Contact d’urgence</div><p class="empty">Chargement…</p></div>';
  if (!e || !e.phone) return '<div class="card"><div class="kick">Contact d’urgence</div><p class="note" style="margin:0">Pas encore renseigné. La personne le note dans Mon compte.</p></div>';
  return `<div class="card"><div class="kick">Contact d’urgence</div><div>${esc(e.name || '')} ${esc(e.phone)}</div><a class="btn small ghost" href="tel:${esc(String(e.phone).replace(/\s/g, ''))}">${icon('phone', 18)}Appeler le contact d’urgence</a></div>`;
};

// ---------- n° 333 · « Pour qui ? » et équipes d'un enfant ----------
const openTeams = () => S.teams.filter((t) => !t.deleted_at && !['Archivée', 'Fantôme'].includes(t.state) && !t.foreign);
// who : 'me' (Moi), 'new' (Nouvel enfant) ou l'identifiant de la fiche d'un enfant relié
export function rqWho(r) {
  const kids = myKids();
  if (!r.who) r.who = r.role === 'parent' ? 'new' : 'me';
  if (!['me', 'new'].includes(r.who) && !kids.some((p) => p.id === r.who)) r.who = 'me';
  return `<div class="kick">Pour qui ?</div><div class="chips" role="group" aria-label="Pour qui ?"><button class="chip" data-act="rqwho" data-v="me" aria-pressed="${r.who === 'me'}">Moi</button>${kids.map((p) => `<button class="chip" data-act="rqwho" data-v="${p.id}" aria-pressed="${r.who === p.id}">${esc(p.first_name)}</button>`).join('')}<button class="chip" data-act="rqwho" data-v="new" aria-pressed="${r.who === 'new'}">${kids.length ? 'Nouvel enfant' : 'Ajouter un enfant'}</button></div>`;
}
// Demande pour un enfant déjà relié : l'équipe en plus, sur la même fiche
export function rqKid(r) {
  const p = myKids().find((x) => x.id === r.who); if (!p) return '';
  const has = new Set(teamsOfPlayer(p)), ts = openTeams().filter((t) => !has.has(t.id));
  if (r.team && has.has(r.team)) r.team = '';
  return `<div class="det">Équipes de ${esc(p.first_name)} : ${teamsOfPlayer(p).map((t) => esc(teamName(t)) + (t === p.team_id ? ' (principale)' : '')).join(', ') || 'aucune'}</div>
  ${ts.length ? field('rkt', 'Équipe à ajouter', `<select id="rkt" data-r="team"><option value="">Choisis l’équipe</option>${ts.map((t) => `<option value="${t.id}" ${r.team === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>`) : '<p class="note">Pas d’autre équipe dans le club.</p>'}
  <p class="note">L’équipe s’ajoute à la fiche de ${esc(p.first_name)} : une seule fiche, son historique continue. Validé par le coach de l'équipe, le bureau ou le président.</p>`;
}
export async function rqKidSend(r) {
  const p = myKids().find((x) => x.id === r.who); if (!p) return false;
  if (!r.team) { toast('Choisis l’équipe.'); return false; }
  return !!(await run(sb.rpc('request_child_team', { p_player: p.id, p_team: r.team }), isPresident() ? `Équipe ajoutée à la fiche de ${p.first_name}.` : `Demande envoyée pour ${p.first_name}.`));
}
ACTIONS.rqwho = (el, d) => { const r = S.rq; r.who = d.v; r.team = ''; if (d.v === 'new') r.role = 'parent'; else if (r.role === 'parent') r.role = 'joueur'; render(true); };

// Fiche ouverte dans Mes enfants ou Mon profil : ses équipes, la principale marquée, le choix de la principale
hooks.famTeams = (p) => {
  const ts = teamsOfPlayer(p); if (!(isParentOf(p.id) || p.user_id === S.me.id || canManagePlayer(p))) return '';
  const kid = isParentOf(p.id) && p.user_id !== S.me.id;
  const row = (t) => `<div class="row static"><span class="g">${esc(teamName(t) || 'Équipe')}<small>${t === p.team_id ? 'Équipe principale' : 'Équipe en plus'}</small></span>${t === p.team_id ? '<span class="pill ok">Principale</span>' : `<button class="btn small ghost" data-act="mainteam" data-id="${p.id}" data-t="${t}">En faire la principale</button>`}</div>`;
  return `<div class="sec"><h2>${kid ? 'Équipes de ' + esc(p.first_name) : 'Mes équipes'}</h2><span class="det">${plural(ts.length, 'équipe')}</span></div><div class="card"><div class="list">${ts.map(row).join('') || '<p class="empty">Aucune équipe pour l’instant.</p>'}</div>
  ${ts.length > 1 ? '<p class="note">L’équipe principale sert pour la cotisation et le numéro de maillot.</p>' : ''}${kid ? kidAdd(p) : ''}</div>`;
};
ACTIONS.mainteam = async (el, d) => {
  if (await run(sb.rpc('set_main_team', { p_player: d.id, p_team: d.t }), `${teamName(d.t)} : équipe principale.`)) await refresh();
};
// bêta 1.14.1 (Gaël, 20 h 36) : la demande se fait sur place ; les demandes en attente s'y voient et s'annulent
const pendKids = (p) => myMem().filter((m) => m.status === 'pending' && m.role === 'parent' && m.player_id === p.id);
function kidAdd(p) {
  const pend = pendKids(p), has = new Set([...teamsOfPlayer(p), ...pend.map((m) => m.team_id)]), ts = openTeams().filter((t) => !has.has(t.id));
  let h = pend.map((m) => `<div class="row static"><span class="g">${esc(teamName(m.team_id))}<small>Demande en attente : validée par le coach, le bureau ou le président</small></span><button class="btn small ghost" data-act="mcancel" data-id="${m.id}">Annuler</button></div>`).join('');
  if (S.kidAdd !== p.id) return h + (ts.length ? `<button class="btn small ghost" data-act="kidadd" data-id="${p.id}">${icon('plus', 18)}Ajouter une équipe</button>` : '');
  const v = S.kidAddTeam || '';
  return h + `<div class="stack">${field('kat', 'Équipe à ajouter', `<select id="kat" data-kat="1"><option value="">Choisis l’équipe</option>${ts.map((t) => `<option value="${t.id}" ${v === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>`)}
  <p class="note" style="margin:0">L’équipe s’ajoute à la fiche de ${esc(p.first_name)} après validation par le club. Une seule fiche, son historique continue.</p>
  <div class="btns"><button class="btn small main" data-act="kidsend" data-id="${p.id}">Envoyer la demande</button><button class="btn small ghost" data-act="kidadd" data-id="">Annuler</button></div></div>`;
}
ACTIONS.kidadd = (el, d) => { S.kidAdd = d.id || null; S.kidAddTeam = ''; render(true); };
ACTIONS.kidsend = async (el, d) => {
  const p = myKids().find((x) => x.id === d.id); if (!p) return;
  if (!S.kidAddTeam) return toast('Choisis l’équipe.');
  if (await run(sb.rpc('request_child_team', { p_player: p.id, p_team: S.kidAddTeam }), isPresident() ? `Équipe ajoutée à la fiche de ${p.first_name}.` : `Demande envoyée pour ${p.first_name}.`)) { S.kidAdd = null; S.kidAddTeam = ''; await refresh(); }
};
CHANGES.push((t) => { if (t.dataset.kat) { S.kidAddTeam = t.value; return true; } return false; });
ACTIONS.rqkid = (el, d) => ACTIONS.kidadd(el, d); // ancien bouton

// Validation (coach, bureau, président) : la demande dit quel enfant, la fiche est déjà connue
hooks.pendKid = (m) => {
  if (m.role !== 'parent' || !m.player_id) return null;
  S.vpl = S.vpl || {}; S.vpl[m.id] = m.player_id;
  const child = [m.child_first, m.child_last].filter(Boolean).join(' ') || 'l’enfant';
  return `<p class="note" style="margin:0">${esc(child)} a déjà sa fiche au club${team(m.team_id) ? ' : ' + esc(teamName(m.team_id)) + ' s’y ajoute' : ''}. Pas de nouvelle fiche.</p>`;
};
