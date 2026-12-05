#!/usr/bin/env python3
"""mypocketclub · bêta 1.18.0 (chantier claude/76, lot 2) : fabrique les tutos en vidéo, dessinés en code (tools/video/).

Pour chaque vidéo de tools/video/videos.js : la scène (tools/video/scene.html) est photographiée image par image
(30 images par seconde, 1080 × 1920), ffmpeg assemble le film, puis la fin commune à toutes les vidéos est ajoutée
(tools/video/fin-commune.mp4 : « Tout ton club dans ta poche » ; bêta 2.2.0 : tirée de l'ancienne vidéo du coach avant qu'elle soit redessinée). Sans son. Club et noms inventés.
Sorties : videos/<nom>.mp4, videos/<nom>.jpg (affiche) et videos/chapitres.json (début de chaque chapitre, pour tuto.html).
Usage : python3 tools/fabriquer_videos.py [nom…]   (sans nom : toutes les vidéos)"""
import http.server, os, sys, json, shutil, subprocess, tempfile, threading, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'videos'); FPS = 30
FIN = os.path.join(ROOT, 'tools', 'video', 'fin-commune.mp4')   # bêta 2.2.0 : la fin commune, à part (22 s)
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8791), functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
ff = lambda *a: subprocess.run(['ffmpeg', '-v', 'error', '-y', *a], check=True)
CHAP = os.path.join(OUT, 'chapitres.json')
chapitres = json.load(open(CHAP)) if os.path.exists(CHAP) else {}

with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={'width': 540, 'height': 960}, device_scale_factor=2)
    pg.goto('http://127.0.0.1:8791/tools/video/scene.html'); pg.wait_for_timeout(300)
    noms = sys.argv[1:] or pg.evaluate('Object.keys(VIDEOS)')
    for nom in noms:
        pg.goto(f'http://127.0.0.1:8791/tools/video/scene.html?v={nom}'); pg.wait_for_timeout(400)
        pg.evaluate('document.fonts.ready')
        V = json.loads(pg.evaluate('JSON.stringify(window.VID)')); n = round(V['total'] * FPS)
        tmp = tempfile.mkdtemp(prefix='mpc-video-')
        for i in range(n):
            pg.evaluate('(t)=>window.seek(t)', i / FPS)
            pg.screenshot(path=os.path.join(tmp, f'{i:05d}.jpg'), type='jpeg', quality=92)
            if i == 2 * FPS: shutil.copy(os.path.join(tmp, f'{i:05d}.jpg'), os.path.join(tmp, 'affiche.jpg'))
        corps = os.path.join(tmp, 'corps.mp4'); fin = os.path.join(tmp, 'fin.mp4')
        ff('-framerate', str(FPS), '-i', os.path.join(tmp, '%05d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium', corps)
        ff('-i', FIN, '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-r', str(FPS), fin)
        # fondu de 0,4 s entre le film et la fin commune
        ff('-i', corps, '-i', fin, '-filter_complex', f"[0:v][1:v]xfade=transition=fade:duration=0.4:offset={V['total'] - 0.4},format=yuv420p[v]", '-map', '[v]',
           '-c:v', 'libx264', '-crf', '21', '-preset', 'slow', '-movflags', '+faststart', '-r', str(FPS), os.path.join(OUT, nom + '.mp4'))
        ff('-i', os.path.join(tmp, 'affiche.jpg'), '-q:v', '4', os.path.join(OUT, nom + '.jpg'))
        chapitres[nom] = {'chapitres': V['chapitres'] + [{'t': round(V['total'] - 0.4, 1), 'titre': 'Tout ce que fait mypocketclub'}]}
        d = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', os.path.join(OUT, nom + '.mp4')], capture_output=True, text=True).stdout)
        chapitres[nom]['duree'] = round(d, 1)
        shutil.rmtree(tmp)
        print(nom, f'{d:.1f} s', os.path.getsize(os.path.join(OUT, nom + '.mp4')) // 1024, 'Ko')
    b.close()
srv.shutdown()
json.dump(chapitres, open(CHAP, 'w'), ensure_ascii=False, indent=1)
