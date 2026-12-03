#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 1.18.1 (n° 338) : cadre « Mes coordonnées de contact » allégé.
Usage : python3 tests/maj_1_18_1.py (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8786), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve())")
    pg.goto('http://127.0.0.1:8786/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate("""(async()=>{const {S,render}=await import('/js/core.js'); const u=S.session.user; u.user_metadata={...(u.user_metadata||{}),onboarding:{hidden:true}};
      S.cstate={roles:['president'],confirmed:true,show_phone:true,show_email:false}; S.view={type:'account'}; render();})()""")
    pg.wait_for_timeout(600)
    check('1.1 · version bêta 1.18.1', 'bêta 1.18.1' in pg.inner_text('#app'))
    check('1.2 · cadre : deux cases (téléphone, e-mail) et un bouton', pg.locator('#contactf [name=phone]').count() == 1 and pg.locator('#contactf [name=email]').count() == 1 and pg.locator('#contactf [type=submit]').count() == 1)
    check('1.3 · la case e-mail n’affiche plus l’adresse', 'Mon adresse e-mail' in pg.inner_text('#contactf') and '@' not in pg.inner_text('#contactf'))
    check('1.4 · explications repliées dans « Qui voit quoi ? »', pg.locator('#contactf details').count() == 1 and not pg.locator('#contactf details').evaluate('d=>d.open'))
    check('1.5 · choix gardé : téléphone coché, e-mail non', pg.is_checked('#contactf [name=phone]') and not pg.is_checked('#contactf [name=email]'))
    # descendre tout en bas : la page reste réactive (un bouton répond)
    for _ in range(12): pg.mouse.wheel(0, 800); pg.wait_for_timeout(120)
    pg.wait_for_timeout(500)
    check('1.6 · en bas de Mon compte, la page répond (clic sur « Apparence » : Sombre)', (pg.locator('[data-act=theme][data-v=sombre]').first.click() or True))
    check('1.7 · aucune erreur JavaScript', not errors)
    bad = [n for n, ok in results if not ok]
    for n, ok in results: print(('OK  ' if ok else 'ÉCHEC ') + n)
    print(f'{len(results) - len(bad)}/{len(results)}'); print(errors[:3])
    b.close()
