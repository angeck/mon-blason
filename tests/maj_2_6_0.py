#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.6.0 (n° 348, chantier claude/80, lot 3) : vues Budget et Bilan, exercice, actions, export Excel,\nimpression, clôture et réouverture, et les trois vues.
Onglet « Comptes » du Trésorier : premier compte, lignes, virement, cotisations reprises toutes seules, heures des coachs à payer,
lecture seule, et téléphone en consultation seule.
Usage : python3 tests/maj_2_4_0.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8794), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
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
    pg.goto('http://127.0.0.1:8794/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate(SEED + "(" + ("[true]" if write else "[false]") + ")"); pg.wait_for_timeout(500)
    return pg

def go_comptes(pg):
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.view={type:'role',id:'f:Trésorier'};})()")
    pg.locator(".tb [data-act=casq][data-v='f:Trésorier'], .casq [data-act=casq][data-v='f:Trésorier']").first.dispatch_event('click'); pg.wait_for_timeout(500)
    pg.locator("[data-act=ftab][data-v=comptes]").first.dispatch_event('click'); pg.wait_for_timeout(600)

def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=True)

txt = lambda pg, sel='.cpt': pg.locator(sel).first.inner_text().replace(' ', ' ').replace('\xa0', ' ')



def seed(pg):
    return pg.evaluate("""async()=>{const D=window.__FAKE, b=await import('/js/b260.js'), t=new Date().toLocaleDateString('sv-SE');
      const n=b.fyStartOf(t), y=+n.slice(0,4), p=(y-1)+n.slice(4), add=(d,k)=>{const x=new Date(d+'T12:00:00'); x.setDate(x.getDate()+k); return x.toLocaleDateString('sv-SE');};
      D.club_accounts=[{id:'a1',club_id:'c-1',name:'Compte courant',kind:'banque',opening:1000,opening_day:p,is_default:true,position:0,created_at:'2025-07-01T10:00:00Z'}];
      D.club_ledger=[{id:'l1',club_id:'c-1',account_id:'a1',day:add(p,30),label:'Subvention École de basket',category:'Subventions',amount:800,action:'École de basket',created_at:'2025-08-01T10:00:00Z'},
                     {id:'l2',club_id:'c-1',account_id:'a1',day:add(p,60),label:'Maillots',category:'Matériel',amount:-300,created_at:'2025-09-01T10:00:00Z'},
                     {id:'l3',club_id:'c-1',account_id:'a1',day:add(n,2),label:'Ballons école',category:'Matériel',amount:-200,action:'École de basket',created_at:'2026-07-03T10:00:00Z'},
                     {id:'l4',club_id:'c-1',account_id:'a1',day:add(n,3),label:'Arbitre',category:'Arbitrage',amount:-40,created_at:'2026-07-04T10:00:00Z'}];
      D.club_bank_lines=[]; D.club_budget=[]; D.club_books=[];
      window.__RPC.books_close=({p_club,p_end})=>{D.club_books=[{club_id:p_club,fy_start_month:7,closed_until:p_end,closed_at:new Date().toISOString()}]; return null;};
      window.__RPC.books_reopen=()=>{D.club_books=[{club_id:'c-1',fy_start_month:7,closed_until:null}]; return null;};
      window.__RPC.books_set_start=({p_month})=>{D.club_books=[{club_id:'c-1',fy_start_month:p_month,closed_until:null}]; return null;};
      return {n, p, pend:add(n,-1), y};}""")
view = lambda pg, v: (pg.locator(f'[data-act=cptview][data-v={v}]').click(), pg.wait_for_timeout(500))

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = newpage(b, {'width': 1366, 'height': 900}); info = seed(pg); go_comptes(pg)
    check('Vues · « En direct », « Budget », « Bilan »', pg.locator('[data-act=cptview]').count() == 3 and 'Résultat de l’exercice' in txt(pg))
    # ===== budget =====
    view(pg, 'budget')
    check('Budget · exercice en cours choisi, « En cours »', pg.locator('#cptfy').input_value() == info['n'] and 'En cours' in txt(pg, '#cptbudget'))
    check('Budget · « Partir du réel de l’exercice d’avant » proposé', pg.locator('[data-act=bdcopy]').is_visible())
    pg.locator('[data-act=bdcopy]').click(); pg.wait_for_timeout(300)
    check('Budget · repris : Subventions 800, Matériel 300', pg.locator('#bd-Subventions').input_value() == '800' and pg.locator('#bd-Matériel').input_value() == '300')
    pg.fill('#bd-Matériel', '500'); pg.fill('#bd-Arbitrage', '120,50')
    pg.locator('#cptbud [type=submit]').click(); pg.wait_for_timeout(600)
    bd = {x['category']: x['amount'] for x in pg.evaluate("window.__FAKE.club_budget") if x['fy_start'] == info['n']}
    check('Budget · enregistré pour l’exercice (Subventions 800, Matériel 500, Arbitrage 120,50)', bd == {'Subventions': 800, 'Matériel': 500, 'Arbitrage': 120.5})
    t = txt(pg, '#cptbudget')
    check('Budget · prévu, réel et écart (Matériel : reste 300 €)', 'reste 300,00 €' in t and 'il manque 800,00 €' in t)
    shot(pg, 'pc-260-budget')
    # ===== bilan =====
    view(pg, 'bilan')
    t = txt(pg, '#cptbilan')
    check('Bilan · exercice en cours : dépenses 240 €, cotisation 50 €, résultat − 190 €', '240,00 €' in t and '50,00 €' in t and '− 190,00 €' in t)
    check('Bilan · colonnes « Budget » et exercice d’avant', 'Budget' in t and f"{info['y']-1}-{info['y']}" in t)
    check('Bilan · soldes des comptes au début et aujourd’hui (1 500 € → 1 310 €)', '1 500,00 €' in t.replace(' ', ' ') and '1 310,00 €' in t.replace(' ', ' '))
    check('Bilan · action « École de basket » (dépenses 200 €)', 'École de basket' in t and pg.locator('#cptbilan [data-act=bilact]').count() == 1)
    pg.locator('[data-act=bilact]').click(); pg.wait_for_timeout(250)
    check('Bilan · le détail de l’action se déplie', 'Ballons école' in txt(pg, '#cptbilan'))
    check('Bilan · pas de clôture d’un exercice en cours', pg.locator('[data-act=fyclose]').count() == 0 and 'se clôt après le' in txt(pg, '#cptbilan'))
    shot(pg, 'pc-260-bilan')
    # export
    with pg.expect_download() as dl:
        pg.locator('[data-act=bilxlsx]').click()
    path = dl.value.path()
    logs = pg.evaluate("window.__CALLS.filter(c=>c[0]==='rpc'&&c[1]==='log_export')")
    check('Export · fichier Excel téléchargé, inscrit au journal (3 lignes de l’exercice)', dl.value.suggested_filename.endswith('.xlsx') and logs and logs[-1][2]['p_kind'] == 'comptes' and logs[-1][2]['p_rows'] == 3)
    sheets = pg.evaluate("""async(b64)=>{const e=await import('/js/equipe.js'); const X=await e.loadXlsx(); const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)); const wb=X.read(bin,{type:'array'}); return [wb.SheetNames, X.utils.sheet_to_json(wb.Sheets['Lignes'],{header:1}).slice(2,5)];}""", __import__('base64').b64encode(open(path,'rb').read()).decode())
    check('Export · onglets Lignes, Bilan, Comptes, Actions ; colonne « Action »', sheets[0] == ['Lignes', 'Bilan', 'Comptes', 'Actions'] and sheets[1][0][3] == 'Action' and 'École de basket' in [r[3] for r in sheets[1][1:]])
    # impression
    pg.locator('[data-act=bilprint]').click(); pg.wait_for_timeout(700)  # bêta 2.9.0 · n° 280 : dans le lecteur de l'appli, au modèle des convocations
    fr = pg.frame_locator('.docview iframe')
    bt = fr.locator('body').text_content()
    check('Impression · le bilan s’ouvre dans l’appli pour l’imprimer (en-tête et pied mypocketclub)', 'Bilan de l’exercice' in bt and 'Comptes' in bt and 'Document créé et généré avec' in bt and 'Bilan des comptes' in bt)
    pg.click('.docview [data-dv=close]'); pg.wait_for_timeout(200)
    # ===== exercice d'avant : clôture =====
    pg.locator('#cptfy').select_option(info['p']); pg.wait_for_timeout(400)
    t = txt(pg, '#cptbilan')
    check('Exercice d’avant · « Terminé, à clore », résultat + 500 €', 'Terminé, à clore' in t and '+ 500,00 €' in t)
    check('Exercice d’avant · « À vérifier » : 1 dépense sans justificatif', 'À vérifier avant de clore' in t and 'Dépenses sans justificatif' in t)
    pg.locator('[data-act=fyclose]').click(); pg.wait_for_timeout(250)
    check('Clôture · une confirmation d’abord', 'Confirmer' in pg.locator('[data-act=fyclose]').inner_text() and not pg.evaluate("window.__FAKE.club_books.length"))
    pg.locator('[data-act=fyclose]').click(); pg.wait_for_timeout(700)
    check('Clôture · l’exercice est clos jusqu’à sa dernière date', pg.evaluate("window.__FAKE.club_books[0]?.closed_until") == info['pend'] and 'Clos' in txt(pg, '#cptbilan'))
    check('Clôture · le début de l’exercice ne se règle plus', pg.locator('#cptfystart').count() == 0)
    view(pg, 'live')
    row = pg.locator('.cpt .ptable tbody tr', has_text='Maillots')
    check('Clôture · une ligne de l’exercice clos n’a plus « Modifier » ni « Supprimer »', row.locator('[data-act=cptedit], [data-act=cptdel]').count() == 0 and row.locator('.pill', has_text='Clos').count() == 1)
    check('Clôture · une ligne de l’exercice en cours les garde', pg.locator('.cpt .ptable tbody tr', has_text='Arbitre').locator('[data-act=cptedit]').count() == 1)
    pg.locator('[data-act=cptform][data-v=dep]').click(); pg.wait_for_timeout(250)
    pg.fill('#cl3', '10'); pg.select_option('#cl2', 'Matériel'); pg.fill('#cl4', 'Oubli'); pg.fill('#cl1', info['pend'])
    pg.locator('#cptline [type=submit]').click(); pg.wait_for_timeout(400)
    check('Clôture · une dépense datée dans l’exercice clos est refusée', 'exercice clos' in pg.locator('#toast').inner_text() and len(pg.evaluate("window.__FAKE.club_ledger")) == 4)
    pg.locator('#cptline [data-act=cptform]').click(); pg.wait_for_timeout(200)
    # ===== action dans le formulaire =====
    pg.locator('[data-act=cptform][data-v=dep]').click(); pg.wait_for_timeout(250)
    check('Action · la liste propose les actions déjà notées', pg.evaluate("[...document.querySelectorAll('#cptacts option')].map(o=>o.value)") == ['École de basket'])
    pg.fill('#cl3', '60'); pg.select_option('#cl2', 'Déplacements'); pg.fill('#cl4', 'Minibus tournoi'); pg.fill('#cl7', 'Tournoi de Noël')
    pg.locator('#cptline [type=submit]').click(); pg.wait_for_timeout(600)
    check('Action · enregistrée avec la ligne', any(x.get('action') == 'Tournoi de Noël' and x['amount'] == -60 for x in pg.evaluate("window.__FAKE.club_ledger")))
    # ===== réouverture : le trésorier ne la voit pas ; le président, oui =====
    view(pg, 'bilan'); pg.locator('#cptfy').select_option(info['p']); pg.wait_for_timeout(300)
    check('Réouverture · pas pour le trésorier', pg.locator('[data-act=fyreopen]').count() == 0)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.mems.push({id:'m-pres-test',club_id:'c-1',user_id:c.S.session.user.id,role:'president',status:'active',team_id:null}); c.render(true);})()"); pg.wait_for_timeout(400)
    pg.locator('[data-act=fyreopen]').click(); pg.wait_for_timeout(200); pg.locator('[data-act=fyreopen]').click(); pg.wait_for_timeout(700)
    check('Réouverture · le président rouvre l’exercice', pg.evaluate("window.__FAKE.club_books[0]?.closed_until") is None and 'Terminé, à clore' in txt(pg, '#cptbilan'))
    pg.select_option('#cfm', '9'); pg.locator('#cptfystart [type=submit]').click(); pg.wait_for_timeout(700)
    check('Exercice · début changé au 1er septembre', pg.evaluate("window.__FAKE.club_books[0]?.fy_start_month") == 9 and pg.locator('#cfm').input_value() == '9')
    data = pg.evaluate("({a: window.__FAKE.club_accounts, l: window.__FAKE.club_ledger, u: window.__FAKE.club_budget})")

    # ===== tablette et téléphone =====
    for size, nm in [({'width': 820, 'height': 1180}, 'tablette'), ({'width': 390, 'height': 844}, 'telephone')]:
        q = newpage(b, size); seed(q); q.evaluate("(d)=>{window.__FAKE.club_accounts=d.a; window.__FAKE.club_ledger=d.l; window.__FAKE.club_budget=d.u;}", data); go_comptes(q)
        view(q, 'budget')
        ok1 = q.locator('#cptbud .bdin').first.is_visible() and q.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        shot(q, nm + '-260-budget')
        view(q, 'bilan')
        ok2 = q.locator('#cptbilan .bilt').first.is_visible() and q.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        check(f'{nm.capitalize()} · budget et bilan lisibles, rien ne dépasse', ok1 and ok2)
        shot(q, nm + '-260-bilan')
    # ===== lecture seule =====
    ro = newpage(b, {'width': 1366, 'height': 900}, write=False); seed(ro); ro.evaluate("(d)=>{window.__FAKE.club_accounts=d.a; window.__FAKE.club_ledger=d.l; window.__FAKE.club_budget=d.u;}", data); go_comptes(ro)
    view(ro, 'budget')
    check('Lecture seule · budget sans champ ni bouton', ro.locator('#cptbudget input, #cptbudget [type=submit], [data-act=bdcopy]').count() == 0 and ro.locator('#cptbudget .bdt').count() == 2)
    view(ro, 'bilan')
    check('Lecture seule · bilan avec impression et export, sans clôture ni réglage', ro.locator('[data-act=bilprint]').count() == 1 and ro.locator('[data-act=fyclose], #cptfystart').count() == 0)
    b.close()

ok = sum(1 for _, c in results if c)
for n, c in results: print(('  ok    · ' if c else '  ÉCHEC · ') + n)
if errors: print('Erreurs de la page :', errors[:5])
print(f'{ok} réussis sur {len(results)} tests d’écrans ciblés 2.6.0' + ('' if not errors else f' · {len(errors)} erreur(s) de page'))
sys.exit(0 if ok == len(results) and not errors else 1)
