#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.9.24 · n° 384 à 386 : plus d'allusion au basket et au volley hors de leur club (aide lue sport par sport, accueil, présentation).
Usage : python3 tests/maj_2_9_24.py [dossier de captures]. Données inventées uniquement."""
import http.server, os, sys, threading, functools, json, re
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8824), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))
URL = 'http://127.0.0.1:8824/index.html'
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
    if not session: init += " window.__NOSESSION = true;"
    pg.add_init_script(init)
    return pg

def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=True)
txt = lambda pg, sel='#app': (pg.inner_text(sel) or '').replace('\xa0', ' ').replace(' ', ' ')
J = lambda pg, code: pg.evaluate("(async()=>{const c=await import('/js/core.js'); const {S,render,ACTIONS,refresh}=c; " + code + "})()")


SIZES = [({'width': 390, 'height': 844}, 'tel'), ({'width': 820, 'height': 1180}, 'tablette'), ({'width': 1280, 'height': 860}, 'pc')]

ROLE = lambda r, t='null': f"window.__FAKE.memberships.find(m=>m.id==='m1').role='{r}'; window.__FAKE.memberships.find(m=>m.id==='m1').team_id={t}; "
def openp(b, size, code=''):
    pg = ctxpage(b, size); pg.goto(URL); pg.wait_for_selector('.tb', timeout=9000); J(pg, code + 'await refresh(); S.view=null; render(true);'); pg.wait_for_timeout(300); return pg
SPORT = lambda s, fed: "for(const c of window.__FAKE.clubs) if(c.id==='c-1') Object.assign(c,{sport:'%s',federation:'%s'}); " % (s, fed)
AUTRES = {'Basket-ball': r'volley|libéro|réception|FFVolley|FFF|rugby', 'Volley-ball': r'basket|dribble|shoot|pivot|meneur|FFBB|rugby|foot'}
TOUS = r'basket|volley|dribble|shoot|pivot|meneur|libéro|FFBB|FFVolley'
def aide(pg):
    J(pg, "S.view={type:'faq'}; render(true);"); pg.wait_for_timeout(200); out = {}
    for i in pg.eval_on_selector_all('[data-act=obfiche]', 'l=>[...new Set(l.map(x=>x.dataset.id))]'):
        J(pg, "S.view={type:'obfiche',id:'%s',faq:1}; render(true);" % i); out[i] = txt(pg, 'main')
    return out
with sync_playwright() as p:
    b = p.chromium.launch()
    for sp, fed in (('Basket-ball', 'FFBB'), ('Volley-ball', 'FFVolley'), ('Handball', 'FFHandball'), ('Football', 'FFF'), ('Rugby', 'FFR')):
        for role in ('president', 'coach', 'parent'):
            pg = openp(b, SIZES[0][0], SPORT(sp, fed) + ROLE(role, "'t-u15'" if role == 'coach' else 'null'))
            A = aide(pg); bad = [(i, m.group(0)) for i, t in A.items() for m in [re.search(AUTRES.get(sp, TOUS), t, re.I)] if m]
            check(f'385 · {sp}, {role} : {len(A)} fiches sans autre sport', bad == [] and len(A) > 30)
            if bad: print(sp, role, bad)
            und = [i for i, t in A.items() if re.search('undefined|null|NaN|\\(\\)', t)]; check(f'385 · {sp}, {role} : textes entiers', und == [])
            avec = sp in AUTRES
            check(f'385 · {sp}, {role} : classement seulement s’il existe', ('K16' in A) == avec and (avec or not any('lassement' in t for t in A.values())))
            if not avec: print(sp, role, [i for i, t in A.items() if 'lassement' in t]) if any('lassement' in t for t in A.values()) else None
            if role == 'president':
                check(f'385 · {sp} : fiches du Carnet seulement s’il existe', ('C10' in A) == avec and ('C13' in A) == avec)
                check(f'385 · {sp} : sa fédération', fed in A['PR4'] and 'UFOLEP' in A['PR4'])
            if sp == 'Volley-ball' : check(f'385 · volley, {role} : les sets', 'sets' in A['K12'])
            if sp == 'Basket-ball': check(f'385 · basket, {role} : pas de sets', 'sets' not in A['K12'])
    for size, nm in SIZES:
        pg = ctxpage(b, size, session=False); pg.add_init_script('window.__LOGGED_OUT = true'); pg.goto(URL); pg.wait_for_selector('#psf', timeout=9000)
        check(f'386 · {nm} · page d’accueil : aucun sport, « lieu »', not re.search('basket|volley|gymnase', txt(pg), re.I))
        pg.goto(URL.replace('index', 'accueil')); pg.wait_for_timeout(400); t = pg.evaluate("(()=>{const m=document.querySelector('main').cloneNode(true); m.querySelectorAll('select').forEach(x=>x.remove()); return m.textContent})()")
        hits = re.findall('basket|volley', t, re.I); check(f'384 · {nm} · accueil.html : « clubs sportifs »', 'Pour les clubs sportifs' in t and len(hits) <= 3 and 'basket' not in pg.get_attribute('meta[name=description]', 'content'))
        check(f'384 · {nm} · accueil.html : rien ne dépasse', pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1')); print(nm, hits)
        shot(pg, f'accueil-{nm}')
        pg.goto(URL.replace('index.html', 'vrai-site/causerie.html') + '#19'); pg.wait_for_timeout(1500)
        s = pg.locator('.sports'); check(f'384 · {nm} · présentation : cinq sports, plus de tennis de table', s.inner_text().split() == ['Basket', 'Volley', 'Handball', 'Football', 'Rugby'] and 'Tennis de table' not in pg.content())
        check(f'384 · {nm} · présentation : ballons chargés', pg.evaluate("[...document.querySelectorAll('.sports img')].every(i=>i.naturalWidth>0)"))
        if SHOTS: pg.screenshot(path=os.path.join(SHOTS, f'causerie-{nm}.png'))
    b.close()
for n, ok in results: print(('OK    ' if ok else 'ÉCHEC ') + n)
print('Erreurs console :', errors[:6])
print(f"{sum(o for _, o in results)}/{len(results)} réussis"); sys.exit(0 if all(o for _, o in results) and not errors else 1)
