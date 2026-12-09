// mypocketclub · bêta 2.9.12 · n° 359 suite (Gaël, 9 décembre 2026, 17 h 14) : e-mail d'invitation à créer son club.
// Depuis Admin › À traiter › Demandes de test, l'administrateur prépare l'invitation (prénom, nom, nom du club, sport, présidente ou
// président). Cette fonction l'enregistre par admin_test_invite (avec le jeton de l'administrateur : la base vérifie qu'il l'est), puis envoie
// par Resend un e-mail aux couleurs de mypocketclub, avec un lien qui ouvre l'application et remplit tout (il ne reste que le mot de passe).
// Le lien : <adresse du site>#creer=<données en base64url> (jeton du lien, club, sport, e-mail, prénom, nom, présidente ou président).
// Secrets : RESEND_API_KEY (déjà là pour envoyer-email) ; MAIL_FROM facultatif. SUPABASE_URL, SUPABASE_ANON_KEY et la clé du serveur
// (compteur des e-mails) sont fournis par Supabase. « Verify JWT » activé. Aucune bibliothèque extérieure.
// v2 (9 décembre, 17 h 45) : le lien de secours n'est plus écrit en entier (trop long, il élargissait l'e-mail sur téléphone) : « Ouvre ce lien ».

export type Env = { url: string; anon: string; resendKey: string; from: string; service?: string };
export const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', ...CORS } });
const escHtml = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
// seules adresses de l'application acceptées pour le lien (sinon le vrai site)
const SITES = ['https://mypocketclub.fr/', 'https://angeck.github.io/mon-blason/'];
export const siteOf = (base: unknown) => (SITES.includes(String(base || '')) ? String(base) : SITES[0]);

// même mise en page que les autres e-mails (recopiée d'envoyer-email : une fonction Edge ne peut pas importer l'autre)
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

export function b64url(s: string) {
  const bytes = new TextEncoder().encode(s); let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function inviteLink(site: string, d: { token: string; club: string; sport: string; email: string; first?: string; last?: string; title: string }) {
  return site + '#creer=' + b64url(JSON.stringify({ t: d.token, c: d.club, s: d.sport, e: d.email, f: d.first || '', l: d.last || '', g: d.title }));
}
const NUM = (n: number) => `<span style="display:inline-block;width:26px;height:26px;border-radius:13px;background:#2F5BFF;color:#FFFFFF;font-weight:bold;text-align:center;line-height:26px;font-size:14px">${n}</span>`;
export function inviteMail(d: { club: string; sport: string; email: string; first?: string; title: string }, link: string) {
  const fem = d.title === 'presidente', role = fem ? 'la présidente' : 'le président', sport = String(d.sport || '').replace('-ball', '');
  const hello = d.first ? `Bonjour ${d.first},` : 'Bonjour,';
  const subject = `${d.club} t’attend sur mypocketclub`.slice(0, 140);
  const steps = [
    'Touche le bouton : ton nom, ton adresse e-mail, le nom du club et le sport sont déjà remplis.',
    'Choisis ton mot de passe et accepte les conditions, puis confirme ton adresse avec l’e-mail que tu vas recevoir.',
    `Touche « Créer mon club » : tu deviens ${role} de ${d.club}.`,
  ];
  const text = `${hello}\n\nMerci pour ta demande : ${d.club} (${sport}) est prêt à être créé sur mypocketclub.\n\n${steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}\n\nCréer ${d.club} : ${link}\n\nEnsuite, tu crées les équipes et tu invites les membres. Je valide le club de mon côté, ce qui ouvre l’envoi des convocations.\n\nÀ bientôt,\nGaël, mypocketclub\n\nUne question ? Réponds simplement à cet e-mail.\n\nTout ton club dans ta poche · https://mypocketclub.fr`;
  const html = mailLayout(`<p>${escHtml(hello)}</p>
<p>Merci pour ta demande : <b>${escHtml(d.club)}</b> (${escHtml(sport)}) est prêt à être créé sur mypocketclub.</p>
<p style="text-align:center;margin:20px 0 22px"><a href="${escHtml(link)}" style="display:inline-block;background:#2F5BFF;color:#FFFFFF;text-decoration:none;font-weight:bold;font-size:17px;padding:14px 28px;border-radius:999px">Créer ${escHtml(d.club)}</a></p>
<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;margin:4px 0 14px">${steps.map((s, i) => `<tr><td style="width:36px;vertical-align:top;padding:6px 0">${NUM(i + 1)}</td><td style="padding:6px 0">${escHtml(s)}</td></tr>`).join('')}</table>
<p>Ensuite, tu crées les équipes et tu invites les membres. Je valide le club de mon côté, ce qui ouvre l’envoi des convocations.</p>
<p>À bientôt,<br><b>Gaël</b>, mypocketclub</p>
<p style="color:#4A5068;font-size:14px">Une question ? Réponds simplement à cet e-mail.</p>
<p style="color:#4A5068;font-size:12px">Le bouton ne marche pas ? <a href="${escHtml(link)}" style="color:#2F5BFF">Ouvre ce lien</a>.</p>`);
  return { subject, text, html };
}

const svcHeaders = (service: string) => ({ apikey: service, 'Content-Type': 'application/json', ...(service.startsWith('eyJ') ? { Authorization: 'Bearer ' + service } : {}) });

export async function handle(req: Request, env: Env, doFetch: typeof fetch = fetch) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ erreur: 'méthode refusée' }, 405);
  const auth = req.headers.get('Authorization') || '';
  if (!/^Bearer\s+\S+/.test(auth)) return json({ erreur: 'connexion demandée' }, 401);
  if (!env.resendKey) return json({ erreur: 'clé RESEND_API_KEY manquante dans les Secrets' }, 500);
  let body: any = {}; try { body = await req.json(); } catch { /* corps vide */ }
  // la base enregistre l'invitation et vérifie que l'appelant est l'administrateur
  const r = await doFetch(env.url + '/rest/v1/rpc/admin_test_invite', { method: 'POST', headers: { apikey: env.anon, Authorization: auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_id: body?.id ?? null, p_club: body?.club ?? '', p_sport: body?.sport ?? '', p_title: body?.title ?? '', p_first: body?.first ?? '', p_last: body?.last ?? '' }) });
  const d = await r.json().catch(() => null);
  if (!r.ok || !d?.token) return json({ erreur: String(d?.message || 'Invitation impossible pour le moment') }, r.status === 401 ? 401 : 400);
  if (!d.mail_ok) return json({ erreur: 'Quota d’e-mails du jour presque atteint : réessaie demain.' }, 429);
  const link = inviteLink(siteOf(body?.base), d);
  const m = inviteMail(d, link);
  let ok = false, detail = '';
  try {
    const s = await doFetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: 'Bearer ' + env.resendKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.from, to: [d.email], reply_to: d.reply_to || undefined, subject: m.subject, text: m.text, html: m.html }) });
    ok = s.ok; if (!ok) { const o = await s.json().catch(() => ({})); detail = String(o?.message || s.status).slice(0, 200); }
  } catch (e) { detail = String((e as Error)?.message || e).slice(0, 200); }
  if (env.service) { try { await doFetch(env.url + '/rest/v1/rpc/mail_log_add', { method: 'POST', headers: svcHeaders(env.service), body: JSON.stringify({ p_kind: 'invitation_club', p_club: null, p_ok: ok }) }); } catch { /* le compteur ne bloque rien */ } }
  if (!ok) return json({ erreur: 'Resend a refusé l’envoi', detail }, 502);
  return json({ envoye: true, to: d.email });
}

declare const Deno: any;
if (typeof Deno !== 'undefined' && Deno.serve) {
  Deno.serve((req: Request) => handle(req, {
    url: Deno.env.get('SUPABASE_URL') || '', anon: Deno.env.get('SUPABASE_ANON_KEY') || '', resendKey: Deno.env.get('RESEND_API_KEY') || '',
    from: Deno.env.get('MAIL_FROM') || 'mypocketclub <notifications@mypocketclub.fr>',
    service: (() => { try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || ''; } catch { return ''; } })() || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '',
  }).catch((e) => json({ erreur: String((e as Error)?.message || e) }, 500)));
}
