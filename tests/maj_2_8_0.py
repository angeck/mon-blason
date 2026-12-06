#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 2.8.0 « aide » : FAQ, « Me montrer », onboarding et captures des bêtas 2.1.0 à 2.7.0.
Usage : python3 tests/maj_1_18_0.py (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, threading, functools, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8786), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))
STAND = r"""window.__STAND={'t-u9':{comp:'Départementale Mixte U9 · Division 2',poule:'Poule B',source:'FFBB',sport:'basket',at:new Date(Date.now()-10*3600e3).toISOString(),
  rows:[{r:1,team:'ÉTOILE DU PLATEAU',pts:10,j:5,g:5,p:0},{r:2,team:'BC TESTVILLE',pts:9,j:5,g:4,p:1,me:true}],results:[]}};"""
FONC = {'GE': "Gestionnaire de l'appli", 'SE': 'Secrétaire', 'CR': 'Correspondant rencontres', 'DT': 'Directeur technique', 'B1': 'Chargé de communication', 'VP': 'Vice-président', 'COM': 'Chargé de communication', 'EV': 'Responsable événements'}
# « Me montrer » s'arrête avant la fin, et c'est voulu : la dernière zone n'existe qu'après un geste de la personne
# (autoriser les notifications, vérifier une liste, avoir des heures à envoyer, une mission à relancer)
STOPS = {'T2', 'C2', 'C12', 'SE2', 'CR3'}

def setup(pg, i):
    f = next((v for k, v in FONC.items() if i.startswith(k)), 'Trésorier')
    pres = i.startswith(('PR', 'VI')); sup = len(i) > 1 and i[0] == 'S' and i[1].isdigit()
    pg.evaluate("""(async([f,pres,sup])=>{const D=window.__FAKE; D.__m0=D.__m0||JSON.stringify(D.memberships); D.memberships=JSON.parse(D.__m0);
      if(sup){D.memberships=D.memberships.filter(m=>m.user_id!=='u-me'); D.memberships.push({id:'m-sup',club_id:'c-1',user_id:'u-me',role:'supporteur',status:'active'});}
      else D.memberships.find(m=>m.id==='m1').fonction=f;
      D.memberships=D.memberships.filter(m=>m.id!=='m10'); if(pres) D.memberships.push({id:'m10',club_id:'c-1',user_id:'u-me',role:'president',status:'active'});
      const c=await import('/js/core.js'); c.S.obShow=null; c.S.view=null; c.S.stack=[]; c.S.tab=0; c.S.casq=null; c.S.ftabs={}; c.S.ptab=null; c.S.lf=null; await c.refresh();})""", [f, pres, sup])
    pg.wait_for_timeout(200)

with sync_playwright() as p:
    b = p.chromium.launch()
    def page(w, h):
        ctx = b.new_context(viewport={'width': w, 'height': h}, locale='fr-FR')
        ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
        ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
        ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
        ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true;" + STAND)
        pg.goto('http://127.0.0.1:8786/index.html'); pg.wait_for_selector('.tb', timeout=8000)
        pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; render();})()")
        pg.wait_for_timeout(300)
        return pg

    NEW = ['TR5', 'TR6', 'TR7', 'EVR1', 'EVR2', 'EVR3', 'EVR4']
    # ---------- 1 · « Me montrer » des nouvelles fiches du trésorier va au bout, téléphone et ordinateur (TR6 sur téléphone : la phrase « sur tablette ou ordinateur ») ----------
    for w, h, nom in ((390, 844, 'téléphone'), (1280, 800, 'ordinateur')):
        pg = page(w, h)
        for i in ('TR5', 'TR6', 'TR7'):
            setup(pg, i)
            if w == 1280 and i == 'TR5': pg.evaluate("(async()=>{const c=await import('/js/core.js'); window.__FAKE.club_accounts=[]; c.S.cpt=null;})()")   # sans compte : le formulaire du premier compte
            else: pg.evaluate("(async()=>{const c=await import('/js/core.js'); window.__FAKE.club_accounts=[{id:'acc1',club_id:'c-1',name:'Compte courant',kind:'banque',opening:1523,opening_day:'2026-07-01',is_default:true,position:0}]; c.S.cpt=null;})()")
            r = pg.evaluate("(async(id)=>{const m=await import('/js/v55.js'); return await m.goFiche(id);})", i); pg.wait_for_timeout(900)
            st = pg.evaluate("(async(id)=>{const m=await import('/js/v55.js'); return m.obProgress(id);})", i)
            check(f"{nom} · {i} · « Me montrer » va au bout ({st['at']}/{st['last']})", r and st['reached'])
        pg.context.close()

    # ---------- 2 · FAQ : les nouvelles fiches, rangées une fois ----------
    pg = page(390, 844); setup(pg, 'PR1')
    pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); S.view={type:'faq'}; render();})()"); pg.wait_for_timeout(400)
    rows = pg.evaluate("[...document.querySelectorAll('[data-act=obfiche][data-faq]')].map(e=>e.dataset.id)")
    allids = pg.evaluate("(async()=>{const m=await import('/js/v55.js'); return Object.keys(m.FICHES);})()")
    check('FAQ du président : chaque fiche est rangée dans un groupe, une seule fois', sorted(rows) == sorted(x for x in allids if x != 'C19') and len(set(rows)) == len(rows))
    txt = pg.inner_text('#app')
    check('FAQ : un groupe « Rendez-vous »', 'Rendez-vous' in txt)
    for q in ('Comment noter une dépense ou une recette ?', 'Comment charger le relevé de la banque ?', 'Budget, bilan et clôture de l’exercice', 'Comment mettre une affiche sur un rendez-vous ?',
              'Comment discuter d’un rendez-vous avec les autres ?', 'Organiser : discussion et annonces d’un rendez-vous', 'Comment rendre public un rendez-vous et le partager ?'):
        check(f'FAQ · « {q} »', q in txt)
    allt = pg.evaluate("(async()=>{const m=await import('/js/v55.js'); return JSON.stringify(Object.values(m.FICHES).map(f=>[f.q, f.why, f.steps]));})()")
    check('prêts groupés expliqués (C17)', 'Prêter aussi d’autres joueurs' in allt)
    check('gymnases des deux clubs expliqués (E1, K13)', allt.count('gymnases de l’autre club') + allt.count('gymnases des deux clubs') >= 2)
    check('attestation dans « Demandes à valider » (TR4) et tuiles urgentes en tête (PR6)', 'compte dans la tuile « Demandes à valider »' in allt and 'Les tuiles jaunes, urgentes, sont en tête' in allt)
    for word, fid in (('relevé', 'TR6'), ('discussion', 'EVR2'), ('public', 'EVR4'), ('budget', 'TR7'), ('affiche', 'EVR1')):
        pg.fill('#faqq', word); pg.wait_for_timeout(250)
        vis = pg.evaluate("[...document.querySelectorAll('[data-act=obfiche][data-faq]')].filter(e=>e.style.display!=='none').map(e=>e.dataset.id)")
        check(f'recherche « {word} » : la fiche {fid} sort', fid in vis)
    pg.fill('#faqq', '')
    for i in ('EVR1', 'EVR2', 'EVR3', 'EVR4'):
        check(f'{i} : ses étapes se lisent (au moins trois)', pg.evaluate("(async(id)=>{const m=await import('/js/v55.js'); return m.FICHES[id].steps.length;})", i) >= 3)

    # ---------- 3 · onboarding du trésorier : « Découvrir l’onglet Comptes » ----------
    setup(pg, 'TR1')
    pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); const u=S.session.user; u.user_metadata={...u.user_metadata, onboarding:{}}; window.__OBCLOSED=false; S.view=null; S.obOpen=true; render();})()"); pg.wait_for_timeout(500)
    lines = pg.evaluate("(async()=>{const m=await import('/js/v55.js'); return m.obLines();})()")
    check('onboarding du trésorier : TR5 après TR1 à TR3, et pas TR6 ni TR7 (FAQ seulement)', all(x in lines for x in ('TR1', 'TR2', 'TR3', 'TR5')) and 'TR6' not in lines and 'TR7' not in lines)
    setup(pg, 'SE1')
    lines = pg.evaluate("(async()=>{const m=await import('/js/v55.js'); return m.obLines();})()")
    check('onboarding du secrétaire : pas de fiche des comptes', 'TR5' not in lines)

    # ---------- 4 · captures : trois vues, nouvelles fiches comprises ----------
    shots = pg.evaluate("(async()=>{const m=await import('/js/faq_shots.js'); return [...m.SHOTS];})()")
    miss = [f'{i}-{s}' for i in shots for s in ('tel', 'tab', 'pc') if not os.path.exists(os.path.join(ROOT, 'img', 'faq', f'{i}-{s}.jpg'))]
    check(f'captures : {len(shots)} fiches, trois vues chacune, aucune image manquante', len(shots) >= 50 and not miss)
    for i in ('TR5', 'TR6', 'TR7'):
        check(f'captures · {i}', i in shots)
    # ---------- 5 · vidéos, présentation et accueil.html ----------
    chap = json.load(open(os.path.join(ROOT, 'videos', 'chapitres.json')))
    tres = json.dumps(chap.get('tuto-tresorier', ''), ensure_ascii=False)
    check('vidéo du trésorier : chapitre « Tiens les comptes du club »', 'Tiens les comptes du club' in tres)
    ec = open(os.path.join(ROOT, 'tools', 'video', 'ecrans.js'), encoding='utf-8').read() + open(os.path.join(ROOT, 'tools', 'video', 'ecrans2.js'), encoding='utf-8').read()
    check('vidéos : la vitrine montre « À venir au club », plus l’ancien bloc', '<h3>À venir au club</h3>' in ec and '<h3>Matchs à domicile</h3>' not in ec)
    check('vidéos refaites : trésorier, en 1 minute, président, gestionnaire, supporteur', all(os.path.exists(os.path.join(ROOT, 'videos', f'tuto-{n}.mp4')) for n in ('tresorier', 'decouverte', 'president', 'gestionnaire', 'supporteur')))
    cs = open(os.path.join(ROOT, 'vrai-site', 'causerie.html'), encoding='utf-8').read()
    a = cs.index('data-id="comptes"'); blk = cs[a:cs.index('</section>', a)]
    check('présentation : 21 écrans, dont « Les comptes du club » avec 4 captures', cs.count('<section class="slide') == 21 and blk.count('<img class="sh') == 4 and 'en direct' in blk)
    check('présentation : l’écran des comptes vient juste après « Le bureau respire »', cs.index('data-id="bureau"') < a < cs.index('data-id="resultats"'))
    ac = open(os.path.join(ROOT, 'accueil.html'), encoding='utf-8').read()
    check('accueil.html : comptes du club et rendez-vous publics', 'Cotisations et comptes' in ac and 'rendu public s\'affiche sur la vitrine' in ac)
    ver = pg.evaluate("(async()=>{const m=await import('/config.js'); return m.VERSION;})()")
    vn = ver.replace('bêta ', ''); check('version : la même dans config, sw.js et version.json', ver.startswith('bêta ') and vn in open(os.path.join(ROOT, 'sw.js')).read() and vn in open(os.path.join(ROOT, 'version.json')).read())
    b.close()
srv.shutdown()

ok = sum(1 for _, c in results if c)
for n, c in results:
    if not c: print('ÉCHEC ·', n)
if errors: print('Erreurs JavaScript :', errors[:5])
print(f'{ok}/{len(results)} réussis' + ('' if not errors else f' · {len(errors)} erreur(s) JavaScript'))
raise SystemExit(0 if ok == len(results) and not errors else 1)
