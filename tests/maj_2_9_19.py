#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.9.19 : n° 375 (attendre l'anti-robot, refus écrit au-dessus du bouton) ;
n° 376 (« Je veux aider » appelle la fonction aide-coach) ; n° 377 (« Rejoindre le club sur mypocketclub » sur la vitrine).
Usage : python3 tests/maj_2_9_19.py [dossier de captures]. Données inventées uniquement."""
import http.server, os, sys, threading, functools, json, re
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8819), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))
URL = 'http://127.0.0.1:8819/index.html'
def ctxpage(b, size, session=True):
    ctx = b.new_context(viewport=size, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=TS))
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
T1, T2, T3 = '11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333'
DATA = {
  'club': {'id': 'c0c0c0c0-0000-0000-0000-000000000001', 'name': 'Basket Club des Tilleuls', 'city': 'Lardy', 'sport': 'Basket-ball', 'postal_code': '91510', 'logo': None, 'color1': '#2F5BFF', 'color2': '#FFC93C', 'crest_bg': None, 'mpc': True},
  'slug': 'bc-tilleuls-91', 'enabled': True, 'season': '2026-2027', 'logged': False, 'can_edit': False,
  'content': {'presentation': 'Un club familial où chacun trouve sa place.', 'values': ['Convivialité', 'Formation'], 'fees': [['U7 à U11', '120 €'], ['Seniors', '180 €']],
              'docs': ['Certificat médical'], 'when': ['Essais gratuits pendant 2 semaines'], 'wanted': ['Des coachs pour les U9'], 'palmares': [['2024', 'Régional 2', 'Champion']],
              'partners': ['Boulangerie du Centre'], 'links': [['Instagram', 'https://instagram.com/exemple'], ['Pas sûr', 'http://exemple.fr']]},
  'layout': {'order': [], 'hidden': []},
  'teams': [{'id': T1, 'name': 'U11 mixte', 'category': 'U11', 'players': 12, 'status': 'recrute', 'slots_hidden': False, 'fee': 120},
            {'id': T2, 'name': 'Seniors', 'category': 'Seniors', 'players': 9, 'status': 'complet', 'slots_hidden': False, 'fee': 180},
            {'id': T3, 'name': 'Loisirs', 'category': 'Loisirs', 'players': 7, 'status': 'recrute', 'slots_hidden': True}],
  'slots': [{'team': T1, 'day': 3, 'start': '14:00', 'min': 90, 'gym': 'Gymnase du Parc'}, {'team': T2, 'day': 5, 'start': '20:30', 'min': 120, 'gym': 'Salle Jean Moulin'},
            {'team': T1, 'day': 6, 'start': '10:00', 'min': 60, 'gym': 'Gymnase du Parc'}],
  'counts': {'teams': 3, 'players': 28, 'gyms': 2},
  'gyms': [{'name': 'Gymnase du Parc', 'address': '1 rue du Parc, 91510 Lardy'}, {'name': 'Salle Jean Moulin', 'address': ''}],
  'matches': [{'at': '2026-12-05T14:00:00+01:00', 'type': 'Match', 'opponents': 'ES Étréchy', 'teams': 'U11 mixte', 'gym': 'Gymnase du Parc'}],
  'results': None,
}
VFAKE = """
const st = { calls: [] }; window.__VIT = st;
const DATA = __DATA__;
function q(v){ return Promise.resolve(v); }
export function createClient(){
  return {
    auth: { getSession: () => q({ data: { session: window.__ME ? { user: { id: 'u-1' } } : null } }), onAuthStateChange(){ return { data: { subscription: { unsubscribe(){} } } }; } },
    from(){ const o = { select: () => o, eq: () => o, then: (f) => f({ data: window.__ME === 'membre' ? [{ status: 'active' }] : window.__ME === 'attente' ? [{ status: 'pending' }] : [], error: null }) }; return o; },
    rpc(fn, args){ st.calls.push([fn, args]);
      if (fn === 'vitrine_public') { if (args.p_slug !== DATA.slug) return q({ data: null, error: null }); const d = JSON.parse(JSON.stringify(DATA)); if (window.__LOGO) { d.club.logo = window.__LOGO; d.club.crest_bg = '#FFFFFF'; d.club.color1 = '#123A7A'; d.club.mpc = false; } if (window.__ME) d.logged = true; if (window.__EDIT) { d.can_edit = true; d.logged = true; d.results = []; } return q({ data: d, error: null }); }
      if (fn === 'vitrine_save') return q({ data: {}, error: null });
      return q({ data: null, error: { message: 'inconnu' } }); },
    functions: { invoke(name, o){ st.calls.push([name, o.body]); return q({ data: { envoye: true }, error: null }); } },
  };
}
""".replace('__DATA__', json.dumps(DATA))

TS = "window.__TSD=window.__TSD||900;window.turnstile={render:function(e,o){if(window.__TSD>0)setTimeout(function(){o.callback('jeton')},window.__TSD);return 1},reset:function(){}}"
def reco(b, size, session=False, delay=900):
    pg = ctxpage(b, size, session); pg.add_init_script(f"window.__TSD={delay}; window.__TSWAIT={2500 if delay > 0 else 700};"); pg.goto(URL); pg.wait_for_timeout(900)
    J(pg, "ACTIONS.reco(); S.reco={has:'oui',share:'non',club:'Saujon Inventé',email:'contact@exemple.invalid',knows:true}; render(true);"); pg.wait_for_selector('#recof'); return pg
calls = lambda pg, n: pg.evaluate(f"(window.__CALLS||[]).filter(c=>c[1]==='{n}').map(c=>c[2])")

with sync_playwright() as p:
    b = p.chromium.launch()
    for size, nm in SIZES:
        pg = reco(b, size); pg.click('#recof [type=submit]'); pg.wait_for_timeout(200)
        check(f'375 · {nm} · le bouton dit « Vérification… » et attend', pg.inner_text('#recof [type=submit]') == 'Vérification…' and pg.is_disabled('#recof [type=submit]') and not calls(pg, 'recommander-club'))
        pg.wait_for_function("(window.__CALLS||[]).some(c=>c[1]==='recommander-club')", timeout=5000)
        c = calls(pg, 'recommander-club'); check(f'375 · {nm} · part tout seul, une fois, avec le jeton', len(c) == 1 and c[0]['captcha'] == 'jeton' and c[0]['club'] == 'Saujon Inventé')
        pg = reco(b, size, delay=-1); pg.click('#recof [type=submit]'); pg.wait_for_timeout(1400)
        check(f'375 · {nm} · anti-robot absent : refus écrit au-dessus du bouton, rien ne part', 'n’est pas finie' in pg.inner_text('#recoerr') and pg.is_visible('#recoerr') and not pg.is_disabled('#recof [type=submit]') and not calls(pg, 'recommander-club'))
        J(pg, "render(true)"); check(f'375 · {nm} · le refus reste après un nouveau dessin', pg.is_visible('#recoerr'))
        shot(pg, f'reco-{nm}')
        pg.fill('#recof [name=email]', 'faux'); pg.eval_on_selector('#recof', 'f=>f.noValidate=true'); pg.click('#recof [type=submit]'); pg.wait_for_timeout(150)
        check(f'375 · {nm} · e-mail faux : écrit aussi', 'e-mail à vérifier' in pg.inner_text('#recoerr'))
        # connexion : même attente
        pg = ctxpage(b, size, False); pg.add_init_script("window.__TSD=900"); pg.goto(URL); pg.wait_for_timeout(700)
        J(pg, "S.authMode='login'; S.view={type:'auth'}; render();"); pg.wait_for_selector('#authf'); pg.fill('#ae', 'x@exemple.invalid'); pg.fill('#ap', 'inventé-1234')
        pg.click('#authf [type=submit]'); pg.wait_for_timeout(150); a = pg.inner_text('#authf [type=submit]'); pg.wait_for_timeout(1500)
        check(f'375 · {nm} · connexion : attend puis continue', a == 'Vérification…' and not (pg.query_selector('#authf [type=submit]') and pg.inner_text('#authf [type=submit]') == 'Vérification…'))
    # n° 376
    pg = ctxpage(b, SIZES[0][0]); pg.goto(URL); pg.wait_for_selector('.tb', timeout=9000)
    J(pg, """const D=window.__FAKE; D.memberships.find(m=>m.id==='m1').role='coach'; D.memberships.find(m=>m.id==='m1').team_id='t-u15'; Object.assign(D.clubs.find(c=>c.id==='c-1'),{name:'Hand Testville',sport:'Handball'}); await refresh(); S.view=null; ACTIONS.tsopen(null,{id:'t-u9'}); render(true);"""); pg.wait_for_timeout(300)
    pg.locator('[data-act=tsgo][data-tab=preparer]:visible').first.click(); pg.wait_for_selector('.soon'); pg.click('[data-act=chelpon]'); pg.wait_for_selector('#chelpf'); pg.check('#chr'); pg.click('#chelpf [type=submit]'); pg.wait_for_selector('.chelpok')
    check('376 · l’e-mail part après la proposition, avec le club seulement', calls(pg, 'aide-coach') == [{'club': 'c-1'}])
    # n° 377
    for size, nm in SIZES:
        for me in ['', 'autre', 'attente', 'membre']:
            pg = ctxpage(b, size); pg.context.unroute('https://cdn.jsdelivr.net/npm/@supabase/**'); pg.context.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=VFAKE))
            pg.add_init_script(f"window.__ME='{me}'"); pg.goto('http://127.0.0.1:8819/vitrine.html?c=bc-tilleuls-91'); pg.wait_for_selector('.vhd')
            hero = pg.locator('.vhero [data-join]'); foot = pg.locator('.rejoindre [data-join]'); t = pg.inner_text('#vit')
            if me in ('', 'autre'):
                check(f'377 · {nm} · {me or "sans compte"} : bouton en haut et en bas, club choisi', hero.count() == 1 and foot.count() == 1 and hero.get_attribute('href').endswith('#rejoindre=c0c0c0c0-0000-0000-0000-000000000001') and 'Tu es déjà au club' in t)
            elif me == 'attente': check(f'377 · {nm} · demande en cours : on le dit', hero.count() == 0 and 'est en cours' in t)
            else: check(f'377 · {nm} · membre du club : pas de bouton', hero.count() == 0 and foot.count() == 0 and 'Rejoindre le club sur' not in t)
            check(f'377 · {nm} · {me or "sans compte"} : rien ne dépasse', pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))
            if me in ('', 'attente'): shot(pg, f'vitrine-{nm}-{me or "visiteur"}')
        # essai avec un anti-robot lent
        pg = ctxpage(b, size); pg.context.unroute('https://cdn.jsdelivr.net/npm/@supabase/**'); pg.context.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=VFAKE))
        pg.add_init_script("window.__TSD=1500"); pg.goto('http://127.0.0.1:8819/vitrine.html?c=bc-tilleuls-91'); pg.wait_for_selector('.vhd'); pg.click('.vhero [data-a=form][data-k=ecrire]'); pg.wait_for_selector('#vf')
        pg.eval_on_selector('#vf', 'f=>f.noValidate=true'); pg.fill('#vname', 'Camille Test'); pg.fill('#vcontact', 'camille@example.org'); pg.check('#vf input[name=consent]')
        pg.click('#vf button[type=submit]'); pg.wait_for_timeout(100); a = pg.inner_text('#vf button[type=submit]'); pg.wait_for_selector('.vform .ok', timeout=5000)
        check(f'375 · {nm} · vitrine : attend puis part tout seul, une fois', a == 'Vérification…' and len(pg.evaluate("window.__VIT.calls.filter(c=>c[0]==='vitrine-demande')")) == 1)
    ver = re.search(r'\d+\.\d+\.\d+', open(os.path.join(ROOT, 'version.json')).read()).group(0)
    check('mêmes numéros de version', ver in open(os.path.join(ROOT, 'config.js')).read() and ver in open(os.path.join(ROOT, 'sw.js')).read())
    b.close()
for n, ok in results: print(('OK    ' if ok else 'ÉCHEC ') + n)
print('Erreurs console :', errors[:6])
print(f"{sum(o for _, o in results)}/{len(results)} réussis"); sys.exit(0 if all(o for _, o in results) and not errors else 1)
