#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.4.1 (n° 346, suite) : « + Dépense » et « + Recette », ajout depuis le téléphone, « Frais bancaires ».
Onglet « Comptes » du Trésorier : premier compte, lignes, virement, cotisations reprises toutes seules, heures des coachs à payer,
lecture seule, et téléphone en consultation seule.
Usage : python3 tests/maj_2_4_0.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8797), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

# le compte de test devient trésorier ; un relevé d'heures validé avec taux (12 h à 14 €), un autre sans taux
SEED = """(async([write])=>{const D=window.__FAKE, c=await import('/js/core.js'); const u=c.S.session.user; u.user_metadata={...(u.user_metadata||{}),onboarding:{hidden:true},theme:'clair'};
  window.__CPTW = write;
  const m1=D.memberships.find(m=>m.id==='m1'); m1.fonction='Trésorier';
  const y=new Date(); const mo=new Date(y.getFullYear(), y.getMonth()-1, 1).toLocaleDateString('sv-SE');
  const coach=D.memberships.find(m=>m.role==='coach'&&m.user_id!=='u-me')||D.memberships.find(m=>m.role==='coach');
  D.coach_statements=[{id:'st1',club_id:'c-1',user_id:coach.user_id,month:mo,status:'validated',total_minutes:720},{id:'st2',club_id:'c-1',user_id:'u-pres',month:mo,status:'validated',total_minutes:120}];
  D.coach_rates=[{club_id:'c-1',user_id:coach.user_id,rate:14}];
  D.club_accounts=D.club_accounts||[]; D.club_ledger=D.club_ledger||[];
  c.S.cpt=null; await c.refresh();})"""
OPEN = """(async()=>{const c=await import('/js/core.js'); c.S.cpt=null; c.render();})()"""

def newpage(b, size, write=True):
    ctx = b.new_context(viewport=size, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true; try{localStorage.setItem('pc_theme','clair')}catch(e){}")
    pg.goto('http://127.0.0.1:8797/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate(SEED + "(" + ("[true]" if write else "[false]") + ")"); pg.wait_for_timeout(500)
    return pg

def go_comptes(pg):
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.view={type:'role',id:'f:Trésorier'};})()")
    pg.locator(".tb [data-act=casq][data-v='f:Trésorier'], .casq [data-act=casq][data-v='f:Trésorier']").first.dispatch_event('click'); pg.wait_for_timeout(500)
    pg.locator("[data-act=ftab][data-v=comptes]").first.dispatch_event('click'); pg.wait_for_timeout(600)

def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=True)

txt = lambda pg, sel='.cpt': pg.locator(sel).first.inner_text().replace(' ', ' ').replace('\xa0', ' ')


ACC = [{'id':'a1','club_id':'c-1','name':'Compte courant','kind':'banque','opening':1523,'opening_day':'2026-07-01','is_default':True,'position':0,'created_at':'2026-12-05T13:15:25Z'},
       {'id':'a2','club_id':'c-1','name':'Caisse','kind':'caisse','opening':100,'opening_day':'2026-07-01','is_default':False,'position':1,'created_at':'2026-12-05T13:16:25Z'}]
def seed(pg, accs):
    pg.evaluate("(a)=>{window.__FAKE.club_accounts=a; window.__FAKE.club_ledger=[];}", accs)

with sync_playwright() as p:
    b = p.chromium.launch()
    # ================= ordinateur =================
    pg = newpage(b, {'width': 1366, 'height': 900}); seed(pg, ACC[:1]); go_comptes(pg)
    check('Ordinateur · « + Dépense » et « + Recette », plus de « Ajouter une ligne »', pg.locator('[data-act=cptform][data-v=dep]').is_visible() and pg.locator('[data-act=cptform][data-v=rec]').is_visible() and 'Ajouter une ligne' not in txt(pg))
    pg.locator('[data-act=cptform][data-v=dep]').click(); pg.wait_for_timeout(300)
    opts = pg.locator('#cl2').inner_text()
    check('Dépense · seulement les catégories de dépense, avec « Frais bancaires »', 'Frais bancaires' in opts and 'Matériel' in opts and 'Subventions' not in opts and 'Montant payé' in pg.locator('#cptline').inner_text())
    check('Un seul compte · pas de choix du compte', pg.locator('#cl5').count() == 0)
    pg.fill('#cl3', '12,90'); pg.select_option('#cl2', 'Frais bancaires'); pg.fill('#cl4', 'Tenue de compte'); pg.locator('#cptline [type=submit]').click(); pg.wait_for_timeout(600)
    led = pg.evaluate("window.__FAKE.club_ledger")
    check('Frais bancaires · dépense enregistrée en négatif', len(led) == 1 and led[0]['amount'] == -12.9 and led[0]['category'] == 'Frais bancaires' and led[0]['account_id'] == 'a1')
    check('Message · « Dépense ajoutée. »', 'Dépense ajoutée' in pg.locator('#toast').inner_text())
    pg.locator('[data-act=cptform][data-v=rec]').click(); pg.wait_for_timeout(300)
    opts = pg.locator('#cl2').inner_text()
    check('Recette · seulement les catégories de recette, sans « Cotisations »', 'Subventions' in opts and 'Matériel' not in opts and 'Cotisations' not in opts and 'Montant reçu' in pg.locator('#cptline').inner_text())
    pg.fill('#cl3', '300'); pg.select_option('#cl2', 'Sponsors et dons'); pg.fill('#cl4', 'Boulangerie du coin'); pg.locator('#cptline [type=submit]').click(); pg.wait_for_timeout(600)
    check('Recette · enregistrée en positif', sorted(x['amount'] for x in pg.evaluate("window.__FAKE.club_ledger")) == [-12.9, 300])
    pg.locator('.cpt .ptable tbody tr', has_text='Tenue de compte').locator('[data-act=cptedit]').click(); pg.wait_for_timeout(300)
    check('Modifier · « Modifier la dépense », avec « Supprimer » dans le formulaire', 'modifier la dépense' in pg.locator('#cptline').inner_text().lower() and pg.locator('#cptline [data-act=cptdel]').count() == 1)
    shot(pg, 'pc-241')

    # ================= téléphone =================
    ph = newpage(b, {'width': 390, 'height': 844}); seed(ph, ACC); go_comptes(ph)
    check('Téléphone · « + Dépense » et « + Recette » visibles', ph.locator('[data-act=cptform][data-v=dep]').is_visible() and ph.locator('[data-act=cptform][data-v=rec]').is_visible())
    check('Téléphone · pas de virement ni de gestion des comptes', not ph.locator('[data-act=cptform][data-v=transfer]').is_visible() and not ph.locator('[data-act=cptform][data-v=accounts]').is_visible())
    ph.locator('[data-act=cptform][data-v=dep]').click(); ph.wait_for_timeout(300)
    check('Téléphone · le formulaire s’ouvre, avec le choix du compte (deux comptes)', ph.locator('#cptline').is_visible() and ph.locator('#cl5').is_visible())
    ph.fill('#cl3', '38'); ph.select_option('#cl2', 'Arbitrage'); ph.fill('#cl4', 'Arbitre U15'); ph.select_option('#cl5', 'a2'); ph.locator('#cptline [type=submit]').click(); ph.wait_for_timeout(600)
    led = ph.evaluate("window.__FAKE.club_ledger")
    check('Téléphone · dépense ajoutée sur la caisse', len(led) == 1 and led[0]['amount'] == -38 and led[0]['account_id'] == 'a2')
    row = ph.locator('.cpt .list.cpt-tel button.row', has_text='Arbitre U15')
    check('Téléphone · la ligne se touche pour être modifiée', row.is_visible())
    row.click(); ph.wait_for_timeout(300)
    ph.fill('#cl3', '40'); ph.locator('#cptline [type=submit]').click(); ph.wait_for_timeout(600)
    check('Téléphone · montant modifié', ph.evaluate("window.__FAKE.club_ledger")[0]['amount'] == -40)
    ph.locator('.cpt .list.cpt-tel button.row', has_text='Arbitre U15').click(); ph.wait_for_timeout(300)
    ph.locator('#cptline [data-act=cptdel]').click(); ph.wait_for_timeout(250)
    check('Téléphone · supprimer demande une confirmation', len(ph.evaluate("window.__FAKE.club_ledger")) == 1 and 'Confirmer' in ph.locator('#cptline [data-act=cptdel]').inner_text())
    ph.locator('#cptline [data-act=cptdel]').click(); ph.wait_for_timeout(600)
    check('Téléphone · ligne supprimée, formulaire refermé', len(ph.evaluate("window.__FAKE.club_ledger")) == 0 and ph.locator('#cptline').count() == 0)
    check('Téléphone · les lignes « Auto » ne s’ouvrent pas', ph.locator('.cpt .list.cpt-tel button.row', has_text='Cotisation ·').count() == 0)
    check('Téléphone · « Noter le paiement » des heures visible', ph.locator('[data-act=cptpay][data-id=st1]').is_visible())
    check('Téléphone · une phrase renvoie comptes et virements vers la tablette', 'Les comptes et les virements entre comptes se gèrent sur tablette ou ordinateur' in txt(ph))
    check('Téléphone · rien ne dépasse en largeur', ph.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
    ph.locator('[data-act=cptform][data-v=rec]').click(); ph.wait_for_timeout(300)
    shot(ph, 'telephone-241')

    # ================= Fold ouvert (≈ 600 px) =================
    fd = newpage(b, {'width': 640, 'height': 860}); seed(fd, ACC); go_comptes(fd)
    check('Fold ouvert · tous les boutons, une seule rangée lisible', fd.locator('[data-act=cptform][data-v=dep]').is_visible() and fd.locator('[data-act=cptform][data-v=accounts]').is_visible() and fd.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
    shot(fd, 'fold-241')

    # ================= lecture seule =================
    ro = newpage(b, {'width': 390, 'height': 844}, write=False); seed(ro, ACC); go_comptes(ro)
    check('Lecture seule · ni « + Dépense » ni « + Recette », lignes non cliquables', ro.locator('[data-act=cptform]').count() == 0 and ro.locator('.cpt button.row').count() == 0)
    b.close()

ok = sum(1 for _, c in results if c)
for n, c in results: print(('  ok    · ' if c else '  ÉCHEC · ') + n)
if errors: print('Erreurs de la page :', errors[:5])
print(f'{ok} réussis sur {len(results)} tests d’écrans ciblés 2.4.1' + ('' if not errors else f' · {len(errors)} erreur(s) de page'))
sys.exit(0 if ok == len(results) and not errors else 1)
