#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.9.21 · n° 373 : football sans Carnet du coach (fiche, catégories, « terrain », renforts avec avertissement, vitrine).
Usage : python3 tests/maj_2_9_21.py [dossier de captures]. Données inventées uniquement."""
import http.server, os, sys, threading, functools, json, re
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8821), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))
URL = 'http://127.0.0.1:8821/index.html'
def ctxpage(b, size, session=True):
    ctx = b.new_context(viewport=size, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not re.search('Failed to load resource|panne', m.text) else None)
    init = "navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true; try{localStorage.setItem('pc_theme','clair')}catch(e){}"
    if not session: init += " window.__NOSESSION = true;"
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

FOOT = """const D=window.__FAKE; const f=(await import('/js/v517.js')); Object.assign(D.clubs.find(c=>c.id==='c-1'),{name:'Foot Testville',sport:'Football',federation:'FFF'}); window.__FOOT=1; """
ROLE = lambda r, t='null': f"D.memberships.find(m=>m.id==='m1').role='{r}'; D.memberships.find(m=>m.id==='m1').team_id={t}; "
def openp(b, size, code=''):
    pg = ctxpage(b, size); pg.goto(URL); pg.wait_for_selector('.tb', timeout=9000); J(pg, code + 'await refresh(); S.view=null; render(true);'); pg.wait_for_timeout(300); return pg
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = openp(b, SIZES[0][0], FOOT)
    r = J(pg, """const sp=await import('/js/sports.js'), im=await import('/js/equipes_import.js'), b1=await import('/js/b110.js'), f=sp.ficheSport('Football');
      const T=(l,s)=>l.map(x=>im.teamCategory(x,s));
      return {cats:f.cats, postes:f.postes.length, mod:f.modules, ph:sp.sportsEnPhrase(), ball:(await import('/js/ui.js')).ballSrc('Football'), fed:b1.fedOf('FFF'), hb:b1.fedOf('FFHB'), bb:b1.fedOf('FFBB'),
       foot:T(['U6','U7 mixte','U8','U9','U10 A','U12','moins de 14 ans','U17 F','U19','U20','Seniors 2','Vétérans','Loisirs'],'Football'), basket:T(['U7','U17','U20','U13 F','Seniors'],'Basket-ball'), hand:T(['U7','U17','Baby hand'],'Handball'),
       fix:[im.catFix('U7 (baby)','Football'),im.catFix('M17','Football'),im.catFix('Masters','Football'),im.catFix('U12','Football'),im.catFix('U17','Volley-ball')],
       mots:[sp.enLieu('Gymnases du club, le gymnase','Football'),sp.enLieu('Gymnases du club','Handball'),sp.enLieu('Gymnase','')]}""")
    check('373 · catégories de la FFF et postes', r['cats'] == ['U7','U9','U10','U11','U12','U13','U14','U15','U16','U17','U18','U19','Seniors','Vétérans','Loisirs'] and r['postes'] == 8 and not r['mod']['carnet'] and not r['mod']['classement'])
    check('373 · sport ouvert, ballon, fédération ; les autres reconnues comme avant', 'handball et football' in r['ph'] and r['ball'] == 'img/ballon-foot.svg' and r['fed'] == 'FFF' and r['hb'] == 'FFHandball' and r['bb'] == 'FFBB')
    check('373 · import : U6 → U7, U8 → U9, U20 → U19, toutes les autres années gardées', r['foot'] == ['U7','U7','U9','U9','U10','U12','U14','U17','U19','U19','Seniors','Vétérans','Loisirs'])
    check('373 · import basket et hand : comme avant', r['basket'] == ['U7 (baby)','U18','U21','U13','Seniors'] and r['hand'] == ['U7','U18','Baby hand'])
    check('373 · catégorie d’un autre sport corrigée', r['fix'] == ['U7','U17','Vétérans','','M18'])
    check('373 · « terrain » au foot, « gymnase » ailleurs', r['mots'] == ['Terrains du club, le terrain','Gymnases du club','Gymnase'])
    for size, nm in SIZES:
        # coach : carte « Bientôt disponible »
        pg = openp(b, size, FOOT + ROLE('coach', "'t-u15'"))
        J(pg, "ACTIONS.tsopen(null,{id:'t-u9'}); render(true);"); pg.wait_for_timeout(200); pg.locator('[data-act=tsgo][data-tab=preparer]:visible').first.click(); pg.wait_for_selector('.soon'); pg.wait_for_timeout(200)
        t = txt(pg, 'main'); check(f'373 · {nm} · Carnet : « Bientôt disponible » pour le foot, « Je veux aider »', 'pas encore prêt pour le foot' in t and pg.locator('[data-act=chelpon]').count() == 1 and pg.locator('[data-act=cexos],[data-act=tactics]').count() == 0)
        shot(pg, f'carnet-{nm}')
        # renforts
        J(pg, """const rpc=c.sb.rpc.bind(c.sb); c.sb.rpc=(n,a)=>{ if(n==='reinforcement_candidates') return Promise.resolve({data:[{player_id:'pA',label:'Lou A.',team_name:'U13'},{player_id:'pB',label:'Max B.',team_name:'U10'}],error:null}); if(n==='reinforcements_of') return Promise.resolve({data:[],error:null}); if(n==='reinforcement_checks') return Promise.resolve({data:[{player_id:'pB',why:'ecart'}],error:null}); return rpc(n,a); };
          S.rfl={}; const v=await import('/js/v52.js'); v.teamExtra('t-u15'); await new Promise(r=>setTimeout(r,300)); const d=document.createElement('main'); d.className='bd'; d.id='zr'; d.innerHTML=v.teamExtra('t-u15'); document.querySelector('main').replaceWith(d);""")
        a = pg.is_visible('.rfwarn'); pg.select_option('#rfp', 'pB'); c = pg.is_visible('.rfwarn'); w = pg.inner_text('.rfwarn'); dis = pg.is_disabled('#rff [type=submit]')
        pg.select_option('#rfp', 'pA'); hid = not pg.is_visible('.rfwarn'); ph = txt(pg, '#zr'); pg.select_option('#rfp', 'pB'); shot(pg, f'renfort-{nm}')
        check(f'373 · {nm} · renfort : averti seulement pour l’écart, jamais bloqué', not a and c and 'Plus de deux ans' in w and 'règlement de ton district' in w and not dis and hid and 'jamais l' in ph)
        # président : aucun « gymnase » écrit par l'application
        pg = openp(b, size, FOOT + ROLE('president'))
        J(pg, "for(const e of S.events) e.place=(e.place||'').replace(/gymnase/gi,'Stade'); if(Array.isArray(S.gyms)) S.gyms.forEach(g=>{g.name='Stade A'}); for(const e of window.__FAKE.events) e.place=(e.place||'').replace(/gymnase/gi,'Stade');")
        bad = []; seen = []
        for scr in ["S.view=null; S.tab=0", "S.view=null; S.tab=1", "S.view=null; S.tab=3", "S.view=null; S.tab=4", "ACTIONS.faq?ACTIONS.faq(null,{}):(S.view={type:'faq'})", "S.view={type:'obfiche',id:'K13',faq:1}", "S.view={type:'obfiche',id:'CR1',faq:1}", "S.view={type:'timport'}", "S.view={type:'cimport'}"] + [f"S.casq='president'; S.view={{type:'espace'}}; S.ptab='{k}'" for k in ['ensemble','demandes','bureau','equipes','effectif','reglages','vitrine']]:
            J(pg, f"try{{ {scr}; render(true); }}catch(e){{}}"); pg.wait_for_timeout(250)
            m = re.findall(r'.{0,30}gymnase.{0,20}', re.sub('Gymnase (Inventé|fermé samedi)', '', txt(pg)), re.I)
            seen.append(txt(pg)[:4000])
            if m: bad.append((scr, m[:3]))
        if bad: print(nm, bad)
        check(f'373 · {nm} · aucun « gymnase » écrit par l’application ; « Terrains du club » dans Réglages', not bad and any('Terrains du club' in x for x in seen))
        # vitrine
        D2 = json.loads(json.dumps(DATA)); D2['club'].update(name='FC Inventé', sport='Football'); D2['gyms'] = [{'name': 'Stade du Parc', 'address': '1 rue du Parc'}, {'name': 'Gymnase Moulin', 'address': ''}]
        for s in D2['slots']: s['gym'] = 'Stade du Parc'
        for m in D2['matches']: m['gym'] = 'Stade du Parc'
        pg = ctxpage(b, size); pg.context.unroute('https://cdn.jsdelivr.net/npm/@supabase/**'); pg.context.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=VFAKE.replace(json.dumps(DATA), json.dumps(D2))))
        pg.goto('http://127.0.0.1:8821/vitrine.html?c=bc-tilleuls-91'); pg.wait_for_selector('.vhd'); t = txt(pg, '#vit')
        check(f'373 · {nm} · vitrine : « Nos terrains » ; le nom écrit par le club ne change pas', 'Nos terrains' in t and 'terrains' in t.lower() and 'Gymnase Moulin' in t and 'Nos gymnases' not in t and 'football' in t.lower())
        shot(pg, f'vitrine-{nm}')
    # création d'un club et recherche
    pg = openp(b, SIZES[0][0]); J(pg, "S.onb='create'; render(true);"); pg.wait_for_timeout(200)
    check('373 · Football au choix à la création d’un club', 'Football' in pg.inner_text('#cs'))
    pg = openp(b, SIZES[0][0], ROLE('president').replace('D.', 'window.__FAKE.')); J(pg, "S.view=null; S.tab=4; render(true);"); pg.wait_for_timeout(300)
    check('373 · basket : le mot « gymnase » reste', J(pg, "return c.G('Gymnases du club')") == 'Gymnases du club')
    b.close()
for n, ok in results: print(('OK    ' if ok else 'ÉCHEC ') + n)
print('Erreurs console :', errors[:6])
print(f"{sum(o for _, o in results)}/{len(results)} réussis"); sys.exit(0 if all(o for _, o in results) and not errors else 1)
