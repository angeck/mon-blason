#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 1.9.8 (règle vitrine du 1er décembre (11 h 19)), sans relancer toute la suite.
Usage : python3 tests/maj_1_9_7.py   (même faux client que tests/ecrans.py ; dans ecrans.py, seuls la version du pied de page et le test n° 317 ont changé)."""
import http.server, os, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8768), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())

    def page():
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true")
        pg.goto('http://127.0.0.1:8768/index.html'); pg.wait_for_selector('.tb', timeout=8000)
        pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; render();})()")
        return pg

    # ---------- règle de Gaël : bloc vitrine du président seul, pastille et tuile = les demandes de la personne ----------
    pg = page()
    has = lambda t: t.lower() in pg.inner_text('#app').lower()
    def act(sel): pg.click(sel, timeout=4000); pg.wait_for_timeout(300)
    pg.evaluate("window.__FAKE.memberships.push({ id: 'm10', club_id: 'c-1', user_id: 'u-me', role: 'president', status: 'active' })")
    act('[data-act=tab][data-i="0"]'); act('[data-act=refresh]'); act('[data-act=espace]'); act('[data-act=casq][data-v=president]')
    tn = lambda: int(''.join(ch for ch in (pg.inner_text('[data-act=ptab][data-v=demandes]') or '') if ch.isdigit()) or 0)
    act('[data-act=ptab][data-v=ensemble]'); n0 = tn()
    pg.evaluate("""(async()=>{const {hooks,render}=await import('/js/core.js'); window.__FAKE.vitrine_requests = [
      { id: 'vr-1', club_id: 'c-1', kind: 'essai', to_user: 'u-me', full_name: 'Léa Pourmoi', contact: 'lea@exemple.invalid', team_name: 'U13', birth_year: 2014, message: 'Bonjour', read_at: null, created_at: new Date().toISOString() },
      { id: 'vr-2', club_id: 'c-1', kind: 'ecrire', to_user: 'u-autre', full_name: 'Marc Pourunautre', contact: 'marc@exemple.invalid', subject: 'Question', message: 'Salut', read_at: null, created_at: new Date().toISOString() }];
      hooks.vitrineReset && hooks.vitrineReset(); render(true);})()"""); pg.wait_for_timeout(500)
    check('pastille « Demandes » : ne compte que la demande adressée à la personne (1 sur 2)', tn() == n0 + 1)
    check('tuile « Demandes à valider » : « 1 demande de la vitrine », pas 2', has('1 demande de la vitrine') and not has('2 demandes de la vitrine'))
    act('[data-act=ptab][data-v=demandes]')
    check('Président › Demandes : le bloc montre les deux demandes non traitées, avec la phrase sur la pastille', has('Demandes de la vitrine') and has('Léa Pourmoi') and has('Marc Pourunautre') and has('seules celles qui te sont adressées'))
    pg.evaluate("""(async()=>{const {S,hooks,render}=await import('/js/core.js'); window.__FAKE.vitrine_requests.forEach((r) => r.to_user = 'u-me'); hooks.vitrineReset && hooks.vitrineReset(); render(true);})()"""); pg.wait_for_timeout(500)
    check('toutes adressées à la personne : la phrase sur la pastille disparaît et la pastille compte 2', not has('seules celles qui te sont adressées') and tn() == n0 + 2)
    pg.evaluate("""(async()=>{const {S,hooks,render}=await import('/js/core.js'); window.__FAKE.vitrine_requests.forEach((r) => r.to_user = null); hooks.vitrineReset && hooks.vitrineReset(); render(true);})()"""); pg.wait_for_timeout(500)
    check('sans destinataire : c’est le président qui les voit et les compte', tn() == n0 + 2)
    pg.close()
    pgv = ctx.new_page(); pgv.goto('http://127.0.0.1:8768/version.json'); check('version.json = bêta 1.9.8', 'bêta 1.9.8' in pgv.inner_text('body')); pgv.close()
    b.close()
srv.shutdown()
errs = [e for e in errors if 'favicon' not in e and 'Failed to load resource' not in e]
for n, ok in results:
    print(('  ok    · ' if ok else '  ÉCHEC · ') + n)
print(f"\n   {sum(ok for _, ok in results)} réussis sur {len(results)} tests ciblés 1.9.8")
print('   Erreurs JavaScript : ' + (' | '.join(errs) if errs else 'aucune'))
sys.exit(0 if all(ok for _, ok in results) and not errs else 1)
