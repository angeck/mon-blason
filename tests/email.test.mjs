// mypocketclub · test de la fonction d'envoi des e-mails (n° 107), sans réseau : Supabase et Resend sont imités.
// Usage : node --experimental-strip-types --no-warnings tests/email.test.mjs
const F = await import('../supabase/functions/envoyer-email/index.ts');
let ok = 0, ko = 0; const check = (n, c) => { c ? ok++ : ko++; console.log((c ? '  ok    · ' : '  ÉCHEC · ') + n); };
const env = { url: 'https://exemple.supabase.co', anon: 'cle-publique', resendKey: 're_faux', from: 'mypocketclub <notifications@mypocketclub.fr>', replyTo: 'contact@mypocketclub.fr' };
function fake({ admin = true, user = true, resendOk = true } = {}) {
  const calls = [];
  const f = async (url, o = {}) => {
    calls.push([url, o]);
    const res = (s, b) => ({ ok: s < 300, status: s, json: async () => b });
    if (url.endsWith('/auth/v1/user')) return user ? res(200, { email: 'admin@exemple.fr' }) : res(401, {});
    if (url.endsWith('/rpc/is_app_admin')) return res(200, admin);
    if (url.endsWith('/rpc/my_profile')) return res(200, { first_name: 'Gaël' });
    if (url === 'https://api.resend.com/emails') return resendOk ? res(200, { id: 'em_1' }) : res(422, { message: 'domaine non vérifié' });
    return res(404, {});
  };
  return { f, calls };
}
const req = (body, auth = 'Bearer jeton') => new Request('https://x/functions/v1/envoyer-email', { method: 'POST', headers: auth ? { Authorization: auth, 'Content-Type': 'application/json' } : {}, body: JSON.stringify(body) });

let k = fake(), r = await F.handle(req({ test: true }), env, k.f, new Date('2026-11-03T15:00:00Z')), b = await r.json();
const sent = k.calls.find((c) => c[0] === 'https://api.resend.com/emails'), mail = sent && JSON.parse(sent[1].body);
check('administrateur : e-mail de test envoyé', r.status === 200 && b.envoye === true && b.to === 'admin@exemple.fr');
check('expéditeur notifications@, réponses vers contact@', mail?.from === 'mypocketclub <notifications@mypocketclub.fr>' && mail?.reply_to === 'contact@mypocketclub.fr');
check('destinataire : seulement l’adresse du compte', JSON.stringify(mail?.to) === '["admin@exemple.fr"]');
check('clé de Resend envoyée à Resend seulement', sent?.[1].headers.Authorization === 'Bearer re_faux' && k.calls.filter((c) => JSON.stringify(c[1].headers || {}).includes('re_faux')).length === 1);
check('contenu : prénom, date de Paris, adresse d’envoi', /Bonjour Gaël/.test(mail?.text) && /3 novembre 2026/.test(mail?.text) && /16:00/.test(mail?.text) && /notifications@mypocketclub\.fr/.test(mail?.html));
k = fake({ admin: false }); r = await F.handle(req({ test: true }), env, k.f);
check('autre membre : refusé (403), rien envoyé', r.status === 403 && !k.calls.some((c) => c[0].includes('resend')));
k = fake({ user: false }); r = await F.handle(req({ test: true }), env, k.f);
check('jeton invalide : refusé (401)', r.status === 401 && !k.calls.some((c) => c[0].includes('resend')));
k = fake(); r = await F.handle(req({ test: true }, ''), env, k.f);
check('sans connexion : refusé (401), Supabase pas appelé', r.status === 401 && k.calls.length === 0);
k = fake(); r = await F.handle(req({ to: 'quelquun@exemple.fr', test: false }), env, k.f);
check('envoi à une autre adresse : refusé (400)', r.status === 400 && !k.calls.some((c) => c[0].includes('resend')));
k = fake(); r = await F.handle(req({ test: true }), { ...env, resendKey: '' }, k.f);
check('secret RESEND_API_KEY absent : erreur claire (500)', r.status === 500 && /RESEND_API_KEY/.test((await r.json()).erreur));
k = fake({ resendOk: false }); r = await F.handle(req({ test: true }), env, k.f); b = await r.json();
check('refus de Resend : message renvoyé (502)', r.status === 502 && /domaine non vérifié/.test(b.detail));
r = await F.handle(new Request('https://x', { method: 'OPTIONS' }), env, fake().f);
check('appel depuis le navigateur autorisé (CORS)', r.status === 200 && r.headers.get('Access-Control-Allow-Origin') === '*');
check('HTML : texte de la personne échappé', !/<script>/.test(F.testMail('<script>', new Date()).html));
// N° 109 · point 4 : nom du club + catégorie et genre, jamais le nom de l'équipe ; réponses vers le correspondant
const reines = { name: 'Les Reines', category: 'U9', gender: 'Féminine' };
check('n° 109 : expéditeur = nom du club + catégorie et genre (« Boissy Basket 91 U9 F »)', F.senderName('Boissy Basket 91', [reines]) === 'Boissy Basket 91 U9 F');
check('n° 109 : jamais le nom interne de l’équipe (« Les Reines »)', !F.senderName('Boissy Basket 91', [reines]).includes('Reines'));
check('n° 109 : plusieurs catégories, sans doublon', F.senderName('Boissy Basket 91', [reines, { category: 'U11', gender: 'Masculine' }, reines]) === 'Boissy Basket 91 U9 F, U11 M');
const env9 = F.convocationEnvelope(env, 'Boissy "Basket" <91>', [reines], 'correspondant@exemple.fr');
check('n° 109 : adresse notifications@ gardée, nom nettoyé des guillemets et chevrons', env9.from === '"Boissy Basket 91 U9 F" <notifications@mypocketclub.fr>');
check('n° 109 : réponses vers le correspondant, sinon contact@', env9.reply_to === 'correspondant@exemple.fr' && F.convocationEnvelope(env, 'Club', [], null).reply_to === 'contact@mypocketclub.fr' && F.convocationEnvelope(env, 'Club', [], 'pas une adresse').reply_to === 'contact@mypocketclub.fr');
// N° 112 · convocation envoyée au contact du club reçu (PDF joint, réponses et copie à la personne qui envoie)
const CD = { club: { name: 'Boissy Basket 91' }, from: '2026-11-14', to: '2026-11-15', sender: { name: 'Rémi Rencontres', email: 'remi@exemple.fr' },
  events: [{ id: 'e1', type: 'Match', title: 'Match', starts_at: '2026-11-14T14:00:00Z', place: 'Gymnase Jean-Moulin, 1 rue X', opponents: 'Étampes BC', cancelled: false, team: reines }] };
function fakeC({ data = true, reserve = 'ok', resendOk = true, resendThrows = false, ps = null, pre = null } = {}) {
  const calls = [];
  const f = async (url, o = {}) => {
    calls.push([url, o]);
    const res = (s, b) => ({ ok: s < 300, status: s, json: async () => b });
    if (url.endsWith('/auth/v1/user')) return res(200, { email: 'remi@exemple.fr' });
    if (url.endsWith('/rpc/is_app_admin')) return res(200, false);
    if (url.endsWith('/rpc/my_profile')) return res(200, { first_name: 'Rémi' });
    if (url.endsWith('/rpc/convocation_data')) return data ? res(200, CD) : res(400, { message: 'réservé' });
    if (url.endsWith('/rpc/convocation_reserve')) return reserve === 'ok' ? res(200, 'envoi-1') : reserve === 'limite' ? res(400, { message: 'Limite d\'envois du jour atteinte : réessaie demain' }) : res(400, { message: 'Envoi réservé aux comptes validés par mypocketclub' });
    if (url.endsWith('/rpc/convocation_finish')) return res(200, null);
    if (url.endsWith('/rpc/convocation_had_pre')) return pre === null ? res(404, {}) : res(200, pre); // 5.17.0 · n° 256
    if (url.endsWith('/rpc/convocation_ps')) return ps === null ? res(404, {}) : res(200, ps); // 5.12.0 · n° 162
    if (url === 'https://api.resend.com/emails') { if (resendThrows) throw new Error('réseau coupé'); return resendOk ? res(200, { id: 'em_2' }) : res(422, { message: 'adresse refusée' }); }
    return res(404, {});
  };
  return { f, calls };
}
const bodyOf = (k, end) => JSON.parse((k.calls.find((c) => c[0].endsWith(end)) || [, { body: 'null' }])[1].body);
const order = (k) => k.calls.map((c) => c[0].replace(/.*\/(rpc\/)?/, '').replace('emails', 'resend'));
const PDF = Buffer.from('%PDF-1.4\n' + 'x'.repeat(400)).toString('base64');
const conv = (o = {}) => ({ convocation: { event_id: 'e1', step: 'C', version: 2, hash: 'abc123', to: { civ: 'Monsieur', first: 'Jean', last: 'Dupont', email: 'jean@club.fr' }, filename: 'Convocation-BB-20261114-C-v2.pdf', pdf: PDF, ...o } });
k = fakeC(); r = await F.handle(req(conv()), env, k.f, new Date('2026-11-10T09:00:00Z')); b = await r.json();
const cm = JSON.parse((k.calls.find((c) => c[0] === 'https://api.resend.com/emails') || [, { body: '{}' }])[1].body), kOk = k;
check('n° 112 : convocation envoyée par un membre qui a la rubrique Événements (pas besoin d’être administrateur)', r.status === 200 && b.envoye === true);
check('n° 112 : expéditeur = nom du club + catégorie, adresse notifications@', cm.from === '"Boissy Basket 91 U9 F" <notifications@mypocketclub.fr>');
check('n° 112 : réponses vers la personne qui envoie, et copie à cette personne', cm.reply_to === 'remi@exemple.fr' && JSON.stringify(cm.cc) === '["remi@exemple.fr"]');
check('n° 112 : un seul destinataire, le contact saisi', JSON.stringify(cm.to) === '["jean@club.fr"]');
check('n° 112 : objet « Convocation Boissy Basket 91 U9 F (mise à jour) » pour une -v2', cm.subject === 'Convocation Boissy Basket 91 U9 F (mise à jour)');
check('n° 112 : « Bonjour Monsieur Dupont », rencontre, gymnase, signature', /Bonjour Monsieur Dupont,/.test(cm.text) && /Étampes BC/.test(cm.text) && /15h00/.test(cm.text) && /Gymnase Jean-Moulin/.test(cm.text) && /Rémi Rencontres, Boissy Basket 91/.test(cm.text));
check('n° 112 : le PDF est joint avec son nom', cm.attachments?.[0]?.filename === 'Convocation-BB-20261114-C-v2.pdf' && cm.attachments[0].content === PDF);
k = fakeC({ data: false }); r = await F.handle(req(conv()), env, k.f);
check('n° 112 : sans la rubrique Événements : refusé (403), rien envoyé', r.status === 403 && !k.calls.some((c) => c[0].includes('resend')));
k = fakeC({ reserve: 'limite' }); r = await F.handle(req(conv()), env, k.f);
check('n° 124 : limite du jour atteinte dans la base : refusé (429), rien envoyé', r.status === 429 && !k.calls.some((c) => c[0].includes('resend')));
k = fakeC({ reserve: 'non_valide' }); r = await F.handle(req(conv()), env, k.f); b = await r.json();
check('n° 124 : compte non validé par mypocketclub : refusé (403), rien envoyé', r.status === 403 && b.code === 'non_valide' && !k.calls.some((c) => c[0].includes('resend')));
k = fakeC(); r = await F.handle(req(conv({ to: { civ: 'Madame', last: 'X', email: 'pas une adresse' } })), env, k.f);
check('n° 112 : adresse du contact invalide : refusé (400)', r.status === 400 && !k.calls.some((c) => c[0].includes('resend')));
k = fakeC(); r = await F.handle(req(conv({ pdf: Buffer.from('<html>' + 'x'.repeat(400)).toString('base64') })), env, k.f);
check('n° 112 : pièce jointe qui n’est pas un PDF : refusée (400)', r.status === 400 && !k.calls.some((c) => c[0].includes('resend')));
k = fakeC({ resendOk: false }); r = await F.handle(req(conv()), env, k.f); b = await r.json();
check('n° 107 : refus de Resend renvoyé (502)', r.status === 502 && /adresse refusée/.test(b.detail));
check('n° 124 : refus de Resend : la base note l’échec de la même réservation', bodyOf(k, '/rpc/convocation_finish')?.p_send === 'envoi-1' && bodyOf(k, '/rpc/convocation_finish')?.p_ok === false && /adresse refusée/.test(bodyOf(k, '/rpc/convocation_finish')?.p_error));
k = fakeC({ resendThrows: true }); r = await F.handle(req(conv()), env, k.f);
check('n° 124 : Resend injoignable : échec noté, pas de réservation laissée « en cours »', r.status === 502 && bodyOf(k, '/rpc/convocation_finish')?.p_ok === false);
check('n° 124 : ordre : vérification, réservation, Resend, puis « envoyé » noté', JSON.stringify(order(kOk).filter((x) => ['convocation_data', 'convocation_reserve', 'resend', 'convocation_finish'].includes(x))) === '["convocation_data","convocation_reserve","resend","convocation_finish"]' && bodyOf(kOk, '/rpc/convocation_finish')?.p_ok === true);
check('n° 129 : contact masqué gardé dans le suivi : « Jean D. · j***@club.fr »', bodyOf(kOk, '/rpc/convocation_reserve')?.p_hint === 'Jean D. · j***@club.fr' && F.contactHint({ civ: 'Madame', last: 'martin', email: 'a@b.fr' }) === 'Mme M. · a***@b.fr');
check('n° 124 : version et empreinte du document transmises à la réservation', bodyOf(kOk, '/rpc/convocation_reserve')?.p_version === 2 && bodyOf(kOk, '/rpc/convocation_reserve')?.p_hash === 'abc123');
k = fakeC(); r = await F.handle(req(conv({ copy: false })), env, k.f);
check('n° 129 : « M’envoyer une copie » décochée : aucune copie', r.status === 200 && bodyOf(k, 'api.resend.com/emails').cc === undefined);
// N° 127 : jour de semaine → « cette semaine » (semaine de l'envoi) ou la date seule ; samedi-dimanche → « le week-end du »
check('n° 127 : week-end : « le week-end du 14 et 15 novembre 2026 »', F.whenPhrase('2026-11-14', '2026-11-15', new Date('2026-11-10T09:00:00Z')) === 'le week-end du 14 et 15 novembre 2026');
check('n° 127 : jeudi de la semaine de l’envoi : « cette semaine, le jeudi 5 novembre 2026 »', F.whenPhrase('2026-11-05', '2026-11-05', new Date('2026-11-05T11:16:00Z')) === 'cette semaine, le jeudi 5 novembre 2026' && F.whenPhrase('2026-11-05', '2026-11-05', new Date('2026-11-02T06:00:00Z')) === 'cette semaine, le jeudi 5 novembre 2026');
check('n° 127 : jeudi d’une autre semaine : « le jeudi 12 novembre 2026 »', F.whenPhrase('2026-11-12', '2026-11-12', new Date('2026-11-05T11:00:00Z')) === 'le jeudi 12 novembre 2026' && F.whenPhrase('2026-11-12', '2026-11-12', new Date('2026-11-08T22:30:00Z')) === 'le jeudi 12 novembre 2026');
const wk = F.convocationMail({ ...CD, from: '2026-11-05', to: '2026-11-05' }, 'C', 1, { civ: 'Monsieur', last: 'Raveneau' }, new Date('2026-11-05T11:16:00Z')).text;
check('n° 127 : e-mail d’une rencontre en semaine : plus de « week-end du jeudi »', /aura le plaisir de vous accueillir cette semaine, le jeudi 5 novembre 2026, aux dates/.test(wk) && !/week-end/.test(wk));
check('n° 112 : HTML de la convocation : texte échappé', !/<script>/.test(F.convocationMail({ ...CD, club: { name: '<script>' } }, 'P', 1, { last: '<b>' }).html));
// ---------- n° 147 (4.7.0) : e-mail « Nouvel appareil » ----------
function fakeD({ take = { token: 'a'.repeat(48), label: 'Android · Chrome', at: '2026-11-09T19:10:00Z' }, admin = false } = {}) {
  const k = fake({ admin }), base = k.f;
  k.f = async (url, o = {}) => { if (url.endsWith('/rpc/device_alert_take')) { k.calls.push([url, o]); return { ok: true, status: 200, json: async () => take }; } return base(url, o); };
  return k;
}
k = fakeD(); r = await F.handle(req({ new_device: { alert: 'al-1' } }), { ...env, appUrl: 'https://app.exemple/#x' }, k.f); b = await r.json();
const nd = bodyOf(k, 'api.resend.com/emails');
check('n° 147 : e-mail « Nouvel appareil » envoyé à l’adresse du compte, jamais à une autre', r.status === 200 && JSON.stringify(nd.to) === JSON.stringify(['admin@exemple.fr']));
check('n° 147 : alerte lue une seule fois dans la base, au nom du compte (jeton de la personne)', bodyOf(k, '/rpc/device_alert_take')?.p_alert === 'al-1' && k.calls.find((c) => c[0].endsWith('/rpc/device_alert_take'))[1].headers.Authorization === 'Bearer jeton');
check('n° 147 : lien « Ce n’était pas moi » avec le jeton, sur l’adresse de l’application', nd.html.includes('https://app.exemple/#pasmoi=' + 'a'.repeat(48)) && nd.text.includes('#pasmoi='));
check('n° 147 : l’appareil est nommé dans l’e-mail', nd.text.includes('Android · Chrome'));
check('n° 147 : pas besoin d’être administrateur', r.status === 200);
k = fakeD({ take: null }); r = await F.handle(req({ new_device: { alert: 'al-1' } }), env, k.f);
check('n° 147 : alerte déjà envoyée ou d’un autre compte : rien ne part (409)', r.status === 409 && !k.calls.some((c) => c[0].includes('resend')));
k = fakeD({ take: { token: 'pas-un-jeton"><script>' } }); r = await F.handle(req({ new_device: { alert: 'al-1' } }), env, k.f);
check('n° 147 : jeton mal formé : rien ne part', r.status === 409 && !k.calls.some((c) => c[0].includes('resend')));
check('n° 147 : HTML de l’e-mail : nom de l’appareil échappé', !/<script>/.test(F.newDeviceMail('', '<script>', new Date(), 'https://x/#pasmoi=ab').html));
// ---------- 5.3.0 : invitation du parent d'un joueur de 15 à 17 ans ----------
const TOK = 'b'.repeat(64);
function fakeP({ take = { email: 'parent@exemple.fr', token: TOK, expires_at: '2026-11-26T10:00:00Z', child_first: 'Léa', club: 'Club Test' } } = {}) {
  const k = fake({ admin: false }), base = k.f;
  k.f = async (url, o = {}) => { if (url.endsWith('/rpc/parent_invitation_take')) { k.calls.push([url, o]); return { ok: true, status: 200, json: async () => take }; } return base(url, o); };
  return k;
}
k = fakeP(); r = await F.handle(req({ parent_invite: { id: 'inv-1' } }), { ...env, appUrl: 'https://app.exemple/#x' }, k.f); b = await r.json();
const pi = bodyOf(k, 'api.resend.com/emails');
check('5.3.0 : invitation envoyée à l’adresse saisie par le joueur, pas à celle du compte', r.status === 200 && JSON.stringify(pi.to) === JSON.stringify(['parent@exemple.fr']));
check('5.3.0 : invitation lue une seule fois dans la base, au nom du joueur', bodyOf(k, '/rpc/parent_invitation_take')?.p_id === 'inv-1');
check('5.3.0 : lien #parent=… sur l’adresse de l’application', pi.html.includes('https://app.exemple/#parent=' + TOK) && pi.text.includes('#parent=' + TOK));
check('5.3.0 : le prénom et le club sont dans l’e-mail', pi.text.includes('Léa') && pi.text.includes('Club Test'));
k = fakeP({ take: null }); r = await F.handle(req({ parent_invite: { id: 'inv-1' } }), env, k.f);
check('5.3.0 : invitation déjà envoyée ou d’un autre joueur : rien ne part (409)', r.status === 409 && !k.calls.some((c) => c[0].includes('resend')));
k = fakeP({ take: { email: 'parent@exemple.fr', token: 'pas-un-jeton"><script>', club: 'C' } }); r = await F.handle(req({ parent_invite: { id: 'inv-1' } }), env, k.f);
check('5.3.0 : jeton mal formé : rien ne part', r.status === 409 && !k.calls.some((c) => c[0].includes('resend')));
k = fakeP({ take: { email: 'pas une adresse', token: TOK, club: 'C' } }); r = await F.handle(req({ parent_invite: { id: 'inv-1' } }), env, k.f);
check('5.3.0 : adresse invalide : rien ne part', r.status === 409 && !k.calls.some((c) => c[0].includes('resend')));
check('5.3.0 : HTML de l’invitation : prénom et club échappés', !/<script>/.test(F.parentInviteMail('<script>', '<script>', 'https://x/#parent=ab', new Date()).html));
// ---------- 5.4.0 · n° 201 : invitation du parent pour une conversation ----------
k = fakeP({ take: { email: 'parent@exemple.fr', token: TOK, expires_at: '2026-11-26T10:00:00Z', child_first: 'Lou', club: 'Club Test', purpose: 'conversation', requested_by: 'Coach' } });
r = await F.handle(req({ parent_invite: { id: 'inv-2' } }), env, k.f);
const pc = bodyOf(k, 'api.resend.com/emails');
check('n° 201 : l’invitation dit qui veut échanger avec l’enfant, et pourquoi l’accord est demandé', r.status === 200 && pc.text.includes('Coach, du club Club Test, souhaite échanger avec Lou') && pc.text.includes('onglet Messages') && pc.subject.includes('souhaite échanger avec Lou'));
check('n° 201 : HTML : nom du demandeur échappé', !/<script>/.test(F.parentInviteMail('Lou', 'C', 'https://x/#parent=ab', new Date(), 'conversation', '<script>').html));
// ---------- 5.4.0 · n° 182 : rappel de validation au président ----------
function fakeR({ rows = [{ club: 'Club 54', valid_by: '2026-11-20T10:00:00Z', email: 'pres@exemple.fr', first_name: 'Paul' }] } = {}) {
  const k = fake({ admin: false }), base = k.f;
  k.f = async (url, o = {}) => { if (url.endsWith('/rpc/validation_reminders_take')) { k.calls.push([url, o]); return { ok: true, status: 200, json: async () => rows }; } return base(url, o); };
  return k;
}
k = fakeR(); r = await F.handle(req({ validation_reminders: true }), { ...env, service: 'cle-serveur' }, k.f); b = await r.json();
const vr = bodyOf(k, 'api.resend.com/emails'), take = k.calls.find((c) => c[0].endsWith('/rpc/validation_reminders_take'));
check('n° 182 : le rappel part à l’adresse du président, réponses vers contact@', r.status === 200 && b.envoye === 1 && JSON.stringify(vr.to) === JSON.stringify(['pres@exemple.fr']) && vr.reply_to === 'contact@mypocketclub.fr');
check('n° 182 : les adresses sont lues avec la clé du serveur, pas celle de la personne', take && take[1].headers.apikey === 'cle-serveur' && !take[1].headers.Authorization);
k = fakeR(); r = await F.handle(req({ validation_reminders: true }), { ...env, service: 'eyJancienne' }, k.f);
check('n° 182 : ancienne clé service_role : aussi en Authorization', k.calls.find((c) => c[0].endsWith('/rpc/validation_reminders_take'))?.[1].headers.Authorization === 'Bearer eyJancienne');
check('n° 182 : le club et la date limite sont dans l’e-mail', vr.text.includes('Club 54') && vr.text.includes('20 novembre 2026'));
k = fakeR(); r = await F.handle(req({ validation_reminders: true }), env, k.f);
check('n° 182 : sans clé du serveur, rien ne part', r.status === 500 && !k.calls.some((c) => c[0].includes('resend')));
k = fakeR({ rows: [{ club: 'C', valid_by: '2026-11-20T10:00:00Z', email: 'pas une adresse' }] }); r = await F.handle(req({ validation_reminders: true }), { ...env, service: 'x' }, k.f); b = await r.json();
check('n° 182 : adresse invalide : rien ne part', b.envoye === 0 && !k.calls.some((c) => c[0].includes('resend')));
k = fakeR(); r = await F.handle(req({ validation_reminders: true }, ''), { ...env, service: 'x' }, k.f);
check('n° 182 : il faut être connecté pour déclencher l’envoi', r.status === 401);
// ---------- 5.11.0 · n° 228 : compteur ; n° 207 : attestation ; n° 187 : comptes inactifs ----------
const logs = (k) => k.calls.filter((c) => c[0].endsWith('/rpc/mail_log_add')).map((c) => JSON.parse(c[1].body));
k = fakeR(); r = await F.handle(req({ validation_reminders: true }), { ...env, service: 'cle-serveur' }, k.f);
check('n° 228 : le rappel est compté (type, réussite), sans adresse', logs(k).length === 1 && logs(k)[0].p_kind === 'rappel_validation' && logs(k)[0].p_ok === true && !JSON.stringify(logs(k)).includes('@'));
check('n° 228 : compté avec la clé du serveur', k.calls.find((c) => c[0].endsWith('/rpc/mail_log_add'))?.[1].headers.apikey === 'cle-serveur');
k = fake(); r = await F.handle(req({ test: true }), { ...env, service: 'cle-serveur' }, k.f);
check('n° 228 : l’e-mail de test est compté', logs(k).length === 1 && logs(k)[0].p_kind === 'test');
function fakeA({ take = { email: 'parent@exemple.fr', first_name: 'Ana', player: 'Léo', club: 'Club Test', club_id: 'c-1', season: '2026-2027', pdf: 'JVBERi0xLjQKJ' }, admin = false, rows = [] } = {}) {
  const k = fake({ admin }), base = k.f;
  k.f = async (url, o = {}) => {
    if (url.endsWith('/rpc/attestation_mail_take')) { k.calls.push([url, o]); return take ? { ok: true, status: 200, json: async () => take } : { ok: false, status: 400, json: async () => ({ message: 'Attestation déjà envoyée par e-mail' }) }; }
    if (url.endsWith('/rpc/inactive_warnings_take')) { k.calls.push([url, o]); return { ok: true, status: 200, json: async () => rows }; }
    if (url.endsWith('/rpc/mail_log_add') || url.endsWith('/rpc/admin_inactive_warn_note')) { k.calls.push([url, o]); return { ok: true, status: 200, json: async () => null }; }
    return base(url, o);
  };
  return k;
}
k = fakeA(); r = await F.handle(req({ attestation: { id: 'att-1' } }), { ...env, service: 's' }, k.f); b = await r.json();
const at = bodyOf(k, 'api.resend.com/emails');
check('n° 207 : l’attestation part à l’adresse donnée par la base, PDF joint', r.status === 200 && JSON.stringify(at.to) === '["parent@exemple.fr"]' && at.attachments?.[0]?.content === 'JVBERi0xLjQKJ' && /\.pdf$/.test(at.attachments[0].filename));
check('n° 207 : prénom, joueur, club et saison dans l’e-mail ; pas de désinscription (service)', at.text.includes('Ana') && at.text.includes('Léo') && at.text.includes('Club Test') && at.text.includes('2026-2027') && !/désinscri/i.test(at.text));
check('n° 207 : compté avec son club', logs(k)[0]?.p_kind === 'attestation' && logs(k)[0]?.p_club === 'c-1');
k = fakeA({ take: null }); r = await F.handle(req({ attestation: { id: 'att-1' } }), env, k.f);
check('n° 207 : déjà envoyée ou pas le droit : rien ne part', r.status === 403 && !k.calls.some((c) => c[0].includes('resend')));
k = fakeA({ take: { email: 'parent@exemple.fr', pdf: 'pas un pdf' } }); r = await F.handle(req({ attestation: { id: 'att-1' } }), env, k.f);
check('n° 207 : PDF illisible : rien ne part', r.status === 403 && !k.calls.some((c) => c[0].includes('resend')));
check('n° 207 : HTML : noms échappés', !/<script>/.test(F.attestationMail('<script>', '<script>', '<script>', '2026').html));
const rows187 = [{ email: 'vieux@exemple.fr', first_name: 'Marc', until: '2026-12-13' }, { email: 'pas une adresse', first_name: 'X', until: '2026-12-13' }];
k = fakeA({ admin: false, rows: rows187 }); r = await F.handle(req({ inactive_warnings: true }), { ...env, service: 's' }, k.f);
check('n° 187 : réservé à l’administrateur', r.status === 403 && !k.calls.some((c) => c[0].includes('resend') || c[0].endsWith('/rpc/inactive_warnings_take')));
k = fakeA({ admin: true, rows: rows187 }); r = await F.handle(req({ inactive_warnings: true }), { ...env, service: 's', appUrl: 'https://mypocketclub.fr/' }, k.f); b = await r.json();
const iw = bodyOf(k, 'api.resend.com/emails');
check('n° 187 : un e-mail par compte valide, date de la corbeille et lien pour garder le compte', b.envoye === 1 && JSON.stringify(iw.to) === '["vieux@exemple.fr"]' && iw.text.includes('13 décembre 2026') && iw.text.includes('https://mypocketclub.fr/') && iw.text.includes('Marc'));
check('n° 187 : adresses lues avec la clé du serveur, 40 au plus', (() => { const c = k.calls.find((x) => x[0].endsWith('/rpc/inactive_warnings_take')); return c && c[1].headers.apikey === 's' && JSON.parse(c[1].body).p_limit === 40; })());
check('n° 187 : noté au journal admin et compté', k.calls.some((c) => c[0].endsWith('/rpc/admin_inactive_warn_note')) && logs(k).some((x) => x.p_kind === 'prevenance_inactif'));
k = fakeA({ admin: true, rows: rows187 }); r = await F.handle(req({ inactive_warnings: true }), env, k.f);
check('n° 187 : sans clé du serveur, rien ne part', r.status === 500 && !k.calls.some((c) => c[0].includes('resend')));
// ---------- 5.11.0 · n° 96 : e-mail au dirigeant d'un club absent ----------
const TOK96 = 'a'.repeat(64);
function fakeO({ prep = { outreach: 'o-1', email: 'contact@club.fr', token: TOK96, club: 'Volley Club', city: 'Lardy', first_name: 'Léa', last_name: 'Martin', count: 3, relance: false, source: 'Site du club' }, admin = true, resendOk = true } = {}) {
  const k = fake({ admin, resendOk }), base = k.f;
  k.f = async (url, o = {}) => {
    if (url.endsWith('/rpc/admin_outreach_prepare')) { k.calls.push([url, o]); return prep ? { ok: true, status: 200, json: async () => prep } : { ok: false, status: 400, json: async () => ({ message: 'Cette adresse a refusé tout envoi : on ne lui écrit plus' }) }; }
    if (url.endsWith('/rpc/mail_log_add') || url.endsWith('/rpc/admin_outreach_failed')) { k.calls.push([url, o]); return { ok: true, status: 200, json: async () => null }; }
    return base(url, o);
  };
  return k;
}
k = fakeO(); r = await F.handle(req({ club_outreach: { request: 'cr-1', email: 'contact@club.fr', source: 'Site du club' } }), { ...env, service: 's', appUrl: 'https://mypocketclub.fr/' }, k.f); b = await r.json();
const om = bodyOf(k, 'api.resend.com/emails');
check('n° 96 : l’e-mail part du sous-domaine info., réponses sur contact@', r.status === 200 && /info\.mypocketclub\.fr/.test(om.from) && om.reply_to === 'contact@mypocketclub.fr' && JSON.stringify(om.to) === '["contact@club.fr"]');
check('n° 96 : texte validé (tutoiement, nom du demandeur, nombre, gratuité)', om.subject === 'Un membre de ton club voudrait utiliser mypocketclub' && om.text.includes('Un membre de ton club, Léa Martin, voudrait que Volley Club (Lardy) soit sur mypocketclub. 3 membres') && om.text.includes('Teste gratuitement : tout ton club jusqu’à la fin de la saison') && !/c’est gratuit/i.test(om.text) && om.text.includes('Réponds simplement'));
check('n° 96 : lien de désinscription dans le texte et dans l’en-tête List-Unsubscribe', om.text.includes('https://mypocketclub.fr/#desinscription=' + TOK96) && om.headers?.['List-Unsubscribe'] === '<https://mypocketclub.fr/#desinscription=' + TOK96 + '>');
check('n° 96 : l’e-mail dit d’où vient l’adresse', om.text.includes('nous avons trouvé cette adresse ici : site du club'));
check('n° 96 : compté comme e-mail d’information', logs(k).some((x) => x.p_kind === 'information' && x.p_ok === true));
k = fakeO({ admin: false }); r = await F.handle(req({ club_outreach: { request: 'cr-1', email: 'contact@club.fr', source: 'x' } }), env, k.f);
check('n° 96 : réservé à l’administrateur', r.status === 403 && !k.calls.some((c) => c[0].includes('resend') || c[0].endsWith('/rpc/admin_outreach_prepare')));
k = fakeO({ prep: null }); r = await F.handle(req({ club_outreach: { request: 'cr-1', email: 'refus@club.fr', source: 'x' } }), env, k.f); b = await r.json();
check('n° 96 : adresse de la liste noire : rien ne part, raison renvoyée', r.status === 403 && /refusé tout envoi/.test(b.erreur) && !k.calls.some((c) => c[0].includes('resend')));
k = fakeO({ prep: { outreach: 'o-1', email: 'contact@club.fr', token: TOK96, club: 'C', relance: true } }); r = await F.handle(req({ club_outreach: { request: 'cr-1', relance: true } }), env, k.f);
const rel = bodyOf(k, 'api.resend.com/emails');
check('n° 96 : relance : « Relance · » dans l’objet, une seule fois annoncée', rel.subject.startsWith('Relance · ') && rel.text.includes('une seule fois'));
k = fakeO({ resendOk: false }); r = await F.handle(req({ club_outreach: { request: 'cr-1', email: 'contact@club.fr', source: 'x' } }), env, k.f);
check('n° 96 : refus de Resend : l’envoi est annulé dans la base (on peut réessayer)', r.status === 502 && k.calls.some((c) => c[0].endsWith('/rpc/admin_outreach_failed')));
check('5.13.0 · n° 236 : demande anonyme : « Un membre de ton club voudrait… », sans nom', F.clubOutreachMail({ club: 'Volley Club', city: 'Lardy' }, 'https://x/#desinscription=ab').text.includes('Un membre de ton club voudrait que Volley Club (Lardy) soit sur mypocketclub.'));
{ const lm = F.clubOutreachMail({ club: 'Volley Lointain', city: 'Lointainville', loan_dir: 'sortant', loan_from: 'BC Testville', first_name: 'Coach', last_name: 'Nommé' }, 'https://x/#desinscription=ab');
  check('bêta 1.7.2 · n° 293 : e-mail « prêt » : le club qui prête, sans nom de personne, lien de refus', lm.subject.includes('BC Testville') && lm.text.includes('BC Testville prête cette saison un de ses joueurs à Volley Lointain (Lointainville)') && !lm.text.includes('Nommé') && !lm.text.includes('Un membre de ton club') && lm.text.includes('#desinscription=ab'));
  const le = F.clubOutreachMail({ club: 'Volley Lointain', loan_dir: 'entrant', loan_from: 'BC Testville', relance: true }, 'L');
  check('bêta 1.7.2 · n° 293 : e-mail « prêt » entrant et relance', le.subject.startsWith('Relance · ') && le.text.includes('Un de tes joueurs joue cette saison en prêt à BC Testville')); }
check('n° 96 : HTML : nom du demandeur et du club échappés', !/<script>/.test(F.clubOutreachMail({ first_name: '<script>', club: '<script>' }, 'https://x/#desinscription=ab').html));
// 5.12.0 · n° 162 (façon 1) : P.-S. seulement si la base le dit (club reçu absent de mypocketclub)
check('n° 162 : sans réponse de la base, pas de P.-S.', !cm.text.includes('P.-S.') && !cm.html.includes('P.-S.'));
k = fakeC({ ps: true }); r = await F.handle(req(conv()), env, k.f, new Date('2026-11-10T09:00:00Z'));
const pm = bodyOf(k, 'api.resend.com/emails');
check('n° 162 : club reçu absent : P.-S. en tutoiement, avec le lien du site', r.status === 200 && pm.text.includes('P.-S. Nous utilisons mypocketclub') && pm.text.includes('Si ça te dit de l’essayer, teste-le gratuitement : https://mypocketclub.fr') && pm.text.includes('mypocketclub, tout ton club dans ta poche') && /P\.-S\.[^<]*<a href="https:\/\/mypocketclub\.fr"/.test(pm.html));
check('n° 162 : le P.-S. vient avant la signature « Envoyé avec mypocketclub »', pm.text.indexOf('P.-S.') < pm.text.indexOf('Envoyé avec mypocketclub'));
check('n° 162 : la base reçoit l’envoi réservé et l’adresse saisie', bodyOf(k, '/rpc/convocation_ps')?.p_send === 'envoi-1' && bodyOf(k, '/rpc/convocation_ps')?.p_email === 'jean@club.fr');
k = fakeC({ ps: false }); await F.handle(req(conv()), env, k.f);
check('n° 162 : club déjà inscrit (réponse « non ») : pas de P.-S.', !bodyOf(k, 'api.resend.com/emails').text.includes('P.-S.'));
check('n° 162 : e-mail de service : pas de lien de désinscription', !pm.text.includes('desinscription') && !pm.headers);

// ---------- 5.17.0 · n° 256 · logo et mise en page commune ----------
const R = await import('../supabase/functions/recommander-club/index.ts');
const LOGO = 'https://mypocketclub.fr/img/logo-mypocketclub-mail.png';
const all = [F.testMail('Gaël', new Date()), F.newDeviceMail('Léa', 'Android', new Date(), 'https://x/#pasmoi=1'), F.parentInviteMail('Tom', 'Club', 'https://x/#parent=1', new Date()),
  F.validationReminderMail('Léa', 'Club', new Date()), F.attestationMail('Léa', 'Tom', 'Club', '2026-2027'), F.inactiveMail('Léa', new Date(), 'https://x/'),
  F.clubOutreachMail({ first_name: 'Léa', club: 'Club' }, 'https://x/#desinscription=1'), F.convocationMail(CD, 'C', 1, { last: 'Dupont' }), F.convocationMail(CD, 'P', 1, { last: 'Dupont' }), R.recommendMail('Léa', 'Club', 'https://x/#desinscription=1')];
check('5.17.0 · n° 256 : les 10 modèles ont le logo complet (PNG du vrai site), plus le « my » écrit en texte', all.every((m) => m.html.includes(LOGO) && m.html.includes('alt="mypocketclub"') && !m.html.includes('>my</span>')));
check('5.17.0 · n° 256 : carte blanche de 520 px et filet jaune sous le logo', all.every((m) => m.html.includes('max-width:520px') && m.html.includes('border-bottom:4px solid #FFC93C')));
check('5.17.0 · n° 256 : plus aucun « c’est gratuit »', all.every((m) => !/c[’']est gratuit/i.test(m.text + m.html)));
check('5.17.0 · n° 256 : pied « Tout ton club dans ta poche » (sauf la convocation : « Envoyé avec mypocketclub »)', all.filter((m) => !/onvocation/.test(m.subject)).every((m) => m.html.includes('Tout ton club dans ta poche') && m.text.includes('Tout ton club dans ta poche · https://mypocketclub.fr')) && all.filter((m) => /onvocation/.test(m.subject)).every((m) => m.html.includes('Envoyé avec mypocketclub') && m.html.includes('width="150"')));
check('5.17.0 · n° 256 : même mise en page et même corps dans les deux fonctions', F.mailLayout('x') === R.mailLayout('x') && JSON.stringify(F.pitchMail(['a'], 'b', 'c')) === JSON.stringify(R.pitchMail(['a'], 'b', 'c')));
const rm = R.recommendMail('Léa', 'Club', 'L'), dm = F.clubOutreachMail({ first_name: 'Léa', club: 'Club' }, 'L');
check('5.17.0 · n° 256 : recommandation et démarchage : message de marque et « Teste gratuitement »', [rm, dm].every((m) => m.text.includes('mypocketclub, tout ton club dans ta poche. L’application qui fait vivre ton club : agenda, appel, convocations, messages, cotisations, exercices, tactiques. Pour le bureau, les coachs, les joueurs et les familles.') && m.text.includes('Teste gratuitement : tout ton club jusqu’à la fin de la saison, ou une équipe pendant une saison complète.')));
check('5.17.0 · n° 256 : seule l’ouverture change entre recommandation et démarchage', rm.text.split('\n\n').slice(2, 6).join() === dm.text.split('\n\n').slice(2, 6).join());
k = fakeC({ pre: true }); await F.handle(req(conv()), env, k.f);
check('5.17.0 · n° 256 : convocation après une pré-convocation vers ce contact : « Elle remplace la pré-convocation »', bodyOf(k, 'api.resend.com/emails').text.includes('Elle remplace la pré-convocation envoyée précédemment.') && bodyOf(k, 'rpc/convocation_had_pre').p_send === 'envoi-1');
k = fakeC({ pre: false }); await F.handle(req(conv()), env, k.f);
check('5.17.0 · n° 256 : sans pré-convocation vers ce contact : pas de phrase', !bodyOf(k, 'api.resend.com/emails').text.includes('pré-convocation'));
k = fakeC(); await F.handle(req(conv()), env, k.f);
check('5.17.0 · n° 256 : sans réponse de la base : pas de phrase', !bodyOf(k, 'api.resend.com/emails').text.includes('remplace la pré-convocation'));
k = fakeC({ pre: true }); await F.handle(req(conv({ step: 'P' })), env, k.f);
check('5.17.0 · n° 256 : une pré-convocation ne demande rien à la base et n’a pas la phrase', !k.calls.some((c) => c[0].endsWith('convocation_had_pre')) && !bodyOf(k, 'api.resend.com/emails').text.includes('remplace la pré'));

// ---------- 5.17.0 · n° 257 · « ta demande est validée » ----------
{
  const calls = []; const f = async (url, o = {}) => { calls.push([url, o]); const res = (s, b) => ({ ok: s < 300, status: s, json: async () => b });
    if (url.endsWith('/auth/v1/user')) return res(200, { email: 'pres@exemple.fr' }); if (url.endsWith('/rpc/is_app_admin')) return res(200, false); if (url.endsWith('/rpc/my_profile')) return res(200, { first_name: 'Paul' });
    if (url.endsWith('/rpc/validation_mails_take')) return res(200, [{ kind: 'adhesion', club: 'Boissy Basket', label: 'Joueur · U18 Masculin', email: 'lea@exemple.fr', first_name: 'Léa' }, { kind: 'club', club: 'Volley Lardy', label: 'Président', email: 'pres@lardy.fr', first_name: '' }, { email: 'pas-une-adresse' }]);
    if (url === 'https://api.resend.com/emails') return res(200, { id: 'v' }); return res(404, {}); };
  const r = await F.handle(req({ validated: true }), { ...env, service: 'sb_secret_x', appUrl: 'https://mypocketclub.fr/' }, f); const b = await r.json();
  const sent = calls.filter((c) => c[0] === 'https://api.resend.com/emails').map((c) => JSON.parse(c[1].body));
  check('5.17.0 · n° 257 : les e-mails en attente partent (adresses valides seulement), avec la clé du serveur', r.status === 200 && b.envoye === 2 && sent.length === 2 && calls.find((c) => c[0].endsWith('validation_mails_take'))[1].headers.apikey === 'sb_secret_x');
  check('5.17.0 · n° 257 : adhésion : « Bienvenue à Boissy Basket : ta demande est validée », rôle et équipe', sent[0].subject === 'Bienvenue à Boissy Basket : ta demande est validée' && sent[0].text.includes('Joueur · U18 Masculin') && sent[0].text.includes('Bonjour Léa,') && sent[0].html.includes('logo-mypocketclub-mail.png'));
  check('5.17.0 · n° 257 : club validé : objet et texte du président', sent[1].subject === 'Volley Lardy est validé par mypocketclub' && sent[1].text.includes('envoi des convocations'));
  check('5.17.0 · n° 257 : e-mail de service : dit pourquoi (pas de notification), pas de désinscription', sent.every((m) => m.text.includes('notifications ne sont pas activées') && !m.headers));
  check('5.17.0 · n° 257 : compté comme « validation »', calls.filter((c) => c[0].endsWith('mail_log_add')).every((c) => JSON.parse(c[1].body).p_kind === 'validation'));
}

// ---------- bêta 1.8.0 · n° 298 · e-mail de prêt au président de l'autre club ----------
{
  const mk = (prep, resendOk = true) => {
    const calls = []; const f = async (url, o = {}) => { calls.push([url, o]); const res = (s, b) => ({ ok: s < 300, status: s, json: async () => b });
      if (url.endsWith('/auth/v1/user')) return res(200, { email: 'coach@exemple.fr' }); if (url.endsWith('/rpc/is_app_admin')) return res(200, false); if (url.endsWith('/rpc/my_profile')) return res(200, { first_name: 'Lily' });
      if (url.endsWith('/rpc/loan_mail_prepare')) return prep;
      if (url.endsWith('/rpc/loan_mail_finish')) return res(200, null);
      if (url === 'https://api.resend.com/emails') return resendOk ? res(200, { id: 'p' }) : res(422, { message: 'domaine refusé' });
      return res(200, null); };
    return { calls, f };
  };
  const ID = '11111111-2222-4333-8444-555555555555', TOK = 'a'.repeat(40);
  const good = (o = {}) => ({ ok: true, status: 200, json: async () => ({ email: 'marie@club.test', first_name: 'Marie', player: 'Lou M.', dir: 'sortant', season: '2026-2027', club: 'Boissy Basket 91', club_id: ID, other: 'Volley Lointain', other_city: 'Ville', mpc: false, reply: 'corr@boissy.test', token: TOK, ...o }) });
  let k = mk(good()); let r = await F.handle(req({ loan_mail: { loan: ID } }), { ...env, service: 'sb_secret_x' }, k.f);
  let sent = k.calls.filter((c) => c[0] === 'https://api.resend.com/emails').map((c) => JSON.parse(c[1].body));
  check('1.8.0 · n° 298 : prêt : un e-mail au président, réservé puis noté « envoyé »', r.status === 200 && sent.length === 1 && sent[0].to[0] === 'marie@club.test' && k.calls.some((c) => c[0].endsWith('loan_mail_finish') && JSON.parse(c[1].body).p_ok === true));
  check('1.8.0 · n° 298 : « Bonjour Marie », « Prénom N. » du joueur, sens du prêt et licence', sent[0].text.startsWith('Bonjour Marie,') && sent[0].text.includes('Boissy Basket 91 prête Lou M. à Volley Lointain pour la saison 2026-2027') && sent[0].text.includes('Sa licence reste à Boissy Basket 91'));
  check('1.8.0 · n° 298 : jamais le nom du coach, aucune publicité', !/Lily/.test(sent[0].text) && !sent[0].text.includes('Teste gratuitement') && !sent[0].text.includes('Découvrir mypocketclub'));
  check('1.8.0 · n° 298 : charte et slogan, lien « me désinscrire » et en-tête List-Unsubscribe', sent[0].html.includes('Tout ton club dans ta poche') && sent[0].html.includes('me désinscrire') && /desinscription=a{40}/.test(sent[0].headers['List-Unsubscribe']));
  check('1.8.0 · n° 298 : réponses vers le contact du club qui prête', sent[0].reply_to === 'corr@boissy.test');
  check('1.8.0 · n° 298 : hors mpc : dit pourquoi on a son adresse et combien de temps on la garde', sent[0].text.includes('t\'a indiqué comme président') && sent[0].text.includes('jusqu\'à la fin de la saison'));
  check('1.8.0 · n° 298 : compté comme « pret » avec le club', k.calls.some((c) => c[0].endsWith('mail_log_add') && JSON.parse(c[1].body).p_kind === 'pret' && JSON.parse(c[1].body).p_club === ID));
  k = mk(good({ dir: 'entrant', mpc: true, reply: null, first_name: '' })); r = await F.handle(req({ loan_mail: { loan: ID } }), env, k.f);
  sent = k.calls.filter((c) => c[0] === 'https://api.resend.com/emails').map((c) => JSON.parse(c[1].body));
  check('1.8.0 · n° 298 : « en prêt » : licence dans l\'autre club ; club sur mpc : « tu es président … sur mypocketclub »', sent[0].text.includes('Lou M., licencié à Volley Lointain, joue pour la saison 2026-2027 en prêt à Boissy Basket 91') && sent[0].text.includes('tu es président de Volley Lointain sur mypocketclub') && sent[0].text.startsWith('Bonjour,'));
  check('1.8.0 · n° 298 : sans contact qui montre son e-mail : réponses vers contact@', sent[0].reply_to === env.replyTo);
  k = mk({ ok: false, status: 400, json: async () => ({ message: 'Limite du jour atteinte (1 e-mail de prêt par jour pour ton club) : réessaie demain' }) }); r = await F.handle(req({ loan_mail: { loan: ID } }), env, k.f);
  check('1.8.0 · n° 298 : plafond du club : rien ne part, 429 et raison', r.status === 429 && /Limite du jour/.test((await r.json()).erreur) && !k.calls.some((c) => c[0] === 'https://api.resend.com/emails'));
  k = mk(good(), false); r = await F.handle(req({ loan_mail: { loan: ID } }), env, k.f);
  check('1.8.0 · n° 298 : refus de Resend : noté « échec » avec la raison, 502', r.status === 502 && k.calls.some((c) => c[0].endsWith('loan_mail_finish') && JSON.parse(c[1].body).p_ok === false && JSON.parse(c[1].body).p_error === 'domaine refusé'));
  k = mk(good()); r = await F.handle(req({ loan_mail: { loan: 'pas-un-id' } }), env, k.f);
  check('1.8.0 · n° 298 : identifiant de prêt invalide : refusé avant tout appel', r.status === 400 && !k.calls.some((c) => c[0].endsWith('loan_mail_prepare')));
  const sub = F.loanMail({ dir: 'sortant', club: 'A\r\nB', other: 'C', player: 'D E.' }, 'L').subject;
  check('1.8.0 · n° 298 : objet sans saut de ligne', !/[\r\n]/.test(sub));
  // bêta 2.7.0 · n° 293 et 298 : prêt groupé, un seul e-mail
  k = mk(good({ players: ['Léa M.', 'Lou M.', 'Tom D.'] })); r = await F.handle(req({ loan_mail: { loan: ID } }), env, k.f);
  sent = k.calls.filter((c) => c[0] === 'https://api.resend.com/emails').map((c) => JSON.parse(c[1].body));
  check('2.7.0 · prêt groupé : un seul e-mail, les trois « Prénom N. »', r.status === 200 && sent.length === 1 && sent[0].text.includes('Boissy Basket 91 prête Léa M., Lou M. et Tom D. à Volley Lointain pour la saison 2026-2027. Leurs licences restent à Boissy Basket 91.'));
  check('2.7.0 · prêt groupé : objet au pluriel, « ces prêts », « des prêts »', sent[0].subject === 'Prêt de 3 joueurs : ils jouent à Volley Lointain cette saison' && sent[0].text.includes('Une question sur ces prêts ?') && sent[0].text.includes('le temps des prêts'));
  const ent = F.loanMail({ dir: 'entrant', club: 'A', other: 'B', season: '2026-2027', players: ['X Y.', 'Z W.'] }, 'L').text;
  check('2.7.0 · prêt groupé « en prêt » : « licenciés à B, jouent … »', ent.includes('X Y. et Z W., licenciés à B, jouent pour la saison 2026-2027 en prêt à A. Leurs licences restent à B.'));
  check('2.7.0 · un seul joueur dans la liste : texte d\'avant', F.loanMail({ dir: 'sortant', club: 'A', other: 'B', season: 'S', players: ['Lou M.'] }, 'L').text.includes('A prête Lou M. à B pour la saison S. Sa licence reste à A.'));
}
console.log(`\n   ${ok} réussis sur ${ok + ko} tests d'e-mail`);
if (ko) process.exitCode = 1;
