# mypocketclub · bêta 2.9.5 · présentation commerciale et accueil à jour (Gaël, 7 décembre 2026, 22 h 46)
# Usage : python3 tests/maj_2_9_5.py   (lecture des fichiers, puis l'écran des prix ouvert dans le navigateur en trois tailles)
import os, re, asyncio
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ok = ko = 0
def check(n, c):
    global ok, ko
    ok, ko = (ok + 1, ko) if c else (ok, ko + 1)
    print(('  ok    · ' if c else '  ÉCHEC · ') + n)

pr = open(os.path.join(ROOT, 'vrai-site', 'causerie.html'), encoding='utf-8').read()
ac = open(os.path.join(ROOT, 'accueil.html'), encoding='utf-8').read()
check('présentation : 20 écrans', len(re.findall(r'<section class="slide', pr)) == 20)
check('prix : plus de 2,40 €, 2 € ni 1,80 € par joueur', '2,40' not in pr and '1,80' not in pr and 'Un prix par joueur' not in pr)
check('prix : « Un forfait par club »', 'Un forfait par club.' in pr)
check('prix : les sept paliers dans l’ordre', re.search(r'150 €.*1 à 50 joueurs.*240 €.*51 à 100.*350 €.*101 à 150.*380 €.*151 à 200.*480 €.*201 à 300.*550 €.*301 à 400.*Devis.*plus de 400', pr, re.S) is not None)
check('prix : remises −15 % et −25 %, saison offerte la première année', '−15 %' in pr and '−25 %' in pr and 'la saison offerte, la première année' in pr)
check('prix : parrainage une fois par club, reste sur la saison suivante', 'une fois pour chaque club qui devient client' in pr and 'le reste passe sur la saison suivante' in pr)
check('prix : parents, coachs, bureau et supporteurs jamais comptés', 'parents, coachs, bureau et supporteurs jamais comptés' in pr)
check('présentation : « Calendrier des entraînements », plus « Planning de la semaine »', 'Calendrier des entraînements</h4>' in pr and 'Planning de la semaine' not in pr and 'avec le planning' not in pr)
check('présentation : aucun nom de concurrent', not re.search(r'SportEasy|ClickToClub|Mon Vestiaire|Kalisport', pr, re.I))
check('accueil : « Qui fait quoi ? » et personne ne change seul sa place', '« Qui fait quoi ? »' in ac and 'personne ne change seul sa place au bureau' in ac)
check('accueil : parents prévenus si une date de naissance change', 'les parents prévenus si une date de naissance change' in ac)
check('accueil : toujours sans prix', '€' not in re.sub(r'<script.*?</script>', '', ac, flags=re.S))

async def screens():
    from playwright.async_api import async_playwright
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for w, h in [(1366, 768), (820, 1180), (390, 844)]:
            pg = await b.new_page(viewport={'width': w, 'height': h}); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('file://' + os.path.join(ROOT, 'vrai-site', 'causerie.html') + '#19'); await pg.wait_for_timeout(1800)
            r = await pg.evaluate("""()=>{const t=[...document.querySelectorAll('.tiers.t7 > div')];const c=document.querySelector('section[data-id=offre] .center');
              return {n:t.length, wrap:t.some(d=>d.querySelector('b').getBoundingClientRect().height>d.querySelector('b').scrollHeight+2||d.querySelector('b').getClientRects().length>1), bottom:c.getBoundingClientRect().bottom, vh:innerHeight}}""")
            check(f'{w} px : 8 cases, aucune erreur', r['n'] == 8 and not errs)
            if w == 1366: check('1366 × 768 : l’écran des prix tient sans défiler', r['bottom'] <= r['vh'])
            await pg.close()
        await b.close()
asyncio.run(screens())
print(f'\n   {ok} réussis sur {ok + ko} tests ciblés 2.9.5')
if ko: raise SystemExit(1)
