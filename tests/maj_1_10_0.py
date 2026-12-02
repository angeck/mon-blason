#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 1.10.0 (fiche joueur, photo, cartes de l'équipe, gestionnaire (claude/75)), sans relancer toute la suite.
Usage : python3 tests/maj_1_9_7.py   (même faux client que tests/ecrans.py ; dans ecrans.py, seuls la version du pied de page et le test n° 317 ont changé)."""
import http.server, os, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8769), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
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
        pg.goto('http://127.0.0.1:8769/index.html'); pg.wait_for_selector('.tb', timeout=8000)
        pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; render();})()")
        return pg

    pg = page()
    t = lambda: pg.inner_text('#app').lower()
    def ev(js): pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); " + js + "; render();})()"); pg.wait_for_timeout(500)
    # données de test inventées
    pg.evaluate("""window.__PSTATS = { 'p-lily': { season: '2026-2027', train: { n: 4, ok: 3, late: 1 }, match: { n: 2, ok: 2, late: 0 } } };
      window.__FAKE.player_history = [{ player_id: 'p-lily', team_id: 't-u11', team_name: 'U11', season: '2026-2027', since: new Date().toISOString() }];
      window.__TCARDS = { 't-u11': [{ player_id: 'p-lily', num: 10, position: 'Meneur', photo: null }], 't-u9': [{ player_id: 'p-tom', num: 4, position: 'Pivot', photo: null }] };""")
    pg.click('[data-act=refresh]'); pg.wait_for_timeout(600)

    # ---------- fiche de Lily, vue par son parent ----------
    ev("S.view = { type: 'player', id: 'p-lily' }")
    check('fiche : présence de la saison séparée (entraînements 75 %, 1 retard ; matchs 100 %)', 'présence' in t() and '75 %' in t() and '1 retard' in t() and '100 %' in t() and 'entraînements' in t() and 'matchs' in t())
    check('fiche : historique « Au club » avec l’équipe et la saison', 'au club' in t() and 'saison 2026-2027' in t())
    check('fiche : l’accord « Photo sur la fiche » est dans les autorisations, modifiable par le parent', pg.locator('[data-act=consent][data-k=photo]').count() == 1)
    check('fiche : sans accord, pas de bouton photo, seulement l’explication', pg.locator('[data-pphoto]').count() == 0 and 'donne l’accord dans « autorisations »' in t())
    pg.click('[data-act=consent][data-k=photo]'); pg.wait_for_timeout(500)
    check('accord photo donné : il est enregistré sur la fiche', pg.evaluate("!!window.__FAKE.players.find(p => p.id === 'p-lily').consents.photo.ok"))
    check('accord photo donné : bouton « Ajouter une photo »', pg.locator('[data-pphoto=p-lily]').count() == 1 and 'ajouter une photo' in t())
    png = os.path.join(ROOT, 'img', 'icon-192.png') if os.path.exists(os.path.join(ROOT, 'img', 'icon-192.png')) else None
    if not png:
        import glob; png = (glob.glob(os.path.join(ROOT, 'img', '*.png')) + glob.glob(os.path.join(ROOT, '*.png')))[0]
    pg.set_input_files('[data-pphoto=p-lily]', png); pg.wait_for_timeout(1200)
    check('photo : réduite puis envoyée dans l’espace privé, au bon endroit, en JPEG', pg.evaluate("window.__CALLS.some(c => c[0] === 'upload' && c[1] === 'player-photos' && c[2] === 'p-lily/photo.jpg' && c[3].contentType === 'image/jpeg')"))
    check('photo : enregistrée sur la fiche et affichée', pg.evaluate("window.__FAKE.players.find(p => p.id === 'p-lily').photo_path === 'p-lily/photo.jpg'") and pg.locator('img.pphoto').count() >= 1)
    pg.click('[data-act=consent][data-k=photo]'); pg.wait_for_timeout(700)
    check('accord retiré : la photo est effacée (fichier et fiche)', pg.evaluate("window.__CALLS.some(c => c[0] === 'remove' && c[1] === 'player-photos') && !window.__FAKE.players.find(p => p.id === 'p-lily').photo_path"))

    # ---------- formulaire : poste, taille ----------
    check('formulaire : poste (liste du sport) et taille de vêtement', pg.locator('#fx2').count() == 1 and pg.locator('#fx3').count() == 1)
    pg.select_option('#fx2', 'Meneur'); pg.select_option('#fx3', 'S')
    pg.click('#plf button[type=submit]'); pg.wait_for_timeout(700)
    check('formulaire : poste et taille enregistrés', pg.evaluate("(() => { const p = window.__FAKE.players.find(p => p.id === 'p-lily'); return p.position === 'Meneur' && p.apparel_size === 'S'; })()"))

    # ---------- fiche de Tom, vue par son coach (pas son parent) ----------
    ev("S.tsp = 't-u9'; S.view = { type: 'player', id: 'p-tom' }")
    check('coach : rappel « Contact d’urgence à compléter »', 'contact d’urgence à compléter' in t())
    check('coach : il ne donne pas l’accord photo à la place des parents (ligne non modifiable)', pg.locator('[data-act=consent][data-k=photo]').count() == 0 and 'photo sur la fiche' in t())
    if pg.locator('#fx1').count():
        pg.fill('#fx1', '7'); pg.click('#plf button[type=submit]'); pg.wait_for_timeout(700)
    check('coach : numéro de maillot saisi pour l’équipe', pg.evaluate("(window.__FAKE.player_numbers || []).some(x => x.player_id === 'p-tom' && x.team_id === 't-u9' && x.num === 7)"))
    ev("S.tsp = null; S.view = null; S.stack = []")

    # ---------- onglet Équipe ----------
    pg.click('[data-act=tab][data-i="3"]'); pg.wait_for_timeout(500)
    if pg.locator('[data-act=teamsel][data-id=t-u11]').count(): pg.click('[data-act=teamsel][data-id=t-u11]'); pg.wait_for_timeout(500)
    # bêta 1.11.0 : l'onglet Équipe est la page de l'équipe de la vitrine ; les fiches sont dans Mes enfants, Coach et bureau
    check('onglet Équipe (parent) : la page de l’équipe (calendrier des matchs)', 'calendrier des matchs' in t())
    if pg.locator('[data-act=teamsel][data-id=t-u9]').count(): pg.click('[data-act=teamsel][data-id=t-u9]'); pg.wait_for_timeout(500)
    ev("S.view = { type: 'team', id: 't-u9' }"); pg.wait_for_timeout(500)
    check('fiche de l’équipe (coach) : numéro et poste dans la liste des joueurs', 'n° 4 · pivot' in t())
    ev("S.view = null; S.stack = []")
    check('équipe : rien ne déborde sur le côté', pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"))

    # ---------- gestionnaire, « Vos données » ----------
    check('fonction « Gestionnaire de l’appli » : Technique, Événements, Communication, Vitrine', pg.evaluate("(async()=>{const c=await import('/js/core.js'); const v=await import('/js/vie.js'); return c.FONCTIONS.includes(\"Gestionnaire de l'appli\") && v.FONCTION_AREAS[\"Gestionnaire de l'appli\"].join() === 'technique,evenements,communication,vitrine';})()"))
    ev("S.view = { type: 'legal', id: 'politique' }")
    full = (pg.text_content('#app') or '').lower()
    check('« Vos données » 1.22 : photo sur la fiche (accord, vue dans le club, effacée au retrait), gestionnaire', any(('version 1.2' + str(k)) in t() for k in range(2, 10)) and 'photo sur la fiche' in full and 'effacée dès que l’accord est retiré' in full.replace("'", '’') and 'gestionnaire de l' in full)
    pg.close()
    pgv = ctx.new_page(); pgv.goto('http://127.0.0.1:8769/version.json'); check('version.json = bêta 1.10.0 ou plus récente', 'bêta 1.1' in pgv.inner_text('body')); pgv.close()
    b.close()
srv.shutdown()
errs = [e for e in errors if 'favicon' not in e and 'Failed to load resource' not in e]
for n, ok in results:
    print(('  ok    · ' if ok else '  ÉCHEC · ') + n)
print(f"\n   {sum(ok for _, ok in results)} réussis sur {len(results)} tests ciblés 1.10.0")
print('   Erreurs JavaScript : ' + (' | '.join(errs) if errs else 'aucune'))
sys.exit(0 if all(ok for _, ok in results) and not errs else 1)
