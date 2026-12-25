#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.9.22 · n° 379 : rugby sans Carnet du coach ; n° 380 : catégories liées au sport à l'import et à la création, étiquette de la tuile de l'appel.
Usage : python3 tests/maj_2_9_22.py [dossier de captures]. Données inventées uniquement."""
import http.server, os, sys, threading, functools, json, re
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8822), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))
URL = 'http://127.0.0.1:8822/index.html'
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

RUG = """const D=window.__FAKE; Object.assign(D.clubs.find(c=>c.id==='c-1'),{name:'Rugby Testville',sport:'Rugby',federation:'FFR'}); for(const t of D.teams){const m={'U9':'M10','U11':'M12','U13':'M14','U15':'M16'}[t.category]; if(m){t.category=m; t.name=t.name.replace(/U\\d+/,m);}} """
ROLE = lambda r, t='null': f"window.__FAKE.memberships.find(m=>m.id==='m1').role='{r}'; window.__FAKE.memberships.find(m=>m.id==='m1').team_id={t}; "
def openp(b, size, code=''):
    pg = ctxpage(b, size); pg.goto(URL); pg.wait_for_selector('.tb', timeout=9000); J(pg, code + 'await refresh(); S.view=null; render(true);'); pg.wait_for_timeout(300); return pg
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = openp(b, SIZES[0][0], RUG)
    r = J(pg, """const sp=await import('/js/sports.js'), im=await import('/js/equipes_import.js'), b1=await import('/js/b110.js'), f=sp.ficheSport('Rugby');
      const P=(s,c,g,ys)=>ys.map(y=>sp.placeAge(y+'-05-01',{category:c,gender:g,season:'2026-2027'},s).label);
      return {n:f.cats.length, postes:f.postes.length, mod:f.modules, ph:sp.sportsEnPhrase(), ball:(await import('/js/ui.js')).ballSrc('Rugby'), fed:b1.fedOf('FFR'), lieu:c.G('Gymnases du club'),
       lu:['M6','M14','M15F','M19','Baby rugby','Seniors 2'].map(x=>im.teamCategory(x,'Rugby')), g:['M15F','M14 M','U13F','M14'].map(im.teamGender),
       hint:[['U14','Basket-ball'],['U12','Handball'],['M13','Rugby'],['U14','Rugby'],['Vétérans','Rugby'],['Reines','Rugby'],['U13','Basket-ball']].map(([a,s])=>im.catHint(a,s)),
       m14:P('Rugby','M14','',[2015,2014,2013]), m15:P('Rugby','M15','Féminine',[2012]), m16:P('Rugby','M16','Masculine',[2013,2010]), u18:P('Basket-ball','U18','',[2009]), u13:P('Football','U13','',[2015,2014]), sen:P('Rugby','Seniors','',[2010]), nd:sp.placeAge(null,{category:'M14',season:'2026-2027'},'Rugby').label}""")
    check('379 · fiche du rugby : 12 catégories, 10 postes, sans Carnet ni classement', r['n'] == 12 and r['postes'] == 10 and not r['mod']['carnet'] and not r['mod']['classement'])
    check('379 · sport ouvert, ballon, FFR, « terrain »', 'football et rugby' in r['ph'] and r['ball'] == 'img/ballon-rugby.svg' and r['fed'] == 'FFR' and r['lieu'] == 'Terrains du club')
    check('379 · import : catégories de la FFR lues', r['lu'] == ['M6','M14','M15','M19','Baby rugby','Seniors'])
    check('380 · genre collé à la catégorie', r['g'] == ['Féminine','Masculine','Féminine',''])
    check('380 · catégorie proposée', r['hint'] == ['U15','U13','M14','M14','Loisirs','',''])
    check('380 · étiquettes : année, surclassé, catégorie d’un an, rien', r['m14'] == ['Surclassé M12','1re année','2e année'] and r['m15'] == ['3e année'] and r['m16'] == ['Surclassé M14','M19'] and r['u18'] == ['3e année'] and r['u13'] == ['U12','U13'] and r['sen'] == [''] and r['nd'] == '')
    for size, nm in SIZES:
        pg = openp(b, size, RUG + ROLE('coach', "'t-u15'"))
        J(pg, "ACTIONS.tsopen(null,{id:'t-u9'}); render(true);"); pg.wait_for_timeout(200); pg.locator('[data-act=tsgo][data-tab=preparer]:visible').first.click(); pg.wait_for_selector('.soon'); pg.wait_for_timeout(200)
        check(f'379 · {nm} · « Bientôt disponible » pour le rugby, « Je veux aider »', 'pas encore prêt pour le rugby' in txt(pg, 'main') and pg.locator('[data-act=chelpon]').count() == 1)
        shot(pg, f'carnet-{nm}')
        # renfort : rappel, jamais bloqué
        J(pg, """const rpc=c.sb.rpc.bind(c.sb); c.sb.rpc=(n,a)=>{ if(n==='reinforcement_candidates') return Promise.resolve({data:[{player_id:'pA',label:'Lou A.',team_name:'M16 B'},{player_id:'pB',label:'Max B.',team_name:'M14'}],error:null}); if(n==='reinforcements_of') return Promise.resolve({data:[],error:null}); if(n==='reinforcement_checks') return Promise.resolve({data:[{player_id:'pB',why:'plus_jeune'}],error:null}); return rpc(n,a); };
          S.rfl={}; const v=await import('/js/v52.js'); v.teamExtra('t-u15'); await new Promise(r=>setTimeout(r,300)); const d=document.createElement('main'); d.className='bd'; d.id='zr'; d.innerHTML=v.teamExtra('t-u15'); document.querySelector('main').replaceWith(d);""")
        a = pg.is_visible('.rfwarn'); pg.select_option('#rfp', 'pB'); w = pg.inner_text('.rfwarn')
        check(f'379 · {nm} · renfort plus jeune : rappel de la fédération, bouton actif', not a and 'accord de la fédération' in w and 'district' not in w and not pg.is_disabled('#rff [type=submit]'))
        shot(pg, f'renfort-{nm}')
        # tuile de l'appel
        pg = openp(b, size, RUG + ROLE('coach', "'t-u15'"))
        eid = J(pg, """const e=S.events.find(x=>c.evTeams(x).length===1&&x.type==='Entraînement'&&S.players.filter(p=>p.team_id===c.evTeams(x)[0]).length>=2), tid=c.evTeams(e)[0], t=S.teams.find(x=>x.id===tid); t.category='M14'; t.gender='';
          const ps=S.players.filter(p=>p.team_id===tid); const D=['2014-02-01','2013-02-01','2015-02-01','2012-02-01',null]; ps.forEach((p,i)=>{p.birth_date=D[i%5]}); while(S.players.filter(p=>p.team_id===tid).length<5){const i=S.players.filter(p=>p.team_id===tid).length; S.players.push({...ps[0],id:'zz'+i,first_name:'Maximilien',last_name:'Inventé'+i,birth_date:D[i]});}
          const a=await import('/js/agenda.js'); const d=document.createElement('main'); d.className='bd'; d.id='za'; d.innerHTML=a.appelPage(e.id,false); document.querySelector('main').replaceWith(d); return e.id;""")
        t = txt(pg, '#za')
        lap = pg.evaluate("""[...document.querySelectorAll('#za .tile9')].map(e=>{const c=e.querySelector('.tc'),i=e.querySelector('.ti'),b=e.querySelector('b'); if(!c) return 0; const C=c.getBoundingClientRect(),I=i.getBoundingClientRect(),B=b.getBoundingClientRect(),T=e.getBoundingClientRect(); return (C.left<I.right-1&&I.width>0||C.bottom>B.top+1||C.left<T.left||C.height>20)?1:0}).reduce((a,b)=>a+b,0)""")
        check(f'380 · {nm} · tuile : 1re année, 2e année, Surclassé M12, jamais M13', all(x in t for x in ['1re année','2e année','Surcl. M12' if nm == 'tel' else 'Surclassé M12']) and pg.locator('#za .tile9[aria-label*="Surclassé M12"]').count() == 1 and 'M13' not in t)
        check(f'380 · {nm} · étiquette sans chevauchement', lap == 0); 
        if lap: print(nm, 'chevauchements', lap)
        shot(pg, f'appel-{nm}')
        # import d'équipes
        pg = openp(b, size, RUG + ROLE('president'))
        J(pg, "ACTIONS.timport(); S.timp.text='M15F ; Mercredi 14 h\\nM13 ; Jeudi 18 h\\nReines ; M7\\nM19 M'; await ACTIONS.timpcheck();"); pg.wait_for_timeout(300)
        t = txt(pg, 'main'); check(f'380 · {nm} · import d’équipes : M13 refusé, M14 proposé', '« M13 » n’est pas une catégorie du rugby' in t and 'Mettre M14' in t)
        shot(pg, f'import-equipes-{nm}')
        n0 = pg.evaluate("window.__FAKE.teams.length"); pg.click('[data-act=timpok]'); pg.wait_for_timeout(300)
        blo = pg.evaluate("window.__FAKE.teams.length") == n0 and 'Choisis une catégorie du rugby' in txt(pg, 'body')
        while pg.locator('[data-act=timpfix]').count(): pg.locator('[data-act=timpfix]').first.click(); pg.wait_for_timeout(120)
        for i in range(pg.locator('select[data-k=category]').count()):
            s = pg.locator('select[data-k=category]').nth(i)
            if not s.input_value(): s.select_option('M10'); pg.wait_for_timeout(80)
        g = pg.evaluate("(async()=>{const {S}=await import('/js/core.js'); return S.timp.rows.map(r=>[r.category,r.gender])})()"); pg.click('[data-act=timpok]'); pg.wait_for_timeout(400)
        check(f'380 · {nm} · import d’équipes : bloqué, puis créé une fois choisi', blo and pg.evaluate("window.__FAKE.teams.length") > n0 and ['M15', 'Féminine'] in g)
        # import du club
        pg = openp(b, size, RUG + ROLE('president'))
        pg.evaluate("window.__MATCH = () => []"); J(pg, "ACTIONS.cimport();"); pg.wait_for_timeout(200)
        pg.set_input_files('#cif', {'name': 'club.csv', 'mimeType': 'text/csv', 'buffer': 'Équipe;Prénom;Nom;Date de naissance\nReines;Zoé;Inventée;02/03/2014\nM12;Léo;Inventé;02/03/2015\nM12;Tom;Inventé;02/03/2018\nM13;Max;Inventé;02/03/2014\n'.encode()}); pg.wait_for_timeout(700)
        clos = '1 âge à vérifier' in txt(pg, 'main'); pg.evaluate("document.querySelectorAll('main details').forEach(d=>d.open=true)")
        t = txt(pg, 'main'); n0 = pg.evaluate("window.__FAKE.teams.length")
        check(f'380 · {nm} · import du club : catégorie à choisir ou proposée, âge signalé', clos and 'Catégorie pas reconnue' in t and 'Mettre M14' in t and 'Né en 2018, plus jeune que l’équipe M12' in t and 'sa catégorie est M10' in t and 'Né en 2015' not in t)
        shot(pg, f'import-club-{nm}')
        pg.click('[data-act=cimpok]'); pg.wait_for_timeout(300); blo = pg.evaluate("window.__FAKE.teams.length") == n0
        pg.locator('[data-act=cimpfix]').first.click(); pg.wait_for_timeout(150)
        for i in range(pg.locator('[data-cimpcat]').count()):
            s = pg.locator('[data-cimpcat]').nth(i)
            if not s.input_value(): s.select_option('M15'); pg.wait_for_timeout(150)
        pg.click('[data-act=cimpok]'); pg.wait_for_timeout(900)
        cr = pg.evaluate("window.__FAKE.teams.slice(%d).map(t=>t.category)" % n0)
        check(f'380 · {nm} · import du club : bloqué, puis créé avec les catégories choisies', blo and 'M15' in cr and 'M14' in cr and 'M13' not in cr and 'Reines' not in cr)
        if not ('M15' in cr): print(nm, cr, txt(pg, 'body')[-300:])
        # un seul joueur dont l'âge ne va pas : montré, puis ajouté
        pg = openp(b, size, RUG + ROLE('president'))
        J(pg, "ACTIONS.import(null,{id:'t-u15'}); ACTIONS.impone(); "); pg.wait_for_timeout(200)
        pg.fill('#onefirst_name', 'Nino'); pg.fill('#onelast_name', 'Inventé'); pg.fill('#onebirth_date', '2017-05-01'); pg.click('#onepl [type=submit]'); pg.wait_for_timeout(400)
        t = txt(pg, 'main'); check(f'380 · {nm} · un seul joueur : âge signalé, « Ajouter ce joueur » actif', 'Né en 2017, plus jeune que l’équipe M16' in t and pg.locator('[data-act=impok]').is_enabled())
        shot(pg, f'joueur-{nm}')
    pg = openp(b, SIZES[0][0], RUG + ROLE('president')); J(pg, "S.casq='president'; S.view={type:'espace'}; S.ptab='equipes'; S.tcreate=true; render(true);"); pg.wait_for_timeout(300)
    o = pg.eval_on_selector_all('#teamnewc option', 'l=>l.map(x=>x.textContent)'); n0 = pg.evaluate("window.__FAKE.teams.length")
    pg.fill('#teamnewn', 'Reines'); pg.click('#teamnew [type=submit]'); pg.wait_for_timeout(300)
    check('380 · création à la main : la liste du rugby, catégorie obligatoire', o[1:] == ['Baby rugby','M6','M8','M10','M12','M14','M15','M16','M18','M19','Seniors','Loisirs'] and pg.evaluate("window.__FAKE.teams.length") == n0)
    pg = openp(b, SIZES[0][0]); J(pg, "S.onb='create'; render(true);"); pg.wait_for_timeout(200)
    check('379 · Rugby au choix à la création d’un club', 'Rugby' in pg.inner_text('#cs'))
    b.close()
for n, ok in results: print(('OK    ' if ok else 'ÉCHEC ') + n)
print('Erreurs console :', errors[:6])
print(f"{sum(o for _, o in results)}/{len(results)} réussis"); sys.exit(0 if all(o for _, o in results) and not errors else 1)
