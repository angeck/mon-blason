#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 1.15.1 (claude/20 n° 337 : « Effectif » = un onglet, jamais un sous-onglet).
Usage : python3 tests/maj_1_15_1.py (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, threading, functools, re
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8778), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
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
        pg.goto('http://127.0.0.1:8778/index.html'); pg.wait_for_selector('.tb', timeout=8000)
        J(pg, "const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; const F=window.__FAKE; " + pre + "; render();")
        pg.click('[data-act=refresh]'); pg.wait_for_timeout(800)
        return pg
    T = lambda pg: pg.inner_text('#app').lower()
    PRES = "F.memberships.find(m=>m.id==='m1').role='president'"
    main_tabs = lambda pg: [x.strip() for x in pg.locator('main nav.ttabs button, .hd nav.ttabs button').all_inner_texts()]

    for w, nom in ((390, 'téléphone'), (820, 'tablette'), (1280, 'ordinateur')):
        pg = page(w, PRES)
        J(pg, "S.casq='president'; S.ptab='equipes'; S.view={type:'espace'}; render();"); pg.wait_for_timeout(500)
        tabs = [re.sub(r'\s*\d+$', '', x.strip()) for x in pg.locator('nav.ttabs[aria-label="Espace du président"] button').all_inner_texts()]
        check(f'{nom} · Président : onglet Effectif juste après Équipes', tabs[:1] == ['Vue d’ensemble'] and 'Effectif' in tabs and tabs.index('Effectif') == tabs.index('Équipes') + 1)
        check(f'{nom} · Président › Équipes : plus de bouton « Équipes / Joueurs »', pg.locator('[data-act=eqview]').count() == 0 and 'effectif du club' not in T(pg))
        check(f'{nom} · Président › Équipes : « Créer une équipe » reste en haut', pg.locator('.eqtop [data-act=tcreateopen]').count() == 1)
        pg.locator('[data-act=ptab][data-v=effectif]').first.dispatch_event('click'); pg.wait_for_timeout(500)
        t = T(pg)
        check(f'{nom} · Président › Effectif : l’effectif du club (licences, recherche, joueurs)', 'joueurs, licences et cotisations' in t and ('lily' in t or '4 joueurs' in t))
        check(f'{nom} · Président › Effectif : l’onglet est marqué', pg.locator('[data-act=ptab][data-v=effectif][aria-current=page]').count() >= 1)
        if w >= 600:
            check(f'{nom} · bandeau de gauche : entrée Effectif dans le rôle Président', pg.locator('.tb .rsub [data-act=ptab][data-v=effectif]').count() == 1)

    # ---------- espace Technique (directeur technique) ----------
    pg = page(1280, PRES)
    r = J(pg, """S.areas=['technique']; const o=hooks.fnSpace('Directeur technique', false); const tabs=[...o.tabs.matchAll(/data-v="([^"]+)"/g)].map(x=>x[1]);
      const key='v:Directeur technique'; S.ftabs=S.ftabs||{}; S.ftabs[key]='equipes'; const eq=hooks.fnSpace('Directeur technique', false).body;
      S.ftabs[key]='effectif'; const ef=hooks.fnSpace('Directeur technique', false).body; S.ftabs[key]=null;
      return {tabs, eq: eq.includes('data-blk="joueurs"'), ef: ef.includes('data-blk="joueurs"'), efAdd: ef.includes('Ajouter des joueurs'), eqAdd: eq.includes('Ajouter des joueurs')};""")
    check('Technique : onglets Aperçu · Équipes · Effectif · Exercices · Ententes', r['tabs'][:5] == ['ap_technique', 'equipes', 'effectif', 'exos', 'ententes'])
    check('Technique › Équipes : plus de bloc « Effectif du club » ni « Ajouter des joueurs »', not r['eq'] and not r['eqAdd'])
    check('Technique › Effectif : l’effectif du club et « Ajouter des joueurs »', r['ef'] and r['efAdd'])

    pg.goto('http://127.0.0.1:8778/version.json'); check('version.json = bêta 1.15.1 ou plus récente', re.search(r'bêta 1\.(15\.[1-9]|1[6-9]|[2-9]\d)', pg.inner_text('body')))
    b.close()

errs = [e for e in errors if 'favicon' not in e]
for n, ok_ in results:
    print(('  ok    · ' if ok_ else '  ÉCHEC · ') + n)
if errs: print('\n   erreurs de la page :', *errs[:8], sep='\n   ')
print(f"\n   {sum(ok_ for _, ok_ in results)} réussis sur {len(results)} tests ciblés 1.15.1")
