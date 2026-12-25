// mypocketclub · bêta 2.1.0 (Gaël, 4 décembre 2026, 11 h 58 ; chantier claude/78)
//   n° 339 · image d'un rendez-vous (sauf entraînement) : en tête de la page, en grand ; colonne de gauche sur ordinateur ;
//            bandeau de la carte dans l'agenda ; choisie à la création ou à la modification, réduite sur l'appareil.
//   n° 340 · discussion d'un rendez-vous (case « Ouvrir une discussion », décochée par défaut ; jamais pour un entraînement
//            ni pour « Personnes choisies ») : un groupe de Messages, aussi ouvert depuis la page du rendez-vous ;
//            annonces de l'organisation (ex-« infos », 2.1.2), épinglées, publiées par ceux qui gèrent le rendez-vous (une notification chacune).
//   n° 341 · « Qui vient ? » par équipe : une ligne « Total » qui se déroule, une ligne par équipe (noms et relance au toucher).
import { fileHtml } from './pj.js'; // bêta 2.9.18 · n° 372
import { S, sb, esc, run, toast, render, refresh, hooks, ACTIONS, FORMS, CHANGES, isBoard, hasArea, name, nick, pname, coachOf, armed, isArmed,
  playersOfTeam, parentsOf, plural, fmtShort, fmtDay, hm, TEAM_TYPES, evTeams, team } from './core.js';
import { canManageEvent, respOf, isOpen, keepForm, convoked, supporterOnly } from './agenda.js';
import { icon } from './ui.js';
import { showImage } from './docview.js';

const BUCKET = 'event-images';
const NO_IMG = ['Entraînement'];
const isTeamType = (e) => evTeams(e).length && TEAM_TYPES.includes(e.type);
export const imgAllowed = (type) => !NO_IMG.includes(type);
export const chatAllowed = (type, aud) => !NO_IMG.includes(type) && aud !== 'people';
const organizer = (e) => !!e && (canManageEvent(e) || e.created_by === S.me.id || hasArea('evenements'));

// ---------- données : discussions des rendez-vous (une lecture par chargement du club) ----------
S.evchats = S.evchats || {}; S.evinfos = S.evinfos || {}; S.evmsgs = S.evmsgs || {}; S.evtrem = S.evtrem || {};
export async function loadB210() {
  if (!S.clubId) return;
  let r; try { r = await sb.rpc('event_chats', { p_club: S.clubId }); } catch (e) { r = { data: [] }; }
  S.evchats = Object.fromEntries((Array.isArray(r.data) ? r.data : []).map((x) => [x.event_id, x]));
  S.evinfos = {}; S.evmsgs = {}; S.evtrem = {};
}
hooks.loadB210 = loadB210;
const chatOf = (eid) => S.evchats[eid] || null;
const closedAt = (e) => { const end = e.all_day ? new Date(new Date(e.starts_at).setHours(24, 0, 0, 0)) : new Date(new Date(e.starts_at).getTime() + (e.duration_min || 120) * 60e3); return new Date(end.getTime() + 2 * 864e5); };
const timeClosed = (e) => !!e && closedAt(e) < new Date();
// bêta 2.1.2 · n° 342 : discussion fermée par l'organisation (lecture seule) ; la recocher ou « Rouvrir » la rouvre
const orgClosed = (e) => !!e && !!(chatOf(e.id)?.closed || S.groups?.find?.((g) => g.event_id === e.id)?.closed_at);
export const chatClosed = (e) => timeClosed(e) || orgClosed(e);
hooks.chatClosed = chatClosed;
hooks.chatClosedNote = (e) => (e && orgClosed(e) && !timeClosed(e) ? 'Discussion fermée par l’organisation : elle se lit encore, on n’y écrit plus.' : null);
hooks.groupEvent = (g) => (g?.event_id ? S.events.find((x) => x.id === g.event_id) || null : null);

// ---------- n° 339 · image ----------
S.eimg = S.eimg || {};
let pend = new Set(), tmr = 0;
export function imgUrl(path) {
  if (!path) return null;
  const c = S.eimg[path];
  if (c && c.t > Date.now()) return c.u;
  if (!pend.has(path)) {
    pend.add(path); clearTimeout(tmr);
    tmr = setTimeout(async () => {
      const paths = [...pend]; pend = new Set();
      try {
        const r = await sb.storage.from(BUCKET).createSignedUrls(paths, 3600);
        (r.data || []).forEach((x) => { if (x.signedUrl) S.eimg[x.path] = { u: x.signedUrl, t: Date.now() + 50 * 60e3 }; });
      } catch (e) { /* image non lisible : pas d'image */ }
      paths.forEach((p) => { if (!S.eimg[p]) S.eimg[p] = { u: null, t: Date.now() + 5 * 60e3 }; });
      render(true);
    }, 30);
  }
  return null;
}
// en tête de la page du rendez-vous
hooks.evHero = (e) => {
  if (!e?.image_path) return '';
  const u = imgUrl(e.image_path);
  if (!u) return '<div class="evhero wait" aria-hidden="true"></div>';
  return `<button type="button" class="evhero" data-act="evimg" data-id="${e.id}" aria-label="Voir l’image en grand"><span class="bg" style="background-image:url('${esc(u)}')"></span><img src="${esc(u)}" alt="Image du rendez-vous : ${esc(e.title)}"><span class="zoom">⤢ Voir en grand</span></button>`;
};
// bandeau de la carte dans l'agenda
hooks.evBand = (e) => {
  if (!e?.image_path) return '';
  const u = imgUrl(e.image_path);
  // bêta 2.1.1 : l'image entière, sans la couper (sa forme est gardée ; fond flou de ses couleurs sur les côtés)
  return u ? `<button type="button" class="evband" data-act="event" data-id="${e.id}" aria-label="${esc(e.title)}"><span class="bg" style="background-image:url('${esc(u)}')"></span><img src="${esc(u)}" alt=""></button>` : '<span class="evband wait" aria-hidden="true"></span>';
};
// réduite sur l'appareil : 1 600 px au plus, JPEG, moins de 1 Mo
async function shrink(file) {
  const img = await createImageBitmap(file);
  for (const [px, q] of [[1600, 0.82], [1400, 0.75], [1200, 0.7], [1000, 0.65]]) {
    const k = Math.min(1, px / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise((ok) => c.toBlob((x) => ok(x), 'image/jpeg', q));
    if (b && b.size <= 1000000) return b;
  }
  throw new Error('trop lourde');
}
const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (x) => 'abcdefghijklmnopqrstuvwxyz0123456789'[x % 36]).join('');

// ---------- formulaire : image et case « Ouvrir une discussion » ----------
hooks.evFormExtra = (f) => {
  let h = '';
  if (imgAllowed(f.type)) {
    const e0 = f.id ? S.events.find((x) => x.id === f.id) : null;
    const src = f.imgUrl || (!f.imgDel && e0?.image_path ? imgUrl(e0.image_path) : null), has = !!(f.imgUrl || (!f.imgDel && e0?.image_path));
    h += `<div class="field"><span class="lab">Image de l’événement <span class="det" style="font-weight:500">(facultatif)</span></span>
    ${has ? `<div class="evimgpick">${src ? `<img src="${esc(src)}" alt="">` : '<span class="ph" aria-hidden="true"></span>'}<div><b>${esc(f.imgName || 'Image choisie')}</b><small>Affichée en grand en haut du rendez-vous et dans l’agenda.</small><div class="btns"><label class="btn small ghost" style="cursor:pointer">Changer<input type="file" accept="image/*" data-evimg="1" hidden></label><button type="button" class="btn small ghost" data-act="evimgrm">Retirer</button></div></div></div>`
      : `<label class="btn ghost" style="cursor:pointer;align-self:flex-start">${icon('plus', 18)}Ajouter une image<input type="file" accept="image/*" data-evimg="1" hidden></label>`}
    <p class="note">Une affiche, un plan d’accès, un visuel. Pas de photo d’enfant sans l’accord de ses parents.</p></div>`;
  }
  if (!imgAllowed(f.type)) return h;
  if (f.aud === 'people') return h + '<p class="note">Pas de discussion pour des personnes choisies : il faut au moins un groupe (une équipe, tout le club, le bureau ou les coachs).</p>';
  const e0 = f.id ? S.events.find((x) => x.id === f.id) : null, c = f.id ? chatOf(f.id) : null;
  if (c && e0 && timeClosed(e0)) return h + `<p class="note">${icon('msg', 16)} Discussion fermée 2 jours après le rendez-vous : elle se lit encore dans Messages.</p>`;
  if (c) {
    // n° 342 : la case reste là ; décochée = discussion fermée (lecture seule), recochée = rouverte
    const on = f.evchat !== undefined ? f.evchat : !orgClosed(e0);
    return h + `<div class="card flat"><input type="hidden" name="evchatbox" value="1"><label class="check"><input type="checkbox" name="evchat" ${on ? 'checked' : ''}><span><b>Discussion ouverte</b><br><span class="det">${orgClosed(e0) ? 'Fermée pour l’instant : coche pour la rouvrir.' : 'Décoche pour la fermer : elle se lira encore, plus personne n’y écrira.'} Les annonces de l’organisation restent possibles.</span></span></label></div>`;
  }
  return h + `<div class="card flat"><input type="hidden" name="evchatbox" value="1"><label class="check"><input type="checkbox" name="evchat" ${f.evchat ? 'checked' : ''}><span><b>Ouvrir une discussion</b><br><span class="det">Les personnes prévenues et toi pourrez échanger (covoiturage, matériel…). Avec ou sans discussion, ceux qui gèrent ce rendez-vous publient des annonces.</span></span></label></div>`;
};
CHANGES.push(async (t) => {
  if (!t.dataset.evimg || !t.files?.[0] || !S.form) return false;
  keepForm();
  const file = t.files[0];
  let blob; try { blob = await shrink(file); } catch (er) { toast('Cette image ne se lit pas ou reste trop lourde : choisis une image JPEG ou PNG.'); return true; }
  if (S.form.imgUrl) URL.revokeObjectURL(S.form.imgUrl);
  Object.assign(S.form, { imgBlob: blob, imgUrl: URL.createObjectURL(blob), imgName: file.name.slice(0, 60), imgDel: false });
  render(true); return true;
});
// après l'enregistrement : image envoyée, ancienne image retirée, discussion ouverte si la case est cochée
hooks.evAfterSave = async (eid, f) => {
  const e = S.events.find((x) => x.id === eid); if (!e || !f) return false;
  let changed = false;
  if (imgAllowed(e.type) && f.imgBlob) {
    const path = `${e.club_id}/${e.id}/${rnd()}.jpg`;
    const up = await sb.storage.from(BUCKET).upload(path, f.imgBlob, { contentType: 'image/jpeg', cacheControl: '3600' });
    if (up?.error) toast('L’image n’est pas partie : réessaie depuis « Modifier ».');
    else if (await run(sb.from('events').update({ image_path: path }).eq('id', e.id))) {
      if (e.image_path) sb.storage.from(BUCKET).remove([e.image_path]).then(() => {}, () => {});
      e.image_path = path; changed = true; // bêta 2.9.13 · n° 361 : la nouvelle affiche, pour l'accord du rendez-vous public
    }
  } else if (f.imgDel && e.image_path) {
    if (await run(sb.from('events').update({ image_path: null }).eq('id', e.id))) { sb.storage.from(BUCKET).remove([e.image_path]).then(() => {}, () => {}); e.image_path = null; changed = true; }
  }
  const c = chatOf(e.id);
  if (f.evchat && chatAllowed(e.type, e.audience) && (!c || c.closed)) { if (await run(sb.rpc('event_chat_open', { p_event: e.id }), c ? 'Discussion rouverte.' : null)) changed = true; }
  else if (f.evchatBox && !f.evchat && c && !c.closed) { if (await run(sb.rpc('event_chat_close', { p_event: e.id }), 'Discussion fermée : elle se lit encore, plus personne n’y écrit.')) changed = true; }
  if (f.imgUrl) URL.revokeObjectURL(f.imgUrl);
  return changed;
};
hooks.evBeforeDelete = async (eid) => {
  const e = S.events.find((x) => x.id === eid);
  if (e?.image_path) { try { await sb.storage.from(BUCKET).remove([e.image_path]); } catch (er) { /* le fichier n'est plus lisible sans son rendez-vous */ } }
};

// ---------- n° 340 · infos de l'organisation et discussion, sous « Tu viens ? » ----------
function loadInfos(eid) {
  if (S.evinfos[eid] !== undefined) return S.evinfos[eid] || [];
  S.evinfos[eid] = null;
  sb.from('event_infos').select('*').eq('event_id', eid).order('created_at', { ascending: false }).then(({ data }) => { S.evinfos[eid] = data || []; render(true); }, () => { S.evinfos[eid] = []; });
  return [];
}
function loadMsgs(gid) {
  if (S.evmsgs[gid] !== undefined) return S.evmsgs[gid] || [];
  S.evmsgs[gid] = null;
  sb.from('messages').select('*').eq('group_id', gid).order('created_at', { ascending: false }).limit(3).then(({ data }) => { S.evmsgs[gid] = (data || []).reverse(); render(true); }, () => { S.evmsgs[gid] = []; });
  return [];
}
function infosBlock(e) {
  const can = organizer(e) && !e.cancelled, l = loadInfos(e.id), ed = S.evinfoEdit;
  if (!l.length && !can) return '';
  const chat = chatOf(e.id);
  return `<div class="card evinfo"><div class="sec"><h2>Annonces de l’organisation</h2>${l.length ? `<span class="det">${l.length}</span>` : ''}</div>
  ${l.map((x) => (ed === x.id && can ? `<form id="evinfoe" class="add" data-id="${x.id}"><input name="body" maxlength="500" required value="${esc(x.body)}" aria-label="Modifier l’annonce"><button class="btn main small" type="submit">Enregistrer</button></form>`
    : `<div class="it"><span class="ico" aria-hidden="true">${icon('bell', 18, '#11162E')}</span><div><p>${esc(x.body)}</p><small>${esc(x.author === S.me.id ? 'Toi' : nick(x.author))} · ${esc(fmtShort(x.created_at))}${x.updated_at && new Date(x.updated_at) - new Date(x.created_at) > 6e4 ? ' · modifiée' : ''}${can ? ` · <button type="button" class="linkbtn" data-act="evinfoed" data-id="${x.id}">Modifier</button> · <button type="button" class="linkbtn" data-act="evinform" data-id="${x.id}" data-e="${e.id}">${isArmed('evi' + x.id) ? 'Confirmer : retirer' : 'Retirer'}</button>` : ''}</small></div></div>`)).join('')}
  ${can ? `<form id="evinfof" class="add" data-id="${e.id}"><input name="body" maxlength="500" required placeholder="Ex. parking plein, passez par la porte arrière" aria-label="Nouvelle annonce"><button class="btn main small" type="submit">Publier</button></form>
  <p class="note" style="margin:0">Une annonce part en notification aux personnes prévenues ; elles la lisent ici, sans y répondre.</p>`
    : (chat && !chatClosed(e) ? '' : '<p class="note" style="margin:0">Seuls ceux qui organisent ce rendez-vous écrivent ici. Chaque annonce arrive en notification.</p>')}</div>`;
}
function chatBlock(e) {
  const c = chatOf(e.id), closed = chatClosed(e);
  if (!c) {
    if (!organizer(e) || e.cancelled || closed || !chatAllowed(e.type, e.audience)) return '';
    const arm = isArmed('evco' + e.id);
    return `<div class="card flat"><div class="kick">Discussion</div><p class="note" style="margin:0">${arm ? 'Ouvrir la discussion ? Toutes les personnes prévenues pourront y écrire, ici et dans Messages.' : 'Pas de discussion. Ouverte, elle réunit les personnes prévenues (covoiturage, matériel…) dans Messages et ici.'}</p><button class="btn small ${arm ? 'main' : 'ghost'}" data-act="evchatopen" data-id="${e.id}">${icon('msg', 18)}${arm ? 'Confirmer : ouvrir la discussion' : 'Ouvrir une discussion'}</button></div>`;
  }
  const end = closedAt(e), oc = orgClosed(e) && !timeClosed(e), org = organizer(e) && !e.cancelled && !timeClosed(e);
  const note = oc ? 'Discussion fermée par l’organisation : elle se lit encore, on n’y écrit plus.' : closed ? `Discussion fermée le ${esc(fmtDay(end))} : elle se lit encore, on n’y écrit plus.` : `Pour les personnes prévenues et l’organisation · se ferme le ${esc(fmtDay(end))}.`;
  const armC = isArmed('evcc' + e.id), armO = isArmed('evco' + e.id);
  const orgBtn = !org ? '' : oc ? `<button class="linkbtn" style="align-self:flex-start" data-act="evchatopen" data-id="${e.id}">${armO ? 'Confirmer : rouvrir la discussion' : 'Rouvrir la discussion'}</button>`
    : `<button class="linkbtn" style="align-self:flex-start" data-act="evchatclose" data-id="${e.id}">${armC ? 'Confirmer : fermer la discussion (plus personne n’y écrira)' : 'Fermer la discussion'}</button>`;
  if (!c.member) {
    return `<div class="card evchat"><div class="sec"><h2>Discussion</h2></div><p class="det" style="margin:0">${note}</p>${closed || supporterOnly() ? '' : `<button class="btn small main" data-act="evchatjoin" data-id="${e.id}">${icon('msg', 18)}Rejoindre la discussion</button>`}${orgBtn}</div>`;
  }
  const ms = loadMsgs(c.group_id), n = S.unread?.[c.group_id] || 0;
  return `<div class="card evchat"><div class="sec"><h2>Discussion</h2>${n ? `<span class="newtag">${plural(n, 'nouveau', 'nouveaux')}</span>` : ''}</div>
  <p class="det" style="margin:0">${note}</p>
  ${ms.length ? `<div class="msgs">${ms.map((m) => `<div class="bub ${m.user_id === S.me.id ? 'me' : ''}">${m.user_id === S.me.id ? '' : `<div class="who">${esc(nick(m.user_id))}</div>`}${(m.files || []).length && String(m.body).startsWith('📎 ') ? '' : `<div>${esc(String(m.body).slice(0, 300))}</div>`}${(m.files || []).map(fileHtml).join('')}<div class="when">${esc(fmtShort(m.created_at))}</div></div>`).join('')}</div>` : '<p class="empty" style="margin:0">Pas encore de message.</p>'}
  ${closed ? '' : `<form id="evchatf" class="compose" data-id="${c.group_id}" data-e="${e.id}"><input name="body" placeholder="Écris à tout le monde" autocomplete="off" maxlength="2000" aria-label="Message"><button class="btn main small" type="submit">Envoyer</button></form>`}
  <button class="linkbtn" style="align-self:flex-start" data-act="group" data-id="${c.group_id}">Voir toute la discussion</button>${orgBtn}</div>`;
}
hooks.evAfterAnswer = (e) => (e ? infosBlock(e) + chatBlock(e) : '');

FORMS.evinfof = async (v, fm) => {
  const eid = fm.dataset.id, body = (v.body || '').trim(); if (!body) return;
  if (await run(sb.from('event_infos').insert({ event_id: eid, author: S.me.id, body }), 'Annonce publiée : les personnes prévenues reçoivent une notification.')) { delete S.evinfos[eid]; render(true); }
};
FORMS.evinfoe = async (v, fm) => {
  const id = fm.dataset.id, body = (v.body || '').trim(); if (!body) return;
  const x = Object.values(S.evinfos).flat().find((i) => i && i.id === id);
  if (await run(sb.from('event_infos').update({ body }).eq('id', id), 'Annonce modifiée.')) { S.evinfoEdit = null; if (x) delete S.evinfos[x.event_id]; render(true); }
};
FORMS.evchatf = async (v, fm) => {
  const gid = fm.dataset.id, body = (v.body || '').trim(); if (!body) return;
  if (await run(sb.from('messages').insert({ group_id: gid, user_id: S.me.id, body }))) { delete S.evmsgs[gid]; render(true); }
};
Object.assign(ACTIONS, {
  evimg: (el, d) => { const e = S.events.find((x) => x.id === d.id); const u = e && imgUrl(e.image_path); if (u) showImage(u, e.title); },
  evimgrm: () => { if (!S.form) return; keepForm(); if (S.form.imgUrl) URL.revokeObjectURL(S.form.imgUrl); Object.assign(S.form, { imgBlob: null, imgUrl: null, imgName: null, imgDel: true }); render(true); },
  evinfoed: (el, d) => { S.evinfoEdit = d.id; render(true); },
  evinform: async (el, d) => {
    if (!armed('evi' + d.id)) return;
    if (await run(sb.from('event_infos').delete().eq('id', d.id), 'Annonce retirée.')) { delete S.evinfos[d.e]; render(true); }
  },
  evchatopen: async (el, d) => {
    if (!armed('evco' + d.id)) return;   // n° 342 : une confirmation avant d'ouvrir (ou de rouvrir)
    const was = chatOf(d.id);
    if (await run(sb.rpc('event_chat_open', { p_event: d.id }), was ? 'Discussion rouverte.' : 'Discussion ouverte : elle est aussi dans Messages.')) await refresh();
  },
  evchatclose: async (el, d) => {
    if (!armed('evcc' + d.id)) return;
    if (await run(sb.rpc('event_chat_close', { p_event: d.id }), 'Discussion fermée : elle se lit encore, plus personne n’y écrit.')) await refresh();
  },
  evchatjoin: async (el, d) => { const g = await run(sb.rpc('event_chat_join', { p_event: d.id }), 'Tu as rejoint la discussion.'); if (g) await refresh(); },
});

// ---------- n° 341 · « Qui vient ? » par équipe ----------
// teams d'un rendez-vous de plusieurs équipes (ou de tout le club : toutes les équipes du club)
function statTeams(e) {
  if (e.audience === 'team') return evTeams(e).length >= 2 ? evTeams(e) : [];
  if (e.audience === 'club') return S.teams.filter((t) => !t.foreign && t.state !== 'Fantôme').map((t) => t.id);
  return [];
}
function teamPeople(e, t) {
  const R = respOf(e.id);
  if (isTeamType(e)) {   // match, plateau, tournoi de plusieurs équipes : on compte des joueurs
    return playersOfTeam(t).filter((p) => convoked(e, p.id)).map((p) => {
      const own = R.all.filter((x) => x.player_id === p.id), r = own.length ? own : R.all.filter((x) => !x.player_id && p.user_id && x.user_id === p.user_id);
      return { k: 'p' + p.id, nm: pname(p), a: r.some((x) => x.answer === 'oui') ? 'oui' : r.some((x) => x.answer === 'non') ? 'non' : '' };
    });
  }
  // événement : les adultes (comptes) de l'équipe, et les enfants sans compte
  const users = new Set([...S.members.filter((m) => m.status === 'active' && m.team_id === t && m.role !== 'supporteur').map((m) => m.user_id)]);
  const kids = [];
  playersOfTeam(t).forEach((p) => { if (p.user_id) users.add(p.user_id); else kids.push(p); parentsOf(p.id).forEach((u) => users.add(u)); });
  return [...[...users].map((u) => ({ k: 'u' + u, nm: name(u), a: (R.all.find((x) => x.user_id === u && !x.player_id) || {}).answer || '' })),
    ...kids.map((p) => ({ k: 'p' + p.id, nm: pname(p), a: (R.all.find((x) => x.player_id === p.id) || {}).answer || '' }))];
}
function bar(o, n, t) { return t ? `<div class="bar"><span style="width:${(100 * o) / t}%"></span><span style="width:${(100 * n) / t}%"></span></div>` : ''; }
function chips(o, n, s, open) { return `<div class="chips"><span class="pill ok">${o} oui</span><span class="pill ko">${n} non</span>${open ? `<span class="pill">${s} sans réponse</span>` : ''}</div>`; }
const chev = (up) => `<span aria-hidden="true" class="stchev">${up ? '▴' : '▾'}</span>`;
function remindState(eid) {
  if (S.evtrem[eid] !== undefined) return S.evtrem[eid] || {};
  S.evtrem[eid] = null;
  sb.rpc('event_team_reminded', { p_event: eid }).then(({ data }) => { S.evtrem[eid] = Object.fromEntries((Array.isArray(data) ? data : []).map((x) => [x.team_id, x.at])); render(true); }, () => { S.evtrem[eid] = {}; });
  return {};
}
hooks.evStats = (e) => {
  const ts = statTeams(e); if (!ts.length) return null;
  // détail de toutes les équipes : le créateur, le bureau (dont « Événements ») et le coach de toutes les équipes ; un autre coach : sa ligne
  const full = isBoard() || e.created_by === S.me.id || hasArea('evenements') || ts.every(coachOf), mine = full ? ts : ts.filter(coachOf);
  if (!mine.length) return null;
  const R = respOf(e.id), open = isOpen(e);
  // une liste de personnes par équipe ; le total les compte une seule fois (joueur de deux équipes : Gaël, 4 décembre, 10 h 59)
  const per = new Map(ts.map((t) => [t, teamPeople(e, t)])), all = new Map();
  per.forEach((l) => l.forEach((x) => all.set(x.k, x)));
  let others = [];
  if (e.audience === 'club' && !isTeamType(e)) {
    const users = [...new Set(S.members.filter((m) => m.status === 'active' && (e.with_supporters || m.role !== 'supporteur')).map((m) => m.user_id))].filter((u) => !all.has('u' + u));
    others = users.map((u) => ({ k: 'u' + u, nm: name(u), a: (R.all.find((x) => x.user_id === u && !x.player_id) || {}).answer || '' }));
    others.forEach((x) => all.set(x.k, x));
  }
  const tl = [...all.values()], to = tl.filter((x) => x.a === 'oui').length, tn = tl.filter((x) => x.a === 'non').length, base = tl.length;
  const st = S.evst?.[e.id] || {}, up = !!st.open, guests = R.all.filter((x) => x.answer === 'oui').reduce((a, x) => a + (+x.guests || 0), 0);
  let h = `<div class="card stcard"><div class="sec"><h2>Qui vient ?</h2><span class="det">${plural(to + tn, 'réponse')} sur ${base}</span></div>
  <button class="strow total" data-act="evstot" data-id="${e.id}" aria-expanded="${up}"><span class="nm">Total · ${plural(ts.length, 'équipe')}${others.length && full ? ' et autres' : ''}</span><span class="det">${plural(base, 'personne')} ${chev(up)}</span>${bar(to, tn, base)}${chips(to, tn, base - to - tn, open)}${guests ? `<span class="det" style="grid-column:1/-1">+ ${plural(guests, 'accompagnant')} sans compte</span>` : ''}</button>`;
  if (!up) return h + `<p class="note" style="margin:0">Touche « Total » pour voir ${full ? 'chaque équipe' : 'ton équipe'}.</p></div>`;
  const future = !e.cancelled && new Date(e.starts_at) > Date.now(), rem = future && open ? remindState(e.id) : {};
  const row = (k, label, people, tid) => {
    const o = people.filter((x) => x.a === 'oui'), n = people.filter((x) => x.a === 'non'), s = people.filter((x) => !x.a), t = people.length, op = st.team === k;
    let r = `<button class="strow" data-act="evsteam" data-id="${e.id}" data-v="${esc(k)}" aria-expanded="${op}"><span class="nm">${esc(label)}</span><span class="det">${plural(t, 'personne')} ${chev(op)}</span>${bar(o.length, n.length, t)}${chips(o.length, n.length, s.length, open)}</button>`;
    if (op) {
      const list = (a) => (a.length ? a.map((x) => esc(x.nm)).join(', ') : '—');
      const last = tid && rem[tid], recent = last && Date.now() - new Date(last) < 12 * 3600e3;
      r += `<div class="stdet"><div><b>Viennent (${o.length}) :</b> ${list(o)}</div><div><b>Ne viennent pas (${n.length}) :</b> ${list(n)}</div>${open ? `<div><b>Sans réponse (${s.length}) :</b> ${list(s)}</div>` : ''}
      ${tid && future && open && s.length ? `<button class="btn small ${recent ? 'ghost' : 'main'}" data-act="evremteam" data-id="${e.id}" data-t="${tid}" ${recent ? 'disabled' : ''}>${recent ? 'Relance faite à ' + hm(new Date(last)) : `Relancer ${s.length > 1 ? 'les ' + s.length + ' sans réponse' : 'la personne sans réponse'} de ${esc(team(tid)?.name || 'l’équipe')}`}</button>` : ''}</div>`;
    }
    return r;
  };
  mine.forEach((t) => { const l = per.get(t) || []; if (l.length) h += row('t' + t, team(t)?.name || 'Équipe', l, t); });
  if (full && others.length) h += row('autres', e.with_supporters ? 'Autres (bureau, supporteurs…)' : 'Autres (bureau, coachs…)', others, null);
  return h + `<p class="note" style="margin:0">${full ? 'Un joueur de deux équipes compte une fois dans le total, et dans chacune de ses équipes.' : 'Tu vois le détail de ton équipe. Le total compte toutes les équipes invitées.'}</p></div>`;
};
Object.assign(ACTIONS, {
  evstot: (el, d) => { S.evst = S.evst || {}; const s = S.evst[d.id] = S.evst[d.id] || {}; s.open = !s.open; if (!s.open) s.team = null; render(true); },
  evsteam: (el, d) => { S.evst = S.evst || {}; const s = S.evst[d.id] = S.evst[d.id] || { open: true }; s.team = s.team === d.v ? null : d.v; render(true); },
  evremteam: async (el, d) => {
    const n = await run(sb.rpc('remind_event_team', { p_event: d.id, p_team: d.t }));
    if (n !== null) { toast(n ? plural(n, 'personne relancée', 'personnes relancées') + ' : un rappel apparaît en haut de leur Accueil.' : 'Tout le monde a déjà répondu.'); delete S.evtrem[d.id]; await refresh(); }
  },
});
