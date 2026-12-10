#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.9.13 (point « Légal » du 10 décembre 2026).
N° 361 : case d'accord pour l'affiche d'un rendez-vous rendu public. N° 362 : « Vos données » 1.35.
N° 363 : « Document interne du club · données personnelles · ne pas diffuser » sur les PDF avec des noms.
Usage : python3 tests/maj_2_9_13.py (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, threading, functools, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8813), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

SEED = """(async()=>{const D=window.__FAKE, c=await import('/js/core.js'); const u=c.S.session.user; u.user_metadata={...(u.user_metadata||{}),onboarding:{hidden:true}};
  const at=(d,h=12)=>{const x=new Date(Date.now()+d*864e5); x.setHours(h,0,0,0); return x.toISOString();};
  D.memberships.push({id:'m10',club_id:'c-1',user_id:'u-me',role:'president',status:'active'});
  D.events.push({id:'ef',club_id:'c-1',audience:'club',team_ids:[],people:[],type:'Événement',title:'Fête de Noël',starts_at:at(6,19),duration_min:240,place:'Club-house',opponents:'',series_id:null,cancelled:false,created_by:'u-me',updated_at:at(-1),image_path:'c-1/ef/affiche01.jpg',is_public:false});
  D.events.push({id:'eg',club_id:'c-1',audience:'club',team_ids:[],people:[],type:'Événement',title:'Galette',starts_at:at(8,15),duration_min:120,place:'Club-house',opponents:'',series_id:null,cancelled:false,created_by:'u-me',updated_at:at(-1),image_path:'c-1/eg/affiche02.jpg',is_public:true,public_consent_image:'c-1/eg/affiche02.jpg'});
  D.events.push({id:'em',club_id:'c-1',audience:'club',team_ids:[],people:[],type:'Match',title:'Match sans affiche',starts_at:at(4,15),duration_min:120,place:'Salle',opponents:'Val Vert',series_id:null,cancelled:false,created_by:'u-me',updated_at:at(-1),is_public:false});
  window.__VITIN={club:{id:'c-1',name:'BC Testville',sport:'Basket-ball',color1:'#C2410C'},slug:'bc-testville',enabled:true,content:{},layout:{},teams:[],slots:[],counts:{},gyms:[],matches:[],team_matches:[],events:[]};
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
    pg.goto('http://127.0.0.1:8813/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate(SEED); pg.wait_for_timeout(600)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.view={type:'club'}; c.S.tab=4; c.render();})()"); pg.wait_for_timeout(400)
    txt = lambda: pg.inner_text('#app')
    edit = lambda eid: (pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.form=null; c.ACTIONS.evedit(null,{id:'%s'}); c.render();})()" % eid), pg.wait_for_timeout(500))
    upd = lambda: [x for x in pg.evaluate("window.__CALLS") if x[0] == 'events' and x[1] == 'update' and 'is_public' in (x[2] or {})]
    has = lambda sel: pg.evaluate("!!document.querySelector('%s')" % sel)

    # --- n° 361 : case d'accord ---
    edit('ef')
    check('361 · avec une affiche : case d’accord, jamais cochée d’office', has('#evf [name=evconsent]') and not pg.evaluate("document.querySelector('#evf [name=evconsent]').checked"))
    check('361 · texte de la case', 'Aucun enfant n’est reconnaissable sur l’affiche, ou ses parents sont d’accord' in txt())
    pg.check('#evf [name=evpublic]'); pg.click('#evf [type=submit]'); pg.wait_for_timeout(1200)
    u = upd()
    check('361 · « Rendre public » sans l’accord : pas publié (is_public = false), message clair',
          len(u) == 1 and u[0][2]['is_public'] is False and 'public_consent_image' not in u[0][2])
    check('361 · le rendez-vous reste hors de la vitrine', not pg.evaluate("(async()=>{const c=await import('/js/core.js'); return c.S.events.find(e=>e.id==='ef').is_public;})()"))
    edit('ef')
    pg.check('#evf [name=evpublic]'); pg.check('#evf [name=evconsent]'); pg.click('#evf [type=submit]'); pg.wait_for_timeout(1200)
    u = upd()
    check('361 · avec l’accord : publié, accord donné pour cette affiche', len(u) == 2 and u[-1][2]['is_public'] is True and u[-1][2].get('public_consent_image') == 'c-1/ef/affiche01.jpg')
    edit('eg')
    check('361 · accord déjà donné pour l’affiche en place : case cochée', has('#evf [name=evconsent]') and pg.evaluate("document.querySelector('#evf [name=evconsent]').checked"))
    n = len(upd()); pg.fill('#et', 'Galette des rois'); pg.click('#evf [type=submit]'); pg.wait_for_timeout(1200)
    check('361 · enregistrer sans rien changer à la publication : aucun envoi', len(upd()) == n)
    edit('eg')
    pg.uncheck('#evf [name=evconsent]'); pg.click('#evf [type=submit]'); pg.wait_for_timeout(1200)
    u = upd()
    check('361 · accord décoché : retiré de la vitrine', len(u) == n + 1 and u[-1][2]['is_public'] is False)
    edit('em')
    check('361 · sans affiche : pas de case d’accord', has('#evf [name=evpublic]') and not has('#evf [name=evconsent]'))
    pg.check('#evf [name=evpublic]'); pg.click('#evf [type=submit]'); pg.wait_for_timeout(1200)
    u = upd()
    check('361 · sans affiche : publié sans accord', u[-1][2]['is_public'] is True and 'public_consent_image' not in u[-1][2])
    ctx.close()

    # --- n° 362 et 363 : textes et documents ---
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto('http://127.0.0.1:8813/index.html'); pg.wait_for_timeout(1500)
    r = pg.evaluate("""(async()=>{const l=await import('/js/legal.js'), d=await import('/js/docframe.js'), cf=await import('/config.js');
      const s=JSON.stringify(l);
      const a=d.docPage({club:{name:'BC Test'},title:'Présences',body:'<p>x</p>',confidential:true}), b=d.docPage({club:{name:'BC Test'},title:'Séance',body:'<p>x</p>'});
      return {v:l.LEGAL.version, ver:cf.VERSION, a, b};})()""")
    pol = pg.evaluate("(async()=>{const l=await import('/js/legal.js'); return Object.values(l).filter(x=>typeof x==='string').join(' ') + ' ' + JSON.stringify(l);})()")
    src = open(os.path.join(ROOT, 'js', 'legal.js'), encoding='utf-8').read()
    check('362 · « Vos données » 1.35', r['v'] == '1.35')
    check('362 · alerte de date de naissance décrite (qui, quoi, 1 an)', 'Date de naissance d\'un mineur.' in src and 'l\'ancienne et la nouvelle date' in src and 'Cette trace est gardée 1 an' in src)
    check('362 · « annonces de l’organisation » (plus « infos »)', 'infos de l\'organisation' not in src and 'annonces de l\'organisation' in src)
    check('361 · l’accord pour l’affiche est dans « Vos données »', 'coche qu\'aucun enfant n\'y est reconnaissable' in src)
    check('363 · PDF avec des noms : la mention en pied de page', 'Document interne du club · données personnelles · ne pas diffuser' in r['a'])
    check('363 · document sans nom (séance) : pas de mention', 'ne pas diffuser' not in r['b'])
    coach = open(os.path.join(ROOT, 'js', 'coach.js'), encoding='utf-8').read(); b260 = open(os.path.join(ROOT, 'js', 'b260.js'), encoding='utf-8').read()
    check('363 · feuille de présences et bilan des comptes marqués', "tag: 'Feuille de présences', prefix: 'PR', landscape: evs.length > 10, confidential: true" in coach and "tag: 'Bilan des comptes', ref: docRef('BI', cname), confidential: true" in b260)
    check('version 2.9.13 (config, sw, version.json)', r['ver'] == 'bêta 2.9.13' and "pc-beta-2.9.13" in open(os.path.join(ROOT, 'sw.js')).read() and '2.9.13' in open(os.path.join(ROOT, 'version.json')).read())
    ctx.close()

    check('aucune erreur JavaScript', not errors)
    if errors: print('ERREURS :', errors[:5])
    b.close()
srv.shutdown()
ok = sum(1 for _, c in results if c)
for n, c in results: print(('  ok    · ' if c else '  ÉCHEC · ') + n)
print(f'{ok} réussis sur {len(results)} tests ciblés 2.9.13')
