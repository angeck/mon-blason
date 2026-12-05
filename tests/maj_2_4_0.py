#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.4.0 (n° 346, chantier claude/80, lot 1) : comptes du club « en direct ».
Onglet « Comptes » du Trésorier : premier compte, lignes, virement, cotisations reprises toutes seules, heures des coachs à payer,
lecture seule, et téléphone en consultation seule.
Usage : python3 tests/maj_2_4_0.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8798), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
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
    pg.goto('http://127.0.0.1:8798/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate(SEED + "(" + ("[true]" if write else "[false]") + ")"); pg.wait_for_timeout(500)
    return pg

def go_comptes(pg):
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.view={type:'role',id:'f:Trésorier'};})()")
    pg.locator(".tb [data-act=casq][data-v='f:Trésorier'], .casq [data-act=casq][data-v='f:Trésorier']").first.dispatch_event('click'); pg.wait_for_timeout(500)
    pg.locator("[data-act=ftab][data-v=comptes]").first.dispatch_event('click'); pg.wait_for_timeout(600)

def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=True)

txt = lambda pg, sel='.cpt': pg.locator(sel).first.inner_text().replace(' ', ' ').replace('\xa0', ' ')

with sync_playwright() as p:
    b = p.chromium.launch()
    # ================= ordinateur : le trésorier =================
    pg = newpage(b, {'width': 1366, 'height': 900})
    go_comptes(pg)
    tabs = pg.evaluate("[...document.querySelectorAll('.ttabs [data-act=ftab]')].map(e=>e.textContent.trim())")
    check('Onglet · ordre Aperçu, Comptes, Cotisations, Tarifs, Heures des coachs', tabs[:5] == ['Aperçu', 'Comptes', 'Cotisations', 'Tarifs', 'Heures des coachs'])
    check('Vide · invitation à créer le premier compte, avec le formulaire', pg.locator('.cpt[data-cpt=vide]').count() == 1 and pg.locator('#cptacc').is_visible())
    shot(pg, 'pc-1-vide')
    # premier compte
    start = pg.locator('#ca4').input_value()
    check('Compte · date de départ proposée : 1er juillet de la saison', start.endswith('-07-01'))
    pg.fill('#ca1', 'Compte courant'); pg.fill('#ca3', '5 000,50'); pg.locator('#cptacc [type=submit]').click(); pg.wait_for_timeout(600)
    acc = pg.evaluate("window.__FAKE.club_accounts")
    check('Compte · créé, par défaut, solde lu avec la virgule', len(acc) == 1 and acc[0]['is_default'] and acc[0]['opening'] == 5000.5 and acc[0]['club_id'] == 'c-1')
    check('Page · les trois cartes et la barre de boutons', pg.locator('.cpt[data-cpt=ok] .kcard').count() == 3 and pg.locator('[data-act=cptform][data-v=line]').is_visible())
    pays = pg.evaluate("(async()=>{const c=await import('/js/core.js'); const ss=(+String(c.SEASON).split('-')[0])+'-07-01'; return c.S.payments.filter(x=>c.S.players.some(p=>p.id===x.player_id&&!p.from_partner)&&new Date(x.paid_at).toLocaleDateString('sv-SE')>=ss).reduce((s,x)=>s+ +x.amount,0);})()")
    t = txt(pg)
    fr = lambda n: f"{n:,.2f}".replace(',', ' ').replace('.', ',') + ' €'
    check('Cotisations · les versements notés entrent tout seuls dans le solde', pays > 0 and fr(5000.5 + pays) in t)
    check('Cotisations · ligne « Auto » avec le nom du joueur, sans bouton', pg.locator('.cpt .ptable tbody tr', has_text='Cotisation ·').first.locator('.pill.blue').count() == 1 and pg.locator('.cpt .ptable tbody tr', has_text='Cotisation ·').first.locator('button').count() == 0)
    check('Un seul compte · pas de bouton « Virement entre comptes »', pg.locator('[data-act=cptform][data-v=transfer]').count() == 0)
    # une dépense, une recette
    pg.locator('[data-act=cptform][data-v=line]').click(); pg.wait_for_timeout(250)
    check('Ligne · « Cotisations » n’est pas proposée à la main', 'Cotisations' not in pg.locator('#cl2').inner_text() and 'Subventions' in pg.locator('#cl2').inner_text())
    pg.select_option('#cl2', 'Matériel'); pg.fill('#cl3', '214,80'); pg.fill('#cl4', '12 ballons taille 5'); pg.locator('#cptline [type=submit]').click(); pg.wait_for_timeout(600)
    pg.locator('[data-act=cptform][data-v=line]').click(); pg.wait_for_timeout(250)
    pg.select_option('#cl2', 'Subventions'); pg.fill('#cl3', '1500'); pg.fill('#cl4', 'Subvention de la mairie'); pg.locator('#cptline [type=submit]').click(); pg.wait_for_timeout(600)
    led = pg.evaluate("window.__FAKE.club_ledger")
    check('Ligne · une dépense est négative, une recette positive', sorted(x['amount'] for x in led) == [-214.8, 1500])
    t = txt(pg)
    check('Solde · départ + cotisations + recette − dépense', fr(5000.5 + pays + 1500 - 214.8) in t)
    check('Résultat · recettes, dépenses et écart de la saison', fr(pays + 1500) in t and fr(214.8) in t and '+ ' + fr(pays + 1500 - 214.8) in t)
    check('Catégories · Matériel et Subventions affichées', pg.locator('.cpt .cbars').count() == 2 and 'Matériel' in txt(pg, '.cpt .cgrid') and 'Subventions' in txt(pg, '.cpt .cgrid'))
    # refus : date avant le solde de départ
    pg.locator('[data-act=cptform][data-v=line]').click(); pg.wait_for_timeout(250)
    pg.select_option('#cl2', 'Arbitrage'); pg.fill('#cl3', '38'); pg.fill('#cl4', 'Arbitre'); pg.fill('#cl1', '2020-01-01'); pg.locator('#cptline [type=submit]').click(); pg.wait_for_timeout(400)
    check('Ligne · date avant le solde de départ refusée', len(pg.evaluate("window.__FAKE.club_ledger")) == 2 and 'avant le solde de départ' in pg.locator('#toast').inner_text())
    pg.locator('#cptline [data-act=cptform]').click(); pg.wait_for_timeout(200)
    # modifier
    pg.locator('.cpt .ptable tbody tr', has_text='12 ballons').locator('[data-act=cptedit]').click(); pg.wait_for_timeout(300)
    check('Modifier · le formulaire reprend la ligne', pg.locator('#cl4').input_value() == '12 ballons taille 5' and pg.locator('#cl3').input_value() == '214,8')
    pg.fill('#cl3', '220'); pg.locator('#cptline [type=submit]').click(); pg.wait_for_timeout(600)
    check('Modifier · montant changé, toujours une dépense', sorted(x['amount'] for x in pg.evaluate("window.__FAKE.club_ledger")) == [-220, 1500])
    # deuxième compte et virement
    pg.locator('[data-act=cptform][data-v=accounts]').click(); pg.wait_for_timeout(250)
    pg.locator('[data-act=cptacc][data-id=new]').click(); pg.wait_for_timeout(250)
    pg.fill('#ca1', 'Caisse de la buvette'); pg.select_option('#ca2', 'caisse'); pg.fill('#ca3', '200'); pg.locator('#cptacc [type=submit]').click(); pg.wait_for_timeout(600)
    acc = pg.evaluate("window.__FAKE.club_accounts")
    check('Compte · le deuxième n’est pas par défaut', len(acc) == 2 and [a['is_default'] for a in acc] == [True, False])
    pg.locator('[data-act=cptform][data-v=transfer]').click(); pg.wait_for_timeout(250)
    pg.fill('#ct3', '80'); pg.locator('#cpttr [type=submit]').click(); pg.wait_for_timeout(600)
    led = pg.evaluate("window.__FAKE.club_ledger"); tr = [x for x in led if x['category'] == 'Virement entre comptes']
    check('Virement · deux lignes liées qui s’annulent', len(tr) == 2 and tr[0]['pair'] == tr[1]['pair'] and tr[0]['amount'] + tr[1]['amount'] == 0)
    t = txt(pg)
    check('Virement · ne change ni les recettes ni le total', fr(pays + 1500) in t and fr(5000.5 + 200 + pays + 1500 - 220) in t and fr(120) in t)
    # heures des coachs
    check('Heures · « À traiter » : un relevé validé à payer (168 €), un sans taux', 'Heures des coachs à payer' in t and fr(168) in t and 'Taux manquant' in t)
    pg.locator('[data-act=cptpay][data-id=st1]').click(); pg.wait_for_timeout(250)
    check('Heures · une confirmation avant de noter', len(pg.evaluate("window.__FAKE.club_ledger")) == 4 and 'Confirmer' in pg.locator('[data-act=cptpay][data-id=st1]').inner_text())
    pg.locator('[data-act=cptpay][data-id=st1]').click(); pg.wait_for_timeout(600)
    led = pg.evaluate("window.__FAKE.club_ledger"); h = [x for x in led if x.get('source') == 'heures']
    check('Heures · le paiement devient une dépense de 168 € sur le compte par défaut', len(h) == 1 and h[0]['amount'] == -168 and h[0]['source_ref'] == 'st1' and h[0]['category'] == 'Heures des coachs' and h[0]['account_id'] == acc[0]['id'])
    check('Heures · le relevé payé quitte « à payer »', pg.locator('[data-act=cptpay][data-id=st1]').count() == 0 and fr(388) in txt(pg))
    shot(pg, 'pc-2-comptes')
    # supprimer (deux temps)
    row = pg.locator('.cpt .ptable tbody tr', has_text='Subvention de la mairie')
    row.locator('[data-act=cptdel]').click(); pg.wait_for_timeout(250)
    check('Supprimer · premier toucher : rien n’est effacé', len(pg.evaluate("window.__FAKE.club_ledger")) == 5)
    pg.locator('.cpt .ptable tbody tr', has_text='Subvention de la mairie').locator('[data-act=cptdel]').click(); pg.wait_for_timeout(600)
    check('Supprimer · second toucher : la ligne part', len(pg.evaluate("window.__FAKE.club_ledger")) == 4)
    pg.locator('.cpt .ptable tbody tr', has_text='Virement').first.locator('[data-act=cptdel]').click(); pg.wait_for_timeout(250)
    pg.locator('.cpt .ptable tbody tr', has_text='Virement').first.locator('[data-act=cptdel]').click(); pg.wait_for_timeout(600)
    check('Supprimer · un virement part avec ses deux lignes', not [x for x in pg.evaluate("window.__FAKE.club_ledger") if x['category'] == 'Virement entre comptes'])
    pg.locator('[data-act=cptform][data-v=accounts]').click(); pg.wait_for_timeout(250)
    check('Comptes · le compte par défaut ne se supprime pas', pg.locator('.arow', has_text='Compte courant').locator('[data-act=cptaccdel]').count() == 0 and pg.locator('.arow', has_text='Caisse de la buvette').locator('[data-act=cptaccdel]').count() == 1)
    data = pg.evaluate("({a: window.__FAKE.club_accounts, l: window.__FAKE.club_ledger})")

    # ================= tablette : comme l'ordinateur =================
    tb = newpage(b, {'width': 820, 'height': 1180})
    tb.evaluate("(d)=>{window.__FAKE.club_accounts=d.a; window.__FAKE.club_ledger=d.l;}", data); go_comptes(tb)
    check('Tablette · mêmes boutons et même tableau que l’ordinateur', tb.locator('[data-act=cptform][data-v=line]').is_visible() and tb.locator('.cpt .ptable').is_visible() and not tb.locator('.cpt .list.cpt-tel').is_visible())
    check('Tablette · rien ne dépasse en largeur', tb.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
    shot(tb, 'tablette-comptes')

    # ================= téléphone : consultation seule =================
    ph = newpage(b, {'width': 390, 'height': 844})
    ph.evaluate("(d)=>{window.__FAKE.club_accounts=d.a; window.__FAKE.club_ledger=d.l;}", data); go_comptes(ph)
    check('Téléphone · les soldes et les lignes se lisent', ph.locator('.cpt .kcard').first.is_visible() and ph.locator('.cpt .list.cpt-tel').is_visible() and 'Compte courant' in txt(ph))
    check('Téléphone · aucun bouton pour ajouter, modifier ou supprimer', not ph.locator('[data-act=cptform][data-v=line]').is_visible() and ph.locator('[data-act=cptdel]:visible, [data-act=cptedit]:visible, [data-act=cptpay]:visible, #cptline:visible').count() == 0)
    check('Téléphone · un mot explique où saisir', 'tablette ou un ordinateur' in txt(ph))
    check('Téléphone · rien ne dépasse en largeur', ph.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
    shot(ph, 'telephone-comptes')

    # ================= lecture seule (président avec un trésorier, vice-président) =================
    ro = newpage(b, {'width': 1366, 'height': 900}, write=False)
    ro.evaluate("(d)=>{window.__FAKE.club_accounts=d.a; window.__FAKE.club_ledger=d.l;}", data); go_comptes(ro)
    check('Lecture seule · les comptes se lisent, avec la mention', 'Lecture seule' in txt(ro) and ro.locator('.cpt .ptable').is_visible())
    check('Lecture seule · aucun bouton d’écriture', ro.locator('[data-act=cptform], [data-act=cptdel], [data-act=cptedit], [data-act=cptpay]').count() == 0)
    b.close()

ok = sum(1 for _, c in results if c)
for n, c in results: print(('  ok    · ' if c else '  ÉCHEC · ') + n)
if errors: print('Erreurs de la page :', errors[:5])
print(f'{ok} réussis sur {len(results)} tests d’écrans ciblés 2.4.0' + ('' if not errors else f' · {len(errors)} erreur(s) de page'))
sys.exit(0 if ok == len(results) and not errors else 1)
