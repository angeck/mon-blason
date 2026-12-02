#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 1.14.0 (claude/20) : n° 332 recherche dans les listes de joueurs,
n° 329 contact d'urgence des adultes (Mon compte, fiche d'un membre), n° 333 « Pour qui ? », équipe ajoutée à la fiche d'un enfant,
équipe principale choisie par la famille. Usage : python3 tests/maj_1_14_0.py (même faux client que tests/ecrans.py)."""
import http.server, os, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8776), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))
J = lambda pg, code: pg.evaluate("(async()=>{const c=await import('/js/core.js'); const {S,render,ACTIONS,hooks}=c; " + code + "})()")
calls = lambda pg, n: J(pg, f"return window.__CALLS.filter(x=>x[0]==='rpc'&&x[1]==='{n}').map(x=>x[2]);")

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
        pg.goto('http://127.0.0.1:8776/index.html'); pg.wait_for_selector('.tb', timeout=8000)
        J(pg, "const u=S.session.user; u.user_metadata={...(u.user_metadata||{}), onboarding:{hidden:true}}; const F=window.__FAKE; " + pre + "; render();")
        pg.click('[data-act=refresh]'); pg.wait_for_timeout(800)
        return pg
    T = lambda pg: pg.inner_text('#app').lower()

    # ---------- n° 332 : recherche dans l'effectif d'une équipe (coach U9) ----------
    pg = page()
    J(pg, "ACTIONS.tsopen(null, { id: 't-u9' });"); pg.wait_for_timeout(600)
    pg.locator('.ttabs button[data-tab=effectif]').first.click(); pg.wait_for_timeout(500)
    check('n° 332 · effectif de l’équipe : un champ de recherche au-dessus de la liste', pg.locator('#plqteam').count() == 1)
    before = pg.locator('[data-act=player]').count()
    pg.fill('#plqteam', 'ana'); pg.wait_for_timeout(300)
    names = ' '.join(pg.locator('[data-act=player]').all_inner_texts()).lower()
    check('n° 332 · « ana » : Ana reste, Tom disparaît', 'ana' in names and 'tom' not in names and before >= 2)
    check('n° 332 · le champ garde la saisie et le curseur après le filtre', pg.evaluate("document.activeElement && document.activeElement.id") == 'plqteam' and pg.input_value('#plqteam') == 'ana')
    pg.fill('#plqteam', 'LÉROY'); pg.wait_for_timeout(300)
    check('n° 332 · sans tenir compte des accents ni des majuscules (« LÉROY » trouve Leroy)', 'ana' in ' '.join(pg.locator('[data-act=player]').all_inner_texts()).lower())
    pg.fill('#plqteam', 'zzz'); pg.wait_for_timeout(300)
    check('n° 332 · aucun résultat : message clair', 'aucun joueur ne correspond' in T(pg))
    pg.fill('#plqteam', ''); pg.wait_for_timeout(300)
    check('n° 332 · champ vidé : toute la liste revient', pg.locator('[data-act=player]').count() == before)

    # ---------- n° 332 : liste des licences (trésorerie, secrétariat, président) ----------
    r = J(pg, "const m=await import('/js/club.js'); S.plq_lic='lily'; const a=m.licencesBlock(); S.plq_lic='dupont'; const b2=m.licencesBlock(); S.plq_lic=''; const all=m.licencesBlock(); return {a, b:b2, all};")
    check('n° 332 · licences : un champ de recherche', 'id="plqlic"' in r['all'])
    check('n° 332 · licences : « lily » ne garde que Lily (tableau et liste)', 'Lily' in r['a'] and 'Tom Dupont' not in r['a'] and 'Ana Leroy' not in r['a'])
    check('n° 332 · licences : recherche par le nom (« dupont »)', 'Tom Dupont' in r['b'] and 'Lily' not in r['b'])

    # ---------- n° 329 : contact d'urgence de l'adulte (Mon compte) ----------
    J(pg, "ACTIONS.account();"); pg.wait_for_timeout(600)
    check('n° 329 · Mon compte : carte « Mon contact d’urgence », marquée « À compléter »', pg.locator('#myemf').count() == 1 and 'mon contact d\'urgence' in T(pg) and 'à compléter' in T(pg))
    check('n° 329 · le texte dit qui le voit et rappelle « jamais d’information médicale »', 'bureau de tes clubs' in T(pg) and 'jamais d\'information médicale' in T(pg))
    pg.fill('#mye1', 'Ana'); pg.fill('#mye2', 'Inventée'); pg.wait_for_timeout(100)
    pg.locator('#myemf [type=submit]').click(); pg.wait_for_timeout(400)
    check('n° 329 · un nom sans téléphone : refusé avec un message', calls(pg, 'set_my_emergency') == [] and 'ajoute le téléphone' in pg.inner_text('body').lower())
    pg.fill('#mye3', '06 00 00 00 09'); pg.locator('#myemf [type=submit]').click(); pg.wait_for_timeout(500)
    c = calls(pg, 'set_my_emergency')
    check('n° 329 · « Enregistrer » envoie le prénom, le nom et le téléphone', c and c[-1] == {'p_name': 'Ana Inventée', 'p_phone': '06 00 00 00 09'})

    # ---------- n° 329 : fiche d'un membre (président, secrétariat seulement) ----------
    J(pg, "window.__RPC.member_emergency = () => ({ name: 'Zoé Inventée', phone: '06 00 00 00 08' }); window.__CALLS.length = 0; S.memEm = {}; S.view = { type: 'member', id: 'u-p1' }; render();"); pg.wait_for_timeout(500)
    check('n° 329 · bureau (trésorier) : le contact d’urgence du membre, avec « Appeler »', 'zoé inventée' in T(pg) and pg.locator('a[href="tel:0600000008"]').count() == 1)
    J(pg, "window.__RPC.member_emergency = () => null; S.memEm = {}; render();"); pg.wait_for_timeout(500)
    check('n° 329 · pas encore renseigné : dit où le noter', 'pas encore renseigné' in T(pg))
    J(pg, "window.__RPC.member_emergency = () => ({ name: 'Zoé Inventée', phone: '06 00 00 00 08' }); window.__CALLS.length = 0; S.mems = S.mems.filter(m=>!['bureau','coach','president'].includes(m.role)); S.memEm = {}; render();"); pg.wait_for_timeout(400)
    check('n° 329 · simple parent : rien demandé à la base, rien affiché', calls(pg, 'member_emergency') == [] and 'zoé inventée' not in T(pg))

    # ---------- n° 333 : « Pour qui ? » ----------
    pg = page()
    J(pg, "ACTIONS.rqgo();"); pg.wait_for_timeout(500)
    who = [x.strip() for x in pg.locator('#rqbox [data-act=rqwho]').all_inner_texts()]
    check('n° 333 · « Pour qui ? » : Moi, chaque enfant relié (Lily), Nouvel enfant', who == ['Moi', 'Lily', 'Nouvel enfant'])
    roles = [x.strip() for x in pg.locator('#rqbox [data-act=rqrole]').all_inner_texts()]
    check('n° 333 · « Moi » : les rôles de la personne, sans « Parent de joueur »', roles and not any('parent' in x.lower() for x in roles))
    pg.locator('#rqbox [data-act=rqwho][data-v=new]').click(); pg.wait_for_timeout(300)
    check('n° 333 · « Nouvel enfant » : prénom et nom de l’enfant, comme avant', pg.locator('#rk').count() == 1 and pg.locator('#rk2').count() == 1)
    pg.locator('#rqbox [data-act=rqwho][data-v=p-lily]').click(); pg.wait_for_timeout(300)
    opts = pg.locator('#rkt option').all_inner_texts()
    check('n° 333 · Lily : ses équipes rappelées, U11 marquée principale', 'u11 (principale)' in T(pg))
    check('n° 333 · Lily : seules les équipes qu’elle n’a pas (ni U11, ni l’équipe fantôme)', 'U9' in opts and 'U11' not in opts and 'U13 F' not in opts)
    check('n° 333 · le texte dit « une seule fiche, son historique continue »', 'une seule fiche' in T(pg))
    pg.select_option('#rkt', 't-u9'); pg.wait_for_timeout(200)
    J(pg, "window.__CALLS.length = 0;")
    pg.locator('#rqbox [data-act=rqsend]').click(); pg.wait_for_timeout(500)
    check('n° 333 · « Envoyer » : demande pour la fiche de Lily et l’équipe U9 (pas de nouvelle fiche)', calls(pg, 'request_child_team') == [{'p_player': 'p-lily', 'p_team': 't-u9'}] and calls(pg, 'join_club') == [])

    # ---------- n° 333 : validation par le coach ou le bureau ----------
    h = J(pg, "const m=await import('/js/club.js'); return m.pendRows([{ id: 'mx', club_id: S.clubId, user_id: 'u-p1', role: 'parent', team_id: 't-u9', player_id: 'p-lily', child_first: 'Lily', child_last: 'Test', status: 'pending' }]);")
    check('n° 333 · validation : « Lily Test a déjà sa fiche au club : U9 s’y ajoute », sans liste de fiches à relier', 'déjà sa fiche au club' in h and 'U9 s’y ajoute' in h and 'data-vpl' not in h)
    J(pg, "window.__CALLS.length = 0; const was = window.__RPC.validate_membership; window.__RPC.validate_membership = () => true; await ACTIONS.mok(null, { id: 'mx' }); window.__RPC.validate_membership = was;"); pg.wait_for_timeout(300)
    check('n° 333 · « Valider » relie la fiche de Lily', calls(pg, 'validate_membership') and calls(pg, 'validate_membership')[-1].get('p_player') == 'p-lily')

    # ---------- n° 333 : Mes enfants, équipes et équipe principale ----------
    J(pg, "window.__FAKE.player_teams.push({ player_id: 'p-lily', team_id: 't-u9' }); window.__CALLS.length = 0;")
    J(pg, "await c.refresh();"); pg.wait_for_timeout(300)
    J(pg, "S.casq='enfants'; S.view={type:'espace'}; render();"); pg.wait_for_timeout(500)
    t = T(pg)
    check('n° 333 · Mes enfants : « Équipes de Lily », U11 principale et U9 en plus', 'équipes de lily' in t and 'équipe principale' in t and 'équipe en plus' in t)
    btn = pg.locator('[data-act=mainteam][data-t=t-u9]')
    check('n° 333 · le parent peut faire de U9 l’équipe principale', btn.count() == 1)
    btn.click(); pg.wait_for_timeout(500)
    check('n° 333 · « En faire la principale » envoie le choix à la base', calls(pg, 'set_main_team') == [{'p_player': 'p-lily', 'p_team': 't-u9'}])
    pg.locator('[data-act=kidadd][data-id=p-lily]').click(); pg.wait_for_timeout(400)
    check('1.14.1 · « Ajouter une équipe » : la demande s’ouvre sur place, dans la carte de Lily (pas Mon compte)', pg.locator('#kat').count() == 1 and J(pg, "return S.view.type;") == 'espace')
    opts = pg.locator('#kat option').all_inner_texts()
    check('1.14.1 · sur place : seules les équipes que Lily n’a pas', 'U15' in opts and 'U9' not in opts and 'U11' not in opts)
    J(pg, "window.__CALLS.length = 0;"); pg.select_option('#kat', 't-u15'); pg.wait_for_timeout(100)
    pg.locator('[data-act=kidsend][data-id=p-lily]').click(); pg.wait_for_timeout(500)
    check('1.14.1 · « Envoyer la demande » sur place : demande pour Lily en U15', calls(pg, 'request_child_team') == [{'p_player': 'p-lily', 'p_team': 't-u15'}])
    J(pg, "window.__FAKE.memberships.push({ id: 'mz', club_id: 'c-1', user_id: 'u-me', role: 'parent', team_id: 't-u15', player_id: 'p-lily', child_first: 'Lily', status: 'pending', created_at: new Date().toISOString() }); await c.refresh(); render();"); pg.wait_for_timeout(400)
    check('1.14.1 · la demande en attente s’affiche dans la carte, avec « Annuler »', 'demande en attente' in T(pg) and pg.locator('[data-act=mcancel][data-id=mz]').count() == 1)

    # ---------- 1.14.1 : « Demander un autre rôle » s'ouvre en haut de Mon compte, sans faire sauter la page ----------
    J(pg, "ACTIONS.account();"); pg.wait_for_timeout(700)
    J(pg, "window.__CALLS.length = 0;")
    pg.locator('[data-act=rqgo]').first.click(); pg.wait_for_timeout(600)
    top = pg.evaluate("document.getElementById('rqbox') && document.getElementById('rqbox').getBoundingClientRect().top")
    check('1.14.1 · « Demander un autre rôle » ouvre la demande en haut de Mon compte, visible à l’écran', pg.locator('#rqbox[open]').count() == 1 and top is not None and 0 <= top < 600 and pg.locator('[data-act=rqgo]').count() == 0)
    check('1.14.1 · ouvrir la demande ne relit pas le contact d’urgence (la page ne saute plus)', J(pg, "return window.__CALLS.filter(x=>x[0]==='user_emergency').length;") == 0)

    # ---------- textes légaux et version ----------
    v = J(pg, "const l=await import('/js/legal.js'); const cf=await import('/config.js'); return [l.LEGAL.version, cf.VERSION];")
    check('version · bêta 1.14.1 ou plus récente, « Vos données » 1.25 ou plus récente', float(v[0]) >= 1.25 and v[1] >= 'bêta 1.14.1')
    b.close()

srv.shutdown()
bad = [e for e in errors if 'favicon' not in e and 'Failed to load resource' not in e]
for n, ok in results: print(('  ok    · ' if ok else '  ÉCHEC · ') + n)
if bad: print('Erreurs de la page :', *bad[:5], sep='\n  ')
print(f"{sum(ok for _, ok in results)} réussis sur {len(results)} tests ciblés 1.14.0" + (f" · {len(bad)} erreur(s) de page" if bad else ''))
