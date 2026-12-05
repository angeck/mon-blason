#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.5.0 (n° 347, chantier claude/80, lot 2) : relevé de banque (chargement, colonnes, pointage, rangement,\ncotisation, annulation), justificatifs, et les trois vues.
Onglet « Comptes » du Trésorier : premier compte, lignes, virement, cotisations reprises toutes seules, heures des coachs à payer,
lecture seule, et téléphone en consultation seule.
Usage : python3 tests/maj_2_4_0.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8796), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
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
    pg.goto('http://127.0.0.1:8796/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate(SEED + "(" + ("[true]" if write else "[false]") + ")"); pg.wait_for_timeout(500)
    return pg

def go_comptes(pg):
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.view={type:'role',id:'f:Trésorier'};})()")
    pg.locator(".tb [data-act=casq][data-v='f:Trésorier'], .casq [data-act=casq][data-v='f:Trésorier']").first.dispatch_event('click'); pg.wait_for_timeout(500)
    pg.locator("[data-act=ftab][data-v=comptes]").first.dispatch_event('click'); pg.wait_for_timeout(600)

def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=True)

txt = lambda pg, sel='.cpt': pg.locator(sel).first.inner_text().replace(' ', ' ').replace('\xa0', ' ')



import base64, datetime
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
def seed(pg):
    return pg.evaluate("""()=>{const D=window.__FAKE, t=new Date(), d=(n)=>new Date(t.getFullYear(),t.getMonth(),t.getDate()-n,12).toLocaleDateString('sv-SE');
      D.club_accounts=[{id:'a1',club_id:'c-1',name:'Compte courant',kind:'banque',opening:1000,opening_day:d(120),is_default:true,position:0,created_at:'2026-11-01T10:00:00Z'},
                       {id:'a2',club_id:'c-1',name:'Caisse',kind:'caisse',opening:50,opening_day:d(120),is_default:false,position:1,created_at:'2026-11-01T10:01:00Z'}];
      D.club_ledger=[{id:'l1',club_id:'c-1',account_id:'a1',day:d(10),label:'Ballons',category:'Matériel',amount:-214.8,created_at:'2026-11-20T10:00:00Z'}];
      D.club_bank_lines=[];
      const own=D.players.filter(p=>!p.from_partner&&!p.deleted_at).map(p=>p.id), pay=D.player_payments.filter(x=>own.includes(x.player_id)).sort((a,b)=>String(b.paid_at).localeCompare(String(a.paid_at)))[0];
      const p=D.players.find(x=>x.id===pay.player_id);
      return {d8:d(8), d2:d(2), d1:d(1), d0:d(0), pay:{id:pay.id, amount:+pay.amount, day:new Date(pay.paid_at).toLocaleDateString('sv-SE'), last:p.last_name, first:p.first_name}};}""")
fr = lambda iso_: datetime.date.fromisoformat(iso_).strftime('%d/%m/%Y')
num = lambda n: f"{n:.2f}".replace('.', ',')
def csv(info, extra=''):
    p = info['pay']
    return ("Relevé du compte courant;;;;\nDate;Libellé;Débit;Crédit;\n"
      f"{fr(info['d8'])};CB DECATHLON 2711 PARIS;214,80;;\n"
      f"{fr(p['day'])};VIR SEPA {p['last'].upper()} {p['first'].upper()};;{num(p['amount'])};\n"
      f"{fr(info['d2'])};FRAIS TENUE DE COMPTE;12,90;;\n"
      f"{fr(info['d1'])};VIR MAIRIE DE TESTVILLE SUBV;;1 500,00;\n"
      f"{fr(info['d1'])};REMISE CHQ 4471203;;35,00;\n" + extra).encode('windows-1252')
def upload(pg, data, name='releve.csv'):
    pg.locator('[data-act=cptform][data-v=import]').click(); pg.wait_for_timeout(250)
    pg.set_input_files('#ci2', files=[{'name': name, 'mimeType': 'text/csv', 'buffer': data}])
    pg.locator('#cptimpf [type=submit]').click(); pg.wait_for_timeout(600)
bank = lambda pg: pg.evaluate("window.__FAKE.club_bank_lines")

with sync_playwright() as p:
    b = p.chromium.launch()
    # ================= ordinateur : charger un relevé =================
    pg = newpage(b, {'width': 1366, 'height': 900}); info = seed(pg); go_comptes(pg)
    check('Ordinateur · bouton « Charger un relevé »', pg.locator('[data-act=cptform][data-v=import]').is_visible())
    upload(pg, csv(info))
    check('Colonnes · première fois : écran des colonnes, avec un aperçu', pg.locator('#cptimpm').is_visible() and pg.locator('#cptimpm .bkprev tbody tr').count() >= 6)
    g = pg.evaluate("[...document.querySelectorAll('#cptimpm select')].map(s=>s.name+'='+s.value)")
    check('Colonnes · devinées : titres en ligne 2, date A, libellé B, débit C, crédit D', g == ['header=1', 'date=0', 'label=1', 'amount=-1', 'debit=2', 'credit=3'])
    shot(pg, 'pc-250-colonnes')
    pg.locator('#cptimpm [type=submit]').click(); pg.wait_for_timeout(400)
    t = txt(pg, '#cptimpc')
    check('Résultat · 5 lignes lues, 5 nouvelles', 'Lignes lues\n5' in t.replace('\t', '\n') or ('5' in t and 'Ajouter les 5 lignes' in t))
    pg.locator('[data-act=cptimpgo]').click(); pg.wait_for_timeout(700)
    bl = bank(pg)
    check('Chargement · 5 lignes dans le relevé, même chargement, montants signés', len(bl) == 5 and len({x['import_id'] for x in bl}) == 1 and sorted(x['amount'] for x in bl) == sorted([-214.8, info['pay']['amount'], -12.9, 1500, 35]))
    acc = pg.evaluate("window.__FAKE.club_accounts.find(a=>a.id==='a1')")
    check('Chargement · les colonnes sont retenues pour ce compte', (acc.get('import_map') or {}).get('debit') == 2 and (acc['import_map'].get('headers') or [])[:2] == ['Date', 'Libellé'])
    t = txt(pg, '#cptbank')
    check('Rapprochement · 2 lignes reconnues (la dépense notée et la cotisation)', 'Reconnues toutes seules · 2' in t and 'Ballons' in t and 'Cotisation ·' in t)
    check('Rangement · 3 lignes à ranger', 'À ranger · 3' in t)
    sel = lambda lab: pg.locator('#cptbank .bk', has_text=lab).locator('select').first.input_value()
    check('Proposition · « FRAIS » → Frais bancaires, « MAIRIE » → Subventions', sel('FRAIS TENUE') == 'Frais bancaires' and sel('MAIRIE') == 'Subventions')
    check('À traiter · tuiles « reconnues » et « à ranger »', 'Lignes de banque reconnues' in txt(pg) and 'Lignes de banque à ranger' in txt(pg))
    shot(pg, 'pc-250-releve')
    pg.locator('[data-act=bkokall]').click(); pg.wait_for_timeout(600)
    bl = bank(pg)
    check('Valider · la dépense et la cotisation sont pointées', any(x.get('ledger_id') == 'l1' for x in bl) and any(x.get('payment_id') == info['pay']['id'] for x in bl))
    check('Lignes · « Pointé » sur la dépense et la cotisation', pg.locator('.cpt .ptable tbody tr', has_text='Ballons').locator('.pill.ok').count() == 1 and pg.locator('.cpt .ptable tbody tr', has_text='Cotisation ·').first.locator('.pill.ok').count() == 1)
    # ranger la ligne de frais
    pg.locator('#cptbank .bk', has_text='FRAIS TENUE').locator('[data-act=bkrank]').click(); pg.wait_for_timeout(600)
    led = pg.evaluate("window.__FAKE.club_ledger"); fl = [x for x in led if x['category'] == 'Frais bancaires']
    check('Ranger · une dépense « Frais bancaires » de 12,90 € est créée et pointée', len(fl) == 1 and fl[0]['amount'] == -12.9 and any(x.get('ledger_id') == fl[0]['id'] for x in bank(pg)))
    # cotisation d'un joueur
    pg.locator('#cptbank .bk', has_text='REMISE CHQ').locator('select').select_option('cotis'); pg.wait_for_timeout(400)
    ps = pg.locator('#cptbank .bk', has_text='REMISE CHQ').locator('select').nth(1)
    check('Cotisation · la liste des joueurs apparaît', ps.is_visible())
    pid = pg.evaluate("[...document.querySelectorAll('#cptbank .bk select')].find(s=>s.id.startsWith('bkp-')).options[1].value")
    ps.select_option(pid)
    n0 = len(pg.evaluate("window.__FAKE.player_payments"))
    pg.locator('#cptbank .bk', has_text='REMISE CHQ').locator('[data-act=bkcotis]').click(); pg.wait_for_timeout(800)
    pp = pg.evaluate("window.__FAKE.player_payments")
    newp = [x for x in pp if x['player_id'] == pid and float(x['amount']) == 35 and x.get('method') == 'Virement']
    check('Cotisation · versement de 35 € noté dans Cotisations, en virement', len(pp) == n0 + 1 and len(newp) == 1)
    check('Cotisation · la ligne du relevé est reliée au versement', any(x.get('payment_id') == newp[0]['id'] for x in bank(pg)) if newp else False)
    # écarter puis remettre
    pg.locator('#cptbank .bk', has_text='MAIRIE').locator('[data-act=bkign]').click(); pg.wait_for_timeout(600)
    check('Écarter · la ligne quitte « à ranger »', 'À ranger' not in txt(pg, '#cptbank') and 'Revoir 1 ligne écartée' in txt(pg, '#cptbank'))
    pg.locator('[data-act=bkshowign]').click(); pg.wait_for_timeout(250)
    pg.locator('#cptbank .bk', has_text='MAIRIE').locator('[data-act=bkunign]').click(); pg.wait_for_timeout(600)
    check('Remettre à ranger · elle revient', 'À ranger · 1' in txt(pg, '#cptbank'))
    # même fichier une deuxième fois : colonnes retenues, rien de nouveau
    upload(pg, csv(info))
    t = txt(pg, '#cptimpc') if pg.locator('#cptimpc').count() else ''
    check('Deuxième chargement · colonnes reprises sans question, 5 lignes « déjà chargées »', pg.locator('#cptimpm').count() == 0 and 'Déjà chargées' in t and 'Rien de nouveau' in t)
    pg.locator('#cptimpc [data-act=cptform]').click(); pg.wait_for_timeout(200)
    # mois suivant : le libellé appris
    upload(pg, csv(info, f"{fr(info['d0'])};CB DECATHLON 0112 EVRY;45,00;;\n"))
    pg.locator('[data-act=cptimpgo]').click(); pg.wait_for_timeout(700)
    row = pg.locator('#cptbank .bk', has_text='0112')
    check('Apprentissage · « DECATHLON » proposé en Matériel, « comme la dernière fois »', row.locator('select').first.input_value() == 'Matériel' and 'comme la dernière fois' in row.inner_text())
    # annuler le dernier chargement
    pg.locator('[data-act=bkundo]').click(); pg.wait_for_timeout(250); pg.locator('[data-act=bkundo]').click(); pg.wait_for_timeout(600)
    check('Annuler ce chargement · la ligne « 0112 » quitte le relevé, les autres restent', len(bank(pg)) == 5 and not [x for x in bank(pg) if '0112' in x['label']])
    # ================= justificatifs =================
    check('À traiter · « Dépenses sans justificatif »', 'Dépenses sans justificatif' in txt(pg))
    pg.locator('[data-act=cptnorcpt]').click(); pg.wait_for_timeout(300)
    check('Filtre · seulement les dépenses sans justificatif (les frais bancaires n’en ont pas besoin)', 'Dépenses sans justificatif' in txt(pg, '#cptlines') and pg.locator('#cptlines .ptable tbody tr').count() == 1)
    pg.locator('#cptlines .ptable tbody tr', has_text='Ballons').locator('[data-act=cptedit]').click(); pg.wait_for_timeout(300)
    pg.set_input_files('#cl6', files=[{'name': 'ticket.png', 'mimeType': 'image/png', 'buffer': PNG}])
    pg.locator('#cptline [type=submit]').click(); pg.wait_for_timeout(900)
    l1 = pg.evaluate("window.__FAKE.club_ledger.find(x=>x.id==='l1')")
    ups = pg.evaluate("window.__CALLS.filter(c=>c[0]==='upload'&&c[1]==='club-receipts')")
    check('Justificatif · photo réduite en JPEG, rangée sous <club>/<ligne>/', len(ups) == 1 and ups[0][2].startswith('c-1/l1/') and ups[0][2].endswith('.jpg') and l1.get('receipt_path') == ups[0][2])
    check('Justificatif · lien « Justificatif » sur la ligne, plus de tuile', pg.locator('.cpt .ptable tbody tr', has_text='Ballons').locator('[data-act=cptrcptview]').count() == 1 and 'Dépenses sans justificatif' not in txt(pg))
    pg.locator('.cpt .ptable tbody tr', has_text='Ballons').locator('[data-act=cptedit]').click(); pg.wait_for_timeout(300)
    pg.set_input_files('#cl6', files=[{'name': 'facture.pdf', 'mimeType': 'application/pdf', 'buffer': b'%PDF-1.4\n' + b'0' * 1200000}])
    pg.locator('#cptline [type=submit]').click(); pg.wait_for_timeout(700)
    check('Justificatif · PDF de plus d’1 Mo refusé, l’ancien est gardé', 'dépasse 1 Mo' in pg.locator('#toast').inner_text() and pg.evaluate("window.__FAKE.club_ledger.find(x=>x.id==='l1').receipt_path") == l1['receipt_path'])
    pg.locator('.cpt .ptable tbody tr', has_text='Ballons').locator('[data-act=cptedit]').click(); pg.wait_for_timeout(300)
    pg.locator('[data-act=cptrcptdel]').click(); pg.wait_for_timeout(200); pg.locator('[data-act=cptrcptdel]').click(); pg.wait_for_timeout(600)
    rm = pg.evaluate("window.__CALLS.filter(c=>c[0]==='remove'&&c[1]==='club-receipts')")
    check('Justificatif · « Retirer » efface le fichier et le lien', pg.evaluate("window.__FAKE.club_ledger.find(x=>x.id==='l1').receipt_path") in (None, '') and any(l1['receipt_path'] in c[2] for c in rm))
    data = pg.evaluate("({a: window.__FAKE.club_accounts, l: window.__FAKE.club_ledger, b: window.__FAKE.club_bank_lines})")

    # ================= tablette =================
    tb = newpage(b, {'width': 820, 'height': 1180}); seed(tb); tb.evaluate("(d)=>{window.__FAKE.club_accounts=d.a; window.__FAKE.club_ledger=d.l; window.__FAKE.club_bank_lines=d.b;}", data); go_comptes(tb)
    check('Tablette · « Charger un relevé » et le relevé', tb.locator('[data-act=cptform][data-v=import]').is_visible() and tb.locator('#cptbank').is_visible())
    check('Tablette · rien ne dépasse en largeur', tb.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
    shot(tb, 'tablette-250')
    # ================= téléphone =================
    ph = newpage(b, {'width': 390, 'height': 844}); seed(ph); ph.evaluate("(d)=>{window.__FAKE.club_accounts=d.a; window.__FAKE.club_ledger=d.l; window.__FAKE.club_bank_lines=d.b;}", data); go_comptes(ph)
    check('Téléphone · pas de chargement de relevé', not ph.locator('[data-act=cptform][data-v=import]').is_visible())
    check('Téléphone · le relevé se range aussi (liste et bouton)', ph.locator('#cptbank .bk', has_text='MAIRIE').locator('select').is_visible() and ph.locator('#cptbank [data-act=bkrank]').first.is_visible())
    ph.locator('#cptbank .bk', has_text='MAIRIE').locator('[data-act=bkrank]').click(); ph.wait_for_timeout(700)
    check('Téléphone · la subvention est rangée', [x for x in ph.evaluate("window.__FAKE.club_ledger") if x['category'] == 'Subventions' and x['amount'] == 1500])
    check('Téléphone · « Pointé » dans la liste des lignes', ph.locator('.cpt .list.cpt-tel .pill.ok').count() >= 3)
    check('Téléphone · rien ne dépasse en largeur', ph.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
    shot(ph, 'telephone-250')
    # ================= lecture seule =================
    ro = newpage(b, {'width': 1366, 'height': 900}, write=False); seed(ro); ro.evaluate("(d)=>{window.__FAKE.club_accounts=d.a; window.__FAKE.club_ledger=d.l; window.__FAKE.club_bank_lines=d.b;}", data); go_comptes(ro)
    check('Lecture seule · le relevé se lit, sans aucun bouton', ro.locator('#cptbank').is_visible() and ro.locator('#cptbank button, #cptbank select').count() == 0 and ro.locator('[data-act=cptform]').count() == 0)
    b.close()

ok = sum(1 for _, c in results if c)
for n, c in results: print(('  ok    · ' if c else '  ÉCHEC · ') + n)
if errors: print('Erreurs de la page :', errors[:5])
print(f'{ok} réussis sur {len(results)} tests d’écrans ciblés 2.5.0' + ('' if not errors else f' · {len(errors)} erreur(s) de page'))
sys.exit(0 if ok == len(results) and not errors else 1)
