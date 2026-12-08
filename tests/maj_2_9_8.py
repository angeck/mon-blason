#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 2.9.8 (n° 356) : bouton « Installer l'application » sur l'écran d'ouverture
de mypocketclub.fr (navigateur, sans connexion) : Android avec Chrome (fenêtre du navigateur), iPhone (gestes de Safari avec
un dessin), iPhone hors Safari, Facebook / Instagram / Messenger, ordinateur ; rien dans l'appli installée, ni connecté, ni sur la vitrine.
Usage : python3 tests/maj_2_9_8.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8798), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

UA = {
  'android': 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  'iphone': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  'iphone-chrome': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  'instagram': 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 357.0.0.25.101 Android',
  'ordi': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
}
# fausse fenêtre d'installation du navigateur (beforeinstallprompt) ; window.__PROMPTED compte les ouvertures
BIP = """window.__fireBip = (ok) => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__PROMPTED = (window.__PROMPTED || 0) + 1; };
  e.userChoice = Promise.resolve({ outcome: ok ? 'accepted' : 'dismissed' }); dispatchEvent(e); };"""

def newpage(b, kind, size, logged_out=True, standalone=False, theme='clair'):
    ctx = b.new_context(viewport=size, locale='fr-FR', user_agent=UA[kind], has_touch=kind != 'ordi', is_mobile=kind != 'ordi')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    init = ("window.__LOGGED_OUT = true; " if logged_out else "") + "navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true; try{localStorage.setItem('pc_theme','%s')}catch(e){}" % theme + BIP
    if standalone: init += " Object.defineProperty(navigator, 'standalone', { get: () => true });"
    pg.add_init_script(init)
    pg.goto('http://127.0.0.1:8798/index.html'); pg.wait_for_timeout(900)
    return pg

def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=False)
def act(pg, sel, wait=400): pg.locator(sel).first.click(timeout=4000); pg.wait_for_timeout(wait)
txt = lambda pg, sel='#app': (pg.inner_text(sel) or '').replace('\xa0', ' ').replace(' ', ' ')
PHONE, ORDI = {'width': 390, 'height': 844}, {'width': 1280, 'height': 900}

with sync_playwright() as p:
    b = p.chromium.launch()

    # 1. Android avec Chrome : la fenêtre « Installer » du navigateur, en deux touchers
    pg = newpage(b, 'android', PHONE)
    check('Android sans fenêtre du navigateur encore : bouton présent (gestes en repli)', pg.locator('.winstall [data-act=webinstall]').count() == 1)
    pg.evaluate('window.__fireBip(true)'); pg.wait_for_timeout(400)
    check('Android : grand bouton « Installer l’application » sur l’écran d’ouverture', pg.locator('.winstall .wibtn').count() == 1 and 'Installer l’application' in txt(pg, '.winstall'))
    check('Android : il dit « deux touchers »', 'Deux touchers' in txt(pg, '.winstall'))
    check('Android : le bouton est dans le premier écran (sans défiler)', pg.evaluate("document.querySelector('.winstall .wibtn').getBoundingClientRect().bottom <= innerHeight"))
    check('Android : hauteur du bouton au moins 56 px', pg.evaluate("document.querySelector('.winstall .wibtn').getBoundingClientRect().height >= 56"))
    shot(pg, '1-android')
    act(pg, '.winstall .wibtn', 600)
    check('Android : un toucher ouvre la fenêtre d’installation du navigateur', pg.evaluate('window.__PROMPTED') == 1)
    check('Android : accepté → « C’est installé », ouvrir depuis l’icône', 'C’est installé' in txt(pg, '.winstall') and pg.locator('.winstall .wibtn').count() == 0)
    shot(pg, '2-android-installe'); pg.close()

    # 2. Android, fenêtre refusée puis navigateur sans fenêtre : les gestes de Chrome
    pg = newpage(b, 'android', PHONE)
    pg.evaluate('window.__fireBip(false)'); pg.wait_for_timeout(300); act(pg, '.winstall .wibtn', 600)
    check('Android : fenêtre refusée → le bouton reste', pg.locator('.winstall .wibtn').count() == 1 and 'C’est installé' not in txt(pg, '.winstall'))
    act(pg, '.winstall .wibtn')
    check('Android sans fenêtre : les gestes de Chrome (trois points ⋮)', 'trois points' in txt(pg, '.winstall') and pg.locator('.winstall .steps li').count() >= 3)
    pg.close()

    # 3. iPhone dans Safari : dessin + trois gestes
    for th in ('clair', 'sombre'):
        pg = newpage(b, 'iphone', PHONE, theme=th)
        check(f'iPhone Safari ({th}) : bouton présent', pg.locator('.winstall .wibtn').count() == 1)
        act(pg, '.winstall .wibtn')
        t = txt(pg, '.winstall')
        check(f'iPhone Safari ({th}) : le dessin de Safari et les 3 gestes (Partager, « Sur l’écran d’accueil », « Ajouter »)', pg.locator('.winstall svg.widraw').count() == 1 and pg.locator('.winstall .steps li').count() == 3 and 'Partager' in t and 'Sur l’écran d’accueil' in t and '« Ajouter »' in t)
        check(f'iPhone Safari ({th}) : le bouton dit qu’il est déplié', pg.locator('.winstall .wibtn[aria-expanded=true]').count() == 1)
        shot(pg, f'3-iphone-{th}')
        act(pg, '.winstall .wibtn')
        check(f'iPhone Safari ({th}) : retoucher replie les gestes', pg.locator('.winstall .steps').count() == 0)
        pg.close()

    # 4. iPhone dans Chrome : ouvrir dans Safari
    pg = newpage(b, 'iphone-chrome', PHONE); act(pg, '.winstall .wibtn')
    check('iPhone hors Safari : « seul Safari sait installer », « Copier le lien »', 'seul Safari' in txt(pg, '.winstall') and pg.locator('.winstall [data-act=wicopy]').count() == 1)
    pg.close()

    # 5. Instagram (navigateur intégré) : ouvrir dans Chrome, même si une fenêtre d'installation existait
    pg = newpage(b, 'instagram', PHONE); pg.evaluate('window.__fireBip(true)'); pg.wait_for_timeout(300); act(pg, '.winstall .wibtn')
    check('Instagram : « Ouvrir dans Chrome », pas de fenêtre d’installation', 'Ouvrir dans Chrome' in txt(pg, '.winstall') and not pg.evaluate('window.__PROMPTED'))
    shot(pg, '4-instagram'); pg.close()

    # 6. Ordinateur : rien sans installation en un clic ; le bouton si Chrome ou Edge la proposent
    pg = newpage(b, 'ordi', ORDI)
    check('Ordinateur sans installation en un clic : pas de bouton (pas de bruit)', pg.locator('.winstall').count() == 0 and 'Trouve ton club' in txt(pg))
    pg.evaluate('window.__fireBip(true)'); pg.wait_for_timeout(400)
    check('Ordinateur avec Chrome qui propose l’installation : bouton présent', pg.locator('.winstall .wibtn').count() == 1)
    shot(pg, '5-ordinateur'); pg.close()

    # 7. Pas de bouton : appli installée, personne connectée
    pg = newpage(b, 'iphone', PHONE, standalone=True)
    check('Appli installée (écran d’ouverture de l’appli) : pas de bouton', pg.locator('.winstall').count() == 0 and pg.locator('.ouvert').count() == 1)
    pg.close()
    pg = newpage(b, 'android', PHONE, logged_out=False); pg.wait_for_selector('.tb', timeout=8000); pg.evaluate('window.__fireBip(true)'); pg.wait_for_timeout(400)
    check('Connecté (Accueil) : pas de bouton sur l’Accueil', pg.locator('.winstall').count() == 0)
    # aide : la fiche « Comment installer… » cite le bouton
    pg.evaluate("(async()=>{const m=await import('/js/v55.js'); window.__T1=m.FICHES.T1.steps[0];})()"); pg.wait_for_timeout(200)
    check('Aide T1 : la première étape cite le grand bouton « Installer l’application »', 'Installer l’application' in (pg.evaluate('window.__T1') or ''))
    pg.close()

    # 8. Vitrine publique : pas de bouton
    n0 = len(errors); pg = newpage(b, 'android', PHONE); pg.goto('http://127.0.0.1:8798/vitrine.html?c=essai'); pg.wait_for_timeout(800)
    vit_err = errors[n0:]; del errors[n0:]  # la vitrine d'un club inconnu du faux client n'est pas l'objet de ce test
    check('Vitrine : pas de bouton d’installation', pg.locator('.winstall').count() == 0)
    pg.close()
    b.close()

srv.shutdown()
bad = [e for e in errors if 'favicon' not in e and 'Failed to load resource' not in e]
check('aucune erreur dans la console', not bad)
for n, ok in results: print(('  ok    · ' if ok else '  ÉCHEC · ') + n)
if bad: print('\n'.join(bad[:8]))
print(f"{sum(1 for _, ok in results if ok)} réussis sur {len(results)} tests ciblés 2.9.8")
