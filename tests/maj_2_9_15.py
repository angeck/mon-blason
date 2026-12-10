#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.9.15 (n° 364) : dans l'espace admin, une fiche du CRM se rattache à une fiche existante
(bouton « Rattacher à une autre fiche », recherche, confirmation en deux touches, la fiche gardée s'ouvre).
Usage : python3 tests/maj_2_9_15.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8815), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

def newpage(b, size):
    ctx = b.new_context(viewport=size, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true; try{localStorage.setItem('pc_theme','clair')}catch(e){}")
    pg.goto('http://127.0.0.1:8815/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    # un doublon : « Exemple Volley » (fiche venue d'une demande de test) et « Club Exemple Volley » (prospect)
    pg.evaluate("""(async()=>{window.__CRM=window.__crmSeed(); window.__CRM.push({ id: 'k-9', org: 'Exemple Volley', contact_name: '', contact_role: 'Présidente', contact_email: 'camille@exemple.invalid', sport: 'Volley', city: '', stage: 'prospect', interest: 0, current_tool: '', wants: '', next_action: 'Rappeler : demande de test', next_at: new Date().toLocaleDateString('sv-SE'), lost_reason: '', club_id: null, people: [], created_at: new Date().toISOString(), updated_at: new Date().toISOString() }); window.__CRMEV['k-9'] = [];
      const {S,render}=await import('/js/core.js'); const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; S.isAdmin=true;S.adminAcct=true;S.clubId=null;S.view=null;S.stack=[];S.admTab='clubs';render();})()""")
    pg.wait_for_timeout(600)
    return pg

def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=True)
def act(pg, sel, wait=400): pg.locator(sel).first.click(timeout=4000); pg.wait_for_timeout(wait)
txt = lambda pg, sel='#app': (pg.inner_text(sel) or '').replace('\xa0', ' ').replace(' ', ' ')

with sync_playwright() as p:
    b = p.chromium.launch()
    # ---- téléphone : fiche en plein écran ----
    pg = newpage(b, {'width': 390, 'height': 844})
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); await c.ACTIONS.crmopen(null,{id:'k-9'});})()"); pg.wait_for_timeout(900)
    check('364 · bouton « Rattacher à une autre fiche » dans la fiche', pg.locator('[data-act=crmmg]').count() == 1 and 'Pour un doublon' in txt(pg))
    act(pg, '[data-act=crmmg]')
    hits = pg.locator('.crmmerge .crmhit').all_inner_texts()
    check('364 · sans rien taper : la fiche au nom proche est proposée, pas la fiche elle-même', any('Club Exemple Volley' in h for h in hits) and not any(h.strip().startswith('Exemple Volley') for h in hits))
    check('364 · pas de bouton de confirmation avant le choix', pg.locator('[data-act=crmmgok]').count() == 0 and 'Choisis la fiche à garder' in txt(pg, '.crmmerge'))
    pg.fill('#crmmq', 'imaginaire'); pg.wait_for_timeout(400)
    check('364 · la recherche trouve une autre fiche (Basket Imaginaire)', 'Basket Imaginaire' in txt(pg, '.crmmerge') and pg.evaluate("document.activeElement && document.activeElement.id") == 'crmmq')
    pg.fill('#crmmq', 'exemple'); pg.wait_for_timeout(400)
    act(pg, '.crmmerge [data-act=crmmgpick][data-id=k-1]')
    t = txt(pg, '.crmmerge')
    check('364 · le choix explique ce qui se passe (rien écrasé, fiche effacée)', 'rejoint « Club Exemple Volley »' in t and 'rien n’y est écrasé' in t and 'est effacée' in t)
    shot(pg, '364-rattacher-telephone')
    act(pg, '[data-act=crmmgok]')
    check('364 · premier toucher : demande de confirmation, rien n’est envoyé', pg.evaluate("window.__CRMMERGE || null") is None and 'Confirmer le rattachement' in txt(pg, '.crmmerge'))
    act(pg, '[data-act=crmmgok]', 1000)
    check('364 · deuxième toucher : admin_crm_merge (fiche ouverte → fiche choisie)', pg.evaluate("window.__CRMMERGE") == {'p_from': 'k-9', 'p_into': 'k-1'})
    check('364 · la fiche gardée s’ouvre, avec la note du rattachement', pg.evaluate("(async()=>{const c=await import('/js/core.js'); return c.S.view && c.S.view.type==='crmc' && c.S.view.id;})()") == 'k-1' and 'Fiche rattachée à cette fiche.' in txt(pg))
    check('364 · « Annuler » referme le panneau', (act(pg, '[data-act=crmmg]'), act(pg, '[data-act=crmmgx]'), pg.locator('.crmmerge').count() == 0)[-1])
    pg.close()
    # ---- ordinateur : fiche à côté de la liste ----
    pg = newpage(b, {'width': 1280, 'height': 900})
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); await c.ACTIONS.crmopen(null,{id:'k-9'});})()"); pg.wait_for_timeout(900)
    act(pg, '.crmpane [data-act=crmmg]')
    act(pg, '.crmmerge [data-act=crmmgpick][data-id=k-1]')
    shot(pg, '364-rattacher-ordinateur')
    act(pg, '[data-act=crmmgok]'); act(pg, '[data-act=crmmgok]', 1000)
    check('364 · ordinateur : la liste n’a plus la fiche rattachée, la fiche gardée est ouverte à côté',
          pg.evaluate("window.__CRMMERGE") == {'p_from': 'k-9', 'p_into': 'k-1'} and 'Exemple Volley\n' not in txt(pg, '.crmlist').replace('Club Exemple Volley', '') and 'Club Exemple Volley' in txt(pg, '.crmpane'))
    pg.close()
    v = open(os.path.join(ROOT, 'version.json'), encoding='utf-8').read()
    check('version cohérente (config, sw, version.json)', open(os.path.join(ROOT, 'config.js'), encoding='utf-8').read().split("VERSION = '")[1].split("'")[0] in v
          and open(os.path.join(ROOT, 'sw.js'), encoding='utf-8').read().split("pc-beta-")[1].split("'")[0] in v)
    check('aucune erreur JavaScript', not errors)
    if errors: print('ERREURS :', errors[:5])
    b.close()
srv.shutdown()
ok = sum(1 for _, c in results if c)
for n, c in results: print(('  ok    · ' if c else '  ÉCHEC · ') + n)
print(f'{ok} réussis sur {len(results)} tests ciblés 2.9.15')
