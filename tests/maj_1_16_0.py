#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 1.16.0 (score de la fédération dans l’agenda, un match ouvre le classement, onglets du vice-président et du gestionnaire).
Usage : python3 tests/maj_1_15_1.py (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, threading, functools, re
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8781), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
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
        pg.goto('http://127.0.0.1:8781/index.html'); pg.wait_for_selector('.tb', timeout=8000)
        J(pg, "const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; const F=window.__FAKE; " + pre + "; render();")
        pg.click('[data-act=refresh]'); pg.wait_for_timeout(800)
        return pg
    T = lambda pg: pg.inner_text('#app').lower()
    tabs_of = lambda pg: [re.sub(r'\s*\d+$', '', x.strip()) for x in pg.locator('main nav.ttabs button, .hd nav.ttabs button').all_inner_texts()]

    # ---------- vice-président : les onglets du président, sans Vitrine ----------
    VP = "const m=F.memberships.find(m=>m.id==='m1'); m.role='bureau'; m.fonction='Vice-président'; m.team_id=null; F.memberships=F.memberships.filter(x=>!(x.user_id===m.user_id && x.role==='coach'))"
    for w, nom in ((390, 'téléphone'), (1280, 'ordinateur')):
        pg = page(w, VP)
        J(pg, "S.casq='f:Vice-président'; S.ptab=null; S.view={type:'espace'}; render();"); pg.wait_for_timeout(500)
        tb = [re.sub(r'\s*\d+$', '', x.strip()) for x in pg.locator('nav.ttabs[aria-label="Espace du vice-président"] button').all_inner_texts()]
        check(f'{nom} · vice-président : Vue d’ensemble · Demandes · Bureau · Équipes · Effectif · Réglages · Journal', tb == ['Vue d’ensemble', 'Demandes', 'Bureau', 'Équipes', 'Effectif', 'Réglages', 'Journal'])
        pg.locator('nav.ttabs [data-act=ptab][data-v=equipes]').first.dispatch_event('click'); pg.wait_for_timeout(400)
        check(f'{nom} · vice-président › Équipes : reste dans son rôle (pas le rôle Président)', J(pg, "return S.casq") == 'f:Vice-président' and pg.locator('[data-act=tsopen]').count() >= 1)
        pg.locator('nav.ttabs [data-act=ptab][data-v=effectif]').first.dispatch_event('click'); pg.wait_for_timeout(400)
        check(f'{nom} · vice-président › Effectif : l’effectif du club', 'joueurs, licences et cotisations' in T(pg))
        pg.locator('nav.ttabs [data-act=ptab][data-v=bureau]').first.dispatch_event('click'); pg.wait_for_timeout(400)
        check(f'{nom} · vice-président › Bureau : sans « Nommer » ; depuis la 1.17.0, les fonctions de ses accès s’ouvrent (pas la vitrine)', pg.locator('[data-act=fonctions]').count() == 0 and pg.locator('.fgrid [data-act=fview]').count() >= 3 and pg.locator('.fgrid [data-act=fview][data-v="Responsable vitrine"]').count() == 0)
        pg.locator('nav.ttabs [data-act=ptab][data-v=reglages]').first.dispatch_event('click'); pg.wait_for_timeout(400)
        t = T(pg)
        check(f'{nom} · vice-président › Réglages : fiche du club, sans zone sensible ni droits', pg.locator('[data-clubid]').count() == 1 and pg.locator('#cdel, [data-act=poffer], [data-clubset=coach_sees_fees], [data-clubset=public_listed]').count() == 0 and 'transférer la présidence' not in t)
        J(pg, "S.ptab='vitrine'; render();"); pg.wait_for_timeout(300)
        check(f'{nom} · vice-président : pas d’onglet Vitrine (retour à la Vue d’ensemble)', pg.locator('nav.ttabs [data-act=ptab][data-v=ensemble][aria-current=page]').count() >= 1)

    # ---------- gestionnaire de l'appli ----------
    GE = "const m=F.memberships.find(m=>m.id==='m1'); m.role='bureau'; m.fonction=\"Gestionnaire de l'appli\"; m.team_id=null; F.memberships=F.memberships.filter(x=>!(x.user_id===m.user_id && x.role==='coach')); window.__AREAS=['technique','evenements','communication','vitrine']"
    for w, nom in ((390, 'téléphone'), (1280, 'ordinateur')):
        pg = page(w, GE)
        J(pg, "S.casq=\"f:Gestionnaire de l'appli\"; S.view={type:'espace'}; render();"); pg.wait_for_timeout(500)
        tb = [x.strip() for x in pg.locator('nav.ttabs[aria-label^="Espace"] button').all_inner_texts()]
        check(f'{nom} · gestionnaire : Aperçu · Équipes · Effectif · Exercices · Ententes · Événements · Annonces · Vitrine · Membres', tb[:9] == ['Aperçu', 'Équipes', 'Effectif', 'Exercices', 'Ententes', 'Événements', 'Annonces', 'Vitrine', 'Membres'] and tb.count('Aperçu') == 1)
        pg.locator('nav.ttabs [data-act=ftab][data-v=membres]').first.dispatch_event('click'); pg.wait_for_timeout(400)
        check(f'{nom} · gestionnaire › Membres : la liste des membres', pg.locator('nav.ttabs [data-v=membres][aria-current=page]').count() >= 1 and 'membres' in T(pg))
        pg.locator('nav.ttabs [data-act=ftab][data-v=effectif]').first.dispatch_event('click'); pg.wait_for_timeout(400)
        check(f'{nom} · gestionnaire › Effectif : l’effectif du club', pg.locator('[data-blk=joueurs]').count() == 1)

    # ---------- Agenda « Le club » : un match d'une autre équipe ouvre la page de son équipe ----------
    pg = page(390)
    J(pg, """window.__RPC.club_matches = () => [{ id: 'ev-other', club_id: S.clubId, audience: 'team', type: 'Match', title: 'Match U15', starts_at: new Date(Date.now() + 3 * 864e5).toISOString(), duration_min: 120, all_day: false, place: 'Salle Fictive', opponents: 'Les Inventés', at_home: true, cancelled: false, team_ids: ['t-u15'], scores: null, team_names: ['U15'] }];
      hooks.agClubReset(); S.agScope = 'club'; S.tab = 1; S.view = null; render();"""); pg.wait_for_timeout(700)
    check('Le club : le match d’une autre équipe se touche', pg.locator('.ev[data-act=clubmatch][data-id=t-u15]').count() == 1)
    pg.locator('.ev[data-act=clubmatch]').first.click(); pg.wait_for_timeout(600)
    check('Le club : toucher le match ouvre l’onglet Équipe sur U15', J(pg, "return [S.tab, S.teamSel]") == [3, 't-u15'])

    # ---------- page d'un match : bouton vers le classement de l'équipe ----------
    r = J(pg, """const e = S.events.find((x) => (x.team_ids || []).length); if (!e) return null; e.type = 'Match';
      hooks.standings = () => ({ [e.team_ids[0]]: { rows: [{ r: 2, team: 'Nous', pts: 6, me: true }, { r: 1, team: 'Eux', pts: 8 }] } });
      S.view = { type: 'event', id: e.id }; render(); return e.team_ids[0];""")
    pg.wait_for_timeout(400)
    check('page d’un match : bouton « Classement de … » quand le classement est connu', r and pg.locator(f'[data-act=clubmatch][data-id="{r}"]').count() == 1 and '2e sur 2' in T(pg))

    pg.goto('http://127.0.0.1:8781/version.json'); check('version.json = bêta 1.16.0 ou plus récente', re.search(r'bêta 1\.(1[6-9]|[2-9]\d)', pg.inner_text('body')))
    b.close()

errs = [e for e in errors if 'favicon' not in e]
for n, ok_ in results:
    print(('  ok    · ' if ok_ else '  ÉCHEC · ') + n)
if errs: print('\n   erreurs de la page :', *errs[:8], sep='\n   ')
print(f"\n   {sum(ok_ for _, ok_ in results)} réussis sur {len(results)} tests ciblés 1.16.0")
