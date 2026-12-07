// mypocketclub · bêta 2.9.4 · test des e-mails « date de naissance modifiée » (envoyer-notifications), sans réseau.
// Usage : node --experimental-strip-types --no-warnings tests/naissance.test.mjs
const F = await import('../supabase/functions/envoyer-notifications/index.ts');
let ok = 0, ko = 0; const check = (n, c) => { c ? ok++ : ko++; console.log((c ? '  ok    · ' : '  ÉCHEC · ') + n); };
const env = { url: 'https://exemple.supabase.co', key: 'sb_secret_faux', pub: 'x', priv: 'y', subject: 'mailto:a@b.fr', resend: 're_faux', from: 'mypocketclub <notifications@mypocketclub.fr>' };
const rows = [
  { email: 'parent@exemple.invalid', first_name: 'Léa', player: 'Mila Essai', club: 'Club A <b>', club_id: '00000000-0000-0000-0000-00000029c001', old_date: '2012-05-01', new_date: '1995-01-01', by: 'Paul Coach', at: '2026-12-07T19:00:00Z' },
  { email: 'pas-une-adresse', first_name: 'X', player: 'Mila Essai' },
  { email: 'pres@exemple.invalid', first_name: '', player: 'Mila Essai', club: 'Club A', old_date: '2012-05-01', new_date: null, by: 'une mise à jour automatique' },
];
function fake({ resendOk = true, data = rows } = {}) {
  const calls = [];
  const f = async (url, o = {}) => {
    calls.push([url, o]);
    const res = (s, b) => ({ ok: s < 300, status: s, text: async () => JSON.stringify(b), json: async () => b });
    if (url.endsWith('/rpc/birth_alerts_mail_take')) return res(200, data);
    if (url.endsWith('/rpc/mail_log_add')) return res(200, null);
    if (url === 'https://api.resend.com/emails') return res(resendOk ? 200 : 500, { id: 'm1' });
    return res(404, {});
  };
  return { f, calls };
}
const a = fake();
const n = await F.birthMails(env, a.f);
const sent = a.calls.filter(([u]) => u === 'https://api.resend.com/emails').map(([, o]) => JSON.parse(o.body));
check('deux e-mails partent (adresse invalide ignorée)', n === 2 && sent.length === 2);
check('un destinataire par e-mail', sent.every((m) => m.to.length === 1) && sent[0].to[0] === 'parent@exemple.invalid');
check('les alertes sont prises avec la clé du serveur', a.calls.some(([u, o]) => u.endsWith('/rpc/birth_alerts_mail_take') && o.headers.apikey === env.key));
check('le texte donne les deux dates et qui a changé', sent[0].text.includes('du 01/05/2012 au 01/01/1995') && sent[0].text.includes('Paul Coach'));
check('date vidée : « vide »', sent[1].text.includes('au vide'));
check('le HTML est protégé', sent[0].html.includes('Club A &lt;b&gt;') && !sent[0].html.includes('<b>)'));
check('chaque envoi est compté (alerte_naissance)', a.calls.filter(([u, o]) => u.endsWith('/rpc/mail_log_add') && JSON.parse(o.body).p_kind === 'alerte_naissance').length === 2);
const b = fake({ resendOk: false });
check('refus de Resend : rien compté comme envoyé', (await F.birthMails(env, b.f)) === 0);
const c = fake();
check('sans clé Resend : aucun e-mail, rien pris', (await F.birthMails({ ...env, resend: '' }, c.f)) === 0 && c.calls.length === 0);
console.log(`\n   ${ok} réussis sur ${ok + ko} tests des alertes de date de naissance`);
if (ko) process.exit(1);
