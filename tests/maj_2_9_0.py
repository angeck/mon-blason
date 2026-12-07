#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 2.9.0 : n° 350 (vitrine après un changement de profil), n° 351 (« Calendrier des
entraînements »), n° 352 (« À venir au club » avant le calendrier), n° 353 (« Qui fait quoi au bureau ? »), n° 280 (en-tête et pied de page).
Usage : python3 tests/maj_2_9_0.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8797), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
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
    pg.goto('http://127.0.0.1:8797/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; render();})()")
    pg.wait_for_timeout(300)
    return pg

def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=True)

def act(pg, sel, wait=350): pg.locator(sel).first.click(timeout=4000); pg.wait_for_timeout(wait)
txt = lambda pg, sel='#app': (pg.inner_text(sel) or '').replace('\xa0', ' ').replace(' ', ' ')

with sync_playwright() as p:
    b = p.chromium.launch()
    PRES = """(async()=>{const c=await import('/js/core.js'); window.__FAKE.memberships.push({ id: 'm10', club_id: 'c-1', user_id: 'u-me', role: 'president', status: 'active' }); await c.refresh();})()"""

    # ===== n° 353 · Qui fait quoi au bureau ? (trois vues) =====
    for w, h, nom in ((1280, 900, 'ordinateur'), (820, 1180, 'tablette'), (390, 844, 'telephone')):
        pg = newpage(b, {'width': w, 'height': h}); pg.evaluate(PRES); pg.wait_for_timeout(600)
        pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.casq='president'; c.S.ptab='bureau'; c.S.view={type:'espace'}; c.render();})()"); pg.wait_for_timeout(700)
        check(f'353 · {nom} · Bureau : bouton « Qui fait quoi ? » à côté de « Nommer, retirer, accès en plus »', pg.locator('[data-act=qfopen]:visible').count() >= 1 and 'Nommer, retirer, accès en plus' in txt(pg))
        check(f'353 · {nom} · plus de dépliant « Ce que donne chaque fonction »', 'Ce que donne chaque fonction' not in txt(pg))
        act(pg, '[data-act=qfopen]:visible', 600)
        t = txt(pg)
        check(f'353 · {nom} · la page « Qui fait quoi au bureau ? » et ses 8 colonnes', 'Qui fait quoi au bureau ?' in t and pg.locator('.qftab thead th').count() == 9)
        rows = pg.evaluate("[...document.querySelectorAll('.qftab tbody tr')].map(r=>[r.querySelector('th b').textContent,[...r.querySelectorAll('td')].map(td=>td.querySelector('.qf').className.replace('qf ',''))])")
        R = dict((n, c) for n, c in rows)
        check(f'353 · {nom} · 15 lignes (président + 14 fonctions), même ordre que la maquette', len(rows) == 15 and rows[0][0] == 'Président' and rows[1][0] == 'Vice-président' and rows[-1][0] == 'Membre du bureau')
        check(f'353 · {nom} · président : tout ; vice-président : tout sauf la vitrine, bureau en lecture', R['Président'] == ['ok'] * 8 and R['Vice-président'] == ['ok'] * 6 + ['no', 'read'])
        check(f'353 · {nom} · trésorier : argent ; secrétaire : secrétariat et licences ; contact licences : licences', R['Trésorier'] == ['ok'] + ['no'] * 7 and R['Secrétaire'] == ['no', 'ok', 'ok'] + ['no'] * 5 and R['Contact licences'] == ['no', 'no', 'ok'] + ['no'] * 5)
        check(f'353 · {nom} · gestionnaire : équipes, rendez-vous, annonces, vitrine en partie ; vitrine : en partie', R["Gestionnaire de l'appli"] == ['no'] * 3 + ['ok', 'ok', 'ok', 'part', 'no'] and R['Responsable vitrine'] == ['no'] * 6 + ['part', 'no'])
        if w == 390:
            vis = pg.evaluate("getComputedStyle(document.querySelector('.qftab tbody tr .qfd')).display")
            act(pg, '.qftab tbody tr:first-child [data-act=qfrow]', 300)
            vis2 = pg.evaluate("getComputedStyle(document.querySelector('.qftab tbody tr .qfd')).display")
            check('353 · téléphone : la précision s’ouvre en touchant la fonction', vis == 'none' and vis2 != 'none')
            check('353 · téléphone : le tableau tient dans l’écran', pg.evaluate("document.querySelector('.qfwrap').scrollWidth <= document.querySelector('.qfwrap').clientWidth + 1"))
        shot(pg, f'353-{nom}')
        act(pg, '[data-act=qfclose]', 400)
        check(f'353 · {nom} · « Bureau » ramène à l’onglet Bureau', 'Qui fait quoi au bureau ?' not in txt(pg) and pg.locator('[data-act=qfopen]:visible').count() >= 1)
        pg.context.close()
    # vice-président : le bouton est aussi dans sa page Bureau
    pg = newpage(b, {'width': 1280, 'height': 900})
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'); const m=window.__FAKE.memberships.find(x=>x.id==='m1'); m.fonction='Vice-président'; await c.refresh(); c.S.casq='f:Vice-président'; c.S.ptab='bureau'; c.S.view={type:'espace'}; c.render();})()"""); pg.wait_for_timeout(800)
    check('353 · vice-président : bouton « Qui fait quoi ? » dans sa page Bureau', pg.locator('[data-act=qfopen]:visible').count() >= 1)
    pg.context.close()

    # ===== n° 351 et 352 · vitrine =====
    import re
    vr = open(os.path.join(ROOT, 'js', 'vitrine_render.js'), encoding='utf-8').read() + open(os.path.join(ROOT, 'js', 'vitrine_blocs.js'), encoding='utf-8').read()
    check('351 · « Calendrier des entraînements » (titre) et « Calendrier des entraînements et équipes » (bloc) ; plus « Planning de la semaine »', 'Calendrier des entraînements</h2>' in vr and 'Calendrier des entraînements et équipes' in vr and 'Planning de la semaine' not in vr)
    ac = open(os.path.join(ROOT, 'accueil.html'), encoding='utf-8').read()
    check('351 · accueil.html dit « calendrier des entraînements »', 'planning de la semaine' not in ac and 'calendrier des entraînements' in ac)
    pg = newpage(b, {'width': 1280, 'height': 900})
    r = pg.evaluate("""(async()=>{const m=await import('/js/vitrine_blocs.js');
      return {sans: m.orderOf({}, false).slice(0,3), avec: m.orderOf({}, true).slice(0,3), ancien: m.orderOf({order:['presentation','planning','matchs','resultats']}, true).slice(0,3),
        main: m.orderOf({order:['planning','presentation']}, true).slice(0,3), mainSans: m.orderOf({order:['matchs','presentation']}, false).slice(0,3),
        manuel1: m.isManual({order:['presentation','planning','matchs']}), manuel2: m.isManual({order:['planning','presentation']}), def: m.sameAsDefault(m.orderOf({}, true), true)};})()""")
    check('352 · sans rendez-vous public : Présentation, Calendrier, À venir', r['sans'] == ['presentation', 'planning', 'matchs'])
    check('352 · avec un rendez-vous public : Présentation, À venir, Calendrier', r['avec'] == ['presentation', 'matchs', 'planning'])
    check('352 · un ordre enregistré égal à l’ancien défaut ne compte pas comme rangé à la main', r['ancien'] == ['presentation', 'matchs', 'planning'] and r['manuel1'] is False)
    check('352 · l’ordre rangé à la main reste prioritaire', r['main'] == ['planning', 'presentation', 'matchs'] and r['mainSans'] == ['matchs', 'presentation', 'planning'] and r['manuel2'] is True)
    check('352 · l’ordre par défaut n’est pas enregistré comme rangé à la main', r['def'] is True)
    # onglet Club : avec un rendez-vous public, « À venir au club » avant le calendrier
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'); const {data}=await c.sb.rpc('vitrine_member',{p_club:c.S.clubId});
      window.__VITIN={...data, events:[{id:'ev-1', at:new Date(Date.now()+3*864e5).toISOString(), type:'Événement', title:'Loto du club', place:'Gymnase Inventé', home:true, audience:'club', team_ids:[], teams:'', duration_min:180, all_day:false, image:null}]};
      c.S.vitIn=undefined; c.S.vitInClub=null; c.S.tab=4; c.S.view=null; c.render();})()"""); pg.wait_for_timeout(1500)
    t = txt(pg)
    i1, i2 = t.find('À venir au club'), t.find('Calendrier des entraînements')
    check('351 · onglet Club : « Calendrier des entraînements »', i2 >= 0)
    check('352 · onglet Club : avec un rendez-vous public, « À venir au club » est avant le calendrier', i1 >= 0 and i2 >= 0 and i1 < i2)
    shot(pg, '352-club')
    pg.context.close()

    # ===== n° 350 · la vitrine relue après un changement de profil =====
    pg = newpage(b, {'width': 390, 'height': 844})
    r = pg.evaluate("""(async()=>{const c=await import('/js/core.js'); const p=await import('/js/profils.js'); c.S.vit={error:'Droit insuffisant', at:Date.now()}; c.S.vitClub=c.S.clubId; c.S.areas=['tresorerie']; c.S.vitIn={club:{}}; c.S.vitInClub=c.S.clubId;
      p.resetUser(); return {vit:c.S.vit, club:c.S.vitClub, areas:c.S.areas, vin:c.S.vitIn===undefined&&c.S.vitInClub===null};})()""")
    check('350 · changer de profil vide la mémoire de la vitrine et les fonctions du bureau', r['vit'] is None and r['club'] is None and r['areas'] == [] and r['vin'])
    b190 = open(os.path.join(ROOT, 'js', 'b190.js'), encoding='utf-8').read()
    check('350 · une erreur de la vitrine n’est pas gardée (relue à la visite suivante)', 'const stale = S.vit?.error' in b190)
    pg.context.close()

    # ===== n° 280 · en-tête et pied de page des convocations sur les autres documents =====
    pg = newpage(b, {'width': 1280, 'height': 900})
    r = pg.evaluate("""(async()=>{const c=await import('/js/core.js'); const dv=await import('/js/docview.js'); let got=[]; const real=dv.showDoc;
      const f=await import('/js/docframe.js');
      const h=f.docPage({club:{name:'BC Testville', sport:'Basket-ball', color1:'#C2410C', color2:'#FFC93C'}, title:'Essai', tag:'Séance', ref:f.docRef('SE','U11'), body:'<h1>Séance du mardi</h1>'});
      return {h};})()""")
    h = r['h']
    check('280 · le cadre commun : bande du club, liseré, tag, pied « Document créé et généré avec mypocketclub », date et référence', 'background:#C2410C' in h and '.lis{height:8px;background:#FFC93C}' in h and '<span class="tag">Séance</span>' in h and 'Document créé et généré avec mypocketclub' in h and 'Réf. SE-' in h and 'Émis le' in h)
    check('280 · pas de message de pub dans le cadre (décision du 7 décembre)', 'gratuit' not in h.lower() and 'teste' not in h.lower())
    # séance imprimée, depuis l'espace coach
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'); c.S.plan={club:c.S.clubId,id:'pl-1',title:'Passes et tirs',team_id:'',event_id:'',notes:'Bien s’hydrater.',items:[{title:'Passes à deux',category:'Échauffement',minutes:10,description:'Face à face, 4 m.'}]}; c.ACTIONS.pprint(); })()"""); pg.wait_for_timeout(800)
    bt = pg.frame_locator('.docview iframe').locator('body').text_content()
    check('280 · séance imprimée : en-tête du club (tag « Séance ») et pied mypocketclub, contenu gardé', 'Séance' in bt and 'Passes à deux' in bt and 'Document créé et généré avec' in bt and 'BC Testville' in bt)
    shot(pg, '280-seance')
    pg.click('.docview [data-dv=close]'); pg.wait_for_timeout(200)
    for f in ('coach.js', 'b260.js'):
        src = open(os.path.join(ROOT, 'js', f), encoding='utf-8').read()
        check(f'280 · {f} passe par le cadre commun (docPage)', 'docPage(' in src)
    b260 = open(os.path.join(ROOT, 'js', 'b260.js'), encoding='utf-8').read()
    check('280 · le bilan s’ouvre dans le lecteur de l’appli, plus de nouvelle fenêtre', "showDoc(html, { title: 'Bilan des comptes' })" in b260 and "window.open('', '_blank')" not in b260)
    pg.context.close()

    b.close()
srv.shutdown()

ok = sum(1 for _, c in results if c)
for n, c in results:
    if not c: print('ÉCHEC ·', n)
if errors: print('Erreurs JavaScript :', errors[:5])
print(f'{ok}/{len(results)} réussis' + ('' if not errors else f' · {len(errors)} erreur(s) JavaScript'))
raise SystemExit(0 if ok == len(results) and not errors else 1)
