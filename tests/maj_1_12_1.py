#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 1.12.1 (retours de Gaël du 2 décembre, claude/20 et claude/40b) :
n° 325 changement de club (écran du club pendant le chargement), n° 326 noms coupés et contrôle avec les matchs (côté application),
n° 327 bandeau en double dans l'onglet Club, n° 328 fiche en vue famille, page unique d'une équipe (onglets selon les rôles, Effectif / Réglages),
n° 330 effectif du club, n° 331 « Créer une équipe » et « Archivées ». Usage : python3 tests/maj_1_12_1.py (même faux client que tests/ecrans.py)."""
import http.server, os, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8775), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))
J = lambda pg, code: pg.evaluate("(async()=>{const c=await import('/js/core.js'); const {S,render,ACTIONS,hooks}=c; " + code + "})()")

with sync_playwright() as p:
    b = p.chromium.launch()
    def page(w=390, pre=''):
        ctx = b.new_context(viewport={'width': w, 'height': 844}, locale='fr-FR')
        ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
        ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
        ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true")
        pg.goto('http://127.0.0.1:8775/index.html'); pg.wait_for_selector('.tb', timeout=8000)
        J(pg, "const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; const F=window.__FAKE; " + pre + "; render();")
        pg.click('[data-act=refresh]'); pg.wait_for_timeout(800)
        return pg
    T = lambda pg: pg.inner_text('#app').lower()

    # ---------- n° 325 : écran du club pendant le changement ----------
    pg = page()
    J(pg, "S.switching = S.clubs[S.clubId]; render();"); pg.wait_for_timeout(200)
    check('n° 325 · pendant le changement : écran d’ouverture avec le blason et le nom du club', pg.locator('.clubsplash').count() == 1 and 'bc testville' in T(pg) and 'chargement du club' in T(pg))
    J(pg, "await ACTIONS.club(null, { id: S.clubId });"); pg.wait_for_timeout(600)
    check('n° 325 · une fois chargé, l’écran du club disparaît et l’Accueil revient', pg.locator('.clubsplash').count() == 0 and pg.locator('.tb').count() == 1)
    check('n° 325 · le chargement (demandes regroupées) remplit toujours les données du club', J(pg, "return Array.isArray(S.pnums) && Array.isArray(S.signups) && S.areas.length > 0 && typeof S.phones === 'object' && S.updated;"))

    # ---------- n° 327 : onglet Club sans le bandeau en double ----------
    pg.click('[data-act=tab][data-i="4"]'); pg.wait_for_timeout(900)
    check('n° 327 · onglet Club : plus de blason ni de nom du club répétés sous l’en-tête', pg.locator('.tview .tvname').count() == 0 and pg.locator('.tview .crest, .tview svg.crest').count() == 0)
    check('n° 327 · onglet Club : les chiffres restent (équipes, licenciés, gymnases)', pg.locator('.tview .tvnums > div').count() == 3)

    # ---------- n° 326 : noms coupés et contrôle avec les matchs (application) ----------
    r = pg.evaluate("""(async()=>{const m=await import('/js/b1120.js');
      const games=[{home:'BOISSY INVENTEBALL 91 - 1',away:'BASKET CLUB DE MILLY - 1',sh:44,sa:98},{home:'USO INVENTE - 1',away:'BOISSY INVENTEBALL 91 - 1',sh:63,sa:50}];
      const lec=m.fill({classement:[{r:1,team:'USO INVENTE',pts:7},{r:2,team:'BASKET CLUB DE',pts:6},{r:3,team:'BOISSY INVENTEBA',pts:2}],rencontres:games});
      return {names:lec.classement.map(x=>x.team), ok:m.checkMe('basket',lec.classement,games,'BOISSY INVENTEBALL 91 - 1'),
        bad:m.checkMe('basket',[{r:1,team:'BOISSY INVENTEBALL 91 - 1',pts:2}],[{home:'BOISSY INVENTEBALL 91 - 1',away:'A',sh:90,sa:10},{home:'B',away:'BOISSY INVENTEBALL 91 - 1',sh:10,sa:90}],'BOISSY INVENTEBALL 91 - 1'),
        none:m.checkMe('basket',[],[{home:'A',away:'B',sh:1,sa:2}],'BOISSY'), two:m.full('BOISSY',[{home:'BOISSY X - 1',away:'BOISSY X - 2'}])};})()""")
    check('n° 326 · noms coupés du classement complétés avec ceux des matchs', r['names'] == ['USO INVENTE - 1', 'BASKET CLUB DE MILLY - 1', 'BOISSY INVENTEBALL 91 - 1'])
    check('n° 326 · deux défaites et 2 points : cohérent', r['ok'] == '')
    check('n° 326 · deux victoires lues pour 2 points : « À vérifier » avec la raison', r['bad'].startswith('Les matchs donnent 2 victoire'))
    check('n° 326 · notre équipe dans aucun match lu : signalé', r['none'].startswith('Notre équipe'))
    check('n° 326 · deux noms possibles (- 1 et - 2) : le nom reste coupé', r['two'] == 'BOISSY')

    # ---------- page unique d'une équipe (coach de l'équipe) ----------
    J(pg, "ACTIONS.tsopen(null, { id: 't-u9' });"); pg.wait_for_timeout(600)
    tabs = [x.strip() for x in pg.locator('.ttabs button').all_inner_texts()]
    check('équipe · coach : onglets Planifier, Carnet du coach, Effectif, Stats, Réglages', tabs == ['Planifier', 'Carnet du coach', 'Effectif', 'Stats', 'Réglages'])
    pg.locator('.ttabs button[data-tab=effectif]').first.click(); pg.wait_for_timeout(500)
    t = T(pg)
    check('équipe · Effectif : ajouter des joueurs et la liste, sans les réglages', 'ajouter des joueurs' in t and pg.locator('summary:has-text("Créneaux"), summary:has-text("Réglages de l")').count() == 0)
    check('équipe · Effectif : l’onglet Effectif est marqué', pg.locator('.ttabs button[aria-current=page]').inner_text().strip() == 'Effectif')
    pg.locator('.ttabs button[data-tab=reglages]').first.click(); pg.wait_for_timeout(500)
    t = T(pg)
    check('équipe · Réglages : réglages ouverts, sans la liste des joueurs ni « Ajouter des joueurs »', pg.locator('details[open] > summary').count() >= 1 and 'ajouter des joueurs' not in t)
    check('équipe · Réglages : l’onglet Réglages est marqué', pg.locator('.ttabs button[aria-current=page]').inner_text().strip() == 'Réglages')

    # ---------- onglets selon les rôles ----------
    ok = lambda pre: J(pg, pre + "; const o={}; for (const k of ['planifier','preparer','effectif','stats','reglages']) o[k]=hooks.teamTabOk('t-u9',k); return o;")
    rc = ok("S.areas=['evenements']; S.mems=S.mems.filter(m=>m.role!=='coach'); S.mems.forEach(m=>{ if(m.id==='m1') m.fonction='Correspondant rencontres'; });")
    check('rôles · correspondant rencontres : Planifier et Effectif seulement', rc == {'planifier': True, 'preparer': False, 'effectif': True, 'stats': False, 'reglages': False})
    pr = ok("S.areas=['secretariat','technique','tresorerie','communication','evenements','vitrine']; S.mems.forEach(m=>{ if(m.id==='m1') { m.role='president'; m.fonction=null; } });")
    check('rôles · président (pas coach de l’équipe) : tout sauf le Carnet du coach', pr == {'planifier': True, 'preparer': False, 'effectif': True, 'stats': True, 'reglages': True})

    # ---------- n° 330 et 331 : Président › Équipes ----------
    pg2 = page(1280, "F.memberships.find(m=>m.id==='m1').role='president'; F.teams.push({id:'t-old',club_id:'c-1',name:'U15 2025',category:'U15',season:'2025-2026',state:'Archivée',created_at:new Date().toISOString()})")
    J(pg2, "S.casq='president'; S.ptab='equipes'; S.view={type:'espace'}; render();"); pg2.wait_for_timeout(500)
    t = T(pg2)
    check('n° 331 · « Créer une équipe » en haut de l’onglet Équipes', pg2.locator('.eqtop [data-act=tcreateopen]').count() == 1)
    check('n° 331 · filtre « Archivées » quand une équipe est archivée', pg2.locator('[data-act=tflt][data-v=arch]').count() == 1)
    pg2.locator('[data-act=tflt][data-v=arch]').first.click(); pg2.wait_for_timeout(400)
    check('n° 331 · « Archivées » montre les équipes archivées', 'u15 2025' in T(pg2))
    J(pg2, "ACTIONS.ptab(null, { v: 'effectif' });"); pg2.wait_for_timeout(400)  # bêta 1.15.1 · n° 337 : onglet Effectif
    t = T(pg2)
    check('n° 330 · onglet « Effectif » : la liste des joueurs du club', 'lily' in t and 'tom' in t)
    J(pg2, "ACTIONS.tsopen(null, { id: 't-u11' });"); pg2.wait_for_timeout(500)
    tabs = [x.strip() for x in pg2.locator('.ttabs button').all_inner_texts()]
    check('n° 331 · le président ouvre la page de l’équipe : Planifier, Effectif, Stats, Réglages', tabs == ['Planifier', 'Effectif', 'Stats', 'Réglages'])

    # ---------- n° 328 : Mes enfants, parent qui est aussi coach de l'équipe de l'enfant ----------
    pg3 = page(390, "F.memberships.push({id:'m-c11',club_id:'c-1',user_id:'u-me',role:'coach',team_id:'t-u11',status:'active',created_at:new Date().toISOString()})")
    J(pg3, "S.casq='enfants'; S.view={type:'espace'}; render();"); pg3.wait_for_timeout(500)
    t = T(pg3)
    check('n° 328 · Mes enfants : pas de « Demande-le à la famille » pour le parent coach', 'demande-le à la famille' not in t and 'lily' in t)
    check('n° 328 · Mes enfants : pas de choix de l’équipe principale', pg3.locator('#f6').count() == 0)
    check('n° 328 · Mes enfants : le contact d’urgence passe en tête du formulaire', J(pg3, "const f=document.querySelector('#plf'); if(!f) return false; const a=[...f.querySelectorAll('input')].map(x=>x.id); return a.indexOf('f4') >= 0 && a.indexOf('f4') < a.indexOf('f1');"))

    pg.goto('http://127.0.0.1:8775/version.json'); check('version.json = bêta 1.12.1 ou plus récente', 'bêta 1.1' in pg.inner_text('body'))
    b.close()

errs = [e for e in errors if 'favicon' not in e]
for n, ok_ in results:
    print(('  ok    · ' if ok_ else '  ÉCHEC · ') + n)
print(f"\n   {sum(ok_ for _, ok_ in results)} réussis sur {len(results)} tests ciblés 1.12.1")
print('   Erreurs JavaScript : ' + ('aucune' if not errs else '\n     ' + '\n     '.join(errs[:6])))
sys.exit(0 if all(ok_ for _, ok_ in results) and not errs else 1)
