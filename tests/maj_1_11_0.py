#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 1.11.0 (claude/75 partie E, variante B), sans relancer toute la suite :
rôles Mon profil / Mes enfants, bouton « Joueur », onglets Club et Équipe = la vitrine, matchs à l'extérieur, aperçu d'une équipe.
Usage : python3 tests/maj_1_11_0.py   (même faux client que tests/ecrans.py)."""
import http.server, os, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8771), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))
FAMILY = "F.memberships = F.memberships.filter(m => !(m.user_id === 'u-me' && ['coach','bureau'].includes(m.role)))"
AWAY = "F.events.push({id:'ev-ext',club_id:'c-1',audience:'team',team_ids:['t-u11'],people:[],type:'Match',title:'Match',starts_at:new Date(Date.now()+9*864e5).toISOString(),place:'Salle Adverse, 9 rue Ailleurs',opponents:'Étoile Imaginaire',at_home:false,cancelled:false})"

with sync_playwright() as p:
    b = p.chromium.launch()
    def page(w, mode):
        ctx = b.new_context(viewport={'width': w, 'height': 844}, locale='fr-FR')
        ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
        ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
        ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true")
        pg.goto('http://127.0.0.1:8771/index.html'); pg.wait_for_selector('.tb', timeout=8000)
        pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); const F=window.__FAKE; const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; " + AWAY + "; " + mode + "; render();})()")
        pg.click('[data-act=refresh]'); pg.wait_for_timeout(800)
        return pg
    T = lambda pg: pg.inner_text('#app').lower()
    calls = lambda pg, n: pg.evaluate(f"window.__CALLS.filter(c => c[0] === 'rpc' && c[1] === '{n}').length")

    # ---------- A. parent seulement, téléphone ----------
    pg = page(390, FAMILY)
    fb = pg.locator('.hd .fambtn')
    check('A · parent seulement : bouton « Joueur » à côté de Mon compte (pas les quatre carrés)', fb.count() == 1 and fb.is_visible() and pg.locator('.hd .roundbtn.roles').count() == 0)
    check('A · téléphone : le bouton n’a que l’icône (pas de texte)', not pg.locator('.hd .fambtn span:not(.dot)').first.is_visible())
    check('A · le bouton se nomme « Espace joueur » pour les lecteurs d’écran', 'espace joueur' in (fb.get_attribute('aria-label') or '').lower())
    fb.click(); pg.wait_for_timeout(700)
    pg.locator('[data-act=casq][data-v=enfants]:visible').first.click() if pg.locator('[data-act=casq][data-v=enfants]:visible').count() else None
    pg.wait_for_timeout(700)
    check('A · Mes enfants : la fiche de l’enfant (contact d’urgence)', 'urgence' in T(pg) and 'lily' in T(pg))
    pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); S.view=null; S.stack=[]; render();})()"); pg.wait_for_timeout(300)
    # ---------- B. onglet Club = la vitrine ----------
    pg.click('[data-act=tab][data-i="4"]'); pg.wait_for_timeout(900)
    t = T(pg)
    check('B · onglet Club : la vitrine est lue pour les membres (vitrine_member)', calls(pg, 'vitrine_member') >= 1)
    check('B · onglet Club : chiffres sous l’en-tête (équipes, licenciés, gymnases)', pg.locator('.tview .tvnums > div').count() == 3 and 'licencié' in t)
    check('B · onglet Club : le code pour rejoindre et les contacts restent (pas publics)', 'code pour rejoindre' in t and 'contacter le club' in t)
    check('B · onglet Club : les blocs de la vitrine (planning, nos équipes, gymnases, s’inscrire)', all(x in t for x in ['calendrier des entraînements', 'nos équipes', 'nos gymnases', 's’inscrire']))
    check('B · onglet Club : pas de double bandeau (pas d’en-tête de la vitrine)', pg.locator('.vitin .vhd, .vitin .vhero').count() == 0)
    check('B · membre : pas de « Venir faire un essai » ni de formulaire', not pg.locator('.vitin [data-a=form]').first.is_visible() if pg.locator('.vitin [data-a=form]').count() else True)
    check('B · vitrine pas publiée : pas de lien vers la page publique', 'page publique du club' not in t)
    check('B · le style de la vitrine ne touche pas au reste de l’application', pg.evaluate("getComputedStyle(document.querySelector('.tb')).position") in ('fixed', 'sticky'))
    # ---------- C. onglet Équipe = la page de l'équipe ----------
    pg.click('[data-act=tab][data-i="3"]'); pg.wait_for_timeout(900)
    t = T(pg)
    check('C · onglet Équipe : la page de l’équipe (entraînements, calendrier des matchs)', 'entraînements' in t and 'calendrier des matchs' in t)
    check('C · calendrier : le match à l’extérieur est là, sans le lieu', 'à l’extérieur · contre étoile imaginaire' in t and 'salle adverse' not in t)
    check('C · ce qui n’est pas public : prochain rendez-vous avec réponse', 'prochain rendez-vous' in t)
    check('C · plus de liste de joueurs dans l’onglet (elle est dans les rôles)', 'liste des joueurs' not in t)
    check('C · légende : seulement les gymnases de l’équipe', pg.locator('.vitin .legend').first.inner_text().lower().count('salle fictive') == 0)
    # ---------- D. une équipe touchée dans le Club ----------
    pg.click('[data-act=tab][data-i="4"]'); pg.wait_for_timeout(700)
    pg.locator('.vitin a.tlink[aria-label*="U15"]').click(); pg.wait_for_timeout(700)
    t = T(pg)
    check('D · une autre équipe touchée dans le Club : l’onglet Équipe en aperçu, avec « Suivre »', 'u15 · aperçu' in t and 'suivre cette équipe' in t)
    pg.context.close()

    # ---------- E. plusieurs rôles : les quatre carrés, Mon profil / Mes enfants avec les autres ----------
    pg = page(390, '0')
    check('E · plusieurs rôles : pas de bouton « Joueur », les quatre carrés', pg.locator('.hd .fambtn').count() == 0 and pg.locator('.hd [data-act=espace]').count() == 1)
    pg.click('.hd [data-act=espace]'); pg.wait_for_timeout(700)
    t = T(pg)
    check('E · Mes enfants parmi les rôles', 'mes enfants' in t)
    pg.context.close()

    # ---------- F. tablette : la barre de côté s'appelle « Espace joueur » ----------
    pg = page(820, FAMILY)
    check('F · tablette, parent seulement : bloc « Espace joueur » dans la barre de côté', 'espace joueur' in T(pg) or 'espace joueur' in pg.inner_text('body').lower())
    pg.goto('http://127.0.0.1:8771/version.json'); check('version.json = bêta 1.11.0 ou plus récente', __import__('re').search(r'bêta (1\.(1[1-9])|[2-9]\.)', pg.inner_text('body')))
    pg.context.close()
    b.close()
srv.shutdown()
errs = [e for e in errors if 'favicon' not in e and 'Failed to load resource' not in e]
for n, ok in results:
    print(('  ok    · ' if ok else '  ÉCHEC · ') + n)
print(f"\n   {sum(ok for _, ok in results)} réussis sur {len(results)} tests ciblés 1.11.0")
print('   Erreurs JavaScript : ' + (' | '.join(errs) if errs else 'aucune'))
sys.exit(0 if all(ok for _, ok in results) and not errs else 1)
