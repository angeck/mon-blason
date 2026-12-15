// mypocketclub · bêta 1.9.2 « Pages d'accueil et vitrine » (Gaël, 29 novembre 2026, 18 h 48 et 18 h 53)
//   Admin › À traiter : les demandes de test reçues par mypocketclub.fr/accueil.html (fonction Edge demande-test), et « Fait ».
//   Lien « #rejoindre=<club> » (bouton « S'inscrire » de la vitrine) : le club est choisi d'avance ; sans compte, l'écran
//   « Crée ton compte » s'ouvre ; après la connexion, la demande d'adhésion s'ouvre et la personne choisit son profil.
import { S, sb, esc, hooks, run, render, store, toast, ACTIONS, FORMS } from './core.js';
import { loadPublicClub } from './auth.js';
import { icon, header, field } from './ui.js';
import { V37_TOP } from './v37.js';

const arr = (x) => (Array.isArray(x) ? x : []);
const when = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

// ---------- Admin › À traiter : demandes de test ----------
// bêta 1.9.7 · n° 321 : les demandes de test ont leur page (Admin › À traiter › « Demandes de test »), comme les demandes de clubs
// bêta 2.9.11 · n° 359 (Gaël, 9 décembre) : de la demande au club validé. La base dit où en est la personne (lien ou même adresse e-mail).
// bêta 2.9.12 · n° 359 suite (Gaël, 17 h 14) : « Préparer le lien » : prénom, nom, nom du club, sport, présidente ou président ;
// la fonction Edge « inviter-club » envoie l'e-mail aux couleurs de mypocketclub, avec un lien qui remplit tout (reste le mot de passe).
const appUrl = () => location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '');
const SPORT_OF = { Basket: 'Basket-ball', Volley: 'Volley-ball', 'Basket-ball': 'Basket-ball', 'Volley-ball': 'Volley-ball' };
const at = (iso) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).replace(':', ' h ');
const stepOf = (r) => (r.validated ? `Club « ${r.club_name} » créé et validé` : r.club_id ? `Club « ${r.club_name} » créé · présidence à valider`
  : r.used_at ? 'Lien utilisé' : r.account ? 'Compte créé · club pas encore créé' : r.sent_at ? `Lien envoyé le ${at(r.sent_at)} · pas encore de compte` : 'Pas encore de compte');
const inviteForm = (r) => {
  const sp = SPORT_OF[r.sport] || '';
  return `<form id="invf" class="card pale" data-id="${esc(r.id)}" style="margin:4px 0 8px">
  <p class="note" style="margin:0">L’e-mail part de notifications@mypocketclub.fr vers <b>${esc(r.email)}</b> ; sa réponse arrive sur ton adresse.</p>
  <div class="grid2">${field('ivf', 'Prénom', `<input id="ivf" name="first" maxlength="60" autocomplete="off" value="${esc(r.first || '')}">`)}${field('ivl', 'Nom', `<input id="ivl" name="last" maxlength="60" autocomplete="off" value="${esc(r.last || '')}">`)}</div>
  ${field('ivc', 'Nom du club', `<input id="ivc" name="club" required maxlength="80" autocomplete="off" value="${esc(r.club || '')}">`)}
  ${field('ivs', 'Sport', `<select id="ivs" name="sport" required><option value="">Choisir le sport…</option>${['Basket-ball', 'Volley-ball'].map((x) => `<option ${x === sp ? 'selected' : ''}>${x}</option>`).join('')}</select>`)}
  <fieldset class="field" style="border:0;padding:0;margin:0"><legend class="lab">Dans l’e-mail</legend><div class="chips">${[['presidente', 'Présidente'], ['president', 'Président']].map(([v, l]) => `<label class="check" style="padding:4px 12px 4px 0"><input type="radio" name="title" value="${v}" ${r.title === v ? 'checked' : ''} required><span>${l}</span></label>`).join('')}</div></fieldset>
  <div class="btns"><button class="btn main" type="submit">${icon('mail', 20)}${r.sent_at ? 'Renvoyer le lien' : 'Envoyer le lien'}</button><button class="btn ghost" type="button" data-act="invopen" data-id="">Annuler</button></div></form>`;
};
const testRow = (r) => `<div data-testreq="${esc(r.id)}" style="border-bottom:1px solid var(--pc-ligne);padding:4px 0 12px">
  <div class="row static"><span class="g">${esc(r.club)}<small>${esc(when(r.at))}${r.sport ? ' · ' + esc(r.sport) : ''}${r.role ? ' · ' + esc(r.role) : ''} · ${esc(r.email)}</small></span></div>
  <p class="note tstep" style="margin:0 0 8px">${r.club_id && !r.validated ? '<span class="pill wait">À valider</span> ' : r.sent_at && !r.club_id ? '<span class="pill blue">Lien envoyé</span> ' : ''}${esc(stepOf(r))}</p>
  ${!r.club_id && S.invOpen === r.id ? inviteForm(r) : `<div class="btns">${r.club_id && !r.validated ? `<button class="btn small main" data-act="admclub" data-id="${esc(r.club_id)}">${icon('check', 18)}Valider la présidence</button>` : ''}${!r.club_id ? `<button class="btn small ${r.sent_at ? 'ghost' : 'main'}" data-act="invopen" data-id="${esc(r.id)}">${icon('mail', 18)}${r.sent_at ? 'Renvoyer le lien' : 'Préparer le lien'}</button>` : `<a class="btn small ghost" href="mailto:${esc(r.email)}">${icon('mail', 18)}Écrire</a>`}<button class="btn small${r.validated ? ' main' : ''}" data-act="admtestdone" data-id="${esc(r.id)}">Fait</button></div>`}
</div>`;
ACTIONS.invopen = (el, d) => { S.invOpen = d.id || null; render(true); };
FORMS.invf = async (v, f) => {
  if (!v.title) return toast('Choisis « Présidente » ou « Président ».');
  if (!v.sport) return toast('Choisis le sport du club.');
  const btn = f.querySelector('[type=submit]'); if (btn) btn.disabled = true;
  try {
    const { data, error } = await sb.functions.invoke('inviter-club', { body: { id: f.dataset.id, club: v.club, sport: v.sport, title: v.title, first: v.first, last: v.last, base: appUrl() } });
    let msg = data?.erreur || '';
    if (error && !msg) { try { msg = (await error.context?.json?.())?.erreur || ''; } catch { /* corps illisible */ } msg = msg || 'Envoi impossible pour le moment.'; }
    if (msg) return toast(msg);
    toast('Lien envoyé à ' + (data?.to || 'la personne') + '.'); S.invOpen = null; S.admTest = undefined; render(true);
  } finally { if (btn) btn.disabled = false; }
};

// ---------- bêta 2.9.12 · le lien « #creer=… » : tout est rempli, il ne reste que le mot de passe ----------
const INV_KEY = 'pc_invite', INV_DAYS = 30;
export function pendingInvite() {
  try { const x = JSON.parse(store.get(INV_KEY) || 'null'); if (x && x.t && Date.now() - (x.at || 0) < INV_DAYS * 864e5) return x; } catch { /* rien */ }
  return null;
}
export const dropInvite = () => store.set(INV_KEY, '');
hooks.invite = pendingInvite;
hooks.inviteUsed = async (cid) => { const x = pendingInvite(); if (!x) return; try { await sb.rpc('club_invite_use', { p_token: x.t, p_club: cid }); } catch { /* la demande reste rapprochée par l'adresse e-mail */ } dropInvite(); };
export function captureInvite() {
  const m = /^#creer=([A-Za-z0-9_-]{20,4000})$/.exec(location.hash || ''); if (!m) return false;
  history.replaceState(null, '', location.pathname + location.search);
  let x = null;
  try { const bin = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')); x = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)))); } catch { x = null; }
  if (!x || !/^[0-9a-f]{64}$/.test(String(x.t || ''))) { toast('Ce lien est incomplet : ouvre-le de nouveau depuis l’e-mail.'); return false; }
  const clean = (s, n) => String(s || '').replace(/[<>\r\n"]/g, ' ').trim().slice(0, n);
  const inv = { t: x.t, c: clean(x.c, 80), s: ['Basket-ball', 'Volley-ball'].includes(x.s) ? x.s : '', e: clean(x.e, 160).toLowerCase(), f: clean(x.f, 60), l: clean(x.l, 60), g: x.g === 'presidente' ? 'presidente' : 'president', at: Date.now() };
  store.set(INV_KEY, JSON.stringify(inv));
  S.authEmail = inv.e; S.onb = null; S.invSkip = false; S.authMode = S.session ? S.authMode : 'signup'; S.invFresh = true; // « Crée ton compte » d'office pour cette arrivée
  // comme « S'inscrire » depuis la vitrine : sans session (lue après le chargement), l'écran « Crée ton compte » s'ouvre
  const ses = typeof sb.auth.getSession === 'function' ? sb.auth.getSession() : Promise.resolve({ data: { session: S.session } });
  ses.then(({ data }) => { if (!data?.session) { S.authMode = 'signup'; S.view = { type: 'auth' }; } render(true); }).catch(() => render(true));
  return true;
};

const testList = () => {
  const a = S.admTest; if (a === undefined) { S.admTest = null; sb.rpc('admin_test_requests').then((r) => { S.admTest = r.error ? [] : r.data || []; render(true); }); }
  if (!Array.isArray(S.admTest)) return '<p class="empty">Chargement…</p>';
  const l = S.admTest; if (!l.length) return '<p class="empty">Aucune demande de test à traiter.</p><p class="note">Les demandes faites sur la page d’accueil (« Demander un test ») arrivent ici.</p>';
  return `<section class="card"><div class="list">${l.map(testRow).join('')}</div><p class="note">« Préparer le lien » : nom du club, sport, présidente ou président, puis un e-mail aux couleurs de mypocketclub avec un lien qui remplit tout. Quand la personne a créé son club avec la même adresse, « Valider la présidence » ouvre sa fiche. « Fait » retire la demande de cette liste ; la fiche reste dans Clubs › Suivi des clubs. Demandes gardées 1 an.</p></section>`;
};
V37_TOP.admtests = () => header({ back: true, kicker: 'Administration', title: 'Demandes de test' }) + `<main class="bd adm">${S.isAdmin ? testList() : '<p class="empty">Réservé à l’administrateur.</p>'}</main>`;
hooks.adminTests = () => `<div class="sec"><h2>Demandes de test</h2></div>${testList()}`; // liste seule (tests)
ACTIONS.admtests = () => { S.admTest = undefined; S.view = { type: 'admtests' }; render(); };
ACTIONS.admtestdone = async (el, d) => { if (await run(sb.rpc('admin_test_done', { p_id: d.id }), 'Demande marquée comme faite.')) { S.admTest = undefined; render(true); } };

// ---------- « S'inscrire » depuis la vitrine ----------
export function captureJoin() {
  // bêta 2.9.16 · n° 365 : « #rejoindre=CODE » (lien « Partager l'invitation ») : le code est gardé 2 h, comme le club choisi ;
  // sans compte, « Crée ton compte » s'ouvre ; après la connexion, « Rejoindre » s'ouvre avec le code déjà vérifié.
  // Limite acceptée (Gaël) : adresse confirmée dans un autre navigateur, le code est perdu (la personne le tape).
  const k = /^#rejoindre=([A-Za-z0-9]{8})$/.exec(location.hash || '');
  if (k) {
    history.replaceState(null, '', location.pathname + location.search);
    store.set('pc_join', JSON.stringify({ code: k[1].toUpperCase(), name: 'ton club', at: Date.now() })); S.authMode = 'signup'; S.joinFresh = true;
    const ses = typeof sb.auth.getSession === 'function' ? sb.auth.getSession() : Promise.resolve({ data: { session: S.session } });
    ses.then(({ data }) => { if (!data?.session) { S.authMode = 'signup'; S.view = { type: 'auth' }; render(true); } }).catch(() => {});
    return true;
  }
  const m = /^#rejoindre=([0-9a-f-]{36})$/.exec(location.hash || ''); if (!m) return false;
  const id = m[1];
  history.replaceState(null, '', location.pathname + location.search);
  // bêta 1.9.6 · n° 319 : le club choisi est daté (gardé 2 h au plus, voir pendingJoin) et retient l'adresse de sa vitrine,
  // pour que « Retour » y ramène ; S.joinFresh n'ouvre « Crée ton compte » d'office que pour cette arrivée-là.
  store.set('pc_join', JSON.stringify({ id, name: 'ce club', at: Date.now() })); S.authMode = 'signup'; S.joinFresh = true;
  loadPublicClub(id).then(() => {
    const c = (S.pclubs || {})[id];
    if (!c) { store.set('pc_join', ''); S.joinFresh = false; render(true); return; }
    store.set('pc_join', JSON.stringify({ id: c.id, name: c.name, vit: c.vitrine || '', at: Date.now() }));
    render(true);
  }).catch(() => {});
  const ses = typeof sb.auth.getSession === 'function' ? sb.auth.getSession() : Promise.resolve({ data: { session: S.session } });
  ses.then(({ data }) => { if (!data?.session) { S.authMode = 'signup'; S.view = { type: 'auth' }; render(true); } }).catch(() => {});
  return true;
}

// ---------- bêta 1.9.3 · onglet Club : carte « Vitrine du club » (Gaël, 29 novembre, 20 h 28) ----------
// Seulement si la vitrine du club est activée ; pour tous les profils (lecture : la modification reste dans Président › Vitrine).
const vitSlug = () => {
  if (!S.clubId) return '';
  if (S.vitLinkClub !== S.clubId) {
    const cid = S.clubId; S.vitLinkClub = cid; S.vitLink = '';
    sb.rpc('public_club', { p_club: cid }).then(({ data }) => { if (S.vitLinkClub === cid && data?.vitrine) { S.vitLink = data.vitrine; render(true); } }).catch(() => {});
  }
  return S.vitLink || '';
};
hooks.vitrineCard = () => {
  const s = vitSlug(); if (!s) return '';
  const href = new URL('./' + s, location.href.split('#')[0].replace(/[^/]*$/, '')).href;
  return `<div class="card" data-anchor="clubvitrine"><div class="row static"><span class="g">Vitrine du club<small>La page publique du club : calendrier des entraînements, équipes, gymnases, contact.</small></span><a class="btn small main" href="${esc(href)}" target="_blank" rel="noopener">${icon('search', 18)}Voir la vitrine</a></div></div>`;
};
