#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 1.15.0 (claude/20 n° 336 « basket et volley cohérents partout »).
Usage : python3 tests/maj_1_15_0.py (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8777), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

J = lambda pg, code: pg.evaluate("(async()=>{const c=await import('/js/core.js'); const {S,render,ACTIONS,hooks,club}=c; " + code + "})()")
STEPS = lambda sport, ball: json.dumps({'v': 2, 'sport': sport, 'items': [{'id': 'a1', 'k': 'a', 'n': '1'}, {'id': 'd1', 'k': 'd', 'n': '1'}, {'id': 'b1', 'k': 'b', 'n': ''}],
    'frames': [{'c': 'Départ', 'p': {'a1': [100, 300], 'd1': [200, 60], 'b1': [110, 290]}, 'm': {}},
               {'c': 'Geste', 'p': {'a1': [200, 300], 'd1': [200, 60], 'b1': [250, 160]}, 'm': {'a1': 'm', 'b1': ball}}]})
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}, locale='fr-FR', timezone_id='Europe/Paris')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true;")
    pg.goto('http://127.0.0.1:8777/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    J(pg, "const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; window.__FAKE.memberships.find(m=>m.id==='m1').role='president'; render();")
    pg.click('[data-act=refresh]'); pg.wait_for_timeout(900)
    T = lambda: pg.inner_text('#app')
    SET = lambda sport: J(pg, f"club().sport='{sport}'; render(true);")

    # ---------- 1. catégories ----------
    r = pg.evaluate("""(async()=>{const c=await import('/js/core.js'); const e=await import('/js/equipes_import.js');
      return {v:c.catsFor('Volley-ball'), b:c.catsFor('Basket-ball'), f1:e.catFix('U13','Volley-ball'), f2:e.catFix('M18','Basket-ball'), f3:e.catFix('Vétérans','Volley-ball'),
        f4:e.catFix('U7 (baby)','Volley-ball'), f5:e.catFix('M13','Volley-ball'), f6:e.catFix('Loisirs','Volley-ball'), f7:e.catFix('Les Reines','Volley-ball'),
        d1:[...e.teamDoubts({category:'U13',gender:'Mixte',slots:'x'},'Volley-ball')], d2:[...e.teamDoubts({category:'M13',gender:'Mixte',slots:'x'},'Volley-ball')]};})()""")
    check('1 · volley : M7 à M21, Seniors, Loisirs, Masters (pas de M5)', r['v'] == ['M7', 'M9', 'M11', 'M13', 'M15', 'M18', 'M21', 'Seniors', 'Loisirs', 'Masters'])
    check('1 · basket inchangé', r['b'] == ['U7 (baby)', 'U9', 'U11', 'U13', 'U15', 'U18', 'U21', 'Seniors', 'Loisirs', 'Vétérans'])
    check('1 · « Loisirs F / M » : nom automatique en volley', pg.evaluate("(async()=>{const e=await import('/js/equipes_import.js'); return [e.autoName('Loisirs','Féminine'), e.autoName('Loisirs','Masculine'), e.autoName('M13','Masculine')];})()") == ['Loisirs F', 'Loisirs M', 'M13 M'])
    check('3 · catégorie de l’autre sport : U13 → M13, M18 → U18, Vétérans → Masters, U7 → M7', r['f1'] == 'M13' and r['f2'] == 'U18' and r['f3'] == 'Masters' and r['f4'] == 'M7')
    check('3 · une catégorie du sport ou un nom libre n’est pas « de l’autre sport »', r['f5'] == '' and r['f6'] == '' and r['f7'] == '')
    check('3 · import : U13 en orange dans un club de volley, M13 non', 'category' in r['d1'] and 'category' not in r['d2'])

    # ---------- 3. import des équipes : refus et correction en un toucher ----------
    SET('Volley-ball')
    J(pg, "S.timp={text:'',rows:[{name:'U13 F',category:'U13',gender:'Féminine',slots:'Mardi 18 h'},{name:'Loisirs M',category:'Loisirs',gender:'Masculine',slots:'Jeudi 20 h'}]}; S.view={type:'timport'}; render();")
    pg.wait_for_timeout(300)
    check('3 · import (volley) : « U13 » signalé, bouton « Mettre M13 »', 'n’est pas une catégorie du volley' in T() and pg.locator('[data-act=timpfix]').count() == 1)
    pg.click('[data-act=timpok]'); pg.wait_for_timeout(300)
    calls = pg.evaluate("(window.__CALLS||[]).filter(c=>c[0]==='insert'&&c[1]==='teams').length")
    check('3 · import (volley) : rien n’est créé tant que la catégorie n’est pas corrigée', calls == 0)
    pg.click('[data-act=timpfix]'); pg.wait_for_timeout(300)
    row = pg.evaluate("(async()=>{const c=await import('/js/core.js'); return c.S.timp.rows[0];})()")
    check('3 · « Mettre M13 » : catégorie M13, le nom suit (« M13 F »)', row['category'] == 'M13' and row['name'] == 'M13 F')
    check('3 · plus d’alerte après correction', pg.locator('[data-act=timpfix]').count() == 0)

    # ---------- 2. fédération ----------
    J(pg, "club().federation='FFBB ligue IDF'; S.view={type:'espace'}; render();")
    r = pg.evaluate("""(async()=>{const m=await import('/js/b110.js'); const c=await import('/js/core.js');
      return {sel: m.fedOf('ffbb ligue'), v: m.fedOf('Fédé volley'), u: m.fedOf('ufolep 91'), o: m.fedOf('FSGT'), form: c.hooks.clubIdForm(),
        i1: m.fedIssues({sport:'Volley-ball', federation:'FFBB'}, [{name:'U13 F', category:'U13'}]), i2: m.fedIssues({sport:'Volley-ball', federation:'UFOLEP'}, []),
        i3: m.fedIssues({sport:'Basket-ball', federation:'FFBB'}, [{name:'U13 F', category:'U13'}])};})()""")
    check('2 · fédération reconnue dans un ancien texte libre (FFBB, FFVolley, UFOLEP, autre gardée)', r['sel'] == 'FFBB' and r['v'] == 'FFVolley' and r['u'] == 'UFOLEP' and r['o'] == 'FSGT')
    check('2 · fiche du club : liste FFBB, FFVolley, UFOLEP, Autre', '<select id="cfed"' in r['form'] and all(f'<option' in r['form'] and x in r['form'] for x in ['FFBB', 'FFVolley', 'UFOLEP', 'Autre']))
    check('2 · signale FFBB dans un club de volley et une équipe U13', len(r['i1']) == 2 and 'basket' in r['i1'][0] and 'U13' in r['i1'][1])
    check('2 · club UFOLEP en volley : classements FFVolley signalés', len(r['i2']) == 1 and 'UFOLEP' in r['i2'][0])
    check('2 · basket FFBB avec U13 : rien à signaler', r['i3'] == [])
    check('2 · la fiche montre « À vérifier » (FFBB dans un club de volley)', 'data-fedissues' in r['form'])

    # ---------- 4. carnet du coach ----------
    r = pg.evaluate("""(async()=>{const m=await import('/js/coach.js'); return {v:m.tagsFor('Volley-ball'), b:m.tagsFor('Basket-ball')};})()""")
    check('4 · âges des exercices : M en volley, U en basket', r['v']['Âge'] == ['M7', 'M9', 'M11', 'M13', 'M15', 'M18', 'M21', 'Adultes'] and r['b']['Âge'] == ['U7', 'U9', 'U11', 'U13', 'U15', 'U18', 'Adultes'])
    check('4 · tags volley : Contre, Attaque, Passe haute, Rotation ; pas de Tir, Dribble, Défense de zone',
          all(x in sum(r['v'].values(), []) for x in ['Contre', 'Attaque', 'Passe haute', 'Rotation']) and not any(x in sum(r['v'].values(), []) for x in ['Tir', 'Dribble', 'Défense de zone']))
    check('4 · tags basket : pas de Contre, Service, Rotation', not any(x in sum(r['b'].values(), []) for x in ['Contre', 'Service', 'Rotation']))
    J(pg, "S.exos=[{id:'xv',club_id:S.clubId,created_by:S.me.id,sport:'Volley-ball',title:'Réception haute',category:'Technique',duration_min:10,tags:['U13'],sharing:'club',status:'ok'}]; S.cf={age:'M13'}; S.bank=true; S.view={type:'exos'}; render();")
    pg.wait_for_timeout(300)
    t = T()
    check('4 · filtre d’âge en volley : M13 proposé, pas U13', 'M13' in t and pg.locator('[data-act=cfage][data-v="U13"]').count() == 0)
    check('4 · filtre M13 : un ancien exercice tagué U13 sort aussi', 'Réception haute' in t)

    def editor(sport, ball, sel):
        J(pg, f"S.exf={{sport:'{sport}', steps:{STEPS(sport, ball)}, tags:[]}}; S.stEd={{i:1, sel:'{sel}', prev:false}}; S.view={{type:'exsteps'}}; render();")
        pg.wait_for_timeout(250)
        return T(), pg.inner_html('#app')
    t, h = editor('Volley-ball', 'a', 'b1')
    check('4 · volley : ballon « Passe, Service, Réception, Attaque, Contre, Défense »', all(x in t for x in ['Service', 'Réception', 'Attaque', 'Contre', 'Défense']) and 'Dribble' not in t and 'Shoot' not in t)
    check('4 · volley : « + Adversaire » (pas « + Défenseur »)', '+ Adversaire' in t and '+ Défenseur' not in t)
    check('4 · volley : l’attaque est dessinée (trait plein)', 'stt-a' in h)
    check('4 · volley : ballon jaune de la charte', '#FFC93C' in h)
    t, h = editor('Volley-ball', 'v', 'd1')
    check('4 · volley : un adversaire s’appelle « Adversaire » ; service en cloche', 'Adversaire 1' in t and 'stt-v' in h)
    t, h = editor('Basket-ball', 'd', 'b1')
    check('4 · basket : ballon « Passe, Rebond, Dribble, Shoot », sans gestes du volley', all(x in t for x in ['Passe', 'Rebond', 'Dribble', 'Shoot']) and 'Service' not in t and '+ Défenseur' in t)
    t, h = editor('Basket-ball', 'p', 'a1')
    check('4 · basket : un joueur qui bouge peut faire un « Écran »', pg.locator('[data-act=stpt][data-v=k]').count() == 1)
    pg.click('[data-act=stpt][data-v=k]'); pg.wait_for_timeout(250)
    h = pg.inner_html('#app')
    check('4 · basket : l’écran est dessiné (trait terminé par une barre)', 'stt-k' in h and pg.evaluate("(async()=>{const c=await import('/js/core.js'); return c.S.exf.steps.frames[1].m.a1;})()") == 'k')
    t, h = editor('Volley-ball', 'p', 'a1')
    check('4 · volley : pas d’« Écran »', pg.locator('[data-act=stpt]').count() == 0)
    r = pg.evaluate("""(async()=>{const m=await import('/js/v510.js'); const s=m.normalize({v:2,sport:'Volley-ball',items:[{id:'a',k:'a',n:'1'},{id:'b',k:'b',n:''}],frames:[{c:'',p:{a:[10,10],b:[20,20]}},{c:'',p:{a:[100,100],b:[200,200]},m:{a:'k',b:'x'}}]});
      const o=m.normalize({v:2,sport:'Basket-ball',items:[{id:'b',k:'b',n:''}],frames:[{c:'',p:{b:[20,20]}},{c:'',p:{b:[200,200]},m:{b:'s'}}]}); return {s:s.frames[1].m, o:o.frames[1].m};})()""")
    check('4 · un ancien schéma garde ses gestes (shoot) ; réception gardée', r['o'] == {'b': 's'} and r['s'].get('b') == 'x')
    SET('Volley-ball'); J(pg, "S.exf=null; S.tactics=[]; S.tacticsClub=S.clubId;")
    r = pg.evaluate("(async()=>{const m=await import('/js/v515.js'); return 1;})()")
    src = open(os.path.join(ROOT, 'js', 'v515.js')).read()
    # bêta 2.9.17 · n° 368 : ces réglages sont dans js/sports.js ; on lit la fiche du sport
    FS = pg.evaluate("(async()=>{const s=await import('/js/sports.js'); return Object.fromEntries(s.SPORTS.map(k=>[k,{tac:s.ficheSport(k).tactique, ex:s.ficheSport(k).ex}]));})()")
    check('4 · exemple de tactique selon le sport (Réception à 5 / Remise en jeu)', FS['Volley-ball']['tac'] == 'Réception à 5' and FS['Basket-ball']['tac'] == 'Remise en jeu' and 'Ex. ${TAC_EX()}' in src)

    # ---------- 5 à 7. textes ----------
    v55 = open(os.path.join(ROOT, 'js', 'v55.js')).read()
    check('5 · aide : exemples basket et volley mélangés', 'Réception à 5' in v55 and 'le libéro réceptionne' in v55 and '« Service »' in v55)
    r = pg.evaluate("""(async()=>{const v=await import('/js/vitrine_render.js'); return Object.keys(v).join(',');})()""")
    vr = open(os.path.join(ROOT, 'js', 'vitrine_render.js')).read()
    check('6 · vitrine : exemple flouté des résultats en version volley (sets, M13)', 'M13 · 1 – 3 · Défaite' in FS['Volley-ball']['ex']['resultats'] and 'ficheSport(d.club?.sport).ex.resultats' in vr)
    cl = open(os.path.join(ROOT, 'js', 'club.js')).read()
    check('7 · tarifs : exemple de grille en version volley', 'M11;150;45' in FS['Volley-ball']['ex']['grille'] and "sportEx('grille')" in cl)
    SET('Basket-ball')
    b.close()

srv.shutdown()
bad = [e for e in errors if 'favicon' not in e and 'net::' not in e]
for n, ok in results: print(('  ok    · ' if ok else '  ÉCHEC · ') + n)
if bad: print('  Erreurs de la page :', *bad[:6], sep='\n    ')
k = sum(1 for _, ok in results if ok)
print(f'\n  {k} réussis sur {len(results)} tests (bêta 1.15.0)' + (' · avec erreurs de page' if bad else ''))
sys.exit(0 if k == len(results) and not bad else 1)
