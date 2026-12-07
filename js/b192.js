// mypocketclub · bêta 1.9.2 « Pages d'accueil et vitrine » (Gaël, 29 novembre 2026, 18 h 48 et 18 h 53)
//   Admin › À traiter : les demandes de test reçues par mypocketclub.fr/accueil.html (fonction Edge demande-test), et « Fait ».
//   Lien « #rejoindre=<club> » (bouton « S'inscrire » de la vitrine) : le club est choisi d'avance ; sans compte, l'écran
//   « Crée ton compte » s'ouvre ; après la connexion, la demande d'adhésion s'ouvre et la personne choisit son profil.
import { S, sb, esc, hooks, run, render, store, ACTIONS } from './core.js';
import { loadPublicClub } from './auth.js';
import { icon, header } from './ui.js';
import { V37_TOP } from './v37.js';

const arr = (x) => (Array.isArray(x) ? x : []);
const when = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

// ---------- Admin › À traiter : demandes de test ----------
// bêta 1.9.7 · n° 321 : les demandes de test ont leur page (Admin › À traiter › « Demandes de test »), comme les demandes de clubs
const testList = () => {
  const a = S.admTest; if (a === undefined) { S.admTest = null; sb.rpc('admin_test_requests').then((r) => { S.admTest = r.error ? [] : r.data || []; render(true); }); }
  if (!Array.isArray(S.admTest)) return '<p class="empty">Chargement…</p>';
  const l = S.admTest; if (!l.length) return '<p class="empty">Aucune demande de test à traiter.</p><p class="note">Les demandes faites sur la page d’accueil (« Demander un test ») arrivent ici.</p>';
  return `<section class="card"><div class="list">${l.map((r) => `<div class="row static" data-testreq="${esc(r.id)}"><span class="g">${esc(r.club)}<small>${esc(when(r.at))}${r.sport ? ' · ' + esc(r.sport) : ''}${r.role ? ' · ' + esc(r.role) : ''} · ${esc(r.email)}</small></span><a class="btn small ghost" href="mailto:${esc(r.email)}">${icon('mail', 18)}Écrire</a><button class="btn small" data-act="admtestdone" data-id="${esc(r.id)}">Fait</button></div>`).join('')}</div><p class="note">« Fait » retire la demande de cette liste. La fiche du club reste dans Clubs › Suivi des clubs. Demandes gardées 1 an.</p></section>`;
};
V37_TOP.admtests = () => header({ back: true, kicker: 'Administration', title: 'Demandes de test' }) + `<main class="bd adm">${S.isAdmin ? testList() : '<p class="empty">Réservé à l’administrateur.</p>'}</main>`;
hooks.adminTests = () => `<div class="sec"><h2>Demandes de test</h2></div>${testList()}`; // liste seule (tests)
ACTIONS.admtests = () => { S.admTest = undefined; S.view = { type: 'admtests' }; render(); };
ACTIONS.admtestdone = async (el, d) => { if (await run(sb.rpc('admin_test_done', { p_id: d.id }), 'Demande marquée comme faite.')) { S.admTest = undefined; render(true); } };

// ---------- « S'inscrire » depuis la vitrine ----------
export function captureJoin() {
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
