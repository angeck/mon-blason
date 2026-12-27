#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.9.23 · n° 381 (recherche sans choix du sport), n° 382 (accueil), n° 383 (sports de « Demander un test »).
Usage : python3 tests/maj_2_9_23.py [dossier de captures]. Données inventées uniquement."""
import http.server, os, sys, threading, functools, json, re
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8823), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))
URL = 'http://127.0.0.1:8823/index.html'
def ctxpage(b, size, session=True):
    ctx = b.new_context(viewport=size, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not re.search('Failed to load resource|panne', m.text) else None)
    init = "navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true; try{localStorage.setItem('pc_theme','clair')}catch(e){}"
    if not session: init += " window.__LOGGED_OUT = true;"
    pg.add_init_script(init)
    return pg

def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=True)
txt = lambda pg, sel='#app': (pg.inner_text(sel) or '').replace('\xa0', ' ').replace(' ', ' ')
J = lambda pg, code: pg.evaluate("(async()=>{const c=await import('/js/core.js'); const {S,render,ACTIONS,refresh}=c; " + code + "})()")


SIZES = [({'width': 390, 'height': 844}, 'tel'), ({'width': 820, 'height': 1180}, 'tablette'), ({'width': 1280, 'height': 860}, 'pc')]

CLUBS = """() => { const m=(id,n,s)=>({...window.__FAKE.clubs[0],id,name:n,city:'Zedbourg',sport:s,public_listed:true,vitrine:null,...(id==='z4'?{city:'Solobourg'}:{})});
  window.__FAKE.clubs.push(m('z1','Alpha Zedbourg','Rugby'),m('z2','Beta Zedbourg','Basket-ball'),m('z3','Gamma Zedbourg','Rugby'),m('z4','Seul Solobourg','Volley')); }"""
CONTRASTE = """() => { const rgb=(c)=>(c.match(/[\\d.]+/g)||[]).map(Number), L=(c)=>{const f=(v)=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2]);};
  const fond=(e)=>{for(;e;e=e.parentElement){const b=rgb(getComputedStyle(e).backgroundColor);if(b.length===3||b[3]===1)return b;}return [255,255,255];};
  return [...document.querySelectorAll('[data-act=pssport],.ouvert .stack .card b')].map((e)=>{const a=L(rgb(getComputedStyle(e).color)),b=L(fond(e));return [e.textContent,(Math.max(a,b)+.05)/(Math.min(a,b)+.05)];}).filter((x)=>x[1]<4.5); }"""
chips = lambda pg: pg.eval_on_selector_all('[data-act=pssport]', 'l=>l.map(x=>x.textContent)')
cards = lambda pg: pg.locator('.ouvert .stack .card').count()
def go(pg, q): pg.fill('#psq', q); pg.click('#psf [type=submit]'); pg.wait_for_timeout(300)
with sync_playwright() as p:
    b = p.chromium.launch()
    for size, nm in SIZES:
        for app in (False, True):
            pg = ctxpage(b, size, session=False); w = f"{nm}, {'application' if app else 'navigateur'}"
            if app: pg.add_init_script("Object.defineProperty(navigator, 'standalone', { get: () => true })")
            pg.goto(URL); pg.wait_for_selector('#psf', timeout=9000); pg.evaluate(CLUBS)
            check(f'381 · {w} : bon écran, aucun sport avant la recherche', chips(pg) == [] and (pg.locator('.ouvert.web').count() == 0) == app)
            if not app: check(f'382 · {w} : phrase sans liste de sports', pg.inner_text('.wkick').strip().lower() == 'application pour clubs sportifs')
            shot(pg, f'avant-{nm}-{int(app)}')
            go(pg, 'Zedbourg'); check(f'381 · {w} : pastilles des sports trouvés seulement', chips(pg) == ['Tous', 'Basket', 'Rugby'] and cards(pg) == 3)
            pg.click('[data-act=pssport][data-v=Rugby]'); pg.wait_for_timeout(150)
            check(f'381 · {w} : filtre, pastilles gardées', cards(pg) == 2 and chips(pg) == ['Tous', 'Basket', 'Rugby'] and pg.get_attribute('[data-v=Rugby]', 'aria-pressed') == 'true')
            shot(pg, f'apres-{nm}-{int(app)}')
            for th in ('clair', 'sombre'):
                pg.evaluate("t=>{localStorage.setItem('pc_theme',t);document.documentElement.dataset.theme=t}", th); pg.wait_for_timeout(250)
                bad = pg.evaluate(CONTRASTE); check(f'381 · {w}, {th} : pastilles et noms des clubs lisibles', bad == [])
                if bad: print(w, th, bad)
                shot(pg, f'apres-{th}-{nm}-{int(app)}')
            check(f'381 · {w} : rien ne dépasse en largeur', pg.evaluate('document.documentElement.scrollWidth<=innerWidth'))
            go(pg, 'Solobourg'); check(f'381 · {w} : nouvelle recherche sans filtre, un seul sport = pas de pastille', chips(pg) == [] and cards(pg) == 1)
            go(pg, 'introuvablexyz'); check(f'381 · {w} : aucun club', chips(pg) == [] and 'Aucun club trouvé' in txt(pg))
        pg = ctxpage(b, size, session=False); pg.goto(URL.replace('index', 'accueil')); pg.wait_for_timeout(500)
        o = pg.eval_on_selector_all('#tsport option', 'l=>l.map(x=>x.value)')
        want = pg.evaluate("import('/js/sports.js').then(s=>[...s.SPORTS.map(x=>s.ficheSport(x).court),'Autre'])")
        srv_l = re.findall(r"'([^']+)'", re.search(r'export const SPORTS = \[(.*?)\]', open(os.path.join(ROOT, 'supabase/functions/demande-test/index.ts')).read()).group(1))
        check(f'383 · {nm} : formulaire = js/sports.js = fonction', o == want == srv_l and 'Rugby' in o)
        pg.locator('#tf').scroll_into_view_if_needed()
        if SHOTS: pg.locator('#tf').screenshot(path=os.path.join(SHOTS, f'test-{nm}.png'))
    b.close()
for n, ok in results: print(('OK    ' if ok else 'ÉCHEC ') + n)
print('Erreurs console :', errors[:6])
print(f"{sum(o for _, o in results)}/{len(results)} réussis"); sys.exit(0 if all(o for _, o in results) and not errors else 1)
