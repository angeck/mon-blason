#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.9.14 (fin de l'audit de sécurité, S6) : un visiteur sans compte qui demande
l'ajout d'un club passe par l'anti-robot et la fonction recommander-club (mode « demande ») ; un compte connecté garde request_club.
Usage : python3 tests/maj_2_9_14.py (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8814), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

def page(b, logged_out):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true;" + (" window.__LOGGED_OUT = true;" if logged_out else ""))
    pg.goto('http://127.0.0.1:8814/index.html'); pg.wait_for_timeout(1500)
    return ctx, pg

def fill(pg):
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.reco={has:'non', share:'non', club:'ES Nulle Part'}; c.S.view={type:'reco'}; c.render(true);})()"); pg.wait_for_timeout(500)
    pg.fill('#rcv', 'Exempleville'); pg.select_option('#rcs', 'Handball'); pg.check('[name=age]')

with sync_playwright() as p:
    b = p.chromium.launch()
    # ---- visiteur sans compte ----
    ctx, pg = page(b, True)
    fill(pg)
    check('S6 · visiteur : la vérification anti-robot est sur le formulaire', pg.evaluate("!!document.querySelector('#recof #ts')"))
    pg.click('#recof [type=submit]'); pg.wait_for_timeout(500)
    calls = lambda: pg.evaluate("window.__CALLS")
    check('S6 · sans jeton anti-robot : rien ne part', not any(c[1] in ('request_club', 'recommander-club') for c in calls()))
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.captcha='jeton-test';})()")
    pg.wait_for_timeout(1000)  # 2.9.19 · n° 375 : la demande part toute seule dès que l'anti-robot a répondu
    fn = [c for c in calls() if c[0] == 'functions' and c[1] == 'recommander-club']
    check('S6 · visiteur : la demande part par recommander-club, mode « demande », avec le jeton',
          len(fn) == 1 and fn[0][2].get('mode') == 'demande' and fn[0][2].get('captcha') == 'jeton-test' and fn[0][2].get('club') == 'ES Nulle Part' and fn[0][2].get('consent') is False)
    check('S6 · visiteur : jamais request_club directement', not any(c[1] == 'request_club' for c in calls()))
    check('S6 · visiteur : écran de confirmation', pg.evaluate("(async()=>{const c=await import('/js/core.js'); return c.S.recoDone === 'admin';})()"))
    ctx.close()
    # ---- compte connecté ----
    ctx, pg = page(b, False)
    fill(pg)
    check('S6 · connecté : pas d’anti-robot pour la demande', not pg.evaluate("!!document.querySelector('#recof #ts')"))
    pg.click('#recof [type=submit]'); pg.wait_for_timeout(800)
    cl = pg.evaluate("window.__CALLS")
    check('S6 · connecté : request_club comme avant', any(c[1] == 'request_club' and c[2].get('p_club') == 'ES Nulle Part' for c in cl) and not any(c[1] == 'recommander-club' for c in cl))
    ctx.close()
    v = open(os.path.join(ROOT, 'version.json'), encoding='utf-8').read()
    check('version cohérente (config, sw, version.json)', all(x in v for x in ['bêta 2.9.1']) and open(os.path.join(ROOT, 'config.js'), encoding='utf-8').read().split("VERSION = '")[1].split("'")[0] in v)
    check('aucune erreur JavaScript', not errors)
    if errors: print('ERREURS :', errors[:5])
    b.close()
srv.shutdown()
ok = sum(1 for _, c in results if c)
for n, c in results: print(('  ok    · ' if c else '  ÉCHEC · ') + n)
print(f'{ok} réussis sur {len(results)} tests ciblés 2.9.14')
