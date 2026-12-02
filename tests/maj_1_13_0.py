#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 1.13.0 (claude/20 n° 334 « Importer le club » et n° 335 « bon onglet, jamais 23 h 59 »).
Un fichier Excel inventé est fabriqué ici (onglets Lisez-moi, Équipes, Licenciés, U9), puis lu par la vraie bibliothèque Excel de l'application.
Usage : python3 tests/maj_1_13_0.py (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools, datetime, tempfile
from openpyxl import Workbook
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8776), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

# ---------- le fichier inventé ----------
XL = os.path.join(tempfile.mkdtemp(), 'club-invente.xlsx')
wb = Workbook(); ws = wb.active; ws.title = 'Lisez-moi'; ws.append(['Données inventées pour les tests'])
ws = wb.create_sheet('Équipes'); ws.append(['Équipe', 'Catégorie', 'Genre', 'Gymnase', 'Jour', 'Heure'])
for r in [['U9', 'U9', 'Mixte', 'Gymnase des Acacias', 'Mercredi', '14 h – 15 h 15'], ['U11 F', 'U11', 'Féminin', 'Salle du Moulin', 'Mercredi', '15 h 30 – 17 h'],
          ['U13 F', 'U13', 'Féminin', 'Salle du Moulin', 'Mardi', '17 h 30 – 19 h'], ['U13 F', 'U13', 'Féminin', 'Salle du Moulin', 'Vendredi', '17 h 30 – 19 h']]: ws.append(r)
P = [['U9', 'Léo', 'Inventé', datetime.date(2018, 5, 3), 'XX1000001'], ['U9', 'Zoé', 'Fictive', datetime.date(2019, 1, 9), 'XX1000002'],
     ['U11 F', 'Ambre', 'Exemple', datetime.date(2016, 11, 11), 'XX1000003'], ['U11 F', 'Iris', 'Témoin', datetime.date(2017, 2, 2), ''],
     ['U13 F', 'Lou', 'Essai', datetime.date(2014, 6, 6), 'XX1000005'], ['U13 F', 'Lou', 'Essai', datetime.date(2014, 6, 6), 'XX1000005']]  # la dernière : en double dans le fichier
ws = wb.create_sheet('Licenciés'); ws.append(['Équipe', 'Prénom', 'Nom', 'Date de naissance', 'N° de licence', 'E-mail du parent'])
for r in P: ws.append(r + ['parent.' + r[2].lower() + '@exemple.invalid'])
ws = wb.create_sheet('U9'); ws.append(['Prénom', 'Nom', 'Date de naissance', 'N° de licence'])
for r in P[:2]: ws.append(r[1:])
wb.save(XL)

J = lambda pg, code: pg.evaluate("(async()=>{const c=await import('/js/core.js'); const {S,render,ACTIONS,hooks}=c; " + code + "})()")
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}, locale='fr-FR', timezone_id='Europe/Paris')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.add_init_script("""navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true;
      window.__IMPLOG = []; Object.defineProperty(window, '__IMPROWS', { set(v) { window.__IMPLOG.push(v); }, get() { return window.__IMPLOG[window.__IMPLOG.length - 1]; } });""")
    pg.goto('http://127.0.0.1:8776/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    J(pg, "const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; window.__FAKE.memberships.find(m=>m.id==='m1').role='president'; render();")
    pg.click('[data-act=refresh]'); pg.wait_for_timeout(900)
    T = lambda: pg.inner_text('#app')

    # ---------- n° 335 : choix de l'onglet et dates ----------
    r = pg.evaluate("""(async()=>{const m=await import('/js/importer.js'); const e=await import('/js/equipes_import.js');
      const sh=[{name:'Lisez-moi',rows:[['Données inventées']]},{name:'Équipes',rows:[['Équipe','Gymnase','Jour','Heure'],['U9','Acacias','Mercredi','14 h']]},
        {name:'Licenciés',rows:[['Équipe','Prénom','Nom','Date de naissance']].concat(Array.from({length:40},(_,i)=>['U9','A'+i,'B',new Date(2018,1,1)]))},{name:'U9',rows:[['Prénom','Nom'],['Léo','Inventé']]}];
      const t=e.parseTeams([['Équipe','Prénom','Date de naissance'],['U9','Léo',new Date(2018,4,3)]]);
      const t2=e.parseTeams([['Équipe','Jour','Heure'],['U9','Mercredi',new Date(1899,11,30,17,30)]]);
      return {teams:m.pickSheet(sh,'teams'), players:m.pickSheet(sh,'players'), u9:m.pickSheet(sh,'players','U9'), slot:t.map(x=>x.slots).join('|'), slot2:t2[0]?.slots};})()""")
    check('n° 335 · import des équipes : l’onglet « Équipes » est proposé (pas le plus gros)', r['teams'] == 1)
    check('n° 335 · import des joueurs : l’onglet des licenciés est proposé', r['players'] == 2)
    check('n° 335 · import des joueurs d’une équipe : l’onglet à son nom est proposé', r['u9'] == 3)
    check('n° 335 · une date de naissance n’est jamais lue comme une heure (plus de « 23 h 59 »)', '23 h 59' not in r['slot'] and '23' not in r['slot'])
    check('n° 335 · une heure seule d’Excel reste une heure (17 h 30)', r['slot2'] == 'Mercredi 17 h 30')

    # import des équipes avec le vrai fichier
    J(pg, "ACTIONS.timport();"); pg.wait_for_timeout(300)
    pg.set_input_files('#tif', XL); pg.wait_for_timeout(1500)
    t = T()
    check('n° 335 · import des équipes du fichier : « Onglet lu » avec Équipes choisi', pg.locator('.sheetbar [data-act=timpsheet][aria-pressed=true]').inner_text().strip() == 'Équipes')
    check('n° 335 · import des équipes : 3 équipes, créneaux justes, aucun « 23 h 59 »', '23 h 59' not in t and pg.locator('[data-timp][data-k=slots]').count() == 3 and 'Mardi 17 h 30 – 19 h' in pg.locator('[data-timp][data-k=slots]').nth(2).input_value())
    pg.locator('.sheetbar [data-act=timpsheet]', has_text='Licenciés').click(); pg.wait_for_timeout(500)
    check('n° 335 · on peut changer d’onglet', pg.locator('.sheetbar [data-act=timpsheet][aria-pressed=true]').inner_text().strip() == 'Licenciés')

    # import des joueurs d'une équipe : onglet au nom de l'équipe
    J(pg, "ACTIONS.import(null,{id:'t-u9'});"); pg.wait_for_timeout(300)
    pg.set_input_files('input[data-impfile]', XL); pg.wait_for_timeout(1500)
    check('n° 335 · « Ajouter des joueurs » de l’U9 : l’onglet U9 est lu', pg.locator('.sheetbar [data-act=impsheet][aria-pressed=true]').inner_text().strip() == 'U9')

    # ---------- n° 334 : Importer le club ----------
    J(pg, "S.casq='president'; S.ptab='equipes'; S.view={type:'espace'}; render();"); pg.wait_for_timeout(400)
    check('n° 334 · Président › Équipes : bouton « Importer le club »', pg.locator('[data-act=cimport]').count() >= 1)
    pg.evaluate("""() => { window.__MATCH = (rows) => { const out=[]; rows.forEach((r,i)=>{ if (r.licence==='XX1000001') out.push({idx:i,player_id:'p-tom',kind:'licence',label:'Tom Dupont',team_name:'U9'});
      if (r.first_name==='Iris') out.push({idx:i,player_id:'p-lily',kind:'possible',label:'Lily Test',team_name:'U11'}); }); return out; }; }""")
    J(pg, "ACTIONS.cimport();"); pg.wait_for_timeout(300)
    pg.set_input_files('#cif', XL); pg.wait_for_timeout(1800)
    t = ' '.join(pg.text_content('#app').split())  # textContent : les équipes repliées comptent aussi
    check('n° 334 · onglets trouvés seuls : joueurs dans « Licenciés », équipes dans « Équipes »', pg.locator('[data-act=cimppsheet][aria-pressed=true]').inner_text().strip() == 'Licenciés' and pg.locator('[data-act=cimptsheet][aria-pressed=true]').inner_text().strip() == 'Équipes')
    nums = [x.strip() for x in pg.locator('.cimpsum .tvnums b').all_inner_texts()]
    check('n° 334 · récapitulatif : 1 équipe à créer (U11 F), 2 déjà là (U9, U13 F du club), 3 nouveaux, 1 déjà sur le site', nums == ['1', '2', '3', '1'])
    check('n° 334 · le joueur au même n° de licence est reconnu « Déjà sur le site »', 'Déjà sur le site' in t)
    check('n° 334 · un joueur qui ressemble à une fiche est « À vérifier », avec le choix', '1 joueur à vérifier' in t and pg.locator('[data-cimpact]').count() == 1)
    check('n° 334 · la ligne en double dans le fichier n’est pas importée', 'En double dans le fichier' in t)
    check('n° 334 · par équipe : « U9 · déjà là · 1 nouveau, 1 déjà sur le site »', 'U9 · déjà là · 1 nouveau, 1 déjà sur le site' in t)
    pg.click('[data-act=cimpok]'); pg.wait_for_timeout(400)
    check('n° 334 · import bloqué tant qu’un joueur est à vérifier', len(pg.evaluate('window.__IMPLOG')) == 0)
    pg.select_option('[data-cimpact]', 'create'); pg.wait_for_timeout(300)
    J(pg, "window.__CALLS.length = 0;")
    pg.click('[data-act=cimpok]'); pg.wait_for_timeout(1200)
    calls = pg.evaluate("window.__CALLS.filter(c=>c[0]==='teams'&&c[1]==='insert').map(c=>c[2])")
    log = pg.evaluate('window.__IMPLOG')
    check('n° 334 · l’équipe manquante est créée avec son créneau (U11 F, mercredi, Salle du Moulin)', len(calls) == 1 and [x['name'] for x in calls[0]] == ['U11 F'] and calls[0][0]['slots'] == 'Mercredi 15 h 30 – 17 h, Salle du Moulin' and calls[0][0]['gender'] == 'Féminine')
    flat = [x for l in log for x in l]
    check('n° 334 · joueurs importés équipe par équipe (3 envois), 5 lignes, la fiche reconnue reliée', len(log) == 3 and len(flat) == 5 and any(x['action'] == 'link' and x['existing'] == 'p-tom' for x in flat))
    check('n° 334 · la fiche reconnue garde sa fiche (relier, pas recréer) et reçoit le n° de licence', any(x['action'] == 'link' and x['licence'] == 'XX1000001' for x in flat))

    pg.goto('http://127.0.0.1:8776/version.json'); check('version.json = bêta 1.13.0', 'bêta 1.13.0' in pg.inner_text('body'))
    b.close()

errs = [e for e in errors if 'favicon' not in e]
for n, ok_ in results:
    print(('  ok    · ' if ok_ else '  ÉCHEC · ') + n)
print(f"\n   {sum(ok_ for _, ok_ in results)} réussis sur {len(results)} tests ciblés 1.13.0")
print('   Erreurs JavaScript : ' + ('aucune' if not errs else '\n     ' + '\n     '.join(errs[:6])))
sys.exit(0 if all(ok_ for _, ok_ in results) and not errs else 1)
