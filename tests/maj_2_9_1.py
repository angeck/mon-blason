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
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8798), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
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
    pg.goto('http://127.0.0.1:8798/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; render();})()")
    pg.wait_for_timeout(300)
    return pg

def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=True)

def act(pg, sel, wait=350): pg.locator(sel).first.click(timeout=4000); pg.wait_for_timeout(wait)
txt = lambda pg, sel='#app': (pg.inner_text(sel) or '').replace('\xa0', ' ').replace(' ', ' ')

with sync_playwright() as p:
    b = p.chromium.launch()
    PRES = """(async()=>{const c=await import('/js/core.js'); window.__FAKE.memberships.push({ id: 'm10', club_id: 'c-1', user_id: 'u-me', role: 'president', status: 'active' }); await c.refresh(); c.S.casq='president'; c.S.ptab='equipes'; c.S.view={type:'espace'}; c.render();})()"""
    state = lambda pg: pg.evaluate("(async()=>{const c=await import('/js/core.js'); return {view:c.S.view, peq:c.S.peq, casq:c.S.casq, ptab:c.S.ptab};})()")
    for w, h, nom in ((1280, 900, 'ordinateur'), (820, 1180, 'tablette'), (390, 844, 'telephone')):
        pg = newpage(b, {'width': w, 'height': h}); pg.evaluate(PRES); pg.wait_for_timeout(700)
        act(pg, '[data-act=tsopen][data-id=t-u15]:visible', 700)
        s = state(pg)
        check(f'354 · {nom} · Président › Équipes › U15 : on reste dans l’espace Président, onglet Équipes', s['view']['type'] == 'espace' and s['casq'] == 'president' and s['ptab'] == 'equipes' and s['peq']['id'] == 't-u15')
        t = txt(pg)
        check(f'354 · {nom} · titre « Président », « Toutes les équipes », nom de l’équipe, onglets Effectif · Réglages · Stats · Rendez-vous', 'Président' in txt(pg, 'header') and 'Toutes les équipes' in t and pg.locator('.peq [data-act=peqtab]').count() == 4)
        check(f'354 · {nom} · ouverture sur Effectif : « Nommer un coach » et « Ajouter des joueurs », pas de « Nouveau rendez-vous »', 'Nommer un coach ou un assistant' in t and 'Ajouter des joueurs' in t and 'Nouveau rendez-vous' not in t)
        if w == 390: shot(pg, '354-telephone-effectif')
        act(pg, '[data-act=peqtab][data-v=reglages]:visible', 600); t = txt(pg, '.peq')
        check(f'354 · {nom} · Réglages : « Réglages de l’équipe » (nom) ouvert en tête, puis l’entente', t.find("Réglages de l'équipe") >= 0 and t.find("Réglages de l'équipe") < t.find('Entente') and pg.locator('.peq form#teamedit, .peq form [name=name]').count() >= 1)
        check(f'354 · {nom} · Réglages : plus de « Nommer un coach » (il est dans Effectif)', 'Nommer un coach' not in t)
        if w == 1280: shot(pg, '354-ordinateur-reglages')
        act(pg, '[data-act=peqtab][data-v=stats]:visible', 900); t = txt(pg, '.peq')
        check(f'354 · {nom} · Stats de l’équipe sur place (assiduité), sans changer d’écran', state(pg)['view']['type'] == 'espace' and 'assiduité' in t)
        act(pg, '[data-act=stper][data-v=mois]:visible', 700)
        check(f'354 · {nom} · Stats : changer la période reste sur place', state(pg)['view']['type'] == 'espace' and pg.locator('.peq').count() == 1)
        act(pg, '[data-act=peqtab][data-v=rdv]:visible', 600)
        check(f'354 · {nom} · Rendez-vous : « Nouveau rendez-vous » pour l’équipe', pg.locator('.peq [data-act=evnew][data-team=t-u15]').count() == 1)
        act(pg, '[data-act=peqclose]:visible', 500)
        check(f'354 · {nom} · « Toutes les équipes » ramène à la liste', pg.locator('.peq').count() == 0 and 'Créer une équipe' in txt(pg))
        pg.context.close()

    pg = newpage(b, {'width': 1280, 'height': 900}); pg.evaluate(PRES); pg.wait_for_timeout(700)
    # même équipe dont le président est aussi coach (U9) : on reste Président
    act(pg, '[data-act=tsopen][data-id=t-u9]:visible', 700); s = state(pg)
    check('354 · U9 (le président en est aussi coach) : l’équipe s’ouvre dans Président, pas dans Coach', s['casq'] == 'president' and s['view']['type'] == 'espace' and s['peq']['id'] == 't-u9')
    # Ajouter des joueurs puis retour : l'équipe reste ouverte
    act(pg, '.peq [data-act=import]:visible', 700); act(pg, '[data-act=back]:visible', 700)
    check('354 · « Ajouter des joueurs » puis retour : l’équipe est toujours ouverte dans Président', pg.locator('.peq[data-peq=t-u9]').count() == 1)
    # changer d'onglet du président referme l'équipe
    act(pg, '[data-act=ptab][data-v=bureau]:visible', 500); act(pg, '[data-act=ptab][data-v=equipes]:visible', 500)
    check('354 · changer d’onglet du président referme l’équipe', pg.locator('.peq').count() == 0)
    # la page du coach ne change pas
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.ACTIONS.tsgo(null,{id:'t-u9',tab:'planifier'});})()"); pg.wait_for_timeout(700)
    check('354 · depuis le rôle Coach : page du coach, ouverte sur Planifier', state(pg)['view']['type'] == 'tspace' and 'Nouveau rendez-vous' in txt(pg))
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.view={type:'team', id:'t-u9', part:'effectif'}; c.S.tsp='t-u9'; c.render();})()"); pg.wait_for_timeout(600)
    check('354 · page du coach › Effectif : « Nommer un coach ou un assistant » (bureau) avec la liste', 'Nommer un coach ou un assistant' in txt(pg))
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.view={type:'team', id:'t-u9', part:'reglages'}; c.render();})()"); pg.wait_for_timeout(600)
    check('354 · page du coach › Réglages : « Réglages de l’équipe » en tête, plus de « Nommer un coach »', 'Nommer un coach' not in txt(pg) and txt(pg).find("Réglages de l'équipe") < txt(pg).find('Entente'))
    pg.context.close()

    # Vue d'ensemble : une équipe touchée s'ouvre dans l'onglet Équipes
    pg = newpage(b, {'width': 1280, 'height': 900}); pg.evaluate(PRES); pg.wait_for_timeout(700)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.ptab='ensemble'; c.render();})()"); pg.wait_for_timeout(600)
    n = pg.locator('main [data-act=tsopen]:visible').count()
    if n:
        pg.locator('main [data-act=tsopen]:visible').first.click(); pg.wait_for_timeout(600); s = state(pg)
        check('354 · Vue d’ensemble : une équipe touchée s’ouvre dans Président › Équipes', s['ptab'] == 'equipes' and s['view']['type'] == 'espace' and pg.locator('.peq').count() == 1)
    # page Technique ouverte par le président (Bureau › Directeur technique) : Aperçu, puis onglet Équipes
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.ptab='bureau'; c.S.peq=null; c.render();})()"); pg.wait_for_timeout(400)
    act(pg, '[data-act=fview][data-v="Directeur technique"]:visible', 700)
    if pg.locator('main [data-act=tsopen]:visible').count():
        act(pg, 'main [data-act=tsopen]:visible', 700); s = state(pg)
        check('354 · page Technique › Aperçu : une équipe du tableau s’ouvre dans l’onglet Équipes de la page', s['view']['type'] == 'fview' and pg.locator('.peq').count() == 1 and pg.locator('[data-act=ftab][data-v=equipes][aria-current=page]').count() >= 1)
        act(pg, '[data-act=peqclose]:visible', 500)
    act(pg, '[data-act=ftab][data-v=equipes]:visible', 600)
    act(pg, 'main [data-act=tsopen][data-id=t-u15]:visible', 700); s = state(pg)
    check('354 · page Technique › Équipes : l’équipe s’ouvre dans la page de la fonction', s['view']['type'] == 'fview' and s['peq']['ctx'] == 'v:Directeur technique' and pg.locator('.peq').count() == 1)
    act(pg, '[data-act=peqclose]:visible', 500)
    check('354 · page Technique : « Toutes les équipes » ramène à l’onglet Équipes', pg.locator('.peq').count() == 0 and pg.locator('[data-act=ftab][data-v=equipes][aria-current=page]').count() >= 1)
    # Rencontres (pages des équipes) : inchangé, page de l'équipe sur Planifier
    pg.context.close()

    # vice-président
    pg = newpage(b, {'width': 390, 'height': 844})
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'); const m=window.__FAKE.memberships.find(x=>x.id==='m1'); m.fonction='Vice-président'; await c.refresh(); c.S.casq='f:Vice-président'; c.S.ptab='equipes'; c.S.view={type:'espace'}; c.render();})()"""); pg.wait_for_timeout(800)
    if pg.locator('[data-act=tsopen][data-id=t-u15]:visible').count():
        act(pg, '[data-act=tsopen][data-id=t-u15]:visible', 700)
        check('354 · vice-président : l’équipe s’ouvre dans son espace', state(pg)['view']['type'] == 'espace' and pg.locator('.peq').count() == 1)
    pg.context.close()
    b.close()
srv.shutdown()

ok = sum(1 for _, c in results if c)
for n, c in results:
    if not c: print('ÉCHEC ·', n)
if errors: print('Erreurs JavaScript :', errors[:5])
print(f'{ok}/{len(results)} réussis' + ('' if not errors else f' · {len(errors)} erreur(s) JavaScript'))
raise SystemExit(0 if ok == len(results) and not errors else 1)
