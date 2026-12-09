// mypocketclub · bêta 2.9.12 : tests de la fonction Edge « inviter-club » (sans réseau : faux fetch, données fictives)
import { handle, inviteLink, inviteMail, siteOf } from '../supabase/functions/inviter-club/index.ts';

const R = []; const check = (n, c) => R.push([n, !!c]);
const ENV = { url: 'https://x.supabase.co', anon: 'anon', resendKey: 're_test', service: 'sb_secret_test', from: 'mypocketclub <notifications@mypocketclub.fr>' };
const D = { email: 'marie@exemple.invalid', club: 'ASLJL', sport: 'Volley-ball', title: 'presidente', first: 'Marie', last: 'Essai', token: 'a'.repeat(64), reply_to: 'admin@exemple.invalid', mail_ok: true };
function fake(o = {}) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push([String(url), init]);
    if (String(url).includes('/rpc/admin_test_invite')) return o.rpcErr ? new Response(JSON.stringify({ message: o.rpcErr }), { status: 400 }) : new Response(JSON.stringify({ ...D, mail_ok: o.mailOk !== false }));
    if (String(url).includes('api.resend.com')) return new Response('{}', { status: o.resend || 200 });
    return new Response('null');
  };
  return { f, calls };
}
const req = (body, auth = 'Bearer jwt') => new Request('https://f/inviter-club', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}) }, body: JSON.stringify(body) });
const BODY = { id: 'r1', club: 'ASLJL', sport: 'Volley-ball', title: 'presidente', first: 'Marie', last: 'Essai', base: 'https://mypocketclub.fr/' };

let t = fake(); let r = await handle(req(BODY), ENV, t.f); let b = await r.json();
check('invitation envoyée', r.status === 200 && b.envoye && b.to === D.email);
const rpc = t.calls.find((c) => c[0].includes('admin_test_invite'));
check('la base reçoit tout, avec le jeton de l’administrateur', rpc && rpc[1].headers.Authorization === 'Bearer jwt' && JSON.parse(rpc[1].body).p_title === 'presidente' && JSON.parse(rpc[1].body).p_first === 'Marie');
const m = JSON.parse(t.calls.find((c) => c[0].includes('resend'))[1].body);
check('e-mail à la présidente, réponse vers l’administrateur, objet avec le club', m.to[0] === D.email && m.reply_to === D.reply_to && m.subject === 'ASLJL t’attend sur mypocketclub');
check('e-mail aux couleurs : logo, bouton « Créer ASLJL », prénom, « la présidente »', m.html.includes('logo-mypocketclub-mail.png') && m.html.includes('>Créer ASLJL</a>') && m.html.includes('Bonjour Marie,') && m.html.includes('tu deviens la présidente de ASLJL'));
const link = /href="(https:\/\/mypocketclub\.fr\/#creer=[^"]+)"/.exec(m.html)?.[1] || '';
const data = JSON.parse(Buffer.from(link.split('#creer=')[1] || '', 'base64url').toString('utf8'));
check('lien vers le vrai site, qui porte jeton, club, sport, e-mail, prénom, nom, présidente', data.t === D.token && data.c === 'ASLJL' && data.s === 'Volley-ball' && data.e === D.email && data.f === 'Marie' && data.l === 'Essai' && data.g === 'presidente');
check('pas de lien long écrit dans l’e-mail (il élargissait l’e-mail sur téléphone) : « Ouvre ce lien »', m.html.includes('>Ouvre ce lien</a>') && !m.html.includes('>' + link) && m.html.split(link).length === 3);
check('texte seul aussi, avec le lien', m.text.includes(link) && m.text.includes('Bonjour Marie,'));
check('compté dans les e-mails (invitation_club)', t.calls.some((c) => c[0].includes('mail_log_add') && JSON.parse(c[1].body).p_kind === 'invitation_club'));
check('adresse du site : test accepté, autre refusée (vrai site)', siteOf('https://angeck.github.io/mon-blason/') === 'https://angeck.github.io/mon-blason/' && siteOf('https://pirate.example/') === 'https://mypocketclub.fr/');
const male = inviteMail({ ...D, title: 'president', first: '' }, inviteLink('https://mypocketclub.fr/', D));
check('président : « le président », « Bonjour, » sans prénom', male.html.includes('tu deviens le président de ASLJL') && male.html.includes('<p>Bonjour,</p>'));
const acc = JSON.parse(Buffer.from(inviteLink('https://mypocketclub.fr/', { ...D, club: 'Évry Élan' }).split('#creer=')[1], 'base64url').toString('utf8'));
check('accents gardés dans le lien', acc.c === 'Évry Élan');
const xss = inviteMail({ ...D, club: '<b>x</b>' }, 'https://mypocketclub.fr/#creer=x');
check('nom du club échappé dans l’e-mail', !xss.html.includes('<b>x</b>') && xss.html.includes('&lt;b&gt;x&lt;/b&gt;'));
t = fake(); r = await handle(req(BODY, ''), ENV, t.f);
check('sans connexion : refusé, rien envoyé', r.status === 401 && !t.calls.length);
t = fake({ rpcErr: 'Réservé à l\'administrateur' }); r = await handle(req(BODY), ENV, t.f); b = await r.json();
check('pas administrateur : message de la base, rien envoyé', r.status === 400 && /administrateur/.test(b.erreur) && !t.calls.some((c) => c[0].includes('resend')));
t = fake({ mailOk: false }); r = await handle(req(BODY), ENV, t.f);
check('quota presque atteint : rien envoyé', r.status === 429 && !t.calls.some((c) => c[0].includes('resend')));
t = fake({ resend: 422 }); r = await handle(req(BODY), ENV, t.f);
check('refus de Resend : erreur et comptage « raté »', r.status === 502 && t.calls.some((c) => c[0].includes('mail_log_add') && JSON.parse(c[1].body).p_ok === false));

for (const [n, ok] of R) console.log((ok ? '  ok    · ' : '  ÉCHEC · ') + n);
console.log(`   ${R.filter((x) => x[1]).length} réussis sur ${R.length} tests (inviter-club)`);
process.exit(R.every((x) => x[1]) ? 0 : 1);
