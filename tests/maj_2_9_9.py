#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 2.9.9 (n° 357 suite) : réactions directement sur les cartes (Agenda, Accueil,
« Le club »), bouton ☺ en bas à droite, nombres groupés visibles sur la carte, sans ouvrir le rendez-vous ; rien tant
qu'une réponse est attendue ; matchs des autres équipes du club (club_matches) dans « Le club » et « Résultats ».
Usage : python3 tests/maj_2_9_9.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8799), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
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
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true; try{localStorage.setItem('pc_theme','%s')}catch(e){}"
                       " window.__RX = [{event_id:'e3',user_id:'u-a',emoji:'👍'},{event_id:'e3',user_id:'u-b',emoji:'👍'},{event_id:'m-autre',user_id:'u-a',emoji:'❤️'}];" % theme)
    pg.goto('http://127.0.0.1:8799/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    # un match joué d'une AUTRE équipe du club (lu par club_matches, pas dans les rendez-vous de la personne) ; un match joué de son équipe
    pg.evaluate("""(async()=>{const c=await import('/js/core.js'); const u=c.S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}};
      const T = c.S.events.find((x)=>x.id==='e1').team_ids[0], d=(h)=>new Date(Date.now()+h*3600e3).toISOString();
      window.__FAKE.events.push({ id:'m-joue', club_id:c.S.clubId, audience:'team', team_ids:[T], people:[], type:'Match', title:'Match contre Inventé', starts_at:d(-26), place:'Gymnase', opponents:'Inventé', series_id:null, cancelled:false, created_by:'u-me', updated_at:d(-2), scores:[{us:42,them:38,opponent:'Inventé'}], score_at:d(-2) });
      window.__RPC.club_matches = () => [{ id:'m-autre', club_id:c.S.clubId, audience:'team', type:'Match', title:'Match des Seniors inventés', starts_at:d(-20), duration_min:120, all_day:false, place:'Gymnase B', opponents:'Autre club', at_home:true, cancelled:false, team_ids:['t-autre'], team_names:['Seniors inventés'], scores:[{us:70,them:65}] }];
      c.S.agClubOf = null; await c.refresh(); c.render(true);})()""")
    pg.wait_for_timeout(600)
    return pg

def shot(pg, name, sel=None):
    if not SHOTS: return
    os.makedirs(SHOTS, exist_ok=True)
    (pg.locator(sel).first.screenshot if sel else lambda path: pg.screenshot(path=path, full_page=True))(path=os.path.join(SHOTS, name + '.png'))
def act(pg, sel, wait=450): pg.locator(sel).first.click(timeout=4000); pg.wait_for_timeout(wait)
txt = lambda pg, sel='#app': (pg.inner_text(sel) or '').replace('\xa0', ' ').replace(' ', ' ')
calls = lambda pg, fn: pg.evaluate("(window.__CALLS||[]).filter(c=>c[1]==='%s').map(c=>c[2])" % fn)
view = lambda pg: pg.evaluate("(async()=>{const c=await import('/js/core.js'); return c.S.view ? c.S.view.type : null;})()")
def tab(pg, i):
    pg.evaluate("(async(i)=>{const c=await import('/js/core.js'); c.S.tab=i; c.S.view=null; c.render(true);})(%d)" % i); pg.wait_for_timeout(450)

with sync_playwright() as p:
    b = p.chromium.launch()
    for w, h, nom, theme in ((390, 844, 'telephone', 'clair'), (820, 1100, 'tablette', 'sombre'), (1280, 900, 'ordinateur', 'clair')):
        pg = newpage(b, {'width': w, 'height': h}, theme)
        L = calls(pg, 'event_reactions_read')
        check(f'{nom} · lecture des réactions avec le match d’une autre équipe (club_matches)', L and 'm-autre' in L[-1]['p_ids'] and 'm-joue' in L[-1]['p_ids'])

        # 1. Agenda › Mon agenda : la carte de l'AG (déjà répondue) : réactions sur la carte, ☺ en bas à droite
        tab(pg, 1)
        check(f'{nom} · AG pas encore répondue : pas de réactions sur la carte (on répond d’abord)', pg.locator('.ev:has([data-act=event][data-id="e3"]) .cardrx').count() == 0)
        for _ in range(4):  # « Je participe » pour moi, puis pour chaque enfant de la famille
            if not pg.locator('.ev [data-act=rsvp][data-id="e3"][data-v=oui][aria-pressed=false]').count(): break
            act(pg, '.ev [data-act=rsvp][data-id="e3"][data-v=oui][aria-pressed=false]', 600); tab(pg, 1)
        card = '.ev:has([data-rx="e3"])'
        check(f'{nom} · Agenda : la carte de l’AG a sa barre de réactions', pg.locator('.ev .cardrx[data-rx="e3"]').count() >= 1)
        check(f'{nom} · Agenda : « 👍 2 » visible sur la carte, sans ouvrir le rendez-vous', '👍' in txt(pg, '.ev .cardrx[data-rx="e3"]') and '2' in txt(pg, '.ev .cardrx[data-rx="e3"]'))
        check(f'{nom} · le bouton ☺ est à droite, sous les infos de la carte', pg.evaluate("""(()=>{const b=document.querySelector('.ev .cardrx[data-rx="e3"] .rxadd'), c=b.closest('.ev').getBoundingClientRect(), r=b.getBoundingClientRect();
            const h=b.closest('.ev').querySelector('.head').getBoundingClientRect(); return c.right - r.right < 40 && r.top >= h.bottom;})()"""))
        check(f'{nom} · le bouton ☺ est petit (une icône, sans texte)', txt(pg, '.ev .cardrx[data-rx="e3"] .rxadd').strip() == '' and pg.locator('.ev .cardrx[data-rx="e3"] .rxadd svg').count() == 1)
        act(pg, '.ev .cardrx[data-rx="e3"] .rxadd')
        check(f'{nom} · toucher ☺ ouvre les six smileys sur la carte, sans changer d’écran', pg.locator('.ev .cardrx[data-rx="e3"] .rxpick .chip').count() == 6 and view(pg) is None)
        check(f'{nom} · les six smileys tiennent sur une ligne', pg.evaluate("new Set([...document.querySelectorAll('.ev .cardrx[data-rx=\"e3\"] .rxpick .chip')].map(x=>Math.round(x.getBoundingClientRect().top))).size") == 1)
        check(f'{nom} · zones à toucher d’au moins 44 px', pg.evaluate("[...document.querySelectorAll('.ev .cardrx .chip')].every(x=>{const r=x.getBoundingClientRect(); return r.height>=44 && r.width>=44})"))
        shot(pg, f'{nom}-1-agenda-choix', card)
        act(pg, '.ev .cardrx[data-rx="e3"] .rxpick [data-v="👏"]', 600)
        check(f'{nom} · 👏 envoyé, la carte montre 👍 2 et 👏 1 (surligné), on reste dans l’Agenda', calls(pg, 'event_react')[-1] == {'p_event': 'e3', 'p_emoji': '👏'}
              and pg.locator('.ev .cardrx[data-rx="e3"] [data-v="👏"][aria-pressed=true]').count() >= 1 and view(pg) is None)
        shot(pg, f'{nom}-2-agenda-reagi', card)
        act(pg, '.ev .cardrx[data-rx="e3"] .chip[data-v="👏"]:not(.rxpick .chip)', 600)
        check(f'{nom} · retoucher 👏 sur la carte le retire', calls(pg, 'event_react')[-1]['p_emoji'] is None and pg.locator('.ev .cardrx[data-rx="e3"] [data-v="👏"]').count() == 0)
        check(f'{nom} · toucher le haut de la carte ouvre toujours le rendez-vous', (act(pg, '.ev:has(.cardrx[data-rx="e3"]) .head') or True) and view(pg) == 'event')
        tab(pg, 1)
        check(f'{nom} · pas de réactions sur une carte d’entraînement', pg.locator('.ev:has([data-id="e1"]) .cardrx').count() == 0)
        check(f'{nom} · pas de réactions tant qu’une réponse est attendue (carte avec « Je viens »)', pg.evaluate("[...document.querySelectorAll('.ev')].filter(x=>x.querySelector('[data-act=answer],[data-act=rsvp],.answer')).every(x=>!x.querySelector('.cardrx'))"))

        # 2. Agenda › Le club : le match d'une autre équipe
        pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.agScope='club'; c.S.agf='Tous'; c.render(true);})()"); pg.wait_for_timeout(500)
        if pg.locator('[data-act=agscope][data-v=club]').count(): act(pg, '[data-act=agscope][data-v=club]', 500)
        pg.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)"); pg.wait_for_timeout(200)  # les matchs joués sont dans « Passés »
        check(f'{nom} · Le club : la carte du match des Seniors (autre équipe) a ❤️ 1 et le bouton ☺', pg.locator('[data-clubev="m-autre"] .cardrx [data-v="❤️"]').count() == 1 and pg.locator('[data-clubev="m-autre"] .cardrx .rxadd').count() == 1)
        act(pg, '[data-clubev="m-autre"] .cardrx .rxadd'); act(pg, '[data-clubev="m-autre"] .rxpick [data-v="💪"]', 600)
        check(f'{nom} · Le club : réagir 💪 au match d’une autre équipe, sans ouvrir sa page', calls(pg, 'event_react')[-1] == {'p_event': 'm-autre', 'p_emoji': '💪'} and pg.evaluate("(async()=>{const c=await import('/js/core.js'); return c.S.view;})()") is None)
        shot(pg, f'{nom}-3-le-club', '[data-clubev="m-autre"]')

        # 3. Accueil : carte du match joué (Résultats) et bouton ☺ à droite
        tab(pg, 0)
        check(f'{nom} · Accueil › Résultats : barre sous le match joué, bouton ☺ à droite', pg.locator('.rxbar.sm[data-rx="m-joue"] .rxadd').count() == 1
              and pg.evaluate("""(()=>{const b=document.querySelector('.rxbar.sm[data-rx="m-joue"] .rxadd'), r=b.getBoundingClientRect(), p=b.parentElement.getBoundingClientRect(); return p.right - r.right < 8;})()"""))
        if pg.locator('[data-act=hresall], [data-v=club][data-act=hres], .hrestabs button').count():
            pass
        shot(pg, f'{nom}-4-accueil')

        # 4. la page du rendez-vous garde sa carte « Réactions »
        pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.view={type:'event', id:'e3'}; c.render(true);})()"); pg.wait_for_timeout(400)
        check(f'{nom} · page du rendez-vous : carte « Réactions » toujours là', pg.locator('.rxcard').count() == 1)
        pg.close()
    b.close()

srv.shutdown()
bad = [e for e in errors if 'favicon' not in e]
check('aucune erreur dans la console', not bad)
for n, ok in results: print(('  ok    · ' if ok else '  ÉCHEC · ') + n)
if bad: print('\n'.join(bad[:8]))
print(f"{sum(1 for _, ok in results if ok)} réussis sur {len(results)} tests ciblés 2.9.9")
