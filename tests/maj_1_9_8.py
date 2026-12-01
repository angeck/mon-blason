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
    # ---------- agenda « Mon agenda / Le club » (Gaël, 1er décembre, 12 h 55 et 13 h 00) ----------
    pa = page()
    ta = lambda: pa.inner_text('#app').lower()
    pa.evaluate("""(()=>{ const soon = new Date(Date.now() + 3*864e5).toISOString();
      window.__CALLS_CM = 0;
      window.__RPC.club_matches = ({ p_club }) => { window.__CALLS_CM++; return [
        { id: 'cm-1', club_id: p_club, audience: 'team', type: 'Match', title: 'Match U17 contre Lardy', starts_at: soon, place: 'Gymnase Jean Moulin', opponents: 'Lardy', at_home: true, cancelled: false, team_ids: ['t-u17'], team_names: ['U17'], scores: null },
        { id: 'cm-2', club_id: p_club, audience: 'team', type: 'Tournoi', title: 'Tournoi Seniors', starts_at: soon, place: 'Étampes', opponents: '', at_home: false, cancelled: false, team_ids: ['t-sen'], team_names: ['Seniors'], scores: null }]; };
      window.__FAKE.events.push({ id: 'e-ag', club_id: 'c-1', audience: 'club', team_ids: [], people: [], type: 'AG', title: 'Assemblée générale', starts_at: soon, place: 'Club house', opponents: '', series_id: null, cancelled: false, created_by: 'u-pres', convoked: [], with_supporters: false });
    })()""")
    pa.click('[data-act=tab][data-i="0"]'); pa.wait_for_timeout(200); pa.click('[data-act=refresh]'); pa.wait_for_timeout(400)
    pa.click('[data-act=tab][data-i="1"]'); pa.wait_for_timeout(400)
    check('Agenda : deux boutons « Mon agenda » (choisi) et « Le club », au-dessus des filtres existants', pa.locator('[data-act=agscope][data-v=moi][aria-pressed=true]').count() == 1 and pa.locator('[data-act=agscope][data-v=club]').count() == 1 and pa.locator('[data-act=agf][data-v=Masqués]').count() == 1)
    check('Mon agenda : l’AG du club y est (tout ce qui te concerne), pas les matchs des autres équipes', 'assemblée générale' in ta() and 'match u17 contre lardy' not in ta())
    pa.click('[data-act=agscope][data-v=club]'); pa.wait_for_timeout(500)
    check('Le club : matchs et tournois des autres équipes, avec le nom de l’équipe', 'match u17 contre lardy' in ta() and 'tournoi seniors' in ta() and 'u17' in ta() and 'à l’extérieur' in ta())
    check('Le club : les matchs des autres équipes sont en lecture seule (pas de page, pas de réponse)', pa.locator('[data-clubev=cm-1] [data-act]').count() == 0)
    check('Le club : filtres Tous, Matchs, Événements (pas Entraînements ni Masqués)', pa.locator('[data-act=agf]').count() == 3 and pa.locator('[data-act=agf][data-v=Entraînements]').count() == 0)
    check('Le club : les entraînements n’y sont pas', 'entraînement' not in ' '.join(pa.locator('#app .ev .t').all_inner_texts()).lower())
    pa.click('[data-act=agf][data-v=Événements]'); pa.wait_for_timeout(300)
    check('Le club › Événements : l’AG, sans les matchs', 'assemblée générale' in ta() and 'match u17 contre lardy' not in ta())
    pa.click('[data-act=agscope][data-v=moi]'); pa.wait_for_timeout(300)
    check('retour à Mon agenda : les matchs des autres équipes disparaissent', 'match u17 contre lardy' not in ta() and pa.evaluate("window.__CALLS_CM") >= 1)
    pa.close()
    pgv = ctx.new_page(); pgv.goto('http://127.0.0.1:8768/version.json'); VER = open(os.path.join(ROOT, 'version.json')).read().split('"')[3]; check('version.json = ' + VER + ' (1.9.8 ou plus)', VER >= 'bêta 1.9.8' and VER in pgv.inner_text('body')); pgv.close()
    b.close()
srv.shutdown()
errs = [e for e in errors if 'favicon' not in e and 'Failed to load resource' not in e]
for n, ok in results:
    print(('  ok    · ' if ok else '  ÉCHEC · ') + n)
print(f"\n   {sum(ok for _, ok in results)} réussis sur {len(results)} tests ciblés 1.9.8")
print('   Erreurs JavaScript : ' + (' | '.join(errs) if errs else 'aucune'))
sys.exit(0 if all(ok for _, ok in results) and not errs else 1)
