#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.1.2 (n° 342) :
fermer et rouvrir la discussion d'un rendez-vous (page et « Modifier »), confirmation avant d'ouvrir, « Annonces de l'organisation ».
Usage : python3 tests/maj_2_1_2.py (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8797), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

SEED = """(async()=>{const D=window.__FAKE, c=await import('/js/core.js'); const u=c.S.session.user; u.user_metadata={...(u.user_metadata||{}),onboarding:{hidden:true}};
  const at=(d,h=12)=>{const x=new Date(Date.now()+d*864e5); x.setHours(h,0,0,0); return x.toISOString();};
  D.memberships.push({id:'m10',club_id:'c-1',user_id:'u-me',role:'president',status:'active'});
  D.events.push({id:'ef',club_id:'c-1',audience:'club',team_ids:[],people:[],type:'Événement',title:'Fête de Noël',starts_at:at(6,18),duration_min:300,place:'Gymnase',opponents:'',series_id:null,cancelled:false,created_by:'u-me',updated_at:at(-1),with_supporters:true},
    {id:'em',club_id:'c-1',audience:'club',team_ids:[],people:[],type:'Événement',title:'Assemblée générale',starts_at:at(9,19),place:'Club-house',opponents:'',series_id:null,cancelled:false,created_by:'u-me',updated_at:at(-1)});
  D.groups.push({id:'g-ef',club_id:'c-1',name:'Fête de Noël',created_by:'u-me',created_at:at(-1),last_message_at:at(-1,9),event_id:'ef',closed_at:null});
  D.group_members.push({group_id:'g-ef',user_id:'u-me',muted:false,last_read_at:at(-3)});
  D.messages.push({id:92,group_id:'g-ef',user_id:'u-me',body:'Venez déguisés !',created_at:at(-1,9)});
  D.event_infos=[];
  window.__EVCHATS=[{event_id:'ef',group_id:'g-ef',member:true,closed:false}];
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
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true")
    pg.goto('http://127.0.0.1:8797/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate(SEED); pg.wait_for_timeout(600)
    go = lambda code: (pg.evaluate("(async()=>{const c=await import('/js/core.js'); const S=c.S; %s; c.render();})()" % code), pg.wait_for_timeout(500))
    rpc = lambda n, eid: [c for c in pg.evaluate("window.__CALLS") if c[0] == 'rpc' and c[1] == n and (c[2] or {}).get('p_event') == eid]
    txt = lambda: pg.inner_text('#app')
    close = lambda closed: pg.evaluate("(async()=>{const c=await import('/js/core.js'); window.__EVCHATS[0].closed=%s; window.__FAKE.groups.find(g=>g.id==='g-ef').closed_at=%s; await c.refresh(); c.render();})()" % ('true' if closed else 'false', 'new Date().toISOString()' if closed else 'null'))

    # --- page du rendez-vous : discussion ouverte, l'organisation peut la fermer (avec confirmation) ---
    go("S.view = { type: 'event', id: 'ef' }")
    check('342 · « Annonces de l’organisation » remplace « Infos de l’organisation »', 'Annonces de l’organisation' in txt() and 'Infos de l’organisation' not in txt())
    check('342 · discussion ouverte : bouton « Fermer la discussion » pour l’organisation', pg.evaluate("!!document.querySelector('[data-act=evchatclose][data-id=ef]')"))
    pg.click('[data-act=evchatclose][data-id=ef]'); pg.wait_for_timeout(300)
    check('342 · premier toucher : on demande de confirmer, rien n’est fermé', 'Confirmer : fermer la discussion' in txt() and not rpc('event_chat_close', 'ef'))
    pg.click('[data-act=evchatclose][data-id=ef]'); pg.wait_for_timeout(500)
    check('342 · second toucher : la discussion est fermée par la base (event_chat_close)', len(rpc('event_chat_close', 'ef')) == 1)

    # --- fermée : lecture seule, partout ---
    close(True); go("S.view = { type: 'event', id: 'ef' }")
    check('342 · fermée : « fermée par l’organisation », messages lisibles, plus de champ', 'fermée par l’organisation' in txt() and 'Venez déguisés' in txt() and not pg.evaluate("!!document.querySelector('#evchatf')"))
    check('342 · fermée : les annonces restent possibles', pg.evaluate("!!document.querySelector('#evinfof')"))
    check('342 · fermée : bouton « Rouvrir la discussion »', pg.evaluate("!!document.querySelector('[data-act=evchatopen][data-id=ef]')") and 'Rouvrir la discussion' in txt())
    go("S.view = { type: 'group', id: 'g-ef' }"); pg.wait_for_timeout(400)
    check('342 · dans Messages aussi : note « fermée par l’organisation », ni champ ni sondage', 'fermée par l’organisation' in txt() and not pg.evaluate("!!document.querySelector('#msgf')") and 'Sondage' not in txt())

    # --- « Modifier » : la case suit l'état ; la cocher rouvre ---
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.ACTIONS.evedit(null,{id:'ef'}); c.render();})()"); pg.wait_for_timeout(400)
    check('342 · Modifier (discussion fermée) : case « Discussion ouverte » visible et décochée', pg.evaluate("(() => { const x = document.querySelector('#evf [name=evchat]'); return !!x && !x.checked; })()") and 'Discussion ouverte' in txt())
    pg.check('#evf [name=evchat]'); pg.click('#evf [type=submit]'); pg.wait_for_timeout(1200)
    check('342 · cocher puis enregistrer rouvre la discussion (event_chat_open)', len(rpc('event_chat_open', 'ef')) == 1)

    # --- « Modifier » : décocher ferme ---
    close(False)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.ACTIONS.evedit(null,{id:'ef'}); c.render();})()"); pg.wait_for_timeout(400)
    check('342 · Modifier (discussion ouverte) : la case reste visible et cochée', pg.evaluate("(() => { const x = document.querySelector('#evf [name=evchat]'); return !!x && x.checked; })()"))
    pg.uncheck('#evf [name=evchat]'); pg.click('#evf [type=submit]'); pg.wait_for_timeout(1200)
    check('342 · décocher puis enregistrer ferme la discussion', len(rpc('event_chat_close', 'ef')) == 2)
    n_close = len(rpc('event_chat_close', 'ef'))
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.ACTIONS.evedit(null,{id:'ef'}); c.render();})()"); pg.wait_for_timeout(400)
    pg.fill('#et', 'Fête de Noël du club'); pg.click('#evf [type=submit]'); pg.wait_for_timeout(1200)
    check('342 · enregistrer sans toucher la case ne change rien à la discussion', len(rpc('event_chat_close', 'ef')) == n_close and len(rpc('event_chat_open', 'ef')) == 1)

    # --- rendez-vous sans discussion : confirmation avant d'ouvrir ---
    go("S.view = { type: 'event', id: 'em' }")
    pg.click('[data-act=evchatopen][data-id=em]'); pg.wait_for_timeout(300)
    check('342 · « Ouvrir une discussion » : premier toucher = confirmation, rien n’est ouvert', 'Confirmer : ouvrir la discussion' in txt() and not rpc('event_chat_open', 'em'))
    pg.click('[data-act=evchatopen][data-id=em]'); pg.wait_for_timeout(500)
    check('342 · second toucher : la discussion s’ouvre', len(rpc('event_chat_open', 'em')) == 1)

    check('aucune erreur JavaScript', not errors)
    if errors: print('ERREURS :', errors[:5])
    b.close()

ok = sum(1 for _, c in results if c)
for n, c in results: print(('  ok    · ' if c else '  ÉCHEC · ') + n)
print(f'{ok} réussis sur {len(results)} tests ciblés 2.1.2')
