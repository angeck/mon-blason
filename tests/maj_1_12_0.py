#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 1.12.0 (scores et classements, chantier claude/70), sans relancer toute la suite.
Usage : python3 tests/maj_1_12_0.py   (même faux client que tests/ecrans.py ; données inventées)."""
import http.server, os, sys, threading, functools, tempfile, base64
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8773), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))
FAMILY = "F.memberships = F.memberships.filter(m => !(m.user_id === 'u-me' && ['coach','bureau'].includes(m.role)))"
# classements inventés : U11 (classement complet + 2 résultats, dont un appris il y a 2 jours), U15 (points seuls, résultat d'hier)
STAND = r"""
const ago=(h)=>new Date(Date.now()-h*3600e3).toISOString();
window.__STAND={
 't-u11':{comp:'Départementale Mixte U11 · Division 2',poule:'Poule B',source:'FFBB',sport:'basket',at:ago(10),
  rows:[{r:1,team:'ÉTOILE DU PLATEAU',pts:10,j:5,g:5,p:0,bp:210,bc:120},{r:2,team:'BC TESTVILLE - 1',pts:9,j:5,g:4,p:1,bp:198,bc:150,me:true},{r:3,team:'RIVES DE L’ORGE BC',pts:7,j:5,g:2,p:3,bp:160,bc:171},{r:4,team:'US LES TILLEULS',pts:5,j:5,g:0,p:5,bp:120,bc:247}],
  results:[{at:ago(30),home:'BC TESTVILLE - 1',away:'RIVES DE L’ORGE BC',sh:42,sa:31,me:'home',added_at:ago(10)},{at:ago(200),home:'ÉTOILE DU PLATEAU',away:'BC TESTVILLE - 1',sh:38,sa:35,me:'away',added_at:ago(190)},{at:ago(40),home:'US LES TILLEULS',away:'ÉTOILE DU PLATEAU',sh:20,sa:61,added_at:ago(10)}]},
 't-u15':{comp:'Départementale Masculine U15 · Division 3',poule:'',source:'FFBB',sport:'basket',at:ago(5),
  rows:[{r:1,team:'AS BOIS-JOLI',pts:9},{r:2,team:'VAL VERT BASKET',pts:8},{r:3,team:'BC TESTVILLE',pts:7,me:true},{r:4,team:'ÉTOILE DU PLATEAU',pts:6}],
  results:[{at:ago(20),home:'VAL VERT BASKET',away:'BC TESTVILLE',sh:55,sa:48,me:'away',added_at:ago(5)}]}};"""

with sync_playwright() as p:
    b = p.chromium.launch()
    def page(w, mode, extra=''):
        ctx = b.new_context(viewport={'width': w, 'height': 900}, locale='fr-FR')
        ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
        ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
        ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true;" + STAND + extra)
        pg.goto('http://127.0.0.1:8773/index.html'); pg.wait_for_selector('.tb', timeout=8000)
        pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); const F=window.__FAKE; const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; " + mode + "; render();})()")
        pg.click('[data-act=refresh]'); pg.wait_for_timeout(900)
        return pg
    T = lambda pg: pg.inner_text('#app').lower()
    tab = lambda pg, i: (pg.click(f'[data-act=tab][data-i="{i}"]'), pg.wait_for_timeout(900))

    # ---------- A. Accueil : carte « Résultats » ----------
    pg = page(390, FAMILY)
    t = T(pg)
    check('A · parent d’une équipe : carte « Résultats » avec « Mon équipe » et « Tout le club »', 'résultats' in t and pg.locator('[data-act=resscope][data-v=mine]').inner_text() == 'Mon équipe')
    check('A · « Mon équipe » : la victoire de U11 (42 – 31, 2e sur 4)', 'u11 · victoire 42 – 31' in t and '2e sur 4' in t)
    check('A · un résultat appris il y a plus de 36 h n’est plus là', '38 – 35' not in t and '35 – 38' not in t)
    pg.locator('[data-act=resscope][data-v=club]').click(); pg.wait_for_timeout(500); t = T(pg)
    check('A · « Tout le club » : toutes les équipes, et le bilan collectif', 'u15 · défaite 48 – 55' in t and 'ce week-end au club : 1 victoire sur 2 matchs' in t)
    pg.locator('[data-act=resseen]').first.click(); pg.wait_for_timeout(700)
    check('A · toucher un résultat ouvre la page de l’équipe', 'classement' in T(pg))
    tab(pg, 0)
    check('A · … et il quitte l’Accueil (vu)', pg.locator('[data-act=resseen]').count() == 1)
    # ---------- B. page de l'équipe ----------
    tab(pg, 3)
    if pg.locator('[data-act=teamsel][data-id=t-u11]').count(): pg.click('[data-act=teamsel][data-id=t-u11]'); pg.wait_for_timeout(600)
    t = T(pg)
    check('B · page de l’équipe : bloc « Classement », notre ligne en jaune', 'classement' in t and pg.locator('.vitin .stand tr.me').count() == 1)
    check('B · pas de lien vers le site de la fédération (on reste dans mypocketclub)', 'classement officiel' not in t and pg.locator('.vitin a[href*="ffbb"]').count() == 0)
    check('B · la source et la date sont écrites', 'source ffbb' in t and 'mis à jour le' in t)
    check('B · « 2e sur 4 de sa poule » sous le nom de l’équipe', '2e sur 4 de sa poule' in t)
    check('B · derniers résultats de l’équipe (victoire, défaite)', 'victoire' in t and 'défaite' in t)
    check('B · pas de match entre deux autres équipes de la poule (retour de Gaël, 2 décembre)', 'us les tilleuls' not in t.split('derniers résultats')[-1] and '20 – 61' not in t)
    # ---------- C. onglet Club ----------
    tab(pg, 4); t = T(pg)
    check('C · onglet Club : place de chaque équipe sur sa carte', '2e sur 4' in t and '3e sur 4' in t)
    check('C · onglet Club : derniers résultats de toutes les équipes', 'u15 · 48 – 55 chez val vert basket' in t)
    pg.locator('.vitin a.tlink[aria-label*="U15"]').click(); pg.wait_for_timeout(700)
    check('C · équipe à classement résumé (points seuls) : colonnes # · Équipe · Pts', pg.locator('.vitin .stand th').count() == 3)
    pg.context.close()

    # ---------- D. Admin › Classements ----------
    png = os.path.join(tempfile.gettempdir(), 'capture_test.png')
    open(png, 'wb').write(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='))
    LECT = r"""window.__LECTURES=[
      {ok:true,lecture:{lisible:true,code:'0091 - DMU11-2',competition:'Départementale mixte U11 - Division 2',categorie:'U11',genre:'Mixte',poule:'Poule B',
        classement:[{r:1,team:'ETOILE DU PLATEAU',pts:10},{r:2,team:'BC TESTVILLE',pts:9},{r:3,team:'RIVES DE L ORGE BC',pts:7}],
        rencontres:[{date:'2026-11-28',heure:'15:30',home:'BC TESTVILLE - 1',away:'RIVES DE L ORGE BC',sh:42,sa:31}],remarque:''}},
      {ok:true,lecture:{lisible:true,code:'0091 - DMU15-3',competition:'Départementale masculine U15 - Division 3',categorie:'U15',genre:'Masculin',poule:'',
        classement:[{r:1,team:'AS BOIS-JOLI',pts:6},{r:2,team:'BC TESTVILLE',pts:8}],rencontres:[],remarque:''}},
      {ok:false,message:'Pas de classement ni de score lisible sur cette capture.'}];"""
    pg = page(390, '0', LECT)
    pg.evaluate("(async()=>{const {S,render,ACTIONS}=await import('/js/core.js'); ACTIONS.admclass();})()"); pg.wait_for_timeout(900)
    t = T(pg)
    check('D · admin : page « Classements » (captures basket, volley)', 'basket · captures ffbb' in t and 'volley · lecture automatique' in t)
    pg.set_input_files('[data-capfiles]', [png, png, png]); pg.wait_for_timeout(2500); t = T(pg)
    n = pg.evaluate("window.__CALLS.filter(c=>c[0]==='functions'&&c[1]==='lire-classement').length")
    check('D · trois captures déposées d’un coup : trois lectures par l’IA', n == 3)
    sel = pg.locator('[data-capteam="0"]').input_value()
    check('D · club et équipe retrouvés tout seuls (BC Testville, U11)', sel == 't-u11')
    check('D · notre ligne repérée (nom coupé du classement)', pg.locator('.capc').first.locator('tr.me').count() == 1)
    check('D · chiffres cohérents : « Chiffres cohérents »', 'chiffres cohérents' in t)
    check('D · capture incohérente : « À vérifier » et « Enregistrer » bloqué', 'les points ne descendent pas' in t and pg.locator('[data-act=capsave][data-i="1"]').is_disabled())
    check('D · capture illisible : message clair', 'pas de classement ni de score lisible' in t)
    pg.click('[data-act=capsave][data-i="0"]'); pg.wait_for_timeout(800)
    saved = pg.evaluate("window.__SAVED||[]")
    check('D · enregistrer : classement, match et notre nom envoyés à la base', len(saved) == 1 and saved[0]['p_team'] == 't-u11' and len(saved[0]['p_rows']) == 3 and saved[0]['p_results'][0]['sh'] == 42 and saved[0]['p_me'].startswith('BC TESTVILLE'))
    check('D · jamais l’image envoyée à la base', 'image' not in str(saved))
    # fonctions de reconnaissance
    r = pg.evaluate("""(async()=>{const m=await import('/js/b1120.js'); const list=[{team_id:'a1',club_id:'A',club:'Boissy Basketball 91',sport:'Basket-ball',team:'U13 M1',category:'U13',gender:'Masculine'},
      {team_id:'a2',club_id:'A',club:'Boissy Basketball 91',sport:'Basket-ball',team:'U13 M2',category:'U13',gender:'Masculine'},{team_id:'a3',club_id:'A',club:'Boissy Basketball 91',sport:'Basket-ball',team:'U15 F1',category:'U15',gender:'Féminine'},
      {team_id:'b1',club_id:'B',club:'CO Savigny',sport:'Basket-ball',team:'U13 M',category:'U13',gender:'Masculine'}];
      const lec={categorie:'U13',genre:'Masculin',classement:[{r:1,team:'ETINCELLE SPORTIVE DE',pts:8},{r:2,team:'BOISSY BASKETBALL',pts:6}],rencontres:[{home:'BOISSY BASKETBALL 91 - 1',away:'ETINCELLE SPORTIVE DE BRUNOY - 1',sh:17,sa:72,date:'2026-11-28'}]};
      return [m.guess(lec,list), m.same('BOISSY BASKETBALL','Boissy Basketball 91 - 1'), m.check('basket',[{r:1,team:'A',pts:8,j:4,g:4,p:0},{r:2,team:'B',pts:4,j:4,g:0,p:4}])];})()""")
    check('E · ta capture de Boissy : U13 M1 trouvée (catégorie, genre, « - 1 »)', r[0]['team_id'] == 'a1' and r[0]['me'] == 'BOISSY BASKETBALL')
    check('E · nom coupé reconnu', r[1] is True)
    check('E · contrôle des chiffres : poule cohérente acceptée', r[2] == '')
    pg.context.close()

    # ---------- F. volley ----------
    ADST = r"""window.__ADST=[{team_id:'t-v1',club_id:'cv',club:'Volley Imaginaire',sport:'Volley-ball',team:'M13',category:'M13',gender:'Mixte',st:null}];"""
    pg = page(390, '0', ADST)
    pg.evaluate("(async()=>{const {ACTIONS}=await import('/js/core.js'); ACTIONS.admclass();})()"); pg.wait_for_timeout(800)
    pg.fill('[data-vurl="t-v1"]', 'https://www.ffvbbeach.org/ffvbapp/resu/vbspo_calendrier.php?saison=2026%2F2027&codent=PTIDF91&poule=MXA')
    pg.click('[data-act=vsave][data-id="t-v1"]'); pg.wait_for_timeout(600)
    c = pg.evaluate("window.__CALLS.filter(c=>c[0]==='rpc'&&c[1]==='standings_admin_volley').map(c=>c[2])")
    check('F · volley : l’adresse de la poule est enregistrée (lecture tout de suite, puis chaque nuit)', len(c) == 1 and c[0]['p_team'] == 't-v1' and 'poule=MXA' in c[0]['p_url'])
    pg.goto('http://127.0.0.1:8773/version.json'); check('version.json = bêta 1.12.0 ou plus récente', 'bêta 1.12' in pg.inner_text('body'))
    pg.context.close()
    b.close()
srv.shutdown()
errs = [e for e in errors if 'favicon' not in e and 'Failed to load resource' not in e]
for n, ok in results:
    print(('  ok    · ' if ok else '  ÉCHEC · ') + n)
print(f"\n   {sum(ok for _, ok in results)} réussis sur {len(results)} tests ciblés 1.12.0")
print('   Erreurs JavaScript : ' + (' | '.join(errs) if errs else 'aucune'))
sys.exit(0 if all(ok for _, ok in results) and not errs else 1)
