// mypocketclub · bêta 1.11.0 (Gaël, 1er décembre 2026, 19 h 23 à 19 h 47 ; chantier claude/75, partie E) : une seule place pour chaque chose.
//   Rôles « Mon profil » (je suis joueur) et « Mes enfants » (je suis parent de joueur) : la fiche se lit et se remplit là.
//   Qui n'a que ces rôles : un bouton distinctif à côté de Mon compte (pas les quatre carrés). Le supporteur n'a pas ce bouton.
//   Onglet Équipe = vue simplifiée de la page de l'équipe de la vitrine (+ ce qui n'est pas public), avec un bouton vers la page complète.
//   Onglet Club = vue simplifiée de la vitrine du club (+ code, contacts), avec un bouton vers la vitrine.
import { S, sb, esc, hooks, render, ACTIONS, ficheSport, club, team, teamName, plural, mySelf, myKids, myTeamIds, follows, evTeams, coachOf, isBoard, SEASON, G } from './core.js';
import { icon } from './ui.js';
import { makeRender } from './vitrine_render.js';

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
  if (k === 'moi') { const p = mySelf()[0]; return { title: 'Mon profil', body: p && page ? page(p.id, true) : '<p class="empty">Pas de fiche joueur à ton nom.</p>' }; }
  const ks = myKids(); if (!ks.length) return { title: 'Mes enfants', body: '<p class="empty">Aucune fiche d’enfant reliée à ton compte.</p>' };
  if (!ks.some((p) => p.id === S.kidSel)) S.kidSel = ks[0].id;
  const chips = ks.length > 1 ? `<div class="chips">${ks.map((p) => `<button class="chip" data-act="kidsel" data-id="${p.id}" aria-pressed="${p.id === S.kidSel}">${esc(p.first_name)}${missing(p) ? ' ·  à compléter' : ''}</button>`).join('')}</div>` : '';
  return { title: ks.length > 1 ? 'Mes enfants' : esc(ks[0].first_name), body: chips + (page ? page(S.kidSel, true) : '') };
};
ACTIONS.kidsel = (el, d) => { S.kidSel = d.id; render(true); };

// ---------- la vitrine dans l'application (variante B, Gaël 20 h 17 ; 20 h 19 : « vitrine active » ne règle que la page publique) ----------
// Les onglets Club et Équipe montrent toujours la vitrine aux membres (vitrine_member), qu'elle soit publiée ou non.
// Mêmes blocs que la page publique (js/vitrine_render.js), sans son bandeau : l'en-tête de l'application suffit.
const txt = (x) => (typeof x === 'string' ? x.trim() : '');
const arr = (x) => (Array.isArray(x) ? x : []);
const VA = { ed: false, draft: null, open: 'fees' };
const R = makeRender(VA, { here: (h) => h, app: './', sport: () => club()?.sport, evImg: (p) => (hooks.evImgUrl ? hooks.evImgUrl(p) : null) }); // bêta 2.3.0 : affiches des rendez-vous publics
const vitData = () => {
  const cid = S.clubId; if (!cid) return null;
  if (S.vitInClub !== cid || (S.vitInAt && Date.now() - S.vitInAt > 5 * 60e3)) {
    S.vitInClub = cid; S.vitInAt = Date.now(); if (S.vitIn && S.vitIn.club?.id !== cid) S.vitIn = undefined;
    sb.rpc('vitrine_member', { p_club: cid }).then(({ data, error }) => { if (S.vitInClub === cid) { S.vitIn = error || !data ? null : data; render(true); } })
      .catch(() => { if (S.vitInClub === cid) { S.vitIn = null; render(true); } });
  }
  return S.vitIn;
};
hooks.vitData = vitData; // bêta 1.12.0 : l'Accueil lit les classements dans les mêmes données
hooks.vitInReset = () => { S.vitInAt = 1; }; // après un changement de la vitrine : relue au prochain affichage
const waitCard = '<div class="card"><p class="empty">Chargement…</p></div>';
const vitBase = () => (S.vitLink ? new URL('./' + S.vitLink, location.href.split('#')[0].replace(/[^/]*$/, '')).href : '');
const vitBtn = (href, label) => (href ? `<a class="btn ghost" href="${esc(href)}" target="_blank" rel="noopener">${icon('search', 20)}${esc(label)}</a>` : '');
const upcomingOf = (tid, types) => S.events.filter((e) => !e.cancelled && evTeams(e).includes(tid) && types.includes(e.type) && new Date(e.starts_at).getTime() >= Date.now() - 2 * 3600e3).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
const sportOf = (c) => ficheSport(c.sport).court;
// ligne de chiffres sous l'en-tête (comme les chiffres du bandeau de la vitrine)
const nums = (l) => `<div class="tvnums">${l.filter(Boolean).map(([n, w]) => `<div><b>${esc(n)}</b><span>${esc(w)}</span></div>`).join('')}</div>`;
const pl = (n, w) => [n, w + (+n > 1 ? 's' : '')];

// ---------- onglet Équipe : la page de l'équipe de la vitrine ----------
hooks.teamView = (tid) => {
  const t0 = team(tid); if (!t0) return '';
  const d = vitData(), mine = myTeamIds().includes(tid);
  if (d === undefined) return waitCard;
  const t = d ? arr(d.teams).find((x) => x.id === tid) : null;
  const sl = t && d ? arr(d.slots).filter((x) => x.team === tid).length : 0, ma = t && d ? R.teamMatches(d, t).filter((m) => new Date(m.at) >= Date.now()).length : upcomingOf(tid, ['Match', 'Plateau', 'Tournoi']).length;
  const sub = [t0.category && t0.category !== t0.name ? t0.category : '', t0.gender, t ? (t.status === 'complet' ? 'Équipe complète' : 'L’équipe recrute') : '', hooks.rankOf && hooks.rankOf(tid) ? hooks.rankOf(tid) + ' de sa poule' : ''].filter(Boolean).join(' · ');
  let h = `<div class="card lift tview"><div class="kick">${esc(sub || 'Équipe')}</div><b class="tvname">${esc(t0.name)}</b>
    ${nums([t ? pl(+t.players || 0, 'joueur') : null, t ? [t.slots_hidden ? '–' : sl, 'entraînement' + (sl > 1 ? 's' : '') + ' par semaine'] : null, [ma, (ma > 1 ? 'matchs' : 'match') + ' à venir']])}</div>`;
  // ce qui n'est pas public : mon prochain rendez-vous avec cette équipe, puis les chiffres de la saison
  if (mine) {
    const nx = upcomingOf(tid, ['Entraînement', 'Match', 'Plateau', 'Tournoi', 'Événement'])[0];
    h += `<div class="sec"><h2>Prochain rendez-vous</h2><button data-act="tab" data-i="1">Tout l’agenda</button></div>${nx && hooks.evCard ? hooks.evCard(nx, { answer: true }) : '<p class="empty">Aucun rendez-vous prévu.</p>'}`;
    if (hooks.teamSeasonStats) h += hooks.teamSeasonStats(tid);
  }
  h += t && d ? `<div class="vitin">${R.teamBlocks(d, t)}</div>` : '<p class="empty">Cette équipe n’est pas sur la vitrine de la saison.</p>';
  const base = vitBase();
  return h + (base && t ? vitBtn(base + '#e=' + tid, 'Voir la page publique de l’équipe') : '');
};

// ---------- onglet Club : la vitrine du club ----------
// bêta 1.12.1 · n° 327 (Gaël, 2 décembre) : le blason et le nom ne sont plus répétés sous l'en-tête ; la carte garde le sport, la ville et les chiffres
hooks.clubView = (priv) => {
  const c = club(); if (!c) return '';
  const d = vitData();
  const n = d?.counts || {}, sub = [sportOf(c), c.city || '', txt(d?.content?.founded) ? 'fondé en ' + txt(d.content.founded) : ''].filter(Boolean).join(' · ');
  let h = `<div class="card lift tview"><small class="det">${esc(sub)}</small>
    ${d ? nums([pl(+n.teams || 0, 'équipe'), pl(+n.players || 0, 'licencié'), pl(+n.gyms || 0, G('gymnase'))]) : ''}${d && txt(d.content?.lead) ? `<p class="det" style="margin-top:10px">${esc(txt(d.content.lead))}</p>` : ''}</div>`;
  h += priv || '';
  if (d === undefined) return h + waitCard;
  if (!d) return h + '<p class="empty">La vitrine du club ne se charge pas pour l’instant.</p>';
  h += `<div class="vitin">${R.blocks(d)}</div>`;
  const base = vitBase();
  return h + (d.enabled && base ? vitBtn(base, 'Voir la page publique du club') : '');
};
// Clics dans la vitrine de l'application : « S'inscrire » (dépliant) et une équipe touchée (l'onglet Équipe sur cette équipe)
document.addEventListener('click', (e) => {
  const el = e.target.closest?.('.vitin [data-a], .vitin a.tlink, .vitin a.evcard'); if (!el) return;
  e.preventDefault();
  // bêta 2.3.0 · n° 345 : un rendez-vous public touché dans le Club ouvre sa page dans l'application
  if (el.matches('a.evcard')) { const m = /#ev=([\w-]{1,40})$/.exec(el.getAttribute('href') || ''); if (m) { if (S.events.some((x) => x.id === m[1])) { S.view = { type: 'event', id: m[1] }; render(); scrollTo(0, 0); } else if (vitBase()) window.open(vitBase() + '#ev=' + m[1], '_blank', 'noopener'); } return; }
  if (el.matches('a.tlink')) { const m = /#e=([\w-]{1,40})$/.exec(el.getAttribute('href') || ''); if (m) ACTIONS.clubteam(el, { id: m[1] }); return; }
  if (el.dataset.a === 'acc') { VA.open = VA.open === el.dataset.id ? null : el.dataset.id; render(true); }
});
// Une équipe touchée dans le Club : l'onglet Équipe sur cette équipe (la mienne, une suivie, ou un aperçu avec « Suivre »)
ACTIONS.clubteam = (el, d) => {
  if (!myTeamIds().includes(d.id) && !follows(d.id)) S.teamPeek = d.id;
  S.teamSel = d.id; S.view = null; S.tab = 3; render(); scrollTo(0, 0);
};
