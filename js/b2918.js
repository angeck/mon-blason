// mypocketclub · bêta 2.9.18 · n° 369 (Gaël, 25 décembre 2026) : un sport ouvert sans Carnet du coach.
//   1. Le coach voit, à la place du Carnet, la carte « Bientôt disponible » (sans date) et « Je veux aider » : un petit formulaire, pas une conversation.
//   2. Admin › À traiter › « Coachs qui veulent aider » : nom, club, sport, texte ; réponse par e-mail ; « Fait ». Sert pour tous les sports (js/sports.js, « bientot »).
import { S, sb, esc, hooks, run, render, toast, ACTIONS, FORMS, fiche } from './core.js';
import { icon, header, field } from './ui.js';
import { V37_TOP } from './v37.js';

// ---------- 1. côté coach ----------
function mine() { // ce que j'ai déjà envoyé, lu une fois par club ; undefined = pas encore lu
  if (S.cHelpFor !== S.clubId) {
    const cid = S.clubId; S.cHelpFor = cid; S.cHelp = undefined; S.cHelpOpen = false;
    sb.rpc('coach_help_mine', { p_club: cid }).then(({ data }) => { if (S.cHelpFor !== cid) return; S.cHelp = data && typeof data === 'object' ? data : null; render(true); }, () => { S.cHelp = null; });
  }
  return S.cHelp;
}
function helpBlock() {
  const h = mine();
  if (S.cHelpOpen) {
    return `<form id="chelpf" class="stack chelp">${field('chb', 'Qu’est-ce qui te servirait le plus dans ton Carnet ?', `<textarea id="chb" name="body" maxlength="1000" rows="4" placeholder="Ex. des exercices de tir, des tactiques toutes prêtes…">${esc(h?.body || '')}</textarea>`)}
    <label class="check"><input type="checkbox" id="chr" name="review" ${h?.review ? 'checked' : ''}><span>Je veux bien relire des exercices</span></label>
    <p class="note" style="margin:0">Ton nom, ton e-mail et ton club partent avec ta réponse à mypocketclub. N’écris le nom d’aucun enfant.</p>
    <div class="btns"><button class="btn main" type="submit">Envoyer</button><button class="btn ghost" type="button" data-act="chelpoff">Annuler</button></div></form>`;
  }
  if (h) return `<p class="chelpok">${icon('check', 20)}<span><b>Merci !</b> On te répond par e-mail.</span></p><button class="linkbtn" type="button" data-act="chelpon">Modifier ma réponse</button>`;
  return `<p>Tu entraînes au ${esc(fiche().bientot?.mot || fiche().mot)} ? Aide-nous à le préparer.</p><button class="btn main" type="button" data-act="chelpon">Je veux aider</button>`;
}
hooks.carnetSoon = () => {
  const f = fiche(), b = f.bientot || {};
  return `<section class="card soon">${b.dessin || ''}<div><span class="pill blue">Bientôt disponible</span><h3>Le Carnet du coach n’est pas encore prêt pour le ${esc(b.mot || f.mot)}</h3>
  <p>Il réunira tes exercices, tes tactiques et tes séances types.</p><p class="det">Le reste de ton espace Coach marche déjà : rendez-vous, convocations, appel et effectif.</p>${helpBlock()}</div></section>`;
};
ACTIONS.chelpon = () => { S.cHelpOpen = true; render(true); document.getElementById('chb')?.focus(); };
ACTIONS.chelpoff = () => { S.cHelpOpen = false; render(true); };
FORMS.chelpf = async (v) => {
  const body = String(v.body || '').trim(), review = !!v.review;
  if (body.length < 3 && !review) return toast('Écris quelques mots, ou coche la case.');
  const { error } = await sb.rpc('coach_help_send', { p_club: S.clubId, p_body: body, p_review: review });
  if (error) return toast('Envoi impossible : ' + (error.message || 'réessaie plus tard') + '.');
  try { sb.functions.invoke('aide-coach', { body: { club: S.clubId } }).then(() => {}, () => {}); } catch { /* n° 376 : l'e-mail est un plus ; la demande est déjà rangée */ }
  S.cHelp = { body, review }; S.cHelpOpen = false; toast('Merci ! On te répond par e-mail.'); render(true);
};

// ---------- 2. côté administrateur ----------
export async function loadCoachHelps() { try { const r = await sb.rpc('admin_coach_helps'); S.admHelps = r.error ? S.admHelps || [] : Array.isArray(r.data) ? r.data : []; } catch { S.admHelps = S.admHelps || []; } }
hooks.loadCoachHelps = loadCoachHelps;
hooks.coachHelpCount = () => (Array.isArray(S.admHelps) ? S.admHelps.length : 0);
const day = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const row = (r) => `<div data-chelp="${esc(r.id)}" style="border-bottom:1px solid var(--pc-ligne);padding:4px 0 12px"><div class="row static"><span class="g">${esc(r.name || 'Coach')}<small>${esc([r.club, r.city, r.sport, day(r.at)].filter(Boolean).join(' · '))}</small><small>${esc(r.email || '')}</small></span>${r.review ? '<span class="pill blue">Veut bien relire</span>' : ''}</div>
  ${r.body ? `<blockquote class="admquote" style="white-space:pre-wrap">${esc(r.body)}</blockquote>` : ''}
  <div class="btns"><a class="btn small main" href="mailto:${encodeURIComponent(r.email || '').replace('%40', '@')}?subject=${encodeURIComponent('Le Carnet du coach pour le ' + String(r.sport || '').toLowerCase())}">${icon('mail', 18)}Répondre</a><button class="btn small" data-act="admhelpdone" data-id="${esc(r.id)}">Fait</button></div></div>`;
V37_TOP.admhelps = () => header({ back: true, kicker: 'Administration', title: 'Coachs qui veulent aider' }) + `<main class="bd adm">${!S.isAdmin ? '<p class="empty">Réservé à l’administrateur.</p>' : !Array.isArray(S.admHelps) ? '<p class="empty">Chargement…</p>'
  : S.admHelps.length ? `<section class="card"><div class="list">${S.admHelps.map(row).join('')}</div><p class="note">« Répondre » ouvre ta messagerie. « Fait » retire la demande de cette liste. Gardée 1 an.</p></section>`
    : '<p class="empty">Aucune proposition à traiter.</p><p class="note">Le bouton « Je veux aider » de la carte « Bientôt disponible » arrive ici.</p>'}</main>`;
ACTIONS.admhelps = async () => { S.view = { type: 'admhelps' }; render(); await loadCoachHelps(); render(true); };
ACTIONS.admhelpdone = async (el, d) => { if (await run(sb.rpc('admin_coach_help_done', { p_id: d.id }), 'Demande marquée comme faite.')) { S.admHelps = (S.admHelps || []).filter((x) => x.id !== d.id); render(true); } };
