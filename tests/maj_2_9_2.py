#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 2.9.0 : n° 350 (vitrine après un changement de profil), n° 351 (« Calendrier des
entraînements »), n° 352 (« À venir au club » avant le calendrier), n° 353 (« Qui fait quoi au bureau ? »), n° 280 (en-tête et pied de page).
Usage : python3 tests/maj_2_9_0.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8799), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

def newpage(b, size):
    ctx = b.new_context(viewport=size, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true; try{localStorage.setItem('pc_theme','clair')}catch(e){}")
    pg.goto('http://127.0.0.1:8799/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; render();})()")
    pg.wait_for_timeout(300)
    return pg

def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=True)

def act(pg, sel, wait=350): pg.locator(sel).first.click(timeout=4000); pg.wait_for_timeout(wait)
txt = lambda pg, sel='#app': (pg.inner_text(sel) or '').replace('\xa0', ' ').replace(' ', ' ')

with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h, nom in ((1280, 900, 'ordinateur'), (820, 1180, 'tablette'), (390, 844, 'telephone')):
        pg = newpage(b, {'width': w, 'height': h})
        pg.evaluate("""(async()=>{const c=await import('/js/core.js'); const {data}=await c.sb.rpc('vitrine_member',{p_club:c.S.clubId});
          const T=(data.teams||[]); const t1=T[0].id, t2=T[1].id, t3=T[2]?.id||t1;
          window.__VITIN={...data, slots:[{team:t1,day:1,start:'20:30',min:120,gym:'Test'},{team:t2,day:1,start:'20:30',min:120,gym:'Test'},{team:t3,day:2,start:'20:30',min:120,gym:'Test 3'},{team:t3,day:1,start:'18:00',min:90,gym:'Test'},{team:t2,day:3,start:'19:00',min:120,gym:'Test'},{team:t3,day:3,start:'20:00',min:90,gym:'Test 3'}], allSlots:null};
          c.S.vitIn=undefined; c.S.vitInClub=null; c.S.tab=4; c.S.view=null; c.render();})()"""); pg.wait_for_timeout(1500)
        grid = pg.evaluate("[...document.querySelectorAll('.cal .slot')].filter(e=>e.offsetParent).map(e=>{const r=e.getBoundingClientRect();return {n:e.querySelector('b').textContent, l:r.left, r:r.right, t:r.top, b:r.bottom}})")
        lst = pg.evaluate("[...document.querySelectorAll('.callist .l')].filter(e=>e.offsetParent).length")
        if grid:
            check(f'355 · {nom} · calendrier : les 6 entraînements sont dessinés', len(grid) == 6)
            over = [(a['n'], c['n']) for i, a in enumerate(grid) for c in grid[i + 1:] if a['l'] < c['r'] - 1 and c['l'] < a['r'] - 1 and a['t'] < c['b'] - 1 and c['t'] < a['b'] - 1]
            check(f'355 · {nom} · deux équipes au même moment ne se cachent plus (aucun chevauchement)', not over)
            if w == 1280: shot(pg, '355-calendrier')
        else:
            check(f'355 · {nom} · liste des entraînements : les 6 lignes', lst == 6)
        pg.context.close()

    # ===== page Rencontres : l'équipe s'ouvre sur place =====
    PRES = """(async()=>{const c=await import('/js/core.js'); window.__FAKE.memberships.push({ id: 'm10', club_id: 'c-1', user_id: 'u-me', role: 'president', status: 'active' }); await c.refresh(); c.S.casq='president'; c.S.ptab='bureau'; c.S.view={type:'espace'}; c.render();})()"""
    state = lambda pg: pg.evaluate("(async()=>{const c=await import('/js/core.js'); return {view:c.S.view, peq:c.S.peq};})()")
    for w, h, nom in ((1280, 900, 'ordinateur'), (390, 844, 'telephone')):
        pg = newpage(b, {'width': w, 'height': h}); pg.evaluate(PRES); pg.wait_for_timeout(700)
        vs = pg.evaluate("[...document.querySelectorAll('[data-act=fview]')].map(e=>e.dataset.v)")
        f = next((v for v in vs if 'encontre' in v), None)
        check(f'rencontres · {nom} · la page de la fonction des rencontres existe dans Bureau', bool(f))
        if not f: pg.context.close(); continue
        act(pg, f'[data-act=fview][data-v="{f}"]:visible', 700)
        act(pg, '[data-act=ftab][data-v=renc]:visible', 600)
        act(pg, 'main [data-act=tsopen][data-id=t-u15]:visible', 700); s = state(pg)
        check(f'rencontres · {nom} · « Pages des équipes » › U15 : l’équipe s’ouvre dans la page Rencontres, sur Rendez-vous', s['view']['type'] == 'fview' and s['peq'] and s['peq']['ftab'] == 'renc' and s['peq']['tab'] == 'rdv' and pg.locator('.peq [data-act=evnew][data-team=t-u15]').count() == 1)
        check(f'rencontres · {nom} · deux onglets : Rendez-vous et Effectif', pg.locator('.peq [data-act=peqtab]').count() == 2)
        act(pg, '[data-act=peqtab][data-v=effectif]:visible', 600)
        check(f'rencontres · {nom} · Effectif de l’équipe sur place', pg.locator('.peq').count() == 1 and 'Effectif' in txt(pg, '.peq'))
        if w == 390: shot(pg, 'rencontres-telephone')
        act(pg, '[data-act=peqclose]:visible', 500)
        check(f'rencontres · {nom} · « Toutes les équipes » ramène à la page Rencontres', pg.locator('.peq').count() == 0 and 'Pages des équipes' in txt(pg))
        pg.context.close()
    b.close()
srv.shutdown()

ok = sum(1 for _, c in results if c)
for n, c in results:
    if not c: print('ÉCHEC ·', n)
if errors: print('Erreurs JavaScript :', errors[:5])
print(f'{ok}/{len(results)} réussis' + ('' if not errors else f' · {len(errors)} erreur(s) JavaScript'))
raise SystemExit(0 if ok == len(results) and not errors else 1)
