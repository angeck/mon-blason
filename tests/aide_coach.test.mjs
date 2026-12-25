// mypocketclub · bêta 2.9.19 : tests de la fonction Edge « aide-coach » (sans réseau : faux fetch, données fictives)
import { handle, helpMail } from '../supabase/functions/aide-coach/index.ts';
const R = []; const check = (n, c) => R.push([n, !!c]);
const ENV = { url: 'https://x.supabase.co', anon: 'anon', resendKey: 're_test', service: 'sb_secret_test', from: 'mypocketclub <notifications@mypocketclub.fr>' };
const CLUB = '00000000-0000-0000-0000-000000000376';
const D = { name: 'Alex Fictif', email: 'alex@exemple.invalid', club: 'Hand Inventé', city: 'Testville', sport: 'Handball', body: 'Des <b>tirs</b>\nen appui', review: true, to: ['alerte@exemple.invalid'], mail_ok: true };
function fake(o = {}) {
  const calls = [];
  const f = async (url, init = {}) => { url = String(url); calls.push([url, init]);
    if (url.includes('/auth/v1/user')) return o.noUser ? new Response('{}', { status: 401 }) : new Response(JSON.stringify({ id: 'u1' }));
    if (url.includes('coach_help_mail_take')) return new Response(JSON.stringify(o.d === undefined ? D : o.d));
    if (url.includes('api.resend.com')) return new Response('{}', { status: o.resend || 200 });
    return new Response('null'); };
  return { f, calls };
}
const req = (body, auth = 'Bearer jwt') => new Request('https://f/aide-coach', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: auth } : {}) }, body: JSON.stringify(body) });
let t = fake(), r = await handle(req({ club: CLUB }), ENV, t.f), b = await r.json();
check('e-mail envoyé', r.status === 200 && b.envoye === true);
const take = t.calls.find((c) => c[0].includes('coach_help_mail_take'));
check('la personne vient du compte vérifié, pas du navigateur', JSON.parse(take[1].body).p_user === 'u1' && take[1].headers.apikey === 'sb_secret_test');
const m = JSON.parse(t.calls.find((c) => c[0].includes('resend'))[1].body);
check('à l’adresse d’alerte ; « Répondre » écrit au coach ; objet clair', m.to[0] === D.to[0] && m.reply_to === D.email && m.subject === 'Un coach veut aider · Handball · Hand Inventé');
check('texte du coach échappé ; « Oui » pour relire', !m.html.includes('<b>tirs') && m.html.includes('&lt;b&gt;tirs') && m.text.includes('Relire des exercices : Oui'));
check('compté dans le journal', t.calls.some((c) => c[0].includes('mail_log_add') && JSON.parse(c[1].body).p_kind === 'aide_coach'));
check('l’adresse d’alerte ne revient jamais au navigateur', !JSON.stringify(b).includes('alerte@'));
for (const [n, o, bd, au, st] of [['sans compte : refusé', { noUser: true }, { club: CLUB }, 'Bearer jwt', 401], ['sans club : refusé', {}, {}, 'Bearer jwt', 400], ['sans jeton : refusé', {}, { club: CLUB }, '', 400], ['déjà prévenu : rien', { d: null }, { club: CLUB }, 'Bearer jwt', 200], ['limite du jour : rien', { d: { ...D, mail_ok: false } }, { club: CLUB }, 'Bearer jwt', 200]]) {
  t = fake(o); r = await handle(req(bd, au), ENV, t.f); check(n, r.status === st && !t.calls.some((c) => c[0].includes('resend')));
}
t = fake({ resend: 500 }); r = await handle(req({ club: CLUB }), ENV, t.f); check('panne d’envoi : dit non, compté', (await r.json()).envoye === false && t.calls.some((c) => c[0].includes('mail_log_add') && JSON.parse(c[1].body).p_ok === false));
check('sans texte : pas de cadre vide', !helpMail({ ...D, body: '' }).html.includes('servirait le plus'));
for (const [n, c] of R) console.log((c ? 'OK    ' : 'ÉCHEC ') + n);
console.log(`${R.filter((x) => x[1]).length}/${R.length} réussis`); if (R.some((x) => !x[1])) process.exit(1);
