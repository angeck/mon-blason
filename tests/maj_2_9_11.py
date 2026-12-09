#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 2.9.11 (n° 359) : de la demande de test au club validé.
Admin › À traiter › Demandes de test : où en est la personne, « Envoyer le lien » (e-mail tout prêt), « Valider la présidence ».
Usage : python3 tests/maj_2_9_10.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8811), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

def newpage(b, size, theme='clair'):
    ctx = b.new_context(viewport=size, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true; try{localStorage.setItem('pc_theme','%s')}catch(e){}" % theme)
    pg.goto('http://127.0.0.1:8811/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); const u=c.S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; c.render(true);})()")
    pg.wait_for_timeout(400)
    return pg

def shot(pg, name, sel=None):
    if not SHOTS: return
    os.makedirs(SHOTS, exist_ok=True)
    (pg.locator(sel).first.screenshot if sel else lambda path: pg.screenshot(path=path, full_page=True))(path=os.path.join(SHOTS, name + '.png'))
def act(pg, sel, wait=450): pg.locator(sel).first.click(timeout=4000); pg.wait_for_timeout(wait)
txt = lambda pg, sel='#app': (pg.inner_text(sel) or '').replace('\xa0', ' ').replace(' ', ' ')
calls = lambda pg, fn: pg.evaluate("(window.__CALLS||[]).filter(c=>c[1]==='%s').map(c=>c[2])" % fn)
def js(pg, body):
    r = pg.evaluate("(async()=>{const c=await import('/js/core.js'); %s})()" % body); pg.wait_for_timeout(450); return r
def space(pg, tab):
    js(pg, "c.S.tab=0; await c.ACTIONS.tsgo(null, {id:'t-u9', tab:'%s'}); c.render(true);" % tab)
ROWS = """[
 { id: 'q1', club: 'AS Essai', sport: 'Volley', role: 'Président', email: 'jo@exemple.invalid', at: '2026-12-09T14:17:00Z', account: false, club_id: null },
 { id: 'q2', club: 'BC Compte', sport: 'Basket', role: 'Coach', email: 'cc@exemple.invalid', at: '2026-12-08T10:00:00Z', account: true, club_id: null },
 { id: 'q3', club: 'ASLJ Essai', sport: 'Volley', role: 'Président', email: 'pr@exemple.invalid', at: '2026-12-07T10:00:00Z', account: true, club_id: 'c-new', club_name: 'ASLJ Essai', president_id: 'u-pr', validated: false },
 { id: 'q4', club: 'Club Validé', sport: 'Basket', role: 'Président', email: 'ok@exemple.invalid', at: '2026-12-06T10:00:00Z', account: true, club_id: 'c-ok', club_name: 'Club Validé', president_id: 'u-ok', validated: true }]"""
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h, nom, theme in ((390, 844, 'telephone', 'clair'), (1280, 900, 'ordinateur', 'sombre')):
        pg = newpage(b, {'width': w, 'height': h}, theme)
        js(pg, "window.__ADMTEST = %s; c.S.isAdmin = true; c.S.adminAcct = true; c.S.admTest = undefined; c.S.view = {type:'admtests'}; c.render(true);" % ROWS)
        pg.wait_for_timeout(500)
        row = lambda i: '[data-testreq=%s]' % i
        check(f'{nom} · pas de compte : « Pas encore de compte » et « Envoyer le lien »', 'Pas encore de compte' in txt(pg, row('q1')) and pg.locator(row('q1') + ' [data-testlink]').count() == 1)
        href = pg.get_attribute(row('q1') + ' [data-testlink]', 'href') or ''
        from urllib.parse import unquote
        body = unquote(href)
        check(f'{nom} · e-mail tout prêt : destinataire, objet, étapes, adresse du site', href.startswith('mailto:jo%40exemple.invalid?subject=') and 'Ton club AS Essai sur mypocketclub' in body
              and '« Créer mon club »' in body and "S'inscrire" in body and 'http://127.0.0.1:8811/' in body and 'jo@exemple.invalid' in body and 'sport Volley' in body)
        check(f'{nom} · compte sans club : dit et lien proposé', 'Compte créé · club pas encore créé' in txt(pg, row('q2')) and pg.locator(row('q2') + ' [data-testlink]').count() == 1)
        check(f'{nom} · club créé : « À valider » et « Valider la présidence »', 'présidence à valider' in txt(pg, row('q3')) and 'À valider' in txt(pg, row('q3'))
              and pg.locator(row('q3') + ' [data-act=admclub][data-id=c-new]').count() == 1 and pg.locator(row('q3') + ' [data-testlink]').count() == 0)
        check(f'{nom} · club validé : « créé et validé », pas de bouton de validation', 'créé et validé' in txt(pg, row('q4')) and pg.locator(row('q4') + ' [data-act=admclub]').count() == 0)
        check(f'{nom} · « Fait » sur chaque demande', pg.locator('[data-act=admtestdone]').count() == 4)
        sizes = pg.evaluate("[...document.querySelectorAll('[data-testreq] .btns .btn')].map((b)=>b.getBoundingClientRect()).filter((r)=>r.width).map((r)=>[r.height, r.right])")
        check(f'{nom} · boutons dans l’écran et assez grands', all(hh >= 36 and rr <= w + 1 for hh, rr in sizes) if sizes else False)
        shot(pg, f'{nom}_demandes')
        act(pg, row('q3') + ' [data-act=admclub]', 700)
        check(f'{nom} · « Valider la présidence » ouvre la fiche du club', js(pg, "return c.S.view && c.S.view.type === 'admclub' && c.S.view.id === 'c-new';"))
        pg.close()
    b.close()

srv.shutdown()
errs = [e for e in errors if 'vitrine' not in e]
check('aucune erreur dans la console', not errs)
for n, ok in results: print(('  ok    · ' if ok else '  ÉCHEC · ') + n)
if errs: print('\n'.join('  console : ' + e for e in errs[:10]))
print(f"{sum(1 for _, ok in results if ok)} réussis sur {len(results)} tests ciblés 2.9.11")
sys.exit(0 if all(ok for _, ok in results) else 1)
