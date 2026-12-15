#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.9.16 :
n° 365 : « Partager l'invitation » envoie un lien « #rejoindre=CODE » ; ce lien ouvre « Crée ton compte » sans compte,
         et « Rejoindre » déjà rempli (club retrouvé par le code) une fois connecté.
n° 366 : « Mode fantôme » devient « En préparation » ; « Rendre visibles toutes les équipes » (deux touches) dans Président › Équipes.
Usage : python3 tests/maj_2_9_16.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8816), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))
URL = 'http://127.0.0.1:8816/index.html'
TFC = "window.__RPC.teams_for_code = ({ p_code }) => p_code === 'ABCD2345' ? [{ id: 't-x1', name: 'Seniors Exemple', club_name: 'Club Exemple 366' }] : [];"

def ctxpage(b, size, session=True):
    ctx = b.new_context(viewport=size, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    init = "navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true; try{localStorage.setItem('pc_theme','clair')}catch(e){}"
    if not session: init += " window.__NOSESSION = true;"
    # le faux client est chargé avant app.js : on lui ajoute teams_for_code dès sa création
    init += " let _r; Object.defineProperty(window,'__RPC',{configurable:true,get(){return _r},set(x){_r=x; try{" + TFC + "}catch(e){}}});"
    pg.add_init_script(init)
    return pg

def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=True)
txt = lambda pg, sel='#app': (pg.inner_text(sel) or '').replace('\xa0', ' ').replace(' ', ' ')
J = lambda pg, code: pg.evaluate("(async()=>{const c=await import('/js/core.js'); const {S,render,ACTIONS,refresh}=c; " + code + "})()")

with sync_playwright() as p:
    b = p.chromium.launch()
    # ---------- n° 366 : En préparation, et le bouton pour tout lancer ----------
    for size, nm in [({'width': 390, 'height': 844}, 'tel'), ({'width': 1280, 'height': 860}, 'pc')]:
        pg = ctxpage(b, size); pg.goto(URL); pg.wait_for_selector('.tb', timeout=8000)
        J(pg, "const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; const D=window.__FAKE; D.memberships.push({id:'m-pres366',club_id:S.clubId,user_id:'u-me',role:'president',team_id:null,status:'active',created_at:new Date().toISOString()}); const mine=D.teams.filter(t=>t.club_id===S.clubId&&!t.deleted_at&&t.state!=='Archivée'); mine.forEach(t=>t.state='Visible'); mine.slice(0,2).forEach(t=>t.state='Fantôme'); window.__PREP=mine.slice(0,2).map(t=>t.id); await refresh(); S.casq='president'; S.ptab='equipes'; S.view={type:'espace'}; render();")
        pg.wait_for_timeout(700)
        t = txt(pg)
        check(f'366 · {nm} · plus aucun « fantôme » affiché dans Équipes', 'antôme' not in t)
        check(f'366 · {nm} · filtre « En préparation · 2 »', 'En préparation · 2' in t)
        check(f'366 · {nm} · carte « 2 équipes en préparation »', '2 équipes en préparation' in t)
        btn = pg.locator('[data-act=tlaunch]')
        check(f'366 · {nm} · bouton « Rendre visibles toutes les équipes · 2 »', btn.count() == 1 and 'Rendre visibles toutes les équipes · 2' in btn.inner_text())
        shot(pg, f'366-{nm}-avant')
        btn.click(); pg.wait_for_timeout(400)
        check(f'366 · {nm} · première touche : on demande de confirmer', 'Confirmer : rendre visibles 2 équipes' in pg.locator('[data-act=tlaunch]').inner_text())
        st = pg.evaluate("window.__PREP.map(id=>window.__FAKE.teams.find(t=>t.id===id).state)")
        check(f'366 · {nm} · rien ne change avant la confirmation', st == ['Fantôme', 'Fantôme'])
        pg.locator('[data-act=tlaunch]').click(); pg.wait_for_timeout(900)
        st = pg.evaluate("window.__PREP.map(id=>window.__FAKE.teams.find(t=>t.id===id).state)")
        check(f'366 · {nm} · deuxième touche : les 2 équipes sont visibles', st == ['Visible', 'Visible'])
        check(f'366 · {nm} · le bouton disparaît quand plus rien n’est en préparation', pg.locator('[data-act=tlaunch]').count() == 0)
        shot(pg, f'366-{nm}-apres')
        # page d'une équipe en préparation : libellés
        J(pg, "const D=window.__FAKE; const t=D.teams.find(x=>x.id===window.__PREP[0]); t.state='Fantôme'; await refresh(); S.view={type:'team', id:t.id}; render();")
        pg.wait_for_timeout(700); t = txt(pg)
        check(f'366 · {nm} · page de l’équipe : « En préparation · pas encore visible des familles »', 'En préparation · pas encore visible des familles' in t and 'antôme' not in t)
        pg.context.close()

    # ---------- n° 365 : le lien d'invitation porte le code ----------
    pg = ctxpage(b, {'width': 390, 'height': 844}); pg.goto(URL); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate("navigator.share = async (d) => { window.__SHARED = d; }")
    J(pg, "const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; S.view=null; S.tab=4; render();")
    pg.wait_for_timeout(500)
    code = pg.evaluate("(async()=>{const c=await import('/js/core.js'); return c.club().join_code})()")
    pg.locator('[data-act=share]').first.click(); pg.wait_for_timeout(400)
    sh = pg.evaluate("window.__SHARED") or {}
    check('365 · le message partagé contient le lien avec le code', f'index.html#rejoindre={code}' in (sh.get('text') or ''))
    check('365 · le code reste écrit dans le message (au cas où)', f'Code du club, si on te le demande : {code}' in (sh.get('text') or ''))
    pg.context.close()

    # connecté : le lien ouvre « Rejoindre » déjà rempli
    pg = ctxpage(b, {'width': 390, 'height': 844}); pg.goto(URL + '#rejoindre=abcd2345'); pg.wait_for_selector('#app main', timeout=8000); pg.wait_for_timeout(1200)
    t = txt(pg)
    check('365 · connecté : « Rejoindre » s’ouvre sur le club du code', 'Club : Club Exemple 366' in t)
    check('365 · connecté : le code est rempli', pg.locator('#jc').count() == 1 and pg.locator('#jc').input_value() == 'ABCD2345')
    check('365 · connecté : l’équipe du club est proposée', 'Seniors Exemple' in pg.inner_html('#app') or pg.locator('[data-act=jrole]').count() > 0)
    check('365 · l’adresse est nettoyée (plus de #rejoindre)', '#rejoindre' not in pg.url)
    shot(pg, '365-connecte')
    pg.context.close()

    # mauvais code : message clair, rien de rempli
    pg = ctxpage(b, {'width': 390, 'height': 844}); pg.goto(URL + '#rejoindre=ZZZZ9999'); pg.wait_for_selector('#app main', timeout=8000); pg.wait_for_timeout(1200)
    check('365 · lien avec un code inconnu : pas de club affiché', 'Club : ' not in txt(pg))
    pg.context.close()

    # sans compte : « Crée ton compte » avec le bandeau, puis le code est gardé
    pg = ctxpage(b, {'width': 390, 'height': 844}, session=False)
    pg.add_init_script("window.__NOSESSION = true;")
    pg.goto(URL + '#rejoindre=ABCD2345'); pg.wait_for_timeout(1500)
    has_auth = pg.evaluate("(async()=>{const c=await import('/js/core.js'); return !c.S.session})()")
    if has_auth:
        t = txt(pg)
        check('365 · sans compte : « Crée ton compte » s’ouvre', 'Crée ton compte' in t)
        check('365 · sans compte : bandeau « pour rejoindre ton club »', 'pour rejoindre ton club' in t)
        shot(pg, '365-sans-compte')
    if not has_auth:  # le faux client a toujours une session : on affiche l'écran « Crée ton compte » comme un visiteur le voit
        J(pg, "S.session=null; S.authMode='signup'; S.view={type:'auth'}; render();"); pg.wait_for_timeout(500); t = txt(pg)
        check('365 · sans compte : « Crée ton compte » avec « pour rejoindre ton club »', 'Crée ton compte pour rejoindre ton club' in t and 'sans code à taper' in t)
        shot(pg, '365-sans-compte')
    pj = json.loads(pg.evaluate("localStorage.getItem('pc_join') || 'null'") or 'null') or {}
    check('365 · le code est gardé pour après la connexion', pj.get('code') == 'ABCD2345')
    pg.context.close()
    b.close()

ok = sum(1 for _, c in results if c)
for n, c in results: print(('OK   ' if c else 'ÉCHEC') + ' ' + n)
print(f'{ok}/{len(results)}' + (f' · erreurs de page : {errors[:4]}' if errors else ''))
sys.exit(0 if ok == len(results) and not errors else 1)
