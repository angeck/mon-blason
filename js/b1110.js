// mypocketclub · bêta 1.11.0 (Gaël, 1er décembre 2026, 19 h 23 à 19 h 47 ; chantier claude/75, partie E) : une seule place pour chaque chose.
//   Rôles « Mon profil » (je suis joueur) et « Mes enfants » (je suis parent de joueur) : la fiche se lit et se remplit là.
//   Qui n'a que ces rôles : un bouton distinctif à côté de Mon compte (pas les quatre carrés). Le supporteur n'a pas ce bouton.
//   Onglet Équipe = vue simplifiée de la page de l'équipe de la vitrine (+ ce qui n'est pas public), avec un bouton vers la page complète.
//   Onglet Club = vue simplifiée de la vitrine du club (+ code, contacts), avec un bouton vers la vitrine.
import { S, sb, esc, hooks, render, ACTIONS, club, team, teamName, plural, mySelf, myKids, myTeamIds, follows, evTeams, coachOf, isBoard, SEASON } from './core.js';
import { icon, crest } from './ui.js';

const FAM = ['moi', 'enfants'];
export const isFamCasq = (k) => FAM.includes(k);
hooks.famOnly = (l) => l.length > 0 && l.every((x) => isFamCasq(x.k));
const famLabel = () => 'Espace joueur'; // Gaël, 19 h 57 : on doit sentir que c'est l'espace joueur (pour le joueur comme pour le parent)
// Bouton distinctif : pastille jaune avec l'icône et le mot (lisible pour un parent qui n'a que ce rôle)
hooks.famBtn = (l) => {
  const n = hooks.famTodo ? hooks.famTodo() : 0;
  return `<button class="fambtn" data-act="espace" aria-label="${esc(famLabel(l))}${n ? ' · ' + n + ' à compléter' : ''}">${icon('jersey', 20)}<span>Joueur</span>${n ? `<span class="dot" aria-hidden="true">${n}</span>` : ''}</button>`;
};
hooks.famTitle = (l) => famLabel(l);

// Ce qui manque sur les fiches de la famille (pastille) : contact d'urgence, autorisations jamais renseignées
const missing = (p) => (!p.emergency_phone ? 1 : 0) + (Object.keys(p.consents || {}).length ? 0 : 1);
hooks.famTodo = () => [...mySelf(), ...myKids()].reduce((n, p) => n + (missing(p) ? 1 : 0), 0);

// ---------- pages des rôles « Mon profil » et « Mes enfants » ----------
hooks.famSpace = (k) => {
  const page = hooks.playerPage;
  if (k === 'moi') { const p = mySelf()[0]; return { title: 'Mon profil', body: p && page ? page(p.id) : '<p class="empty">Pas de fiche joueur à ton nom.</p>' }; }
  const ks = myKids(); if (!ks.length) return { title: 'Mes enfants', body: '<p class="empty">Aucune fiche d’enfant reliée à ton compte.</p>' };
  if (!ks.some((p) => p.id === S.kidSel)) S.kidSel = ks[0].id;
  const chips = ks.length > 1 ? `<div class="chips">${ks.map((p) => `<button class="chip" data-act="kidsel" data-id="${p.id}" aria-pressed="${p.id === S.kidSel}">${esc(p.first_name)}${missing(p) ? ' ·  à compléter' : ''}</button>`).join('')}</div>` : '';
  return { title: ks.length > 1 ? 'Mes enfants' : esc(ks[0].first_name), body: chips + (page ? page(S.kidSel) : '') };
};
ACTIONS.kidsel = (el, d) => { S.kidSel = d.id; render(true); };

// ---------- adresse de la vitrine du club et de ses équipes ----------
const vitBase = () => (S.vitLink ? new URL('./' + S.vitLink, location.href.split('#')[0].replace(/[^/]*$/, '')).href : '');
const vitBtn = (href, label) => (href ? `<a class="btn ghost" href="${esc(href)}" target="_blank" rel="noopener">${icon('search', 20)}${esc(label)}</a>` : '');
const cteam = (tid) => (S.cteams || []).find((x) => x.id === tid);
const upcomingOf = (tid, types) => S.events.filter((e) => !e.cancelled && evTeams(e).includes(tid) && types.includes(e.type) && new Date(e.starts_at).getTime() >= Date.now() - 2 * 3600e3).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
const when = (iso) => { const d = new Date(iso); return d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) + ' · ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h '); };

// ---------- onglet Équipe : vue simplifiée de la page de l'équipe ----------
hooks.teamView = (tid) => {
  const t = team(tid), ct = cteam(tid); if (!t) return '';
  const nb = ct?.players ?? null, mine = myTeamIds().includes(tid);
  let h = `<div class="card lift tview"><div class="kick">${esc([t.category !== t.name ? t.category : '', t.gender].filter(Boolean).join(' · ') || 'Équipe')}</div><b class="tvname">${esc(t.name)}</b>
    <div class="tvnums">${nb != null ? `<div><b>${nb}</b><span>joueur${nb > 1 ? 's' : ''}</span></div>` : ''}<div><b>${upcomingOf(tid, ['Match', 'Plateau', 'Tournoi']).length}</b><span>match${upcomingOf(tid, ['Match', 'Plateau', 'Tournoi']).length > 1 ? 's' : ''} à venir</span></div></div>
    ${ct?.coach ? `<div class="det">Coach : ${esc(ct.coach)}</div>` : ''}${t.slots ? `<div class="det">${icon('cal', 16)} ${esc(t.slots)}</div>` : ''}</div>`;
  // ce qui n'est pas public : mon prochain rendez-vous avec cette équipe
  if (mine) {
    const nx = upcomingOf(tid, ['Entraînement', 'Match', 'Plateau', 'Tournoi', 'Événement'])[0];
    h += `<div class="sec"><h2>Prochain rendez-vous</h2><button data-act="tab" data-i="1">Tout l’agenda</button></div>${nx && hooks.evCard ? hooks.evCard(nx, { answer: true }) : '<p class="empty">Aucun rendez-vous prévu.</p>'}`;
  }
  const ms = upcomingOf(tid, ['Match', 'Plateau', 'Tournoi']).slice(0, 4);
  h += `<div class="sec"><h2>Calendrier des matchs</h2></div><div class="card"><div class="list">${ms.length ? ms.map((e) => `<div class="row static"><span class="g">${esc(e.opponents ? 'Contre ' + e.opponents : e.type)}<small>${esc(when(e.starts_at))} · ${e.at_home === false ? 'à l’extérieur' : 'à domicile'}</small></span></div>`).join('') : '<p class="empty">Pas de match prévu pour l’instant.</p>'}</div><p class="note" style="margin:0">Classement : bientôt, avec le lien avec la fédération.</p></div>`;
  if (hooks.teamSeasonStats) h += hooks.teamSeasonStats(tid);
  const base = vitBase();
  h += base ? vitBtn(base + '#e=' + tid, 'Voir la page de l’équipe') : '';
  return h;
};

// ---------- onglet Club : vue simplifiée de la vitrine du club ----------
hooks.clubView = () => {
  const c = club(); if (!c) return '';
  const teams = (S.cteams || []).filter((t) => t.state === 'Visible' || isBoard());
  const players = teams.reduce((n, t) => n + (+t.players || 0), 0), gyms = (S.gyms || []).length;
  let h = `<div class="card lift tview"><div class="row static" style="gap:12px">${crest(c, 56)}<span class="g"><b class="tvname">${esc(c.name)}</b><small>${esc([c.sport === 'Volley-ball' ? 'Volley' : 'Basket', c.city || ''].filter(Boolean).join(' · '))} · saison ${esc(SEASON)}</small></span></div>
    <div class="tvnums"><div><b>${teams.length}</b><span>équipe${teams.length > 1 ? 's' : ''}</span></div><div><b>${players}</b><span>joueur${players > 1 ? 's' : ''}</span></div>${gyms ? `<div><b>${gyms}</b><span>gymnase${gyms > 1 ? 's' : ''}</span></div>` : ''}</div></div>`;
  h += `<div class="sec"><h2>Nos équipes</h2><span class="det">${teams.length}</span></div><div class="card"><div class="list">${teams.length ? teams.map((t) => `<button class="row" data-act="clubteam" data-id="${t.id}"><span class="g">${esc(t.name)}<small>${esc([t.players != null ? plural(+t.players, 'joueur') : '', myTeamIds().includes(t.id) ? 'mon équipe' : follows(t.id) ? 'suivie' : ''].filter(Boolean).join(' · '))}</small></span><span class="chev"></span></button>`).join('') : '<p class="empty">Aucune équipe.</p>'}</div></div>`;
  return h;
};
// Une équipe touchée dans le Club : l'onglet Équipe sur cette équipe si elle est à moi (ou suivie), sinon sa vue simple
ACTIONS.clubteam = (el, d) => {
  if (myTeamIds().includes(d.id) || follows(d.id)) { S.teamSel = d.id; S.view = null; S.tab = 3; render(); return; }
  S.view = { type: 'team', id: d.id }; render();
};
hooks.clubVitBtn = () => vitBtn(vitBase(), 'Voir la vitrine du club');
