#!/usr/bin/env python3
"""mypocketclub · tests ciblés de la bêta 1.9.10 : n° 315 (reste), espace admin sur téléphone avec un texte agrandi (vidéo de Gaël du 1er décembre).
Rien ne doit sortir de son cadre à 320, 340 et 384 px de large, thème sombre (la carte de chaleur d'Usage défile exprès sur le côté).
Usage : python3 tests/maj_1_9_10.py"""
import http.server, os, threading, functools, json
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); FAKE=open(ROOT+'/tests/faux_supabase.js').read()
http.server.SimpleHTTPRequestHandler.log_message=lambda *a:None
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8773),functools.partial(http.server.SimpleHTTPRequestHandler,directory=ROOT))
threading.Thread(target=srv.serve_forever,daemon=True).start()
results=[]
JS="""(()=>{const out=[];document.querySelectorAll('#app *').forEach(e=>{const p=e.parentElement;if(!p)return;const r=e.getBoundingClientRect(),q=p.getBoundingClientRect();
 if(r.width&&(r.right>q.right+1||r.right>innerWidth+1)&&getComputedStyle(p).overflow==='visible')out.push(e.tagName.toLowerCase()+'.'+[...e.classList].join('.')+' dans '+p.tagName.toLowerCase()+'.'+[...p.classList].join('.')+' +'+Math.round(r.right-Math.min(q.right,innerWidth))+' «'+(e.textContent||'').trim().slice(0,28)+'»')});
 document.querySelectorAll('#app textarea').forEach(t=>{if(t.scrollHeight>t.clientHeight+2)out.push('textarea trop basse '+t.clientHeight+'/'+t.scrollHeight)});
 return [...new Set(out)].slice(0,25)})()"""
with sync_playwright() as p:
    b=p.chromium.launch()
    for W in (320,340,384):
        ctx=b.new_context(viewport={'width':W,'height':800},color_scheme='dark',is_mobile=True,has_touch=True,locale='fr-FR')
        ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**',lambda r:r.fulfill(status=200,content_type='application/javascript',body=FAKE))
        ctx.route('https://fonts.**',lambda r:r.abort())
        pg=ctx.new_page(); pg.add_init_script("navigator.serviceWorker&&(navigator.serviceWorker.register=()=>Promise.resolve());window.__OBCLOSED=true")
        pg.goto('http://127.0.0.1:8773/index.html'); pg.wait_for_selector('.tb',timeout=8000)
        for tab in ['home','clubs','couts','todo','tools']:
            pg.evaluate(f"(async()=>{{const {{S,render}}=await import('/js/core.js'); S.isAdmin=true;S.adminAcct=true;S.clubId=null;S.view=null;S.stack=[];S.admTab='{tab}';render();}})()"); pg.wait_for_timeout(1200)
            bad=pg.evaluate(JS)
            results.append((f'{W} px · onglet {tab} : rien ne déborde' + (' (' + '; '.join(bad[:3]) + ')' if bad else ''), not bad))
        ctx.close()
    b.close()
srv.shutdown()

VER=open(os.path.join(ROOT,'version.json')).read().split('"')[3]
results.append(('version.json lisible', VER.startswith('bêta 1.')))
for n,ok in results: print(('  ok    · ' if ok else '  ÉCHEC · ')+n)
print(f"\n   {sum(ok for _,ok in results)} réussis sur {len(results)} tests ciblés 1.9.10")
import sys; sys.exit(0 if all(ok for _,ok in results) else 1)
