#!/usr/bin/env python3
"""mypocketclub · bêta 2.2.0 (chantier claude/76, lot 4) : refait la liste des vidéos de tuto.html, rangée en quatre groupes,
avec la durée et les chapitres lus dans videos/chapitres.json (écrit par tools/fabriquer_videos.py).
Seul ce qui est entre <!-- VIDEOS --> et <!-- /VIDEOS --> est remplacé.
Usage : python3 tools/tuto_page.py   (à relancer après tools/fabriquer_videos.py)"""
import json, os, re, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGE = os.path.join(ROOT, 'tuto.html')
CH = json.load(open(os.path.join(ROOT, 'videos', 'chapitres.json')))

# groupe : (id, titre, phrase, [(ancre, fichier, pour qui, titre, résumé)])
GROUPES = [
    ('tous', 'Pour tout le monde', 'Une minute pour voir ce que fait mypocketclub.', [
        ('decouverte', 'tuto-decouverte', 'Pour tout le monde', 'mypocketclub en 1 minute', 'Les familles répondent, le coach fait l’appel, le bureau suit le club, et le club a sa vitrine avec son classement.')]),
    ('familles', 'Familles, joueurs et supporteurs', 'Répondre, remplir sa fiche, suivre son équipe et le club.', [
        ('famille', 'tuto-famille', 'Pour les parents', 'La partie famille', 'Dire si ton enfant vient, remplir sa fiche, suivre l’équipe et son classement, voir les résultats et les matchs de tout le club.'),
        ('joueur', 'tuto-joueur', 'Pour les joueurs', 'La partie joueur', 'Dire si tu viens, remplir ta fiche, suivre ton équipe et parler avec elle avant le match.'),
        ('supporteur', 'tuto-supporteur', 'Pour les supporteurs', 'La partie supporteur', 'Suivre les équipes que tu aimes, voir tous les matchs du club, les résultats et les nouvelles.')]),
    ('coachs', 'Coachs', 'De l’entraînement au match, tout depuis le téléphone.', [
        ('coach', 'tuto-coach', 'Pour les coachs', 'La partie coach', 'Créer l’entraînement, choisir les exercices, faire l’appel, montrer une tactique, remplir les fiches et prévenir tout le monde.')]),
    ('bureau', 'Président et bureau', 'Une vidéo par fonction : chacun regarde la sienne.', [
        ('president', 'tuto-president', 'Pour le président et le vice-président', 'La partie président', 'Voir tout le club sur une page, importer les équipes et les joueurs, donner les fonctions du bureau et mettre la vitrine en ligne.'),
        ('tresorier', 'tuto-tresorier', 'Pour la trésorerie', 'La partie trésorier', 'Fixer les tarifs, noter un versement et faire l’attestation, relancer les cotisations, valider les heures des coachs.'),
        ('secretariat', 'tuto-secretariat', 'Pour le secrétariat et les licences', 'La partie secrétariat', 'Valider les nouveaux membres, importer la liste des joueurs, tenir les licences et les certificats à jour.'),
        ('dt', 'tuto-dt', 'Pour le directeur technique', 'La partie directeur technique', 'Voir où en sont les équipes, nommer les coachs, valider les exercices du club, gérer les ententes.'),
        ('gestionnaire', 'tuto-gestionnaire', 'Pour le gestionnaire de l’appli', 'La partie gestionnaire de l’appli', 'Créer les événements du club, publier une annonce, faire vivre la vitrine, retrouver les membres. Aussi pour la communication et les événements.')]),
]

e = lambda s: html.escape(s, quote=True)
def duree(s):
    s = round(s); m, r = divmod(s, 60)
    return f'{r} s' if not m else f'{m} min' if not r else f'{m} min {r:02d}'
def mmss(t):
    t = int(t); return f'{t // 60}:{t % 60:02d}'

def article(a, f, pour, titre, resume):
    c = CH[f]
    lis = '\n'.join(f'        <li><button type="button" data-t="{max(0.1, round(x["t"] + 0.1, 1))}"><time>{mmss(x["t"])}</time><span>{e(x["titre"])}</span></button></li>' for x in c['chapitres'])
    return f'''  <article id="{a}" class="wrap vid">
    <video controls playsinline preload="metadata" poster="videos/{f}.jpg" width="1080" height="1920" aria-label="Vidéo : {e(titre)}">
      <source src="videos/{f}.mp4" type="video/mp4">
    </video>
    <div class="stack">
      <div class="meta"><span class="pill j">{e(pour)}</span><span class="pill p">{duree(c["duree"])}</span><span class="pill p">Sans son</span></div>
      <h2>{e(titre)}</h2>
      <p class="lead">{e(resume)}</p>
      <ol class="chap" aria-label="Chapitres">
{lis}
      </ol>
      <p class="note">Club, enfants et chiffres inventés.</p>
    </div>
  </article>'''

def groupe(i, g):
    gid, titre, phrase, vids = g
    chips = '' if len(vids) < 2 else '\n    <div class="btns">' + ''.join(f'<a class="btn c s" href="#{a}">{e(t.replace("La partie ", "").replace("mypocketclub ", "").capitalize())}</a>' for a, _, _, t, _ in vids) + '</div>'
    head = f'''  <div class="wrap ghead stack">
    <span class="pill p">{i + 1} / {len(GROUPES)}</span>
    <h2>{e(titre)}</h2>
    <p class="lead">{e(phrase)}</p>{chips}
  </div>'''
    return f'<section id="{gid}" class="grp{" band" if i % 2 == 0 else ""}">\n{head}\n' + '\n'.join(article(*v) for v in vids) + '\n</section>'

bloc = '<!-- VIDEOS -->\n<!-- Fabriqué par tools/tuto_page.py à partir de videos/chapitres.json : ne pas modifier à la main. -->\n' + '\n\n'.join(groupe(i, g) for i, g in enumerate(GROUPES)) + '\n<!-- /VIDEOS -->'
s = open(PAGE).read()
s = re.sub(r'<!-- VIDEOS -->.*?<!-- /VIDEOS -->', lambda m: bloc, s, flags=re.S)
open(PAGE, 'w').write(s)
print('tuto.html :', sum(len(g[3]) for g in GROUPES), 'vidéos en', len(GROUPES), 'groupes')
