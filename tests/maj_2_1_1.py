#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.1.1 :
1. n° 338 : Mon compte ne se fige plus quand l'écran se redessine pendant la lecture du contact d'urgence ;
2. image d'un rendez-vous entière (sans la couper) dans la carte de l'agenda ; 3. image dans l'encart « À répondre » de l'Accueil.
Usage : python3 tests/maj_2_1_1.py (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, threading, functools, struct, zlib
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8796), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

def png(w, h):   # image inventée (aplat bleu) d'une forme donnée
    raw = b''.join(b'\x00' + b'\x2f\x5b\xff' * w for _ in range(h))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b'')

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('**/affiche-haute.png', lambda r: r.fulfill(status=200, content_type='image/png', body=png(400, 500)))
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true")
    pg.goto('http://127.0.0.1:8796/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); const u=c.S.session.user; u.user_metadata={...(u.user_metadata||{}),onboarding:{hidden:true}}; c.render();})()")

    # --- 1. n° 338 : lecture lente du contact d'urgence + second dessin de Mon compte ---
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'); const f=c.sb.from.bind(c.sb); window.__EMQ=0;
      c.sb.from=(t)=>{ if(t!=='user_emergency') return f(t); window.__EMQ++; return { select:()=>({ maybeSingle:()=>new Promise(ok=>setTimeout(()=>ok({data:{name:'Alex Exemple',phone:'06 00 00 00 01'},error:null}),900)) }) }; };
      c.S.myEm=undefined; c.ACTIONS.account(); setTimeout(()=>c.render(true),50); setTimeout(()=>c.render(true),120);})()""")
    pg.wait_for_timeout(300)
    t0 = pg.evaluate("Date.now()")
    alive = pg.evaluate("new Promise(ok => setTimeout(() => ok(true), 20))")   # un minuteur passe : la page n'est pas figée
    check('338 · pendant la lecture, l’écran redessiné deux fois ne fige pas l’application', alive is True)
    pg.wait_for_timeout(1200)
    check('338 · une seule lecture du contact d’urgence pour plusieurs dessins', pg.evaluate("window.__EMQ") == 1)
    check('338 · le contact d’urgence s’affiche une fois lu', pg.evaluate("(document.querySelector('#mye3')||{}).value") == '06 00 00 00 01')

    # --- 2 et 3. image entière, dans l'agenda et dans l'encart « À répondre » ---
    pg.evaluate("""(async()=>{const D=window.__FAKE, c=await import('/js/core.js');
      const x=new Date(Date.now()+864e5); x.setHours(8,0,0,0);
      D.events.push({id:'ef',club_id:'c-1',audience:'club',team_ids:[],people:[],type:'Événement',title:'Fête de Noël',starts_at:x.toISOString(),duration_min:300,place:'Gymnase',opponents:'',series_id:null,cancelled:false,created_by:'u-pres',updated_at:x.toISOString(),image_path:'c-1/ef/abcdef1234.jpg'});
      await c.refresh(); c.S.eimg={'c-1/ef/abcdef1234.jpg':{u:'/affiche-haute.png',t:Date.now()+3e6}}; c.S.view=null; c.S.tab=0; c.render();})()""")
    pg.wait_for_timeout(700)
    check('Accueil · l’encart « À répondre » montre l’image du rendez-vous', pg.evaluate("!!document.querySelector('.card.yellow .evband img')"))
    def ratio(sel):
        return pg.evaluate("(() => { const i = document.querySelector('%s'); if (!i) return null; return [i.offsetWidth, i.offsetHeight, i.naturalWidth, i.naturalHeight]; })()" % sel)
    r = ratio('.card.yellow .evband img')
    check('Accueil · image entière : même forme que l’originale (400 × 500), 220 px de haut au plus sur téléphone', r and r[1] <= 221 and abs(r[0] / r[1] - 400 / 500) < 0.02)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.tab=1; c.render();})()"); pg.wait_for_timeout(500)
    r = ratio('.ev .evband img')
    check('Agenda · la carte montre l’image entière, avec sa forme', r and r[1] <= 221 and abs(r[0] / r[1] - 0.8) < 0.02)
    pg.set_viewport_size({'width': 820, 'height': 1180}); pg.wait_for_timeout(400)
    r = ratio('.ev .evband img')
    check('Agenda · tablette : 300 px de haut au plus, toujours entière et centrée', r and r[1] <= 301 and abs(r[0] / r[1] - 0.8) < 0.02 and pg.evaluate("(() => { const i = document.querySelector('.ev .evband img').getBoundingClientRect(), bx = document.querySelector('.ev .evband').getBoundingClientRect(); return Math.abs((i.left - bx.left) - (bx.right - i.right)) < 3; })()"))
    check('version bêta 2.x', pg.evaluate("(async()=>{const c=await import('/config.js'); return c.VERSION;})()").startswith('bêta 2.'))
    check('aucune erreur JavaScript', not errors)
    if errors: print('ERREURS :', errors[:5])
    b.close()

ok = sum(1 for _, c in results if c)
for n, c in results: print(('  ok    · ' if c else '  ÉCHEC · ') + n)
print(f'{ok} réussis sur {len(results)} tests ciblés 2.1.1')
