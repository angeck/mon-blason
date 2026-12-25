#!/usr/bin/env python3
"""mypocketclub · test ciblé de la bêta 2.9.18 :
n° 369 : handball (fiche, catégories de la FFHandball, carte « Bientôt disponible », « Je veux aider », liste de l'administrateur) ;
n° 370 : « Ajouter un seul joueur » ; n° 371 : ordre des coachs ; n° 372 : aperçu des pièces jointes ; rôle à traiter lisible dans l'en-tête.
Usage : python3 tests/maj_2_9_18.py [dossier de captures] (même faux client que tests/ecrans.py). Données inventées uniquement."""
import http.server, os, sys, threading, functools, json, re
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8818), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
results, errors = [], []
check = lambda name, cond: results.append((name, bool(cond)))
URL = 'http://127.0.0.1:8818/index.html'
def ctxpage(b, size, session=True):
    ctx = b.new_context(viewport=size, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://challenges.cloudflare.com/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=''))
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not re.search('Failed to load resource|panne', m.text) else None)
    init = "navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); window.__OBCLOSED = true; try{localStorage.setItem('pc_theme','clair')}catch(e){}"
    if not session: init += " window.__NOSESSION = true;"
    pg.add_init_script(init)
    return pg

def shot(pg, name):
    if SHOTS: os.makedirs(SHOTS, exist_ok=True); pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=True)
txt = lambda pg, sel='#app': (pg.inner_text(sel) or '').replace('\xa0', ' ').replace(' ', ' ')
J = lambda pg, code: pg.evaluate("(async()=>{const c=await import('/js/core.js'); const {S,render,ACTIONS,refresh}=c; " + code + "})()")


SIZES = [({'width': 390, 'height': 844}, 'tel'), ({'width': 820, 'height': 1180}, 'tablette'), ({'width': 1280, 'height': 860}, 'pc')]
HAND = """const D=window.__FAKE; D.memberships.find(m=>m.id==='m1').role='coach'; D.memberships.find(m=>m.id==='m1').team_id='t-u15'; Object.assign(D.clubs.find(c=>c.id==='c-1'),{name:'Hand Testville',sport:'Handball'}); await refresh(); """
def openp(b, size, code=''):
    pg = ctxpage(b, size); pg.goto(URL); pg.wait_for_selector('.tb', timeout=9000); J(pg, code + 'S.view=null; render(true);'); pg.wait_for_timeout(300); return pg

with sync_playwright() as p:
    b = p.chromium.launch()
    # ---------- n° 369 : la fiche du handball ----------
    pg = openp(b, SIZES[0][0], HAND)
    r = J(pg, """const sp=await import('/js/sports.js'), im=await import('/js/equipes_import.js'), f=sp.ficheSport('Handball'), b1=await import('/js/b110.js'), vi=await import('/js/vie.js');
      return {f:{cats:f.cats,postes:f.postes,carnet:f.modules.carnet}, ph:sp.sportsEnPhrase(), ball:(await import('/js/ui.js')).ballSrc('Handball'), fed:b1.fedOf('FFHB'), iss:b1.fedIssues({sport:'Handball',federation:'FFBB'},[]),
       t:im.parseTeams('U7 mixte\\nBaby hand\\nmoins de 13 ans filles\\nU18 M\\nSeniors F','Handball').map(x=>x.category), tb:im.parseTeams('U7 mixte\\nBaby\\nU13 F','Basket-ball').map(x=>x.category), tv:im.parseTeams('M7\\nU13 F','Volley-ball').map(x=>x.category),
       fix:[im.catFix('U7 (baby)','Handball'),im.catFix('M13','Handball'),im.catFix('U13','Handball'),im.catFix('U7 (baby)','Volley-ball'),im.catFix('U7','Basket-ball')], y:['U13','U11','Baby hand','Seniors'].map(c=>vi.youthCat({category:c}))}""")
    check('369 · catégories de la FFHandball et 7 postes', r['f']['cats'] == ['Baby hand', 'U7', 'U9', 'U11', 'U13', 'U15', 'U18', 'Seniors', 'Loisirs'] and len(r['f']['postes']) == 7 and not r['f']['carnet'])
    check('369 · handball dans la phrase des sports ; ballon ; fédération', r['ph'].startswith('basket, volley') and 'handball' in r['ph'] and r['ball'] == 'img/ballon-hand.svg' and r['fed'] == 'FFHandball' and r['iss'] == ['La FFBB est la fédération du basket, et ton club est un club de handball.'])
    check('369 · import des équipes au hand', r['t'] == ['U7', 'Baby hand', 'U13', 'U18', 'Seniors'])
    check('369 · import des équipes au basket et au volley : comme avant', r['tb'] == ['U7 (baby)', 'U7 (baby)', 'U13'] and r['tv'] == ['M7', 'U13'])
    check('369 · correction d’une catégorie d’un autre sport', r['fix'] == ['U7', 'U13', '', 'M7', ''])
    check('369 · missions des jeunes dès U13', r['y'] == [True, False, False, True])
    # ---------- n° 369 : la carte, le formulaire ----------
    for size, nm in SIZES:
        pg = openp(b, size, HAND)
        J(pg, "S.view=null; ACTIONS.tsopen(null,{id:'t-u9'}); render(true);"); pg.wait_for_timeout(200)
        check(f'369 · {nm} · onglet « Carnet du coach » pour le coach', pg.locator('.ttabs [data-tab=preparer]').count() == 1)
        pg.locator('[data-act=tsgo][data-tab=preparer]:visible').first.click(); pg.wait_for_selector('.soon'); pg.wait_for_timeout(300); t = txt(pg, 'main')
        check(f'369 · {nm} · la carte, sans date et sans exercices', 'BIENTÔT DISPONIBLE' in t.upper() and 'pas encore prêt pour le hand' in t and 'Nouvel exercice' not in t and 'Séances types' not in t)
        check(f'369 · {nm} · aucune entrée du Carnet, menu de gauche compris', pg.locator('[data-act=cexos],[data-act=tactics],[data-act=cplans],[data-act=bank]').count() == 0)
        shot(pg, f'carnet-{nm}'); pg.click('[data-act=chelpon]'); pg.wait_for_selector('#chelpf')
        pg.click('#chelpf [type=submit]'); pg.wait_for_timeout(150); check(f'369 · {nm} · formulaire vide : rien ne part', J(pg, 'return !window.__CHELPS'))
        pg.fill('#chb', 'Des exercices de tir <b>'); J(pg, 'render(true)'); pg.wait_for_timeout(150)
        check(f'369 · {nm} · la saisie reste après un redessin', pg.input_value('#chb') == 'Des exercices de tir <b>')
        pg.check('#chr'); shot(pg, f'aide-{nm}'); pg.click('#chelpf [type=submit]'); pg.wait_for_selector('.chelpok')
        a = J(pg, 'return window.__CHELPS'); check(f'369 · {nm} · la réponse part avec le club, puis « Merci »', a == {'p_club': 'c-1', 'p_body': 'Des exercices de tir <b>', 'p_review': True} and 'On te répond par e-mail' in txt(pg, '.soon'))
        shot(pg, f'merci-{nm}')
    # un référent, un parent et le bureau ne voient pas l'onglet
    pg = openp(b, SIZES[0][0], HAND + "D.memberships.filter(m=>m.user_id===S.me.id&&m.role==='coach').forEach(m=>m.referent=true); await refresh(); ")
    check('369 · référent : pas d’onglet Carnet', J(pg, "return !c.hooks.teamTabOk('t-u9','preparer') && c.hooks.teamTabOk('t-u9','effectif')"))
    pg = openp(b, SIZES[0][0]); check('369 · basket : le vrai Carnet, comme avant', J(pg, "ACTIONS.tsgo(null,{id:'t-u9',tab:'preparer'}); render(true); return document.querySelectorAll('.carnet').length===1 && !document.querySelector('.soon')"))
    # ---------- n° 369 : administrateur ----------
    for size, nm in SIZES[::2]:
        pg = openp(b, size, "window.__ADMHELPS=[{id:'h1',name:'Alex Fictif',email:'alex@exemple.invalid',club:'Hand Testville',city:'Testville',sport:'Handball',body:'Des exercices de <b>tir</b>',review:true,at:new Date().toISOString()}]; S.isAdmin=true; ")
        J(pg, "S.view={type:'adm'}; await ACTIONS.admtab(null,{k:'todo'});"); pg.wait_for_timeout(400)
        check(f'369 · {nm} · « À traiter » compte la proposition', 'Coachs qui veulent aider · 1' in txt(pg))
        pg.click('[data-act=admhelps]'); pg.wait_for_selector('[data-chelp]'); pg.wait_for_timeout(200); t = txt(pg)
        check(f'369 · {nm} · nom, club, sport, texte échappé', all(x in t for x in ['Alex Fictif', 'Hand Testville', 'Handball', 'exercices de <b>tir</b>', 'Veut bien relire']) and pg.get_attribute('[data-chelp] a', 'href').startswith('mailto:alex@exemple.invalid?subject='))
        shot(pg, f'admin-{nm}'); pg.click('[data-act=admhelpdone]'); pg.wait_for_timeout(200); check(f'369 · {nm} · « Fait »', J(pg, "return window.__ADMHELPDONE==='h1'") and pg.locator('[data-chelp]').count() == 0)
    # ---------- n° 370 : un seul joueur ----------
    for size, nm in SIZES:
        pg = openp(b, size, "ACTIONS.import(null,{id:'t-u9'}); "); J(pg, "ACTIONS.import(null,{id:'t-u9'})"); pg.wait_for_timeout(200); shot(pg, f'ajout-{nm}')
        check(f'370 · {nm} · le bouton est en haut, la phrase est retirée', pg.locator('main.bd > :first-child[data-act=impone]').count() == 1 and 'écris simplement une ligne' not in txt(pg))
        pg.click('[data-act=impone]'); pg.wait_for_selector('#onepl'); shot(pg, f'joueur-{nm}')
        pg.fill('#onefirst_name', 'lou'); pg.click('#onepl [type=submit]'); pg.wait_for_timeout(150); check(f'370 · {nm} · nom obligatoire', J(pg, 'return !window.__IMPROWS') and pg.input_value('#onefirst_name') == 'lou')
        pg.fill('#onelast_name', 'inventé'); pg.fill('#onephone', '12'); pg.click('#onepl [type=submit]'); pg.wait_for_timeout(150); check(f'370 · {nm} · téléphone faux refusé', J(pg, 'return !window.__IMPROWS'))
        pg.fill('#onephone', '0600000000'); pg.fill('#oneemail', 'Parent@Exemple.invalid'); pg.fill('#onebirth_date', '2018-03-12'); pg.click('#onepl [type=submit]'); pg.wait_for_timeout(400)
        x = (J(pg, 'return window.__IMPROWS') or [{}])[0]; check(f'370 · {nm} · ajouté en une fois', x.get('first_name') == 'Lou' and x.get('action') == 'create' and x.get('email') == 'parent@exemple.invalid' and x.get('phone') == '06 00 00 00 00' and x.get('birth_date') == '2018-03-12' and J(pg, "return S.view.type") == 'team')
    pg = openp(b, SIZES[0][0], "window.__MATCH=()=>[{idx:0,player_id:'p-tom',label:'Tom Dupont',kind:'certain',team_name:'U9',same_team:true}]; "); J(pg, "ACTIONS.import(null,{id:'t-u9'}); ACTIONS.impone()")
    pg.fill('#onefirst_name', 'Tom'); pg.fill('#onelast_name', 'Dupont'); pg.click('#onepl [type=submit]'); pg.wait_for_selector('.dupc'); shot(pg, 'doublon-tel')
    check('370 · une fiche qui existe : on demande avant, rien n’est créé', J(pg, 'return !window.__IMPROWS') and 'Relier à Tom Dupont' in txt(pg))
    pg.click('[data-act=impback]'); pg.wait_for_selector('#onepl'); check('370 · « Revenir au formulaire » garde la saisie', pg.input_value('#onelast_name') == 'Dupont')
    J(pg, "window.__RPCERR={match_players:'panne'}"); pg.click('#onepl [type=submit]'); pg.wait_for_timeout(300); check('370 · recherche de doublons en panne : rien n’est créé', J(pg, 'return !window.__IMPROWS') and pg.locator('#onepl').count() == 1)
    # ---------- n° 371 : ordre des coachs ----------
    pg = openp(b, SIZES[2][0], """const D=window.__FAKE; const mk=(id,u,f,l,a,r)=>{D.profiles.push({id:u,first_name:f,last_name:l}); D.memberships.push({id,club_id:'c-1',user_id:u,role:'coach',team_id:'t-u11',status:'active',assistant:a,referent:r,created_at:new Date().toISOString()});};
      mk('z1','u-z1','Zoé','Aide',true,false); mk('z2','u-z2','Bob','Aide',true,false); mk('z3','u-z3','Ada','Chef',false,false); await refresh(); """)
    o = J(pg, "S.names={...S.names,'u-z1':'Zoé Aide','u-z2':'Bob Aide','u-z3':'Ada Chef'}; return c.coachIdsOf('t-u11')"); check('371 · coachs, puis assistants, par ordre alphabétique', o[-2:] == ['u-z2', 'u-z1'] and o[0] == 'u-z3')
    J(pg, """const n={kind:'membre',role:'coach',team_id:'t-u11'}; S.roster=S.roster.filter(x=>x.role!=='coach').concat([{...n,user_id:'u-z1',first_name:'Zoé',last_name:'Aide',assistant:true},{...n,user_id:'u-z2',first_name:'Bob',last_name:'Aide',assistant:true},{...n,user_id:'u-z3',first_name:'Ada',last_name:'Chef'}]); const e=await import('/js/equipe.js'); window.__T=e.teamRoster('t-u11');""")
    t = J(pg, 'return window.__T'); check('371 · même ordre dans l’Effectif', 0 < t.index('Ada Chef') < t.index('Bob Aide') < t.index('Zoé Aide'))
    # ---------- n° 372 : pièces jointes ----------
    IMG = "const cv=document.createElement('canvas'); cv.width=1600; cv.height=900; const cx=cv.getContext('2d'); cx.fillStyle='#2F5BFF'; cx.fillRect(0,0,1600,900); cx.fillStyle='#FFC93C'; cx.fillRect(500,250,600,400); const png=await new Promise(ok=>cv.toBlob(ok,'image/png'));"
    for size, nm in SIZES:
        pg = openp(b, size); g = J(pg, "return (S.groups[0]||{}).id")
        J(pg, IMG + """window.__IMGURL=cv.toDataURL('image/jpeg'); const m=await import('/js/messages.js'); await m.openGroup(S.groups[0].id);
          S.msgatt=[new File([png],'affiche du tournoi.png',{type:'image/png'}),new File(['x'],'reglement.pdf',{type:'application/pdf'}),new File(['x'],'photo.heic',{type:'image/heic'})]; render(true);"""); pg.wait_for_timeout(300)
        check(f'372 · {nm} · avant l’envoi : miniature et cartes, avec « Retirer »', pg.locator('.attone').count() == 3 and pg.locator('.attone img').count() == 1 and pg.locator('.attone .fext').all_inner_texts() == ['PDF', 'IMG']); shot(pg, f'avant-{nm}')
        J(pg, "window.__CALLS.length=0"); pg.click('#msgf [type=submit]'); pg.wait_for_timeout(700)
        up = [c for c in J(pg, 'return window.__CALLS') if c[0] == 'upload']; check(f'372 · {nm} · 3 fichiers et une seule miniature envoyés', len(up) == 4 and sum(c[2].endswith('-mini.jpg') for c in up) == 1 and all(c[2].startswith(g + '/') for c in up))
        f = J(pg, 'return S.msgs[S.msgs.length-1].files'); check(f'372 · {nm} · la miniature et ses dimensions sont gardées', f[0]['w'] == 640 and f[0]['h'] == 360 and 'thumb' in f[0] and 'thumb' not in f[1] and 'thumb' not in f[2])
        pg.wait_for_selector('.fimg img', state='attached'); check(f'372 · {nm} · dans le message : image, PDF et HEIC en cartes', pg.locator('.bub .fimg').count() == 1 and pg.locator('.bub .file .fext').all_inner_texts()[-2:] == ['PDF', 'IMG'])
        J(pg, "document.querySelectorAll('.fimg img').forEach(i=>{i.src=window.__IMGURL})"); pg.wait_for_timeout(150); shot(pg, f'messages-{nm}')
        check(f'372 · {nm} · rien ne dépasse', J(pg, "return document.documentElement.scrollWidth <= innerWidth"))
    # anciennes images : miniature jusqu'à 3 Mo ; image cassée ou introuvable : la carte ; hors écran : pas chargée
    pg = openp(b, SIZES[0][0]); J(pg, """const m=await import('/js/messages.js'); await m.openGroup(S.groups[0].id); const mk=(i,n,s)=>({id:900+i,group_id:S.groups[0].id,user_id:S.me.id,body:'📎 '+n,created_at:new Date().toISOString(),files:[{path:'g/'+n,name:n,size:s,type:'image/jpeg'}]});
      window.__CALLS.length=0; S.msgs=[mk(1,'haut.jpg',9e5),...Array.from({length:30},(_,i)=>({...mk(10+i,'x',1),files:[],body:'texte'})),mk(2,'lourde.jpg',8e6),mk(3,'petite.jpg',9e5)]; render(); scrollTo(0,document.body.scrollHeight);"""); pg.wait_for_timeout(600)
    check('372 · ancienne image lourde : la carte ; petite : miniature ; hors écran : pas chargée', J(pg, "const q=(n)=>document.querySelector('[data-name=\"'+n+'\"]'); return q('lourde.jpg').className==='file' && !!q('petite.jpg').querySelector('img') && !q('haut.jpg').querySelector('img')"))
    pg.evaluate("document.querySelector('.fimg img').dispatchEvent(new Event('error'))") if pg.locator('.fimg img').count() else None
    check('372 · image illisible : elle devient une carte', J(pg, "return document.querySelector('[data-name=\"petite.jpg\"]').className==='file'"))
    # ---------- rôle à traiter dans le bloc bleu ----------
    pg = openp(b, SIZES[0][0]); c = J(pg, "S.view={type:'espace'}; render(true); let q=[...document.querySelectorAll('.hd .casq [data-act=casq]')].find(x=>x.getAttribute('aria-selected')!=='true'); if(!q) return null; q.classList.add('todo-hl'); const s=getComputedStyle(q); return [s.color,s.backgroundColor]"); print('rôle à traiter :', c)
    check('rôle à traiter : texte foncé sur jaune pâle', c == ['rgb(138, 90, 0)', 'rgb(255, 241, 209)'])
    r = J(pg, "const l=await import('/js/legal.js'), cf=await import('/config.js'); return [l.LEGAL.version, cf.VERSION, (await (await fetch('/version.json')).json()).version]")
    check('« Vos données » 1.36 ou plus ; mêmes numéros de version', float(r[0]) >= 1.36 and r[1] == r[2])
    b.close()
for n, ok in results: print('OK    ' if ok else 'ÉCHEC ', n)
for e in errors[:8]: print('ERREUR', e[:300])
print(f"{sum(ok for _, ok in results)}/{len(results)} réussis, {len(errors)} erreur(s) de page"); sys.exit(0 if all(ok for _, ok in results) and not errors else 1)
