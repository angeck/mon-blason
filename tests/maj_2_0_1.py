#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.0.1 (claude/77, règles « web-design-guidelines ») :
1. les boutons réagissent au toucher ; 2. zones à toucher agrandies ; 3. remplissage automatique et correcteur des champs.
Usage : python3 tests/maj_2_0_1.py (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, re, glob, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8787), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

# --- 3. lecture du code : champs e-mail et téléphone ---
src = {p: open(p, encoding='utf-8').read() for p in glob.glob(os.path.join(ROOT, 'js', '*.js'))}
emails = [m for s in src.values() for m in re.findall(r'<input\b[^>]*type="email"[^>]*>', s)]
tels = [m for s in src.values() for m in re.findall(r'<input\b[^>]*type="tel"[^>]*>', s)]
check('3.1 · tous les champs e-mail sans correcteur (%d)' % len(emails), emails and all('spellcheck="false"' in m for m in emails))
check('3.2 · tous les champs e-mail et téléphone ont un réglage de remplissage (%d)' % (len(emails) + len(tels)), all('autocomplete=' in m for m in emails + tels))
check('3.3 · « Mon profil » : téléphone rempli par le téléphone (autocomplete="tel")', re.search(r'<input id="pt"[^>]*autocomplete="tel"', src[os.path.join(ROOT, 'js', 'compte.js')]))
check('3.4 · téléphone d’une autre personne jamais rempli avec le mien (contact d’urgence, fiche joueur)', all(re.search(r'<input id="%s" autocomplete="off"' % i, ''.join(src.values())) for i in ('mye3', 'f5', 'mf3')))

with sync_playwright() as p:
    b = p.chromium.launch()
    for size, tag in (({'width': 390, 'height': 844}, 'tél'), ({'width': 1200, 'height': 800}, 'ordi')):
        ctx = b.new_context(viewport=size, locale='fr-FR')
        ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
        ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
        ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve())")
        pg.goto('http://127.0.0.1:8787/index.html'); pg.wait_for_selector('.tb', timeout=8000)
        pg.evaluate("""(async()=>{const c=await import('/js/core.js'); const u=c.S.session.user; u.user_metadata={...(u.user_metadata||{}),onboarding:{hidden:true}};
          window.__FAKE.memberships.push({id:'m10',club_id:'c-1',user_id:'u-me',role:'president',status:'active'}); await c.refresh();})()""")
        pg.wait_for_timeout(700)
        if tag == 'tél':
            check('1.1 · numéro de version présent', pg.evaluate("import('/config.js').then(m=>m.VERSION)").startswith('bêta '))
            btn = pg.locator('main .btn:not([disabled])').first
            btn.hover(); pg.mouse.down()
            op = btn.evaluate('e=>getComputedStyle(e).opacity'); pg.mouse.up()
            check('1.2 · bouton enfoncé : il pâlit (opacité %s)' % op, float(op) < 0.9)
            check('1.3 · pas de flash bleu d’Android', pg.evaluate("getComputedStyle(document.documentElement).webkitTapHighlightColor") in ('rgba(0, 0, 0, 0)', 'transparent'))
            sw = pg.locator('.clubsw').first
            if sw.count():
                ext = sw.evaluate("e=>{const s=getComputedStyle(e,'::after');return e.getBoundingClientRect().height-2*parseFloat(s.top)}")
                check('2.1 · bouton « changer de club » : zone de %d px' % ext, ext >= 48)
            else:
                check('2.1 · bouton « changer de club » (absent avec un seul club : contrôle du style)', '.clubsw::after{inset:-10px}' in open(os.path.join(ROOT, 'style.css'), encoding='utf-8').read())
            pg.evaluate("async()=>{const c=await import('/js/core.js');const S=c.S;S.casq='president';S.ptab='ensemble';S.view={type:'espace'};c.render()}"); pg.wait_for_timeout(700)
            kl = pg.locator('.klink').first
            h = kl.evaluate("e=>Math.max(e.getBoundingClientRect().height,parseFloat(getComputedStyle(e,'::after').height)||0)") if kl.count() else 0
            check('2.2 · liens « Voir », « Équipes » des cadres du président : zone de %d px' % h, h >= 44)
            ic = pg.locator('.idchip').first
            check('2.3 · pastilles de la carte d’identité du club : 36 px au moins', (not ic.count()) or ic.evaluate('e=>e.getBoundingClientRect().height') >= 36)
        else:
            btn = pg.locator('main .btn:not([disabled])').first
            btn.hover(); pg.wait_for_timeout(100)
            check('1.4 · ordinateur : halo au survol d’un bouton', btn.evaluate('e=>getComputedStyle(e).boxShadow') != 'none')
            cur = pg.locator('.tb nav button[aria-current]').first
            bg0 = cur.evaluate('e=>getComputedStyle(e).backgroundColor'); cur.hover(); pg.wait_for_timeout(100)
            check('1.5 · ordinateur : l’onglet affiché garde son fond au survol', cur.evaluate('e=>getComputedStyle(e).backgroundColor') == bg0)
            # case des conditions : le lien dans la phrase n'est pas agrandi (il ne prend pas le toucher de la case)
            check('2.4 · lien « conditions d’utilisation » non agrandi', pg.evaluate("(()=>{const d=document.createElement('div');d.innerHTML='<label class=check><input type=checkbox><span>J\\'accepte les <button class=\"btn link inl\">conditions</button></span></label>';document.body.append(d);const v=getComputedStyle(d.querySelector('.inl'),'::after').content;d.remove();return v==='none'||v==='normal'})()"))
        ctx.close()
    # vitrine publique : lien « Itinéraire » de 48 px
    css = open(os.path.join(ROOT, 'vitrine.css'), encoding='utf-8').read() + open(os.path.join(ROOT, 'vitrine-app.css'), encoding='utf-8').read()
    check('2.5 · vitrine : lien « Itinéraire » de 48 px (page publique et onglet Club)', css.count('.itin{') >= 1 and 'min-height:48px' in css and 'class="itin"' in src[os.path.join(ROOT, 'js', 'vitrine_render.js')])
    check('9.9 · aucune erreur JavaScript', not errors)
    bad = [n for n, ok in results if not ok]
    for n, ok in results: print(('OK  ' if ok else 'ÉCHEC ') + n)
    print(f'{len(results) - len(bad)}/{len(results)}'); print(errors[:3])
    b.close()
