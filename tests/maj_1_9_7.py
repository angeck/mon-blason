#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 1.9.7 (n° 318, 321, 322, « Vos données » 1.21), sans relancer toute la suite.
Usage : python3 tests/maj_1_9_7.py   (même faux client que tests/ecrans.py ; dans ecrans.py, seuls la version du pied de page et le test n° 317 ont changé)."""
import http.server, os, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8767), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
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
        pg.goto('http://127.0.0.1:8767/index.html'); pg.wait_for_selector('.tb', timeout=8000)
        pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; render();})()")
        return pg

    # ---------- n° 318 : demandes de la vitrine dans Président › Demandes ----------
    pg = page()
    has = lambda t: t.lower() in pg.inner_text('#app').lower()
    def act(sel): pg.click(sel, timeout=4000); pg.wait_for_timeout(300)
    pg.evaluate("window.__FAKE.memberships.push({ id: 'm10', club_id: 'c-1', user_id: 'u-me', role: 'president', status: 'active' })")
    act('[data-act=tab][data-i="0"]'); act('[data-act=refresh]'); act('[data-act=espace]'); act('[data-act=casq][data-v=president]')
    tn = lambda: int(''.join(ch for ch in (pg.inner_text('[data-act=ptab][data-v=demandes]') or '') if ch.isdigit()) or 0)
    act('[data-act=ptab][data-v=ensemble]'); n0 = tn()
    pg.evaluate("""(async()=>{const {hooks,render}=await import('/js/core.js'); window.__FAKE.vitrine_requests = [
      { id: 'vr-1', club_id: 'c-1', kind: 'essai', full_name: 'Léa Essai', contact: 'lea@exemple.invalid', team_name: 'U13', birth_year: 2014, message: 'Bonjour', read_at: null, created_at: new Date().toISOString() },
      { id: 'vr-2', club_id: 'c-1', kind: 'ecrire', full_name: 'Marc Déjàlu', contact: 'marc@exemple.invalid', subject: 'Question', message: 'Salut', read_at: new Date().toISOString(), created_at: new Date().toISOString() }];
      window.__RPC.vitrine_request_read = ({ p_id }) => { const r = window.__FAKE.vitrine_requests.find((x) => x.id === p_id); if (r) r.read_at = new Date().toISOString(); return null; };
      hooks.vitrineReset && hooks.vitrineReset(); render(true);})()"""); pg.wait_for_timeout(500)
    check('n° 318 : la pastille de l’onglet « Demandes » compte la demande de la vitrine non traitée (pas celle déjà traitée)', tn() == n0 + 1)
    check('n° 318 : la tuile « Demandes à valider » de la Vue d’ensemble cite la demande de la vitrine', has('1 demande de la vitrine'))
    act('[data-act=ptab][data-v=demandes]')
    check('n° 318 : Président › Demandes montre « Demandes de la vitrine », la demande non traitée seulement', has('Demandes de la vitrine') and has('Léa Essai') and not has('Marc Déjàlu') and pg.locator('#vitreqd ~ .card [data-act=vitread]').count() == 1)
    act('#vitreqd ~ .card [data-act=vitread]')
    check('n° 318 : « Traitée » la retire de Demandes et la pastille redescend', not has('Demandes de la vitrine') and tn() == n0)
    act('[data-act=ptab][data-v=vitrine]'); pg.wait_for_timeout(400)
    check('n° 318 : l’onglet Vitrine garde les deux demandes (« Demandes reçues »)', has('Demandes reçues') and has('Léa Essai') and has('Marc Déjàlu'))
    # « Vos données » 1.21
    pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); S.view = { type: 'legal', id: 'politique' }; render();})()"); pg.wait_for_timeout(400)
    full = (pg.text_content('#app') or '').lower()  # le texte complet est dans des blocs repliés
    check('« Vos données » 1.21 : fiche du suivi commercial créée par une demande de test, base légale et durée', has('version 1.21') and 'suivi commercial' in full and 'au plus 3 ans après le dernier échange' in full)
    pg.close()

    # ---------- n° 321 et 322 : espace admin ----------
    pg8 = page()
    t8 = lambda: pg8.inner_text('#app').lower()
    g8 = lambda js: (pg8.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); " + js + "; render();})()"), pg8.wait_for_timeout(300))
    g8("window.__ADMTEST = []; S.isAdmin = true; S.adminAcct = true; S.clubId = null; S.view = null; S.stack = []; S.admTab = 'home'")
    pg8.click('.admtb [data-k=todo]'); pg8.wait_for_timeout(800)
    n8 = lambda: int(''.join(ch for ch in pg8.inner_text('.admtb [data-k=todo]') if ch.isdigit()) or 0)
    n8a = n8()
    g8("window.__ADMTEST = [{ id: 'tq9', club: 'AS Essai', sport: 'Volley', role: 'Président', email: 'jo@exemple.invalid', at: '2026-11-30T18:00:00Z' }]; S.admTest = window.__ADMTEST.slice()")
    check('n° 317 (rappel) : une demande de test = la pastille « À traiter » augmente', n8() == n8a + 1 and 'demandes de test · 1' in t8())
    pg8.click('.card.yellow [data-act=admtests]'); pg8.wait_for_timeout(500)
    check('n° 321 : « Demandes de test » (carte À traiter) ouvre la page des demandes, avec « Écrire » et « Fait »', 'demandes de test' in t8() and 'as essai' in t8() and pg8.locator('[data-testreq=tq9] a[href^=mailto]').count() == 1 and pg8.locator('[data-testreq=tq9] [data-act=admtestdone]').count() == 1)
    pg8.click('[data-testreq=tq9] [data-act=admtestdone]'); pg8.wait_for_timeout(300)
    check('n° 321 : « Fait » enregistre la demande comme faite', pg8.evaluate('window.__ADMTESTDONE') == 'tq9')
    g8("window.__ADMTEST = []"); pg8.click('header [data-act=back]'); pg8.wait_for_timeout(500)
    check('n° 322 : retour dans l’espace admin : la pastille « À traiter » redescend aussitôt', pg8.locator('.admtb').count() == 1 and n8() == n8a)
    # n° 322 : même chose au retour des demandes de schéma (la base dit 1 de moins)
    pg8.evaluate("window.__OV0 = window.__RPC.admin_overview; window.__RPC.admin_overview = () => ({ ...window.__OV0(), schemas: 1 })")
    pg8.click('.admtb [data-k=home]'); pg8.wait_for_timeout(600); pg8.click('.admtb [data-k=todo]'); pg8.wait_for_timeout(600)
    n8b = n8()
    pg8.click('[data-act=cschemas] >> nth=0'); pg8.wait_for_timeout(400)
    pg8.evaluate("window.__RPC.admin_overview = () => ({ ...window.__OV0(), schemas: 0 })")
    pg8.click('header [data-act=back]'); pg8.wait_for_timeout(500)
    check('n° 322 : retour des demandes de schéma : « À traiter » relu tout de suite (1 de moins)', n8() == n8b - 1)
    pg8.click('[data-act=admtests] >> nth=0'); pg8.wait_for_timeout(400)
    check('n° 321 : le bouton du bloc « Demandes » ouvre la même page, vide', 'aucune demande de test' in t8())
    pg8.click('header [data-act=back]'); pg8.wait_for_timeout(300)
    pg8.close()
    pgv = ctx.new_page(); pgv.goto('http://127.0.0.1:8767/version.json'); check('version.json = bêta 1.9.7', 'bêta 1.9.7' in pgv.inner_text('body')); pgv.close()
    b.close()
srv.shutdown()
errs = [e for e in errors if 'favicon' not in e and 'Failed to load resource' not in e]
for n, ok in results:
    print(('  ok    · ' if ok else '  ÉCHEC · ') + n)
print(f"\n   {sum(ok for _, ok in results)} réussis sur {len(results)} tests ciblés 1.9.7")
print('   Erreurs JavaScript : ' + (' | '.join(errs) if errs else 'aucune'))
sys.exit(0 if all(ok for _, ok in results) and not errs else 1)
