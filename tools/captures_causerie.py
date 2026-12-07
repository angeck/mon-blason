#!/usr/bin/env python3
"""mypocketclub · bêta 1.18.2 : refait les captures de la présentation (vrai-site/causerie.html) et l'image d'accueil.html.

Le code de l'application tourne en local avec le faux client des tests (tests/faux_supabase.js) : club fictif, aucune donnée réelle,
sans pastille TEST. Chaque écran est joué comme dans la présentation (un clic, une capture) et le doigt jaune est posé
là où le vrai bouton se trouve (data-taps : fractions de la largeur et de la hauteur de la capture).
Usage : python3 tools/captures_causerie.py [identifiant d'écran ...]   (sans argument : tous ceux qui sont définis)
        écrans : pres, guide, bureau (trésorerie et comptes, bêta 2.8.1), accueil
Écrit les images dans /tmp/causerie_shots, remplace celles de causerie.html (écran « pres », « guide ») et img/accueil/.
"""
import http.server, os, sys, io, re, base64, threading, functools, json
from playwright.sync_api import sync_playwright
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FAKE = open(os.path.join(ROOT, 'tests', 'faux_supabase.js')).read()
CAUS = os.path.join(ROOT, 'vrai-site', 'causerie.html')
OUT = '/tmp/causerie_shots'; os.makedirs(OUT, exist_ok=True)
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8791), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()

PC = {'width': 1200, 'height': 750}     # image 1200 × 750
TEL = {'width': 390, 'height': 822}     # image 600 × 1265 (échelle 600 / 390)
HIDE = "html.site-test body::after{display:none!important} .pill-test,.testpill{display:none!important}"

VOLLEY = """(async()=>{const D=window.__FAKE; window.__ISADM=false; window.__ADMACCT=false; const c=D.clubs.find(x=>x.id==='c-1'); Object.assign(c,{name:'VB Les Peupliers',city:'Les Peupliers',sport:'Volley-ball',color1:'#0E6BA8',color2:'#FFC93C',crest_bg:null,logo:null});
  c.federation='FFVolley'; c.affiliation='0912345'; D.club_gyms=[{id:'gy1',club_id:'c-1',name:'Gymnase des Peupliers',address:'3 rue des Peupliers',position:0,created_at:new Date().toISOString()}]; window.__CPRES=true;
  const crest="data:image/svg+xml;utf8,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 140"><path d="M8 8h104v72c0 22-26 40-52 52C34 120 8 102 8 80z" fill="#0B7A6B"/><path d="M20 20h80v58c0 14-20 28-40 36-20-8-40-22-40-36z" fill="none" stroke="#FFC93C" stroke-width="3"/><text x="60" y="76" font-family="Arial" font-weight="800" font-size="30" fill="#FFC93C" text-anchor="middle">VBP</text></svg>'); c.logo=crest; c.crest_bg=null;
  const extra=['Léa Durand','Hugo Petit','Inès Roux','Noah Simon','Jade Blanc','Tom Faure','Lola Morel','Max Girard','Eva Lopez']; extra.forEach((n,i)=>{const [f,l]=n.split(' '); D.players.push({id:'px'+i,club_id:'c-1',team_id:['t-u9','t-u11','t-u15','t-u13'][i%4],first_name:f,last_name:l,birth_date:null,consents:{},deleted_at:null,created_at:new Date().toISOString()});});
  D.events.forEach(e=>{ if(e.location) e.location=String(e.location).replace('Testville','Peupliers'); });
  const pr=D.profiles.find(x=>x.id==='u-pres'); if(pr){pr.first_name='Nathalie';pr.last_name='Bernard';pr.full_name='Nathalie Bernard';}
  const eq={'t-u9':['4x4 mixte','M9'],'t-u11':['M11 mixte','M11'],'t-u15':['M15 M','M15'],'t-u13':['M13 F','M13']}; D.teams.forEach(t=>{ if(eq[t.id]){ t.name=eq[t.id][0]; t.category=eq[t.id][1]; } });
})()"""

def newpage(b, size, scale):
    ctx = b.new_context(viewport=size, device_scale_factor=scale, locale='fr-FR')
    ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', lambda r: r.fulfill(status=200, content_type='application/javascript', body=FAKE))
    ctx.route('https://fonts.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/css', body=''))
    ctx.route('https://fonts.gstatic.com/**', lambda r: r.abort())
    pg = ctx.new_page()
    pg.add_init_script("navigator.serviceWorker && (navigator.serviceWorker.register = () => Promise.resolve()); try{localStorage.setItem('pc_theme','clair')}catch(e){}")
    pg.goto('http://127.0.0.1:8791/index.html'); pg.wait_for_selector('.tb', timeout=8000)
    pg.add_style_tag(content=HIDE)
    return pg

def prep(pg, role='president', volley=True, hidden=True):
    pg.evaluate(VOLLEY) if volley else None
    pg.evaluate("""async([role,hidden])=>{const c=await import('/js/core.js'); const {S}=c; const D=window.__FAKE; const u=S.session.user;
      u.user_metadata={...(u.user_metadata||{}), onboarding: hidden?{hidden:true}:{}, theme:'clair'};
      const m1=D.memberships.find(m=>m.id==='m1'); m1.fonction='Trésorier';
      if(role==='president') D.memberships.push({id:'m10',club_id:'c-1',user_id:'u-me',role:'president',status:'active'});
      S.obShow=null; await c.refresh();}""", [role, hidden])
    pg.wait_for_timeout(700)

def tap_of(pg, loc, size):
    bb = loc.bounding_box()
    return [round((bb['x'] + bb['width'] / 2) / size['width'], 4), round((bb['y'] + bb['height'] / 2) / size['height'], 4)]

def shot(pg, name):
    pg.wait_for_timeout(450)
    png = pg.screenshot()
    im = Image.open(io.BytesIO(png)).convert('RGB')
    path = os.path.join(OUT, name + '.webp'); im.save(path, 'WEBP', quality=80, method=6)
    return path

def ecran_pres(b):
    """Samedi · le président : ordinateur en grand (3 captures), téléphone en petit (1 capture)."""
    pg = newpage(b, PC, 1); prep(pg)
    pg.click('.tb [data-act=casq][data-v=president]'); pg.wait_for_timeout(700)
    files, taps = [shot(pg, 'pres-1')], []
    tile = pg.locator('main.bd button, main.bd [data-act]', has_text='Demandes à valider').first
    taps.append(tap_of(pg, tile, PC)); tile.click(); pg.wait_for_timeout(600)
    files.append(shot(pg, 'pres-2'))
    ok = pg.locator('main.bd button.main, main.bd button', has_text='Valider').first
    taps.append(tap_of(pg, ok, PC)); ok.click(); pg.wait_for_timeout(300)
    files.append(shot(pg, 'pres-3')); taps.append(None)
    pg.context.close()
    pt = newpage(b, TEL, 600 / 390); prep(pt)
    pt.evaluate("(async()=>{const {S,render}=await import('/js/core.js'); S.casq='president'; S.ptab='ensemble'; S.view={type:'espace'}; render();})()"); pt.wait_for_timeout(700)
    files.append(shot(pt, 'pres-4')); pt.context.close()
    return files, [taps, [None]]

# bêta 2.8.1 : écran « dimanche · la trésorerie » avec les comptes du club (chantier claude/80) : des comptes et des lignes inventés
COMPTES = """(async()=>{const D=window.__FAKE;
  D.club_accounts=[{id:'acc1',club_id:'c-1',name:'Compte courant',kind:'banque',opening:4210,opening_day:'2026-07-01',is_default:true,position:0},{id:'acc2',club_id:'c-1',name:'Caisse',kind:'caisse',opening:120,opening_day:'2026-07-01',is_default:false,position:1},{id:'acc3',club_id:'c-1',name:'Livret',kind:'livret',opening:6000,opening_day:'2026-07-01',is_default:false,position:2}];
  const L=[['2026-11-28','acc1',-96,'Matériel','12 ballons taille 5',null,'r'],['2026-11-21','acc1',-412,'Arbitrage','Arbitres du week-end',null,'r'],['2026-11-14','acc1',1200,'Subventions','Subvention de la mairie','École de volley',null],['2026-10-20','acc1',2500,'Subventions','Subvention du département','École de volley',null],['2026-10-02','acc1',800,'Sponsors et dons','Garage des Peupliers',null,null],['2026-11-29','acc2',412,'Buvette et événements','Recette du loto',null,null],
    ['2026-11-08','acc2',-64,'Buvette et événements','Courses de la buvette',null,null],['2026-11-08','acc2',238,'Buvette et événements','Recette de la buvette',null,null],['2026-10-30','acc1',-890,'Déplacements','Car du tournoi de Toussaint',null,'r'],
    ['2026-10-12','acc1',-38.5,'Frais bancaires','Frais de tenue de compte',null,null],['2026-09-20','acc1',-1240,'Matériel','Maillots de la saison',null,'r'],['2026-09-05','acc1',650,'Sponsors et dons','Boulangerie du centre',null,null]];
  D.club_ledger=L.map(([day,a,amount,category,label,action,rc],i)=>({id:'cl'+i,club_id:'c-1',account_id:a,day,amount,category,label,action,receipt_path:rc?'c-1/r'+i+'.jpg':null,created_at:day+'T10:00:00Z'}));
  D.club_budget=[['Cotisations',9800],['Subventions',2500],['Sponsors et dons',1500],['Buvette et événements',900],['Déplacements',2200],['Arbitrage',1800],['Licences et fédération',4200],['Heures des coachs',2600],['Matériel',2100],['Frais bancaires',90]].map(([category,amount])=>({club_id:'c-1',fy_start:'2026-07-01',category,amount}));
  window.__CPTW=true;
})()"""

TILLEULS = """(async()=>{const D=window.__FAKE; const c=D.clubs.find(x=>x.id==='c-1'); Object.assign(c,{name:'US Les Tilleuls',city:'Les Tilleuls',sport:'Basket-ball',color1:'#C9102E',color2:'#FFC93C',crest_bg:null,logo:null});
  const t9=D.teams.find(t=>t.id==='t-u9'), t11=D.teams.find(t=>t.id==='t-u11'); if(t9) Object.assign(t9,{name:'U11',category:'U11'}); if(t11) Object.assign(t11,{name:'U9',category:'U9'}); window.__ISADM=false; window.__ADMACCT=false;
})()"""

def ecran_bureau(b):
    """Dimanche · la trésorerie (bêta 2.8.1 : cotisations et comptes du club dans le même écran, Gaël 7 décembre) :
    téléphone, US Les Tilleuls : Aperçu › Cotisations › Comptes › « + Dépense » › Bilan."""
    pg = newpage(b, TEL, 600 / 390); pg.evaluate(COMPTES); prep(pg, role='tresorier', volley=False); pg.evaluate(TILLEULS)
    pg.evaluate("(async()=>{const c=await import('/js/core.js'); const {S}=c; S.casq='f:Trésorier'; S.view={type:'espace'}; await c.refresh();})()"); pg.wait_for_timeout(1400)
    files, taps = [shot(pg, 'bureau-1')], []
    for key in ('cotis', 'comptes'):
        t = pg.locator(f'[data-act=ftab][data-v={key}]:visible').first
        taps.append(tap_of(pg, t, TEL)); t.click(); pg.wait_for_timeout(1300)
        files.append(shot(pg, 'bureau-%d' % (len(files) + 1)))
    dep = pg.locator('[data-act=cptform][data-v=dep]:visible').first
    taps.append(tap_of(pg, dep, TEL)); dep.click(); pg.wait_for_timeout(600)
    pg.fill('#cl3', '96'); pg.select_option('#cl2', 'Matériel'); pg.fill('#cl4', '12 ballons taille 5')
    pg.evaluate("()=>{const i=document.querySelector('#cl6'); if(!i) return; const s=document.createElement('span'); s.style.cssText='display:inline-flex;align-items:center;gap:8px;font-size:13px'; s.innerHTML='<span style=\"border:1px solid #888;border-radius:4px;padding:2px 8px;background:#efefef\">Choisir un fichier</span>Aucun fichier choisi'; i.replaceWith(s);}")
    pg.locator('#cl3').scroll_into_view_if_needed(); pg.evaluate("scrollBy(0,-140)")
    files.append(shot(pg, 'bureau-4'))
    bil = pg.locator('[data-act=cptview][data-v=bilan]:visible').first
    taps.append(tap_of(pg, bil, TEL))                     # le doigt sur « Bilan », tel qu'il est sur la capture 4
    pg.evaluate("scrollTo(0,0)"); pg.wait_for_timeout(300); bil.click(); pg.wait_for_timeout(1000)
    files.append(shot(pg, 'bureau-5')); taps.append(None)
    pg.context.close()
    return files, taps

def rebuild_shots(slide, files, taps):
    """Remplace toutes les images de l'écran `slide` (leur nombre peut changer) et ses data-taps."""
    s = open(CAUS, encoding='utf8').read()
    a = s.index(f'data-id="{slide}"'); a = s.rfind('<section', 0, a); z = s.index('</section>', a)
    blk = s[a:z]
    i = blk.index('<div class="shots"'); j = blk.index('<div class="finger"></div>', i)
    imgs = ''.join('<img class="sh%s" src="data:image/webp;base64,%s" alt="">' % (' on' if k == 0 else '', base64.b64encode(open(f, 'rb').read()).decode()) for k, f in enumerate(files))
    head = "<div class=\"shots\" data-taps='%s'>" % json.dumps(taps, separators=(', ', ': '))
    blk = blk[:i] + head + imgs + blk[j:]
    open(CAUS, 'w', encoding='utf8').write(s[:a] + blk + s[z:])

BASKET = """(async()=>{const D=window.__FAKE; const c=D.clubs.find(x=>x.id==='c-1'); Object.assign(c,{name:'US Les Tilleuls',city:'Les Tilleuls',sport:'Basket-ball',color1:'#C9102E',color2:'#FFC93C',crest_bg:null,logo:null}); D.events.forEach(e=>{ if(e.location) e.location=String(e.location).replace('Testville','Tilleuls'); });
  const t9=D.teams.find(t=>t.id==='t-u9'), t11=D.teams.find(t=>t.id==='t-u11'); Object.assign(t9,{name:'U11',category:'U11'}); Object.assign(t11,{name:'U9',category:'U9'});
  D.memberships=D.memberships.filter(m=>!['m1','m3','m9'].includes(m.id)); D.player_parents=[]; window.__ISADM=false; window.__ADMACCT=false;
})()"""

def ecran_guide(b):
    """Pour bien démarrer · « Me montrer » : le panneau, la rubrique Coach, la fiche, puis trois étapes sur l'écran réel."""
    pg = newpage(b, TEL, 600 / 390); pg.evaluate(BASKET)
    pg.evaluate("""async()=>{const c=await import('/js/core.js'); const {S}=c; const u=S.session.user; u.user_metadata={...(u.user_metadata||{}),onboarding:{done:['K1']},theme:'clair'};
      S.obPanel='open'; delete S.obOpen; await c.refresh();}"""); pg.wait_for_timeout(1500)
    files, taps = [shot(pg, 'guide-1')], []
    head = pg.locator('.obrh', has_text='Coach').first
    taps.append(tap_of(pg, head, TEL)); head.click(); pg.wait_for_timeout(500)
    files.append(shot(pg, 'guide-2'))
    line = pg.locator('.obrb button, .obrb [data-act]', has_text='Faire l’appel').first
    taps.append(tap_of(pg, line, TEL)); line.click(); pg.wait_for_timeout(900)
    btn = pg.locator('[data-act=obshow]').first
    files.append(shot(pg, 'guide-3'))                      # haut de la fiche ; le bouton est plus bas (doigt hors cadre, comme avant)
    taps.append(tap_of(pg, btn, TEL)); btn.scroll_into_view_if_needed(); btn.click(); pg.wait_for_timeout(1800)
    for _ in range(4):                                     # jusqu'à « Faire l'appel » en jaune dans l'espace du coach
        if 'appel' in (pg.locator('.ob-hl').first.inner_text() or '').lower(): break
        pg.locator('.ob-hl').first.click(); pg.wait_for_timeout(1800)
    files.append(shot(pg, 'guide-4'))
    for k in (5, 6):
        hl = pg.locator('.ob-hl').first
        taps.append(tap_of(pg, hl, TEL)); hl.click(); pg.wait_for_timeout(1800)
        files.append(shot(pg, f'guide-{k}'))
    taps.append(None); pg.context.close()
    return files, [taps]

def image_accueil(b):
    """img/accueil/president-ordinateur.webp (1200 × 750) : l'espace du président sur ordinateur, menu actuel (Effectif, Réglages, Vitrine, Journal)."""
    pg = newpage(b, {'width': 1200, 'height': 750}, 1); prep(pg)
    pg.click('.tb [data-act=casq][data-v=president]'); pg.wait_for_timeout(900)
    pg.wait_for_timeout(300)
    out = os.path.join(ROOT, 'img', 'accueil', 'president-ordinateur.webp')
    Image.open(io.BytesIO(pg.screenshot())).convert('RGB').save(out, 'WEBP', quality=82, method=6)
    pg.context.close(); return out

def patch_causerie(slide, files, taps_list, only=None):
    """Remplace, dans l'écran `slide`, les images dont le rang est dans `only` (ou toutes) et met à jour data-taps."""
    s = open(CAUS, encoding='utf8').read()
    a = s.index(f'data-id="{slide}"'); a = s.rfind('<section', 0, a); z = s.index('</section>', a)
    blk = s[a:z]
    imgs = list(re.finditer(r'(<img class="sh[^"]*" src=")(data:image/[a-z]+;base64,)([A-Za-z0-9+/=]+)(")', blk))
    assert len(imgs) == len(files), (slide, len(imgs), len(files))
    for m, f in reversed(list(zip(imgs, files))):
        if f is None: continue
        enc = base64.b64encode(open(f, 'rb').read()).decode()
        blk = blk[:m.start()] + m.group(1) + 'data:image/webp;base64,' + enc + m.group(4) + blk[m.end():]
    tp = list(re.finditer(r"data-taps='([^']*)'", blk))
    for m, t in reversed(list(zip(tp, taps_list))):
        if t is None: continue
        blk = blk[:m.start(1)] + json.dumps(t, separators=(', ', ': ')) + blk[m.end(1):]
    open(CAUS, 'w', encoding='utf8').write(s[:a] + blk + s[z:])

if __name__ == '__main__':
    want = sys.argv[1:] or ['pres']
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--lang=fr-FR'], env={**os.environ, 'LANG': 'fr_FR.UTF-8', 'LANGUAGE': 'fr'})   # bêta 2.8.0 : champs du navigateur en français (dates, « Choisir un fichier »)
        if 'pres' in want:
            files, taps = ecran_pres(b); print('pres', files, taps)
            patch_causerie('pres', files, taps)
        if 'guide' in want:
            files, taps = ecran_guide(b); print('guide', files, taps)
            patch_causerie('guide', files, taps)
        if 'bureau' in want:
            files, taps = ecran_bureau(b); print('bureau', files, taps)
            rebuild_shots('bureau', files, taps)
        if 'accueil' in want:
            print('accueil', image_accueil(b))
        b.close()
