#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.3.0 (n° 345, chantier claude/79) : rendre public un rendez-vous et le partager.
Application : interrupteur « Rendre public » (pas pour un entraînement, pas sans vitrine en ligne), cadre « Public » et partage.
Vitrine publique : bloc « À venir au club » (affiche entière), fiche #ev=… ; Club de l'application : la carte ouvre le rendez-vous.
Usage : python3 tests/maj_2_3_0.py (mêmes faux clients que tests/ecrans.py et tests/vitrine_ecrans.py). Données inventées uniquement."""
import http.server, os, threading, functools, json, datetime
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
class H(http.server.SimpleHTTPRequestHandler):
    def send_error(self, code, message=None, explain=None):  # comme GitHub Pages : une adresse inconnue sert 404.html (la vitrine)
        if code == 404:
            body = open(os.path.join(ROOT, '404.html'), 'rb').read()
            self.send_response(404); self.send_header('Content-Type', 'text/html; charset=utf-8'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body); return
        super().send_error(code, message, explain)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8799), functools.partial(H, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))
IMG = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="40" height="50"><rect width="40" height="50" fill="%23B5281C"/></svg>'

SEED = """(async()=>{const D=window.__FAKE, c=await import('/js/core.js'); const u=c.S.session.user; u.user_metadata={...(u.user_metadata||{}),onboarding:{hidden:true}};
  const at=(d,h=12)=>{const x=new Date(Date.now()+d*864e5); x.setHours(h,0,0,0); return x.toISOString();};
  D.memberships.push({id:'m10',club_id:'c-1',user_id:'u-me',role:'president',status:'active'});
  D.events.push({id:'ef',club_id:'c-1',audience:'club',team_ids:[],people:[],type:'Événement',title:'Fête de Noël',starts_at:at(6,19),duration_min:240,place:'Club-house',opponents:'',series_id:null,cancelled:false,created_by:'u-me',updated_at:at(-1),image_path:'c-1/ef/affiche01.jpg',is_public:false});
  window.__VITIN={club:{id:'c-1',name:'BC Testville',sport:'Basket-ball',color1:'#C2410C'},slug:'bc-testville',enabled:true,content:{},layout:{},teams:[],slots:[],counts:{},gyms:[],matches:[],team_matches:[],events:[]};
  await c.refresh();})()"""

with sync_playwright() as p:
    b = p.chromium.launch()
    # ================= application =================
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true")
    pg.goto('http://127.0.0.1:8799/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate(SEED); pg.wait_for_timeout(600)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.view={type:'club'}; c.S.tab=4; c.render();})()"); pg.wait_for_timeout(400)  # lit la vitrine (vitrine_member)
    txt = lambda: pg.inner_text('#app')
    edit = lambda eid: (pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.ACTIONS.evedit(null,{id:'%s'}); c.render();})()" % eid), pg.wait_for_timeout(500))
    upd = lambda: [x for x in pg.evaluate("window.__CALLS") if x[0] == 'events' and x[1] == 'update' and 'is_public' in (x[2] or {})]

    # --- formulaire ---
    edit('ef')
    check('form · interrupteur « Rendre public » sur un événement, décoché par défaut', pg.evaluate("(() => { const x = document.querySelector('#evf [name=evpublic]'); return !!x && !x.checked; })()") and 'Rendre public' in txt())
    check('form · la phrase sur les photos d’enfants est là', 'Pas de photo d’enfant sans l’accord de ses parents' in txt())
    edit('e1')
    check('form · pas d’interrupteur pour un entraînement', not pg.evaluate("!!document.querySelector('#evf [name=evpublic]')"))
    edit('ef')
    pg.check('#evf [name=evpublic]'); pg.check('#evf [name=evconsent]'); pg.click('#evf [type=submit]'); pg.wait_for_timeout(1200)  # 2.9.13 · n° 361 : accord pour l'affiche
    u = upd()
    check('form · cocher puis enregistrer rend public (is_public = true)', len(u) == 1 and u[0][2]['is_public'] is True)
    n = len(upd())
    edit('ef'); pg.fill('#et', 'Fête de Noël du club'); pg.click('#evf [type=submit]'); pg.wait_for_timeout(1200)
    check('form · enregistrer sans toucher l’interrupteur ne change rien', len(upd()) == n)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); window.__VITIN={...window.__VITIN, enabled:false}; c.S.vitInAt=1; c.S.view={type:'club'}; c.S.tab=4; c.render();})()"); pg.wait_for_timeout(500)
    pg.evaluate("(async()=>{const D=window.__FAKE, c=await import('/js/core.js'); D.events.push({id:'em',club_id:'c-1',audience:'team',team_ids:['t-u11'],people:[],type:'Match',title:'Match U11',starts_at:new Date(Date.now()+4*864e5).toISOString(),place:'Salle',opponents:'Val Vert',series_id:null,cancelled:false,created_by:'u-me',updated_at:new Date().toISOString(),is_public:false}); await c.refresh();})()"); pg.wait_for_timeout(400)
    edit('em')
    check('form · vitrine pas en ligne : pas d’interrupteur, « mets d’abord la vitrine en ligne »', not pg.evaluate("!!document.querySelector('#evf [name=evpublic]')") and 'mets d’abord la vitrine du club en ligne' in txt())
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); window.__VITIN={...window.__VITIN, enabled:true}; c.S.vitInAt=1; c.S.form=null; c.S.view={type:'club'}; c.S.tab=4; c.render();})()"); pg.wait_for_timeout(500)

    # --- page du rendez-vous public ---
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.view={type:'event',id:'ef'}; c.render();})()"); pg.wait_for_timeout(500)
    check('page · cadre « Public » sur le rendez-vous rendu public', pg.evaluate("!!document.querySelector('.evpubc')") and 'Sur la vitrine du club' in txt())
    check('page · ordinateur ou navigateur sans partage : Facebook, WhatsApp, Copier le lien, Télécharger l’affiche',
          all(x in txt() for x in ('Facebook', 'WhatsApp', 'Copier le lien', 'Télécharger l’affiche')))
    href = pg.evaluate("document.querySelector('.evpubc a[href*=facebook]').getAttribute('href')")
    check('page · le lien partagé est la fiche de la vitrine (…/bc-testville#ev=…)', 'bc-testville%23ev%3Def' in href)
    pg.evaluate("navigator.share = (o) => { window.__SHARED = o; return Promise.resolve(); }; (async()=>{const c=await import('/js/core.js'); c.render();})()"); pg.wait_for_timeout(300)
    pg.click('[data-act=evshare]'); pg.wait_for_timeout(300)
    sh = pg.evaluate("window.__SHARED")
    check('page · téléphone : « Partager » ouvre le menu du téléphone avec le titre, la date et le lien', bool(sh) and sh['url'].endswith('/bc-testville#ev=ef') and 'Fête de Noël' in sh['text'])
    pg.click('[data-act=evunpub]'); pg.wait_for_timeout(300)
    check('page · « Ne plus le rendre public » demande de confirmer', 'Confirmer : ne plus le rendre public' in txt() and len(upd()) == 1)
    pg.click('[data-act=evunpub]'); pg.wait_for_timeout(800)
    u = upd()
    check('page · le second toucher le retire de la vitrine', len(u) == 2 and u[-1][2]['is_public'] is False)

    # --- onglet Club (vitrine dans l'application) ---
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'); const at=new Date(Date.now()+6*864e5).toISOString();
      window.__VITIN={...window.__VITIN, events:[{id:'ef',at,type:'Événement',title:'Fête de Noël du club',place:'Club-house',audience:'club',team_ids:[],home:true,image:'c-1/ef/affiche01.jpg'}]};
      c.S.vitInAt=1; c.S.view=null; c.S.tab=4; c.render();})()"""); pg.wait_for_timeout(700)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.render();})()"); pg.wait_for_timeout(500)
    check('club · « À venir au club » avec la carte du rendez-vous public', 'À venir au club' in txt() and pg.evaluate("!!document.querySelector('.vitin a.evcard')"))
    pg.click('.vitin a.evcard'); pg.wait_for_timeout(500)
    check('club · la carte ouvre le rendez-vous dans l’application', pg.evaluate("(async()=>{const c=await import('/js/core.js'); return c.S.view && c.S.view.type === 'event' && c.S.view.id === 'ef';})()"))
    ctx.close()

    # ================= vitrine publique =================
    src = open(os.path.join(ROOT, 'tests', 'vitrine_ecrans.py')).read().split('results, errors = [], []')[0]
    g = {'__file__': os.path.join(ROOT, 'tests', 'vitrine_ecrans.py'), 'sys': __import__('sys')}
    src = src.replace("srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8766)", "srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8767)").replace("OUT = sys.argv[1] if len(sys.argv) > 1 else None", "OUT = None")
    exec(src, g)
    DATA = g['DATA']
    soon = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=6)).isoformat()
    DATA['events'] = [{'id': '99999999-9999-9999-9999-999999999999', 'at': soon, 'type': 'Événement', 'title': 'Fête de Noël du club', 'place': 'Club-house, 1 rue du Parc', 'opponents': None, 'home': True,
                       'audience': 'club', 'team_ids': [], 'teams': None, 'duration_min': 240, 'all_day': False, 'image': 'c/e/affiche01.jpg'},
                      {'id': '88888888-8888-8888-8888-888888888888', 'at': soon, 'type': 'Match', 'title': 'Seniors contre ES Étréchy', 'place': 'Salle Lointaine', 'opponents': 'ES Étréchy', 'home': False,
                       'audience': 'team', 'team_ids': [g['T2']], 'teams': 'Seniors', 'duration_min': 120, 'all_day': False, 'image': None}]
    VFAKE = g['FAKE']
    VFAKE = VFAKE.split('const DATA = ')[0] + 'const DATA = ' + json.dumps(DATA) + ';' + VFAKE.split('const DATA = ')[1].split(';', 1)[1]
    VFAKE = VFAKE.replace("functions: {", "storage: { from: () => ({ createSignedUrls: (paths) => q({ data: paths.map((path) => ({ path, signedUrl: '%s' })), error: null }) }) }, functions: {" % IMG, 1)
    for w, tag in ((390, 'tel'), (1280, 'ordi')):
        ctx = b.new_context(viewport={'width': w, 'height': 900}, locale='fr-FR')
        ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=VFAKE))
        ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
        ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
        ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto('http://127.0.0.1:8767/bc-tilleuls-91'); pg.wait_for_timeout(1500)
        t = pg.inner_text('body')
        check(f'vitrine {tag} · bloc « À venir au club » avec deux cartes', 'À venir au club' in t and pg.evaluate("document.querySelectorAll('a.evcard').length") == 2)
        check(f'vitrine {tag} · l’affiche est montrée entière (lien signé lu sans compte)', pg.evaluate("!!document.querySelector('a.evcard .evimg img')"))
        check(f'vitrine {tag} · sans affiche : le titre sur la couleur du club', pg.evaluate("!!document.querySelector('a.evcard .evimg.none')"))
        check(f'vitrine {tag} · le match à domicile déjà listé reste dessous', 'reçoit ES Étréchy' in t)
        pg.click('a.evcard >> nth=1'); pg.wait_for_timeout(600)
        t = pg.inner_text('body')
        check(f'vitrine {tag} · la carte ouvre la fiche (#ev=…) : titre, Quand, Où, Pour qui', pg.evaluate("location.hash") == '#ev=88888888-8888-8888-8888-888888888888' and all(x in t for x in ('Seniors contre ES Étréchy', 'Quand', 'Où', 'Pour qui')))
        check(f'vitrine {tag} · match à l’extérieur rendu public : le lieu est montré', 'Salle Lointaine · à l’extérieur' in t)
        check(f'vitrine {tag} · « Itinéraire », « Partager », « Venir faire un essai au club »', all(x in t for x in ('Itinéraire', 'Partager', 'Venir faire un essai au club')))
        pg.evaluate("location.hash = '#ev=77777777-7777-7777-7777-777777777777'"); pg.wait_for_timeout(500)
        check(f'vitrine {tag} · un lien vers un rendez-vous passé ou retiré montre la vitrine du club', 'À venir au club' in pg.inner_text('body'))
        ctx.close()
    g['srv'].shutdown()

    check('aucune erreur JavaScript', not errors)
    if errors: print('ERREURS :', errors[:5])
    b.close()

ok = sum(1 for _, c in results if c)
for n, c in results: print(('  ok    · ' if c else '  ÉCHEC · ') + n)
print(f'{ok} réussis sur {len(results)} tests ciblés 2.3.0')
