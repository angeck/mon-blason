#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 2.9.10 (n° 358) : le « Référent » d'une équipe.
Choix « Coach / Coach assistant / Référent » dans « Nommer un coach ou un assistant » ; un référent a les droits du coach
sans Carnet du coach (onglet, exercices, séances, tactiques) ni « Mes heures » ; il est affiché « Référent ».
Usage : python3 tests/maj_2_9_10.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8810), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

def newpage(b, size, theme='clair'):
    ctx = b.new_context(viewport=size, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true; try{localStorage.setItem('pc_theme','%s')}catch(e){}" % theme)
    pg.goto('http://127.0.0.1:8810/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); const u=c.S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; c.render(true);})()")
    pg.wait_for_timeout(400)
    return pg

def shot(pg, name, sel=None):
    if not SHOTS: return
    os.makedirs(SHOTS, exist_ok=True)
    (pg.locator(sel).first.screenshot if sel else lambda path: pg.screenshot(path=path, full_page=True))(path=os.path.join(SHOTS, name + '.png'))
def act(pg, sel, wait=450): pg.locator(sel).first.click(timeout=4000); pg.wait_for_timeout(wait)
txt = lambda pg, sel='#app': (pg.inner_text(sel) or '').replace('\xa0', ' ').replace(' ', ' ')
calls = lambda pg, fn: pg.evaluate("(window.__CALLS||[]).filter(c=>c[1]==='%s').map(c=>c[2])" % fn)
def js(pg, body):
    r = pg.evaluate("(async()=>{const c=await import('/js/core.js'); %s})()" % body); pg.wait_for_timeout(450); return r
def space(pg, tab):
    js(pg, "c.S.tab=0; await c.ACTIONS.tsgo(null, {id:'t-u9', tab:'%s'}); c.render(true);" % tab)
# Gaël : plus de fonction au bureau, référent (et pas coach) des U9
BECOME_REF = "window.__FAKE.memberships = window.__FAKE.memberships.filter((m)=>m.id!=='m1'); window.__FAKE.memberships.find((m)=>m.id==='m2').referent = true; await c.refresh(); c.render(true);"
BACK_COACH = "window.__FAKE.memberships.find((m)=>m.id==='m2').referent = false; await c.refresh(); c.render(true);"

with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h, nom, theme in ((390, 844, 'telephone', 'clair'), (1280, 900, 'ordinateur', 'sombre')):
        pg = newpage(b, {'width': w, 'height': h}, theme)
        # 1. nommer : trois choix, « Référent » expliqué
        space(pg, 'effectif')
        f = '#coachf'
        pg.evaluate("document.querySelectorAll('details').forEach((d)=>{ if (d.querySelector('#coachf')) d.open = true; })")
        check(f'{nom} · « Nommer » : trois choix (Coach, Coach assistant, Référent)', pg.locator(f + ' input[name=kind]').count() == 3 and 'Référent' in txt(pg, f) and 'Coach assistant' in txt(pg, f))
        check(f'{nom} · « Coach » choisi d’office', pg.locator(f + ' input[name=kind][value=coach]').is_checked())
        check(f'{nom} · le référent est expliqué (sans Carnet du coach)', 'sans le Carnet du coach' in txt(pg, f))
        shot(pg, f'{nom}_1_nommer', f)
        pg.locator(f + ' input[name=kind][value=referent]').check()
        pg.select_option('#cfu', 'u-p1')
        act(pg, f + ' [type=submit]', 700)
        L = calls(pg, 'set_team_coach')
        check(f'{nom} · nommer un référent : p_referent vrai, pas assistant', L and L[-1].get('p_referent') is True and L[-1].get('p_assistant') is False and L[-1].get('p_user') == 'u-p1')
        check(f'{nom} · message « Référent nommé. »', 'Référent nommé' in txt(pg, 'body'))
        space(pg, 'effectif')
        check(f'{nom} · la liste « Coachs » montre « Référent » pour Nina', 'Référent' in txt(pg, '#app') and 'Nina' in txt(pg, '#app'))
        # le coach (pas référent) garde son carnet : régression
        check(f'{nom} · un vrai coach a toujours l’onglet « Carnet du coach »', 'Carnet du coach' in txt(pg, 'body'))

        # 2. Gaël devient référent seul (plus de bureau)
        js(pg, BECOME_REF)
        roles = js(pg, "return c.casquettes().filter((x)=>c.isCoachCasq(x.k)).map((x)=>x.label);")
        check(f'{nom} · le bouton de rôle s’appelle « Référent »', roles == ['Référent'])
        space(pg, 'planifier')
        tabs = pg.evaluate("[...document.querySelectorAll('nav.ttabs button')].map((b)=>b.textContent.trim())")
        check(f'{nom} · onglets de l’équipe : Planifier, Effectif… sans « Carnet du coach »', 'Planifier' in tabs and 'Effectif' in tabs and 'Carnet du coach' not in tabs)
        check(f'{nom} · ni « Mes heures » ni « Mes exercices »', pg.locator('#app [data-act=chours], #app [data-act=cexos]').count() == 0)
        shot(pg, f'{nom}_2_referent_planifier')
        check(f'{nom} · Planifier : le référent crée les rendez-vous', pg.locator('#app [data-act=evnew]').count() >= 1)
        check(f'{nom} · pas de Carnet du coach dans le menu de gauche', pg.locator('nav.roles.bank').count() == 0 and 'Carnet du coach' not in txt(pg, 'body'))
        # page de l'entraînement : ni « Gérer la séance » ni « Tactiques »
        js(pg, "c.S.view={type:'event', id:'e1'}; c.render(true);")
        check(f'{nom} · entraînement : pas de « Gérer la séance » pour le référent', 'Gérer la séance' not in txt(pg, '#app') and pg.locator('#app [data-act=terrain]').count() == 0)
        check(f'{nom} · mais l’appel reste possible (droits du coach)', js(pg, "const a=await import('/js/agenda.js'); return a.canCallRoll(c.S.events.find((x)=>x.id==='e1'));"))
        # aide : rôle « Référent », pas de fiches du carnet
        fiches = js(pg, "const v=await import('/js/v55.js'); return ['C1','C3','C4','C6','C10','C12','C13'].map((k)=>!!v.FICHES[k].who());")
        check(f'{nom} · aide : appel, entraînements, validation gardés ; séance, tactique, heures retirées', fiches == [True, True, True, False, False, False, False])
        # club : liste des équipes
        js(pg, "c.S.tab=3; c.S.view=null; c.render(true);")
        rows = js(pg, "const t=await c.sb.rpc('club_teams',{p_club:c.S.clubId}); return (t.data||[]).find((x)=>x.id==='t-u9').coach_ref;")
        check(f'{nom} · club_teams signale le référent des U9', rows is True)
        # préférence « Prépare ta séance » : absente du compte
        js(pg, "c.S.view={type:'compte'}; c.render(true);")
        check(f'{nom} · Mon compte : pas de réglage « Prépare ta séance »', pg.locator('[data-act=prepoff]').count() == 0)

        # 3. retour coach : tout revient
        js(pg, BACK_COACH)
        roles = js(pg, "return c.casquettes().filter((x)=>c.isCoachCasq(x.k)).map((x)=>x.label);")
        check(f'{nom} · redevenu coach : bouton « Coach »', roles == ['Coach'])
        space(pg, 'planifier')
        tabs = pg.evaluate("[...document.querySelectorAll('nav.ttabs button')].map((b)=>b.textContent.trim())")
        check(f'{nom} · redevenu coach : « Carnet du coach » revient', 'Carnet du coach' in tabs)
        pg.close()
    b.close()

srv.shutdown()
errs = [e for e in errors if 'vitrine' not in e]
check('aucune erreur dans la console', not errs)
for n, ok in results: print(('  ok    · ' if ok else '  ÉCHEC · ') + n)
if errs: print('\n'.join('  console : ' + e for e in errs[:10]))
print(f"{sum(1 for _, ok in results if ok)} réussis sur {len(results)} tests ciblés 2.9.10")
sys.exit(0 if all(ok for _, ok in results) else 1)
