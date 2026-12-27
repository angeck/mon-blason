// mypocketclub · bêta 1.9.2 (Gaël, 29 novembre 2026) : « Demander un test » sur mypocketclub.fr/accueil.html.
// Un visiteur sans compte laisse le nom de son club, le sport, son rôle et son e-mail.
// Nom de la fonction : demande-test. **« Verify JWT » DÉSACTIVÉ** (un visiteur n'a pas de jeton de connexion) :
// la protection est faite ici, dans cet ordre :
//   1. anti-robots Cloudflare Turnstile (secret TURNSTILE_SECRET, obligatoire : sans lui, rien ne part) ;
//   2. la base (test_request_take, clé du serveur) : 3 demandes par visiteur et par jour (empreinte de l'adresse IP seulement),
//      30 en tout par jour ; la demande est gardée 1 an et l'administrateur est notifié (Admin › À traiter) ;
//   3. un e-mail aux administrateurs, depuis notifications@ ; « Répondre » écrit au visiteur. Compté (type « demande_test »).
// Secrets (Supabase → Edge Functions → Secrets) : RESEND_API_KEY, TURNSTILE_SECRET (déjà là). Facultatif : MAIL_FROM.

export type Env = { url: string; resendKey: string; service: string; turnstile: string; from: string };
export const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', ...CORS } });
const escHtml = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
export const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const clean = (s: unknown, n: number) => String(s ?? '').replace(/[\r\n<>"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const svcHeaders = (service: string) => ({ apikey: service, 'Content-Type': 'application/json', ...(service.startsWith('eyJ') ? { Authorization: 'Bearer ' + service } : {}) });
export const SPORTS = ['Basket', 'Volley', 'Handball', 'Football', 'Rugby', 'Autre']; // n° 383 : même liste que js/sports.js (noms courts), plus « Autre »
export const ROLES = ['Président', 'Membre du bureau', 'Coach', 'Parent', 'Autre'];

export const LOGO_URL = 'https://mypocketclub.fr/img/logo-mypocketclub-mail.png';
function mailLayout(body: string) {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"></head>
<body style="margin:0;padding:0;background:#E9ECF5">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#E9ECF5"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#FFFFFF;border-radius:20px;font-family:Arial,Helvetica,sans-serif;color:#11162E">
<tr><td style="padding:24px 28px 18px;border-bottom:4px solid #FFC93C"><a href="https://mypocketclub.fr"><img src="${LOGO_URL}" width="200" height="42" alt="mypocketclub" style="display:block;border:0;width:200px;height:42px"></a></td></tr>
<tr><td style="padding:24px 28px 8px;font-size:16px;line-height:1.5;color:#11162E">${body}</td></tr>
<tr><td style="padding:14px 28px 22px;border-top:1px solid #D8DCEA;font-size:12px;line-height:1.5;color:#4A5068">Tout ton club dans ta poche · <a href="https://mypocketclub.fr" style="color:#4A5068">mypocketclub.fr</a></td></tr>
</table></td></tr></table></body></html>`;
}
export function testMail(t: { club: string; sport: string; role: string; email: string }) {
  const subject = `Demande de test · ${t.club}`.slice(0, 140);
  const lines: [string, string][] = [['Club', t.club], ['Sport', t.sport || '—'], ['Rôle au club', t.role || '—'], ['Pour répondre', t.email]];
  const text = `Bonjour,\n\nUn club veut tester mypocketclub (demande faite sur la page d'accueil).\n\n${lines.map(([a, b]) => `${a} : ${b}`).join('\n')}\n\n« Répondre » écrit à cette personne. La demande est aussi dans l'espace admin (À traiter).\n\nTout ton club dans ta poche · https://mypocketclub.fr`;
  const html = mailLayout(`<p>Bonjour,</p><p>Un club veut tester mypocketclub (demande faite sur la page d'accueil).</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;margin:8px 0 12px">${lines.map(([a, b]) => `<tr><td style="padding:6px 0;color:#4A5068;width:38%">${escHtml(a)}</td><td style="padding:6px 0;font-weight:bold">${escHtml(b)}</td></tr>`).join('')}</table>
<p style="color:#4A5068;font-size:13px">« Répondre » écrit à cette personne. La demande est aussi dans l'espace admin (À traiter), gardée 1 an.</p>`);
  return { subject, text, html };
}

export async function handle(req: Request, env: Env, doFetch: typeof fetch = fetch) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ erreur: 'méthode refusée' }, 405);
  if (!env.service || !env.turnstile) return json({ erreur: 'Formulaire pas encore ouvert (réglage manquant).' }, 503);
  let body: any = {}; try { body = await req.json(); } catch { /* corps vide */ }
  const club = clean(body?.club, 120), email = clean(body?.email, 160).toLowerCase(), token = String(body?.captcha || '');
  const sport = SPORTS.includes(String(body?.sport)) ? String(body.sport) : '', role = ROLES.includes(String(body?.role)) ? String(body.role) : '';
  if (club.length < 2) return json({ erreur: 'Indique le nom de ton club.' }, 400);
  if (!EMAIL.test(email)) return json({ erreur: 'Adresse e-mail à vérifier.' }, 400);
  if (!body?.consent) return json({ erreur: 'Coche « J’accepte que mypocketclub me recontacte ».' }, 400);
  if (!token) return json({ erreur: 'Vérification anti-robot manquante : réessaie.' }, 400);
  const ip = req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || '';
  // 1. Turnstile (Cloudflare)
  const form = new URLSearchParams({ secret: env.turnstile, response: token }); if (ip) form.set('remoteip', ip);
  const ts = await doFetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form }).then((r) => r.json()).catch(() => null);
  if (!ts?.success) return json({ erreur: 'La vérification anti-robot a échoué : réessaie.' }, 403);
  // 2. la base range la demande et prévient l'administrateur dans mpc
  const r = await doFetch(env.url + '/rest/v1/rpc/test_request_take', { method: 'POST', headers: svcHeaders(env.service),
    body: JSON.stringify({ p_club: club, p_sport: sport, p_role: role, p_email: email, p_ip: ip }) });
  const t = await r.json().catch(() => null);
  if (!r.ok || !t?.id) { const msg = String(t?.message || ''); return json({ erreur: msg || 'Demande impossible pour le moment : réessaie plus tard.' }, /Limite/i.test(msg) ? 429 : 400); }
  // 3. l'e-mail aux administrateurs (la demande est déjà rangée : un refus ne la perd pas)
  const to = (Array.isArray(t.admins) ? t.admins : []).map(String).filter((x: string) => EMAIL.test(x));
  if (env.resendKey && t.mail_ok && to.length) {
    const m = testMail({ club, sport, role, email });
    let ok = false;
    try {
      const s = await doFetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + env.resendKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: env.from, to, reply_to: email, subject: m.subject, text: m.text, html: m.html }) });
      ok = s.ok;
    } catch { ok = false; }
    try { await doFetch(env.url + '/rest/v1/rpc/mail_log_add', { method: 'POST', headers: svcHeaders(env.service), body: JSON.stringify({ p_kind: 'demande_test', p_club: null, p_ok: ok }) }); } catch { /* le compteur ne bloque rien */ }
  }
  return json({ envoye: true });
}

declare const Deno: any;
if (typeof Deno !== 'undefined' && Deno.serve) {
  Deno.serve((req: Request) => handle(req, {
    url: Deno.env.get('SUPABASE_URL') || '', resendKey: Deno.env.get('RESEND_API_KEY') || '', turnstile: Deno.env.get('TURNSTILE_SECRET') || '',
    from: Deno.env.get('MAIL_FROM') || 'mypocketclub <notifications@mypocketclub.fr>',
    service: (() => { try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || ''; } catch { return ''; } })() || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '',
  }).catch((e) => json({ erreur: String((e as Error)?.message || e) }, 500)));
}
