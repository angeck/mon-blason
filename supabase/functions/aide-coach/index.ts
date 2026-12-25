// mypocketclub · bêta 2.9.19 · n° 376 (Gaël, 25 décembre 2026) : un coach a touché « Je veux aider » (Carnet du coach pas encore ouvert pour
// son sport) : un e-mail prévient Gaël ; « Répondre » écrit au coach. La proposition est déjà rangée (coach_help_send, Admin › À traiter).
// Le navigateur n'envoie que le club : le texte, le nom et l'adresse viennent de la base (coach_help_mail_take, clé du serveur), après
// vérification du compte. Un e-mail par heure au plus par personne. Compté dans le journal (type « aide_coach »).
// Nom de la fonction : aide-coach. « Verify JWT » activé. Secrets : RESEND_API_KEY (déjà là) ; MAIL_FROM facultatif.

export type Env = { url: string; anon: string; resendKey: string; from: string; service: string };
export const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', ...CORS } });
const escHtml = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const one = (s: unknown) => String(s ?? '').replace(/[\r\n<>"]+/g, ' ').trim();
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/, UUID = /^[0-9a-f-]{36}$/i;
const svcHeaders = (service: string) => ({ apikey: service, 'Content-Type': 'application/json', ...(service.startsWith('eyJ') ? { Authorization: 'Bearer ' + service } : {}) });
const LOGO_URL = 'https://mypocketclub.fr/img/logo-mypocketclub-mail.png', SLOGAN = 'Tout ton club dans ta poche';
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

export function helpMail(d: { name: string; email: string; club: string; city?: string; sport: string; body?: string; review?: boolean }) {
  const subject = `Un coach veut aider · ${one(d.sport)} · ${one(d.club)}`.slice(0, 140);
  const lines: [string, string][] = [['Coach', d.name || 'Coach'], ['Club', [d.club, d.city].filter(Boolean).join(' · ')], ['Sport', d.sport], ['Relire des exercices', d.review ? 'Oui' : 'Non'], ['Pour répondre', d.email]];
  const said = String(d.body || '').trim();
  const text = `Bonjour,\n\nUn coach propose son aide pour préparer le Carnet du coach.\n\n${lines.map(([a, b]) => `${a} : ${b}`).join('\n')}\n${said ? `\nCe qui lui servirait le plus :\n${said}\n` : ''}\n« Répondre » écrit à ce coach. La demande est aussi dans l'espace admin (À traiter).\n\n${SLOGAN} · https://mypocketclub.fr`;
  const html = mailLayout(`<p>Bonjour,</p><p>Un coach propose son aide pour préparer le Carnet du coach.</p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;margin:8px 0 12px">${lines.map(([a, b]) => `<tr><td style="padding:6px 0;color:#4A5068;width:38%">${escHtml(a)}</td><td style="padding:6px 0;font-weight:bold">${escHtml(b)}</td></tr>`).join('')}</table>
${said ? `<p style="margin:0 0 4px;color:#4A5068">Ce qui lui servirait le plus :</p><p style="margin:0 0 12px;padding:10px 14px;background:#F7F8FC;border-left:4px solid #2F5BFF;white-space:pre-wrap">${escHtml(said)}</p>` : ''}
<p style="color:#4A5068;font-size:13px">« Répondre » écrit à ce coach. La demande est aussi dans l'espace admin (À traiter), gardée 1 an.</p>`);
  return { subject, text, html };
}

export async function handle(req: Request, env: Env, doFetch: typeof fetch = fetch) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ erreur: 'méthode refusée' }, 405);
  if (!env.service || !env.resendKey) return json({ erreur: 'réglage manquant' }, 503);
  const auth = req.headers.get('Authorization') || '';
  let body: any = {}; try { body = await req.json(); } catch { /* corps vide */ }
  if (!auth || !UUID.test(String(body?.club || ''))) return json({ erreur: 'demande incomplète' }, 400);
  const u = await doFetch(env.url + '/auth/v1/user', { headers: { apikey: env.anon, Authorization: auth } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!u?.id) return json({ erreur: 'connexion requise' }, 401);
  const r = await doFetch(env.url + '/rest/v1/rpc/coach_help_mail_take', { method: 'POST', headers: svcHeaders(env.service), body: JSON.stringify({ p_user: u.id, p_club: body.club }) });
  const d: any = r.ok ? await r.json().catch(() => null) : null;
  const to = (Array.isArray(d?.to) ? d.to : []).map(String).filter((x: string) => EMAIL.test(x));
  if (!d || !d.mail_ok || !to.length) return json({ envoye: false }); // déjà prévenu, limite du jour : la demande reste dans l'espace admin
  const m = helpMail(d); let ok = false;
  try {
    const s = await doFetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + env.resendKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.from, to, ...(EMAIL.test(String(d.email || '')) ? { reply_to: d.email } : {}), subject: m.subject, text: m.text, html: m.html }) });
    ok = s.ok;
  } catch { ok = false; }
  try { await doFetch(env.url + '/rest/v1/rpc/mail_log_add', { method: 'POST', headers: svcHeaders(env.service), body: JSON.stringify({ p_kind: 'aide_coach', p_club: body.club, p_ok: ok }) }); } catch { /* le compteur ne bloque rien */ }
  return json({ envoye: ok });
}

declare const Deno: any;
if (typeof Deno !== 'undefined' && Deno.serve) {
  Deno.serve((req: Request) => handle(req, {
    url: Deno.env.get('SUPABASE_URL') || '', resendKey: Deno.env.get('RESEND_API_KEY') || '',
    anon: (() => { try { return JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') || '{}').default || ''; } catch { return ''; } })() || Deno.env.get('SUPABASE_ANON_KEY') || '',
    from: Deno.env.get('MAIL_FROM') || 'mypocketclub <notifications@mypocketclub.fr>',
    service: (() => { try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || ''; } catch { return ''; } })() || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '',
  }).catch(() => json({ erreur: 'envoi impossible' }, 500)));
}
