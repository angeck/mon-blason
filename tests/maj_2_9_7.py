#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 2.9.7 (n° 357) : réactions (six smileys) sur les événements du club
et les résultats : page du rendez-vous et encart « Résultats » de l'Accueil ; nombres groupés, la mienne surlignée,
jamais les noms ; rien sur un entraînement, une réunion ou un match sans score.
Usage : python3 tests/maj_2_9_7.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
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

def newpage(b, size, theme='clair'):
    ctx = b.new_context(viewport=size, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    # réactions d'autres membres déjà là : 3 × 👍 sur l'AG (e3), 1 × ❤️ sur le match joué (m-joue)
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true; try{localStorage.setItem('pc_theme','%s')}catch(e){}"
                       " window.__RX = [{event_id:'e3',user_id:'u-a',emoji:'👍'},{event_id:'e3',user_id:'u-b',emoji:'👍'},{event_id:'e3',user_id:'u-c',emoji:'👍'},{event_id:'m-joue',user_id:'u-a',emoji:'❤️'}];" % theme)
    pg.goto('http://127.0.0.1:8797/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    # un match de l'équipe U9 joué hier, score mis par le coach il y a 2 h ; un autre sans score
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'); const u=c.S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}};
      const T = c.S.events.find((x)=>x.id==='e1').team_ids[0], d=(h)=>new Date(Date.now()+h*3600e3).toISOString();
      window.__FAKE.events.push({ id:'m-joue', club_id:c.S.clubId, audience:'team', team_ids:[T], people:[], type:'Match', title:'Match contre Inventé', starts_at:d(-26), place:'Gymnase', opponents:'Inventé', series_id:null, cancelled:false, created_by:'u-me', updated_at:d(-2), scores:[{us:42,them:38,opponent:'Inventé'}], score_at:d(-2) },
        { id:'m-avenir', club_id:c.S.clubId, audience:'team', team_ids:[T], people:[], type:'Match', title:'Match sans score', starts_at:d(50), place:'Gymnase', opponents:'Autre', series_id:null, cancelled:false, created_by:'u-me', updated_at:d(-2) });
      await c.refresh(); c.render();})()""")
    pg.wait_for_timeout(500)
    return pg

def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=True)
def act(pg, sel, wait=350): pg.locator(sel).first.click(timeout=4000); pg.wait_for_timeout(wait)
txt = lambda pg, sel='#app': (pg.inner_text(sel) or '').replace('\xa0', ' ').replace(' ', ' ')
def open_ev(pg, eid):
    pg.evaluate("(async(id)=>{const c=await import('/js/core.js'); c.S.view={type:'event', id}; c.S.stack=[]; c.render(true);})('%s')" % eid); pg.wait_for_timeout(400)
calls = lambda pg, fn: pg.evaluate("(window.__CALLS||[]).filter(c=>c[1]==='%s').map(c=>c[2])" % fn)

with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h, nom, theme in ((390, 844, 'telephone', 'clair'), (1280, 900, 'ordinateur', 'sombre'), (820, 1100, 'tablette', 'clair')):
        pg = newpage(b, {'width': w, 'height': h}, theme)
        check(f'{nom} · une seule lecture des réactions au chargement du club, avec les rendez-vous qui en acceptent',
              (lambda L: len(L) >= 1 and 'e3' in L[-1]['p_ids'] and 'e4' in L[-1]['p_ids'] and 'm-joue' in L[-1]['p_ids'] and 'e1' not in L[-1]['p_ids'] and 'm-avenir' not in L[-1]['p_ids'] and 'e5' not in L[-1]['p_ids'])(calls(pg, 'event_reactions_read')))

        # 1. Accueil : encart « Résultats », le match joué avec ses réactions
        pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.tab=0; c.S.view=null; c.render(true);})()"); pg.wait_for_timeout(400)
        bar = pg.locator('.rxbar.sm[data-rx="m-joue"]')
        check(f'{nom} · Accueil › Résultats : barre de réactions sous le match joué', bar.count() == 1)
        check(f'{nom} · Résultats : ❤️ 1, pas surligné (réaction d’un autre)', bar.count() == 1 and '❤️' in txt(pg, '.rxbar.sm[data-rx="m-joue"]') and '1' in txt(pg, '.rxbar.sm[data-rx="m-joue"]')
              and pg.locator('.rxbar.sm[data-rx="m-joue"] [data-v="❤️"][aria-pressed=false]').count() == 1)
        shot(pg, f'{nom}-1-accueil')
        act(pg, '.rxbar.sm[data-rx="m-joue"] [data-act=rxopen]')
        check(f'{nom} · « Réagir » ouvre les six smileys, et rien d’autre', pg.locator('.rxbar.sm[data-rx="m-joue"] .rxpick .chip').count() == 6
              and [pg.locator('.rxbar.sm[data-rx="m-joue"] .rxpick .chip').nth(i).get_attribute('data-v') for i in range(6)] == ['👍', '💪', '😭', '❤️', '🤞', '👏'])
        check(f'{nom} · zones à toucher d’au moins 44 px', pg.evaluate("[...document.querySelectorAll('.rxbar .chip')].every(x=>x.getBoundingClientRect().height>=44)"))
        shot(pg, f'{nom}-2-accueil-choix')
        act(pg, '.rxbar.sm[data-rx="m-joue"] .rxpick [data-v="💪"]', 500)
        check(f'{nom} · toucher 💪 : envoyé à la base, la barre se referme', calls(pg, 'event_react')[-1] == {'p_event': 'm-joue', 'p_emoji': '💪'} and pg.locator('.rxbar.sm[data-rx="m-joue"] .rxpick').count() == 0)
        check(f'{nom} · groupés : ❤️ 1 et 💪 1, le mien surligné', pg.locator('.rxbar.sm[data-rx="m-joue"] [data-v="💪"][aria-pressed=true]').count() == 1
              and pg.locator('.rxbar.sm[data-rx="m-joue"] [data-v="❤️"][aria-pressed=false]').count() == 1)
        check(f'{nom} · toucher la réaction ne fait pas disparaître le résultat de l’Accueil', pg.locator('.row.hres').count() >= 1 and pg.locator('.rxbar.sm[data-rx="m-joue"]').count() == 1)

        # 2. page du match : sous le score ; changer de smiley, puis retirer
        open_ev(pg, 'm-joue')
        check(f'{nom} · page du match : carte « Réactions » avec 💪 (le mien)', pg.locator('.rxcard [data-v="💪"][aria-pressed=true]').count() == 1)
        check(f'{nom} · page du match : la carte vient après le score', pg.evaluate("(()=>{const r=document.querySelector('.rxcard'); const s=[...document.querySelectorAll('.card')].find(x=>/Score/.test(x.innerText)); return !!r && (!s || (s.compareDocumentPosition(r) & 4));})()"))
        act(pg, '.rxcard [data-act=rxopen]'); act(pg, '.rxcard .rxpick [data-v="👏"]', 500)
        check(f'{nom} · un autre smiley remplace le mien (un seul par personne)', calls(pg, 'event_react')[-1]['p_emoji'] == '👏'
              and pg.locator('.rxcard [data-v="👏"][aria-pressed=true]').count() == 1 and pg.locator('.rxcard [data-v="💪"]').count() == 0)
        shot(pg, f'{nom}-3-match')
        act(pg, '.rxcard .chip[data-v="👏"]:not(.rxpick .chip)', 500)
        check(f'{nom} · toucher le mien le retire', calls(pg, 'event_react')[-1]['p_emoji'] is None and pg.locator('.rxcard [data-v="👏"]').count() == 0 and pg.locator('.rxcard [data-v="❤️"]').count() == 1)

        # 3. AG : 👍 3 des autres, jamais de nom ; un événement sans réaction : « Réagir »
        open_ev(pg, 'e3'); t = txt(pg, '.rxcard')
        check(f'{nom} · AG : 👍 3 groupés, aucun nom affiché', '👍' in t and '3' in t and 'u-a' not in t and pg.locator('.rxcard .chip[data-v="👍"]').count() == 1)
        check(f'{nom} · AG : la carte vient sous « Tu viens ? » (avant « Qui vient ? »)', (lambda T: 'réactions' in T and T.index('réactions') < T.index('qui vient'))(txt(pg).lower()))
        open_ev(pg, 'e4')
        check(f'{nom} · événement sans réaction : bouton « Réagir »', 'Réagir' in txt(pg, '.rxcard') and pg.locator('.rxcard .chip[data-v]').count() == 0)
        shot(pg, f'{nom}-4-evenement')

        # 4. jamais sur un entraînement, une réunion, un match sans score
        for eid, quoi in (('e1', 'un entraînement'), ('e5', 'une réunion'), ('m-avenir', 'un match sans score')):
            open_ev(pg, eid)
            check(f'{nom} · rien sur {quoi}', pg.locator('.rxcard, .rxbar').count() == 0)

        # 5. erreur de la base : la réaction revient en arrière
        open_ev(pg, 'e4')
        pg.evaluate("window.__RPCERR = { event_react: 'Pas de réaction sur ce rendez-vous' }")
        act(pg, '.rxcard [data-act=rxopen]'); act(pg, '.rxcard .rxpick [data-v="🤞"]', 600)
        check(f'{nom} · refus de la base : rien de gardé à l’écran', pg.locator('.rxcard .chip[data-v="🤞"]:not(.rxpick .chip)').count() == 0)
        check(f'{nom} · refus de la base : le message est montré', 'Pas de réaction' in txt(pg, '#toast'))
        pg.evaluate("window.__RPCERR = {}")
        pg.close()

    # 6. texte légal
    pg = newpage(b, {'width': 390, 'height': 844})
    lv = pg.evaluate("(async()=>{const l=await import('/js/legal.js'); return [l.LEGAL.version, JSON.stringify(l).length];})()")
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.view={type:'legal', id:'politique'}; c.render(true);})()"); pg.wait_for_timeout(400)
    t = txt(pg)
    check('« Vos données » (1.32 ou plus) : la réaction est décrite (nombres seulement, jamais qui a réagi)', float(lv[0]) >= 1.32 and 'jamais qui a réagi' in t)
    pg.close()
    b.close()

srv.shutdown()
bad = [e for e in errors if 'favicon' not in e and 'Pas de réaction sur ce rendez-vous' not in e]
check('aucune erreur dans la console', not bad)
for n, ok in results: print(('  ok    · ' if ok else '  ÉCHEC · ') + n)
if bad: print('\n'.join(bad[:8]))
print(f"{sum(1 for _, ok in results if ok)} réussis sur {len(results)} tests ciblés 2.9.7")
