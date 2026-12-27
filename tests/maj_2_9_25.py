#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.9.25 (chantier claude/86) : tuto du coach joué en direct, basket et volley.
Usage : python3 tests/maj_2_9_25.py [dossier de captures]."""
import http.server, os, sys, threading, functools, re
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8825), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
R, errors = [], []; check = lambda n, c: R.append((n, bool(c)))
U = 'http://127.0.0.1:8825/tools/video/'
LIRE = "()=>{const o=[];for(let t=0;t<VID.total;t+=.1){seek(t);if(Math.round(t*10)%5===0)o.push(document.getElementById('stage').innerText)}return o.join('\\n')}"
with sync_playwright() as p:
    b = p.chromium.launch()
    def page(w, h):
        pg = b.new_page(viewport={'width': w, 'height': h}); pg.route(re.compile('googleapis|gstatic'), lambda r: r.abort()); pg.on('pageerror', lambda e: errors.append(str(e))); return pg
    pg = page(540, 960)
    for sp, bon, faux in (('basket', ['BC des Tilleuls', 'U9', 'Meneur', 'Remise en jeu', 'panier'], r'volley|M11|manchette|filet|Passeur'), ('volley', ['VB des Tilleuls', 'M11', 'Passeur', 'Réception à 5', 'manchette'], r'basket|BC des|\bU\d|dribble|panier|raquette|Meneur|Pivot|\bécran\b')):
        pg.goto(U + f'scene.html?v=tuto-coach&sport={sp}'); t = pg.evaluate(LIRE)
        check(f'{sp} : ses mots', all(x in t for x in bon)); m = re.findall(faux, t); check(f'{sp} : aucun mot de l’autre sport {set(m) or ""}', not m); check(f'{sp} : textes entiers', 'undefined' not in t)
    pg.goto(U + 'scene.html?v=tuto-coach&sport=petanque'); check('sport inconnu : basket', 'BC des Tilleuls' in pg.inner_text('#stage'))
    # aller à un instant = même image qu'en lecture suivie
    same = pg.evaluate("()=>{const g=()=>document.getElementById('scr').innerText;const A={};for(let t=0;t<VID.total;t=Math.round((t+.1)*10)/10){seek(t);if([5,20,31,44,55,64].includes(t))A[t]=g()}return [64,5,44,20,55,31].every(t=>{allerA(t);return g()===A[t]})}")
    check('retour en arrière et chapitres : la bonne image', same)
    for w, h, nm in ((390, 844, 'tel'), (820, 1180, 'tablette'), (1280, 860, 'pc')):
        pg = page(w, h); pg.goto(U + 'essai-coach.html'); pg.wait_for_selector('#ch button'); fr = lambda: pg.frames[1].evaluate("document.getElementById('stage').innerText")
        check(f'{nm} : six chapitres, à l’arrêt', pg.locator('#ch button').count() == 6 and pg.get_attribute('#pp', 'aria-label') == 'Lire')
        pg.click('#gros'); pg.wait_for_timeout(2500); v = float(pg.input_value('#pos')); check(f'{nm} : la lecture avance ({v} s)', v > 1)
        pg.click('[data-s=volley]'); pg.wait_for_timeout(1500); check(f'{nm} : volley sans perdre sa place, toujours en lecture', 'VB des Tilleuls' in fr() and float(pg.input_value('#pos')) > v and 'sport=volley' in pg.url and pg.get_attribute('#pp', 'aria-label') == 'Mettre en pause')
        pg.locator('#ch button').nth(3).click(); pg.wait_for_timeout(1500); check(f'{nm} : chapitre 4', 'Réception à 5' in fr() and pg.locator('#ch button').nth(3).get_attribute('aria-current') == 'true')
        pg.click('#pp'); a = pg.input_value('#pos'); pg.wait_for_timeout(400); check(f'{nm} : pause', pg.input_value('#pos') == a)
        check(f'{nm} : rien ne dépasse, cadre rempli', pg.evaluate("document.documentElement.scrollWidth<=innerWidth && Math.abs(document.getElementById('f').getBoundingClientRect().width-document.getElementById('cadre').clientWidth)<2"))
        if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, nm + '.png'), full_page=True)
        pg.evaluate("document.getElementById('pos').value=66;document.getElementById('pos').oninput()"); pg.click('#pp'); pg.wait_for_timeout(4500); check(f'{nm} : s’arrête à la fin, « Lire » recommence', pg.get_attribute('#pp', 'aria-label') == 'Lire'); print(nm, pg.inner_text('#mes'))
        pg.click('#pp'); pg.wait_for_timeout(500); check(f'{nm} : recommence', float(pg.input_value('#pos')) < 3)
    b.close()
for n, ok in R: print(('OK    ' if ok else 'ÉCHEC ') + n)
print('Erreurs :', errors[:4]); print(f"{sum(o for _, o in R)}/{len(R)} réussis"); sys.exit(0 if all(o for _, o in R) and not errors else 1)
