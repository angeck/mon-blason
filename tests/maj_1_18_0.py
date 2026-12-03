#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 1.18.0 « Bien démarrer » (chantier claude/76) : onboarding, FAQ, « Me montrer », captures.
Usage : python3 tests/maj_1_18_0.py (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, threading, functools, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8785), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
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
        pg.goto('http://127.0.0.1:8785/index.html'); pg.wait_for_selector('.tb', timeout=8000)
        pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; render();})()")
        pg.wait_for_timeout(300)
        return pg

    # ---------- 1 · « Me montrer » va au bout de chaque fiche, téléphone et ordinateur ----------
    for w, h, nom in ((390, 844, 'téléphone'), (1280, 800, 'ordinateur')):
        pg = page(w, h)
        ids = pg.evaluate("(async()=>{const m=await import('/js/v55.js'); return Object.entries(m.FICHES).filter(([,f])=>f.show).map(([k])=>k);})()")
        if w == 390: check('il y a au moins 50 fiches avec « Me montrer »', len(ids) >= 50)
        for i in ids:
            setup(pg, i)
            r = pg.evaluate("(async(id)=>{const m=await import('/js/v55.js'); return await m.goFiche(id);})", i); pg.wait_for_timeout(700)
            st = pg.evaluate("(async(id)=>{const m=await import('/js/v55.js'); return m.obProgress(id);})", i)
            if i in STOPS: check(f'{nom} · {i} · « Me montrer » démarre et entoure une zone', r and st['at'] is not None)
            else: check(f"{nom} · {i} · « Me montrer » va au bout ({st['at']}/{st['last']})", r and st['reached'])
            if w == 390 and i in ('VP1', 'PR7'):   # un onglet hors de l'écran sur le côté est ramené dans l'écran
                pg.wait_for_timeout(900)
                box = pg.locator('.ob-hl').first.bounding_box()
                check(f'{nom} · {i} · l’onglet entouré est dans l’écran', box and box['x'] >= 0 and box['x'] + box['width'] <= 390)
        pg.context.close()

    # ---------- 2 · FAQ : toutes les fiches y sont, les nouvelles questions aussi ----------
    pg = page(390, 844); setup(pg, 'PR1')
    pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); S.view={type:'faq'}; render();})()"); pg.wait_for_timeout(400)
    rows = pg.evaluate("[...document.querySelectorAll('[data-act=obfiche][data-faq]')].map(e=>e.dataset.id)")
    allids = pg.evaluate("(async()=>{const m=await import('/js/v55.js'); return Object.keys(m.FICHES);})()")
    check('FAQ du président : chaque fiche est rangée dans un groupe, une seule fois', sorted(rows) == sorted(x for x in allids if x != 'C19') and len(set(rows)) == len(rows))   # C19 : ligne de l'onboarding seulement (la question C16 la couvre)
    txt = pg.inner_text('#app')
    for q in ('Qui prévenir pour moi en cas d’urgence ?', 'Agenda : « Mon agenda » ou « Le club » ?', 'Où voir le classement de mon équipe ?', 'À quoi sert le bouton jaune « Joueur » ?', 'Mon enfant joue dans deux équipes',
              'Comment mettre une photo sur la fiche ?', 'Numéro de maillot, poste et taille d’un joueur', 'La page d’une équipe : qui voit quels onglets ?', 'Où voir tous les joueurs du club ?', 'Comment importer tout le club d’un coup ?', 'Gestionnaire de l’appli : à quoi servent tes onglets ?'):
        check(f'FAQ · « {q} »', q in txt)
    allt = pg.evaluate("(async()=>{const m=await import('/js/v55.js'); return JSON.stringify(Object.values(m.FICHES).map(f=>[f.q, f.why, f.steps]));})()")
    check('aucune fiche ne parle plus de « (en bas de la liste) » ni du bloc qui se déplie du vice-président', '(en bas de la liste)' not in allt and 'a son bloc, qui se déplie' not in allt)
    check('le contact d’équipe, les renforts et l’aide coach sont annoncés dans « Réglages »', 'onglet « Réglages » : cadre « Contact de l’équipe »' in allt and 'onglet « Réglages » de l’équipe, cadre « Renforts »' in allt and 'onglet « Réglages », cadre « Aide coach »' in allt)
    pg.fill('#faqq', 'classement'); pg.wait_for_timeout(300)
    vis = pg.evaluate("[...document.querySelectorAll('[data-act=obfiche][data-faq]')].filter(e=>e.style.display!=='none').map(e=>e.dataset.id)")
    check('recherche « classement » : la fiche K16 sort', 'K16' in vis and len(vis) < 12)

    # ---------- 3 · onboarding : gestionnaire de l'appli, contact d'urgence ----------
    setup(pg, 'GE1')
    pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); const u=S.session.user; u.user_metadata={...u.user_metadata, onboarding:{}}; window.__OBCLOSED=false; S.view=null; S.obOpen=true; render();})()"); pg.wait_for_timeout(500)
    lines = pg.evaluate("(async()=>{const m=await import('/js/v55.js'); return m.obLines ? m.obLines() : null;})()")
    check('onboarding du gestionnaire de l’appli : sa fiche GE1, et le contact d’urgence dans « Ton compte »', lines is not None and 'GE1' in lines and 'K14' in lines and 'B1' not in lines)
    setup(pg, 'S1')
    lines = pg.evaluate("(async()=>{const m=await import('/js/v55.js'); return m.obLines();})()")
    check('onboarding du supporteur : pas de contact d’urgence demandé', 'K14' not in lines and 'S1' in lines)

    # ---------- 4 · captures : trois vues pour chaque fiche de la liste ----------
    shots = pg.evaluate("(async()=>{const m=await import('/js/faq_shots.js'); return [...m.SHOTS];})()")
    miss = [f'{i}-{s}' for i in shots for s in ('tel', 'tab', 'pc') if not os.path.exists(os.path.join(ROOT, 'img', 'faq', f'{i}-{s}.jpg'))]
    check(f'captures : {len(shots)} fiches, trois vues chacune, aucune image manquante', len(shots) >= 50 and not miss)
    for i in ('GE1', 'K14', 'K15', 'K16', 'R6', 'P5', 'PR7', 'PR8', 'VI1', 'VI2', 'C4', 'C5', 'S1'):
        check(f'captures · {i}', i in shots)
    ver = pg.evaluate("(async()=>{const m=await import('/config.js'); return m.VERSION;})()")
    vn = ver.replace('bêta ', ''); check('version : la même dans config, sw.js et version.json', ver.startswith('bêta 1.18') and vn in open(os.path.join(ROOT, 'sw.js')).read() and vn in open(os.path.join(ROOT, 'version.json')).read())
    b.close()
srv.shutdown()

ok = sum(1 for _, c in results if c)
for n, c in results:
    if not c: print('ÉCHEC ·', n)
if errors: print('Erreurs JavaScript :', errors[:5])
print(f'{ok}/{len(results)} réussis' + ('' if not errors else f' · {len(errors)} erreur(s) JavaScript'))
raise SystemExit(0 if ok == len(results) and not errors else 1)
