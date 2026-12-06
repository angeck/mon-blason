// mypocketclub · alpha 3.8.0 (3.9.0 : n° 109, expéditeur des convocations ; 4.2.0 : n° 112, envoi des convocations ;
// 4.3.0 : n° 124, chaque e-mail réservé dans la base avant de partir ; n° 127, « cette semaine » ; n° 129, copie au choix ;
// 5.11.0 : n° 228, chaque e-mail compté (type, club, réussite) ; n° 207, attestation envoyée au demandeur ; n° 187, comptes inactifs prévenus ;
// 5.12.0 : n° 124, plus de validation pour envoyer ; n° 162, P.-S. « on utilise mypocketclub » quand le club reçu n'est pas inscrit ;
// 5.17.0 : n° 256, logo complet et mise en page commune ; n° 257, « ta demande est validée » sans notification)
// bêta 1.2.2 : n° 264, l'attestation se retrouve sur la fiche du joueur (plus dans Mon compte)
// bêta 1.8.0 : n° 298, e-mail au président de l'autre club pour chaque prêt de joueur (loan_mail)
// N° 107 · fonction d’envoi des e-mails (Supabase → Edge Functions)
// Nom de la fonction : envoyer-email
// Deux envois possibles : l'e-mail de test (administrateur, à sa propre adresse, réponses vers contact@) et les convocations
// aux clubs reçus (n° 112), depuis notifications@mypocketclub.fr, par Resend (domaine mypocketclub.fr vérifié le 3 novembre 2026).
// Aucune bibliothèque extérieure.
//
// Secret à créer dans Supabase → Edge Functions → Secrets (par Gaël, jamais dans le code, le projet ou une conversation) :
//   RESEND_API_KEY   clé d'accès de Resend (« Sending access », domaine mypocketclub.fr)
// Facultatifs : MAIL_FROM (par défaut « mypocketclub <notifications@mypocketclub.fr> »), MAIL_REPLY_TO (par défaut contact@mypocketclub.fr),
// MAIL_INFO_FROM (5.11.0, e-mails d'information comme le n° 96 ; par défaut « mypocketclub <bonjour@info.mypocketclub.fr> », sous-domaine séparé),
// APP_URL (adresse de l'application pour le lien « Ce n'était pas moi », n° 147 ; par défaut https://angeck.github.io/mon-blason/ ;
// à passer à https://mypocketclub.fr/ au branchement du domaine, todolist n° 8).
// SUPABASE_URL, SUPABASE_ANON_KEY et la clé du serveur (SUPABASE_SECRET_KEYS, sinon SUPABASE_SERVICE_ROLE_KEY ; rappels du n° 182, 5.4.0) sont fournis d'office par Supabase. « Verify JWT » reste activé : seule une personne connectée peut appeler.

export type Env = { url: string; anon: string; resendKey: string; from: string; replyTo: string; appUrl?: string; service?: string; infoFrom?: string };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', ...CORS } });
export const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const escHtml = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

// ---------- 5.17.0 · n° 256 · une seule mise en page pour tous les e-mails ----------
// Carte blanche de 520 px centrée sur fond gris clair : logo complet (PNG, Gmail et Outlook n'affichent pas les SVG) avec un filet
// jaune, le texte, puis un pied « Tout ton club dans ta poche ». Des tableaux plutôt que des blocs : c'est ce que lisent tous les
// logiciels de messagerie. Même mise en page recopiée dans recommander-club (une fonction Edge ne peut pas importer l'autre).
// Le logo est servi par le vrai site : https://mypocketclub.fr/img/logo-mypocketclub-mail.png (publié avec la 5.17.0).
export const LOGO_URL = 'https://mypocketclub.fr/img/logo-mypocketclub-mail.png';
export const SLOGAN = 'Tout ton club dans ta poche';
export const TEXT_FOOT = SLOGAN + ' · https://mypocketclub.fr';
export const BRAND_LINE = 'mypocketclub, tout ton club dans ta poche';
export const BRAND_PITCH = 'L\u2019application qui fait vivre ton club : agenda, appel, convocations, messages, cotisations, exercices, tactiques. Pour le bureau, les coachs, les joueurs et les familles.';
export const TRY_FREE = 'Teste gratuitement : tout ton club jusqu\u2019à la fin de la saison, ou une équipe pendant une saison complète.';
export function mailLayout(body: string, o: { small?: boolean; foot?: string } = {}) {
  const w = o.small ? 150 : 200, h = o.small ? 32 : 42;
  const foot = o.foot ?? `${SLOGAN} · <a href="https://mypocketclub.fr" style="color:#4A5068">mypocketclub.fr</a>`;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:#E9ECF5">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#E9ECF5"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#FFFFFF;border-radius:20px;font-family:Arial,Helvetica,sans-serif;color:#11162E">
<tr><td style="padding:24px 28px 18px;border-bottom:4px solid #FFC93C"><a href="https://mypocketclub.fr"><img src="${LOGO_URL}" width="${w}" height="${h}" alt="mypocketclub" style="display:block;border:0;width:${w}px;height:${h}px"></a></td></tr>
<tr><td style="padding:24px 28px 8px;font-size:16px;line-height:1.5;color:#11162E">${body}</td></tr>
<tr><td style="padding:14px 28px 22px;border-top:1px solid #D8DCEA;font-size:12px;line-height:1.5;color:#4A5068">${foot}</td></tr>
</table></td></tr></table></body></html>`;
}

// Contenu de l'e-mail de test (texte et HTML simples, lisibles partout)
export function testMail(name: string, when: Date) {
  const d = when.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' });
  const hello = name ? `Bonjour ${name},` : 'Bonjour,';
  const text = `${hello}\n\nCet e-mail de test a été envoyé par mypocketclub le ${d}, depuis l'adresse notifications@mypocketclub.fr.\nS'il est bien arrivé, la chaîne d'envoi fonctionne : Supabase, Resend et le domaine mypocketclub.fr.\n\nUne réponse à cet e-mail arrive sur contact@mypocketclub.fr.\n\n--\n${TEXT_FOOT}`;
  const html = mailLayout(`<p>${escHtml(hello)}</p><p>Cet e-mail de test a été envoyé par mypocketclub le ${escHtml(d)}, depuis l'adresse <b>notifications@mypocketclub.fr</b>.</p>
<p>S'il est bien arrivé, la chaîne d'envoi fonctionne : Supabase, Resend et le domaine mypocketclub.fr.</p>
<p style="color:#4A5068;font-size:14px">Une réponse à cet e-mail arrive sur contact@mypocketclub.fr.</p>`);
  return { subject: 'mypocketclub · e-mail de test', text, html };
}

// N° 109 · point 4 (décision de Gaël, 3 novembre 2026) : pour les convocations, le nom affiché de l'expéditeur est le nom du club
// tel que le président l'a réglé, suivi de la catégorie et du genre (« Boissy Basket 91 U9 F »), jamais le nom interne de l'équipe ;
// l'adresse reste notifications@mypocketclub.fr (aucune boîte par club) et les réponses vont au correspondant du club, sinon à contact@.
const GENRE: Record<string, string> = { Féminine: 'F', Masculine: 'M', Mixte: 'mixte' };
export const catGender = (t: { category?: string; gender?: string } | null | undefined) => (t ? [String(t.category || '').trim(), GENRE[String(t.gender)] || ''].filter(Boolean).join(' ') : '');
export function senderName(clubName: string, teams: Array<{ category?: string; gender?: string } | null>) {
  const cats = [...new Set((teams || []).map(catGender).filter(Boolean))].join(', ');
  return [String(clubName || '').trim(), cats].filter(Boolean).join(' ').replace(/["<>\\\r\n]/g, '').slice(0, 70) || 'mypocketclub';
}
export function convocationEnvelope(env: Env, clubName: string, teams: Array<{ category?: string; gender?: string } | null>, correspondentEmail?: string | null) {
  const addr = (/<([^>]+)>/.exec(env.from) || [, env.from])[1];
  const reply = correspondentEmail && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(correspondentEmail) ? correspondentEmail : env.replyTo;
  return { from: `"${senderName(clubName, teams)}" <${addr}>`, reply_to: reply };
}

// ---------- n° 112 · convocation envoyée au contact d'un club reçu ----------
// N° 124 (4.3.0, revu en 5.12.0 : plus de validation demandée) : la base vérifie que la personne a l'accès Événements
// et la limite du jour, puis RÉSERVE l'envoi (convocation_reserve),
// en une seule opération. Resend n'est appelé que si la réservation a réussi ; ensuite la base note « envoyé » ou « échec »
// (convocation_finish). Toutes les tentatives comptent dans la limite (20 par club, 80 en tout par jour).
// Réponses vers la personne qui envoie, copie à cette personne si elle la demande (n° 129) ; le PDF arrive déjà fabriqué par l'application.
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
function parisParts(iso: string) {
  const f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(iso));
  const g = (t: string) => f.find((x) => x.type === t)?.value || '';
  return { day: `${g('weekday')} ${g('day')} ${g('month')}`, time: `${Number(g('hour'))}h${g('minute')}` };
}
function weekend(from: string, to: string) {
  const a = new Date(from + 'T12:00:00Z'), b = new Date(to + 'T12:00:00Z');
  if (from === to) return `${DAYS[a.getUTCDay()]} ${a.getUTCDate()} ${MONTHS[a.getUTCMonth()]} ${a.getUTCFullYear()}`;
  return a.getUTCMonth() === b.getUTCMonth() ? `${a.getUTCDate()} et ${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]} ${b.getUTCFullYear()}` : `${a.getUTCDate()} ${MONTHS[a.getUTCMonth()]} et ${b.getUTCDate()} ${MONTHS[b.getUTCMonth()]} ${b.getUTCFullYear()}`;
}
// N° 127 (décision de Gaël, 5 novembre 2026) : samedi ou dimanche → « le week-end du 14 et 15 novembre 2026 » ;
// du lundi au vendredi → « cette semaine, le jeudi 5 novembre 2026 » si c'est la semaine de l'envoi (lundi à dimanche, heure de Paris),
// sinon « le jeudi 12 novembre 2026 ». Même règle dans l'application (js/convoc.js, periodOf).
const parisDay = (now: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(now);
const mondayOf = (iso: string) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
export function whenPhrase(from: string, to: string, now = new Date()) {
  const a = new Date(from + 'T12:00:00Z'), dw = a.getUTCDay();
  if (from !== to || dw === 0 || dw === 6) return `le week-end du ${weekend(from, to)}`;
  const day = weekend(from, from);
  return mondayOf(from) === mondayOf(parisDay(now)) ? `cette semaine, le ${day}` : `le ${day}`;
}
// 5.12.0 · n° 162 (façon 1, décisions de Gaël du 13 novembre 2026) : seulement si le club reçu n'est pas sur mypocketclub (la base
// le dit : convocation_ps), une phrase en bas, en tutoiement. E-mail de service : pas de lien de désinscription ; une adresse
// de la liste noire ne la reçoit jamais. Texte proposé par Claude, à confirmer par Gaël (claude/17-mails-types.md).
// 5.17.0 · n° 256 (Gaël, 15 novembre 2026) : plus de « c'est gratuit » ; « teste-le gratuitement », puis la ligne de marque.
export const CONV_PS = 'P.-S. Nous utilisons mypocketclub pour nos convocations, nos agendas et nos licences : c\u2019est simple et ça change la vie d\u2019un club. Si ça te dit de l\u2019essayer, teste-le gratuitement : https://mypocketclub.fr';
// N° 256 : phrase ajoutée à la convocation quand une pré-convocation du même week-end est partie vers le même contact (la base le dit : convocation_had_pre)
export const CONV_REPLACES = 'Elle remplace la pré-convocation envoyée précédemment.';
export function convocationMail(d: any, step: string, version: number, to: { civ?: string; last?: string }, now = new Date(), ps = false, replacesPre = false) {
  const pre = step === 'P', club = String(d?.club?.name || ''), live = (d?.events || []) as any[];
  const teams = live.filter((x) => !x.cancelled).map((x) => x.team);
  const kind = pre ? 'Pré-convocation' : 'Convocation', upd = version > 1;
  const subject = `${kind} ${senderName(club, teams)}${upd ? ' (mise à jour)' : ''}`;
  const civ = to?.civ === 'Monsieur' ? 'Monsieur' : 'Madame', hello = `Bonjour ${civ} ${String(to?.last || '').trim()}`.trim() + ',';
  const lines = live.map((x) => {
    const p = parisParts(x.starts_at), cat = catGender(x.team) || x.team?.name || x.title;
    return `${cat} · ${club} – ${x.opponents || 'club reçu'} · ${p.day}${pre ? '' : ' à ' + p.time}${!pre && x.place ? ' · ' + x.place : ''}${x.cancelled ? ' · ANNULÉE' : ''}`;
  });
  const who = String(d?.sender?.name || '').trim(), when = whenPhrase(String(d?.from || ''), String(d?.to || d?.from || ''), now);
  const intro = pre ? `${club} vous confirme les rencontres suivantes à domicile, ${when}. Le gymnase et les horaires suivront dans la convocation définitive.`
    : `${club} aura le plaisir de vous accueillir ${when}, aux dates et lieux suivants.`;
  const rep = !pre && replacesPre ? ' ' + CONV_REPLACES : '';
  const text = `${hello}\n\n${upd ? 'Mise à jour : ce document remplace la version précédente.\n\n' : ''}${intro}${rep}\n\n${lines.map((l) => '- ' + l).join('\n')}\n\nLe document est joint en PDF.\n\nSportivement,\n${who}${who ? ', ' : ''}${club}${ps ? '\n\n' + CONV_PS + '\n' + BRAND_LINE : ''}\n\n--\nEnvoyé avec mypocketclub · https://mypocketclub.fr`;
  const html = mailLayout(`<p>${escHtml(hello)}</p>${upd ? '<p style="background:#FFF4D6;padding:8px 12px;border-radius:6px"><b>Mise à jour :</b> ce document remplace la version précédente.</p>' : ''}<p>${escHtml(intro)}${escHtml(rep)}</p>
<ul>${lines.map((l) => `<li>${escHtml(l)}</li>`).join('')}</ul><p>Le document est joint en PDF.</p>
<p>Sportivement,<br><b>${escHtml(who)}</b>${who ? ', ' : ''}${escHtml(club)}</p>${ps ? `<p style="font-size:15px">${escHtml(CONV_PS.replace(/ https:\/\/mypocketclub\.fr$/, ' '))}<a href="https://mypocketclub.fr" style="color:#2F5BFF">mypocketclub.fr</a><br><b>${escHtml(BRAND_LINE)}</b></p>` : ''}`,
    { small: true, foot: 'Envoyé avec mypocketclub · <a href="https://mypocketclub.fr" style="color:#4A5068">mypocketclub.fr</a>' });
  return { subject, text, html };
}
// Contact masqué gardé dans le suivi (le contact saisi n'est pas gardé, décision du 5 novembre 2026) : « Jean D. · j***@club.fr »
export function contactHint(to: { civ?: string; first?: string; last?: string; email?: string }) {
  const first = String(to?.first || '').trim(), last = String(to?.last || '').trim(), ini = last ? last.charAt(0).toUpperCase() + '.' : '';
  const name = first ? `${first} ${ini}`.trim() : `${to?.civ === 'Monsieur' ? 'M.' : 'Mme'} ${ini}`.trim();
  const [u, dom] = String(to?.email || '').split('@');
  return [name, dom ? (u.slice(0, 1) || '') + '***@' + dom : ''].filter(Boolean).join(' · ').slice(0, 80);
}
async function rpc(env: Env, auth: string, doFetch: typeof fetch, name: string, args: unknown) {
  const r = await doFetch(env.url + '/rest/v1/rpc/' + name, { method: 'POST', headers: { apikey: env.anon, Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const b = await r.json().catch(() => null);
  return { ok: r.ok, data: b };
}
// 5.11.0 · n° 228 : chaque e-mail parti (ou refusé) est compté dans la base, avec la clé du serveur : type, club, réussite.
// Jamais l'adresse ni le contenu. Sans clé du serveur, rien n'est compté (l'envoi n'est pas bloqué).
const svcHeaders = (service: string) => ({ apikey: service, 'Content-Type': 'application/json', ...(service.startsWith('eyJ') ? { Authorization: 'Bearer ' + service } : {}) });
export async function logMail(env: Env, doFetch: typeof fetch, kind: string, club: string | null, ok: boolean) {
  if (!env.service) return;
  try { await doFetch(env.url + '/rest/v1/rpc/mail_log_add', { method: 'POST', headers: svcHeaders(env.service), body: JSON.stringify({ p_kind: kind, p_club: club, p_ok: ok }) }); } catch { /* le compteur ne bloque jamais un envoi */ }
}
async function resend(env: Env, doFetch: typeof fetch, mail: Record<string, unknown>) {
  const r = await doFetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + env.resendKey, 'Content-Type': 'application/json' }, body: JSON.stringify(mail) });
  const out = await r.json().catch(() => ({}));
  return { ok: r.ok, detail: r.ok ? '' : String(out?.message || r.status).slice(0, 200), id: out?.id || null };
}

async function sendConvocation(env: Env, auth: string, doFetch: typeof fetch, who: { email: string }, c: any, now: Date) {
  const step = c?.step === 'C' ? 'C' : c?.step === 'P' ? 'P' : '', to = c?.to || {}, version = Math.max(1, Number(c?.version) || 1);
  if (!step || typeof c?.event_id !== 'string') return json({ erreur: 'convocation incomplète' }, 400);
  if (!EMAIL.test(String(to.email || '')) || !String(to.last || '').trim()) return json({ erreur: 'contact du club reçu incomplet (nom et e-mail)' }, 400);
  const pdf = String(c?.pdf || '');
  if (!/^[A-Za-z0-9+/=]+$/.test(pdf) || pdf.length < 200 || pdf.length > 3_000_000 || !atob(pdf.slice(0, 12)).startsWith('%PDF')) return json({ erreur: 'PDF manquant ou trop lourd' }, 400);
  const data = await rpc(env, auth, doFetch, 'convocation_data', { p_event: c.event_id });
  if (!data.ok || !data.data?.club) return json({ erreur: 'réservé au correspondant rencontres, au vice-président et au président' }, 403);
  const d = data.data;
  const ini = String(d.club.name || 'PC').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z ]/g, '').split(/\s+/).filter(Boolean).map((w: string) => w[0]).join('').slice(0, 3) || 'PC';
  const ref = `${ini}-${String(d.from).replace(/-/g, '')}-${step}`;
  // n° 124 : réservation dans la base (validation + limite + ligne « en cours »), avant tout envoi
  const res = await rpc(env, auth, doFetch, 'convocation_reserve', { p_event: c.event_id, p_step: step, p_ref: ref, p_version: version, p_hash: String(c?.hash || '').slice(0, 64), p_hint: contactHint(to) });
  const sid = typeof res.data === 'string' ? res.data : '';
  if (!res.ok || !sid) {
    const msg = String(res.data?.message || '');
    if (/Limite/i.test(msg)) return json({ erreur: 'limite d’envois du jour atteinte', code: 'limite' }, 429);
    if (/valid/i.test(msg)) return json({ erreur: 'envoi réservé aux comptes validés par mypocketclub', code: 'non_valide' }, 403);
    return json({ erreur: 'envoi refusé' }, 403);
  }
  const sender = String(d.sender?.email || who.email || '');
  const envl = convocationEnvelope(env, d.club.name, (d.events || []).filter((x: any) => !x.cancelled).map((x: any) => x.team), sender);
  const ps = await rpc(env, auth, doFetch, 'convocation_ps', { p_send: sid, p_email: String(to.email) });   // n° 162 : sans réponse claire, pas de P.-S.
  const pre = step === 'C' ? await rpc(env, auth, doFetch, 'convocation_had_pre', { p_send: sid }) : { ok: false, data: null };   // n° 256
  const m = convocationMail(d, step, version, to, now, ps.ok && ps.data === true, pre.ok && pre.data === true);
  const filename = String(c?.filename || 'Convocation.pdf').replace(/[^A-Za-z0-9._-]/g, '-').slice(0, 80);
  const copy = c?.copy !== false && EMAIL.test(sender);   // n° 129 : « M'envoyer une copie », cochée par défaut
  let ok = false, detail = '';
  try {
    const r = await doFetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: 'Bearer ' + env.resendKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: envl.from, to: [String(to.email)], cc: copy ? [sender] : undefined, reply_to: envl.reply_to, subject: m.subject, text: m.text, html: m.html,
        attachments: [{ filename: filename.endsWith('.pdf') ? filename : filename + '.pdf', content: pdf }] }),
    });
    const out = await r.json().catch(() => ({}));
    ok = r.ok; detail = ok ? '' : String(out?.message || r.status).slice(0, 200);
  } catch (e) { detail = String((e as Error)?.message || e).slice(0, 200); }
  await rpc(env, auth, doFetch, 'convocation_finish', { p_send: sid, p_ok: ok, p_error: ok ? '' : 'Resend a refusé l’envoi : ' + detail });
  if (!ok) return json({ erreur: 'Resend a refusé l’envoi', detail, send_id: sid }, 502);
  return json({ envoye: true, send_id: sid });
}

// ---------- n° 147 (4.7.0) · « Nouvel appareil » ----------
// La base a préparé l'alerte (register_device) ; elle ne se lit qu'une fois, au nom du compte concerné (device_alert_take).
// L'e-mail part à l'adresse du compte, jamais à une autre ; le lien « Ce n'était pas moi » porte le jeton de l'alerte.
export function newDeviceMail(name: string, label: string, at: Date, link: string) {
  const d = at.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' });
  const hello = name ? `Bonjour ${name},` : 'Bonjour,';
  const what = label ? `depuis un nouvel appareil (${label})` : 'depuis un nouvel appareil';
  const text = `${hello}\n\nTon compte mypocketclub vient d'être ouvert ${what}, le ${d}.\n\nC'était toi ? Tu n'as rien à faire.\n\nCe n'était pas toi ? Ouvre ce lien : il déconnecte ton compte de tous les appareils, puis tu choisis un nouveau mot de passe :\n${link}\n\n--\n${TEXT_FOOT}`;
  const html = mailLayout(`<p>${escHtml(hello)}</p><p>Ton compte mypocketclub vient d'être ouvert <b>${escHtml(what)}</b>, le ${escHtml(d)}.</p>
<p>C'était toi ? Tu n'as rien à faire.</p>
<p><a href="${escHtml(link)}" style="display:inline-block;background:#D93A3A;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:12px">Ce n'était pas moi</a></p>
<p style="color:#4A5068;font-size:14px">Ce bouton déconnecte ton compte de tous les appareils ; tu choisis ensuite un nouveau mot de passe. Il reste valable 7 jours.</p>`);
  return { subject: 'mypocketclub · nouvelle connexion à ton compte', text, html };
}
async function sendNewDevice(env: Env, auth: string, doFetch: typeof fetch, who: { email: string; name: string }, nd: any, now: Date) {
  if (typeof nd?.alert !== 'string') return json({ erreur: 'alerte inconnue' }, 400);
  const a = await rpc(env, auth, doFetch, 'device_alert_take', { p_alert: nd.alert });
  const tok = String(a.data?.token || '');
  if (!a.ok || !/^[a-f0-9]{32,80}$/.test(tok)) return json({ erreur: 'alerte déjà envoyée ou inconnue' }, 409);
  const link = (env.appUrl || 'https://angeck.github.io/mon-blason/').replace(/#.*$/, '') + '#pasmoi=' + tok;
  const m = newDeviceMail(who.name, String(a.data?.label || '').slice(0, 80), a.data?.at ? new Date(a.data.at) : now, link);
  const r = await doFetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: 'Bearer ' + env.resendKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.from, to: [who.email], reply_to: env.replyTo, subject: m.subject, text: m.text, html: m.html }),
  });
  await logMail(env, doFetch, 'nouvel_appareil', null, r.ok);
  if (!r.ok) return json({ erreur: 'Resend a refusé l’envoi' }, 502);
  return json({ envoye: true });
}

// ---------- 5.3.0 · invitation du parent d'un joueur de 15 à 17 ans ----------
// Le joueur saisit l'e-mail d'un parent (invite_parent) ; la base remet l'invitation une seule fois (parent_invitation_take, au nom du joueur).
export function parentInviteMail(childFirst: string, club: string, link: string, expires: Date, purpose = 'joueur', requestedBy = '') {
  const d = expires.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long' });
  const who = childFirst || 'Ton enfant';
  // 5.4.0 · n° 201 : un adulte du club veut échanger avec l'enfant ; l'accord d'un parent est demandé avant toute conversation
  const conv = purpose === 'conversation', by = requestedBy || 'Un membre du club';
  const why = conv ? `${by}, du club ${club}, souhaite échanger avec ${who} dans mypocketclub. Une conversation avec un mineur n'est possible qu'avec un de ses parents et avec ton accord.`
    : `${who} utilise mypocketclub avec le club ${club} et te demande de rejoindre l'application en tant que parent.`;
  const whyHtml = conv ? `<b>${escHtml(by)}</b>, du club <b>${escHtml(club)}</b>, souhaite échanger avec <b>${escHtml(who)}</b> dans mypocketclub. Une conversation avec un mineur n'est possible qu'avec un de ses parents et avec ton accord.`
    : `<b>${escHtml(who)}</b> utilise mypocketclub avec le club <b>${escHtml(club)}</b> et te demande de rejoindre l'application en tant que parent.`;
  const then = conv ? ' Une fois validé, tu acceptes ou refuses la conversation dans l\'onglet Messages.' : '';
  const text = `Bonjour,\n\n${why}\n\nOuvre ce lien, crée ton compte avec cette adresse e-mail, et ta demande part au président du club, qui la valide.${then}\n${link}\n\nLe lien reste valable jusqu'au ${d}. Si tu ne connais pas ${who} ou ce club, ignore ce message : rien ne se passe.\n\n--\n${TEXT_FOOT}`;
  const html = mailLayout(`<p>Bonjour,</p><p>${whyHtml}</p>
<p><a href="${escHtml(link)}" style="display:inline-block;background:#2F5BFF;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:12px">Rejoindre en tant que parent</a></p>
<p style="color:#4A5068;font-size:14px">Crée ton compte avec cette adresse e-mail : ta demande part au président du club, qui la valide.${escHtml(then)} Le lien reste valable jusqu'au ${escHtml(d)}.</p>
<p style="color:#4A5068;font-size:14px">Tu ne connais pas ${escHtml(who)} ou ce club ? Ignore ce message : rien ne se passe.</p>`);
  const subject = conv ? `mypocketclub · ${club} souhaite échanger avec ${who}` : `mypocketclub · ${who} t'invite à rejoindre ${club}`;
  return { subject: subject.slice(0, 120), text, html };
}
async function sendParentInvite(env: Env, auth: string, doFetch: typeof fetch, pi: any) {
  if (typeof pi?.id !== 'string') return json({ erreur: 'invitation inconnue' }, 400);
  const a = await rpc(env, auth, doFetch, 'parent_invitation_take', { p_id: pi.id });
  const tok = String(a.data?.token || ''), to = String(a.data?.email || '');
  if (!a.ok || !/^[a-f0-9]{64}$/.test(tok) || !EMAIL.test(to)) return json({ erreur: 'invitation déjà envoyée ou inconnue' }, 409);
  const link = (env.appUrl || 'https://angeck.github.io/mon-blason/').replace(/#.*$/, '') + '#parent=' + tok;
  const m = parentInviteMail(String(a.data?.child_first || ''), String(a.data?.club || 'son club'), link, new Date(a.data?.expires_at), String(a.data?.purpose || 'joueur'), String(a.data?.requested_by || '').slice(0, 60));
  const r = await doFetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: 'Bearer ' + env.resendKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.from, to: [to], reply_to: env.replyTo, subject: m.subject, text: m.text, html: m.html }),
  });
  await logMail(env, doFetch, 'invitation_parent', null, r.ok);
  if (!r.ok) return json({ erreur: 'Resend a refusé l’envoi' }, 502);
  return json({ envoye: true });
}

// ---------- 5.4.0 · n° 182 · rappel au président : club à valider sous 7 jours ----------
// Pas de tâche planifiée : l'application de n'importe quel membre demande à la base s'il y a un rappel à faire (oui / non),
// puis appelle cette fonction. Les adresses ne sont lues qu'ici, avec la clé du serveur (SUPABASE_SECRET_KEYS ou SUPABASE_SERVICE_ROLE_KEY,
// fournies d'office par Supabase) ; chaque rappel n'est remis qu'une fois (validation_reminders_take). Ce n'est pas un e-mail d'information :
// il concerne le compte du club, sans lien de désinscription.
export function validationReminderMail(first: string, club: string, until: Date) {
  const d = until.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long' });
  const hello = first ? `Bonjour ${first},` : 'Bonjour,';
  const text = `${hello}\n\nLe club ${club} n'est pas encore validé par mypocketclub. Sans validation avant le ${d}, il part à la corbeille : il resterait 90 jours restaurable, puis serait effacé.\n\nPour le faire valider, réponds simplement à cet e-mail (ou écris à contact@mypocketclub.fr) en indiquant ta fonction au club.\n\n--\n${TEXT_FOOT}`;
  const html = mailLayout(`<p>${escHtml(hello)}</p><p>Le club <b>${escHtml(club)}</b> n'est pas encore validé par mypocketclub. Sans validation <b>avant le ${escHtml(d)}</b>, il part à la corbeille : il resterait 90 jours restaurable, puis serait effacé.</p>
<p>Pour le faire valider, réponds simplement à cet e-mail (ou écris à <a href="mailto:contact@mypocketclub.fr" style="color:#2F5BFF">contact@mypocketclub.fr</a>) en indiquant ta fonction au club.</p>`);
  return { subject: `mypocketclub · ${club} : validation avant le ${d}`.slice(0, 120), text, html };
}
async function sendValidationReminders(env: Env, doFetch: typeof fetch) {
  if (!env.service) return json({ erreur: 'clé du serveur absente' }, 500);
  // clé « sb_secret_… » (nouvelles clés) : seulement dans apikey ; ancienne clé service_role (JWT) : aussi en Authorization
  const h: Record<string, string> = { apikey: env.service, 'Content-Type': 'application/json', ...(env.service.startsWith('eyJ') ? { Authorization: 'Bearer ' + env.service } : {}) };
  const r = await doFetch(env.url + '/rest/v1/rpc/validation_reminders_take', { method: 'POST', headers: h, body: '{}' });
  const rows = r.ok ? await r.json().catch(() => []) : [];
  let n = 0;
  for (const x of Array.isArray(rows) ? rows.slice(0, 20) : []) {
    const to = String(x?.email || '');
    if (!EMAIL.test(to)) continue;
    const m = validationReminderMail(String(x?.first_name || '').slice(0, 40), String(x?.club || 'Ton club').slice(0, 80), new Date(x?.valid_by));
    const s = await doFetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: 'Bearer ' + env.resendKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.from, to: [to], reply_to: env.replyTo, subject: m.subject, text: m.text, html: m.html }),
    });
    await logMail(env, doFetch, 'rappel_validation', null, s.ok);
    if (s.ok) n++;
  }
  return json({ envoye: n });
}

// ---------- 5.11.0 · n° 207 · attestation délivrée envoyée au demandeur (choix du trésorier) ----------
// La base vérifie le droit (président ou trésorerie), qu'elle est délivrée, pas encore envoyée, et les limites du jour ;
// elle donne l'adresse du demandeur (jamais lue par l'application) et le PDF déjà enregistré. E-mail de service, sans désinscription.
export function attestationMail(first: string, player: string, club: string, season: string) {
  const hello = first ? `Bonjour ${first},` : 'Bonjour,';
  const text = `${hello}\n\nLe club ${club} t'a délivré l'attestation de paiement de ${player || 'ton enfant'} pour la saison ${season}. Elle est jointe en PDF.\n\nTu la retrouves aussi dans mypocketclub, sur la fiche de ${player || 'ton enfant'}, cadre « Licence et cotisation ».\n\n--\n${TEXT_FOOT}`;
  const html = mailLayout(`<p>${escHtml(hello)}</p><p>Le club <b>${escHtml(club)}</b> t'a délivré l'attestation de paiement de <b>${escHtml(player || 'ton enfant')}</b> pour la saison ${escHtml(season)}. Elle est jointe en PDF.</p>
<p style="color:#4A5068;font-size:14px">Tu la retrouves aussi dans mypocketclub, sur la fiche de ${escHtml(player || 'ton enfant')}, cadre « Licence et cotisation ».</p>`);
  return { subject: `${club} · attestation de paiement ${season}`.replace(/[\r\n]/g, ' ').slice(0, 120), text, html };
}
async function sendAttestation(env: Env, auth: string, doFetch: typeof fetch, a: any) {
  if (typeof a?.id !== 'string') return json({ erreur: 'attestation inconnue' }, 400);
  const t = await rpc(env, auth, doFetch, 'attestation_mail_take', { p_id: a.id });
  const d = t.data || {}, to = String(d.email || ''), pdf = String(d.pdf || '');
  if (!t.ok || !EMAIL.test(to) || !pdf.startsWith('JVBERi0')) {
    const msg = String(d?.message || '');
    return json({ erreur: msg || 'attestation pas encore délivrée, déjà envoyée, ou droit insuffisant' }, /Limite/i.test(msg) ? 429 : 403);
  }
  const m = attestationMail(String(d.first_name || '').slice(0, 40), String(d.player || '').slice(0, 40), String(d.club || 'Ton club').slice(0, 80), String(d.season || ''));
  const file = `Attestation-paiement-${String(d.player || 'joueur').replace(/[^\p{L}\p{N}]+/gu, '-')}-${String(d.season || '')}.pdf`;
  const s = await resend(env, doFetch, { from: env.from, to: [to], reply_to: env.replyTo, subject: m.subject, text: m.text, html: m.html, attachments: [{ filename: file, content: pdf }] });
  await logMail(env, doFetch, 'attestation', typeof d.club_id === 'string' ? d.club_id : null, s.ok);
  if (!s.ok) return json({ erreur: 'Resend a refusé l’envoi', detail: s.detail }, 502);
  return json({ envoye: true });
}

// ---------- 5.11.0 · n° 187 · prévenance des comptes inactifs (lancée par l'administrateur, double vérification) ----------
// Les adresses ne sont lues qu'ici, avec la clé du serveur ; 40 au plus par passage (limite de Resend : 100 par jour).
// E-mail de service (il concerne le compte), sans lien de désinscription. Sans connexion avant la date, le passage
// « Suppressions automatiques » de l'Entretien met le compte à la corbeille (30 jours), puis l'efface.
export function inactiveMail(first: string, until: Date, appUrl: string) {
  const d = until.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long' });
  const hello = first ? `Bonjour ${first},` : 'Bonjour,';
  const link = (appUrl || 'https://mypocketclub.fr/').replace(/#.*$/, '');
  const text = `${hello}\n\nTon compte mypocketclub n'a pas été utilisé depuis plus d'un an. Pour protéger tes données, il sera mis à la corbeille le ${d}, puis effacé 30 jours plus tard.\n\nTu veux le garder ? Connecte-toi simplement avant cette date :\n${link}\n\nTu n'en as plus besoin ? Tu n'as rien à faire.\n\n--\n${TEXT_FOOT}`;
  const html = mailLayout(`<p>${escHtml(hello)}</p><p>Ton compte mypocketclub n'a pas été utilisé depuis plus d'un an. Pour protéger tes données, il sera mis à la corbeille <b>le ${escHtml(d)}</b>, puis effacé 30 jours plus tard.</p>
<p><a href="${escHtml(link)}" style="display:inline-block;background:#2F5BFF;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:12px">Garder mon compte</a></p>
<p style="color:#4A5068;font-size:14px">Il suffit de te connecter avant cette date. Tu n'en as plus besoin ? Tu n'as rien à faire.</p>`);
  return { subject: 'mypocketclub · ton compte va être supprimé', text, html };
}
async function sendInactiveWarnings(env: Env, auth: string, doFetch: typeof fetch) {
  if (!env.service) return json({ erreur: 'clé du serveur absente' }, 500);
  const r = await doFetch(env.url + '/rest/v1/rpc/inactive_warnings_take', { method: 'POST', headers: svcHeaders(env.service), body: JSON.stringify({ p_limit: 40 }) });
  const rows = r.ok ? await r.json().catch(() => []) : [];
  let n = 0, ko = 0;
  for (const x of Array.isArray(rows) ? rows.slice(0, 40) : []) {
    const to = String(x?.email || '');
    if (!EMAIL.test(to)) continue;
    const m = inactiveMail(String(x?.first_name || '').slice(0, 40), new Date(String(x?.until || '') + 'T12:00:00Z'), env.appUrl || '');
    const s = await resend(env, doFetch, { from: env.from, to: [to], reply_to: env.replyTo, subject: m.subject, text: m.text, html: m.html });
    await logMail(env, doFetch, 'prevenance_inactif', null, s.ok);
    if (s.ok) n++; else ko++;
  }
  await rpc(env, auth, doFetch, 'admin_inactive_warn_note', { p_sent: n });
  return json({ envoye: n, echecs: ko, reste: Array.isArray(rows) && rows.length >= 40 });
}

// ---------- 5.11.0 · n° 96 · e-mail au dirigeant d'un club absent (lot e-mails 2) ----------
// Envoyé par l'administrateur (double vérification), à l'adresse PUBLIÉE du club qu'il a trouvée, depuis le sous-domaine
// info.mypocketclub.fr (la réputation de notifications@ reste intacte) ; réponses sur contact@. La base vérifie la liste noire,
// « un envoi et une relance au plus », la limite du jour, et donne le nom du demandeur et le jeton de désinscription.
// Texte validé par Gaël le 13 novembre 2026 (claude/17-mails-types.md § 1), en tutoiement.
// 5.17.0 · n° 256 : corps commun de la recommandation et du démarchage ; seules la ou les phrases d'ouverture et le pied (motif,
// désinscription) changent. Recopié à l'identique dans recommander-club (vérifié par les tests).
export function pitchMail(open: string[], foot: string, link: string) {
  const text = `Bonjour,\n\n${open.join('\n\n')}\n\n${BRAND_LINE}. ${BRAND_PITCH}\n\n${TRY_FREE}\n\nPour en savoir plus ou inscrire ton club : https://mypocketclub.fr\nUne question ? Réponds simplement à ce message.\n\nSportivement,\nGaël Raveneau, mypocketclub\n\n—\n${foot}${link}\n\n${TEXT_FOOT}`;
  const html = mailLayout(`<p>Bonjour,</p>${open.map((x) => `<p>${escHtml(x)}</p>`).join('')}<p><b>${escHtml(BRAND_LINE)}.</b> ${escHtml(BRAND_PITCH)}</p><p><b>${escHtml(TRY_FREE)}</b></p>
<p><a href="https://mypocketclub.fr" style="display:inline-block;background:#2F5BFF;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:12px">Découvrir mypocketclub</a></p>
<p>Une question ? Réponds simplement à ce message.</p><p>Sportivement,<br><b>Gaël Raveneau</b>, mypocketclub</p>
<p style="color:#4A5068;font-size:13px;border-top:1px solid #D8DCEA;padding-top:10px;margin-top:20px">${escHtml(foot)}<a href="${escHtml(link)}" style="color:#4A5068">me désinscrire</a>.</p>`);
  return { text, html };
}
export function clubOutreachMail(d: { first_name?: string; last_name?: string; club?: string; city?: string; count?: number; relance?: boolean; source?: string; loan_dir?: string; loan_from?: string }, link: string) {
  // bêta 1.7.2 · n° 293 : demande née d'un prêt de joueur : un autre club (jamais le nom du coach ni du joueur)
  if (d.loan_dir) return loanOutreachMail(d, link);
  const who = [d.first_name, d.last_name].map((x) => String(x || '').trim()).filter(Boolean).join(' '), club = String(d.club || 'ton club'), city = String(d.city || '').trim(), n = Number(d.count) || 1;
  const p1 = `Un membre de ton club${who ? ', ' + who + ',' : ''} voudrait que ${club}${city ? ` (${city})` : ''} soit sur mypocketclub.${n > 1 ? ` ${n} membres de ton club ont fait cette demande.` : ''}`;
  const src = String(d.source || '').replace(/\s*\(.*\)$/, '').trim();
  const foot = `Tu reçois ce message parce qu\u2019un membre de ton club a demandé son arrivée sur mypocketclub${src ? ` ; nous avons trouvé cette adresse ici : ${src.toLowerCase()}` : ''}. Tu ne recevras rien d\u2019autre sans ton accord. Pour ne plus rien recevoir : `;
  const m = pitchMail(d.relance ? ['Je me permets de te relancer, une seule fois, au sujet de ce message.', p1] : [p1], foot, link);
  const subject = (d.relance ? 'Relance · ' : '') + 'Un membre de ton club voudrait utiliser mypocketclub';
  return { subject, ...m };
}
export function loanOutreachMail(d: { club?: string; city?: string; relance?: boolean; source?: string; loan_dir?: string; loan_from?: string }, link: string) {
  const club = String(d.club || 'ton club'), city = String(d.city || '').trim(), from = String(d.loan_from || 'un autre club').trim();
  const p1 = d.loan_dir === 'sortant'
    ? `${from} prête cette saison un de ses joueurs à ${club}${city ? ` (${city})` : ''}. ${from} organise sa vie de club avec mypocketclub.`
    : `Un de tes joueurs joue cette saison en prêt à ${from}, qui organise sa vie de club avec mypocketclub.`;
  const src = String(d.source || '').replace(/\s*\(.*\)$/, '').trim();
  const foot = `Tu reçois ce message parce qu\u2019un club qui accueille ou prête un joueur avec ton club utilise mypocketclub${src ? ` ; nous avons trouvé cette adresse ici : ${src.toLowerCase()}` : ''}. Aucune donnée de joueur n\u2019est transmise. Tu ne recevras rien d\u2019autre sans ton accord. Pour ne plus rien recevoir : `;
  const m = pitchMail(d.relance ? ['Je me permets de te relancer, une seule fois, au sujet de ce message.', p1, 'Si vous l\u2019utilisiez aussi, le prêt se suivrait des deux côtés.'] : [p1, 'Si vous l\u2019utilisiez aussi, le prêt se suivrait des deux côtés.'], foot, link);
  const subject = (d.relance ? 'Relance · ' : '') + `Un joueur en prêt avec ${from}`;
  return { subject, ...m };
}
async function sendClubOutreach(env: Env, auth: string, doFetch: typeof fetch, c: any) {
  if (typeof c?.request !== 'string') return json({ erreur: 'demande inconnue' }, 400);
  const relance = !!c?.relance;
  const p = await rpc(env, auth, doFetch, 'admin_outreach_prepare', { p_request: c.request, p_email: String(c?.email || '').slice(0, 160), p_source: String(c?.source || '').slice(0, 80), p_url: String(c?.url || '').slice(0, 300), p_relance: relance });
  const d = p.data || {}, to = String(d.email || ''), tok = String(d.token || '');
  if (!p.ok || !EMAIL.test(to) || !/^[a-f0-9]{32,80}$/.test(tok)) {
    const msg = String(d?.message || '');
    return json({ erreur: msg || 'envoi refusé' }, /Limite/i.test(msg) ? 429 : 403);
  }
  const link = (env.appUrl || 'https://angeck.github.io/mon-blason/').replace(/#.*$/, '') + '#desinscription=' + tok;
  const m = clubOutreachMail(d, link);
  const s = await resend(env, doFetch, { from: env.infoFrom || 'mypocketclub <bonjour@info.mypocketclub.fr>', to: [to], reply_to: env.replyTo, subject: m.subject, text: m.text, html: m.html,
    headers: { 'List-Unsubscribe': `<${link}>` } });
  await logMail(env, doFetch, 'information', null, s.ok);
  if (!s.ok) { await rpc(env, auth, doFetch, 'admin_outreach_failed', { p_outreach: d.outreach, p_relance: relance }); return json({ erreur: 'Resend a refusé l’envoi', detail: s.detail }, 502); }
  return json({ envoye: true, relance });
}

// ---------- bêta 1.8.0 · n° 298 · prêt d'un joueur : e-mail au président de l'autre club ----------
// Un e-mail par prêt, demandé par l'application juste après l'enregistrement (ou « Réessayer »). La base vérifie les droits
// (bureau, coach de l'équipe du joueur), la liste noire, le plafond du club (1 par jour, 10 le jour accordé par l'administrateur)
// et la limite du jour, puis RÉSERVE l'envoi (loan_mail_prepare) ; après Resend, « envoyé » ou « échec » (loan_mail_finish).
// Contenu (Gaël, 24 novembre) : le texte de la demande, « Prénom N. » du joueur, jamais le nom du coach ; charte et slogan
// seulement, aucune publicité. Réponses vers le contact des rencontres du club qui déclare s'il montre son e-mail, sinon contact@.
// bêta 2.7.0 · n° 293 et 298 : un prêt groupé (plusieurs joueurs prêtés au même club d'un coup) part dans un seul e-mail (d.players)
const listFr = (l: string[]) => (l.length <= 1 ? l.join('') : l.slice(0, -1).join(', ') + ' et ' + l[l.length - 1]);
export function loanMail(d: { first_name?: string; player?: string; players?: string[]; dir?: string; season?: string; club?: string; other?: string; other_city?: string; mpc?: boolean; reply?: string | null }, link: string) {
  const first = String(d.first_name || '').trim(), hello = first ? `Bonjour ${first},` : 'Bonjour,';
  const club = String(d.club || 'un club').trim(), other = String(d.other || 'ton club').trim(), season = String(d.season || '').trim();
  const names = (Array.isArray(d.players) ? d.players : []).map((x) => String(x || '').trim()).filter(Boolean).slice(0, 20);
  const many = names.length > 1, who = many ? listFr(names) : String(names[0] || d.player || 'un joueur').trim();
  const out = d.dir === 'sortant', when = season ? ` pour la saison ${season}` : ' pour la saison';
  const p1 = out
    ? `${club} prête ${who} à ${other}${when}. ${many ? 'Leurs licences restent' : 'Sa licence reste'} à ${club}.`
    : `${who}, ${many ? 'licenciés' : 'licencié'} à ${other}, ${many ? 'jouent' : 'joue'}${season ? ` pour la saison ${season}` : ' cette saison'} en prêt à ${club}. ${many ? 'Leurs licences restent' : 'Sa licence reste'} à ${other}.`;
  const q = many ? 'ces prêts' : 'ce prêt';
  const p2 = d.reply ? `Une question sur ${q} ? Réponds simplement à cet e-mail : ta réponse arrive au club ${club}.` : `Une question sur ${q} ? Réponds simplement à cet e-mail : nous la transmettons au club ${club}.`;
  const why = d.mpc
    ? `Tu reçois cet e-mail parce que tu es président de ${other} sur mypocketclub, l'application que ${club} utilise pour ses prêts. Pour ne plus recevoir d'e-mail de mypocketclub : `
    : `Tu reçois cet e-mail parce que ${club} t'a indiqué comme président de ${other} pour ${q}. mypocketclub, l'application que ${club} utilise, garde ton adresse le temps ${many ? 'des prêts' : 'du prêt'}, au plus jusqu'à la fin de la saison, puis l'efface. Pour ne plus recevoir d'e-mail de mypocketclub : `;
  const subject = (many
    ? (out ? `Prêt de ${names.length} joueurs : ils jouent à ${other} cette saison` : `Prêt de ${names.length} joueurs : ils jouent à ${club} cette saison`)
    : (out ? `Prêt de joueur : ${who} joue à ${other} cette saison` : `Prêt de joueur : ${who} joue à ${club} cette saison`)).replace(/[\r\n]/g, ' ').slice(0, 120);
  const text = `${hello}\n\n${p1}\n\n${p2}\n\n--\n${why}${link}\n\n${TEXT_FOOT}`;
  const html = mailLayout(`<p>${escHtml(hello)}</p><p>${escHtml(p1)}</p><p>${escHtml(p2)}</p>
<p style="color:#4A5068;font-size:13px;border-top:1px solid #D8DCEA;padding-top:10px;margin-top:20px">${escHtml(why)}<a href="${escHtml(link)}" style="color:#4A5068">me désinscrire</a>.</p>`);
  return { subject, text, html };
}
async function sendLoanMail(env: Env, auth: string, doFetch: typeof fetch, c: any) {
  if (typeof c?.loan !== 'string' || !/^[0-9a-f-]{36}$/.test(c.loan)) return json({ erreur: 'prêt inconnu' }, 400);
  const p = await rpc(env, auth, doFetch, 'loan_mail_prepare', { p_loan: c.loan });
  const d = p.data || {}, to = String(d.email || ''), tok = String(d.token || '');
  if (!p.ok || !EMAIL.test(to) || !/^[a-f0-9]{32,80}$/.test(tok)) {
    const msg = String(d?.message || '');
    return json({ erreur: msg || 'envoi refusé' }, /Limite/i.test(msg) ? 429 : 403);
  }
  const link = (env.appUrl || 'https://angeck.github.io/mon-blason/').replace(/#.*$/, '') + '#desinscription=' + tok;
  const m = loanMail(d, link);
  const reply = typeof d.reply === 'string' && EMAIL.test(d.reply) ? d.reply : env.replyTo;
  const s = await resend(env, doFetch, { from: env.from, to: [to], reply_to: reply, subject: m.subject, text: m.text, html: m.html, headers: { 'List-Unsubscribe': `<${link}>` } });
  await logMail(env, doFetch, 'pret', typeof d.club_id === 'string' ? d.club_id : null, s.ok);
  await rpc(env, auth, doFetch, 'loan_mail_finish', { p_loan: c.loan, p_ok: s.ok, p_error: s.ok ? null : s.detail });
  if (!s.ok) return json({ erreur: 'Le service d’e-mails a refusé l’envoi', detail: s.detail }, 502);
  return json({ envoye: true });
}

// ---------- 5.17.0 · n° 257 · « ta demande est validée », seulement sans notification ----------
// La base met l'e-mail en attente quand aucun appareil de la personne n'a les notifications (notify_validated) ;
// l'application de la personne qui valide demande l'envoi juste après. Adresses lues avec la clé du serveur, 20 au plus.
// E-mail de service (il concerne le compte), sans lien de désinscription.
export function validatedMail(kind: string, first: string, club: string, label: string, appUrl: string) {
  const hello = first ? `Bonjour ${first},` : 'Bonjour,', link = (appUrl || 'https://mypocketclub.fr/').replace(/#.*$/, '');
  const isClub = kind === 'club';
  const p1 = isClub ? `Bonne nouvelle : ${club} est validé par mypocketclub. Tout est ouvert pour ton club, y compris l\u2019envoi des convocations.`
    : `Bonne nouvelle : ta demande pour rejoindre ${club}${label ? ` (${label})` : ''} est validée.`;
  const p2 = isClub ? 'Tu peux maintenant inviter ton bureau, tes coachs et tes équipes.' : 'Tu as maintenant accès à l\u2019agenda, aux messages et aux convocations de ton équipe.';
  const why = 'Tu reçois cet e-mail parce que les notifications ne sont pas activées sur ton téléphone. Active-les dans Mon compte pour être prévenu plus vite.';
  const text = `${hello}\n\n${p1}\n\n${p2}\n\nOuvrir mypocketclub : ${link}\n\n${why}\n\n--\n${TEXT_FOOT}`;
  const html = mailLayout(`<p>${escHtml(hello)}</p><p>${escHtml(p1)}</p><p>${escHtml(p2)}</p>
<p><a href="${escHtml(link)}" style="display:inline-block;background:#2F5BFF;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 18px;border-radius:12px">Ouvrir mypocketclub</a></p>
<p style="color:#4A5068;font-size:13px">${escHtml(why)}</p>`);
  const subject = (isClub ? `${club} est validé par mypocketclub` : `Bienvenue à ${club} : ta demande est validée`).replace(/[\r\n]/g, ' ').slice(0, 120);
  return { subject, text, html };
}
async function sendValidated(env: Env, doFetch: typeof fetch) {
  if (!env.service) return json({ erreur: 'clé du serveur absente' }, 500);
  const r = await doFetch(env.url + '/rest/v1/rpc/validation_mails_take', { method: 'POST', headers: svcHeaders(env.service), body: '{}' });
  const rows = r.ok ? await r.json().catch(() => []) : [];
  let n = 0;
  for (const x of Array.isArray(rows) ? rows.slice(0, 20) : []) {
    const to = String(x?.email || '');
    if (!EMAIL.test(to)) continue;
    const m = validatedMail(String(x?.kind || ''), String(x?.first_name || '').slice(0, 40), String(x?.club || 'ton club').slice(0, 80), String(x?.label || '').slice(0, 80), env.appUrl || '');
    const s = await resend(env, doFetch, { from: env.from, to: [to], reply_to: env.replyTo, subject: m.subject, text: m.text, html: m.html });
    await logMail(env, doFetch, 'validation', null, s.ok);
    if (s.ok) n++;
  }
  return json({ envoye: n });
}

// Qui appelle ? (le jeton de la personne connectée, vérifié par Supabase)
async function caller(env: Env, auth: string, doFetch: typeof fetch) {
  const h = { apikey: env.anon, Authorization: auth };
  const u = await doFetch(env.url + '/auth/v1/user', { headers: h });
  if (!u.ok) return null;
  const user = await u.json();
  const a = await doFetch(env.url + '/rest/v1/rpc/is_app_admin', { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: '{}' });
  const admin = a.ok ? (await a.json()) === true : false;
  const p = await doFetch(env.url + '/rest/v1/rpc/my_profile', { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: '{}' });
  const prof = p.ok ? await p.json() : null;
  return { email: String(user?.email || ''), admin, name: String(prof?.first_name || '') };
}

export async function handle(req: Request, env: Env, doFetch: typeof fetch = fetch, now = new Date()) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ erreur: 'méthode refusée' }, 405);
  const auth = req.headers.get('Authorization') || '';
  if (!/^Bearer\s+\S+/.test(auth)) return json({ erreur: 'connexion demandée' }, 401);
  if (!env.resendKey) return json({ erreur: 'clé RESEND_API_KEY manquante dans les Secrets' }, 500);
  const who = await caller(env, auth, doFetch);
  if (!who || !who.email) return json({ erreur: 'connexion demandée' }, 401);
  let body: any = {}; try { body = await req.json(); } catch { /* corps vide */ }
  if (body?.convocation) return sendConvocation(env, auth, doFetch, who, body.convocation, now); // n° 112, 124
  if (body?.new_device) return sendNewDevice(env, auth, doFetch, who, body.new_device, now); // n° 147
  if (body?.parent_invite) return sendParentInvite(env, auth, doFetch, body.parent_invite); // 5.3.0
  if (body?.validation_reminders) return sendValidationReminders(env, doFetch); // 5.4.0 · n° 182
  if (body?.validated) return sendValidated(env, doFetch); // 5.17.0 · n° 257
  if (body?.attestation) return sendAttestation(env, auth, doFetch, body.attestation); // 5.11.0 · n° 207
  if (body?.loan_mail) return sendLoanMail(env, auth, doFetch, body.loan_mail); // bêta 1.8.0 · n° 298
  if (body?.club_outreach) return who.admin ? sendClubOutreach(env, auth, doFetch, body.club_outreach) : json({ erreur: 'réservé à l’administrateur de mypocketclub' }, 403); // 5.11.0 · n° 96
  if (body?.inactive_warnings) return who.admin ? sendInactiveWarnings(env, auth, doFetch) : json({ erreur: 'réservé à l’administrateur de mypocketclub' }, 403); // 5.11.0 · n° 187
  if (!body?.test) return json({ erreur: 'seul l’e-mail de test, une convocation, une invitation, une attestation ou un rappel peuvent partir' }, 400);
  if (!who.admin) return json({ erreur: 'réservé à l’administrateur de mypocketclub' }, 403);
  const m = testMail(who.name, now);
  const r = await doFetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: 'Bearer ' + env.resendKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.from, to: [who.email], reply_to: env.replyTo, subject: m.subject, text: m.text, html: m.html }),
  });
  const out = await r.json().catch(() => ({}));
  await logMail(env, doFetch, 'test', null, r.ok);
  if (!r.ok) return json({ erreur: 'Resend a refusé l’envoi', detail: String(out?.message || r.status).slice(0, 200) }, 502);
  return json({ envoye: true, to: who.email, id: out?.id || null });
}

// Point d'entrée dans Supabase
declare const Deno: any;
if (typeof Deno !== 'undefined' && Deno.serve) {
  Deno.serve((req: Request) => handle(req, {
    url: Deno.env.get('SUPABASE_URL') || '', anon: Deno.env.get('SUPABASE_ANON_KEY') || '', resendKey: Deno.env.get('RESEND_API_KEY') || '',
    from: Deno.env.get('MAIL_FROM') || 'mypocketclub <notifications@mypocketclub.fr>', replyTo: Deno.env.get('MAIL_REPLY_TO') || 'contact@mypocketclub.fr', appUrl: Deno.env.get('APP_URL') || 'https://angeck.github.io/mon-blason/', infoFrom: Deno.env.get('MAIL_INFO_FROM') || 'mypocketclub <bonjour@info.mypocketclub.fr>', service: (() => { try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || ''; } catch { return ''; } })() || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '',
  }).catch((e) => json({ erreur: String((e as Error)?.message || e) }, 500)));
}
