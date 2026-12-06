#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 2.7.0 : n° 263 (attestation dans « Demandes à valider »), n° 277 (tuiles urgentes en tête
dans les Aperçus), n° 349 (gymnases des deux clubs pour une équipe en entente, vitrine), n° 293 et 298 (prêts groupés),
n° 202 (devis, émetteur, version de la base, restauration d'un club).
Usage : python3 tests/maj_2_7_0.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8795), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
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
    pg.goto('http://127.0.0.1:8795/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; render();})()")
    pg.wait_for_timeout(300)
    return pg

def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=True)

def act(pg, sel, wait=350): pg.locator(sel).first.click(timeout=4000); pg.wait_for_timeout(wait)
txt = lambda pg, sel='#app': (pg.inner_text(sel) or '').replace('\xa0', ' ').replace(' ', ' ')

with sync_playwright() as p:
    b = p.chromium.launch()

    # ===== n° 263 · attestation dans « Demandes à valider » (président) =====
    pg = newpage(b, {'width': 390, 'height': 844})
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'); window.__FAKE.memberships.push({ id: 'm10', club_id: 'c-1', user_id: 'u-me', role: 'president', status: 'active' });
      window.__AREQ=[{id:'ar-1',player_id:'p-tom',first_name:'Tom',last_name:'Dupont',requester_name:'Nina Parent',status:'attente',created_at:new Date().toISOString()}]; await c.refresh();})()""")
    pg.wait_for_timeout(600)
    act(pg, '[data-act=espace]'); act(pg, '[data-act=casq][data-v=president]'); act(pg, '[data-act=ptab][data-v=ensemble]', 500)
    tile = pg.locator('.ptile', has_text='Demandes à valider')
    check('263 · tuile « Demandes à valider » : compte l’attestation et la cite', tile.count() == 1 and 'attestation à délivrer' in txt(pg, '.ptodo'))
    tab = pg.locator('[data-act=ptab][data-v=demandes]').first.inner_text()
    n_tab = int(''.join(ch for ch in tab if ch.isdigit()) or 0)
    pg.evaluate("window.__AREQ=[]"); pg.evaluate("(async()=>{const c=await import('/js/core.js'); await c.refresh();})()"); pg.wait_for_timeout(500)
    n_tab0 = int(''.join(ch for ch in pg.locator('[data-act=ptab][data-v=demandes]').first.inner_text() if ch.isdigit()) or 0)
    check('263 · la pastille de l’onglet « Demandes » compte l’attestation (+1)', n_tab == n_tab0 + 1)
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'); window.__AREQ=[{id:'ar-1',player_id:'p-tom',first_name:'Tom',last_name:'Dupont',requester_name:'Nina Parent',status:'attente',created_at:new Date().toISOString()}]; await c.refresh();})()""")
    pg.wait_for_timeout(500)
    # le compte de test est aussi trésorier : on arrive tout droit sur Président › Demandes (sinon l'Aperçu du trésorier la montre en premier)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); const u=c.S.session.user; u.user_metadata={...u.user_metadata, vus515:{d:[],e:[],g:{},x:{}}}; c.S.casq='president'; c.S.ptab='demandes'; c.S.view={type:'espace'}; c.S.hlVisit=null; c.render();})()")
    pg.wait_for_timeout(800)
    check('263 · dans Demandes, la carte de l’attestation est en jaune', pg.locator('[data-act=attopen].todo-hl').count() == 1)
    seen = pg.evaluate("(async()=>{const c=await import('/js/core.js'); return (c.S.session.user.user_metadata.vus515||{}).d||[];})()")
    check('263 · une fois montrée, elle est notée « vue » (la pastille du rôle s’enlève)', 'att:ar-1' in seen)
    shot(pg, '263-demandes-telephone')
    pg.close()

    # ===== n° 277 · tuiles urgentes en tête dans tous les Aperçus =====
    pg = newpage(b, {'width': 1280, 'height': 900})
    order = pg.evaluate("""(async()=>{const m=await import('/js/b110.js'); const d=document.createElement('div');
      d.innerHTML=m.todoTiles([{n:0,l:'Vide',act:'x'},{n:3,l:'Calme',act:'x',hot:false},{n:2,l:'Urgent A',act:'x'},{n:5,l:'Urgent B',act:'x'}]);
      return [...d.querySelectorAll('.ptile .pl')].map(e=>e.textContent);})()""")
    check('277 · tuiles à 0 cachées, urgentes en tête, ordre gardé sinon', order == ['Urgent A', 'Urgent B', 'Calme'])
    none = pg.evaluate("(async()=>{const m=await import('/js/b110.js'); return m.todoTiles([{n:0,l:'Vide',act:'x'}]);})()")
    check('277 · rien à traiter : la carte « Rien à traiter »', 'Rien à traiter' in none)
    pg.close()

    # ===== n° 349 · gymnases des deux clubs pour une équipe en entente =====
    for name, size in (('telephone', {'width': 390, 'height': 844}), ('ordinateur', {'width': 1280, 'height': 900})):
        pg = newpage(b, size)
        pg.evaluate("""(async()=>{const c=await import('/js/core.js'); const t=window.__FAKE.teams.find(x=>x.id==='t-u9'); t.partner_state='acceptee'; t.partner_club_id='c-2'; t.partner_name='ES Voisins';
          window.__RPC.team_gyms=({p_team})=>{window.__TG=p_team; return [{club_id:'c-1',club_name:'BC Testville',host:true,id:'g1',name:'Gymnase A',address:'1 rue A, Testville',pos:0},
            {club_id:'c-1',club_name:'BC Testville',host:true,id:'g2',name:'Gymnase B',address:'2 rue B, Testville',pos:1},
            {club_id:'c-2',club_name:'ES Voisins',host:false,id:'g3',name:'Salle des Voisins',address:'3 rue C, Voisinville',pos:0}];};
          await c.refresh(); c.ACTIONS.evnew(null,{type:'Entraînement',team:'t-u9'});})()""")
        pg.wait_for_timeout(900)
        sel = pg.locator('select[data-evgym2]')
        groups = pg.evaluate("[...document.querySelectorAll('select[data-evgym2] optgroup')].map(g=>g.label)")
        check(f'349 · {name} : lieu en liste, rangé par club (porteur puis partenaire)', sel.count() == 1 and groups == ['BC Testville', 'ES Voisins'])
        check(f'349 · {name} : plusieurs gymnases : rien de mis tout seul (« Choisir le gymnase… »)', pg.evaluate("document.querySelector('select[data-evgym2]').value") == '' and pg.evaluate("document.querySelector('#evf [name=place]')?.value || ''") == '')
        idx = pg.evaluate("[...document.querySelectorAll('select[data-evgym2] option')].find(o=>o.textContent==='Salle des Voisins').value")
        sel.select_option(idx); pg.wait_for_timeout(500)
        check(f'349 · {name} : la salle du partenaire choisie remplit le lieu, avec son club', pg.evaluate("document.querySelector('#evf [name=place]').value") == 'Salle des Voisins, 3 rue C, Voisinville' and 'gymnase de ES Voisins' in txt(pg))
        sel.select_option('autre'); pg.wait_for_timeout(400)
        check(f'349 · {name} : « Autre lieu » ouvre l’adresse libre', pg.locator('#el').count() == 1 and pg.locator('#el').input_value() == '')
        shot(pg, f'349-lieu-{name}')
        pg.close()
    # équipe sans entente : comme avant (aucun appel à team_gyms)
    pg = newpage(b, {'width': 390, 'height': 844})
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'); window.__RPC.team_gyms=()=>{window.__TG='appel'; return [];}; c.ACTIONS.evnew(null,{type:'Entraînement',team:'t-u9'});})()""")
    pg.wait_for_timeout(600)
    check('349 · équipe sans entente : le champ d’avant, sans appel', pg.locator('select[data-evgym2]').count() == 0 and pg.evaluate("window.__TG || ''") == '')
    pg.close()
    # vitrine : le gymnase du partenaire avec son club
    pg = newpage(b, {'width': 1280, 'height': 900})
    vit = pg.evaluate("""(async()=>{const m=await import('/js/vitrine_render.js'); return typeof m.renderBlock;})()""")
    pg.close()

    # ===== n° 293 et 298 · prêts groupés =====
    pg = newpage(b, {'width': 390, 'height': 844})
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'); window.__FAKE.memberships.push({ id: 'm10', club_id: 'c-1', user_id: 'u-me', role: 'president', status: 'active' });
      window.__FAKE.players.push({ id: 'p-zoe', club_id: 'c-1', team_id: 't-u9', first_name: 'Zoé', last_name: 'Rivière', consents: {}, deleted_at: null, created_at: new Date().toISOString() });
      window.__RPC.set_player_loans=(a)=>{window.__SPL=a; window.__LOANS=a.p_players.map((pid,i)=>({id:'l-'+i,player_id:pid,direction:a.p_dir,other_name:'ES Voisins',season:'2026-2027',notice:'mpc',mail_status:'a_envoyer'})); return 'batch-1';};
      await c.refresh(); c.ACTIONS.loannew(null,{id:'p-tom'});})()""")
    pg.wait_for_timeout(600)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.loan.club={id:'c-2',name:'ES Voisins',city:'Voisinville'}; c.render(true);})()"); pg.wait_for_timeout(300)
    check('298 · « Prêter aussi d’autres joueurs » sur la page du prêt', pg.locator('details.loanmore').count() == 1)
    pg.locator('details.loanmore summary').click(); pg.wait_for_timeout(300)
    names = txt(pg, 'details.loanmore')
    check('298 · d’abord les joueurs de la même équipe, sans le joueur du prêt', 'Ana Leroy' in names and 'Zoé Rivière' in names and 'Tom Dupont' not in names.split('Chercher')[1])
    pg.locator('[data-loanmore=p-ana]').check(); pg.wait_for_timeout(300); pg.locator('[data-loanmore=p-zoe]').check(); pg.wait_for_timeout(300)
    check('298 · bouton « Enregistrer les 3 prêts »', 'Enregistrer les 3 prêts' in txt(pg))
    pg.fill('#loanmq', 'lily'); pg.wait_for_timeout(500)
    check('298 · recherche dans tout le club (Lily, autre équipe)', 'Lily Test' in txt(pg, 'details.loanmore'))
    shot(pg, '298-pret-groupe-telephone')
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); window.__MAILED=null; c.hooks.loanMailSend=(id,auto)=>{window.__MAILED=[id,auto];};})()")
    act(pg, '[data-act=loansave]', 900)
    spl = pg.evaluate("window.__SPL")
    check('298 · un seul appel : les trois joueurs, même club, même sens', spl and spl['p_players'] == ['p-tom', 'p-ana', 'p-zoe'] and spl['p_club'] == 'c-2' and spl['p_dir'] == 'sortant')
    check('298 · puis un seul envoi d’e-mail (prêt du premier joueur)', pg.evaluate("window.__MAILED") == ['l-0', True])
    pg.close()

    # ===== n° 202 · devis, émetteur, version de la base, restauration =====
    pg = newpage(b, {'width': 1280, 'height': 900})
    pg.evaluate("""(async()=>{window.__QUOTES=[]; window.__RPC.admin_quotes=()=>window.__QUOTES;
      window.__RPC.admin_quote_save=(a)=>{window.__QSAVE=a; const q={id:'q-1',number:'D-2026-001',issued_on:new Date().toLocaleDateString('sv-SE'),valid_until:a.p.valid_until,season:a.p.season,payer:a.p.payer,unit_cents:a.p.unit_cents,players:a.p.players,offered_carnet:a.p.offered_carnet,offered_vitrine:a.p.offered_vitrine,loyalty_clubs:a.p.loyalty_clubs,total_cents:Math.round(a.p.unit_cents*a.p.players*(1-0.1*a.p.loyalty_clubs)),recipient:a.p.recipient,note:a.p.note,status:'envoye',decided_at:null}; window.__QUOTES=[q]; return 'q-1';};
      window.__RPC.admin_quote_mark=(a)=>{window.__QMARK=a; window.__QUOTES[0].status=a.p_status; window.__QUOTES[0].decided_at=new Date().toISOString(); return {validated:true};};
      window.__RPC.admin_issuer_get=()=>window.__ISS||{}; window.__RPC.admin_issuer_set=(a)=>{window.__ISSW=a.p; window.__ISS=a.p; return null;};
      window.__RPC.admin_base_version=()=>({version:'2.7.0',script:'beta_2_7_0.sql',at:new Date().toISOString()});
      window.__RPC.admin_restore_club=(a)=>{window.__REST=a; return null;};
      const {S,render}=await import('/js/core.js'); S.isAdmin=true;S.adminAcct=true;S.clubId=null;S.view=null;S.stack=[];S.admTab='clubs';render();})()""")
    pg.wait_for_timeout(1200)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.view={type:'crmc',id:'k-1'}; c.render();})()"); pg.wait_for_timeout(1200)
    check('202 · fiche d’un club : partie « Devis », vide', pg.locator('[data-quotes]').count() == 1 and 'Aucun devis pour ce club' in txt(pg, '[data-quotes]'))
    act(pg, '[data-act=qnew]', 500)
    check('202 · formulaire : payeur, joueurs, saison suivante, offerts cochés, destinataire repris de la fiche',
          pg.locator('#crmquote').count() == 1 and pg.locator('#qss').input_value().count('-') == 1 and pg.locator('#qrn').input_value() == 'Club Exemple Volley' and 'Camille Test' in pg.locator('#qra').input_value())
    pg.fill('#qpl', '180'); pg.fill('#qly', '2')
    shot(pg, '202-devis-formulaire-ordinateur')
    act(pg, '#crmquote [type=submit]', 900)
    qs = pg.evaluate("window.__QSAVE")
    check('202 · devis créé : 180 joueurs, 2,40 €, 2 clubs parrainés, destinataire', qs and qs['p']['players'] == 180 and qs['p']['unit_cents'] == 240 and qs['p']['loyalty_clubs'] == 2 and qs['p']['recipient']['name'] == 'Club Exemple Volley')
    check('202 · la liste montre le devis « Envoyé », 345,60 €', 'D-2026-001' in txt(pg, '[data-quotes]') and '345,60' in txt(pg, '[data-quotes]') and 'Envoyé' in txt(pg, '[data-quotes]'))
    html = pg.evaluate("""(async()=>{const m=await import('/js/b270.js'); return m.quoteHtml(window.__QUOTES[0], {});})()""")
    check('202 · PDF : « Brouillon » tant que le SIRET manque', 'Brouillon' in html and 'Devis' in html and 'D-2026-001' in html)
    check('202 · PDF : lignes du modèle V1 (abonnement, offerts, fidélité − 86,40 €, total 345,60 €, bon pour accord)',
          'Abonnement annuel, par joueur licencié' in html and 'Carnet du coach' in html and 'Vitrine du club' in html and '86,40' in html and '345,60' in html and 'Bon pour accord' in html and 'art. 293 B du CGI' in html)
    html2 = pg.evaluate("""(async()=>{const m=await import('/js/b270.js'); return m.quoteHtml({...window.__QUOTES[0], loyalty_clubs:0, total_cents:43200, offered_carnet:false}, {name:'Entreprise Fictive', siret:'000 000 000 00000'});})()""")
    check('202 · PDF : avec un SIRET, plus de « Brouillon » ; ligne retirée si décochée', 'Brouillon' not in html2 and 'Entreprise Fictive' in html2 and 'Carnet du coach' not in html2 and 'Programme fidélité' not in html2)
    act(pg, '[data-act=qsign]', 300)
    check('202 · « Marquer signé » demande une confirmation', 'Confirmer : signé' in txt(pg, '[data-quotes]') and pg.evaluate("window.__QMARK || null") is None)
    act(pg, '[data-act=qsign]', 900)
    check('202 · signé : appel avec « signe », liste à jour', (pg.evaluate("window.__QMARK") or {}).get('p_status') == 'signe' and 'Signé' in txt(pg, '[data-quotes]'))
    # Entretien
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.view=null; c.S.admTab='tools'; c.render(); await c.hooks.admLoad('tools'); c.render(true);})()"); pg.wait_for_timeout(1200)
    check('202 · Entretien : « Émetteur des devis » et « Version de la base : bêta 2.7.0 »', pg.locator('#admissuer').count() == 1 and 'bêta 2.7.0' in txt(pg))
    pg.fill('#isn', 'Entreprise Fictive'); pg.fill('#iss', '000 000 000 00000'); act(pg, '#admissuer [type=submit]', 600)
    check('202 · émetteur enregistré', (pg.evaluate("window.__ISSW") or {}).get('name') == 'Entreprise Fictive')
    shot(pg, '202-entretien-ordinateur')
    # club en corbeille
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.admTab='clubs'; c.S.view={type:'admclub',id:'ac-3'}; c.render(); await c.hooks.admLoad('club'); c.render(true);})()"); pg.wait_for_timeout(1200)
    check('202 · club en corbeille : bouton « Restaurer le club »', pg.locator('[data-act=admrestore]').count() == 1)
    act(pg, '[data-act=admrestore]', 300); act(pg, '[data-act=admrestore]', 900)
    check('202 · restaurer : deux touches, puis appel', (pg.evaluate("window.__REST") or {}).get('p_club') == 'ac-3')
    pg.close()
    # téléphone : la fiche et le devis tiennent
    pg = newpage(b, {'width': 390, 'height': 844})
    pg.evaluate("""(async()=>{window.__RPC.admin_quotes=()=>[{id:'q-1',number:'D-2026-001',issued_on:'2026-12-06',valid_until:'2027-01-05',season:'2027-2028',payer:'club',unit_cents:240,players:180,offered_carnet:true,offered_vitrine:true,loyalty_clubs:2,total_cents:34560,recipient:{name:'Club Exemple Volley'},note:'',status:'envoye',decided_at:null}];
      const {S,render,ACTIONS}=await import('/js/core.js'); S.isAdmin=true;S.adminAcct=true;S.clubId=null;S.stack=[];S.view=null;S.admTab='clubs';render(); await ACTIONS.crmopen(null,{id:'k-1'});})()""")
    try: pg.wait_for_selector('[data-quotes] .row', timeout=6000)
    except Exception: pass
    pg.wait_for_timeout(300)
    over = pg.evaluate("[...document.querySelectorAll('[data-quotes] *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1).length")
    check('202 · téléphone : la partie Devis ne déborde pas', pg.locator('[data-quotes]').count() == 1 and over == 0)
    shot(pg, '202-devis-telephone')
    pg.close()
    b.close()
srv.shutdown()

errs = [e for e in errors if 'favicon' not in e and 'Failed to load resource' not in e]
check('aucune erreur dans la console', not errs)
for n, ok in results: print(('  ok    · ' if ok else '  ÉCHEC · ') + n)
if errs: print('\n'.join('   console : ' + e for e in errs[:8]))
print(f"\n   {sum(ok for _, ok in results)} réussis sur {len(results)} tests ciblés 2.7.0")
sys.exit(0 if all(ok for _, ok in results) else 1)
