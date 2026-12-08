// mypocketclub · bêta 2.9.8 · n° 356 (Gaël, 8 décembre 2026, 9 h 19 à 9 h 46 ; Marina, de Lardy : « tu n'as pas une APK à installer ? ») :
//   grand bouton « Installer l'application » sur l'écran d'ouverture de mypocketclub.fr, dans un navigateur, avant la connexion
//   (pas sur l'Accueil après connexion, pas sur les vitrines). APK abandonnée (« Donc oublions l'apk »).
//   · Android avec Chrome (et ordinateur Chrome ou Edge) : notre bouton ouvre la fenêtre « Installer » du navigateur : deux touchers.
//   · iPhone dans Safari : les trois gestes de Safari, avec un dessin. iPhone dans un autre navigateur : « Ouvre cette page dans Safari ».
//   · Navigateur intégré de Facebook, Instagram ou Messenger : « Ouvre cette page dans Chrome » (Safari sur iPhone).
//   · Autre navigateur : les gestes de l'appareil, comme dans le guide. Ordinateur sans installation en un clic : rien (pas de bruit).
import { BRAND } from '../config.js';
import { S, esc, hooks, render, ACTIONS, toast } from './core.js';
import { icon } from './ui.js';
import { isIOS, standalone } from './notif.js';
import { device, installPrompt, justInstalled, runInstall, INSTALL, steps } from './v48.js';

const ua = () => navigator.userAgent || '';
export const inApp = () => /FBAN|FBAV|FB_IAB|FBIOS|Instagram|Messenger/i.test(ua());
export const iosSafari = () => isIOS() && /Safari/i.test(ua()) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\//i.test(ua()) && !inApp();
const app = () => esc(BRAND.name);
// ce que le bouton fera sur cet appareil : 'prompt' (fenêtre du navigateur), 'ios' (gestes de Safari), 'safari' (ouvrir dans Safari),
// 'inapp' (sortir de Facebook…), 'steps' (gestes du guide), null (rien à proposer)
export function installMode() {
  if (standalone()) return null;
  if (inApp()) return 'inapp';
  if (installPrompt()) return 'prompt';
  if (isIOS()) return iosSafari() ? 'ios' : 'safari';
  const d = device();
  return d === 'ordi' ? null : 'steps';
}

const IOS_STEPS = () => [
  `Touche <b>Partager</b> <span class="wipic" aria-hidden="true">${icon('iosshare', 18)}</span> en bas de l’écran (le carré avec une flèche vers le haut).`,
  `Fais défiler et touche <b>« Sur l’écran d’accueil »</b> <span class="wipic" aria-hidden="true">${icon('plus', 16)}</span>.`,
  `Touche <b>« Ajouter »</b>, en haut à droite : l’icône ${app()} arrive sur ton écran d’accueil.`,
];
// petit dessin : la barre du bas de Safari, le bouton Partager entouré
const IOS_DRAW = `<svg class="widraw" viewBox="0 0 280 64" role="img" aria-label="Bas de l’écran de Safari : le bouton Partager est au milieu">
  <rect x="2" y="8" width="276" height="54" rx="14" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="2"/>
  <g stroke="currentColor" stroke-opacity=".45" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M34 35l-7-7 7-7"/><path d="M80 21l7 7-7 7"/><path d="M190 22h16v16h-16z"/><path d="M236 25h14v14h-14z M240 21h14v14"/></g>
  <circle cx="140" cy="35" r="20" fill="var(--pc-jaune)" fill-opacity=".35" stroke="var(--pc-jaune)" stroke-width="3"/>
  <g stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M140 24v14M134 29l6-6 6 6"/><path d="M133 34v10h14V34"/></g>
</svg>`;

hooks.installBlock = () => {
  const m = installMode();
  if (!m && !justInstalled()) return '';
  if (justInstalled()) return `<div class="winstall card"><b>${icon('check', 20)} C’est installé</b><p class="note">Ouvre ${app()} depuis sa nouvelle icône, sur ton écran d’accueil.</p></div>`;
  const open = S.winst === true;
  let more = '';
  if (open) {
    if (m === 'ios') more = IOS_DRAW + steps(IOS_STEPS());
    else if (m === 'safari') more = `<p class="note">Sur iPhone, seul <b>Safari</b> sait installer ${app()}. Ouvre <b>mypocketclub.fr</b> dans Safari, puis touche ce bouton.</p><button class="btn small ghost" data-act="wicopy">Copier le lien</button>`;
    else if (m === 'inapp') more = `<p class="note">Tu es dans Facebook, Instagram ou Messenger : ils ne savent pas installer d’application. Touche <b>⋯</b> (en haut à droite), puis <b>« Ouvrir dans ${isIOS() ? 'Safari' : 'Chrome'} »</b> (ou « Ouvrir dans le navigateur »), puis reviens sur ce bouton.</p><button class="btn small ghost" data-act="wicopy">Copier le lien</button>`;
    else if (m === 'steps') more = steps(INSTALL[device()]());
  }
  const sub = m === 'prompt' && device() === 'ordi' ? `Un clic : ce bouton, puis « Installer ». ${app()} s’ouvre dans sa propre fenêtre, avec une icône sur ton ordinateur.`
    : m === 'prompt' ? 'Deux touchers : ce bouton, puis « Installer ». Une icône arrive sur ton écran d’accueil, sans magasin d’applications.'
    : 'Une icône sur ton écran d’accueil, sans magasin d’applications. Il faut le faire une fois sur chaque téléphone.';
  return `<div class="winstall card"><button class="btn main wibtn" data-act="webinstall" aria-expanded="${m === 'prompt' ? 'false' : open}">${icon('down', 22)}Installer l’application</button>
  <p class="note">${sub}</p>${more}</div>`;
};

ACTIONS.webinstall = async () => {
  const m = installMode();
  if (m === 'prompt') { await runInstall(); S.winst = false; render(true); return; }
  S.winst = !(S.winst === true); render(true);
};
ACTIONS.wicopy = async () => {
  const url = location.origin + location.pathname; // l'adresse de la page (mypocketclub.fr, ou le site de test)
  try { await navigator.clipboard.writeText(url); toast('Lien copié : colle-le dans ' + (isIOS() ? 'Safari.' : 'Chrome.')); }
  catch { toast('Copie impossible : écris mypocketclub.fr dans ' + (isIOS() ? 'Safari.' : 'Chrome.')); }
};
