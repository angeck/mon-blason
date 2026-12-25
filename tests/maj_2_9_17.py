#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.9.17 (n° 368 : une fiche de réglages par sport, js/sports.js) :
1. basket et volley gardent leurs réglages ; 2. un sport sans fiche n'est jamais traité comme du basket ;
3. un sport sans Carnet du coach (module éteint) : plus aucune entrée du Carnet, le reste de l'espace Coach est là.
Usage : python3 tests/maj_2_9_17.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools, re, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8817), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))
J = lambda pg, code: pg.evaluate("(async()=>{const c=await import('/js/core.js'); const sp=await import('/js/sports.js'); const {S,render,ACTIONS,hooks,club}=c; " + code + "})()")
CARNET = re.compile(r'Carnet du coach|exercice|tactique|séance|Prépare ta', re.I)

SEANCE = re.compile(r'cette séance|séances (passées|à venir)|après la séance|proposé à tous les clubs', re.I)  # ici « séance » = un entraînement de l'agenda, pas le Carnet ;
# « proposé à tous les clubs » : l'exercice d'exemple du faux client (sans Carnet, un club n'en a aucun à valider)

with sync_playwright() as p:
    b = p.chromium.launch()
    def page(role, size, carnet=True):
        ctx = b.new_context(viewport=size, locale='fr-FR', timezone_id='Europe/Paris')
        ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
        ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
        ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true;")
        pg.goto('http://127.0.0.1:8817/index.html'); pg.wait_for_selector('.tb', timeout=8000)
        J(pg, f"sp.FICHES_SPORT['Basket-ball'].modules.carnet={'true' if carnet else 'false'}; window.__FAKE.memberships.find(m=>m.id==='m1').role='{role}'; await c.refresh(); render(true);")
        pg.wait_for_timeout(500); return pg

    # ---------- 1. les fiches ----------
    pg = page('president', {'width': 1280, 'height': 900})
    r = J(pg, """return {s:sp.SPORTS, ph:sp.sportsEnPhrase(), b:sp.ficheSport('Basket-ball'), v:sp.ficheSport('Volley'), vide:sp.ficheSport('').nom, tous:sp.ficheSport('Tous les sports').nom,
      n:sp.ficheSport('Escrime'), manque:sp.SPORTS.flatMap(s=>['court','mot','rx','ballon','lettre','cats','feds','fedRx','sets','modules','postes','tags','gestes','adverse','plus','poseY','tactique','terrain','petit','balle','depart','departTac','ex'].filter(k=>sp.FICHES_SPORT[s][k]===undefined).map(k=>s+' '+k))}""")
    check('1 · sports ouverts : basket et volley d’abord, puis les suivants', r['s'][:2] == ['Basket-ball', 'Volley-ball'] and r['ph'].startswith('basket') and r['ph'].count(' et ') == 1)
    check('1 · « Volley » retrouve la fiche du volley', r['v']['nom'] == 'Volley-ball' and r['v']['sets'] is True and r['b']['sets'] is False)
    check('1 · chaque fiche est complète', r['manque'] == [])
    sql = open(os.path.join(ROOT, 'supabase', 'beta_2_9_21.sql'), encoding='utf8').read()
    regles = json.loads(re.search(r"select '(\{.*?\n  \})'::jsonb", sql, re.S).group(1))  # un script plus récent qui refait sport_rules() : changer ce nom de fichier
    cats = J(pg, "return Object.fromEntries(sp.SPORTS.map(s=>[s, sp.ficheSport(s).cats]))")
    ANCIENS = {'U17', 'U20'}  # anciens noms, gardés dans la base seulement
    check('1 · mêmes sports et mêmes catégories dans l’application et dans la base', {s: set(c) for s, c in cats.items()} == {s: set(c) - (ANCIENS - set(cats.get(s, []))) for s, c in regles.items()})
    check('1 · chaque ballon a son dessin', all(os.path.exists(os.path.join(ROOT, 'img', f"ballon-{r[k]['ballon']}.svg")) for k in 'bv'))
    check('1 · sans sport, ou « Tous les sports » : basket, comme avant', r['vide'] == r['tous'] == 'Basket-ball')

    # ---------- 2. un sport sans fiche ----------
    check('2 · sport sans fiche : ni poste, ni Carnet, ni classement, ni panier', r['n']['court'] == 'Escrime' and r['n']['postes'] == [] and not r['n']['modules']['carnet'] and not r['n']['modules']['classement'] and 'circle' not in r['n']['terrain'])
    J(pg, "club().sport='Escrime'; S.view=null; render(true);"); pg.wait_for_timeout(200)
    t = J(pg, "const u=await import('/js/ui.js'), b=await import('/js/b110.js'); return {ball:u.ballName('Escrime'), foot:u.ballName('Football'), fed:b.fedOf('ffvb'), ufo:b.fedOf('Ufolep'), iss:b.fedIssues({sport:'Volley-ball',federation:'FFBB'},[]), iss2:b.fedIssues({sport:'Basket-ball',federation:'FFVolley'},[]), ex:c.sportEx('lead')}")
    check('2 · ballon de la marque pour un sport sans dessin, ballon de foot pour le foot', t['ball'] == 'mypocketclub-etoile' and t['foot'] == 'foot')
    check('2 · l’exemple d’un champ ne parle pas de basket', 'basket' not in t['ex'].lower())
    check('2 · fédération d’un autre sport : mêmes phrases qu’avant', t['fed'] == 'FFVolley' and t['ufo'] == 'UFOLEP' and t['iss'] == ['La FFBB est la fédération du basket, et ton club est un club de volley.'] and t['iss2'] == ['La FFVolley est la fédération du volley, et ton club est un club de basket.'])

    # ---------- 3. Carnet du coach éteint ----------
    for role in ['coach', 'president']:
        for size, nm in [({'width': 390, 'height': 844}, 'tel'), ({'width': 820, 'height': 1180}, 'tablette'), ({'width': 1280, 'height': 900}, 'pc')]:
            seen = {}
            for on in [True, False]:
                pg = page(role, size, on)
                txt = ''
                for tab in range(5):
                    J(pg, f"S.view=null; S.tab={tab}; render(true);"); pg.wait_for_timeout(80); txt += pg.inner_text('body') + '\n'
                for i in range(J(pg, "return c.casquettes().length")):
                    J(pg, f"S.view=null; S.stack=[]; ACTIONS.casq(null,{{v:c.casquettes()[{i}].k}}); render(true);"); pg.wait_for_timeout(80); txt += pg.inner_text('body') + '\n'
                J(pg, "const t=c.coachTeams?c.coachTeams()[0]:null; if(t){ACTIONS.tsopen(null,{id:t})}"); pg.wait_for_timeout(120); txt += pg.inner_text('body') + '\n'
                ev = J(pg, "return S.events.filter(e=>!e.cancelled).slice(0,12).map(e=>e.id)")
                for e in ev: J(pg, f"S.view={{type:'event',id:'{e}'}}; render(true);"); pg.wait_for_timeout(30); txt += pg.inner_text('body') + '\n'
                if not on and SHOTS and role == 'coach': os.makedirs(SHOTS, exist_ok=True); J(pg, "S.view=null; S.stack=[]; ACTIONS.casq(null,{v:c.casquettes().find(x=>/coach/.test(x.k)).k}); render(true);"); pg.wait_for_timeout(200); pg.screenshot(path=os.path.join(SHOTS, f'carnet-off-{nm}.png'))
                seen[on] = sorted({l.strip()[:90] for l in txt.split('\n') if CARNET.search(l) and not SEANCE.search(l)}); heures = 'Mes heures' in txt
            print(role, nm, 'reste :', seen[False])
            check(f'3 · {role} · {nm} : le Carnet est là quand il est ouvert', len(seen[True]) > 0)
            check(f'3 · {role} · {nm} : plus aucune entrée du Carnet quand il est fermé', seen[False] == [])
            if role == 'coach': check(f'3 · coach · {nm} : « Mes heures » reste', heures)
    b.close()
for n, ok in results: print('OK    ' if ok else 'ÉCHEC ', n)
for e in errors[:5]: print('ERREUR', e[:200])
print(f"{sum(ok for _, ok in results)}/{len(results)} réussis, {len(errors)} erreur(s) de page"); sys.exit(0 if all(ok for _, ok in results) and not errors else 1)
