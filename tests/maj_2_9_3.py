#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 2.9.3 (cohérence entre sports) : les exemples des champs suivent le sport du club,
et le sport se choisit à la création du club (plus de « Basket-ball » choisi d'office).
Usage : python3 tests/maj_2_9_3.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, re, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8799), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))
src = lambda f: open(os.path.join(ROOT, 'js', f), encoding='utf-8').read()

# 1. Plus aucun exemple de basket écrit en dur dans ces champs
for f, bad in (('equipe.js', 'Ex. U13 F, Reines"'), ('messages.js', 'Ex. U9 · Parents'), ('b190.js', 'placeholder="Ex. Le basket'),
               ('b240.js', 'placeholder="ex. École de basket'), ('v38.js', 'créneau&#10;U11 F'), ('v38.js', '(U9, U13, Seniors…)')):
    check(f'{f} · plus d’exemple de basket écrit en dur ({bad[:24]}…)', bad not in src(f))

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

# exemples lus dans les écrans exportés, selon le sport du club
PH = """(async(sport)=>{const c=await import('/js/core.js'); c.S.clubs[c.S.clubId].sport=sport;
  const e=await import('/js/equipe.js'), m=await import('/js/messages.js');
  c.S.gform = c.S.gform || {name:'', members:[]};
  const d=document.createElement('div'); d.innerHTML=e.teamForm({}, 'tz'); const team=d.querySelector('[data-teamname]')?.placeholder;
  let group=''; try { d.innerHTML=m.groupForm(); group=d.querySelector('#gn')?.placeholder||''; } catch(err) { group='(erreur) '+err.message; }
  return {team, group, lead:c.sportEx('lead'), action:c.sportEx('action'), list:c.sportEx('list'), cats:c.sportEx('cats')};})"""

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = newpage(b, {'width': 1280, 'height': 900})
    bk = pg.evaluate(PH + "('Basket-ball')")
    vb = pg.evaluate(PH + "('Volley-ball')")
    check('club de basket · nom d’équipe : exemple en U', bk['team'] == 'Ex. U13 F, Reines')
    check('club de volley · nom d’équipe : exemple en M', vb['team'] == 'Ex. M13 F, Reines')
    check('club de basket · nom de groupe : « U9 »', 'U9' in bk['group'])
    check('club de volley · nom de groupe : « M11 », pas de U', 'M11' in vb['group'] and not re.search(r'\bU\d', vb['group']))
    check('club de volley · phrase d’accueil de la vitrine : volley', 'volley' in vb['lead'] and 'basket' not in vb['lead'])
    check('club de volley · action des comptes : École de volley', vb['action'] == 'ex. École de volley')
    check('club de volley · import des équipes : lignes en M, aucune en U', 'M11 F' in vb['list'] and not re.search(r'\bU\d', vb['list']))
    check('club de volley · message d’import : catégories en M', vb['cats'].startswith('M9'))
    check('club de basket · exemples inchangés', bk['lead'].startswith('Ex. Le basket') and bk['action'] == 'ex. École de basket' and 'U11 F' in bk['list'])
    pg.context.close()

    # 2. Création d'un club : le sport se choisit (trois vues)
    for w, h, nom in ((1280, 900, 'ordinateur'), (820, 1180, 'tablette'), (390, 844, 'telephone')):
        pg = newpage(b, {'width': w, 'height': h})
        pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.mems=[]; c.S.onb='create'; c.S.view=null; c.render();})()"); pg.wait_for_timeout(500)
        ok = pg.locator('#cs').count() == 1
        check(f'création · {nom} · le formulaire « Créer mon club » s’affiche', ok)
        if not ok: pg.context.close(); continue
        check(f'création · {nom} · aucun sport choisi d’office', pg.eval_on_selector('#cs', 'e=>e.value') == '' and 'Choisir le sport' in pg.inner_text('#cs'))
        check(f'création · {nom} · le choix est obligatoire', pg.eval_on_selector('#cs', 'e=>e.required'))
        check(f'création · {nom} · basket et volley proposés d’abord', pg.eval_on_selector('#cs', 'e=>[...e.options].map(o=>o.value).filter(Boolean).join("|")').startswith('Basket-ball|Volley-ball'))
        if w == 390: shot(pg, 'creation-club-telephone')
        pg.context.close()

    # 3. Envoi sans sport (validation du navigateur contournée) : refusé, rien n'est créé
    pg = newpage(b, {'width': 1280, 'height': 900})
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.mems=[]; c.S.onb='create'; c.S.view=null; c.render();})()"); pg.wait_for_timeout(500)
    if pg.locator('#clubf').count():
        pg.evaluate("(async()=>{const c=await import('/js/core.js'); window.__CALLS=[]; const o=c.sb.rpc.bind(c.sb); c.sb.rpc=(n,a)=>{window.__CALLS.push(n); return o(n,a);};})()")
        pg.fill('#cn', 'Club Imaginaire'); pg.eval_on_selector('#clubf', 'f=>{f.noValidate=true; f.requestSubmit();}'); pg.wait_for_timeout(500)
        body = pg.inner_text('body')
        check('création · sans sport : message « Choisis le sport du club »', 'Choisis le sport du club' in body)
        check('création · sans sport : aucun club créé', 'create_club' not in (pg.evaluate('window.__CALLS') or []))
    else:
        check('création · formulaire trouvé pour l’envoi', False)
    pg.context.close()
    b.close()
srv.shutdown()

ok = sum(1 for _, c in results if c)
for n, c in results:
    if not c: print('ÉCHEC ·', n)
errs = [e for e in errors if 'favicon' not in e and 'Failed to load resource' not in e]
for e in errs[:8]: print('ERREUR JS ·', e)
print(f'bêta 2.9.3 · {ok}/{len(results)} réussis' + (f' · {len(errs)} erreur(s) JS' if errs else ''))
sys.exit(0 if ok == len(results) and not errs else 1)
