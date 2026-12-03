#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 1.17.0 (corrections de l’audit claude/21c).
Usage : python3 tests/maj_1_15_1.py (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, threading, functools, re, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8784), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))
J = lambda pg, code: pg.evaluate("(async()=>{const c=await import('/js/core.js'); const {S,render,ACTIONS,hooks}=c; " + code + "})()")

with sync_playwright() as p:
    b = p.chromium.launch()
    def page(w=390, pre=''):
        ctx = b.new_context(viewport={'width': w, 'height': 844}, locale='fr-FR')
        ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
        ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
        ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true")
        pg.goto('http://127.0.0.1:8784/index.html'); pg.wait_for_selector('.tb', timeout=8000)
        J(pg, "const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; const F=window.__FAKE; " + pre + "; render();")
        pg.click('[data-act=refresh]'); pg.wait_for_timeout(800)
        return pg
    T = lambda pg: pg.inner_text('#app').lower()
    tabs_of = lambda pg: [re.sub(r'\s*\d+$', '', x.strip()) for x in pg.locator('main nav.ttabs button, .hd nav.ttabs button').all_inner_texts()]

    VP = "const m=F.memberships.find(m=>m.id==='m1'); m.role='bureau'; m.fonction='Vice-président'; m.team_id=null; F.memberships=F.memberships.filter(x=>!(x.user_id===m.user_id && x.role==='coach'))"
    # ---------- 1.1 · vice-président ----------
    for w, nom in ((390, 'téléphone'), (1280, 'ordinateur')):
        pg = page(w, VP)
        J(pg, "S.casq='f:Vice-président'; S.ptab='bureau'; S.view={type:'espace'}; render();"); pg.wait_for_timeout(500)
        opens = pg.evaluate("[...document.querySelectorAll('.fgrid [data-act=fview]')].map(e=>e.dataset.v)")
        check(f'{nom} · 1.1 · vice-président › Bureau : cartes qui ouvrent Communication, Événements, Contact rencontres, Trésorier, Secrétaire', all(x in opens for x in ['Chargé de communication', 'Responsable événements', 'Correspondant rencontres', 'Trésorier', 'Secrétaire']))
        check(f'{nom} · 1.1 · vice-président › Bureau : ni Vitrine, ni Gestionnaire, ni sa propre fonction, ni « Nommer »', not any(x in opens for x in ['Responsable vitrine', "Gestionnaire de l'appli", 'Vice-président']) and pg.locator('[data-act=fonctions]').count() == 0)
        pg.locator('.fgrid [data-act=fview][data-v="Chargé de communication"]').first.click(); pg.wait_for_timeout(500)
        hd = pg.inner_text('.hd')
        check(f'{nom} · 1.1 · page Communication ouverte par le vice-président : « Espace Vice-président », onglets Annonces et Lecteurs', 'Espace Vice-président' in hd and 'Espace Président' not in hd and pg.locator('[data-act=ftab][data-v=annonces]').count() >= 1)
        check(f'{nom} · 1.1 · il reste dans son rôle', J(pg, "return S.casq") == 'f:Vice-président')
        J(pg, "S.casq='f:Vice-président'; S.ptab='reglages'; S.view={type:'espace'}; render();"); pg.wait_for_timeout(400)
        check(f'{nom} · 1.1 · vice-président › Réglages : la corbeille du club', pg.locator('[data-trash]').count() == 1)
        J(pg, "S.casq='f:Vice-président'; S.ptab='ensemble'; S.view={type:'espace'}; render();"); pg.wait_for_timeout(400)
        own = pg.evaluate("[...document.querySelectorAll('[data-act=fview]')].map(e=>e.dataset.v)")
        check(f'{nom} · 1.1 · Vue d’ensemble du vice-président : sa propre fonction n’ouvre plus l’ancienne page', 'Vice-président' not in own and pg.locator('[data-act=ptab][data-v=bureau] .pill, .row [data-v=bureau]').count() == 0)
        J(pg, "S.view={type:'fview',f:'Responsable vitrine',id:'Responsable vitrine'}; render();"); pg.wait_for_timeout(300)
        check(f'{nom} · 1.1 · une page de fonction hors de ses accès reste fermée', 'réservée au président' in T(pg))
        if w >= 600:
            J(pg, "S.casq='f:Vice-président'; S.ptab='bureau'; S.view={type:'espace'}; render();"); pg.wait_for_timeout(400)
            subs = pg.evaluate("[...document.querySelectorAll('.tb .rsub2 [data-act=fview]')].map(e=>e.dataset.v)")
            check(f'{nom} · 1.1 · bandeau de gauche : Bureau déplie ses fonctions permises', 'Trésorier' in subs and 'Responsable vitrine' not in subs)
    pg = page(1280, "F.memberships.find(m=>m.id==='m1').role='president'")
    J(pg, "S.casq='president'; S.ptab='bureau'; S.view={type:'espace'}; render();"); pg.wait_for_timeout(400)
    check('1.1 · président › Bureau inchangé : « Nommer », la vitrine s’ouvre', pg.locator('[data-act=fonctions]').count() >= 1 and pg.locator('.fgrid [data-act=fview][data-v="Responsable vitrine"]').count() == 1)

    # ---------- 2.5 · Technique › Effectif sans licences ----------
    DT = "const m=F.memberships.find(m=>m.id==='m1'); m.role='bureau'; m.fonction='Directeur technique'; window.__AREAS=['technique']"
    pg = page(390, DT)
    J(pg, "S.casq='f:Directeur technique'; S.ftabs={'f:Directeur technique':'effectif'}; S.view={type:'espace'}; render();"); pg.wait_for_timeout(500)
    t = T(pg)
    check('2.5 · directeur technique › Effectif : les joueurs par équipe, sans « 0 licencié »', 'licencié' not in t and 'préinscrit' not in t and pg.locator('details summary').filter(has_text='U9').count() >= 1)
    pg.locator('details summary').filter(has_text='U9').first.click(); pg.wait_for_timeout(200)
    check('2.5 · une équipe dépliée : ses joueurs, qui s’ouvrent', pg.locator('details[open] [data-act=player]').count() >= 1)
    pg.fill('#rq', 'tom'); pg.wait_for_timeout(300)
    check('2.5 · recherche : « tom » ne garde que Tom', 'tom dupont' in T(pg) and 'ana leroy' not in T(pg))
    pg2 = page(390, "F.memberships.find(m=>m.id==='m1').role='president'")
    J(pg2, "S.casq='president'; S.ptab='effectif'; S.view={type:'espace'}; render();"); pg2.wait_for_timeout(400)
    check('2.5 · président › Effectif inchangé (licences et cotisations)', 'joueurs, licences et cotisations' in T(pg2))

    # ---------- 2.6 · « Rendre l’équipe visible » dans Réglages ----------
    J(pg2, "ACTIONS.tsopen(null, { id: 't-u13' });"); pg2.wait_for_timeout(500)
    pg2.locator('.ttabs button[data-tab=effectif]').first.click(); pg2.wait_for_timeout(400)
    check('2.6 · équipe fantôme › Effectif : plus de « Rendre l’équipe visible »', pg2.locator('[data-act=tvisible]').count() == 0)
    pg2.locator('.ttabs button[data-tab=reglages]').first.click(); pg2.wait_for_timeout(400)
    check('2.6 · équipe fantôme › Réglages : « Rendre l’équipe visible »', pg2.locator('[data-act=tvisible]').count() == 1)

    # ---------- 2.2 et 2.3 · volley ----------
    r = pg2.evaluate("(async()=>{const v=await import('/js/vie.js'); return [v.youthCat({category:'M13'}), v.youthCat({category:'M11'}), v.youthCat({category:'U13'}), v.youthCat({category:'Masters'})];})()")
    check('2.2 · jeunes dès 13 ans : M13 oui, M11 non, U13 oui, Masters oui', r == [True, False, True, True])
    check('2.2 · plus de « dès U13 » écrit dans l’application', not re.search(r'dès U13', re.sub(r'//[^\n]*', '', open(os.path.join(ROOT, 'js', 'vie.js')).read())))
    J(pg2, "S.clubs[S.clubId].sport='Volley-ball'; const t=S.teams.find(x=>x.id==='t-u11'); t.season='2026-2027'; S.tab=0; S.view={type:'appel', id:'e1'}; render();"); pg2.wait_for_timeout(400)
    tiles = pg2.evaluate("[...document.querySelectorAll('.tile, .ptile, [data-act=roll]')].map(e=>e.innerText).join(' | ')")
    cat = pg2.evaluate("(async()=>{const c=await import('/js/core.js'); c.club().sport='Volley-ball'; const a=await import('/js/agenda.js'); return a.setSport();})()")
    check('2.3 · volley : l’appel lit le sport du club (catégories en M)', cat is True and ' U1' not in tiles)

    # ---------- 2.8 · aide ----------
    for fid, role in (('P1', "F.memberships.find(m=>m.id==='m1').role='bureau'"), ('S1', "F.memberships.find(m=>m.id==='m1').role='bureau'")):
        pg3 = page(390, role)
        r = pg3.evaluate("(async(id)=>{const v=await import('/js/v55.js'); const f=v.FICHES[id]; return f.steps.join(' ');})(%s)" % json.dumps(fid))
        check(f'2.8 · fiche {fid} : plus de chemin par l’ancien onglet Équipe ou le cadre « Équipes »', 'Onglet Équipe :' not in r and 'cadre « Équipes »' not in r)

    pg.goto('http://127.0.0.1:8784/version.json'); check('version.json : une version bêta (numéro non figé, audit 21c 2.11)', 'bêta 1.' in pg.inner_text('body'))
    b.close()

errs = [e for e in errors if 'favicon' not in e]
for n, ok_ in results:
    print(('  ok    · ' if ok_ else '  ÉCHEC · ') + n)
if errs: print('\n   erreurs de la page :', *errs[:8], sep='\n   ')
print(f"\n   {sum(ok_ for _, ok_ in results)} réussis sur {len(results)} tests ciblés 1.17.0")
