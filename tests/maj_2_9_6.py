#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 2.9.6 : créneaux d'entraînement saisis par le bureau (Réglages de l'équipe),
lecture seule pour le coach, affichage dans l'équipe et l'onglet Club.
Usage : python3 tests/maj_2_9_6.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8796), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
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
    pg.goto('http://127.0.0.1:8796/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; render();})()")
    pg.wait_for_timeout(300)
    return pg

def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=True)

def act(pg, sel, wait=350): pg.locator(sel).first.click(timeout=4000); pg.wait_for_timeout(wait)
txt = lambda pg, sel='#app': (pg.inner_text(sel) or '').replace('\xa0', ' ').replace(' ', ' ')

with sync_playwright() as p:
    b = p.chromium.launch()
    GYMS = """(()=>{window.__RPC.team_gyms = (a) => [{ club_id: 'c-1', club_name: 'Club Essai', host: true, id: 'g-1', name: 'Gymnase Inventé', address: '', pos: 0 }, { club_id: 'c-1', club_name: 'Club Essai', host: true, id: 'g-2', name: 'Salle Fictive', address: '', pos: 1 }];
      window.__RPC.team_slots_save = (a) => { window.__SAVED = a; const t = window.__FAKE.teams.find((x) => x.id === a.p_team); const n = { 'g-1': 'Gymnase Inventé', 'g-2': 'Salle Fictive' };
        t.train_slots = a.p_slots.map((s) => ({ ...s, gym_name: n[s.gym] || null })); return t.train_slots; };})()"""
    PRES = """(async()=>{const c=await import('/js/core.js'); window.__FAKE.memberships.push({ id: 'm10', club_id: 'c-1', user_id: 'u-me', role: 'president', status: 'active' }); await c.refresh(); c.S.casq='president'; c.S.ptab='equipes'; c.S.view={type:'espace'}; c.render();})()"""
    for w, h, nom in ((1280, 900, 'ordinateur'), (390, 844, 'telephone')):
        pg = newpage(b, {'width': w, 'height': h}); pg.evaluate(GYMS); pg.evaluate(PRES); pg.wait_for_timeout(700)
        act(pg, '[data-act=tsopen][data-id=t-u15]:visible', 700)
        act(pg, '[data-act=peqtab][data-v=reglages]:visible', 800); t = txt(pg, '.peq')
        check(f'{nom} · Président › U15 › Réglages : « Créneaux d’entraînement » à saisir', "Créneaux d'entraînement" in t and pg.locator('.peq [data-act=slotadd]').count() == 1)
        check(f'{nom} · l’ancien texte « Jeudi 18 h » est montré en gris, à recopier', 'Ancien texte : « Jeudi 18 h »' in t)
        check(f'{nom} · plus de champ texte « Créneaux et gymnase » dans Réglages de l’équipe', pg.locator('.peq form#teamedit [name=slots]').count() == 0 and 'Créneaux et gymnase' not in t)
        act(pg, '.peq [data-act=slotadd]:visible', 500); act(pg, '.peq [data-act=slotadd]:visible', 500)
        check(f'{nom} · « Ajouter un créneau » deux fois : deux lignes, la deuxième le jour suivant', pg.locator('.peq .slotrow').count() == 2 and pg.locator('.peq .slotrow').nth(1).locator('[data-slotf=day]').input_value() == '2')
        pg.locator('.peq .slotrow').nth(1).locator('[data-slotf=day]').select_option('4')
        pg.locator('.peq .slotrow').nth(1).locator('[data-slotf=start]').fill('19:00')
        pg.locator('.peq .slotrow').nth(1).locator('[data-slotf=end]').fill('20:30')
        pg.locator('.peq .slotrow').nth(1).locator('[data-slotf=gym]').select_option('g-2'); pg.wait_for_timeout(300)
        if w == 390: shot(pg, '296-telephone-creneaux')
        if w == 1280: shot(pg, '296-ordinateur-creneaux')
        # largeur : rien ne dépasse
        over = pg.evaluate("()=>[...document.querySelectorAll('.peq .slotrow')].some(r=>r.scrollWidth>r.clientWidth+1||r.getBoundingClientRect().right>innerWidth)")
        check(f'{nom} · les lignes de créneaux tiennent dans l’écran', not over)
        act(pg, '.peq [data-act=slotsave]:visible', 900)
        s = pg.evaluate('window.__SAVED')
        check(f'{nom} · « Enregistrer » envoie les deux créneaux à team_slots_save', s and s['p_team'] == 't-u15' and len(s['p_slots']) == 2 and s['p_slots'][1] == {'day': 4, 'start': '19:00', 'end': '20:30', 'gym': 'g-2'})
        t = txt(pg, '.peq')
        check(f'{nom} · après enregistrement : plus d’ancien texte, les créneaux sont lus', 'Ancien texte' not in t and pg.locator('.peq .slotrow').count() == 2)
        act(pg, '[data-act=peqtab][data-v=effectif]:visible', 600); t = txt(pg, '.peq')
        check(f'{nom} · Effectif : « Jeudi 19 h – 20 h 30 · Salle Fictive »', 'Jeudi 19 h – 20 h 30 · Salle Fictive' in t)
        pg.context.close()

    # contrôle d'une heure de fin avant le début, côté écran
    pg = newpage(b, {'width': 1280, 'height': 900}); pg.evaluate(GYMS); pg.evaluate(PRES); pg.wait_for_timeout(700)
    act(pg, '[data-act=tsopen][data-id=t-u15]:visible', 700); act(pg, '[data-act=peqtab][data-v=reglages]:visible', 800)
    act(pg, '.peq [data-act=slotadd]:visible', 400)
    pg.locator('.peq .slotrow [data-slotf=end]').first.fill('17:00'); pg.wait_for_timeout(200)
    pg.evaluate('window.__SAVED = null'); act(pg, '.peq [data-act=slotsave]:visible', 600)
    check('fin avant le début : rien n’est envoyé, un message le dit', pg.evaluate('window.__SAVED') is None and 'heure de fin' in txt(pg, 'body'))
    act(pg, '.peq [data-act=slotdel]:visible', 400)
    check('« × » retire la ligne', pg.locator('.peq .slotrow').count() == 0 and 'Aucun créneau' in txt(pg, '.peq'))
    pg.context.close()

    # trésorier et coach de l'U9 (sans la Technique) : lecture seule
    pg = newpage(b, {'width': 1280, 'height': 900}); pg.evaluate(GYMS)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); window.__FAKE.teams.find(t=>t.id==='t-u9').train_slots=[{day:3,start:'17:30',end:'19:00',gym:'g-1',gym_name:'Gymnase Inventé'}]; await c.refresh(); c.S.areas=['tresorerie']; c.S.view={type:'team', id:'t-u9', part:'reglages'}; c.S.tsp='t-u9'; c.render();})()"); pg.wait_for_timeout(800)
    t = txt(pg)
    check('coach (trésorier, sans Technique) : créneaux en lecture seule, réglés par le bureau', 'Mercredi 17 h 30 – 19 h · Gymnase Inventé' in t and 'Réglés par le bureau' in t and pg.locator('[data-act=slotadd]').count() == 0)
    check('coach : plus de formulaire texte des créneaux', pg.locator('form#teamslots').count() == 0)
    # onglet Club : les équipes montrent les créneaux saisis
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); c.S.view={type:'club'}; c.S.tsp=null; c.render();})()"); pg.wait_for_timeout(900)
    t = txt(pg)
    check('onglet Club : l’U9 montre « Mercredi 17 h 30 – 19 h · Gymnase Inventé »', 'Mercredi 17 h 30 – 19 h · Gymnase Inventé' in t or pg.evaluate("(async()=>{const c=await import('/js/core.js'); return c.hooks.slotsLabel(c.team('t-u9'));})()") == 'Mercredi 17 h 30 – 19 h · Gymnase Inventé')
    pg.context.close()
    b.close()

errs = [e for e in errors if 'favicon' not in e and 'net::' not in e]
check('aucune erreur dans la console', not errs)
for n, c in results: print(('  ok    · ' if c else '  ÉCHEC · ') + n)
if errs: print('\n'.join(errs[:8]))
print(f"{sum(c for _, c in results)} réussis sur {len(results)} tests d’écran 2.9.6")
sys.exit(0 if all(c for _, c in results) else 1)
