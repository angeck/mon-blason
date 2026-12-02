// mypocketclub · bêta 1.12.0 · test de la fonction Edge « lire-classement », sans réseau (fausses réponses de la base et de l'IA).
// Usage : node --experimental-strip-types --no-warnings tests/classement.test.mjs
const F = await import('../supabase/functions/lire-classement/index.ts');
let ok = 0, ko = 0; const check = (n, c) => { c ? ok++ : ko++; console.log((c ? '  ok    · ' : '  ÉCHEC · ') + n); };
const env = { url: 'https://base.test', anon: 'anon', service: 'service', apiKey: 'cle-de-test', model: 'claude-sonnet-5-5' };
const IMG = 'A'.repeat(400);
const LU = { lisible: true, code: '0091 - DMU13-2', competition: 'Départementale masculine U13 - Division 2', categorie: 'U13', genre: 'Masculin', poule: '',
  classement: [{ r: 1, team: 'ETINCELLE INVENTEE …', pts: 8 }, { r: 2, team: 'BASKET INVENTE 112 …', pts: 6 }, { r: 3, team: 'X', pts: 'abc' }],
  rencontres: [{ date: '2026-11-28', heure: '15:30', home: 'BASKET INVENTE 112', away: 'ETINCELLE INVENTEE - 1', sh: 17, sa: 72, arbitre: 'NOM PRÉNOM' }, { date: '28/11', home: 'A', away: 'B', sh: 1, sa: 2 }] };
function fake({ admin = true, ia = { stop_reason: 'tool_use', usage: { input_tokens: 2000, output_tokens: 400 }, content: [{ type: 'tool_use', name: 'lecture', input: LU }] }, iaStatus = 200 } = {}) {
  const calls = [];
  const f = async (url, o) => {
    calls.push([url, o]);
    if (url.endsWith('/rpc/is_app_admin')) return new Response(JSON.stringify(admin), { status: 200 });
    if (url.endsWith('/auth/v1/user')) return new Response(JSON.stringify({ id: 'u-admin' }), { status: 200 });
    if (url.endsWith('/rpc/ai_log_usage')) return new Response('', { status: 204 });
    if (url.includes('anthropic')) return new Response(JSON.stringify(ia), { status: iaStatus });
    return new Response('?', { status: 404 });
  };
  return { f, calls };
}
const req = (body, auth = 'Bearer jeton-admin') => new Request('https://f.test', { method: 'POST', headers: { Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

let x = fake(), r = await (await F.handle(req({ image: IMG, type: 'image/jpeg' }), env, x.f)).json();
check('capture lue : classement et match rendus', r.ok && r.lecture.classement.length === 2 && r.lecture.rencontres.length === 1);
check('« … » de fin retiré des noms coupés', r.lecture.classement[0].team === 'ETINCELLE INVENTEE' && r.lecture.classement[1].team === 'BASKET INVENTE 112');
check('ligne aux points illisibles écartée, date mal formée écartée', !r.lecture.classement.some((l) => l.team === 'X') && r.lecture.rencontres[0].date === '2026-11-28');
check('jamais de nom de personne rendu (champ « arbitre » jeté)', !JSON.stringify(r).includes('NOM PRÉNOM'));
const sent = JSON.parse(x.calls.find((c) => c[0].includes('anthropic'))[1].body);
check('l’IA reçoit l’image et l’outil « lecture »', sent.messages[0].content[0].type === 'image' && sent.tools[0].name === 'lecture' && sent.tool_choice.type === 'auto');
check('réservé à l’administrateur, vérifié avec sa session', x.calls[0][0].endsWith('/rpc/is_app_admin') && x.calls[0][1].headers.Authorization === 'Bearer jeton-admin');
const log = JSON.parse(x.calls.find((c) => c[0].endsWith('/rpc/ai_log_usage'))[1].body);
check('appel noté : jetons et coût (2000 × 2 $ + 400 × 10 $ = 0,008 $), sans l’image', log.p_in === 2000 && log.p_out === 400 && Math.abs(log.p_cost - 0.008) < 1e-9 && log.p_club === null && !JSON.stringify(log).includes(IMG));
check('la clé de l’IA ne part que vers Anthropic', x.calls.filter((c) => JSON.stringify(c[1].headers || {}).includes('cle-de-test')).every((c) => c[0].includes('anthropic.com')));
x = fake({ admin: false }); r = await (await F.handle(req({ image: IMG }), env, x.f)).json();
check('un autre compte est refusé, sans appel à l’IA', !r.ok && /administrateur/.test(r.message) && !x.calls.some((c) => c[0].includes('anthropic')));
x = fake(); r = await (await F.handle(req({ image: 'pas une image' }), env, x.f)).json();
check('image illisible refusée', !r.ok && /Image/.test(r.message));
x = fake(); r = await (await F.handle(req({ image: 'A'.repeat(4_600_000) }), env, x.f)).json();
check('image trop lourde refusée', !r.ok && /lourde/.test(r.message));
x = fake({ ia: { content: [{ type: 'tool_use', name: 'lecture', input: { lisible: false, classement: [], rencontres: [], remarque: 'photo floue' } }], usage: {} } }); r = await (await F.handle(req({ image: IMG }), env, x.f)).json();
check('capture illisible : message clair', !r.ok && /Pas de classement/.test(r.message) && /floue/.test(r.message));
x = fake({ iaStatus: 529 }); r = await (await F.handle(req({ image: IMG }), env, x.f)).json();
check('IA occupée : « réessaie »', !r.ok && /occupée/.test(r.message));
r = await (await F.handle(req({ image: IMG }, ''), env, fake().f)).json();
check('sans connexion : refusé', !r.ok && /Connexion/.test(r.message));
console.log(`\n   ${ok} réussis sur ${ok + ko} tests (lire-classement)`);
process.exit(ko ? 1 : 0);
