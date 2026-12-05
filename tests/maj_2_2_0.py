#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.2.0 :
n° 343 (pas de « version de test » au pied du vrai site), n° 344 (un rappel dont le rendez-vous est annulé, supprimé ou répondu
quitte l'Accueil et les non lues), lot 4 du chantier claude/76 (une vidéo par rôle, lien dans « Pour bien démarrer », tuto.html en groupes).
Usage : python3 tests/maj_2_2_0.py (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, re, json, threading, functools, mimetypes
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8798), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))

def local(route):
    # « faux mypocketclub.fr » : les fichiers du dépôt servis sous l'adresse du vrai site
    path = route.request.url.split('mypocketclub.fr', 1)[1].split('?')[0].split('#')[0] or '/'
    if path.endswith('/'): path += 'index.html'
    f = os.path.join(ROOT, path.lstrip('/'))
    if not os.path.isfile(f): return route.fulfill(status=404, body='')
    route.fulfill(status=200, content_type=mimetypes.guess_type(f)[0] or 'application/octet-stream', body=open(f, 'rb').read())

def context(b, logged_out=False):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
    ctx.route(re.compile(r'https://mypocketclub\.fr/.*'), local)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true" + ("; window.__LOGGED_OUT = true" if logged_out else ''))
    return ctx, pg

LEGAL = "(async()=>{const l=await import('/js/legal.js'); return l.legalBody('donnees') + '|' + l.legalBody('cgu') + '|' + l.legalBody('mentions-x');})()"

with sync_playwright() as p:
    b = p.chromium.launch()
    # ---------- n° 343 : le pied du vrai site et du site de test ----------
    for base, prod in (('https://mypocketclub.fr/', True), ('http://127.0.0.1:8798/', False)):
        ctx, pg = context(b, logged_out=True)
        pg.goto(base + 'index.html'); pg.wait_for_timeout(1500)
        t = pg.inner_text('body'); lg = pg.evaluate(LEGAL)
        nom = 'vrai site' if prod else 'site de test'
        check(f'343 · {nom} : le pied dit « mypocketclub bêta 2.x »', __import__('re').search(r'bêta 2\.\d+\.\d+', t))
        if prod:
            check('343 · vrai site : plus de « version de test » au pied de la page d’ouverture', 'version de test' not in t)
            check('343 · vrai site : ni « version de test » ni « non relue par un juriste » au bas des textes légaux', 'non relue par un juriste' not in lg and re.search(r'version 1\.\d+ du', lg) and not re.search(r'1\.\d+ du [^<]*version de test', lg))
        else:
            check('343 · site de test : « version de test » reste au pied', 'version de test' in t)
            check('343 · site de test : « non relue par un juriste » reste au bas des textes', 'non relue par un juriste' in lg)
        ctx.close()

    # ---------- n° 344 : rappels d'un rendez-vous annulé, supprimé ou répondu ----------
    ctx, pg = context(b)
    pg.goto('http://127.0.0.1:8798/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate("""(async()=>{const D=window.__FAKE, c=await import('/js/core.js'); const u=c.S.session.user; u.user_metadata={...(u.user_metadata||{}),onboarding:{hidden:true}};
      const now=new Date().toISOString(); D.events.find(e=>e.id==='e6').cancelled=true;
      const R=(id,ev,body)=>({id,club_id:'c-1',audience:'people',team_ids:[],people:['u-me'],kind:'relance',event_id:ev,title:'Rappel : ta réponse est attendue',body,created_by:'u-c11',created_at:now,deleted_at:null});
      D.announcements.push(R('r-ok','e2','Match contre Val Vert'), R('r-annule','e6','Entraînement U11'), R('r-supprime','e-parti','Entraînement disparu'));
      await c.refresh(); c.S.view=null; c.render();})()"""); pg.wait_for_timeout(700)
    home = lambda: pg.evaluate("(async()=>{const v=await import('/js/vie.js'); return v.annoncesHome();})()")
    stale = lambda i: pg.evaluate("(async()=>{const v=await import('/js/vie.js'), c=await import('/js/core.js'); return v.staleRelance(c.S.annonces.find(a=>a.id==='%s'));})()" % i)
    h = home()
    check('344 · un rappel encore utile (match à répondre) reste sur l’Accueil', 'data-id="r-ok"' in h)
    check('344 · le rappel d’un rendez-vous annulé quitte l’Accueil', 'data-id="r-annule"' not in h and stale('r-annule'))
    check('344 · le rappel d’un rendez-vous supprimé quitte l’Accueil', 'data-id="r-supprime"' not in h and stale('r-supprime'))
    check('344 · les annonces ordinaires ne changent pas', not pg.evaluate("(async()=>{const v=await import('/js/vie.js'), c=await import('/js/core.js'); return v.staleRelance(c.S.annonces.find(a=>a.id==='a1'));})()"))
    blk = pg.evaluate("(async()=>{const v=await import('/js/vie.js'); return v.annoncesBlock();})()")
    check('344 · la pastille des annonces ne compte plus les rappels inutiles (a1 + r-ok = 2)', '<span class="pill wait">2</span>' in blk)
    lst = pg.evaluate("(async()=>{const v=await import('/js/vie.js'), c=await import('/js/core.js'); return v.annList(c.S.annonces, false);})()")
    check('344 · dans la liste des annonces, le rappel reste lisible avec « Rendez-vous annulé »', 'Rendez-vous annulé' in lst and 'Rendez-vous supprimé' in lst)
    # répondre pour Lily et pour soi (le compte joue aussi en U11) : le rappel n'a plus lieu d'être
    pg.evaluate("""(async()=>{const D=window.__FAKE, c=await import('/js/core.js'); D.event_responses.push({id:'r-lily',event_id:'e2',user_id:'u-me',player_id:'p-lily',answer:'oui'},{id:'r-moi',event_id:'e2',user_id:'u-me',player_id:null,answer:'oui'}); await c.refresh(); c.render();})()"""); pg.wait_for_timeout(500)
    needs = pg.evaluate("(async()=>{const a=await import('/js/agenda.js'), c=await import('/js/core.js'); return a.needsAnswer(c.S.events.find(e=>e.id==='e2'));})()")
    check('344 · réponse donnée : le rappel du match quitte aussi l’Accueil', not needs and 'data-id="r-ok"' not in home())
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.view={type:'annonce',id:'r-annule'}; c.render();})()"); pg.wait_for_timeout(400)
    check('344 · le rappel ouvert dit « Rendez-vous annulé »', 'Rendez-vous annulé' in pg.inner_text('#app'))

    # ---------- lot 4 : « Voir la vidéo de ton rôle » dans « Pour bien démarrer » ----------
    vid = lambda k: pg.evaluate("(async()=>{const m=await import('/js/v55.js'); return m.videoOf(%s);})()" % json.dumps(k))
    attendu = {'president': 'president', 'coach': 'coach', 'parent': 'famille', 'joueur': 'joueur', 'supporteur': 'supporteur',
               'bureau:Trésorier': 'tresorier', 'bureau:Trésorier adjoint': 'tresorier', 'bureau:Secrétaire': 'secretariat', 'bureau:Correspondant licences': 'secretariat',
               'bureau:Directeur technique': 'dt', 'bureau:Vice-président': 'president', "bureau:Gestionnaire de l'appli": 'gestionnaire',
               'bureau:Chargé de communication': 'gestionnaire', 'bureau:Responsable événements': 'gestionnaire', 'bureau:Membre du bureau': None, 'compte': None}
    check('lot 4 · chaque rôle mène à sa vidéo (vice-président → président, communication et événements → gestionnaire)', all(vid(k) == v for k, v in attendu.items()))
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'); const u=c.S.session.user; u.user_metadata={...u.user_metadata,onboarding:{}}; c.S.obPanel='open'; c.S.obOpen='coach'; c.S.view=null; c.render();})()"""); pg.wait_for_timeout(500)
    check('lot 4 · rubrique Coach ouverte : lien « Voir la vidéo de ton rôle » vers tuto.html#coach, dans un nouvel onglet',
          pg.evaluate("(() => { const a = document.querySelector('.obpanel a.obvid'); return !!a && a.getAttribute('href') === 'tuto.html#coach' && a.target === '_blank' && /Voir la vidéo de ton rôle/.test(a.textContent); })()"))
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.obOpen='bureau:Trésorier'; c.render();})()"); pg.wait_for_timeout(300)
    check('lot 4 · rubrique Trésorier : vidéo du trésorier', pg.evaluate("document.querySelector('.obpanel a.obvid')?.getAttribute('href')") == 'tuto.html#tresorier')
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.obOpen='compte'; c.render();})()"); pg.wait_for_timeout(300)
    check('lot 4 · rubrique « Mon compte » : pas de lien vidéo', not pg.evaluate("!!document.querySelector('.obpanel a.obvid')"))
    check('lot 4 · le lien n’est pas une ligne : la progression ne change pas', pg.evaluate("(async()=>{const m=await import('/js/v55.js'); return m.obLines().every(id => !/vid/i.test(id));})()"))
    ctx.close()

    # ---------- lot 4 : tuto.html et les fichiers des vidéos ----------
    ctx, pg = context(b)
    pg.goto('http://127.0.0.1:8798/tuto.html'); pg.wait_for_timeout(500)
    ids = pg.evaluate("[...document.querySelectorAll('article.vid')].map(a => a.id)")
    check('tuto · dix vidéos', len(ids) == 10)
    check('tuto · quatre groupes dans l’ordre : pour tous, familles, coachs, bureau', pg.evaluate("[...document.querySelectorAll('section.grp')].map(s => s.id).join(',')") == 'tous,familles,coachs,bureau')
    check('tuto · chaque vidéo visée par « Pour bien démarrer » existe sur la page', all(v in ids for v in set(x for x in attendu.values() if x)))
    check('tuto · les anciennes adresses (#coach, #president, #famille) marchent toujours', all(x in ids for x in ('coach', 'president', 'famille')))
    ch = json.load(open(os.path.join(ROOT, 'videos', 'chapitres.json')))
    ok = True
    for f, c in ch.items():
        mp4 = os.path.join(ROOT, 'videos', f + '.mp4'); jpg = os.path.join(ROOT, 'videos', f + '.jpg')
        ts = [x['t'] for x in c['chapitres']]
        ok = ok and os.path.isfile(mp4) and os.path.isfile(jpg) and ts == sorted(ts) and ts[-1] < c['duree'] and 30 < c['duree'] < 100
    check('tuto · chaque vidéo a son film, son affiche et des chapitres en ordre, sous sa durée (30 s à 1 min 40)', ok and len(ch) == 10)
    srcs = pg.evaluate("[...document.querySelectorAll('video source')].map(s => s.getAttribute('src'))")
    check('tuto · chaque lecteur pointe vers un film du dossier videos/', all(os.path.isfile(os.path.join(ROOT, s)) for s in srcs) and len(srcs) == 10)
    # (le Chromium des tests ne lit pas le H.264 : on vérifie l'heure écrite sur chaque bouton, pas la lecture)
    dt = pg.evaluate("[...document.querySelectorAll('#tresorier .chap button')].map(b => +b.dataset.t)")
    check('tuto · chaque chapitre porte son heure de début (videos/chapitres.json)', len(dt) == len(ch['tuto-tresorier']['chapitres']) and all(abs(a - max(0.1, x['t'] + 0.1)) < 0.05 for a, x in zip(dt, ch['tuto-tresorier']['chapitres'])))
    check('tuto · fin commune gardée à part (tools/video/fin-commune.mp4)', os.path.isfile(os.path.join(ROOT, 'tools', 'video', 'fin-commune.mp4')))
    ctx.close()

    check('aucune erreur JavaScript', not errors)
    if errors: print('ERREURS :', errors[:5])
    b.close()

ok = sum(1 for _, c in results if c)
for n, c in results: print(('  ok    · ' if c else '  ÉCHEC · ') + n)
print(f'{ok} réussis sur {len(results)} tests ciblés 2.2.0')
