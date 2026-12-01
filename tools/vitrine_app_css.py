#!/usr/bin/env python3
"""mypocketclub · bêta 1.11.0 : fabrique vitrine-app.css à partir de vitrine.css, limité à .vitin (vitrine dans les onglets
Club et Équipe de l'application), pour que le style de la vitrine ne touche pas au reste de l'application.
Usage : python3 tools/vitrine_app_css.py   (à relancer après chaque changement de vitrine.css)"""
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(ROOT, 'vitrine.css'), encoding='utf-8').read()
src = re.sub(r'/\*.*?\*/', '', src, flags=re.S)
SKIP = re.compile(r'^(\.vload|\.vhd|\.vtop|\.vhero|\.vid|\.vblason|\.vh1|\.vlead|\.vbtns|\.vnums?|\.vft|\.vmodal|\.vform|\.vedbar|\.preview|\.vmpc|\.wm|\.ts|\.embed|\.wrap|a$|button$)')
def pre(sel):
    out = []
    for s in sel.split(','):
        s = s.strip()
        if not s: continue
        if s == ':root': continue  # les couleurs viennent du thème de l'application
        if s == 'body': out.append('.vitin'); continue
        if s == '*': out.append('.vitin *'); continue
        if SKIP.match(s): continue
        out.append('.vitin ' + s)
    return ','.join(out)
def walk(css):
    res, i = [], 0
    while i < len(css):
        j = css.find('{', i)
        if j < 0: break
        head = css[i:j].strip()
        if head.startswith('@'):
            depth, k = 1, j + 1
            while depth and k < len(css):
                depth += {'{': 1, '}': -1}.get(css[k], 0); k += 1
            inner = css[j + 1:k - 1]
            if head.startswith('@media'):
                got = walk(inner)
                if got.strip(): res.append(f'{head}{{{got}}}')
            i = k; continue
        k = css.find('}', j)
        body = css[j + 1:k]
        sel = pre(head)
        if sel: res.append(f'{sel}{{{body}}}')
        i = k + 1
    return '\n'.join(res)
out = '/* fabriqué par tools/vitrine_app_css.py à partir de vitrine.css : ne pas modifier à la main */\n' + walk(src)
# dans l'application : la vitrine prend les couleurs du thème (clair ou sombre) de l'application
out += '''
.vitin{background:transparent;color:var(--pc-texte-ecran);font-family:inherit;--pc-encre:var(--pc-texte-ecran);--pc-doux:var(--pc-texte-doux);--pc-fond:transparent;--pc-pale:var(--pc-bleu-pale);--titre:var(--pc-titre);--texte:inherit;--club:var(--pc-action);--club-txt:#FFFFFF;--pad:0px;display:flex;flex-direction:column;gap:28px;margin-top:8px}
.vitin .carte{border:1px solid var(--pc-trait);box-shadow:none}
.vitin .h2{font-size:24px;margin-bottom:12px}
.vitin .pill{margin-left:0}
.vitin .blk{margin:0}
/* membres connectés : pas de formulaire d'essai ni « Écrire au club » (ils ont les messages de l'application) */
.vitin [data-a="form"],.vitin .rejoindre{display:none}
.vitin .tlink{cursor:pointer}
.vitin .stand .stft a{color:var(--pc-action)}
/* fonds clairs de la vitrine : couleurs du thème de l'application (clair ou sombre) */
.vitin .gym .map{background:var(--pc-bleu-pale);color:var(--pc-action)}
.vitin .pill.ko{background:var(--pc-trait);color:var(--pc-texte-ecran)}
'''
open(os.path.join(ROOT, 'vitrine-app.css'), 'w', encoding='utf-8').write(out)
print('vitrine-app.css :', len(out), 'caractères')
