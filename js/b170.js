// mypocketclub · bêta 1.7.0 (Gaël, 23 novembre 2026) · maquettes : https://claude.ai/artifact/55iSQXMWLmzBZWSrZzpWBx
//   n° 292 : « Signaler un problème » depuis un rendez-vous (matériel ou humain), lu dans les stats ;
//   n° 295 : le coach choisit une fois pour toutes ce que la convocation montre de lui ;
//   n° 293 : joueur prêté (il joue ailleurs, licence chez nous) / joueur en prêt (il joue chez nous, licence ailleurs) ;
//   n° 78 suites : sondages partagés entre les deux clubs d'une entente, coordonnées des joueurs de l'autre club pour le coach.
// Chaque droit est vérifié par la base (supabase/beta_1_7_0.sql) ; l'écran n'est qu'un confort.
import { S, sb, esc, run, toast, render, refresh, armed, isArmed, ACTIONS, FORMS, INPUTS, CHANGES, hooks, coachTeams, canManagePlayer, pl, pname, isPresident, isVP, hasArea, evTeams, teamName, teamsLabel, playersOfTeam, plural } from './core.js';
import { icon, header } from './ui.js';
import { V310_VIEWS } from './v310.js';
import { canCallRoll } from './agenda.js';
import { micBtn } from './dictee.js';

const day = (iso) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) : '');

// ---------------------------------------------------------------------
// N° 292 · signaler un problème
// ---------------------------------------------------------------------
const canReport = (e) => !!e && !e.cancelled && (canCallRoll(e) || isPresident() || isVP() || hasArea('technique'));
// bouton dans la page du rendez-vous (agenda.js)
hooks.reportBtn = (e) => (canReport(e) ? `<button class="btn ghost repbtn" data-act="repnew" data-id="${e.id}">${icon('flag', 20)}Signaler un problème</button>` : '');
const keepRep = () => { const t = document.getElementById('repbody'), p = document.getElementById('repplayer'); if (S.rep) { if (t) S.rep.body = t.value; if (p) S.rep.player = p.value; } };
INPUTS.push((t) => { if (t.id === 'repbody' && S.rep) { S.rep.body = t.value; return true; } return false; });
function reportPage() {
  const R = S.rep, e = R && S.events.find((x) => x.id === R.eid); if (!e) return '<p class="empty">Rendez-vous introuvable.</p>';
  const pres = isPresident(), dt = !pres && hasArea('technique'), hum = R.kind === 'humain';
  const kids = [...new Map(evTeams(e).flatMap((t) => playersOfTeam(t)).map((p) => [p.id, p])).values()].sort((a, b) => (a.first_name || '').localeCompare(b.first_name || ''));
  let h = `<div class="card lift"><div class="det">${esc(e.title)} · ${esc(day(e.starts_at))}${evTeams(e).length ? ' · ' + esc(teamsLabel(evTeams(e))) : ''}</div>
  <div class="stseg repseg" role="group" aria-label="Type de problème"><button type="button" data-act="repkind" data-k="materiel" aria-pressed="${!hum}">Matériel</button><button type="button" data-act="repkind" data-k="humain" aria-pressed="${hum}">Humain</button></div>`;
  if (hum) h += `<div class="field"><label for="repplayer">Enfant concerné (liste de l’équipe)</label><select id="repplayer"><option value="">Choisir dans l’équipe</option>${kids.map((p) => `<option value="${p.id}" ${R.player === p.id ? 'selected' : ''}>${esc(p.first_name)} ${esc((p.last_name || '').slice(0, 1))}${p.last_name ? '.' : ''}</option>`).join('')}</select></div>`;
  h += `<div class="field"><label for="repbody">${hum ? 'Ce qui s’est passé' : 'Le problème'}</label><textarea id="repbody" rows="4" maxlength="2000" placeholder="${hum ? 'Décris les faits, sans jugement.' : 'Ex. : filet déchiré, ballons manquants, salle fermée'}">${esc(R.body || '')}</textarea>${micBtn('repbody', 'Dicter')}</div>`;
  if (hum) h += '<p class="note repmed">Pas d’information médicale ici (ni maladie, ni blessure, ni traitement).</p>';
  const send = pres ? '' : dt
    ? '<p class="note">L’envoi va au président.</p>'
    : `<div class="field"><span class="lab">Envoyer à</span><div class="chips"><button type="button" class="chip" data-act="repdest" data-v="dt_president" aria-pressed="${R.dest !== 'president'}">DT et président</button><button type="button" class="chip" data-act="repdest" data-v="president" aria-pressed="${R.dest === 'president'}">Président seul</button></div></div>`;
  h += send;
  h += '<div class="btns">';
  if (hum || pres) h += `<button class="btn ${pres ? 'main' : 'ghost'}" data-act="repsave">${hum ? 'Enregistrer dans les stats' : 'Enregistrer'}</button>`;
  if (!pres) h += `<button class="btn main" data-act="repsend">${icon('check', 18)}Envoyer</button>`;
  h += '</div>';
  h += `<p class="note">${pres ? 'Tu es président : rien n’est envoyé. Le signalement reste dans les stats ; à toi de décider de la suite.' : hum ? '« Enregistrer » : le signalement va dans les stats, lu seulement par le coach de l’équipe, le directeur technique, le vice-président et le président.' : 'Les destinataires reçoivent une notification (sans le texte).'}</p></div>`;
  return h;
}
V310_VIEWS.evreport = () => ({ head: header({ back: true, kicker: 'Rendez-vous', title: 'Signaler un problème' }), body: reportPage() });
async function sendReport(dest) {
  keepRep(); const R = S.rep; if (!R) return;
  if (R.kind === 'humain' && !R.player) return toast('Choisis l’enfant dans la liste de l’équipe.');
  if (!(R.body || '').trim()) return toast('Écris ce qui s’est passé.');
  const id = await run(sb.rpc('report_event', { p_event: R.eid, p_kind: R.kind, p_player: R.kind === 'humain' ? R.player : null, p_body: R.body.trim(), p_send: dest }));
  if (id) { toast(dest ? 'Signalement envoyé.' : 'Signalement enregistré dans les stats.'); S.rep = null; S.reps = null; ACTIONS.back ? ACTIONS.back() : render(); }
}
Object.assign(ACTIONS, {
  repnew: (el, d) => { S.rep = { eid: d.id, kind: 'materiel', body: '', player: '', dest: 'dt_president' }; S.view = { type: 'evreport', id: d.id }; render(); },
  repkind: (el, d) => { keepRep(); S.rep.kind = d.k; render(true); },
  repdest: (el, d) => { keepRep(); S.rep.dest = d.v; render(true); },
  repsave: () => sendReport(null),
  repsend: () => sendReport(isPresident() ? null : hasArea('technique') ? 'president' : S.rep?.dest || 'dt_president'),
});
// Liste des signalements, en bas des stats d'une équipe (coach.js) : seulement ce que la personne peut lire (vérifié par la base)
hooks.reportsBlock = (team) => {
  if (!team || !S.clubId) return '';
  if (!S.reps || S.reps.team !== team) {
    S.reps = { team, list: null };
    sb.rpc('event_reports_list', { p_club: S.clubId, p_team: team }).then(({ data }) => { if (S.reps?.team === team) { S.reps.list = data || []; render(true); } });
    return '';
  }
  const L = S.reps.list; if (!L?.length) return '';
  return `<div class="sec"><h2>Signalements</h2><span class="det">${L.length}</span></div><div class="card"><div class="list">${L.map((r) => `<div class="row static"><span class="g"><b>${r.kind === 'humain' ? 'Humain' : 'Matériel'}${r.player_name ? ' · ' + esc(r.player_name) : ''}</b> · ${esc(r.event_title)} · ${esc(day(r.event_at))}<small style="white-space:pre-line">${esc(r.body)}</small><small>${esc(r.author_name)} · ${r.sent_to === 'president' ? 'envoyé au président' : r.sent_to === 'dt_president' ? 'envoyé au DT et au président' : 'enregistré'}</small></span></div>`).join('')}</div><p class="note">Visible du coach de l’équipe, du directeur technique, du vice-président et du président.</p></div>`;
};

// ---------------------------------------------------------------------
// N° 295 · mon contact dans les convocations (Mon compte, à côté des autres coordonnées, et page « Mes équipes » du coach)
// ---------------------------------------------------------------------
hooks.coachContactCard = () => {
  if (!S.clubId || !coachTeams().length) return '';
  if (!S.cc || S.cc.club !== S.clubId) {
    S.cc = { club: S.clubId, v: null };
    sb.rpc('my_coach_contact', { p_club: S.clubId }).then(({ data }) => { if (S.cc?.club === S.clubId) { S.cc.v = data || {}; render(true); } });
    return '';
  }
  const v = S.cc.v; if (!v) return '';
  const box = (k, ic, l, val) => `<label class="check"><input type="checkbox" data-ccset="${k}" ${v[k] ? 'checked' : ''}><span>${icon(ic, 18)} <b>${l}</b>${val ? ' · ' + esc(val) : ''}</span></label>`;
  const any = v.show_phone || v.show_sms || v.show_email;
  // bêta 1.9.1 · n° 307 : refus explicite (définitif, sans relance) ; tout décocher sans refus = pas encore choisi
  if (v.refused) return `<div class="card" id="ccard" data-anchor="contactconvoc"><div class="kick">Mon contact dans les convocations</div><p style="margin:0"><b>Tu as refusé de partager tes coordonnées.</b> La convocation donne ton nom et renvoie au correspondant des rencontres. Personne ne te relance.</p>
  <div class="btns"><button type="button" class="btn small ghost" data-act="ccrefuse" data-v="0">Revenir sur mon refus</button></div></div>`;
  return `<div class="card" id="ccard" data-anchor="contactconvoc"><div class="kick">Mon contact dans les convocations</div><p class="note" style="margin:0">Rien n’est partagé tant que tu ne coches pas. Ton choix vaut pour toutes tes convocations ; tu peux le changer à tout moment.</p>
  ${box('show_phone', 'phone', 'Téléphone', S.me.phone || 'à ajouter dans « Mon profil »')}${box('show_sms', 'sms', 'SMS', S.me.phone || '')}${box('show_email', 'mail', 'E-mail', S.session?.user?.email || '')}
  <p class="note" style="margin:0">${any ? 'La convocation envoyée aux clubs reçus donne ces coordonnées à côté de ton nom.' : 'Rien de coché : ton club attend ton choix pour envoyer ses convocations. Coche une case, ou refuse.'}</p>
  ${any ? '' : '<div class="btns"><button type="button" class="btn small ghost" data-act="ccrefuse" data-v="1">Je refuse de partager mes coordonnées</button></div>'}</div>`;
};
ACTIONS.ccrefuse = async (el, d) => {
  const on = d.v === '1';
  if (await run(sb.rpc('set_coach_refuse', { p_club: S.clubId, p_on: on }), on ? 'C’est noté : la convocation renvoie au correspondant des rencontres.' : 'Refus retiré : choisis ce que tu partages.')) {
    S.cc.v = { show_phone: false, show_sms: false, show_email: false, refused: on, answered: on }; render(true);
  }
};
CHANGES.push(async (t) => {
  if (!t.dataset.ccset || !S.cc?.v) return false;
  const v = { ...S.cc.v, [t.dataset.ccset]: t.checked };
  if (await run(sb.rpc('set_coach_contact', { p_club: S.clubId, p_phone: !!v.show_phone, p_sms: !!v.show_sms, p_email: !!v.show_email }), 'Enregistré.')) {
    S.cc.v = { ...v, refused: false, answered: !!(v.show_phone || v.show_sms || v.show_email) }; render(true);
    if ((v.show_phone || v.show_sms) && !S.me.phone) toast('Ajoute ton téléphone dans « Mon profil » pour qu’il apparaisse.');
  } else t.checked = !t.checked;
  return true;
});

// ---------------------------------------------------------------------
// N° 293 · joueur prêté (il joue ailleurs, licence chez nous : nous payons) / en prêt (il joue chez nous, licence ailleurs)
// ---------------------------------------------------------------------
const loanOf = (pid) => (S.loans || []).find((l) => l.player_id === pid);
const loadLoans = () => { if (S.loansClub === S.clubId) return; S.loansClub = S.clubId; S.loans = []; sb.rpc('club_loans', { p_club: S.clubId }).then(({ data }) => { S.loans = Array.isArray(data) ? data : []; render(true); }); };
hooks.loanBlock = (p) => {
  if (!canManagePlayer(p)) return '';
  loadLoans();
  const l = loanOf(p.id);
  if (l) return `<div class="card loanc"><div class="kick">Prêt · saison ${esc(l.season)}</div><b>${l.direction === 'sortant' ? 'Prêté à ' : 'En prêt de '}${esc(l.other_name)}</b>${hooks.loanMailLine ? hooks.loanMailLine(l) : ''}<p class="note" style="margin:0">${l.direction === 'sortant' ? 'Il joue là-bas ; sa licence reste chez nous : notre club paye pour lui.' : 'Il joue chez nous ; sa licence est dans l’autre club : notre club ne paye pas pour lui.'}${l.notice === 'mpc' ? ' Le club a été prévenu dans mypocketclub.' : l.notice === 'email' ? ' mypocketclub prévient le club par e-mail (adresse publiée par le club).' : ''}</p><button class="btn small ghost" data-act="loanend" data-id="${p.id}">${isArmed('loanend' + p.id) ? 'Touche encore pour mettre fin au prêt' : 'Mettre fin au prêt'}</button></div>`;
  return `<button class="btn ghost loanbtn" data-act="loannew" data-id="${p.id}">${icon('swap', 20)}Prêt à un autre club</button>`;
};
// bêta 2.7.0 · n° 293 et 298 : prêter plusieurs joueurs d'un coup (même club, même sens) : un seul e-mail, une seule notification.
// Joueurs proposés : ceux du club que la personne gère (canManagePlayer), sans prêt en cours, sans les joueurs du club partenaire.
const loanCands = (L) => S.players.filter((x) => x.id !== L.pid && x.club_id === S.clubId && !x.from_partner && !x.deleted_at && canManagePlayer(x) && !loanOf(x.id));
function loanMore(L) {
  const all = loanCands(L), q = String(L.mq || '').trim().toLowerCase(), sel = L.more || new Set();
  if (!all.length) return '';
  const p0 = pl(L.pid), same = all.filter((x) => x.team_id && x.team_id === p0?.team_id);
  const shown = (q ? all.filter((x) => (pname(x) + ' ' + teamName(x.team_id)).toLowerCase().includes(q)) : same.length ? same : all).slice(0, 40);
  const chosen = all.filter((x) => sel.has(x.id));
  return `<details class="card flat loanmore"${sel.size || L.mopen ? ' open' : ''}><summary>${icon('plus', 18)} Prêter aussi d’autres joueurs${sel.size ? ` <span class="pill blue">${sel.size}</span>` : ''}</summary>
    <p class="note">Même club, même sens : un seul e-mail au président de l’autre club, avec le prénom et l’initiale de chaque joueur.</p>
    ${chosen.length ? `<div class="chips">${chosen.map((x) => `<button type="button" class="chip" data-act="loanmore" data-id="${x.id}" aria-pressed="true">${esc(pname(x))} ×</button>`).join('')}</div>` : ''}
    <div class="field"><label for="loanmq">Chercher un joueur${same.length && !q ? ` (sinon : ${esc(teamName(p0.team_id))})` : ''}</label><input id="loanmq" type="search" data-loanmq="1" value="${esc(L.mq || '')}" placeholder="Prénom, nom ou équipe" autocomplete="off"></div>
    <div class="list">${shown.map((x) => `<label class="check row"><input type="checkbox" data-loanmore="${x.id}" ${sel.has(x.id) ? 'checked' : ''}><span class="g">${esc(pname(x))}<small>${esc(teamName(x.team_id) || 'Sans équipe')}</small></span></label>`).join('') || '<p class="empty">Aucun joueur trouvé.</p>'}</div></details>`;
}
function loanPage() {
  const L = S.loan, p = L && pl(L.pid); if (!p) return '<p class="empty">Joueur introuvable.</p>';
  const out = L.dir === 'sortant';
  let h = `<div class="card lift"><div class="det">${esc(pname(p))} · ${esc(teamName(p.team_id) || 'Sans équipe')}</div>
  <div class="stseg repseg" role="group" aria-label="Sens du prêt"><button type="button" data-act="loandir" data-v="sortant" aria-pressed="${out}">Il part dans un autre club</button><button type="button" data-act="loandir" data-v="entrant" aria-pressed="${!out}">Il vient d’un autre club</button></div>
  <p class="note repmed">${out ? 'Il joue ailleurs, sa licence reste chez nous : notre club paye pour lui.' : 'Il joue chez nous, sa licence est dans l’autre club : notre club ne paye pas pour lui.'} Pour la saison en cours.</p>`;
  if (L.club) h += `<div class="card flat"><b>${esc(L.club.name)}</b><span class="det">${esc(L.club.city || '')} · sur mypocketclub : son président sera prévenu par notification et par e-mail</span><button class="btn small ghost" data-act="loanclr">Changer de club</button></div>`;
  else {
    h += `<div class="field"><label for="loanq">${out ? 'Club d’accueil' : 'Club d’origine'}</label><input id="loanq" type="search" data-loanq="1" value="${esc(L.q || '')}" placeholder="Nom ou ville du club" autocomplete="off"></div>`;
    if (L.res?.length) h += `<div class="list">${L.res.map((c) => `<button class="row" data-act="loanpick" data-id="${c.id}"><span class="g">${esc(c.name)}<small>${esc([c.city, c.sport].filter(Boolean).join(' · '))}</small></span><span class="chev"></span></button>`).join('')}</div>`;
    if (L.res && (L.q || '').trim().length >= 2) h += `<div class="card flat"><b>Le club n’est pas sur mypocketclub ?</b><div class="grid2"><div class="field"><label for="loann">Nom du club</label><input id="loann" value="${esc(L.name || L.q || '')}" maxlength="120"></div><div class="field"><label for="loanc">Ville</label><input id="loanc" value="${esc(L.city || '')}" maxlength="80"></div></div><div class="kick" style="margin-top:6px">Son président</div><div class="grid2"><div class="field"><label for="loanpf">Prénom</label><input id="loanpf" value="${esc(L.pf || '')}" maxlength="60" autocomplete="off"></div><div class="field"><label for="loanpl">Nom</label><input id="loanpl" value="${esc(L.pl || '')}" maxlength="60" autocomplete="off"></div></div><div class="field"><label for="loanpe">E-mail</label><input id="loanpe" type="email" value="${esc(L.pe || '')}" maxlength="160" autocomplete="off" inputmode="email" spellcheck="false" autocapitalize="off"></div><p class="note" style="margin:0">Un e-mail part au président de l’autre club dès l’enregistrement, avec le prénom et l’initiale du joueur, jamais ton nom. Son adresse sert seulement à ce prêt : elle est effacée à la fin du prêt ou de la saison.</p></div>`;
  }
  h += loanMore(L); // bêta 2.7.0 · n° 293 et 298
  const nb = 1 + (L.more ? L.more.size : 0);
  h += `<p class="note">Les règles des prêts sont à l’article « Prêts de joueurs » des <button type="button" class="btn link inl" data-act="legal" data-v="cgu">conditions d’utilisation</button> : tu déclares le prêt avec exactitude, et l’autre club en est prévenu.</p><button class="btn main" data-act="loansave">${icon('check', 18)}${nb > 1 ? `Enregistrer les ${nb} prêts` : 'Enregistrer le prêt'}</button></div>`;
  return h;
}
V310_VIEWS.loan = () => ({ head: header({ back: true, kicker: 'Fiche du joueur', title: 'Prêt à un autre club' }), body: loanPage() });
// bêta 2.7.0 : cocher un autre joueur, chercher dans la liste
CHANGES.push((t) => { if (!t.dataset.loanmore || !S.loan) return false; const s = (S.loan.more = S.loan.more || new Set()); if (t.checked) s.add(t.dataset.loanmore); else s.delete(t.dataset.loanmore); S.loan.mopen = true; render(true); return true; });
let loanMT = 0;
INPUTS.push((t) => {
  if (!t.dataset.loanmq || !S.loan) return false;
  S.loan.mq = t.value; S.loan.mopen = true; clearTimeout(loanMT);
  loanMT = setTimeout(() => { const pos = t.selectionStart; render(true); const n = document.getElementById('loanmq'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch { /* */ } } }, 250);
  return true;
});
let loanT = 0;
// bêta 1.8.0 · n° 298 : la saisie (club et président hors mypocketclub) survit aux redessins de la recherche
const LOANF = { loann: 'name', loanc: 'city', loanpf: 'pf', loanpl: 'pl', loanpe: 'pe' };
INPUTS.push((t) => { if (S.loan && LOANF[t.id]) { S.loan[LOANF[t.id]] = t.value; return true; } return false; });
INPUTS.push((t) => {
  if (t.dataset.loanq && S.loan) {
    S.loan.q = t.value; clearTimeout(loanT);
    loanT = setTimeout(async () => { const q = (S.loan?.q || '').trim(); if (q.length < 2) { S.loan.res = null; return render(true); } const { data } = await sb.rpc('public_search_clubs', { p_query: q, p_sport: null }); if (!S.loan) return; S.loan.res = (data || []).filter((c) => c.id !== S.clubId).slice(0, 8); const pos = t.selectionStart; render(true); const n = document.getElementById('loanq'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch { /* */ } } }, 300);
    return true;
  }
  return false;
});
Object.assign(ACTIONS, {
  loannew: (el, d) => { S.loan = { pid: d.id, dir: 'sortant', q: '', res: null, club: null }; S.view = { type: 'loan' }; render(); },
  loandir: (el, d) => { S.loan.dir = d.v; render(true); },
  loanpick: (el, d) => { S.loan.club = (S.loan.res || []).find((c) => c.id === d.id) || null; render(true); },
  loanclr: () => { S.loan.club = null; render(true); },
  loanmore: (el, d) => { S.loan?.more?.delete(d.id); render(true); }, // bêta 2.7.0 : retirer un joueur choisi
  loansave: async () => {
    const L = S.loan; if (!L) return;
    const val = (k) => (document.getElementById(k)?.value || '').trim();
    const name = val('loann'), city = val('loanc'), pf = val('loanpf'), plast = val('loanpl'), pe = val('loanpe');
    if (!L.club && (name.length < 2 || !city)) return toast('Choisis le club dans la liste, ou écris son nom et sa ville.');
    // bêta 1.8.0 · n° 298 : hors mypocketclub, le contact du président de l'autre club est demandé (e-mail du prêt)
    if (!L.club && (!pf || !plast)) return toast('Écris le prénom et le nom du président de l’autre club.');
    if (!L.club && !/^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/.test(pe)) return toast('Vérifie l’e-mail du président de l’autre club.');
    if (L.saving) return; L.saving = true;
    const more = [...(L.more || [])].filter((x) => loanCands(L).some((y) => y.id === x)), args = { p_dir: L.dir, p_club: L.club?.id || null, p_name: L.club ? null : name, p_city: L.club ? null : city,
      p_pfirst: L.club ? null : pf, p_plast: L.club ? null : plast, p_pemail: L.club ? null : pe };
    // bêta 2.7.0 · n° 293 et 298 : plusieurs joueurs d'un coup = un groupe, puis un seul e-mail (envoyé avec le prêt du premier joueur)
    let id = more.length ? await run(sb.rpc('set_player_loans', { p_players: [L.pid, ...more], ...args })) : await run(sb.rpc('set_player_loan', { p_player: L.pid, ...args }));
    L.saving = false;
    if (id) {
      const n = 1 + more.length;
      toast(n > 1 ? `${n} prêts enregistrés : un seul e-mail part au président de l’autre club.` : L.dir === 'sortant' ? 'Prêt enregistré : le joueur reste compté dans ton club.' : 'Prêt enregistré : le joueur n’est pas compté dans la facture de ton club.');
      const pid = L.pid; S.loan = null; S.loansClub = null; ACTIONS.back();
      if (n > 1) { const { data } = await sb.rpc('club_loans', { p_club: S.clubId }); S.loans = Array.isArray(data) ? data : []; S.loansClub = S.clubId; id = (S.loans.find((l) => l.player_id === pid) || {}).id || null; }
      if (id && hooks.loanMailSend) hooks.loanMailSend(id, true);
    }
  },
  loanend: async (el, d) => { if (!armed('loanend' + d.id)) return; if (await run(sb.rpc('end_player_loan', { p_player: d.id }), 'Prêt terminé.')) { S.loansClub = null; render(true); } },
});

export { canReport, plural, teamName, refresh, FORMS };
