// mypocketclub · bêta 1.9.0 · n° 311, 312, 313 : vitrine publique d'un club (mypocketclub.fr/nom-du-club, ou vitrine.html?c=nom-du-club).
// Page légère, hors de l'application : elle lit vitrine_public (seulement ce que le club montre : jamais un nom de joueur,
// jamais une coordonnée) ; les deux formulaires passent par la fonction Edge « vitrine-demande » (Turnstile).
// Le président et le responsable vitrine connectés (même session que l'application) ont « Éditer la page » :
// ↑ ↓ et un œil sur chaque bloc, un œil sur les créneaux de chaque équipe, « On recrute » / « Complet ».
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_KEY, TURNSTILE_SITEKEY } from '../config.js';
import { ficheSport, enLieu } from './sports.js';

// même rangement de la session que l'application (js/core.js) : la personne connectée dans l'application l'est ici
const area = () => { try { return localStorage.getItem('pc_remember') !== '0' ? localStorage : sessionStorage; } catch { return null; } };
const mem = {};
const storage = {
  getItem: (k) => { try { return area()?.getItem(k) ?? localStorage.getItem(k) ?? sessionStorage.getItem(k) ?? mem[k] ?? null; } catch { return mem[k] ?? null; } },
  setItem: (k, v) => { mem[k] = v; try { area().setItem(k, v); } catch { /* navigation privée */ } },
  removeItem: (k) => { delete mem[k]; try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch { /* */ } },
};
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storage } });

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SLUG = /^[a-z0-9][a-z0-9-]{2,39}$/;
const APP = document.baseURI; // racine de l'application (base posée par la page)
const arr = (x) => (Array.isArray(x) ? x : []);
const txt = (x) => (typeof x === 'string' ? x.trim() : '');

// ---------- blocs ----------
import { BLOCKS, orderOf, sameAsDefault } from './vitrine_blocs.js';
import { makeRender } from './vitrine_render.js';
const LABEL = Object.fromEntries(BLOCKS);
const G = (s) => enLieu(s, V.d?.club?.sport); // n° 373

// Cotisation : prise équipe par équipe dans les tarifs du trésorier (Club › Tarifs, jamais saisie dans la vitrine).
// Tarif particulier de l'équipe, sinon celui de sa catégorie ; équipes au même prix regroupées ; sans tarif, pas de ligne.
const lum = (hex) => { const n = parseInt(String(hex || '#2F5BFF').slice(1), 16), f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
function ecu(c, size, bg) {
  const h = Math.round(size * 1.14), clip = 'clip-path:polygon(0 0,100% 0,100% 62%,50% 100%,0 62%)', m = c.crest_outline || 'auto', base = c.crest_bg || '#FFFFFF';
  const o = m === 'aucun' ? null : m === 'noir' ? '#11162E' : m === 'blanc' ? '#FFFFFF' : lum(bg) < 0.35 || lum(base) < 0.35 ? '#FFFFFF' : '#11162E';
  const inner = `<span style="display:flex;align-items:center;justify-content:center;width:${size}px;height:${h}px;background:${esc(base)};${clip}"><img src="${esc(c.logo)}" alt="Blason du club" style="width:78%;height:66%;object-fit:contain;margin-top:-10%"></span>`;
  return `<span class="vecu" style="flex:none;display:flex;align-items:center;justify-content:center;${o ? `width:${size + 6}px;height:${h + 7}px;background:${o};${clip}` : ''}">${inner}</span>`;
}
const V = { d: null, slug: '', ed: false, draft: null, open: 'fees', form: null, busy: false, captcha: null };

// bêta 2.9.19 · n° 377 (Gaël, 25 décembre 2026) : « Rejoindre le club sur mypocketclub », sans compte comme avec un compte d'un autre club ;
// caché pour un membre du club ; demande déjà faite : on le dit. Le lien ouvre la demande avec le club déjà choisi (js/b192.js, captureJoin).
const joinBtn = (cls = 'contour') => (V.me === 'membre' || !V.d?.club?.id ? '' : V.me === 'attente' ? '<span class="btn contour joinwait">Ta demande est en cours</span>'
  : `<a class="btn ${cls}" data-join="1" href="${esc(APP)}#rejoindre=${esc(V.d.club.id)}">Rejoindre le club sur mypocketclub</a>`);
async function myState() {
  if (!V.d.logged) return '';
  try {
    const { data: s } = await sb.auth.getSession(), uid = s?.session?.user?.id; if (!uid) return '';
    const { data } = await sb.from('memberships').select('status').eq('club_id', V.d.club.id).eq('user_id', uid);
    const l = arr(data).map((m) => m.status); return l.includes('active') ? 'membre' : l.includes('pending') ? 'attente' : '';
  } catch { return ''; }
}
function slugOf() {
  const q = new URLSearchParams(location.search).get('c');
  if (q) return q.trim().toLowerCase();
  const segs = location.pathname.split('/').filter(Boolean);
  const last = decodeURIComponent(segs[segs.length - 1] || '').toLowerCase();
  return last.replace(/\.html$/, '');
}

function toast(m) { const t = $('#vtoast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 4000); }

// couleur du texte posée sur la couleur du club (contraste)
function inkOn(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return '#FFFFFF';
  const n = parseInt(m[1], 16), c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const L = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return (1.05) / (L + 0.05) >= 4.5 ? '#FFFFFF' : '#11162E';
}

// ---------- bêta 1.11.0 (Gaël, 1er décembre, claude/75 partie E) : page d'une équipe = la vitrine filtrée sur cette équipe ----------
// la page a une balise <base> : un lien « #… » seul partirait vers l'accueil ; on garde l'adresse de la vitrine
const here = (h) => location.pathname + location.search + h;
const { eur, feeRows, ic, planning, teamsBlock, when, body, blocks, teamMatches, teamBlocks, evOf, eventBlocks, evWhen, upEvents } = makeRender(V, { here, app: APP, join: (cls) => joinBtn(cls) }); // bêta 1.11.0 : blocs partagés (js/vitrine_render.js) ; 2.3.0 : rendez-vous publics
// bêta 2.3.0 · n° 345 : fiche d'un rendez-vous rendu public (#ev=…), l'adresse partagée sur les réseaux
const curEvent = () => { const m = /^#ev=([0-9a-f-]{36})$/i.exec(location.hash || ''); return m && V.d ? evOf(V.d, m[1]) : null; };
// les affiches : liens signés lus sans compte (la base ne les ouvre que pour un rendez-vous public à venir)
async function loadEvImages() {
  const paths = arr(V.d?.events).map((e) => e.image).filter(Boolean); if (!paths.length) return;
  try { const r = await sb.storage.from('event-images').createSignedUrls(paths, 3600); V.d.evimg = Object.fromEntries(arr(r.data).filter((x) => x.signedUrl).map((x) => [x.path, x.signedUrl])); } catch (e) { return; }
  if (!V.ed && !V.form) { const y = scrollY; page(); scrollTo(0, y); }
}
const evShareText = (e) => [e.title, evWhen(e), String(e.place || '').split(',')[0].trim()].filter(Boolean).join(' · ');
const curTeam = () => { const m = /^#e=([0-9a-f-]{36})$/i.exec(location.hash || ''); return m && V.d ? arr(V.d.teams).find((t) => t.id === m[1]) || null : null; };
addEventListener('hashchange', () => { if (V.d) { V.form = null; page(); scrollTo(0, 0); } });

function page() {
  const d = V.d, c = d.club, txtc = inkOn(c.color1);
  document.documentElement.style.setProperty('--club', c.color1);
  document.documentElement.style.setProperty('--club-txt', txtc);
  document.title = c.name + ' · mypocketclub';
  $('meta[name=theme-color]')?.setAttribute('content', c.color1);
  const F = ficheSport(c.sport); // n° 368
  const ball = `img/ballon-${F.ballon || 'mypocketclub-etoile'}.svg`;
  // Blason du club dans son écusson, comme dans l'appli et sur la convocation (même forme, même fond, même contour) ; sans logo : ballon mpc
  const crest = c.logo ? ecu(c, 76, c.color1) : `<div class="vblason"><img src="${ball}" alt=""></div>`;
  const n = d.counts || {}, cc = d.content || {};
  const url = (location.host + location.pathname).replace(/\/$/, '');
  const lead = txt(cc.lead) || `Le ${F.mot} pour tout le monde${c.city ? ', à ' + c.city : ''}. Viens essayer avant de t’inscrire.`;
  const sub = [F.court, c.city ? `${c.city}${c.postal_code ? ' (' + String(c.postal_code).slice(0, 2) + ')' : ''}` : ''].filter(Boolean).join(' · ');
  const edbar = V.ed ? `<div class="vedbar"><div class="wrap"><div class="t"><strong style="font-family:var(--titre)">Mode édition</strong><span> · ↑ ↓ pour l’ordre, l’œil pour cacher. L’en-tête et le bas de page restent fixes.</span></div><button class="btn contour petit" data-a="cancel">Annuler</button><button class="btn jaune petit" data-a="save" ${V.busy ? 'disabled' : ''}>Enregistrer</button></div></div>` : '';
  const tm = V.ed ? null : curTeam(); // bêta 1.11.0 : page d'une équipe
  const ev = V.ed || tm ? null : curEvent(); // bêta 2.3.0 : page d'un rendez-vous public
  if (ev) document.title = ev.title + ' · ' + c.name + ' · mypocketclub';
  if (tm) document.title = tm.name + ' · ' + c.name + ' · mypocketclub';
  const tnum = tm ? { pl: +tm.players || 0, sl: arr(d.slots).filter((x) => x.team === tm.id).length, ma: teamMatches(d, tm).filter((m) => new Date(m.at) >= Date.now()).length } : null;
  const evHero = ev ? `<div class="vhero"><div class="txt"><div class="vid">${crest}<div style="font-size:15px;opacity:.9"><a href="${esc(here('#'))}" style="color:inherit">${esc(c.name)}</a><br>${esc(ev.type)} · ouvert à tous</div></div>
    <h1 class="vh1">${esc(ev.title)}</h1><p class="vlead">${esc([evWhen(ev), String(ev.place || '').split(',')[0].trim()].filter(Boolean).join(' · '))}</p><div class="vbtns">${ev.place ? `<a class="btn jaune" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(ev.place)}" target="_blank" rel="noopener">Itinéraire</a>` : ''}<a class="btn contour" href="${esc(here('#'))}">${ic('left', 18)}Tout le club</a></div></div></div>` : null;
  const hero = tm ? `<div class="vhero"><div class="txt"><div class="vid">${crest}<div style="font-size:15px;opacity:.9"><a href="${esc(here('#'))}" style="color:inherit">${esc(c.name)}</a><br>${esc(sub)}</div></div>
    <h1 class="vh1">${esc(tm.name)}</h1><p class="vlead">${esc([tm.category && tm.category !== tm.name ? tm.category : '', tm.status === 'complet' ? 'Équipe complète' : 'L’équipe recrute'].filter(Boolean).join(' · '))}</p><div class="vbtns">${tm.status === 'complet' ? '' : `<button class="btn jaune" data-a="form" data-k="essai" data-t="${tm.id}">Venir faire un essai</button>`}<a class="btn contour" href="${esc(here('#'))}">${ic('left', 18)}Tout le club</a></div></div>
    <div class="vnums"><div class="vnum"><b>${tnum.pl}</b><span>joueur${tnum.pl > 1 ? 's' : ''}</span></div><div class="vnum"><b>${tm.slots_hidden ? '–' : tnum.sl}</b><span>entraînement${tnum.sl > 1 ? 's' : ''} par semaine</span></div><div class="vnum"><b>${tnum.ma}</b><span>match${tnum.ma > 1 ? 's' : ''} à venir</span></div></div></div>` : null;
  const pre = !d.enabled ? '<div class="preview">Aperçu : la vitrine n’est pas encore activée, seuls le président et le responsable la voient.</div>' : '';
  $('#vit').innerHTML = `${edbar}${pre}<header class="vhd ${txtc === '#11162E' ? 'ink' : ''}"><div class="wrap"><div class="vtop"><a class="vmpc" href="${esc(APP)}" aria-label="my pocket club : accueil"><span class="wm" aria-hidden="true"><span class="my">my</span><span class="pocket">p<img class="ball" src="${ball}" alt="">cket</span><span class="club">club</span></span></a><span class="url">${esc(url)}</span>${d.can_edit && !V.ed ? '<button class="btn contour petit" data-a="edit" style="min-height:40px">Éditer la page</button>' : ''}${d.logged ? `<a href="${esc(APP)}">Ouvrir mypocketclub</a>` : `<a href="${esc(APP)}">Se connecter</a><a class="plein" href="${esc(APP)}#rejoindre=${esc(c.id)}">S’inscrire</a>`}</div>
    ${evHero || hero || `<div class="vhero"><div class="txt"><div class="vid">${crest}<div style="font-size:15px;opacity:.9">${esc(sub)}${txt(cc.founded) ? `<br>Club fondé en ${esc(txt(cc.founded))}` : ''}</div></div>
    <h1 class="vh1">${esc(c.name)}</h1><p class="vlead">${esc(lead)}</p><div class="vbtns"><button class="btn jaune" data-a="form" data-k="essai">Venir faire un essai</button><button class="btn contour" data-a="form" data-k="ecrire">Écrire au club</button>${joinBtn()}</div></div>
    <div class="vnums"><div class="vnum"><b>${+n.teams || 0}</b><span>équipe${+n.teams > 1 ? 's' : ''}</span></div><div class="vnum"><b>${+n.players || 0}</b><span>licencié${+n.players > 1 ? 's' : ''}</span></div><div class="vnum"><b>${+n.gyms || 0}</b><span>${G('gymnase')}${+n.gyms > 1 ? 's' : ''}</span></div></div></div>`}</div></header>
    <main class="wrap vmain">${ev ? eventBlocks(d, ev) : tm ? teamBlocks(d, tm) : blocks(d)}</main>
    <footer class="vft"><div class="wrap"><div class="by">Propulsé par <a href="https://mypocketclub.fr" aria-label="my pocket club" class="wm" style="color:#FFFFFF"><span class="my">my</span>p<img src="img/ballon-mypocketclub-etoile.svg" alt="">cket<span class="cl">club</span></a></div><a href="https://mypocketclub.fr">Teste gratuitement pour ton club</a><small><a href="${esc(APP)}" style="color:#A9AFC9;font-weight:400">Vos données · Mentions légales</a></small></div></footer>
    ${V.form ? formHtml() : ''}`;
  if (V.form) mountCaptcha();
}

// ---------- formulaires ----------
function formHtml() {
  const f = V.form, d = V.d, essai = f.k === 'essai', y = new Date().getFullYear();
  const teams = arr(d.teams), open = teams.filter((t) => t.status !== 'complet'), list = open.length ? open : teams;
  if (f.done) return `<div class="vmodal" role="dialog" aria-modal="true" aria-labelledby="vft"><div class="vform"><div class="fh"><button class="x" data-a="close" aria-label="Fermer">${ic('x')}</button><strong>${esc(d.club.name)}</strong></div><div class="fb ok"><h2 id="vft">Merci !</h2><p class="doux" style="margin:0">${essai ? 'Ta demande d’essai est arrivée au club. Il te répond vite.' : 'Ton message est arrivé au club. Il te répond vite.'}</p><button class="btn bleu" data-a="close">Fermer</button></div></div></div>`;
  return `<div class="vmodal" role="dialog" aria-modal="true" aria-labelledby="vft"><form class="vform" id="vf"><div class="fh"><button type="button" class="x" data-a="close" aria-label="Fermer">${ic('x')}</button><strong>${esc(d.club.name)}</strong></div><div class="fb">
    <div><h2 id="vft">${essai ? 'Venir faire un essai' : 'Écrire au club'}</h2><p class="doux" style="margin:0;font-size:15px">${essai ? 'Quelques séances pour découvrir le club. Le nom de l’enfant n’est pas demandé ici.' : 'Une question, une envie d’aider ou de devenir partenaire ? Écris-nous.'}</p></div>
    ${essai ? `<div><label class="lab" for="vteam">Pour quelle équipe ?</label><select id="vteam" name="team"><option value="">Je ne sais pas</option>${list.map((t) => `<option value="${t.id}" ${f.t === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>${open.length && open.length < teams.length ? '<div class="doux" style="font-size:13px;margin-top:6px">Seules les équipes qui recrutent sont proposées.</div>' : ''}</div>
      <div><label class="lab" for="vbirth">Année de naissance du joueur ou de la joueuse</label><select id="vbirth" name="birth"><option value="">Choisir…</option>${Array.from({ length: y - 1949 - 3 }, (_, i) => y - 3 - i).map((a) => `<option>${a}</option>`).join('')}</select></div>` : ''}
    <div><label class="lab" for="vname">Ton prénom et ton nom</label><input id="vname" name="name" type="text" maxlength="80" autocomplete="name" required placeholder="Ex. Camille Dupont"></div>
    <div><label class="lab" for="vcontact">${essai ? 'Téléphone ou e-mail' : 'Ton e-mail ou ton téléphone'}</label><input id="vcontact" name="contact" type="text" spellcheck="false" autocapitalize="off" maxlength="120" autocomplete="email" required placeholder="Pour que le club te réponde"></div>
    ${essai ? '' : `<div><label class="lab" for="vsubj">C’est à propos de…</label><select id="vsubj" name="subject">${['Une question', 'Aider le club', 'Devenir partenaire', 'Autre chose'].map((s) => `<option ${f.s === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>`}
    <div><label class="lab" for="vmsg">${essai ? 'Un mot pour le club (facultatif)' : 'Ton message'}</label><textarea id="vmsg" name="message" maxlength="1000" ${essai ? '' : 'required'} placeholder="${essai ? 'Ex. il a déjà joué deux ans dans un autre club' : 'Écris ton message ici'}"></textarea></div>
    <label class="chk"><input type="checkbox" name="consent" required><span>J’accepte que le club me recontacte. Ma demande est gardée 3 mois. <a href="${esc(APP)}" target="_blank" rel="noopener">Vos données</a></span></label>
    ${TURNSTILE_SITEKEY ? '<div id="ts" class="ts"></div>' : ''}
    <button class="btn jaune" type="submit" ${V.busy ? 'disabled' : ''}>${V.busy ? 'Envoi…' : essai ? 'Envoyer ma demande d’essai' : 'Envoyer mon message'}</button>
    <div class="info">${ic('info', 18)}<span>${essai ? 'Ta demande arrive au club, dans mypocketclub et par e-mail. Aucune coordonnée du club n’est affichée.' : 'Ton message arrive au club, dans mypocketclub et par e-mail.'}</span></div>
  </div></form></div>`;
}
let tsW = null;
async function mountCaptcha() {
  const box = document.getElementById('ts'); if (!TURNSTILE_SITEKEY || !box || box.dataset.on) return;
  box.dataset.on = '1';
  if (!window.turnstile) await new Promise((ok) => { const sc = document.createElement('script'); sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; sc.async = true; sc.onload = ok; sc.onerror = ok; document.head.appendChild(sc); });
  if (!window.turnstile || !document.body.contains(box)) return;
  V.captcha = null;
  tsW = window.turnstile.render(box, { sitekey: TURNSTILE_SITEKEY, language: 'fr', appearance: 'interaction-only', callback: (t) => { V.captcha = t; }, 'expired-callback': () => { V.captcha = null; } });
}
async function send(fd) {
  if (TURNSTILE_SITEKEY && !V.captcha) { // bêta 2.9.19 · n° 375 : on attend l'anti-robot (20 s au plus), puis la demande part toute seule
    const b = $('#vf [type=submit]'), label = b?.textContent; if (b) { b.disabled = true; b.textContent = 'Vérification…'; }
    mountCaptcha(); const end = Date.now() + 20000; while (!V.captcha && Date.now() < end) await new Promise((ok) => setTimeout(ok, 150));
    if (b) { b.disabled = false; b.textContent = label; }
    if (!V.captcha) return toast('La vérification anti-robot n’est pas finie. Si une case s’affiche au-dessus du bouton, coche-la, puis réessaie.');
  }
  const tok = V.captcha; V.busy = true;
  const keep = Object.fromEntries(fd); page(); refill(keep);
  try {
    const { data, error } = await sb.functions.invoke('vitrine-demande', { body: { slug: V.slug, kind: V.form.k, team: keep.team || null, birth: keep.birth ? +keep.birth : null, name: keep.name, contact: keep.contact, subject: keep.subject || '', message: keep.message || '', consent: !!keep.consent, captcha: tok } });
    let why = ''; if (error) { try { why = (await error.context?.json?.())?.erreur || ''; } catch { why = ''; } }
    if (error || !data?.envoye) { toast(why || 'Demande pas envoyée : réessaie plus tard.'); V.busy = false; V.captcha = null; try { if (tsW !== null) window.turnstile.reset(tsW); } catch { /* */ } page(); refill(keep); return; }
    V.form.done = true;
  } catch { toast('Demande pas envoyée : réessaie plus tard.'); }
  V.busy = false; V.captcha = null; page();
}
function refill(v) { const f = $('#vf'); if (!f) return; Object.entries(v).forEach(([k, x]) => { const el = f.elements[k]; if (!el) return; if (el.type === 'checkbox') el.checked = !!x; else el.value = x; }); }

// ---------- édition ----------
function startEdit() {
  const d = V.d;
  V.draft = { order: orderOf(d.layout, upEvents(d).length > 0), hidden:   // bêta 2.9.0 · n° 352 : le mode édition montre l'ordre réellement affiché
    arr(d.layout?.hidden).filter((k) => LABEL[k]), slots_hidden: arr(d.teams).filter((t) => t.slots_hidden).map((t) => t.id),
    team_status: Object.fromEntries(arr(d.teams).map((t) => [t.id, t.status === 'complet' ? 'complet' : 'recrute'])) };
  V.ed = true; page(); scrollTo(0, 0);
}
async function save() {
  V.busy = true; page();
  const d = V.d, ts = Object.fromEntries(Object.entries(V.draft.team_status).filter(([, v]) => v === 'complet'));
  const { error } = await sb.rpc('vitrine_save', { p_club: d.club.id, p_patch: { layout: { order: sameAsDefault(V.draft.order, upEvents(d).length > 0) ? [] : V.draft.order, hidden: V.draft.hidden },   /* bêta 2.9.0 · n° 352 : un ordre resté par défaut n'est pas enregistré comme « rangé à la main » */ slots_hidden: V.draft.slots_hidden, team_status: ts } });
  V.busy = false;
  if (error) { toast(error.message || 'Pas enregistré : réessaie.'); page(); return; }
  V.ed = false; toast('Vitrine enregistrée.'); await load();
}

// ---------- actions ----------
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, k = b.dataset.k, id = b.dataset.id;
  if (a === 'form') { V.form = { k, s: b.dataset.s || '', t: b.dataset.t || '' }; V.captcha = null; tsW = null; page(); setTimeout(() => $('#vf select, #vf input')?.focus(), 30); return; }
  if (a === 'close') { V.form = null; page(); return; }
  if (a === 'evshare') { const ev = evOf(V.d, id); if (!ev) return; const url = location.origin + here('#ev=' + ev.id);
    if (navigator.share) { navigator.share({ title: ev.title, text: evShareText(ev), url }).catch(() => {}); return; }
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => toast('Lien copié : colle-le dans ta publication ou ton message.'), () => window.prompt('Copie ce lien :', url)); return; }
  if (a === 'acc') { V.open = V.open === id ? null : id; page(); return; }
  if (a === 'edit') { startEdit(); return; }
  if (a === 'cancel') { V.ed = false; V.draft = null; page(); return; }
  if (a === 'save') { save(); return; }
  if (!V.ed) return;
  const o = V.draft.order, i = o.indexOf(k);
  if (a === 'up' && i > 0) { [o[i - 1], o[i]] = [o[i], o[i - 1]]; }
  else if (a === 'down' && i >= 0 && i < o.length - 1) { [o[i + 1], o[i]] = [o[i], o[i + 1]]; }
  else if (a === 'eye') { const h = V.draft.hidden; V.draft.hidden = h.includes(k) ? h.filter((x) => x !== k) : [...h, k]; }
  else if (a === 'slots') { const s = V.draft.slots_hidden; V.draft.slots_hidden = s.includes(id) ? s.filter((x) => x !== id) : [...s, id]; }
  else if (a === 'status') { V.draft.team_status[id] = V.draft.team_status[id] === 'complet' ? 'recrute' : 'complet'; }
  else return;
  const y = scrollY; page(); scrollTo(0, y);
  document.querySelector(`[data-b="${k}"] [data-a="${a}"]`)?.focus();
});
document.addEventListener('submit', (e) => { if (e.target.id !== 'vf') return; e.preventDefault(); send(new FormData(e.target)); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && V.form) { V.form = null; page(); } });
let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (V.d && !V.form) page(); }, 200); });

function notFound() {
  document.title = 'Hors-jeu ! · mypocketclub';
  $('#vit').innerHTML = `<div class="v404"><h1>4<img src="img/ballon-mypocketclub-etoile.svg" alt="0">4</h1><b style="font-family:var(--titre);font-size:28px">Hors-jeu !</b><p>Cette page n’existe pas, ou la vitrine de ce club n’est pas ouverte.</p><a class="btn jaune" href="${esc(APP)}">Retour à l’accueil</a><p style="font-size:14px">Une question ? <a href="mailto:contact@mypocketclub.fr" style="color:#FFC93C">contact@mypocketclub.fr</a></p></div>`;
}
async function load() {
  V.slug = slugOf();
  if (!SLUG.test(V.slug)) return notFound();
  const { data, error } = await sb.rpc('vitrine_public', { p_slug: V.slug });
  if (error || !data) return notFound();
  V.d = data; V.me = data.can_edit ? 'membre' : await myState();
  loadEvImages();
  if (new URLSearchParams(location.search).get('edit') === '1' && data.can_edit && !V.ed) { startEdit(); return; }
  page();
}
load();
