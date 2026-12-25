#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.9.20 · n° 378 : déjà membre d'un club, une demande dans un autre club ne fait plus quitter le sien.
Usage : python3 tests/maj_2_9_20.py [dossier de captures]. Données inventées uniquement."""
import http.server, os, sys, threading, functools, json, re
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
FAKE = FAKE.replace("role: p_role, status: 'active'", "role: p_role, status: p_role === 'supporteur' ? 'active' : 'pending'")
assert "p_role === 'supporteur' ?" in FAKE
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8820), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))
URL = 'http://127.0.0.1:8820/index.html'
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

ADD = "const D=window.__FAKE; if(!D.clubs.find(c=>c.id==='c-h')) D.clubs.push({...D.clubs.find(c=>c.id==='c-1'),id:'c-h',name:'Hand Inventé',sport:'Handball',vitrine_slug:null}); "
st = lambda pg: J(pg, "return {c:S.clubId,k:localStorage.getItem('pc_club'),t:S.tab,o:S.onb,m:S.mems.filter(m=>m.club_id==='c-h').map(m=>m.status)}")
def join(pg, role):
    J(pg, ADD + "S.tab=3; await ACTIONS.pjoin(null,{id:'c-h'});"); pg.wait_for_timeout(200)
    ok = 'Rejoindre Hand Inventé' in txt(pg); pg.click(f'[data-act=jrole][data-v={role}]'); pg.wait_for_timeout(100); pg.click('[data-act=jsend]'); pg.wait_for_timeout(700); return ok
with sync_playwright() as p:
    b = p.chromium.launch()
    for size, nm in SIZES:
        pg = ctxpage(b, size); pg.goto(URL); pg.wait_for_selector('.tb', timeout=9000)
        ok = join(pg, 'coach'); s = st(pg)
        check(f'378 · {nm} · demande de coach : on reste dans son club, sur l’Accueil', ok and s['c'] == 'c-1' and s['k'] == 'c-1' and s['t'] == 0 and s['o'] is None and s['m'] == ['pending'] and pg.locator('.tb').count() >= 1 and 'Chercher ton club' not in txt(pg))
        check(f'378 · {nm} · le message dit à quel club et ce qui suit', 'Demande envoyée à Hand Inventé. On te prévient' in pg.inner_text('body'))
        shot(pg, f'apres-{nm}')
        J(pg, "S.clubId='c-h'; localStorage.setItem('pc_club','c-h'); await refresh(); render(true);"); pg.wait_for_timeout(300)
        check(f'378 · {nm} · qui était coincé retrouve son club au rechargement', st(pg)['c'] == 'c-1' and pg.locator('.tb').count() >= 1)
        J(pg, "ACTIONS.account(null,{});"); pg.wait_for_timeout(300); pg.locator('[data-act=club][data-id=c-h]').first.click(); pg.wait_for_timeout(300)
        check(f'378 · {nm} · Mon compte : club en attente visible, ne s’ouvre pas, et on le dit', 'en attente' in txt(pg) and 'attend la validation' in pg.inner_text('body') and st(pg)['c'] == 'c-1')
    pg = ctxpage(b, SIZES[0][0]); pg.goto(URL); pg.wait_for_selector('.tb', timeout=9000); join(pg, 'supporteur')
    check('378 · supporteur (accès immédiat) : le nouveau club s’ouvre, comme avant', st(pg)['c'] == 'c-h')
    pg = ctxpage(b, SIZES[0][0]); pg.goto(URL); pg.wait_for_selector('.tb', timeout=9000)
    J(pg, "const D=window.__FAKE; window.__ADMACCT=false; window.__ISADM=false; const me=S.me.id; for(let i=D.memberships.length-1;i>=0;i--) if(D.memberships[i].user_id===me) D.memberships.splice(i,1); S.clubId=null; await refresh(); render(true);"); pg.wait_for_timeout(300); join(pg, 'coach')
    check('378 · sans autre club : écran « Demande en attente », comme avant', 'Le club doit valider ta demande' in txt(pg) and st(pg)['c'] == 'c-h')
    b.close()
for n, ok in results: print(('OK    ' if ok else 'ÉCHEC ') + n)
print('Erreurs console :', errors[:6])
print(f"{sum(o for _, o in results)}/{len(results)} réussis"); sys.exit(0 if all(o for _, o in results) and not errors else 1)
