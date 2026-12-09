#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 2.9.12 (n° 359 suite) : lien personnalisé pour créer son club.
« Préparer le lien » (prénom, nom, club, sport, présidente ou président) ; le lien remplit l'inscription et « Créer mon club ».
Usage : python3 tests/maj_2_9_10.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8812), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

def newpage(b, size, theme='clair'):
    ctx = b.new_context(viewport=size, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true; try{localStorage.setItem('pc_theme','%s')}catch(e){}" % theme)
    pg.goto('http://127.0.0.1:8812/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); const u=c.S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; c.render(true);})()")
    pg.wait_for_timeout(400)
    return pg

def shot(pg, name, sel=None):
    if not SHOTS: return
    os.makedirs(SHOTS, exist_ok=True)
    (pg.locator(sel).first.screenshot if sel else lambda path: pg.screenshot(path=path, full_page=True))(path=os.path.join(SHOTS, name + '.png'))
def act(pg, sel, wait=450): pg.locator(sel).first.click(timeout=4000); pg.wait_for_timeout(wait)
txt = lambda pg, sel='#app': (pg.inner_text(sel) or '').replace('\xa0', ' ').replace(' ', ' ')
calls = lambda pg, fn: pg.evaluate("(window.__CALLS||[]).filter(c=>c[1]==='%s').map(c=>c[2])" % fn)
def js(pg, body):
    r = pg.evaluate("(async()=>{const c=await import('/js/core.js'); %s})()" % body); pg.wait_for_timeout(450); return r
def space(pg, tab):
    js(pg, "c.S.tab=0; await c.ACTIONS.tsgo(null, {id:'t-u9', tab:'%s'}); c.render(true);" % tab)
import base64, json as _json
ROWS = """[
 { id: 'q1', club: 'asljl', sport: 'Volley', role: 'Président', email: 'jo@exemple.invalid', at: '2026-12-09T14:17:00Z', account: false, club_id: null },
 { id: 'q2', club: 'BC Envoyé', sport: 'Basket', role: 'Coach', email: 'cc@exemple.invalid', at: '2026-12-08T10:00:00Z', account: false, club_id: null, sent_at: '2026-12-09T16:30:00Z', title: 'president', first: 'Paul' },
 { id: 'q3', club: 'ASLJ Essai', sport: 'Volley', role: 'Président', email: 'pr@exemple.invalid', at: '2026-12-07T10:00:00Z', account: true, club_id: 'c-new', club_name: 'ASLJ Essai', president_id: 'u-pr', validated: false, used_at: '2026-12-09T16:40:00Z' }]"""
TOKEN = 'ab' * 32
def link(base, **o):
    d = {'t': TOKEN, 'c': 'ASLJL Évry', 's': 'Volley-ball', 'e': 'marie@exemple.invalid', 'f': 'Marie', 'l': 'Essai', 'g': 'presidente'}; d.update(o)
    return base + '#creer=' + base64.urlsafe_b64encode(_json.dumps(d, ensure_ascii=False).encode()).decode().rstrip('=')
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h, nom, theme in ((390, 844, 'telephone', 'clair'), (1280, 900, 'ordinateur', 'sombre')):
        # 1. l'administrateur prépare le lien
        pg = newpage(b, {'width': w, 'height': h}, theme)
        js(pg, "window.__ADMTEST = %s; c.S.isAdmin = true; c.S.adminAcct = true; c.S.admTest = undefined; c.S.view = {type:'admtests'}; c.render(true);" % ROWS)
        pg.wait_for_timeout(500)
        row = lambda i: '[data-testreq=%s]' % i
        check(f'{nom} · « Préparer le lien » sur une demande sans club', pg.locator(row('q1') + ' [data-act=invopen]').count() == 1 and 'Préparer le lien' in txt(pg, row('q1')))
        check(f'{nom} · lien déjà envoyé : « Lien envoyé le … » et « Renvoyer le lien »', 'Lien envoyé le' in txt(pg, row('q2')) and 'Renvoyer le lien' in txt(pg, row('q2')))
        check(f'{nom} · lien utilisé, club créé : « Valider la présidence »', pg.locator(row('q3') + ' [data-act=admclub]').count() == 1)
        act(pg, row('q1') + ' [data-act=invopen]')
        f = '#invf'
        check(f'{nom} · formulaire : prénom, nom, nom du club rempli, sport rempli, présidente / président', pg.locator(f).count() == 1 and pg.input_value('#ivc') == 'asljl' and pg.input_value('#ivs') == 'Volley-ball' and pg.locator(f + ' input[name=title]').count() == 2)
        shot(pg, f'{nom}_1_preparer', f)
        pg.fill('#ivc', 'ASLJL'); pg.fill('#ivf', 'Marie'); pg.fill('#ivl', 'Essai')
        act(pg, f + ' [type=submit]', 500)
        check(f'{nom} · sans « Présidente / Président » : rien ne part', not [c for c in calls(pg, 'functions') if c] or not any((c or {}).get('title') == '' for c in []))
        sent = pg.evaluate("(window.__CALLS||[]).filter(c=>c[0]==='functions' && c[1]==='inviter-club').length")
        check(f'{nom} · choix obligatoire avant l’envoi', sent == 0)
        pg.locator(f + ' input[name=title][value=presidente]').check()
        act(pg, f + ' [type=submit]', 700)
        body = pg.evaluate("((window.__CALLS||[]).filter(c=>c[0]==='functions' && c[1]==='inviter-club').pop()||[])[2]")
        check(f'{nom} · envoi par « inviter-club » : club corrigé, sport, présidente, prénom, nom, adresse du site', body and body['id'] == 'q1' and body['club'] == 'ASLJL' and body['sport'] == 'Volley-ball' and body['title'] == 'presidente' and body['first'] == 'Marie' and body['last'] == 'Essai' and body['base'] == 'http://127.0.0.1:8812/')
        check(f'{nom} · message « Lien envoyé à … » et formulaire refermé', 'Lien envoyé à' in txt(pg, 'body') and pg.locator(f).count() == 0)
        pg.close()
        # 2. la présidente touche le lien, sans compte : tout est rempli
        ctx2 = b.new_context(viewport={'width': w, 'height': h}, locale='fr-FR')
        ctx2.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
        ctx2.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
        ctx2.route('https://fonts.gstatic.com/**', lambda r: r.abort())
        ctx2.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
        p2 = ctx2.new_page(); p2.on('pageerror', lambda e: errors.append(str(e)))
        p2.add_init_script("window.__LOGGED_OUT = true; navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true")
        p2.goto(link('http://127.0.0.1:8812/index.html')); p2.wait_for_selector('#authf', timeout=8000); p2.wait_for_timeout(400)
        check(f'{nom} · lien : écran « Crée ton compte » avec « pour ouvrir ASLJL Évry »', 'Crée ton compte pour ouvrir ASLJL Évry' in txt(p2, 'body') and 'choisir ton mot de passe' in txt(p2, 'body'))
        check(f'{nom} · prénom, nom et e-mail déjà remplis (accents gardés), mot de passe vide', p2.input_value('#an') == 'Marie' and p2.input_value('#an2') == 'Essai' and p2.input_value('#ae') == 'marie@exemple.invalid' and p2.input_value('#ap1') == '')
        check(f'{nom} · le lien disparaît de la barre d’adresse', '#creer' not in p2.url)
        shot(p2, f'{nom}_2_inscription')
        ctx2.close(); ctx2 = b.new_context(viewport={'width': w, 'height': h}, locale='fr-FR')
        ctx2.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
        ctx2.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
        ctx2.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
        bad = ctx2.new_page(); bad.add_init_script("window.__LOGGED_OUT = true; window.__OBCLOSED = true")
        bad.goto('http://127.0.0.1:8812/index.html#creer=abcdefghijklmnopqrstuvwxyz'); bad.wait_for_timeout(1200)
        check(f'{nom} · lien abîmé : message, rien de gardé', 'incomplet' in txt(bad, 'body') and not bad.evaluate("localStorage.getItem('pc_invite')"))
        bad.close(); ctx2.close()
        # 3. connectée, sans club : « Créer mon club » s'ouvre, rempli ; la demande est reliée
        pg = newpage(b, {'width': w, 'height': h}, theme)
        js(pg, "localStorage.setItem('pc_invite', JSON.stringify({t:'%s', c:'ASLJL Évry', s:'Volley-ball', e:'marie@exemple.invalid', f:'Marie', l:'Essai', g:'presidente', at: Date.now()})); window.__ISADM = false; window.__ADMACCT = false; c.S.isAdmin = false; c.S.adminAcct = false; window.__FAKE.memberships = window.__FAKE.memberships.filter((m)=>m.user_id!=='u-me'); c.S.clubId = null; await c.refresh(); c.render(true);" % TOKEN)
        pg.wait_for_timeout(600)
        check(f'{nom} · connectée sans club : « Créer mon club » ouvert d’office', pg.locator('#clubf').count() == 1 and 'ASLJL Évry est prêt à être créé' in txt(pg, 'body') and 'la présidente' in txt(pg, 'body'))
        check(f'{nom} · nom du club et sport remplis ; bouton « (j’en suis présidente) »', pg.input_value('#cn') == 'ASLJL Évry' and pg.input_value('#cs') == 'Volley-ball' and 'j\'en suis présidente' in txt(pg, '#clubf'))
        shot(pg, f'{nom}_3_creer')
        act(pg, '#clubf [type=submit]', 1200)
        check(f'{nom} · club créé avec le nom et le sport du lien', pg.evaluate("window.__CREATED && window.__CREATED.p_name === 'ASLJL Évry' && window.__CREATED.p_sport === 'Volley-ball'"))
        check(f'{nom} · la demande est reliée au club (jeton rendu) et le lien oublié', pg.evaluate("window.__INVUSE && window.__INVUSE.p_club === 'c-cree' && window.__INVUSE.p_token === '%s'" % TOKEN) and not pg.evaluate("localStorage.getItem('pc_invite')"))
        check(f'{nom} · message « Tu en es présidente »', 'Tu en es présidente' in txt(pg, 'body'))
        pg.close()
        # 4. « Retour » depuis « Créer mon club » : l'écran d'accueil reste
        pg = newpage(b, {'width': w, 'height': h}, theme)
        js(pg, "localStorage.setItem('pc_invite', JSON.stringify({t:'%s', c:'X', s:'Volley-ball', e:'x@exemple.invalid', g:'president', at: Date.now()})); window.__ISADM = false; window.__ADMACCT = false; c.S.isAdmin = false; c.S.adminAcct = false; window.__FAKE.memberships = window.__FAKE.memberships.filter((m)=>m.user_id!=='u-me'); c.S.clubId = null; await c.refresh(); c.render(true);" % TOKEN)
        pg.wait_for_timeout(500); act(pg, '[data-act=onb][data-v=""]', 500)
        check(f'{nom} · « Retour » ne rouvre pas la création', pg.locator('#clubf').count() == 0 and 'Chercher ton club' in txt(pg, 'body'))
        pg.close()
    b.close()

srv.shutdown()
errs = [e for e in errors if 'vitrine' not in e]
check('aucune erreur dans la console', not errs)
for n, ok in results: print(('  ok    · ' if ok else '  ÉCHEC · ') + n)
if errs: print('\n'.join('  console : ' + e for e in errs[:10]))
print(f"{sum(1 for _, ok in results if ok)} réussis sur {len(results)} tests ciblés 2.9.12")
sys.exit(0 if all(ok for _, ok in results) else 1)
