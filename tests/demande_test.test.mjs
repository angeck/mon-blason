// mypocketclub · bêta 1.9.2 : tests de la fonction Edge « demande-test » (sans réseau : faux fetch, données fictives)
import { handle, testMail } from '../supabase/functions/demande-test/index.ts';

const R = []; const check = (n, c) => R.push([n, !!c]);
const ENV = { url: 'https://x.supabase.co', resendKey: 're_test', service: 'sb_secret_test', turnstile: 'ts_secret', from: 'mypocketclub <notifications@mypocketclub.fr>' };
function fake(opts = {}) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push([String(url), init]);
    if (String(url).includes('turnstile')) return new Response(JSON.stringify({ success: opts.ts !== false }));
    if (String(url).includes('/rpc/test_request_take')) {
      if (opts.rpcErr) return new Response(JSON.stringify({ message: opts.rpcErr }), { status: 400 });
      return new Response(JSON.stringify({ id: 'r1', club: 'AS Essai', admins: ['admin@exemple.invalid'], mail_ok: opts.mailOk !== false }));
    }
    if (String(url).includes('api.resend.com')) return new Response('{}', { status: opts.resend || 200 });
    return new Response('null');
  };
  return { f, calls };
}
const OK = { club: 'AS Essai', sport: 'Volley', role: 'Président', email: 'Jo@Exemple.invalid', consent: true, captcha: 'jeton' };
const req = (body) => new Request('https://f/demande-test', { method: 'POST', headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '1.2.3.4' }, body: JSON.stringify(body) });

let t = fake(); let r = await handle(req(OK), ENV, t.f); let b = await r.json();
const rpc = t.calls.find((c) => c[0].includes('test_request_take')), mail = t.calls.find((c) => c[0].includes('resend'));
check('demande acceptée', r.status === 200 && b.envoye);
check('anti-robot vérifié avant la base', t.calls[0][0].includes('turnstile') && t.calls.indexOf(rpc) > 0);
const p = JSON.parse(rpc[1].body);
check('la base reçoit club, sport, rôle, e-mail en minuscules et l’IP', p.p_club === 'AS Essai' && p.p_sport === 'Volley' && p.p_role === 'Président' && p.p_email === 'jo@exemple.invalid' && p.p_ip === '1.2.3.4');
const m = JSON.parse(mail[1].body);
check('e-mail aux administrateurs, « Répondre » au visiteur', m.to[0] === 'admin@exemple.invalid' && m.reply_to === 'jo@exemple.invalid' && m.subject.includes('AS Essai'));
check('compté dans le journal des e-mails (type demande_test)', t.calls.some((c) => c[0].includes('mail_log_add') && JSON.parse(c[1].body).p_kind === 'demande_test'));

for (const sp of ['Handball', 'Football', 'Rugby']) { const t1 = fake(); await handle(req({ ...OK, sport: sp }), ENV, t1.f); check(`n° 383 · ${sp} gardé`, JSON.parse(t1.calls.find((c) => c[0].includes('/rpc/test_request_take'))[1].body).p_sport === sp); }
t = fake(); r = await handle(req({ ...OK, sport: '<script>', role: 'Pirate' }), ENV, t.f);
const p2 = JSON.parse(t.calls.find((c) => c[0].includes('test_request_take'))[1].body);
check('sport et rôle hors liste : vidés', p2.p_sport === '' && p2.p_role === '');
t = fake(); r = await handle(req({ ...OK, club: 'A' }), ENV, t.f);
check('nom du club trop court : 400, rien appelé', r.status === 400 && !t.calls.length);
t = fake(); r = await handle(req({ ...OK, email: 'pas-un-mail' }), ENV, t.f);
check('e-mail illisible : 400', r.status === 400 && !t.calls.length);
t = fake(); r = await handle(req({ ...OK, consent: false }), ENV, t.f);
check('sans accord : 400', r.status === 400 && !t.calls.length);
t = fake(); r = await handle(req({ ...OK, captcha: '' }), ENV, t.f);
check('sans anti-robot : 400', r.status === 400 && !t.calls.length);
t = fake({ ts: false }); r = await handle(req(OK), ENV, t.f);
check('anti-robot refusé : 403, rien en base', r.status === 403 && !t.calls.some((c) => c[0].includes('rpc')));
t = fake({ rpcErr: 'Limite du jour atteinte : réessaie demain.' }); r = await handle(req(OK), ENV, t.f); b = await r.json();
check('limite du jour : 429 avec le message de la base, pas d’e-mail', r.status === 429 && /Limite/.test(b.erreur) && !t.calls.some((c) => c[0].includes('resend')));
t = fake({ mailOk: false }); r = await handle(req(OK), ENV, t.f); b = await r.json();
check('quota d’e-mails atteint : demande gardée, pas d’e-mail', b.envoye && !t.calls.some((c) => c[0].includes('resend')));
t = fake({ resend: 500 }); r = await handle(req(OK), ENV, t.f); b = await r.json();
check('e-mail refusé : la demande reste gardée', b.envoye);
r = await handle(req(OK), { ...ENV, turnstile: '' }, fake().f);
check('sans secret anti-robot : formulaire fermé (503)', r.status === 503);
const mm = testMail({ club: 'A <b>', sport: '', role: '', email: 'a@b.fr' });
check('e-mail : texte échappé', mm.html.includes('A &lt;b&gt;') && !mm.html.includes('A <b>'));

R.forEach(([n, ok]) => console.log(`  ${ok ? 'ok   ' : 'ÉCHEC'} · ${n}`));
console.log(`\n  ${R.filter((x) => x[1]).length} réussis sur ${R.length} tests (demande-test)`);
if (R.some((x) => !x[1])) process.exit(1);
