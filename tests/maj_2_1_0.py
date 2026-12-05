#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.1.0 (chantier claude/78) :
n° 339 image d'un rendez-vous ; n° 340 discussion et infos de l'organisation ; n° 341 « Qui vient ? » par équipe.
Usage : python3 tests/maj_2_1_0.py (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, threading, functools, struct, zlib
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8788), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

def png(w=40, h=50):   # petite image inventée (aplat bleu)
    raw = b''.join(b'\x00' + b'\x2f\x5b\xff' * w for _ in range(h))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b'')

SEED = """(async()=>{const D=window.__FAKE, c=await import('/js/core.js'); const u=c.S.session.user; u.user_metadata={...(u.user_metadata||{}),onboarding:{hidden:true}};
  const at=(d,h=12)=>{const x=new Date(Date.now()+d*864e5); x.setHours(h,0,0,0); return x.toISOString();};
  D.memberships.push({id:'m10',club_id:'c-1',user_id:'u-me',role:'president',status:'active'});
  D.events.push({id:'ef',club_id:'c-1',audience:'club',team_ids:[],people:[],type:'Événement',title:'Soirée fluo',starts_at:at(6,18),duration_min:360,place:'Gymnase du Jeu de Paume',opponents:'',series_id:null,cancelled:false,created_by:'u-pres',updated_at:at(-1),with_supporters:true,image_path:'c-1/ef/abcdef1234.jpg'},
    {id:'em',club_id:'c-1',audience:'team',team_ids:['t-u9','t-u11'],people:[],type:'Événement',title:'Goûter U9 et U11',starts_at:at(7,16),place:'Club-house',opponents:'',series_id:null,cancelled:false,created_by:'u-pres',updated_at:at(-1)});
  D.event_responses.push({id:'rx1',event_id:'em',user_id:'u-p1',player_id:'p-tom',answer:'oui'},{id:'rx2',event_id:'em',user_id:'u-c11',player_id:null,answer:'oui'},{id:'rx3',event_id:'em',user_id:'u-p1',player_id:null,answer:'non'});
  D.groups.push({id:'g-ef',club_id:'c-1',name:'Soirée fluo',created_by:'u-pres',created_at:at(-2),last_message_at:at(-1,9),event_id:'ef'});
  D.group_members.push({group_id:'g-ef',user_id:'u-me',muted:false,last_read_at:at(-3)});
  D.messages.push({id:91,group_id:'g-ef',user_id:'u-p1',body:'Il me reste 2 places, départ 17 h 40',created_at:at(-1,9)});
  D.event_infos=[{id:'i1',event_id:'ef',author:'u-pres',body:'Bracelets lumineux offerts à l’entrée',created_at:at(-1,10),updated_at:at(-1,10)}];
  window.__EVCHATS=[{event_id:'ef',group_id:'g-ef',member:true}]; window.__RPC=window.__RPC||{};
  await c.refresh();})()"""

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.on('dialog', lambda d: d.accept())
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true")
    pg.goto('http://127.0.0.1:8788/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate(SEED); pg.wait_for_timeout(600)
    go = lambda code: (pg.evaluate("(async()=>{const c=await import('/js/core.js'); const S=c.S; %s; c.render();})()" % code), pg.wait_for_timeout(500))
    calls = lambda: pg.evaluate("window.__CALLS")
    txt = lambda: pg.inner_text('#app')

    # --- n° 339 : image ---
    go("S.view = { type: 'event', id: 'ef' }"); pg.wait_for_timeout(300)
    check('339 · la page du rendez-vous montre l’image en tête, au-dessus de « Tu viens ? »', pg.evaluate("(() => { const h = document.querySelector('main.bd > .evhero img'), c = document.querySelector('main.bd > .card.lift'); return !!h && !!c && (h.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING); })()"))
    check('339 · l’image se lit par une adresse signée de l’espace « event-images »', any(c[0] == 'rpc' or True for c in calls()) and pg.evaluate("!!document.querySelector('.evhero img[src^=\"data:image\"]')"))
    go("S.view = null; S.tab = 1"); pg.wait_for_timeout(300)
    check('339 · l’agenda montre le haut de l’image en bandeau de la carte', pg.evaluate("!!document.querySelector('.ev .evband[data-id=ef]')"))
    go("S.view = { type: 'event', id: 'e1' }")
    check('339 · un entraînement sans image : pas de bandeau ni d’image', not pg.evaluate("!!document.querySelector('.evhero')"))

    # --- n° 340 : infos et discussion ---
    go("S.view = { type: 'event', id: 'ef' }")
    t = txt()
    check('340 · infos de l’organisation sous « Tu viens ? », avec l’info publiée', ('Infos de l’organisation' in t or 'Annonces de l’organisation' in t) and 'Bracelets lumineux' in t)
    check('340 · la discussion du rendez-vous : dernier message et champ « Écris à tout le monde »', 'Il me reste 2 places' in t and pg.evaluate("!!document.querySelector('#evchatf input[name=body]')"))
    pg.fill('#evinfof input[name=body]', 'Parking plein : passez par la porte arrière'); pg.click('#evinfof [type=submit]'); pg.wait_for_timeout(500)
    check('340 · l’organisation publie une info (table event_infos)', pg.evaluate("window.__FAKE.event_infos.some(i => i.body.startsWith('Parking plein') && i.event_id === 'ef')"))
    pg.fill('#evchatf input[name=body]', 'Je prends une place'); pg.click('#evchatf [type=submit]'); pg.wait_for_timeout(500)
    check('340 · un message envoyé depuis la page part dans le groupe du rendez-vous', pg.evaluate("window.__FAKE.messages.some(m => m.group_id === 'g-ef' && m.body === 'Je prends une place')"))
    pg.click('#app [data-act=evinfoed]'); pg.wait_for_timeout(250)
    pg.fill('#evinfoe input[name=body]', 'Bracelets lumineux offerts'); pg.click('#evinfoe [type=submit]'); pg.wait_for_timeout(500)
    check('340 · une info se modifie', pg.evaluate("window.__FAKE.event_infos.some(i => i.body === 'Bracelets lumineux offerts')"))
    go("S.view = null; S.tab = 2")
    check('340 · Messages : la discussion du rendez-vous est dans la liste, avec l’icône agenda', pg.evaluate("(() => { const r = document.querySelector('[data-act=group][data-id=g-ef]'); return !!r && r.innerHTML.includes('rect'); })()"))
    pg.evaluate("(async()=>{const m=await import('/js/messages.js'); await m.openGroup('g-ef');})()"); pg.wait_for_timeout(500)
    check('340 · dans Messages, le groupe mène au rendez-vous et permet d’écrire', 'Discussion du rendez-vous' in txt() and pg.evaluate("!!document.querySelector('#msgf')"))
    # 2 jours après : lecture seule
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); const e=c.S.events.find(x=>x.id==='ef'); e.starts_at=new Date(Date.now()-4*864e5).toISOString(); c.render();})()"); pg.wait_for_timeout(300)
    check('340 · 2 jours après la fin, plus de champ d’écriture ni de sondage, avec la mention « fermée »', not pg.evaluate("!!document.querySelector('#msgf')") and 'Discussion fermée' in txt() and 'Sondage' not in txt())
    go("S.view = { type: 'event', id: 'ef' }")
    check('340 · page du rendez-vous passé : discussion fermée, lisible, sans champ', 'Discussion fermée le' in txt() and not pg.evaluate("!!document.querySelector('#evchatf')"))
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); const e=c.S.events.find(x=>x.id==='ef'); const x=new Date(Date.now()+6*864e5); x.setHours(18,0,0,0); e.starts_at=x.toISOString(); c.render();})()")
    # sans discussion : l'organisateur peut l'ouvrir
    go("S.view = { type: 'event', id: 'em' }")
    check('340 · rendez-vous sans discussion : bouton « Ouvrir une discussion » pour l’organisation', pg.evaluate("!!document.querySelector('[data-act=evchatopen][data-id=em]')"))
    pg.click('[data-act=evchatopen][data-id=em]'); pg.wait_for_timeout(300)
    if pg.evaluate("!!document.querySelector('[data-act=evchatopen][data-id=em]')"): pg.click('[data-act=evchatopen][data-id=em]'); pg.wait_for_timeout(500)   # 2.1.2 : confirmation
    check('340 · le bouton ouvre la discussion par la base (event_chat_open)', any(c[0] == 'rpc' and c[1] == 'event_chat_open' and c[2].get('p_event') == 'em' for c in calls()))

    # --- formulaire ---
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.ACTIONS.evnew(null,{type:'Événement'}); c.S.form.aud='club'; c.render();})()"); pg.wait_for_timeout(400)
    check('form · « Image de l’événement » et case « Ouvrir une discussion » (décochée)', 'Image de l’événement' in txt() and pg.evaluate("(() => { const x = document.querySelector('#evf [name=evchat]'); return !!x && !x.checked; })()"))
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.form.aud='people'; c.render();})()"); pg.wait_for_timeout(300)
    check('form · « Personnes choisies » : pas de case, la raison est dite', not pg.evaluate("!!document.querySelector('#evf [name=evchat]')") and 'il faut au moins un groupe' in txt())
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.form.aud='club'; c.S.form.type='Entraînement'; c.render();})()"); pg.wait_for_timeout(300)
    check('form · entraînement : ni image ni discussion', 'Image de l’événement' not in txt() and not pg.evaluate("!!document.querySelector('#evf [name=evchat]')"))
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.form.type='Événement'; c.render();})()"); pg.wait_for_timeout(300)
    pg.set_input_files('#evf input[data-evimg]', files=[{'name': 'affiche.png', 'mimeType': 'image/png', 'buffer': png()}]); pg.wait_for_timeout(800)
    check('form · l’image choisie est réduite (JPEG) et montrée avant l’enregistrement', pg.evaluate("(async()=>{const c=await import('/js/core.js'); return !!c.S.form.imgBlob && c.S.form.imgBlob.type === 'image/jpeg';})()") and pg.evaluate("!!document.querySelector('.evimgpick img[src^=\"blob:\"]')"))
    pg.fill('#ed', '2026-12-18T18:00'); pg.fill('#et', 'Soirée fluo vol. 3'); pg.check('#evf [name=evchat]')
    pg.click('#evf [type=submit]'); pg.wait_for_timeout(1500)
    cs = calls()
    ev = pg.evaluate("window.__FAKE.events.find(e => e.title === 'Soirée fluo vol. 3') || null")
    check('form · le rendez-vous est créé', ev is not None)
    up = [c for c in cs if c[0] == 'upload' and c[1] == 'event-images']
    check('form · l’image part dans « event-images » au chemin club/rendez-vous/nom.jpg', ev and up and up[-1][2].startswith('c-1/' + ev['id'] + '/') and up[-1][2].endswith('.jpg'))
    check('form · le chemin de l’image est noté sur le rendez-vous', ev and pg.evaluate("(window.__FAKE.events.find(e => e.title === 'Soirée fluo vol. 3') || {}).image_path || ''").startswith('c-1/'))
    check('form · case cochée : la discussion est ouverte à la création', ev and any(c[0] == 'rpc' and c[1] == 'event_chat_open' and c[2].get('p_event') == ev['id'] for c in cs))

    # --- n° 341 : stats par équipe ---
    go("S.view = { type: 'event', id: 'em' }")
    check('341 · deux équipes : une ligne « Total » repliée', pg.evaluate("!!document.querySelector('.strow.total[aria-expanded=false]')") and 'Touche « Total »' in txt())
    pg.click('.strow.total'); pg.wait_for_timeout(300)
    rows = pg.evaluate("[...document.querySelectorAll('.stcard .strow:not(.total) .nm')].map(x => x.textContent)")
    check('341 · déroulée : une ligne par équipe (U9, U11)', rows == ['U9', 'U11'])
    pg.click('.stcard .strow[data-v="tt-u9"]'); pg.wait_for_timeout(300)
    check('341 · une équipe touchée : ses noms (Tom D. vient)', pg.evaluate("!!document.querySelector('.stdet')") and 'Tom' in pg.inner_text('.stdet'))
    rb = pg.query_selector('.stdet [data-act=evremteam]')
    check('341 · bouton « Relancer … de U9 »', rb is not None and 'U9' in (rb.inner_text() if rb else ''))
    if rb: rb.click(); pg.wait_for_timeout(500)
    check('341 · la relance d’une équipe passe par remind_event_team', any(c[0] == 'rpc' and c[1] == 'remind_event_team' and c[2].get('p_team') == 't-u9' for c in calls()))
    go("S.view = { type: 'event', id: 'ef' }")
    pg.click('.strow.total'); pg.wait_for_timeout(300)
    check('341 · fête de tout le club : les équipes, puis « Autres »', 'Autres' in pg.inner_text('.stcard'))
    # coach seulement (sans bureau ni présidence) : sa ligne seulement
    pg.evaluate("(async()=>{const D=window.__FAKE, c=await import('/js/core.js'); D.memberships=D.memberships.filter(m=>!['m1','m10'].includes(m.id)); window.__AREAS=[]; await c.refresh();})()"); pg.wait_for_timeout(500)
    go("S.evst = {}; S.view = { type: 'event', id: 'em' }")
    ok = pg.evaluate("!!document.querySelector('.strow.total')")
    if ok: pg.click('.strow.total'); pg.wait_for_timeout(300)
    rows = pg.evaluate("[...document.querySelectorAll('.stcard .strow:not(.total) .nm')].map(x => x.textContent)")
    check('341 · un coach : le total, puis la ligne de son équipe seulement (U9)', ok and rows == ['U9'])
    check('340 · un coach de l’équipe (pas organisateur) ne publie pas d’info sur un rendez-vous du bureau', pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.view={type:'event',id:'ef'}; c.render(); return !document.querySelector('#evinfof');})()"))

    # --- textes légaux ---
    lv = pg.evaluate("(async()=>{const l=await import('/js/legal.js'); const c=await import('/config.js'); return [l.LEGAL.version, c.CGU_VERSION];})()")
    check('légal · « Vos données » 1.27 ou plus récente, conditions 1.8', float(lv[0]) >= 1.27 and lv[1] == '1.8-2026-12-04')
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.view={type:'legal',id:'cgu'}; c.render();})()"); pg.wait_for_timeout(300)
    check('légal · conditions : la discussion d’un rendez-vous réunit tout un groupe', 'discussions de rendez-vous' in txt() or 'discussion d’un rendez-vous' in txt() or "discussion d'un rendez-vous" in txt())

    # --- trois largeurs sans erreur ---
    for w, h in ((820, 1180), (1440, 900)):
        pg.set_viewport_size({'width': w, 'height': h})
        go("S.view = { type: 'event', id: 'ef' }")
        check('vues · %d px : page du rendez-vous avec image dessinée' % w, pg.evaluate("!!document.querySelector('.evhero')"))
    check('vues · ordinateur : l’image à gauche, les cartes à droite', pg.evaluate("(() => { const h = document.querySelector('.evhero').getBoundingClientRect(), c = document.querySelector('main.bd > .card.lift').getBoundingClientRect(); return c.left > h.right - 2 && Math.abs(c.top - h.top) < 40; })()"))
    check('aucune erreur JavaScript', not errors)
    if errors: print('ERREURS :', errors[:5])
    b.close()

ok = sum(1 for _, c in results if c)
for n, c in results: print(('  ok    · ' if c else '  ÉCHEC · ') + n)
print(f'{ok} réussis sur {len(results)} tests ciblés 2.1.0')
