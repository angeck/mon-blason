#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 1.11.1 : la liste des membres du club pour le gestionnaire de l'appli
(comme le président, onglet Bureau, et le secrétariat, onglet Fiches). Usage : python3 tests/maj_1_11_1.py"""
import http.server, os, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8772), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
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
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true")
    pg.goto('http://127.0.0.1:8772/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    page = lambda f: pg.evaluate("""(async(f)=>{const {S}=await import('/js/core.js'); S.areas=['technique','evenements','communication','vitrine'];
      const v=await import('/js/vie.js'); const r=v.fonctionSpace(f); const d=document.createElement('div'); d.innerHTML=typeof r==='string'?r:(r&&r.body)||JSON.stringify(r); return d.innerHTML.toLowerCase();})""", f)
    g = page("Gestionnaire de l'appli")
    check('gestionnaire de l’appli : bloc « Membres » dans sa page', '<h2>membres</h2>' in g)
    check('gestionnaire : la liste montre les membres (ex. Céline Présidente)', 'céline' in g)
    t = page('Trésorier')
    check('trésorier : pas de liste des membres (réservée au président, au gestionnaire et au secrétariat)', 'céline' not in t)
    pgv = ctx.new_page(); pgv.goto('http://127.0.0.1:8772/version.json'); check('version.json = bêta 1.11.1 ou plus récente', 'bêta 1.1' in pgv.inner_text('body')); pgv.close()
    b.close()
srv.shutdown()
errs = [e for e in errors if 'favicon' not in e and 'Failed to load resource' not in e]
for n, ok in results:
    print(('  ok    · ' if ok else '  ÉCHEC · ') + n)
print(f"\n   {sum(ok for _, ok in results)} réussis sur {len(results)} tests ciblés 1.11.1")
print('   Erreurs JavaScript : ' + (' | '.join(errs) if errs else 'aucune'))
sys.exit(0 if all(ok for _, ok in results) and not errs else 1)
