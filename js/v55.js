// mypocketclub · alpha 5.5.0 · onboarding « Pour bien démarrer » et FAQ (document claude/16-onboarding-fiches.md, piste B,
// décisions de Gaël du 12 novembre 2026). Une fiche sert deux fois : ligne de l'encart et question de la FAQ (Mon compte › Aide).
// Progression gardée dans les métadonnées du compte (clé « onboarding », comme le thème) : même liste sur tous les appareils.
// N° 164 : justificatif d'adhésion pour un comité d'entreprise (PDF délivré par le président ou la trésorerie).
// 5.8.0 (n° 208) : « Me montrer » suit toutes les étapes de la fiche, sur le bon rôle ; menu des rôles pour le président ; FAQ par profil.
import { BRAND } from '../config.js';
import {
  S, sb, esc, hooks, run, toast, render, ACTIONS, active, isBoard, isPresident, isVP, hasArea, coachOf, coachTeams, toValidate, playersOfTeam,
  myFonctions, isMajor, myKids, mySelf, teamName, pl, pname, download, plural, casquettes, isCoachCasq, isActive, fullCoach, refOnly, moduleOn, G, club, fiche, sportEx } from './core.js';
import { header, icon } from './ui.js';
// bêta 2.9.24 · n° 385 : l'aide suit le sport du club (classement, sets, gestes, fédération) ; sans club, un texte pour tous les sports
const CL = (avec, sans = '') => (moduleOn('classement') ? avec : sans), EX = (k, texte) => { const v = club() && sportEx(k); return v ? texte(v) : ''; };
import { V310_VIEWS } from './v310.js';
import { N, standalone } from './notif.js';
import { Pdf } from './pdfmin.js';
import { SHOTS } from './faq_shots.js'; // 5.7.0 · n° 206 : captures de la FAQ (fabriquées par tools/captures_faq.py)

// ---------- progression (métadonnées du compte) ----------
const meta = () => S.session?.user?.user_metadata?.onboarding || {};
function saveMeta(o) {
  const u = S.session?.user; if (!u) return;
  const v = { ...meta(), ...o };
  u.user_metadata = { ...(u.user_metadata || {}), onboarding: v };
  sb.auth.updateUser({ data: { onboarding: v } }).catch(() => {});
}
const doneSet = () => new Set(meta().done || []);

// ---------- contexte ----------
const roles = () => active();
const has = (r) => roles().some((m) => m.role === r);
const onlySupporter = () => roles().length > 0 && roles().every((m) => m.role === 'supporteur');
const realRole = () => roles().some((m) => m.role !== 'supporteur');
const adult = () => !mySelf().length || mySelf().every((p) => isMajor(p));
const fns = () => myFonctions();
const fnHas = (...l) => fns().some((f) => l.includes(f));
const coachTids = () => coachTeams();
const myEventIds = () => new Set(S.events.filter((e) => e.created_by === S.me.id).map((e) => e.id));

// ---------- sélecteurs de « Me montrer » ----------
// 5.8.0 · n° 208 e : l'onglet du bas seulement (le raccourci « Agenda » de l'Accueil a le même data-act)
const TAB = (i) => `.tb > nav [data-act=tab][data-i="${i}"]`;
const ACC = '[data-act=account]';
const FTAB = (...v) => v.map((x) => `[data-act=ftab][data-v="${x}"]`).join(', ');
const PTAB = (v) => `[data-act=ptab][data-v="${v}"]`;
// 5.15.2 · n° 249 : sur tablette et ordinateur, les onglets de l'équipe sont dans le bandeau de gauche (n° 246)
const TS = (t) => `.hd [data-act=tsgo][data-tab="${t}"], .tb .rsub [data-act=tsgo][data-tab="${t}"]`;
// bêta 1.18.0 : dans la page d'une équipe seulement (la même carte existe sur l'Accueil)
const INTEAM = (q) => `body:has([data-act=tsgo][aria-current=page]) ${q}`;
const HUB = '[data-act=tsopen]';
// bêta 2.8.0 : onglet « Comptes » ; sans compte créé, la fiche entoure le formulaire du premier compte
const CPT = (q) => () => (document.querySelector('[data-cpt=vide]') ? (innerWidth >= 600 ? '[data-cpt=vide] form' : '[data-cpt=vide] section') : q); // téléphone : le premier compte se crée sur tablette ou ordinateur // coach de plusieurs équipes : la liste des équipes
// 5.8.0 · n° 208 g : le rôle de la fiche (Trésorier, Secrétaire…), pas le premier de la liste
const RK = {
  any: () => true, coach: isCoachCasq, pres: (k) => k === 'president', tres: (k) => /^f:Trésorier/.test(k), sec: (k) => /^f:Secrétaire/.test(k),
  seclic: (k) => /^f:Secrétaire/.test(k) || k === 'f:Correspondant licences', ren: (k) => k === 'f:Correspondant rencontres', dt: (k) => k === 'f:Directeur technique',
  bur: (k) => k.startsWith('f:'),
  moi: (k) => k === 'moi', enf: (k) => k === 'enfants', fam: (k) => k === 'moi' || k === 'enfants', gest: (k) => k === 'f:Gestionnaire de l\'appli', presdt: (k) => k === 'president' || k === 'f:Vice-président' || k === 'f:Directeur technique' || k === 'f:Gestionnaire de l\'appli', // bêta 1.17.0 : rôles Mon profil et Mes enfants (bêta 1.11.0)
  vp: (k) => k === 'f:Vice-président', vit: (k) => k === 'f:Responsable vitrine', com: (k) => k === 'f:Chargé de communication', evt: (k) => k === 'f:Responsable événements',
};
const keyOf = (w) => casquettes().find((x) => w(x.k))?.k;
// téléphone : les quatre carrés, puis le rôle dans la rangée « Mes rôles » (si un autre rôle s'est ouvert) ; ordinateur : le rôle à gauche
const ROLE = (w) => () => { const k = keyOf(w); if (!k) return null; const q = `[data-act=casq][data-v="${k}"]`; return `[data-act=espace], .tb nav.roles ${q}, .hd .casq ${q}[aria-selected=false]`; };

// ---------- les fiches (textes du document 16) ----------
// show : [sélecteur, n° de l'étape de « Comment faire », options] ; options « z » = une zone (« Y aller » ne la touche pas),
// « + » = sur le même écran que la ligne d'avant (on avance au toucher). auto : coche automatique ; faq : FAQ seulement.
// role : le rôle dont la fiche a besoin pour « Me montrer ». 5.8.0 · n° 208 h : « Me montrer » suit toutes les étapes.
export const FICHES = {
  T1: { q: 'Comment installer mypocketclub sur mon téléphone ?', line: () => (/Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'Installer l’appli sur ton téléphone · 1 min' : 'Mettre l’appli sur ton téléphone'),
    why: 'L’appli s’ouvre depuis une icône, comme les autres, et peut te prévenir des rendez-vous. Sur iPhone, c’est obligatoire pour recevoir les notifications.',
    steps: ['Le plus simple : ouvre mypocketclub.fr sans être connecté et touche le grand bouton « Installer l’application » (Android avec Chrome : puis « Installer »).' /* bêta 2.9.8 · n° 356 */, 'iPhone (Safari) : Partager, puis « Sur l’écran d’accueil », puis « Ajouter ».', 'Android (Chrome) : menu ⋮, puis « Installer l’application ».', 'Samsung Internet : menu ≡, « Ajouter la page à », « Écran d’accueil ».', 'Ordinateur : icône d’installation dans la barre d’adresse.'],
    extra: '<button class="btn main" data-act="guide">Ouvrir le guide pas à pas</button>', auto: () => standalone() },
  T2: { q: 'Comment recevoir les notifications ?', line: () => (N.state === 'ios-install' ? 'Activer les notifications (installe d’abord l’appli)' : 'Activer les notifications'),
    why: 'Être prévenu d’un nouveau rendez-vous, d’un message, d’une demande à valider, d’un changement ou d’une annonce, même appli fermée. Une notification ouvre l’écran concerné. Une seule fois par appareil, pour tous tes clubs.',
    steps: ['Touche la silhouette en haut à droite (Mon compte).', 'Descends jusqu’à « Notifications ».', 'Touche « Activer les notifications ».', 'Dans la fenêtre du téléphone, touche « Autoriser ». Si elles sont bloquées : réglages du téléphone ou du navigateur, puis Notifications, puis mypocketclub.'],
    extra: () => (N.state === 'off' ? '<button class="btn main" data-act="pushon">Activer maintenant</button>' : ''),
    show: [[ACC, 0], ['[data-anchor=push]', 1, 'z'], ['main.bd [data-act=pushon]', 2, '+']], auto: () => N.state === 'on' },
  T3: { q: 'Comment dire si je viens ?', line: 'Répondre à un rendez-vous', who: () => realRole(),
    why: 'Le coach sait qui vient ; ta réponse remplit l’appel.',
    steps: ['Sur l’Accueil, la carte jaune « À répondre » ; sinon l’onglet Agenda (la pastille compte les réponses à donner).', 'Touche « Je viens » ou « Je ne viens pas » (pour un enfant : « Léo vient » ; pour un événement : « Je participe »).', 'Tu peux changer ta réponse en touchant l’autre bouton.'],
    show: [[TAB(1), 0], ['.pair', 1, 'zs', 'Je viens']], auto: () => S.resp.some((r) => r.user_id === S.me.id) },
  T4: { q: 'Comment lire et écrire dans un groupe ?', line: 'Lire le groupe de ton équipe', who: () => !onlySupporter(),
    why: 'Échanger avec l’équipe et le coach sans donner son numéro. Un mineur n’est jamais dans un groupe libre avec un adulte sans son parent ; « Signaler » sur un message gênant.',
    steps: ['Onglet Messages (la pastille compte les messages non lus).', 'Touche le groupe.', 'Écris en bas et envoie.'], show: [[TAB(2), 0], ['[data-act=group]', 1, '', 'Groupe de l’équipe'], ['#msgf', 2, 'zs', 'Écrire un message']], visit: (v) => v?.type === 'group' },
  T5: { q: 'Comment changer de club ou en rejoindre un autre ?', faq: true,
    why: 'Un même compte peut être dans plusieurs clubs.',
    steps: ['Rejoindre : la loupe en haut (« Chercher un club »), le nom du club, sa ville ou son code postal, puis « Chercher ».', 'Touche le club, puis « Rejoindre ce club », et choisis ton profil (supporteur : accès immédiat).', 'Changer : le bouton aux deux flèches, à côté du nom du club en haut de l’écran (il n’apparaît qu’avec plusieurs clubs) ; ou Mon compte › « Mes clubs et profils ».'] },
  K1: { q: 'Comment compléter mon profil ?', line: 'Compléter ton profil',
    why: 'Ton pseudo s’affiche dans les groupes ; ton téléphone est visible de l’encadrement et des familles concernées.',
    steps: ['Mon compte (silhouette en haut à droite).', '« Mon profil » : prénom, nom, pseudo, téléphone (l’e-mail ne se change pas ici).', '« Enregistrer mon profil ».'],
    show: [[ACC, 0], ['#proff', 1, 'z'], ['#proff [type=submit]', 2, '+']], auto: () => !!S.me.phone },
  K2: { q: 'Comment demander un autre rôle ?', faq: true,
    why: 'Joueur, parent, coach ou membre du bureau dans une autre équipe du club : chaque rôle est validé par le club.',
    steps: ['Mon compte, bouton « Demander un autre rôle ».', '« Pour qui ? » : Moi (Supporteur, Joueur, Coach, Membre du bureau), un de tes enfants (l’équipe s’ajoute à sa fiche, une seule fiche) ou « Nouvel enfant » (prénom, nom, équipe).', '« Envoyer la demande ». Supporteur : immédiat. Joueur et parent : le coach, le bureau ou le président. Coach : le président, le directeur technique ou le secrétariat. Bureau : le président.'] },
  K3: { q: 'Comment passer en thème sombre ?', faq: true, why: 'Pour lire le soir ou économiser la batterie.', steps: ['Mon compte › « Apparence » : « Comme mon téléphone », « Clair » ou « Sombre ». Le choix est gardé dans ton compte.'] },
  K4: { q: 'Où sont mes accords ?', faq: true, why: 'Droit à l’image et e-mails d’information : tu les changes quand tu veux.', steps: ['Mon compte › « Mes accords ». Pour un enfant, le droit à l’image est sur sa fiche. Les e-mails nécessaires (convocations, sécurité) partent toujours.'] },
  K5: { q: 'Comment devenir bénévole ?', line: 'Devenir bénévole', who: () => adult() && (has('parent') || has('joueur') || has('supporteur')),
    why: 'Le club compte sur ses membres pour la table de marque, l’arbitrage, la buvette. Tu choisis tes missions.',
    steps: ['Touche la silhouette en haut à droite (Mon compte).', 'Descends jusqu’au cadre « Bénévolat ».', 'Coche « Je participe au bénévolat du club ».', 'Ensuite, les missions (table de marque, buvette…) apparaissent sur les rendez-vous et sur l’Accueil : touche « Je prends » sur celles qui te vont.', 'Supporteur : possible seulement si ton club l’a ouvert aux supporteurs. Le bénévolat est réservé aux adultes.'],
    show: [[ACC, 0], ['[data-anchor=benevolat]', 1, 'z'], ['[data-anchor=benevolat] label.check', 2, 'z+']], auto: () => S.me.volunteer === true || S.me.supporter_volunteer === true },
  K6: { q: 'Comment quitter un club ?', faq: true, why: 'Ton compte reste ; tu n’as plus accès à ce club.', steps: ['Mon compte › « Quitter [club] », puis « Confirmer ».'] },
  K7: { q: 'Mon téléphone est perdu, ou je veux changer mon mot de passe', faq: true, why: 'Pour protéger ton compte.', steps: ['Mon compte › « Sécurité » : « Me déconnecter de tous les appareils » (deux touches), la liste des appareils connus, « Changer mon mot de passe ».'] },
  K8: { q: 'Comment récupérer ou supprimer mes données ?', faq: true, why: 'Tes données t’appartiennent.', steps: ['Mon compte › « Mes données » : « Télécharger mes données » (un fichier).', '« Supprimer mon compte » (deux touches) : tu es retiré tout de suite des clubs ; 30 jours pour annuler en te reconnectant.'] },
  // bêta 1.6.1 · n° 285 : tout document s'ouvre dans le lecteur de l'appli (plus de nouvelle fenêtre)
  K10: { q: 'Comment ouvrir, télécharger ou imprimer un document ?', faq: true, why: 'Convocation, attestation, statistiques, pièce jointe : le document s’ouvre dans l’appli, sans la quitter.',
    steps: ['Touche le document : il s’ouvre dans un lecteur, par-dessus l’écran.', '« Télécharger » le garde sur ton appareil ; « Imprimer / PDF » l’imprime ou l’enregistre en PDF.', '« Fermer » te ramène où tu étais.', 'Une pièce jointe qui n’est pas une image (un PDF, par exemple) se télécharge directement.'] },
  // bêta 1.6.1 · n° 78 (bêta 1.6.0) : l'équipe en entente vue et gérée dans les deux clubs
  E1: { q: 'Mon équipe joue en entente avec un autre club', faq: true, who: () => !onlySupporter(), why: 'Une équipe en entente réunit des joueurs de deux clubs. Elle se voit dans les deux.',
    steps: ['L’équipe porte l’étiquette « Entente » avec le nom de l’autre club, dans les deux clubs.', 'Ses rendez-vous sont les mêmes des deux côtés : tu réponds comme d’habitude, depuis ton club.', 'Les joueurs de l’autre club s’affichent en « Prénom N. ». Les groupes de messages, les sondages et les cotisations restent propres à chaque club.', 'Les rendez-vous de l’équipe peuvent avoir lieu dans les gymnases des deux clubs : le coach les choisit dans « Lieu », rangés par club. Sur la vitrine du club porteur, le gymnase du partenaire apparaît avec son adresse.', 'Coach, directeur technique ou président : l’entente se demande dans la page de l’équipe, onglet « Réglages », « Équipe en entente » ; l’autre club la confirme dans l’onglet « Ententes » de son directeur technique.'] },
  R1: { q: 'À quoi sert « Mes rôles » ?', line: 'Ouvrir ton espace (« Mes rôles »)', who: () => has('coach') || has('bureau') || has('president'),
    why: 'Les onglets du bas servent à consulter ; « Mes rôles » sert à agir : appel, séances, demandes, fonctions, réglages. Les pastilles jaunes sur « Mes rôles » comptent ce qui attend dans tes rôles.',
    steps: ['Touche les quatre carrés « Mes rôles » en haut de l’écran (sur ordinateur : le bloc « Mes rôles » à gauche).', 'Avec plusieurs rôles, une rangée « Mes rôles » apparaît dans le bloc bleu : touche le rôle voulu.', 'En bas de l’espace d’un rôle, tu peux choisir de l’ouvrir directement.'],
    role: RK.any, show: [[ROLE(RK.any), 0], ['.hd .casq, .tb nav.roles', 1, 'z+']], visit: (v) => v?.type === 'espace' },
  R2: { q: 'Que veulent dire les pastilles jaunes ?', faq: true, why: 'Elles comptent ce qui t’attend.', steps: ['Sur un onglet : ce qui te concerne toi (Agenda : réponses à donner ; Messages : non lus).', 'Sur « Mes rôles » et sur chaque rôle : demandes à valider, exercices, heures à vérifier.', 'Touche la pastille : elle t’amène à ce qui l’a fait apparaître, encadré de jaune.', 'Une fois vu, la pastille s’enlève, même sans rien faire ; seule une nouveauté la fait revenir. Ce qui reste à faire garde sa place (« À répondre », « Demandes à valider »).'] },
  R4: { q: 'Comment choisir ce que les membres voient de moi ?', line: 'Choisir ce que les membres voient de toi', who: () => has('bureau') || has('president'),
    why: 'Ta fonction fait de toi un contact du club : tu choisis si ton téléphone ou ton e-mail est affiché.',
    steps: ['Mon compte, cadre « Mes coordonnées de contact ».', 'Coche ton téléphone, ton e-mail, les deux ou rien.', '« Confirmer mon choix ».'],
    show: [[ACC, 0], ['#contactf', 1, 'z'], ['#contactf [type=submit]', 2, '+']], auto: () => !!S.cstate?.confirmed },
  J1: { q: 'Que montre l’onglet Équipe ?', line: 'Voir la page de ton équipe', who: () => has('joueur') || has('parent'), get why() { return `La page de l’équipe : le prochain rendez-vous avec ta réponse, les entraînements, le calendrier des matchs, ${CL('le classement, ')}les résultats, les gymnases et la cotisation. Les noms des joueurs n’y sont pas : ta fiche est dans « Mon profil » ou « Mes enfants ».`; }, steps: ['Onglet Équipe.', 'Avec plusieurs équipes (les tiennes, celles de tes enfants, celles que tu suis), des boutons en haut pour passer de l’une à l’autre.', 'Un match à l’extérieur est dans le calendrier, sans son lieu : le lieu est sur le rendez-vous, dans l’Agenda.'], show: [[TAB(3), 0]], visit: (v, t) => !v && t === 3 },
  J2: { q: 'Comment vérifier ma fiche ?', line: 'Vérifier ta fiche', who: () => has('joueur'), why: 'Le club doit pouvoir te joindre en cas d’urgence.',
    // bêta 1.17.0 (audit 21c, 2.8) : la fiche est dans le rôle « Mon profil » depuis la bêta 1.11.0
    steps: ['« Mes rôles » › « Mon profil ». Si tu n’as pas d’autre rôle, c’est le bouton jaune « Joueur », en haut.', 'Contact d’urgence, licence et cotisation (ce que le club a noté).', '« Enregistrer » si tu changes quelque chose.'],
    show: [[ROLE(RK.moi), 0], ['#plf', 1, 'z', 'Contact d’urgence, licence, cotisation'], ['#plf [type=submit]', 2, '+s', 'Enregistrer']] },
  P1: { q: 'Où est la fiche de mon enfant ?', line: () => `Vérifier la fiche de ${myKids()[0]?.first_name || 'ton enfant'}`, who: () => has('parent'),
    why: 'Le club doit pouvoir te joindre et savoir ce que tu autorises.',
    // bêta 1.17.0 (audit claude/21c, 2.8) : la fiche est dans le rôle « Mes enfants » depuis la bêta 1.11.0 (plus dans l'onglet Équipe)
    steps: ['« Mes rôles » › « Mes enfants ». Si tu n’as pas d’autre rôle, c’est le bouton jaune « Joueur », en haut.', 'Avec plusieurs enfants, touche son prénom en haut de la page.', 'Vérifie le contact d’urgence et les autorisations : droit à l’image, rentre seul, soins d’urgence, covoiturage.', '« Enregistrer ». Le refus d’un parent pour l’image l’emporte.'],
    show: [[ROLE(RK.enf), 0], ['#plf', 2, 'z', 'Contact d’urgence et autorisations'], ['#plf [type=submit]', 3, '+s', 'Enregistrer']] },
  P2: { q: 'Licence, cotisation et attestation de mon enfant', faq: true, who: () => has('parent'), why: 'Savoir ce qui est dû et réglé.', steps: ['Fiche de l’enfant, cadre « Licence et cotisation » : état de la licence, ce qui est dû, réglé, reste.', 'Attestation pour un comité d’entreprise : dans le même cadre, « Demander une attestation » (après un premier versement noté par le club). Quand elle est prête, « Télécharger le PDF ».'] },
  P3: { q: 'J’ai plusieurs enfants, ou l’autre parent veut répondre', faq: true, who: () => has('parent'), why: 'Chacun répond pour lui.', steps: ['Une réponse par personne de la famille. La réponse d’un enfant vaut pour ses deux parents.'] },
  P4: { q: 'On me demande mon enfant en renfort', faq: true, who: () => has('parent') || has('joueur'), why: 'Une autre équipe du club a besoin de lui.', steps: ['Une carte apparaît sur l’Accueil : « Accepter » ou « Refuser ». Un « non » de la famille l’emporte.', 'L’enfant garde son équipe et ne voit que les rendez-vous où le coach l’invite.'] },
  S1: { q: 'Comment suivre une équipe ?', line: 'Suivre une équipe', who: () => has('supporteur'), why: 'Voir ses matchs dans ton agenda.',
    // bêta 1.17.0 (audit 21c, 2.8) : l'onglet Club est la vitrine du club depuis la bêta 1.11.0
    steps: ['Onglet Club : la vitrine du club, avec ses équipes.', 'Touche l’équipe : elle s’ouvre dans l’onglet Équipe.', '« Suivre cette équipe » (« Ne plus suivre » pour arrêter).'],
    show: [[TAB(4), 0], ['.vitin a.tlink', 1, '', 'Une équipe du club'], ['[data-act=follow]', 2, 's', 'Suivre cette équipe']], auto: () => S.follows.length > 0 },
  S2: { q: 'Où voir les rendez-vous du club ?', line: 'Voir l’agenda du club', who: () => has('supporteur'), why: 'Les rendez-vous ouverts à tous, ceux des équipes suivies, et les matchs de tout le club pour venir supporter. Pas de réponse à donner.', steps: ['Onglet Agenda : « Mon agenda » montre les rendez-vous du club et ceux des équipes que tu suis.', '« Le club » montre les matchs, plateaux et tournois de toutes les équipes.'], show: [[TAB(1), 0]], visit: (v, t) => !v && t === 1 },
  S3: { q: 'Où lire les annonces ?', line: 'Lire les annonces', who: () => has('supporteur'), why: 'Les nouvelles du club.', steps: ['Onglet Messages, section « Annonces » (et sur l’Accueil).'], show: [[TAB(2), 0]] },
  C1: { q: 'Comment valider joueurs et parents ?', line: 'Valider les joueurs et les parents', who: () => has('coach'), why: 'Tant que tu n’as pas validé, la famille ne voit rien de l’équipe.',
    steps: ['« Mes rôles » › Coach (avec plusieurs équipes, touche l’équipe).', 'Onglet « Effectif » : cadre « Demandes à valider ».', 'Pour un parent, choisis la fiche de l’enfant si on te la demande.', '« Valider » ou « Refuser ».'],
    role: RK.coach, show: [[ROLE(RK.coach), 0], [HUB, 0], [TS('effectif'), 1], ['[data-act=mok]', 3, 'zs', 'Valider']],
    auto: () => S.members.some((m) => m.status === 'active' && m.role !== 'coach' && coachTids().includes(m.team_id)) && !toValidate().some((m) => coachTids().includes(m.team_id)) },
  C2: { q: 'Comment ajouter mes joueurs ?', line: 'Ajouter tes joueurs', who: () => has('coach'), why: 'Les familles retrouvent leur enfant et répondent pour lui.',
    steps: ['« Mes rôles » › Coach, onglet « Effectif ».', '« Ajouter des joueurs » (équipe [équipe]).', 'Un seul joueur : « Ajouter un seul joueur » ouvre un formulaire. Plusieurs : colle une liste, choisis un fichier Excel ou prends une photo, puis « Vérifier la liste ».', 'Vérifie les lignes, puis « Valider l’import ». Une ligne qui ressemble à une fiche du club : « Relier à… », « Nouvelle personne (homonyme) » ou « Ne pas importer cette ligne ». Même numéro de licence : fusion automatique.'],
    role: RK.coach, show: [[ROLE(RK.coach), 0], [HUB, 0], [TS('effectif'), 0], ['[data-act=import]', 1], ['#imt', 2, 'z'], ['[data-act=impcheck]', 2, '+'], ['[data-act=impok]', 3, 'zs', 'Valider l’import']],
    auto: () => coachTids().some((t) => playersOfTeam(t).length > 0) },
  C3: { q: 'Comment créer les entraînements de la saison ?', line: 'Créer les entraînements', who: () => has('coach'), why: 'Une fois pour toute la saison : les familles reçoivent chaque séance.',
    steps: ['« Mes rôles » › Coach, onglet « Planifier ».', '« Nouveau rendez-vous ».', 'Type « Entraînement », « Date et heure », lieu.', 'Coche « Répéter chaque semaine (même jour, même heure) », remplis « Répéter jusqu’au », puis « Enregistrer ».'],
    role: RK.coach, show: [[ROLE(RK.coach), 0], [HUB, 0], [TS('planifier'), 0], ['main.bd [data-act=evnew]', 1], ['#ed', 2, 'z'], ['#el', 2, 'z+'], ['#evf label.check:has([data-evrep])', 3, 'z+'], ['#evf [type=submit]', 3, 'z+s', 'Enregistrer']],
    auto: () => myEventIds().size > 0 },
  C4: { q: 'Comment faire l’appel ?', line: 'Faire l’appel', who: () => has('coach'), why: 'Une séance sans appel ne compte pas dans les statistiques.',
    steps: ['« Mes rôles » › Coach : le jour J, « Faire l’appel » dans le bandeau « Aujourd’hui » (aussi en haut de l’Accueil) ; un autre jour, « Planifier » › le rendez-vous › « Faire l’appel ».', 'L’appel est déjà rempli avec les réponses : touche un joueur pour corriger.', '« Les annoncés présents sont là » si tous sont venus.', '« Terminer l’appel » : les non pointés passent absents.'],
    role: RK.coach, show: [[ROLE(RK.coach), 0], [HUB, 0], [TS('planifier'), 0], [INTEAM('main.bd .ev button.head[data-act=event]'), 0, '', 'Un entraînement'], ['main.bd [data-act=appel]', 0], ['.tiles9', 1, 'z', 'L’appel : Léa, Tom, Inès…'], ['[data-act=appall]', 2, 'z+s', 'Les annoncés présents sont là'], ['[data-act=appsave]', 3, 'z+s', 'Terminer l’appel']],
    auto: () => S.att.some((a) => { const e = S.events.find((x) => x.id === a.event_id); return e && (e.team_ids || []).some(coachOf); }) },
  C5: { q: 'Comment choisir un contact d’équipe ?', line: 'Choisir un contact d’équipe', who: () => has('coach'), why: 'Un adulte qui peut créer et annuler les rendez-vous de l’équipe et voir les coordonnées des familles.',
    steps: ['« Mes rôles » › Coach, onglet « Réglages » : cadre « Contact de l’équipe ».', '« Choisir un adulte ».', '« Nommer contact ».'],
    role: RK.coach, show: [[ROLE(RK.coach), 0], [HUB, 0], [TS('reglages'), 0], ['#tcu', 1, 'z', 'Choisir un adulte'], ['#tcf [type=submit]', 2, 'z+s', 'Nommer contact']], auto: () => (S.tcontacts || []).some((c) => coachOf(c.team_id)) },
  C6: { q: 'Comment préparer une séance ?', line: 'Préparer une séance', who: () => has('coach'), why: 'Arriver avec les exercices prêts.',
    steps: ['« Mes rôles » › Coach, onglet « Planifier ».', 'Ouvre l’entraînement, puis « Gérer la séance ».', 'Ajoute des exercices (depuis ton carnet du coach ou un nouveau), puis enregistre.', 'Avec d’autres coachs sur l’équipe : « Prévenir l’encadrement » leur envoie une notification quand la séance est prête (après un changement : « Prévenir : séance modifiée »).'],
    role: RK.coach, show: [[ROLE(RK.coach), 0], [HUB, 0], [TS('planifier'), 0], [INTEAM('main.bd .ev button.head[data-act=event]'), 1, '', 'Un entraînement']] },
  C10: { q: 'Comment montrer une tactique à mes joueurs ?', line: 'Créer une tactique', who: () => has('coach'), get why() { return `Montrer un placement ou une combinaison${EX('tactique', (x) => ` (${x}, par exemple)`)} sans dessiner sur une tablette, avant ou pendant le match.`; },
    // bêta 1.6.0 · n° 265 suite : consignes et micro
    get steps() { return ['« Mes rôles » › Coach, onglet « Carnet du coach », partie « Tactiques ».', '« Nouvelle tactique » : donne-lui un nom, glisse les joueurs et le ballon, ajoute des étapes.', `« Consignes » : ce que chacun doit faire${EX('consigne', (x) => ` (« ${x} »)`)}. Tape-les ou touche « Dicter les consignes » et parle.`, '« Enregistrer » : la tactique s’ouvre en lecture, prête à montrer ; « Modifier » rouvre l’éditeur. Pendant un match : ouvre le match, puis « Tactique » ; dessine en direct ou montre une tactique enregistrée.']; },
    role: RK.coach, show: [[ROLE(RK.coach), 0], [HUB, 0], [TS('preparer'), 0], ['main.bd [data-act=tacnew]', 1]] },
  C7: { q: 'Coach : relancer, renforts, aide coach, annuler', faq: true, who: () => has('coach'), why: 'Les autres gestes du coach.',
    steps: ['Relancer ceux qui n’ont pas répondu : page du rendez-vous, cadre « Relance ».', 'Renforts : onglet « Réglages » de l’équipe, cadre « Renforts », « Proposer un joueur » (catégorie juste en dessous, ou la même) ; dans un rendez-vous, « Équipe seule », « Avec tous les renforts » ou « Renforts choisis ».', 'Aide coach : onglet « Réglages », cadre « Aide coach » (joueur de 15 à 17 ans).', 'Annuler ou supprimer un rendez-vous : sa page.'] },
  // 5.13.0 : questions ajoutées (schéma animé n° 161, banque d'exercices n° 227, recommandation n° 236)
  C8: { q: 'Comment préparer le schéma animé d’un exercice avec l’IA ?', faq: true, who: () => has('coach'), why: 'Un schéma qui bouge vaut mieux qu’un long texte.',
    steps: ['Exercices › « Nouvel exercice » : écris le nom, la description (sans nom de joueur) et les tags.', '« Préparer le schéma avec l’IA » : un compteur montre les secondes (20 à 40 en général) ; reste sur la page.', 'L’éditeur s’ouvre : corrige les déplacements (voir « Comment dessiner les déplacements d’un schéma ? ») et le texte de chaque étape, « Aperçu animé », puis « Terminé » et « Enregistrer l’exercice ».', 'Dans la liste, la vignette de l’exercice montre le schéma en mouvement (au survol sur ordinateur, quand elle est à l’écran sur téléphone).'] },
  C9: { q: 'Où trouver les exercices des autres clubs ?', faq: true, who: () => has('coach'), why: 'Ne pas repartir de zéro.',
    steps: ['« Mes rôles » › Coach, onglet « Carnet du coach » (pas besoin de choisir une équipe), puis « Exercices » (tous les clubs, ton club, les tiens).', 'Filtre par catégorie, âge, durée et matériel ; les filtres se combinent.', '« Ajouter » met l’exercice dans ta séance en préparation.'] },
  // bêta 1.6.0 · n° 265 suite : la dictée au micro (exercices et tactiques)
  C11: { q: 'Comment dicter au lieu de taper ?', faq: true, who: () => has('coach'), why: 'Plus rapide au bord du terrain, téléphone en main.',
    steps: ['Le bouton « Dicter » est sous la description d’un exercice, le nom et les consignes d’une tactique.', 'Touche-le, parle (« J’écoute… »), puis touche-le encore pour arrêter. Le texte s’ajoute à ce qui est déjà écrit.', 'Relis et corrige : la dictée se trompe, surtout dans le bruit du gymnase.', 'Ne dicte jamais le nom d’un joueur : ta voix passe par la dictée de ton navigateur (Google ou Apple), qui la transforme en texte.', 'Pas de bouton « Dicter » ? Ton navigateur ne la propose pas (Firefox par exemple) : utilise le micro du clavier de ton téléphone.'] },
  // bêta 1.6.1 · n° 276 et 284 : un relevé d'heures par équipe, envoyé équipe par équipe
  C12: { q: 'Comment envoyer mes heures ?', faq: true, who: () => has('coach'), why: 'Le bureau vérifie tes heures, équipe par équipe, pour les payer ou les compter.',
    steps: ['« Mes rôles » › Coach : « Mes heures » (avec plusieurs équipes, sous « Mes équipes »). Les flèches changent de mois.', '« Ajouter mes séances du mois » : les entraînements et matchs passés de tes équipes, avec leur durée. « Ajouter une ligne » pour le reste (réunion…).', 'Cadre « Envoi au bureau, équipe par équipe » : « Envoyer », puis « Confirmer ». Une équipe envoyée ne se modifie plus ; les autres restent modifiables.', 'Refusée ? Le commentaire du bureau s’affiche : corrige, puis « Renvoyer ».'],
    role: RK.coach, show: [[ROLE(RK.coach), 0], ['main.bd [data-act=chours]', 0], ['[data-act=hfill]', 1, 'zs', 'Ajouter mes séances du mois'], ['[data-act=hsend]', 2, 'zs', 'Envoyer']] },
  // bêta 1.6.1 · n° 271, 272 et 274 : « Mouvement / Pas de mouvement », ballon « Rebond / Dribble / Shoot »
  C13: { q: 'Comment dessiner les déplacements d’un schéma ?', faq: true, who: () => has('coach'), why: 'Pour un exercice comme pour une tactique : chaque étape montre qui bouge, et comment.',
    get steps() { return ['L’étape 1 est la mise en place : glisse les joueurs et le ballon à leur place de départ.', 'Le bouton « + » ajoute une étape (copie de celle en cours). Touche un élément : une barre s’ouvre en bas de l’écran. « Mouvement » : glisse-le, une flèche part de sa place d’avant. « Pas de mouvement » : il reste où il est.', `Le ballon suit les gestes du sport de ton club${EX('gestes', (x) => ` : ${x}`)}. Dans « Aperçu animé », le ballon rapetisse à chaque rebond (vu de dessus) et grossit au sommet d’un tir ou d’un ballon haut. Touche encore le même bouton pour revenir à une passe.`, '« Retirer » enlève l’élément. « Aperçu animé » rejoue toutes les étapes.']; } },
  // bêta 1.6.1 · n° 279 et 286 : stats et PDF ; un membre du bureau ne voit que ses équipes dans l'espace coach
  C14: { q: 'Où voir les statistiques de mon équipe ?', faq: true, who: () => has('coach') || isPresident(), why: 'Présence et fiabilité des réponses, joueur par joueur, à montrer au bureau ou aux familles.',
    steps: ['« Mes rôles » › Coach, onglet « Stats » (avec plusieurs équipes, choisis l’équipe).', 'Choisis la période : « Ce mois », « 3 derniers mois » ou « Saison ».', '« Excel » ou « PDF » (au look du club, sans noms). « Tableau détaillé avec les noms (PDF) » si tu en as besoin.', 'Membre du bureau : tu ne vois ici que tes équipes. Toutes les équipes : espace Président, onglet « Équipes », « Statistiques des équipes » (président, vice-président, directeur technique).'],
    role: RK.coach, show: [[ROLE(RK.coach), 0], [HUB, 0], [TS('stats'), 0]] },
  // bêta 1.7.0 · n° 292, 295, 289 et 294 (textes proposés par Claude, à relire par Gaël)
  C15: { q: 'Comment signaler un problème pendant un rendez-vous ?', faq: true, who: () => has('coach') || isPresident() || hasArea('technique') || isVP(), why: 'Un filet déchiré, un ballon qui manque, ou le comportement d’un enfant : le bureau est prévenu sans passer par les messages.',
    steps: ['Ouvre le rendez-vous (match, entraînement, plateau, tournoi), puis « Signaler un problème ».', '« Matériel » : décris le problème (tape ou « Dicter »), puis « Envoyer ».', '« Humain » : choisis l’enfant dans la liste de l’équipe et décris les faits, sans information médicale. « Enregistrer dans les stats » le garde pour le coach, le directeur technique, le vice-président et le président ; « Envoyer » les prévient aussi.', 'Destinataires : « DT et président » ou « Président seul ». Le directeur technique envoie au président ; le président garde le signalement et décide de la suite.'] },
  C16: { q: 'Que montre la convocation de moi ?', faq: true, who: () => has('coach'), why: 'La convocation part aux clubs reçus : tu choisis ce qu’ils voient de toi.',
    steps: ['« Mon compte » › « Mon contact dans les convocations » (aussi sur ta page « Mes équipes »).', 'Coche « Téléphone », « SMS » ou « E-mail ». Tu ne veux rien partager : « Je refuse de partager mes coordonnées » ; la convocation donne alors ton nom et renvoie au correspondant des rencontres. Rien coché sans refus : ton club attend ton choix.', 'Ton choix vaut pour toutes tes convocations ; tu peux le changer à tout moment.'] },
  // bêta 1.7.2 · n° 293 et n° 78 (textes proposés par Claude, à relire par Gaël)
  // bêta 1.8.0 · n° 300 : le coach choisit une fois ce que les convocations montrent de lui (étape « Pour bien démarrer »)
  C19: { q: 'Choisir ce que les convocations montrent de moi', line: 'Choisir ce que les convocations montrent de toi', who: () => has('coach'),
    why: 'Les convocations des matchs et tournois partent aux clubs reçus avec ton nom. Tu choisis une fois pour toutes ce qu’ils voient de toi. Sans réponse, tu reçois une demande, un rappel automatique 24 h après, et ton club peut te relancer une fois par jour.',
    steps: ['« Mon compte » › « Mon contact dans les convocations ».', 'Coche « Téléphone », « SMS » ou « E-mail », ou bien « Je refuse de partager mes coordonnées ». Tout décocher n’est pas un refus.', 'Ton choix vaut pour toutes tes convocations ; tu peux le changer à tout moment.'],
    show: [[ACC, 0], ['#ccard', 1, 'z']], auto: () => !!S.cc?.v?.answered },
  C17: { q: 'Comment noter un joueur prêté ou en prêt ?', faq: true, who: () => has('coach') || isBoard(), why: 'Pour savoir qui joue où, et quel club compte le joueur dans sa facture.',
    steps: ['Ouvre la fiche du joueur, puis « Prêt à un autre club ».', '« Il part dans un autre club » : il joue ailleurs, sa licence reste chez nous, notre club le compte. « Il vient d’un autre club » : il joue chez nous, sa licence est ailleurs, notre club ne le compte pas.', 'Choisis le club dans la liste : son président reçoit une notification et un e-mail (prénom et initiale du joueur, jamais ton nom). Pas dans la liste : écris son nom, sa ville, et le prénom, le nom et l’e-mail de son président : l’e-mail part tout de suite.', 'Un e-mail de prêt par jour pour ton club (plus au début de saison, sur demande à mypocketclub). Si l’envoi échoue, la fiche le dit : « Réessayer ».', 'Plusieurs joueurs vers le même club : après le choix du club, « Prêter aussi d’autres joueurs » (ceux de l’équipe, ou une recherche dans tout le club), coche-les, puis « Enregistrer les … prêts ». Un seul e-mail et une seule notification pour tout le groupe ; l’autre club n’a rien à confirmer.', 'Le prêt vaut pour la saison. « Mettre fin au prêt » sur la fiche pour l’arrêter avant.'] },
  // bêta 1.8.2 · n° 304, 305
  K13: { q: 'Où trouver les gymnases du club ?', faq: true, why: 'Leur adresse, et un toucher pour ouvrir le GPS.',
    steps: ['Onglet « Club », cadre « Nos gymnases ».', '« Voir sur la carte » ou « Itinéraire » : l’application de cartes s’ouvre.', 'Seul le président ajoute, modifie ou retire un gymnase (Président › Réglages). Le premier gymnase se met tout seul sur les rendez-vous à domicile à venir sans lieu ; avec plusieurs, on choisit dans une liste.', 'Équipe en entente : la liste « Lieu » de ses rendez-vous propose aussi les gymnases de l’autre club, rangés par club.'] },
  C18: { q: 'Mon équipe en entente a-t-elle un groupe commun ?', faq: true, who: () => has('coach'), why: 'Un seul groupe pour toute l’équipe, quel que soit le club de chacun.',
    steps: ['Messages › nouveau groupe › touche l’équipe en entente, puis crée le groupe.', 'Les joueurs, les parents et les coachs de l’équipe des deux clubs y entrent d’office (le bureau de l’autre club non).', 'Messages et sondages sont communs. Un mineur n’y est jamais seul avec un adulte : ses parents inscrits y sont ajoutés.'] },
  K11: { q: 'Pourquoi un entraînement n’est pas encore dans « À répondre » ?', faq: true, who: () => !onlySupporter(), why: 'Créer toute la saison d’un coup ne doit pas te noyer de notifications.',
    steps: ['Un entraînement arrive dans « À répondre » une semaine avant sa date, sans notification à sa création (sauf s’il a lieu dans moins de 72 heures).', 'Un rappel part 72 heures avant à ceux qui n’ont pas répondu.', 'Tu peux répondre plus tôt depuis l’Agenda : tout y est dès la création.', 'Un match, un plateau, un tournoi ou un événement est annoncé dès sa création. Le coach peut aussi faire apparaître un entraînement plus tôt (« Faire apparaître maintenant »).'] },
  K12: { q: 'Où voir le résultat d’un match ?', faq: true, why: 'Victoire, défaite ou nul, avec le score, dès que le coach l’a saisi.',
    // bêta 1.17.0 (audit 21c, 2.8) : encart « Résultats » (bêta 1.12.0), classement, score repris de la fédération (bêta 1.16.0)
    get steps() { const sets = !!club() && fiche().sets; return [`Sur l’Accueil, l’encart « Résultats » : « Mon équipe » (ou « Mes équipes ») et « Tout le club »${sets ? ', avec les sets' : ''}.`, `Un résultat y reste 36 heures, ou jusqu’à ce que tu le touches : la page de l’équipe s’ouvre${CL(', avec son classement')}.`, `Le détail est sur la page du rendez-vous ; l’onglet Club garde les derniers résultats${CL(' et le classement de chaque équipe')}.`, `Coach : « Mettre le score » sur la page du match, une fois la rencontre commencée.${sets ? ' Indique les sets : le score du match se calcule seul.' : ''}${club() ? CL(' Si personne ne l’a mis, le score publié par la fédération arrive tout seul.') : ''}`]; } },
  // 5.14.0 · n° 236 suite : une ligne de l'encart (texte seulement : l'écran se trouve hors de l'Accueil, « C'est fait » à la main)
  K9: { q: 'Comment faire venir mon club sur mypocketclub ?', line: 'Faire venir un autre club sur mypocketclub', who: () => adult(), why: 'Tu joues, tu coaches ou tu supportes dans un autre club ? Plus il y a de clubs, plus l’application est utile.',
    steps: ['Connecté : la loupe en haut (« Chercher un club »), tape le nom du club, « Chercher », puis « Mon club n’est pas dans la liste ». Pas encore connecté : écran d’ouverture, « Recommander mypocketclub à mon club ».', 'Tu as l’e-mail d’un contact du club : il reçoit un seul e-mail de présentation, tout de suite.', 'Tu n’as pas d’e-mail : décris le club (nom, ville, sport) ; nous cherchons son adresse publiée et nous lui écrivons.', 'Tu choisis de donner ton nom ou de rester anonyme.'] },
  M1: { q: 'Comment écrire à un joueur mineur ?', faq: true, who: () => !onlySupporter(), why: 'Un adulte n’échange avec un mineur qu’avec un de ses parents.',
    steps: ['Crée le groupe avec le joueur : l’écran « Ajouter un parent » s’ouvre.', 'Choisis un parent inscrit, ou saisis l’e-mail d’un parent (jamais demandé à l’enfant).', 'La conversation s’ouvre quand le parent accepte (onglet Messages, « Demandes de conversation »). Refus ou 14 jours sans réponse : annulée.'] },
  F1: { q: 'Comment transférer une convocation reçue ?', faq: true, who: () => isBoard() || (S.tcontacts || []).some((c) => c.user_id === S.me.id), why: 'Faire suivre un match reçu d’un autre club à des personnes du club.',
    steps: ['Convocations reçues : « Transférer ».', 'Choisis les personnes : elles reçoivent une annonce avec le jour, l’heure et le lieu, sans le contact de l’autre club.', '« Rattacher » relie un match reçu à un rendez-vous déjà dans l’agenda.'] },
  B1: { q: 'Faire le tour de ma fonction', line: 'Faire le tour de ta fonction', who: () => has('bureau') && !fnHas('Trésorier', 'Trésorier adjoint', 'Secrétaire', 'Secrétaire adjoint', 'Correspondant rencontres', 'Directeur technique', 'Vice-président', 'Chargé de communication', 'Responsable événements', 'Gestionnaire de l\'appli'),
    why: 'Chaque espace s’ouvre sur « Aperçu » : ce qui est à traiter, les chiffres de ta fonction, puis tes droits.', steps: ['« Mes rôles », puis ta fonction.', 'Lis l’« Aperçu », puis ouvre chaque onglet.'],
    role: RK.bur, show: [[ROLE(RK.bur), 0], ['.hd .ttabs, .tb .rsub', 1, 'z']] },
  // 5.14.0 · fiches détaillées du vice-président, de la communication et des événements (go de Gaël, 13 novembre)
  // bêta 1.18.0 : onglets du président sans Vitrine (bêtas 1.16.0 et 1.17.0)
  VP1: { q: 'Vice-président : que puis-je faire ?', line: 'Découvrir ton espace de vice-président', who: () => fnHas('Vice-président'),
    why: 'Tu secondes le président : tu as ses onglets, sauf la vitrine et les décisions qui lui sont réservées. Tu ne vois pas les coordonnées des familles.',
    steps: ['« Mes rôles » › Vice-président : Vue d’ensemble, Demandes, Bureau, Équipes, Effectif, Réglages et Journal.', 'Onglet « Bureau » : touche une fonction (trésorerie, secrétariat, technique, communication, événements) pour ouvrir sa page et y travailler. Nommer ou retirer quelqu’un reste au président.', 'Onglet « Réglages » : fiche du club, blason et couleurs, contacts, corbeille. La saison, les gymnases, les droits, la visibilité du club et la zone sensible restent au président.'],
    role: RK.vp, show: [[ROLE(RK.vp), 0], [PTAB('bureau'), 1], [PTAB('reglages'), 2, '+']] },
  COM1: { q: 'Comment publier une annonce ?', line: 'Publier une annonce', who: () => fnHas('Chargé de communication'),
    why: 'Une annonce officielle s’affiche en haut de l’Accueil des destinataires jusqu’à ce qu’ils l’aient lue. L’onglet « Lecteurs » dit combien de personnes l’ont ouverte.',
    steps: ['« Mes rôles » › Chargé de communication, onglet « Annonces ».', '« Nouvelle annonce » : choisis « Pour » (tout le club, des équipes, le bureau, les coachs…).', 'Écris le titre et le texte, puis « Publier l’annonce ».'],
    role: RK.com, show: [[ROLE(RK.com), 0], [FTAB('annonces'), 0], ['main.bd [data-act=annnew]', 1], ['#ant', 2, 'z', 'Titre de l’annonce'], ['#annf [type=submit]', 2, 'z+s', 'Publier l’annonce']],
    auto: () => S.annonces.some((a) => a.created_by === S.me.id) },
  EV1: { q: 'Comment créer un événement ?', line: 'Créer un événement du club', who: () => fnHas('Responsable événements'),
    why: 'Assemblée générale, tournoi, fête du club : les membres répondent et les bénévoles se répartissent les missions.',
    steps: ['« Mes rôles » › Responsable événements, onglet « Événements ».', '« Nouvel événement » : titre, date et heure, lieu.', '« Enregistrer ». Le bloc « Bénévoles », dans le même onglet, montre les places à pourvoir.'],
    role: RK.evt, show: [[ROLE(RK.evt), 0], [FTAB('events'), 0], ['main.bd [data-act=evnew]', 1], ['#ed', 2, 'z'], ['#evf [type=submit]', 2, 'z+s', 'Enregistrer']],
    auto: () => myEventIds().size > 0 },
  // 5.8.0 · n° 208 f : le directeur technique a sa fiche (les onglets un à un, à quoi chacun sert)
  DT1: { q: 'Directeur technique : à quoi servent tes onglets ?', line: 'Découvrir ton espace de directeur technique', who: () => fnHas('Directeur technique'),
    why: 'Tu t’occupes des équipes, des coachs et des exercices du club. Chaque onglet a une tâche.',
    get steps() { return ['« Mes rôles » › Directeur technique : l’« Aperçu » dit ce qui est à traiter (demandes de coachs, équipes sans coach, exercices) et montre la présence par équipe.', 'Onglet « Équipes » : les équipes et leurs coachs. Touche une équipe : sa page s’ouvre (Planifier, Effectif, Stats, Réglages) ; le coach se nomme dans « Réglages ». Valide les demandes de coachs en haut. « Statistiques des équipes » : la présence de toutes les équipes.', 'Onglet « Effectif » : les joueurs du club, équipe par équipe, avec une recherche par nom (sans les licences ni les cotisations).', moduleOn('carnet') ? 'Onglet « Exercices » : la banque d’exercices du club, et ceux proposés à tous les clubs, à valider.' : 'Les exercices arriveront avec le Carnet du coach de ton sport.', 'Onglet « Ententes » : les équipes jouées avec un autre club, et les demandes d’entente reçues.']; },
    role: RK.dt, get show() { return [[ROLE(RK.dt), 0], [FTAB('equipes'), 1], [FTAB('effectif'), 2, '+'], ...(moduleOn('carnet') ? [[FTAB('exos'), 3, '+']] : []), [FTAB('ententes'), 4, '+']]; } },
  // bêta 1.18.0 : le gestionnaire de l'appli (bêtas 1.10.0 et 1.16.0)
  GE1: { q: 'Gestionnaire de l’appli : à quoi servent tes onglets ?', line: 'Découvrir ton espace de gestionnaire de l’appli', who: () => fnHas('Gestionnaire de l\'appli'),
    why: 'Tu fais vivre l’application pour le club : équipes, exercices, événements, annonces et vitrine. Tu ne touches ni à l’argent, ni aux licences, ni au bureau.',
    steps: ['« Mes rôles » › Gestionnaire de l’appli : l’« Aperçu » dit ce qui est à traiter.', '« Équipes » et « Effectif » : les équipes, leurs coachs, et les joueurs équipe par équipe (sans licence ni cotisation). « Exercices » et « Ententes » : comme le directeur technique.', '« Événements » : les rendez-vous de tout le club. « Annonces » : les annonces officielles.', '« Vitrine » : les textes et les blocs de la page publique du club. « Membres » : la liste des membres du club.'],
    role: RK.gest, show: [[ROLE(RK.gest), 0], [FTAB('equipes'), 1], [FTAB('events'), 2, '+'], [FTAB('vitrinep'), 3, '+']] },
  TR1: { q: 'Comment fixer les tarifs ?', line: 'Fixer les tarifs de la saison', who: () => fnHas('Trésorier', 'Trésorier adjoint'), why: 'Le montant dû par chaque joueur se calcule tout seul (tarif de son équipe ou de sa catégorie, moins sa réduction).',
    steps: ['« Mes rôles » › Trésorier, onglet « Tarifs ».', '« Pour » : une catégorie, ou une équipe.', '« Montant (€) » et, si tu veux, « dont part fédération (€) ».', '« Ajouter ce tarif ». Plus vite : colle une grille ou choisis un fichier, puis « Vérifier ».'],
    role: RK.tres, show: [[ROLE(RK.tres), 0], [FTAB('tarifs'), 0], ['#ffc', 1, 'z'], ['#ffa', 2, 'z+'], ['#feef [type=submit]', 3, 'z+s', 'Ajouter ce tarif']], auto: () => S.fees.length > 0 },
  TR2: { q: 'Comment noter un versement ?', line: 'Noter un versement', who: () => fnHas('Trésorier', 'Trésorier adjoint'), why: 'La fiche du joueur passe à « Cotisation payée » et la famille le voit.',
    steps: ['« Mes rôles » › Trésorier, onglet « Cotisations », filtre « Reste à payer ».', 'Touche le joueur.', 'Cadre « Ajouter un versement » : montant, moyen.', '« Ajouter le versement ». L’attestation pour un comité d’entreprise se fait ensuite sur la même fiche.'],
    role: RK.tres, show: [[ROLE(RK.tres), 0], [FTAB('cotis'), 0], ['[data-act=lf][data-v="Reste à payer"]', 0, '+'], ['details[open] [data-act=player], main .gtab [data-act=player]', 1, '', 'Léa Exemple · reste 120 €'], ['#pa1', 2, 'z', 'Montant : 120 € · moyen : chèque'], ['#payf [type=submit]', 3, 'z+s', 'Ajouter le versement']], auto: () => S.payments.length > 0 },
  TR3: { q: 'Comment relancer les cotisations ?', line: 'Relancer les cotisations non réglées', who: () => fnHas('Trésorier', 'Trésorier adjoint'), why: 'Un rappel dans l’application à chaque famille qui doit encore.',
    steps: ['« Mes rôles » › Trésorier, onglet « Cotisations ».', '« Relancer toutes les cotisations non réglées », puis « Confirmer ». Une famille déjà relancée cette semaine est sautée.'],
    role: RK.tres, show: [[ROLE(RK.tres), 0], [FTAB('cotis'), 0], ['[data-act=feeremall]', 1, 'zs', 'Relancer toutes les cotisations non réglées']] },
  TR4: { q: 'Trésorerie : export, heures des coachs, attestation', faq: true, who: () => isPresident() || hasArea('tresorerie'), why: 'Les autres gestes de la trésorerie.',
    steps: ['Exporter : « Cotisations », « Exporter la liste des cotisations (Excel) ».', 'Heures des coachs : onglet « Heures des coachs », « Vérification des heures », puis « Relevés, taux et montants ». Chaque coach envoie un relevé par équipe : « Valider » ou « Refuser » (commentaire obligatoire pour refuser). Ton propre relevé est validé par un autre membre du bureau.', 'Attestation pour un comité d’entreprise : fiche du joueur, cadre « Licence et cotisation ». Seulement pour les versements notés. Une attestation demandée par une famille compte dans la tuile « Demandes à valider » et met l’onglet « Demandes » en jaune jusqu’à ce que tu l’aies vue.'] },
  SE1: { q: 'Comment valider les demandes ?', line: 'Valider les demandes', who: () => fnHas('Secrétaire', 'Secrétaire adjoint'), why: 'Tu valides joueurs, parents et supporteurs de toutes les équipes, et les coachs ; le bureau, c’est le président.',
    steps: ['« Mes rôles » › Secrétaire : dans l’« Aperçu », touche « Demandes à valider » (onglet « Fiches »).', '« Valider » ou « Refuser ».'],
    role: RK.sec, show: [[ROLE(RK.sec), 0], [FTAB('fiches'), 0], ['[data-act=mok]', 1, 'zs', 'Valider']], auto: () => !toValidate().length && S.members.length > 3 },
  SE2: { q: 'Comment importer la liste des licenciés ?', line: 'Importer la liste des joueurs', who: () => fnHas('Secrétaire', 'Secrétaire adjoint'), why: 'Toute la saison d’un coup, sans tout taper.',
    steps: ['« Mes rôles » › Secrétaire, onglet « Import / export ».', '« Ajouter des joueurs » : choisis l’équipe.', 'Un seul joueur : « Ajouter un seul joueur » ouvre un formulaire. Plusieurs : colle une liste ou choisis un fichier Excel ou CSV (le plus fiable), puis « Vérifier la liste ».', 'Retire les lignes fausses, puis « Valider l’import ». Une ligne qui ressemble à une fiche du club : « Relier à… », « Nouvelle personne (homonyme) » ou « Ne pas importer cette ligne ». Même numéro de licence : fusion automatique.'],
    role: RK.sec, show: [[ROLE(RK.sec), 0], [FTAB('impexp'), 0], ['[data-act=import]', 1], ['#imt', 2, 'z'], ['[data-act=impcheck]', 2, '+'], ['[data-act=impok]', 3, 'zs', 'Valider l’import']], auto: () => S.players.length > 0 },
  SE3: { q: 'Comment suivre les licences ?', line: 'Mettre les licences à jour', who: () => fnHas('Secrétaire', 'Secrétaire adjoint') || fnHas('Correspondant licences'), why: 'Savoir qui est vraiment licencié et assuré.',
    steps: ['« Mes rôles » › ta fonction, onglet « Licences ».', 'Filtre « Licence à finir » (ou « Certificat manquant »), puis touche un joueur.', 'Licence, numéro, « Certificat ou questionnaire de santé fourni » (oui ou non, jamais le document).', '« Enregistrer ». Sans date de naissance, le joueur est traité comme mineur.'],
    role: RK.seclic, show: [[ROLE(RK.seclic), 0], [FTAB('licences', 'lic'), 0], ['[data-act=lf][data-v="Licence à finir"]', 1, '+'], ['details[open] [data-act=player], main .gtab [data-act=player]', 1, '', 'Léa Exemple · licence à finir'], ['#padminf', 2, 'z', 'Licence, numéro, certificat fourni'], ['#padminf [type=submit]', 3, 'z+s', 'Enregistrer']] },
  CR1: { q: 'Comment compléter les matchs ?', line: 'Ajouter les gymnases des matchs', who: () => fnHas('Correspondant rencontres'), why: 'Une convocation sans gymnase ne peut pas partir.',
    steps: ['« Mes rôles » › Contact rencontres, onglet « Rencontres » : les matchs des 60 prochains jours.', 'Touche une rencontre, puis « Modifier ».', '« Lieu », puis « Enregistrer les changements ». Plus court : à l’étape 2 de la convocation, le cadre « Gymnase des rencontres » (liste des gymnases du club, ou lieu écrit à la main).'],
    role: RK.ren, show: [[ROLE(RK.ren), 0], [FTAB('renc'), 0], ['main.bd button.row[data-act=event]', 1, '', 'Match · samedi 14 h'], ['[data-act=evedit]', 1, '', 'Modifier'], ['#el', 2, 'z', 'Lieu : gymnase'], ['#evf [type=submit]', 2, 'z+s', 'Enregistrer les changements']] },
  CR2: { q: 'Comment convoquer les clubs reçus ?', line: 'Envoyer une convocation', who: () => fnHas('Correspondant rencontres'), why: 'Un seul document pour toutes les rencontres à domicile du week-end : d’abord la pré-convocation, puis la convocation.',
    steps: ['« Mes rôles » › Contact rencontres, onglet « Convocations », « Matchs à domicile à convoquer » : touche une rencontre.', 'Cadre « Convocation des clubs reçus » : « Pré-convocation » ou « Convocation ».', 'Choisis les destinataires (club trouvé dans mypocketclub, sinon une adresse e-mail).', '« Envoyer à tous », puis « Confirmer l’envoi ». Sinon : « Imprimer ou enregistrer le PDF ».'],
    role: RK.ren, show: [[ROLE(RK.ren), 0], [FTAB('convoc'), 0], ['[data-blk=aconvoquer] button.row[data-act=event]', 0, '', 'Match à domicile · samedi 14 h'], ['[data-act=convoc]', 1, '', 'Convocation des clubs reçus'], ['main.bd [data-act=convstep]', 1, 'z', 'Pré-convocation · Convocation'], ['[data-dest]', 2, 'z', 'Club reçu : contact@club-exemple.fr'], ['[data-act=cvsend], [data-act=cvall]', 3, 'z+s', 'Envoyer à tous']] },
  CR3: { q: 'Comment trouver des bénévoles ?', line: 'Remplir les missions de bénévoles', who: () => fnHas('Correspondant rencontres'), why: 'Table de marque, arbitrage, buvette : chacun choisit ses missions depuis l’Accueil.',
    steps: ['« Mes rôles » › Contact rencontres, onglet « Bénévoles ».', '« Missions par défaut du club » : écris les missions, puis « Enregistrer ».', '« Places à pourvoir » : « Ajouter les missions par défaut » sur une rencontre.', '« Relancer » s’il manque du monde.'],
    role: RK.ren, show: [[ROLE(RK.ren), 0], [FTAB('benev'), 0], ['[data-act=dmsave]', 1, 'zs', 'Enregistrer'], ['[data-act=mdef]', 2, 'z+s', 'Ajouter les missions par défaut'], ['[data-act=mremopen]', 3, 'z+s', 'Relancer']] },
  PR1: { q: 'Président : comment valider les demandes ?', line: 'Valider les demandes', who: () => isPresident(), why: 'Toi seul valides les membres du bureau.',
    steps: ['« Mes rôles » › Président, onglet « Demandes ».', '« Valider » ou « Refuser ».'],
    role: RK.pres, show: [[ROLE(RK.pres), 0], [PTAB('demandes'), 0], ['[data-act=mok]', 1, 'zs', 'Valider']], auto: () => !toValidate().length && S.members.length > 3 },
  PR2: { q: 'Comment donner les fonctions du bureau ?', line: 'Donner les fonctions du bureau', who: () => isPresident(), why: 'Une personne par fonction : chacune reçoit les accès qui vont avec. Le bouton « Qui fait quoi ? » de l’onglet « Bureau » montre lesquels.', // bêta 2.9.0 · n° 353
    steps: ['« Mes rôles » › Président, onglet « Bureau », puis « Nommer, retirer, accès en plus ».', 'Cadre « Nommer quelqu’un » : le membre, puis la fonction.', '« Nommer ». Rôle « Autre » possible : nom libre, accès choisis parmi les cinq (jamais l’accès Président).'],
    role: RK.pres, show: [[ROLE(RK.pres), 0], [PTAB('bureau'), 0], ['main.bd [data-act=fonctions]', 0], ['#nomf', 1, 'z'], ['#nomf [type=submit]', 2, 'z+s', 'Nommer']],
    auto: () => S.members.some((m) => m.status === 'active' && m.role === 'bureau' && m.user_id !== S.me.id) },
  PR3: { q: 'Comment créer les équipes ?', line: 'Créer les équipes', who: () => isPresident(), why: 'Les familles et les coachs choisissent leur équipe en rejoignant le club.',
    steps: ['« Mes rôles » › Président, onglet « Équipes ».', '« Créer une équipe », en haut de la page.', 'Le nom et la catégorie, puis « Créer l’équipe ». Tout le club d’un coup : voir « Comment importer tout le club ? ».', 'Ensuite, touche l’équipe dans la liste : elle s’ouvre ici, avec Effectif (nommer le coach, ajouter des joueurs), Réglages (nom, créneaux d’entraînement : jour, heures, gymnase ; entente), Stats et Rendez-vous.'],
    role: RK.pres, show: [[ROLE(RK.pres), 0], [PTAB('equipes'), 0], ['details[data-tcreate] > summary', 1], ['details[data-tcreate][open] form', 2, 'z'], ['details[data-tcreate][open] form [type=submit]', 2, 'z+s', 'Créer l’équipe']], auto: () => S.teams.length > 0 },
  PR4: { q: 'Comment régler le club ?', line: 'Régler le club', who: () => isPresident(), why: 'Fiche du club, logo, couleurs, recherche des clubs, droits de chacun, saison.',
    get steps() { return ['« Mes rôles » › Président, onglet « Réglages ».', `« Fiche du club » : fédération (${[...(club() ? fiche().feds : []), 'UFOLEP'].join(', ')} ou autre) et numéro d’affiliation.`, '« Apparaître dans la recherche des clubs », logo et couleurs, droits, saison.']; },
    role: RK.pres, show: [[ROLE(RK.pres), 0], [PTAB('reglages'), 0], ['label.switch:has([data-clubset=public_listed])', 1, 'zs']] },
  // bêta 1.1.0 · n° 244 : l'espace Président « pro » (Vue d'ensemble, Bureau, Équipes)
  PR6: { q: 'Président : que montre la Vue d’ensemble ?', faq: true, who: () => isPresident(), why: 'La carte d’identité du club et ce qui compte, sur une seule page.',
    steps: ['« Mes rôles » › Président, onglet « Vue d’ensemble » : la carte d’identité du club (le crayon ouvre « Réglages »).', '« À traiter » : demandes (attestations comprises), cotisations, équipes sans coach ou en préparation, fonctions sans titulaire. Les tuiles jaunes, urgentes, sont en tête ; une tuile à 0 n’apparaît pas. Une tuile mène à sa liste. L’Aperçu de chaque fonction du bureau suit la même règle.', '« Les chiffres du club » : licenciés, cotisations, licences, présence aux entraînements. Sur ordinateur, avec les graphiques.', 'Onglet « Bureau » : chaque fonction a sa page, la même que celle de la personne qui la tient. Onglet « Équipes » : toutes les équipes (tableau sur ordinateur), « Statistiques des équipes », créer et importer. Onglet « Effectif » : tous les joueurs du club, avec une recherche.'] },
  // bêta 1.9.3 : la vitrine du club (président, fonction « Responsable vitrine », et tous les membres pour la voir). Textes de Claude, à relire.
  VI1: { q: 'Comment mettre la vitrine du club en ligne ?', line: 'Mettre la vitrine en ligne', who: () => isPresident(),
    why: 'La vitrine est la page publique du club (mypocketclub.fr/nom-du-club) : calendrier des entraînements, équipes, gymnases, inscriptions. Les familles demandent un essai ou écrivent au club sans créer de compte, et peuvent s’inscrire en un geste.',
    steps: ['« Mes rôles » › Président, onglet « Vitrine ».', 'Vérifie l’adresse proposée (le crayon la change), puis « Voir l’aperçu ».', 'Active « Mettre la vitrine en ligne ». « Copier le lien » pour le partager (réseaux, affiche, e-mail aux familles).'],
    role: RK.pres, show: [[ROLE(RK.pres), 0], [PTAB('vitrine'), 0], ['label.switch:has([data-vitonoff])', 2, 'zs']], auto: () => !!S.vit?.enabled },
  VI2: { q: 'Comment remplir la vitrine ?', line: 'Remplir la vitrine', who: () => isPresident() || fnHas('Responsable vitrine'),
    why: 'Le calendrier des entraînements, les équipes et les cotisations viennent tout seuls de l’application (créneaux des équipes saisis par le bureau, équipes, tarifs du trésorier). Tu écris seulement ce qui présente le club.',
    steps: ['Onglet « Vitrine » (président) ou « Mes rôles » › Responsable vitrine.', 'Textes et infos : phrase d’accueil, présentation, pièces à fournir, période d’inscription, « On cherche », palmarès, partenaires, liens des réseaux.', '« Enregistrer », puis « Voir la page » pour vérifier.'],
    role: (k) => k === 'president' || k === 'f:Responsable vitrine', show: [[ROLE((k) => k === 'president' || k === 'f:Responsable vitrine'), 0], [PTAB('vitrine'), 0], ['#vittxt', 1, 'z']] },
  VI3: { q: 'Comment changer l’ordre des blocs de la vitrine ?', line: 'Choisir ce que montre la vitrine', who: () => isPresident() || fnHas('Responsable vitrine'),
    why: 'Chaque club met en avant ce qui compte pour lui : les inscriptions à la rentrée, les matchs à domicile en saison.',
    steps: ['Ouvre la vitrine connecté, puis « Éditer la page » en haut.', '↑ et ↓ déplacent un bloc ; l’œil le cache. Sur une équipe : « On recrute » ou « Complet », et l’œil des créneaux (« horaires sur demande »).', '« Enregistrer » : la page publique suit tout de suite. « Annuler » ne change rien.'] },
  VI4: { q: 'Qui reçoit les demandes d’essai et les messages de la vitrine ?', faq: true, who: () => isPresident() || fnHas('Responsable vitrine'),
    why: 'Aucune coordonnée n’est affichée sur la vitrine : tout passe par mypocketclub (notification et e-mail), le visiteur n’a pas besoin de compte.',
    steps: ['« Venir faire un essai » arrive au contact licences (sinon au président) ; « Écrire au club » arrive au président.', 'Le président change le destinataire : onglet « Vitrine », « Changer » sur chaque ligne.', 'Les demandes sont dans « Demandes reçues » (« Répondre », « Traitée », « Effacer ») et gardées 3 mois.'] },
  VI5: { q: 'Comment passer la vitrine à la nouvelle saison ?', faq: true, who: () => isPresident() || fnHas('Responsable vitrine'),
    why: 'La vitrine montre une saison à la fois. À la rentrée, un encart te prévient quand les équipes de la nouvelle saison sont prêtes.',
    steps: ['Crée d’abord les équipes de la nouvelle saison.', 'Onglet « Vitrine » : « Passer à la saison 2027-2028 » (grisé tant qu’aucune équipe de cette saison n’existe).', 'Pas encore prêt ? « Repousser de 7 jours » ou « Repousser d’1 mois » dans l’encart.'] },
  VI6: { q: 'Où voir la vitrine de mon club ?', faq: true,
    why: 'La vitrine est la page publique du club : la montrer à un ami, un voisin, un futur joueur.',
    steps: ['L’onglet « Club » est la vitrine du club, telle que les membres la voient (même si elle n’est pas en ligne).', 'Pour la page publique à partager : en bas de l’onglet Club, « Voir la page publique du club » (seulement si le club l’a mise en ligne).', 'Ou mypocketclub.fr : cherche le club, « Voir la vitrine ».'] },
  // bêta 1.18.0 · chantier claude/76 : les nouveautés des bêtas 1.9.8 à 1.17.0 (textes de Claude, à relire par Gaël)
  K14: { q: 'Qui prévenir pour moi en cas d’urgence ?', line: 'Noter ton contact d’urgence', who: () => adult() && realRole(),
    why: 'Coach, bénévole, joueur adulte ou parent au bord du terrain : en cas de malaise, le club sait qui appeler. C’est facultatif. Ce contact est lu par le bureau du club et par le coach de tes équipes ; si tu joues, c’est le même que sur ta fiche.',
    steps: ['Mon compte (silhouette en haut à droite).', 'Cadre « Mon contact d’urgence » : un nom et un téléphone.', '« Enregistrer mon contact d’urgence ».'],
    show: [[ACC, 0], ['#myemf', 1, 'z'], ['#myemf [type=submit]', 2, '+s', 'Enregistrer mon contact d’urgence']], auto: () => !!S.myEm?.phone },
  K15: { q: 'Agenda : « Mon agenda » ou « Le club » ?', faq: true, why: 'Tes rendez-vous d’un côté, les matchs de tout le club de l’autre, pour venir supporter.',
    get steps() { return ['Onglet Agenda : deux boutons en haut.', '« Mon agenda » : tout ce qui te concerne (toutes tes équipes, tous tes rôles, les rendez-vous du club). Les filtres restent dessous.', '« Le club » : les matchs, plateaux et tournois de toutes les équipes. Rien à répondre, aucune notification.', `Touche un match d’une autre équipe : la page de cette équipe s’ouvre${CL(', avec son classement')}.`]; },
    show: [[TAB(1), 0], ['[data-act=agscope][data-v=club]', 2]] },
  K16: { q: 'Où voir le classement de mon équipe ?', faq: true, why: 'Le classement de la poule et les derniers résultats, sans quitter l’appli.',
    get steps() { return ['Onglet Équipe : cadre « Classement », puis les résultats.', 'Depuis un match : bouton « Classement de… » sur la page du rendez-vous. Dans l’Agenda › « Le club », toucher un match d’une autre équipe ouvre son classement.', `Le classement vient de la fédération${EX('arrivee', (x) => ` : ${x}`) || ' ; il n’existe pas encore pour tous les sports'}.`, 'Pas de classement ? Ta poule n’est pas encore reliée : demande à ton club d’écrire à mypocketclub.']; },
    show: [[TAB(3), 0], ['main.bd .carte.stand', 0, 'z', 'Classement de la poule']] },
  R6: { q: 'À quoi sert le bouton jaune « Joueur » ?', faq: true, who: () => has('joueur') || has('parent'), why: 'C’est l’espace joueur : ta fiche, ou celles de tes enfants. Les onglets du bas servent à consulter ; la fiche se lit et se remplit ici.',
    steps: ['Touche le bouton jaune avec un maillot, en haut (sur tablette et ordinateur : « Espace joueur », à gauche). Si tu es aussi coach ou au bureau, c’est dans les quatre carrés « Mes rôles ».', '« Mon profil » si tu joues, « Mes enfants » si tu es parent. Avec plusieurs enfants : un bouton par prénom.', 'Une pastille sur le bouton : une fiche est à compléter (contact d’urgence ou autorisations).'],
    role: RK.fam, show: [[ROLE(RK.fam), 0]] },
  P5: { q: 'Mon enfant joue dans deux équipes', faq: true, who: () => has('parent'), why: 'Une seule fiche pour ton enfant, même avec plusieurs équipes : tu ne remplis rien deux fois.',
    steps: ['« Mes rôles » › « Mes enfants » (ou le bouton jaune « Joueur »), puis le prénom de ton enfant.', 'Cadre « Équipes de… » : « Ajouter une équipe », choisis l’équipe, envoie.', 'Le coach, le bureau ou le président valide ; en attendant, tu peux « Annuler ».', 'Avec plusieurs équipes, choisis l’« Équipe principale » : elle sert pour la cotisation et le numéro de maillot.', 'Depuis Mon compte : « Demander un autre rôle », « Pour qui ? », le prénom de ton enfant.'],
    role: RK.enf, show: [[ROLE(RK.enf), 0], ['[data-act=kidadd]', 1, 'zs', 'Ajouter une équipe']] },
  P6: { q: 'Comment mettre une photo sur la fiche ?', faq: true, who: () => has('parent') || has('joueur'), why: 'Le coach met un visage sur un prénom. La photo n’est vue que dans le club, jamais sur la vitrine.',
    steps: ['Ouvre la fiche (« Mon profil » ou « Mes enfants »).', '« Autorisations » : touche « Photo sur la fiche (vue dans le club seulement) ». Seul un parent, ou le joueur majeur, peut donner cet accord. Il est distinct du droit à l’image.', '« Ajouter une photo », puis choisis l’image.', 'Tu retires l’accord : la photo est effacée.'] },
  C20: { q: 'Numéro de maillot, poste et taille d’un joueur', faq: true, who: () => has('coach') || isBoard(), why: 'Préparer une feuille de match ou une commande de maillots sans tableau à part.',
    steps: ['Page de l’équipe, onglet « Effectif » : cherche le joueur (« Rechercher un joueur ») et touche-le.', 'Cadre « Sur le terrain » : numéro de maillot, poste (la liste suit le sport du club), taille de vêtement. « Enregistrer ».', 'Le numéro vaut pour l’équipe principale du joueur. La famille peut remplir le poste et la taille depuis sa fiche.', 'La fiche montre aussi la présence de la saison (entraînements et matchs à part) et les équipes des saisons passées.'] },
  R5: { q: 'La page d’une équipe : qui voit quels onglets ?', faq: true, who: () => has('coach') || isBoard(), why: 'Une seule page par équipe, pour le coach comme pour le bureau. Chacun y voit ce que ses rôles permettent.',
    steps: ['Coach de l’équipe : Planifier, Carnet du coach, Effectif, Stats et Réglages.', 'Président, vice-président, directeur technique, gestionnaire de l’appli : les mêmes, sans le Carnet (il est au coach). Ils ouvrent la page depuis leur onglet « Équipes ».', 'Les autres fonctions du bureau (rencontres, événements…) : Planifier et Effectif.', '« Réglages » : coachs, créneaux, contact de l’équipe, renforts, entente, et « Rendre l’équipe visible » pour une équipe en préparation.'] },
  PR7: { q: 'Où voir tous les joueurs du club ?', faq: true, who: () => isPresident() || isVP() || hasArea('technique'), why: 'Retrouver un joueur sans savoir dans quelle équipe il est.',
    steps: ['« Mes rôles » › Président (ou Vice-président, Directeur technique, Gestionnaire de l’appli), onglet « Effectif ».', 'Tape un prénom ou un nom dans « Rechercher un joueur ».', 'Touche le joueur : sa fiche s’ouvre. Le secrétariat a la même liste dans son onglet « Licences ».', 'Directeur technique et gestionnaire de l’appli : la liste est rangée par équipe, sans licence ni cotisation.'],
    role: RK.presdt, show: [[ROLE(RK.presdt), 0], [`${PTAB('effectif')}, ${FTAB('effectif')}`, 0]] },
  PR8: { q: 'Comment importer tout le club d’un coup ?', faq: true, who: () => isPresident() || (hasArea('technique') && hasArea('secretariat')), why: 'Les équipes et les joueurs en un seul fichier, au lieu d’une liste par équipe.',
    steps: ['« Mes rôles » › Président, onglet « Équipes », « Créer et importer ». Sans être président, il faut les accès Technique et Secrétariat (onglet « Import / export »).', '« Importer le club » : un fichier Excel, un onglet des équipes et un onglet des licenciés avec une colonne « Équipe ».', 'Vérifie le récapitulatif, équipe par équipe : tant de nouveaux, tant déjà sur le site. Une ressemblance se tranche avant l’import. Une catégorie d’un autre sport est refusée : corrige-la en un toucher.', 'Les équipes qui manquent sont créées en préparation (invisibles des familles, aucune notification). Quand tout est prêt, « Rendre visibles toutes les équipes » en haut de l’onglet « Équipes » les lance en une fois (ou une par une : page de l’équipe, « Réglages »). Une fiche déjà sur le site est reliée, jamais recréée.'],
    role: RK.pres, show: [[ROLE(RK.pres), 0], [PTAB('equipes'), 0], ['main.bd [data-act=cimport]', 1]] },
  // bêta 2.8.0 · l'aide des bêtas 2.1.0 à 2.7.0 (textes de Claude, à relire par Gaël)
  TR5: { q: 'Comment noter une dépense ou une recette ?', line: 'Découvrir l’onglet « Comptes »', who: () => fnHas('Trésorier', 'Trésorier adjoint'),
    why: 'Les comptes du club en direct, sans autre outil. Les cotisations notées et les heures des coachs payées y arrivent toutes seules. L’argent ne passe jamais par mypocketclub.',
    steps: ['« Mes rôles » › Trésorier, onglet « Comptes », vue « En direct » : ce qu’il y a en caisse, compte par compte.', 'La première fois, sur tablette ou ordinateur : « Gérer les comptes » (compte en banque, caisse, livret) avec leur solde de départ.', '« + Dépense » ou « + Recette » : montant, catégorie, libellé, date. Une photo du ticket ou un PDF en justificatif, si tu veux. Ça marche aussi depuis le téléphone.', '« Action » (facultatif) : le nom d’un projet subventionné, pour le retrouver dans le Bilan.'],
    role: RK.tres, show: [[ROLE(RK.tres), 0], [FTAB('comptes'), 0], [CPT('[data-act=cptform][data-v=dep]'), 2, 'z', 'Dépense']],
    auto: () => !!S.cpt?.lines?.length },
  TR6: { q: 'Comment charger le relevé de la banque ?', faq: true, who: () => isPresident() || hasArea('tresorerie'), why: 'Vérifier les comptes ligne à ligne sans rien retaper. mypocketclub ne se connecte jamais à ta banque.',
    steps: ['Sur le site de ta banque, télécharge le relevé du compte (fichier CSV ou Excel).', '« Mes rôles » › Trésorier, onglet « Comptes », sur tablette ou ordinateur : « Charger un relevé », le compte, puis le fichier.', 'La première fois : dis quelle colonne donne la date, le libellé et le montant. C’est retenu pour ce compte.', 'Bloc « Relevé de banque » : « Valider les … lignes » reconnues toutes seules. Les autres sont « à ranger » : une catégorie (retenue pour la fois suivante), « Cotisation d’un joueur… » ou « Écarter ».', 'Une ligne de tes comptes retrouvée dans le relevé passe « Pointé ».'],
    role: RK.tres, show: [[ROLE(RK.tres), 1], [FTAB('comptes'), 1], [CPT('[data-act=cptform][data-v=import], .cpt .cpt-tel'), 1, 'z', 'Charger un relevé']] },
  TR7: { q: 'Budget, bilan et clôture de l’exercice', faq: true, who: () => isPresident() || isVP() || hasArea('tresorerie'), why: 'Préparer l’assemblée générale et les dossiers de subvention.',
    steps: ['Onglet « Comptes », vue « Budget » : le prévu par catégorie, à côté du réel. « Partir du réel de l’exercice … » remplit tout d’un coup, puis « Enregistrer le budget ».', 'Vue « Bilan » : recettes, dépenses, budget, exercice d’avant, soldes des comptes et actions. « Imprimer ou enregistrer en PDF » ; « Exporter en Excel » (noté au journal).', 'L’exercice commence le 1er juillet ; tu peux changer le mois de début dans le Bilan, tant qu’aucun exercice n’est clos.', 'Exercice terminé : « Clore l’exercice » verrouille ses lignes. Seul le président peut « Rouvrir l’exercice ».', 'Le président et le vice-président lisent les comptes sans les modifier.'],
    role: RK.tres, show: [[ROLE(RK.tres), 0], [FTAB('comptes'), 0], [CPT('[data-act=cptview][data-v=budget]'), 0, '+'], [CPT('[data-act=cptview][data-v=bilan]'), 1, '+']] },
  EVR1: { q: 'Comment mettre une affiche sur un rendez-vous ?', faq: true, who: () => has('coach') || isBoard(), why: 'Une affiche, un plan d’accès : elle s’affiche en grand en haut du rendez-vous, dans l’agenda et dans « À répondre ».',
    steps: ['Crée le rendez-vous (match, plateau, tournoi ou événement) ou ouvre-le, puis « Modifier ».', '« Image de l’événement » : « Ajouter une image ». « Changer » ou « Retirer » ensuite.', '« Enregistrer ». L’image est montrée entière, avec sa forme ; la toucher l’ouvre en plein écran.', 'Pas d’image sur un entraînement. Pas de photo d’enfant sans l’accord de ses parents.'] },
  EVR2: { q: 'Comment discuter d’un rendez-vous avec les autres ?', faq: true, who: () => !onlySupporter(), why: 'Covoiturage, matériel, qui apporte quoi : tout le monde au même endroit, pour un rendez-vous.',
    steps: ['Ouvre le rendez-vous : sous « Tu viens ? », le cadre « Discussion » montre les derniers messages.', '« Écris à tout le monde », puis « Envoyer ». La discussion est aussi dans Messages, avec l’icône de l’agenda.', 'Arrivé après l’ouverture ? « Rejoindre la discussion ».', 'Elle se ferme 2 jours après le rendez-vous (on la lit encore). « Annonces de l’organisation » : les messages des organisateurs, à lire sans y répondre.', 'Un mineur n’y est jamais seul avec un adulte : c’est la règle des groupes d’équipe.'] },
  EVR3: { q: 'Organiser : discussion et annonces d’un rendez-vous', faq: true, who: () => has('coach') || isBoard(), why: 'Prévenir tout le monde d’un changement, sans ouvrir un groupe à part.',
    steps: ['À la création ou dans « Modifier » : coche « Ouvrir une discussion » (il faut au moins un groupe : une équipe, tout le club, le bureau ou les coachs). Pas pour un entraînement.', 'Sur la page du rendez-vous : « Fermer la discussion » (elle se lit encore, plus personne n’y écrit), puis « Rouvrir la discussion » si besoin. Chaque fois, un second toucher confirme.', '« Annonces de l’organisation » : écris (« Parking plein, passez par la porte arrière »), puis « Publier ». Chaque annonce part en notification ; personne n’y répond. Avec ou sans discussion.', 'Rendez-vous de plusieurs équipes : « Qui vient ? » montre une ligne « Total » ; touche-la pour voir chaque équipe, puis « Relancer » les sans réponse d’une équipe.'] },
  EVR4: { q: 'Comment rendre public un rendez-vous et le partager ?', faq: true, who: () => has('coach') || isBoard(), why: 'Faire venir du monde : le rendez-vous s’affiche sur la vitrine du club, et tu partages le lien sur les réseaux.',
    steps: ['La vitrine du club doit être en ligne (Président › Vitrine).', 'À la création ou dans « Modifier » : coche « Rendre public ». Pour un match, un plateau, un tournoi ou un événement ; jamais un entraînement ni des « Personnes choisies ». Avec une affiche, coche aussi « Aucun enfant n’est reconnaissable sur l’affiche, ou ses parents sont d’accord » : sans cette case, il n’est pas publié.', 'Sur la page du rendez-vous, cadre « Public » : « Partager » (sur ordinateur : Facebook ou WhatsApp), « Copier le lien », « Télécharger l’affiche » pour Instagram et TikTok.', 'Il reste sur la vitrine, dans « À venir au club », jusqu’au lendemain. On n’y voit jamais qui vient, ni la discussion, ni les annonces.', '« Ne plus le rendre public » le retire (deux touches).'] },
  PR5: { q: 'Président : abonnement, présidence, journal, suppression', faq: true, who: () => isPresident(), why: 'Les gestes rares du président.',
    steps: ['Ce que le club paiera : « Réglages », cadre « Ton club chez mypocketclub ».', 'Transférer la présidence ou supprimer le club : « Réglages », « Zone sensible ».', 'Le journal : onglet « Journal » (qui a fait quoi).', 'Supprimer le compte d’un joueur : sa fiche (30 jours à la corbeille).'] },
};
const txt = (v) => (typeof v === 'function' ? v() : v);
const isDone = (id, d = doneSet()) => d.has(id) || !!FICHES[id]?.auto?.();
// 5.8.0 · n° 208 d : « [équipe] » et « [club] » remplacés par les vrais noms
// 5.15.2 · n° 251 : le texte dit le bon geste selon le support (téléphone : les quatre carrés en haut ; tablette et ordinateur,
// dès 600 px : « Mes rôles » dans la colonne de gauche, le rôle ouvert déplie ses onglets)
const wideNow = () => innerWidth >= 600;
const DEVICE_TXT = [
  ['Touche les quatre carrés « Mes rôles » en haut de l’écran (sur ordinateur : le bloc « Mes rôles » à gauche).', 'Touche les quatre carrés « Mes rôles » en haut de l’écran.', 'Dans la colonne de gauche, bloc « Mes rôles » : touche ton rôle.'],
  ['Avec plusieurs rôles, une rangée « Mes rôles » apparaît dans le bloc bleu : touche le rôle voulu.', null, 'Avec plusieurs rôles, chacun a sa ligne : touche celui voulu ; il se déplie avec ses onglets juste en dessous.'],
  ['Les onglets du bas servent à consulter', null, 'Les onglets de la colonne de gauche (Accueil, Agenda…) servent à consulter'],
];
function byDevice(s) {
  s = G(s); // n° 373
  const w = wideNow();
  for (const [a, tel, large] of DEVICE_TXT) if (s.includes(a)) s = s.replace(a, (w ? large : tel) || a);
  if (w) s = s.replace(/^« Mes rôles » › ([^,.(]+?), onglet « ([^»]+) »/, 'Colonne de gauche, « Mes rôles » › $1, puis « $2 »')
    .replace(/^« Mes rôles » › ([^,.(:]+?)( \(|\.|$| :)/, 'Colonne de gauche, « Mes rôles » › $1$2');
  else s = s.replace(/^« Mes rôles » ›/, 'Les quatre carrés « Mes rôles » (en haut) ›');
  return s;
}
const sub = (s) => byDevice(s).replace(/\[équipe\]/g, () => (coachTids()[0] ? teamName(coachTids()[0]) : 'de ton choix')).replace(/\[club\]/g, () => S.clubs?.[S.clubId]?.name || 'ton club');
const stepsOf = (f) => f.steps.map(sub);
// 5.9.0 · n° 222-223 : « s » = l'action est simulée pendant « Me montrer » (rien n'est enregistré) ;
// ex = libellé de l'exemple affiché quand la zone n'existe pas encore (pas de demande, pas de match…)
const showOf = (f) => (f.show || []).map(([sel, s, o = '', ex = '']) => ({ sel, s, z: o.includes('z'), same: o.includes('+'), sim: o.includes('s'), ex: G(ex) }));
const selOf = (e) => (typeof e.sel === 'function' ? e.sel() : e.sel);
// « Me montrer » n'a de sens que si le compte a le rôle de la fiche
const canShow = (f) => !!f.show && (!f.role || !!keyOf(f.role));

// ---------- les blocs de l'encart ----------
// 5.8.0 · n° 208 i : le président voit l'onboarding de chaque rôle (menu), compté dans sa progression
const ROLE_MENU = [
  ['coach', 'Coach', ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C10']], ['tres', 'Trésorier', ['TR1', 'TR2', 'TR3', 'TR5']], ['sec', 'Secrétaire', ['SE1', 'SE2', 'SE3']],
  ['ren', 'Contact rencontres', ['CR1', 'CR2', 'CR3']], ['dt', 'Directeur technique', ['DT1']], ['gest', 'Gestionnaire de l’appli', ['GE1']], ['vp', 'Vice-président', ['VP1']], ['com', 'Communication', ['COM1']], ['evt', 'Événements', ['EV1']], ['joueur', 'Joueur', ['J1', 'J2']], ['parent', 'Parent', ['P1']], ['sup', 'Supporteur', ['S1', 'S2', 'S3']],
];
const RANK = { president: 0, bureau: 1, coach: 2, joueur: 3, parent: 4, supporteur: 5 };
function blocks() {
  const out = [], used = new Set(), fresh = (m) => m.created_at && Date.now() - new Date(m.created_at) < 14 * 864e5;
  const ok = (id) => FICHES[id] && !FICHES[id].faq && !used.has(id);
  const add = (key, title, ids, m) => {
    const l = ids.filter((id) => ok(id) && (!FICHES[id].who || FICHES[id].who()));
    l.forEach((id) => used.add(id));
    if (l.length) out.push({ key, title, ids: l, isNew: !!(m && fresh(m)) });
  };
  add('tel', 'Ton téléphone', standalone() ? ['T2'] : ['T1', 'T2']);
  // 5.8.0 · n° 217 : le rôle d'abord (président, fonction du bureau), puis coach, puis joueur, parent, supporteur
  const seen = new Set(), mems = [...active()].sort((a, b) => (RANK[a.role] ?? 9) - (RANK[b.role] ?? 9));
  for (const m of mems) {
    const k = m.role + (m.role === 'bureau' ? ':' + (m.fonction || '') : ''); if (seen.has(k)) continue; seen.add(k);
    const f = m.fonction || '';
    if (m.role === 'president') add(k, 'Président', ['R1', 'PR1', 'PR2', 'PR3', 'PR4', 'VI1', 'VI2', 'R4'], m); // bêta 1.9.3 : la vitrine
    else if (m.role === 'coach') add(k, (refOnly() ? 'Référent' : 'Coach') + (coachTids().length === 1 ? ' · ' + teamName(coachTids()[0]) : ''), ['R1', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C10', 'C19'], m);
    else if (m.role === 'bureau') {
      const ids = /^Trésorier/.test(f) ? ['TR1', 'TR2', 'TR3', 'TR5'] : /^Secrétaire/.test(f) ? ['SE1', 'SE2', 'SE3'] : f === 'Correspondant rencontres' ? ['CR1', 'CR2', 'CR3'] : f === 'Correspondant licences' ? ['SE3'] : f === 'Directeur technique' ? ['DT1'] : f === 'Vice-président' ? ['VP1'] : f === 'Chargé de communication' ? ['COM1'] : f === 'Responsable événements' ? ['EV1'] : f === 'Responsable vitrine' ? ['VI2', 'VI3'] : f === 'Gestionnaire de l\'appli' ? ['GE1'] : ['B1'];
      add(k, f === 'Correspondant rencontres' ? 'Contact rencontres' : f === 'Correspondant licences' ? 'Contact licences' : f || 'Membre du bureau', ['R1', 'R4', ...ids], m);
    } else if (m.role === 'parent') add(k, 'Parent', ['P1', 'T3', 'T4', 'K5'], m);
    else if (m.role === 'joueur') add(k, 'Joueur', ['J1', 'T3', 'T4', 'J2', 'K5'], m);
    else if (m.role === 'supporteur') add(k, 'Supporteur', ['S1', 'S2', 'S3', 'K5'], m);
  }
  add('moi', 'Ton compte', ['K1', 'K14', 'K9']); // bêta 1.18.0 : contact d'urgence de l'adulte
  if (isPresident()) {
    const groups = ROLE_MENU.map(([k, l, ids]) => ({ k, l, ids: ids.filter(ok) })).filter((g) => g.ids.length);
    if (groups.length) { const ids = groups.flatMap((g) => g.ids); ids.forEach((id) => used.add(id)); out.push({ key: 'menu', title: 'Les autres rôles du club', ids, groups, menu: true }); }
  }
  // un rôle reçu ces 14 derniers jours passe en tête, marqué « Nouveau »
  const tel = out.filter((b) => b.key === 'tel'), rest = out.filter((b) => b.key !== 'tel');
  return [...rest.filter((b) => b.isNew), ...tel, ...rest.filter((b) => !b.isNew)];
}
// bêta 1.18.0 : les lignes de « Pour bien démarrer » du compte (pour les tests)
export const obLines = () => blocks().flatMap((b) => b.ids);
export const obActive = () => {
  if (!S.me || !S.clubId || meta().hidden) return false;
  const d = doneSet(); return blocks().some((b) => b.ids.some((id) => !isDone(id, d)));
};

function line(id, d) {
  const f = FICHES[id], ok = isDone(id, d);
  return `<button class="row" data-act="obfiche" data-id="${id}"><span class="obck ${ok ? 'on' : ''}" aria-hidden="true">${ok ? '✓' : ''}</span><span class="g" style="${ok ? 'text-decoration:line-through;opacity:.6' : ''}">${esc(G(txt(f.line)))}</span><span class="chev"></span></button>`;
}
function menuBlock(b, d) {
  const g = b.groups.find((x) => x.k === S.obRole) || b.groups[0], all = g.ids.every((id) => isDone(id, d)), more = (S.obMore || {})['menu:' + g.k], l = more ? g.ids : g.ids.slice(0, 5);
  const undo = S.obUndo && S.obUndo.k === g.k ? `<button class="linkbtn" data-act="obroleundo">Annuler</button>` : '';
  return `<div class="obblk" data-obmenu="1"><b>${esc(b.title)}</b><p class="note" style="margin:0">Pour aider les membres du bureau et les coachs : leurs lignes comptent dans ta progression.</p>
  <div class="obrole"><label class="sr" for="obrole">Rôle</label><select id="obrole" data-obrole="1">${b.groups.map((x) => `<option value="${x.k}" ${x.k === g.k ? 'selected' : ''}>${esc(x.l)} · ${x.ids.filter((id) => isDone(id, d)).length} sur ${x.ids.length}</option>`).join('')}</select>
  ${all ? '<span class="obok">✓ C’est fait</span>' : `<button class="btn small ghost" data-act="obroledone" data-v="${g.k}">C’est fait</button>`}${undo}</div>
  <div class="list">${l.map((id) => line(id, d)).join('')}</div>${g.ids.length > 5 && !more ? `<button class="linkbtn" data-act="obmore" data-v="menu:${g.k}">${g.ids.length === 6 ? 'Voir la dernière ligne' : `Voir les ${g.ids.length - 5} autres`}</button>` : ''}${vidLink(g.k).replace('de ton rôle', 'de ce rôle')}</div>`;
}
// 5.15.0 · n° 240 : l'onboarding devient un panneau qui monte du bas, le site flouté derrière (remplace l'encart de l'Accueil).
// Petit d'abord (« Bienvenue », « De nouvelles missions »), puis « C'est parti » l'agrandit : rubriques repliables,
// « Mon compte » en tête, puis une rubrique par rôle ; une rubrique terminée se replie seule avec « Fait ».
function panelBlocks() {
  const bl = blocks(), tel = bl.find((b) => b.key === 'tel'), moi = bl.find((b) => b.key === 'moi');
  const compte = [...(tel ? tel.ids : []), ...(moi ? moi.ids : [])];
  const rest = bl.filter((b) => b.key !== 'tel' && b.key !== 'moi');
  return [...(compte.length ? [{ key: 'compte', title: 'Mon compte', ids: compte }] : []), ...rest];
}
// bêta 2.2.0 (chantier claude/76, lot 4) : sous les lignes d'un rôle, un lien vers la vidéo de ce rôle (tuto.html, nouvel onglet).
// Ce n'est pas une fiche : il ne compte pas dans la progression. Vice-président → vidéo du président ; communication et événements → gestionnaire.
const VID_OF = { president: 'president', coach: 'coach', parent: 'famille', joueur: 'joueur', supporteur: 'supporteur', tres: 'tresorier', sec: 'secretariat', dt: 'dt', gest: 'gestionnaire', vp: 'president', com: 'gestionnaire', evt: 'gestionnaire', sup: 'supporteur' };
export function videoOf(key) {
  const [r, f = ''] = String(key || '').split(':');
  if (r !== 'bureau') return VID_OF[r] || null;
  return /^Trésorier/.test(f) ? 'tresorier' : /^Secrétaire/.test(f) || f === 'Correspondant licences' ? 'secretariat' : f === 'Directeur technique' ? 'dt' : f === 'Vice-président' ? 'president'
    : ['Gestionnaire de l\'appli', 'Chargé de communication', 'Responsable événements'].includes(f) ? 'gestionnaire' : null;
}
const vidLink = (key) => { const v = videoOf(key); return v ? `<a class="btn small ghost obvid" href="tuto.html#${v}" target="_blank" rel="noopener" data-obvid="${v}">▶ Voir la vidéo de ton rôle</a>` : ''; };
function rubrique(b, d, open) {
  const all = b.ids.every((id) => isDone(id, d)), n = b.ids.filter((id) => isDone(id, d)).length;
  const lead = all ? `<span class="obrk ok" aria-hidden="true">✓</span>` : `<span class="obrk" aria-hidden="true">${n}/${b.ids.length}</span>`;
  const head = `<button class="obrh" data-act="obrub" data-k="${esc(b.key)}" aria-expanded="${open}">${lead}<span class="obrt">${esc(b.title)}${b.isNew ? ' <span class="pill wait">Nouveau</span>' : ''}</span>${all ? '<span class="pill ok">Fait</span>' : ''}<span class="obchev" aria-hidden="true">${open ? '▴' : '▾'}</span></button>`;
  if (!open) return `<div class="obrub${all ? ' done' : ''}">${head}</div>`;
  const body = b.menu ? menuBlock(b, d) : `<div class="list">${b.ids.map((id) => line(id, d)).join('')}</div>${vidLink(b.key)}`;
  return `<div class="obrub open">${head}<div class="obrb">${body}</div></div>`;
}
hooks.obHome = () => {
  if (!obActive()) return '';
  if (S.obShow) return '<span data-ob="1" hidden></span>'; // pendant « Me montrer », le panneau s'efface
  const d = doneSet(), bl = panelBlocks(), all = bl.flatMap((b) => b.ids), n = all.filter((id) => isDone(id, d)).length;
  const st = S.obPanel || (window.__OBCLOSED ? 'closed' : 'mini'); // __OBCLOSED : tests d'écran seulement
  if (st === 'closed') return `<button class="obpill" data-act="obpanel" data-v="open">Pour bien démarrer · ${n} sur ${all.length}</button><span data-ob="1" hidden></span>`;
  if (st === 'mini') {
    const isNew = n > 0 && bl.some((b) => b.isNew);
    const [k, t, p] = isNew ? ['Nouveau rôle', 'De nouvelles missions t’ont été attribuées', 'Un petit tuto t’explique par où commencer dans ton nouveau rôle.']
      : n === 0 ? ['Première connexion', 'Bienvenue sur mypocketclub', 'C’est ta première connexion. Voici un petit tour, en quelques minutes, pour bien démarrer dans ton club.']
      : ['Pour bien démarrer', 'Reprends où tu t’étais arrêté', `${n} sur ${all.length} faits. Il reste quelques étapes.`];
    return `<div class="obov" data-ob="1"><div class="obback" data-act="obpanel" data-v="closed"></div><section class="obpanel mini" role="dialog" aria-modal="true" aria-labelledby="obpt"><span class="obgrip" aria-hidden="true"></span>
    <span class="obkick">${k}</span><h2 id="obpt">${t}</h2><p>${p}</p><div class="btns"><button class="btn main" data-act="obpanel" data-v="open">${isNew ? 'Voir le tuto' : 'C’est parti'}</button><button class="btn ghost" data-act="obpanel" data-v="closed">Plus tard</button></div>
    <button class="linkbtn" data-act="obhide">Ne plus afficher</button></section></div>`;
  }
  const want = S.obOpen, firstTodo = bl.find((b) => !b.ids.every((id) => isDone(id, d)))?.key;
  const openKey = want !== undefined ? want : firstTodo;
  const rubs = bl.map((b) => rubrique(b, d, b.key === openKey));
  const pct = all.length ? Math.round((100 * n) / all.length) : 100;
  return `<div class="obov" data-ob="1"><div class="obback" data-act="obpanel" data-v="closed"></div><section class="obpanel open" role="dialog" aria-modal="true" aria-labelledby="obpt"><span class="obgrip" aria-hidden="true"></span>
  <div class="obph"><div style="flex:1"><h2 id="obpt">Pour bien démarrer</h2><span class="det">${n} sur ${all.length} faits</span></div><button class="linkbtn" data-act="obhide">Ne plus afficher</button><button class="obred" data-act="obpanel" data-v="closed" aria-label="Réduire le panneau">▾</button></div>
  <div class="obprog" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
  <div class="obrubs">${rubs.join('')}</div><p class="note" style="margin:0">Tu le retrouves dans Mon compte › Aide.</p></section></div>`;
};

// ---------- la fiche ----------
// 5.8.0 · n° 208 b : depuis l'encart, « Me montrer » seulement ; « Y aller » reste dans la FAQ (outil d'aide)
// n° 208 c : une ligne faite affiche « C'est fait » coché (jamais « Pas encore fait »)
function fichePage(id, faq) {
  const f = FICHES[id]; if (!f) return '<p class="empty">Fiche introuvable.</p>';
  const inClub = !!S.clubId && isActive(), ok = isDone(id), manual = doneSet().has(id) && !f.auto?.(), extra = txt(f.extra) || '', show = inClub && canShow(f); // bêta 1.0.1 · n° 259 : sans club, pas de « Me montrer »
  const shot = SHOTS.has(id) ? `<figure class="obshot"><button type="button" data-act="obzoom" data-id="${id}" aria-label="Agrandir la capture"><picture><source media="(min-width:960px)" srcset="img/faq/${id}-pc.jpg"><source media="(min-width:600px)" srcset="img/faq/${id}-tab.jpg"><img src="img/faq/${id}-tel.jpg" alt="Capture de l’écran : ${esc(f.q)}" loading="lazy"></picture></button><figcaption class="note">L’écran, zone à toucher en jaune</figcaption></figure>` : '';
  const done = !f.line ? '' : ok ? `<span class="obok" role="status">✓ C’est fait</span>${manual ? `<button class="linkbtn" data-act="obundo" data-id="${id}">Annuler</button>` : ''}` : `<button class="btn ${show ? 'ghost' : 'main'}" data-act="obdone" data-id="${id}">C’est fait</button>`;
  const noRole = !f.show || show ? '' : !inClub ? '<p class="note">« Me montrer » marchera quand tu seras dans un club.</p>' : '<p class="note">« Me montrer » sert à la personne qui a ce rôle : tu ne l’as pas dans ce club.</p>';
  return `<div class="card lift"><div class="kick">À quoi ça sert</div><p style="margin:0">${esc(byDevice(f.why))}</p></div>
  <div class="card"><div class="kick">Comment faire</div><ol class="obsteps">${stepsOf(f).map((s) => `<li>${esc(s)}</li>`).join('')}</ol>${shot}</div>${noRole}
  <div class="btns">${show ? `<button class="btn main" data-act="obshow" data-id="${id}">Me montrer</button>${faq ? `<button class="btn ghost" data-act="obgo" data-id="${id}">Y aller</button>` : ''}` : ''}${extra}${done}</div>`;
}
V310_VIEWS.obfiche = (v) => ({ head: header({ back: true, kicker: v.faq || FICHES[v.id]?.faq ? 'Aide' : 'Pour bien démarrer', title: esc(G(FICHES[v.id]?.q || 'Aide')) }), body: fichePage(v.id, v.faq || FICHES[v.id]?.faq) });

// ---------- FAQ (Mon compte › Aide) ----------
// 5.8.0 · n° 218 : questions rangées par profil, recherche en direct (sans redessiner la page)
const CARNET_IDS = ['C6', 'C8', 'C9', 'C10', 'C11', 'C12', 'C13'];
const FAQ_GROUPS = [
  ['Pour tout le monde', ['T1', 'T2', 'T3', 'T4', 'T5', 'K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7', 'K8', 'K14', 'K10', 'K15', 'K11', 'K12', 'K16', 'K13', 'K9', 'M1', 'E1']], ['Mes rôles', ['R1', 'R6', 'R2', 'R4', 'R5']],
  ['Rendez-vous', ['EVR2', 'EVR1', 'EVR3', 'EVR4']], // bêta 2.8.0
  ['Joueur', ['J1', 'J2', 'P6', 'P4']], ['Parent', ['P1', 'J1', 'P5', 'P6', 'P2', 'P3', 'P4']], ['Supporteur', ['S1', 'S2', 'S3']], ['Coach', ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C12', 'C20', 'C14', 'C15', 'C16', 'C17', 'C18', 'C8', 'C13', 'C9', 'C10', 'C11']],
  ['Président', ['PR6', 'C17', 'PR1', 'PR2', 'PR3', 'PR8', 'PR7', 'PR4', 'PR5']], ['Vitrine du club', ['VI6', 'VI1', 'VI2', 'VI3', 'VI4', 'VI5']], ['Trésorier', ['TR1', 'TR2', 'TR3', 'TR5', 'TR6', 'TR7', 'TR4']], ['Secrétaire et licences', ['SE1', 'SE2', 'SE3']],
  ['Contact rencontres', ['CR1', 'CR2', 'CR3', 'F1']], ['Directeur technique', ['DT1']], ['Gestionnaire de l’appli', ['GE1']], ['Vice-président', ['VP1']], ['Communication', ['COM1']], ['Événements', ['EV1']], ['Autres fonctions du bureau', ['B1']],
];
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
function faqPage() {
  const inClub = !!S.clubId && isActive(); // bêta 1.0.1 · n° 259 : sans club, seulement les questions pour tout le monde
  const horsSport = (id) => (!moduleOn('carnet') && CARNET_IDS.includes(id)) || (!moduleOn('classement') && id === 'K16'); // n° 385 : le président voit tout, sauf ce que son sport n'a pas
  const used = new Set(), mine = (id) => FICHES[id] && !horsSport(id) && (!inClub ? !FICHES[id].who : isPresident() || !FICHES[id].who || FICHES[id].who());
  const groups = FAQ_GROUPS.map(([t, ids]) => [t, ids.filter((id) => mine(id) && !used.has(id) && used.add(id))]).filter(([, l]) => l.length);
  return `<div class="btns"><button class="btn ghost" data-act="guide">Installer et notifications</button>${meta().hidden ? '<button class="btn ghost" data-act="obshowcard">Revoir « Pour bien démarrer »</button>' : ''}</div>
  <div class="field"><label for="faqq">Chercher une question</label><input id="faqq" type="search" data-faqq="1" value="${esc(S.faqQ || '')}" placeholder="Ex. appel, notifications, cotisation" autocomplete="off"></div>
  ${groups.map(([t, l]) => `<div class="faqgrp"><div class="sec"><h2>${esc(t)}</h2><span class="det">${l.length}</span></div><div class="card"><div class="list">${l.map((id) => `<button class="row" data-act="obfiche" data-faq="1" data-id="${id}" data-s="${esc(norm(G(FICHES[id].q) + ' ' + stepsOf(FICHES[id]).join(' ') + ' ' + t))}"><span class="g">${esc(G(FICHES[id].q))}</span><span class="chev"></span></button>`).join('')}</div></div></div>`).join('')}
  <p class="empty" data-faqnone="1" style="display:none">Aucune question ne correspond.</p>
  <p class="note">Une question sans réponse ? Écris à ${esc(BRAND.contact)}.</p>`;
}
function faqFilter() {
  const q = norm(S.faqQ || '').trim(); let any = false;
  // style.display plutôt que hidden : les lignes ont un display:flex qui l'emporterait
  document.querySelectorAll('.faqgrp').forEach((g) => { let n = 0; g.querySelectorAll('[data-s]').forEach((r) => { const on = !q || r.dataset.s.includes(q); r.style.display = on ? '' : 'none'; if (on) n++; }); g.style.display = n ? '' : 'none'; const c = g.querySelector('.det'); if (c) c.textContent = n; if (n) any = true; });
  const none = document.querySelector('[data-faqnone]'); if (none) none.style.display = any ? 'none' : '';
}
V310_VIEWS.faq = () => ({ head: header({ back: true, kicker: 'Mon compte', title: 'Aide' }), body: faqPage() });
hooks.helpAccount = () => `<button class="btn ghost" data-act="faq">${icon('msg', 20)}Aide : questions et « Pour bien démarrer »</button>`;

// ---------- « Me montrer » : la zone à toucher en jaune, étape par étape ----------
let showBar = null;
// premier élément visible qui correspond (sur ordinateur, les quatre carrés sont cachés : c'est le bloc « Mes rôles »)
const seen = (sel) => { if (!sel) return null; try { return [...document.querySelectorAll(sel)].find((x) => x.offsetParent !== null || x.getClientRects().length) || null; } catch { return null; } };
function clearShow(keep) { document.querySelectorAll('.ob-hl').forEach((x) => x.classList.remove('ob-hl')); document.querySelectorAll('.obsimbox').forEach((x) => x.remove()); if (showBar) { showBar.remove(); showBar = null; } if (!keep) { ringStop(); barSeen = false; document.documentElement.classList.remove('obshow'); } }
// ---------- 5.14.0 · n° 237 : cadre jaune, fond assombri, glissement doux, défilement jusqu'à l'élément (modèle : la présentation commerciale) ----------
// Le cadre (.ob-ring) est un élément à part, fixe, qui suit l'élément à toucher à chaque image ; l'élément garde seulement la classe .ob-hl.
// Il attend que le défilement soit fini (position stable) avant de se poser, et glisse d'un élément à l'autre (0,7 s ; tout de suite si l'animation est réduite).
let showRing = null, ringEl = null, ringReady = false, ringLast = '', ringStable = 0, ringApplied = '', ringRaf = 0, lastScroll = 0, barSeen = false;
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const markScroll = () => { lastScroll = performance.now(); };
document.addEventListener('scroll', markScroll, true);
addEventListener('resize', markScroll);
function ringHide() { if (showRing) showRing.classList.remove('in'); ringReady = false; ringLast = ''; ringStable = 0; }
function ringStop() { cancelAnimationFrame(ringRaf); ringRaf = 0; ringEl = null; ringReady = false; ringLast = ''; ringApplied = ''; ringStable = 0; if (showRing) { showRing.remove(); showRing = null; } }
const ringKick = () => { if (!ringRaf) ringRaf = requestAnimationFrame(ringFrame); };
// sur ordinateur, le bandeau est fixe dans la colonne de gauche, sous les onglets et « Mes rôles » (hors du fond assombri)
function sidePlace() {
  const tb = document.querySelector('.tb'); if (!tb || !showBar) return;
  const r = tb.getBoundingClientRect(), h = showBar.offsetHeight;
  const under = [...tb.children].reduce((m, c) => Math.max(m, c.getBoundingClientRect().bottom), r.top + 24) + 16;
  showBar.style.left = r.left + 16 + 'px'; showBar.style.width = Math.max(160, r.width - 32) + 'px';
  showBar.style.top = Math.max(8, Math.min(under, innerHeight - h - 8)) + 'px';
}
function ringFrame() {
  ringRaf = 0;
  const side = showBar && showBar.classList.contains('side');
  if (!ringEl && !side) return;
  ringRaf = requestAnimationFrame(ringFrame);
  if (side) sidePlace();
  const el = ringEl;
  if (!el || !el.isConnected) { if (showRing && showRing.classList.contains('in')) ringHide(); return; }
  const a = el.getBoundingClientRect(), p = 6, k = [a.left, a.top, a.width, a.height].map(Math.round).join();
  if (k === ringLast) ringStable++; else { ringStable = 0; ringLast = k; }
  if (!ringReady && ringStable >= 4 && a.width > 0) ringReady = true;
  if (!ringReady) return;
  if (!showRing) { showRing = document.createElement('div'); showRing.className = 'ob-ring fast'; showRing.setAttribute('aria-hidden', 'true'); document.body.appendChild(showRing); ringApplied = ''; }
  const shown = showRing.classList.contains('in');
  if (ringApplied !== k) {
    showRing.classList.toggle('fast', reduceMotion() || !shown || performance.now() - lastScroll < 250);
    Object.assign(showRing.style, { left: a.left - p + 'px', top: a.top - p + 'px', width: a.width + 2 * p + 'px', height: a.height + 2 * p + 'px' });
    ringApplied = k;
  }
  if (!shown) { void showRing.offsetWidth; showRing.classList.add('in'); }
}
// 5.8.0 · n° 208 j : « Étape 1 sur 2 · » suivi du texte de l'étape ; n° 208 a : à la fin, le bandeau reste avec « Revenir à la fiche »
function barHtml(f, id, st, cur, found) {
  const steps = stepsOf(f), n = steps.length;
  let head;
  if (st.end) head = isDone(id) ? 'C’est fait. Bravo !' : 'C’est tout ! Reviens à la fiche et touche « C’est fait » quand c’est fini.';
  else head = `Étape ${cur + 1} sur ${n} · ${esc(steps[cur])}${found ? '' : ' <span class="obbar-hint">(ouvre cet écran)</span>'}`;
  // n° 223 : la personne sait que ses touches ne changent rien
  if (!st.end && showOf(f).some((e) => e.sim || e.ex)) head += '<small class="obbar-sim">Exemple : rien n’est enregistré pendant « Me montrer ».</small>';
  const back = st.end || f.line ? `<button data-act="obfiche" data-id="${id}" class="btn small ink">Revenir à la fiche</button>` : '';
  return `<div class="obbar-q">${esc(G(f.q))}</div><b class="obbar-now">${head}</b><ol class="obbar-steps">${steps.map((t, k) => `<li class="${!st.end && k === cur ? 'on' : st.end || k < cur ? 'done' : ''}">${esc(t)}</li>`).join('')}</ol><div class="obbar-btns">${st.end ? back : ''}<button data-act="obstop" class="btn small ${st.end ? 'ghost' : 'ink'}">${st.end ? 'Fermer' : 'Arrêter'}</button></div>`;
}
// ---------- 5.9.0 · n° 222-223 : exemples et actions simulées pendant « Me montrer » ----------
const viewKey = () => JSON.stringify([S.tab, S.view?.type || '', S.view?.id || '', S.view?.tab || '', S.casq || '', S.ptab || '', (S.ftabs || {})[S.casq] || '']);
// une carte « Exemple » à la place d'une zone absente ; rien n'est enregistré, elle disparaît à l'écran suivant
function simEl(f, L, k, on) {
  let box = document.querySelector('.obsimbox');
  if (!box) { box = document.createElement('div'); box.className = 'obsimbox'; (document.querySelector('main.bd') || document.body).prepend(box); }
  const c = document.createElement('div'); c.className = 'card obsim'; c.dataset.obsim = k;
  c.innerHTML = `<span class="kick">Exemple · rien n’est enregistré</span><p class="note" style="margin:0">${esc(stepsOf(f)[L[k].s] || '')}</p><button type="button" class="btn small ${on ? 'main' : 'ghost'}">${esc(L[k].ex)}</button>`;
  box.appendChild(c); return c.querySelector('button');
}
// liste d'exemple (noms inventés) pour l'import : jamais importée
const EX_LIST = 'Prénom;Nom;Né le\nLéa;EXEMPLE;12/03/2016\nTom;EXEMPLE;05/09/2016\nInès;EXEMPLE;21/01/2017';
function fillImport() { const I = S.imp; if (!I || I.rows || I.map || (I.text || '').trim()) return; I.text = EX_LIST; I.ob = true; const t = document.getElementById('imt'); if (t) t.value = EX_LIST; }
const dropImp = () => { if (S.imp?.ob) S.imp = null; };
const block = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
// les touches qui changeraient quelque chose sont arrêtées ici, avant l'application (phase de capture)
function simGuard(e) {
  const t = e.target; if (!t?.closest) return;
  if (e.type === 'click' && !S.obShow && S.imp?.ob && t.closest('[data-act=impok]')) { block(e); toast('Cette liste est un exemple : rien n’est enregistré.'); return; }
  const s = S.obShow; if (!s) return;
  const f = FICHES[s.id]; if (!f) return; const L = showOf(f);
  if (e.type === 'click' && t.matches('#imf, #imo')) { block(e); fillImport(); render(true); toast('Exemple : une liste est chargée. Touche « Vérifier la liste ».'); return; }
  const ph = t.closest('[data-obsim]');
  let k = ph ? +ph.dataset.obsim : -1;
  // un champ à remplir n'est pas arrêté : seuls les boutons, cases et envois le sont
  const act = e.type === 'submit' || t.closest('button, [data-act], label, input[type=checkbox], input[type=radio], input[type=submit]');
  if (k < 0 && act) for (let x = 0; x < L.length; x++) {
    if (!L[x].sim) continue; const q = selOf(L[x]); if (!q) continue;
    let hit = false; try { hit = e.type === 'submit' ? t.matches(q) || !!t.querySelector(q) : !!t.closest(q); } catch { /* sélecteur non pris en charge */ }
    if (hit) { k = x; break; }
  }
  if (k < 0) { if (e.type === 'click' && t.closest('[data-act=impcheck]')) fillImport(); return; }
  block(e);
  toast('Exemple : rien n’est enregistré pendant « Me montrer ».');
  if (s.end) return;
  if (k >= L.length - 1) s.end = true; else { s.i = k + 1; s.wait = true; }
  setTimeout(paintShow, 0);
}
document.addEventListener('click', simGuard, true);
document.addEventListener('submit', simGuard, true);
// ---------- 5.9.0 · n° 221 : le retour (flèche ou téléphone) pendant « Me montrer » ramène à la fiche ----------
function backToFiche() {
  const r = S.obRet; S.obShow = null; clearShow(); dropImp(); S.obRet = null;
  S.view = { type: 'obfiche', id: r.id, faq: !!r.faq }; S.stack = r.stack || []; S.noStack = true; render();
}
hooks.obBack = () => { if (S.obShow && S.obRet) { backToFiche(); return true; } return false; };
// 5.9.1 : la zone doit rester au-dessus du bandeau jaune (sa vraie hauteur), sinon il la cache (retour de Gaël sur « Vérifier la liste »)
const inView = (el) => { const r = el.getBoundingClientRect(), b = showBar && !showBar.classList.contains('side') ? showBar.getBoundingClientRect().top : innerHeight - 140; return r.top >= 60 && r.bottom <= Math.min(b, innerHeight - 140) - 12; };
// bêta 1.18.0 : un onglet sorti de l'écran sur le côté (rangée d'onglets qui défile, sur téléphone)
const inViewX = (el) => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; };
function paintShow() {
  const s = S.obShow; clearShow(!!s); if (!s) return;
  const f = FICHES[s.id], L = showOf(f); if (!L.length) { S.obShow = null; clearShow(); return; }
  document.documentElement.classList.add('obshow'); // téléphone : de la place sous la page pour que le bas défile au-dessus du bandeau
  const noRing = () => { ringEl = null; ringHide(); ringKick(); };
  showBar = document.createElement('div'); showBar.className = 'obbar' + (s.end ? ' end' : '') + (barSeen ? '' : ' enter'); barSeen = true;
  // sur ordinateur, le bandeau vertical se range dans la colonne de gauche, sous les onglets et « Mes rôles »
  // 5.15.2 : plus de bandeau vertical dans la colonne de gauche (il cachait les onglets et les rôles à toucher) : en bas, comme sur tablette
  const side = false;
  if (side) showBar.classList.add('side');
  const put = () => { document.body.appendChild(showBar); if (side) sidePlace(); noRingIf(); };
  let ringOn = false; const noRingIf = () => { if (!ringOn) noRing(); else ringKick(); };
  if (s.end) { showBar.innerHTML = barHtml(f, s.id, s, 0, true); put(); return; }
  // l'étape la plus avancée visible ; sur un même écran (« + »), on avance au toucher
  const vis = L.map((e) => seen(selOf(e)));
  // n° 222 : l'écran attendu est ouvert, mais la zone n'y est pas (aucune demande, aucun match…) : un exemple à sa place
  const key = viewKey();
  if (s.wait) { s.key = key; s.wait = false; }
  if (!s.sim || s.sim.key !== key) s.sim = { key, ks: [] };
  s.sim.ks.forEach((k) => { if (!vis[k]) vis[k] = simEl(f, L, k, false); });
  let j = -1; for (let k = L.length - 1; k >= 0; k--) if (vis[k]) { j = k; break; }
  if (s.key === key && s.i === j + 1 && s.i < L.length && !vis[s.i] && L[s.i].ex) { s.sim.ks.push(s.i); vis[s.i] = simEl(f, L, s.i, true); j = s.i; }
  if (L[Math.min(s.i, L.length - 1)].sel === '#imt' && vis[s.i]) fillImport();
  if (j < 0) { showBar.innerHTML = barHtml(f, s.id, s, L[Math.min(s.i, L.length - 1)].s, false); put(); return; }
  // les étapes restantes, sur ce même écran, n'y sont pas (rien à relancer, par exemple) : c'est la fin
  if (s.i > j && L.slice(j + 1).every((e) => e.same)) { s.end = true; showBar.classList.add('end'); showBar.innerHTML = barHtml(f, s.id, s, 0, true); put(); return; }
  let g = j; for (let k = j; k > 0 && L[k].same; k--) if (vis[k - 1]) g = k - 1;
  const cur = s.i >= g && s.i <= j && vis[s.i] ? s.i : g; s.i = cur;
  const el = vis[cur]; el.classList.add('ob-hl');
  showBar.innerHTML = barHtml(f, s.id, s, L[cur].s, true);
  ringOn = true; ringEl = el; put();
  // n° 237 : hors écran, on fait défiler en douceur ; le cadre attend la fin du défilement avant de se poser
  if (!inView(el)) { ringHide(); el.scrollIntoView({ block: 'center', inline: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' }); }
  else if (!inViewX(el)) { ringHide(); el.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' }); }
  // au toucher : l'étape suivante (sur le même écran, la prochaine zone présente) ; après la dernière, le bandeau de fin
  const next = () => { if (S.obShow !== s || s.i !== cur) return; let n = cur + 1; while (n <= j && !vis[n] && L[n].same) n++; if (n > L.length - 1) s.end = true; else { s.i = n; s.wait = true; } setTimeout(paintShow, 250); };
  el.addEventListener('click', next, { once: true, capture: true });
  if (L[cur].z) el.addEventListener('focusin', next, { once: true });
}
// « Y aller » (FAQ, captures) refait les étapes à la place de la personne et entoure la dernière zone atteinte
const tick = () => new Promise((r) => setTimeout(r, 120));
export async function goFiche(id) {
  const f = FICHES[id]; if (!f?.show || !canShow(f)) return false;
  const L = showOf(f), last = L.length - 1, clicked = new Set();
  // pendant le trajet, pas d'entourage (sinon nos propres touches feraient avancer le bandeau)
  S.obShow = null; clearShow(); S.view = null; S.stack = []; S.tab = 0; S.noStack = true; render(); await tick();
  for (let n = 0; n < 16; n++) {
    let k = -1, el = null; for (let x = last; x >= 0; x--) { el = seen(selOf(L[x])); if (el) { k = x; break; } }
    if (k < 0 || k === last) break;
    // sur un même écran, on passe les zones sans les toucher
    let m = k; while (m < last && L[m + 1].same && seen(selOf(L[m + 1]))) m++;
    if (m === last || L[k].z || clicked.has(el)) break;
    clicked.add(el); el.click(); await tick(); await tick();
  }
  let at = 0; for (let x = last; x >= 0; x--) if (seen(selOf(L[x]))) { at = x; break; }
  S.obShow = { id, i: at, wait: true }; paintShow();
  return !!document.querySelector('.ob-hl');
}
hooks.obAfter = () => {
  // coches automatiques à la visite (ouvrir un groupe, l'onglet Équipe, son espace…)
  const d = doneSet(); let add = [];
  for (const [id, f] of Object.entries(FICHES)) if (f.visit && !d.has(id) && f.visit(S.view, S.tab)) add.push(id);
  if (add.length && S.me) saveMeta({ done: [...d, ...add] });
  setTimeout(paintShow, 0);
  if (S.view?.type === 'faq') setTimeout(faqFilter, 0);
};

Object.assign(ACTIONS, {
  obfiche: (el, d) => { if (S.obRet && S.obRet.id === d.id && S.obShow) return backToFiche(); S.obShow = null; clearShow(); dropImp(); S.obRet = null; S.view = { type: 'obfiche', id: d.id, faq: d.faq === '1' }; render(); },
  obmore: (el, d) => { S.obMore = { ...(S.obMore || {}), [d.v]: true }; render(true); },
  obdone: (el, d) => { S.obShow = null; clearShow(); saveMeta({ done: [...doneSet(), d.id] }); toast('C’est noté.'); const v = (S.stack || []).pop() || null; S.view = v; S.noStack = true; render(); },
  obundo: (el, d) => { S.obShow = null; clearShow(); const s = doneSet(); s.delete(d.id); saveMeta({ done: [...s] }); render(true); },
  // n° 208 i : « C'est fait » sur un rôle du menu valide toutes ses lignes ; « Annuler » rétablit la liste d'avant
  obroledone: (el, d) => { const g = ROLE_MENU.find(([k]) => k === d.v); if (!g) return; const prev = [...doneSet()]; S.obUndo = { k: d.v, prev }; saveMeta({ done: [...new Set([...prev, ...g[2].filter((id) => !isDone(id))])] }); toast(`Lignes « ${g[1]} » cochées.`); render(true); },
  obroleundo: () => { if (!S.obUndo) return; saveMeta({ done: S.obUndo.prev }); S.obUndo = null; render(true); },
  obpanel: (el, d) => { S.obPanel = d.v; if (d.v === 'open') S.obOpen = undefined; render(true); },
  obrub: (el, d) => { S.obOpen = el.getAttribute('aria-expanded') === 'true' ? null : d.k; render(true); },
  obhide: () => { S.obPanel = null; saveMeta({ hidden: true }); toast('Masqué. Tu le retrouves dans Mon compte › Aide.'); render(true); },
  obshowcard: () => { S.obPanel = 'open'; saveMeta({ hidden: false }); S.view = null; S.stack = []; S.tab = 0; render(); },
  obshow: (el, d) => { S.obRet = { id: d.id, faq: S.view?.faq, stack: [...(S.stack || [])] }; S.obShow = { id: d.id, i: 0 }; S.view = null; S.stack = []; S.tab = 0; S.noStack = true; render(); },
  obstop: () => { S.obShow = null; S.obRet = null; clearShow(); if (S.imp?.ob) { S.imp = null; render(true); } },
  faq: () => { S.obShow = null; clearShow(); S.faqQ = ''; S.view = { type: 'faq' }; render(); },
  obgo: async (el, d) => { S.obRet = { id: d.id, faq: S.view?.faq, stack: [...(S.stack || [])] }; if (!(await goFiche(d.id))) toast('Cet écran n’est pas accessible avec tes rôles actuels.'); },
  obzoom: (el, d) => {
    if (innerWidth >= 960) return;
    const z = document.createElement('div'); z.className = 'obzoom'; z.setAttribute('role', 'dialog'); z.setAttribute('aria-label', 'Capture agrandie');
    z.innerHTML = `<img src="img/faq/${d.id}-tel.jpg" alt=""><button class="btn ink small">Fermer</button>`;
    z.addEventListener('click', () => z.remove()); document.body.appendChild(z);
  },
});
document.addEventListener('input', (e) => { if (e.target?.dataset?.faqq) { S.faqQ = e.target.value; faqFilter(); } });
document.addEventListener('change', (e) => { if (e.target?.dataset?.obrole) { S.obRole = e.target.value; S.obUndo = null; render(true); } });

// ---------- n° 164 · justificatif d'adhésion (comité d'entreprise) ----------
// 5.7.0 : le bouton de la fiche joueur ouvre le formulaire du n° 204 (js/v57.js)
const eur = (n) => (+n).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
export function attestationPdf(d, now = new Date()) {
  const pdf = new Pdf(), L = 20, R = 190, W = R - L; let y = 30;
  pdf.text(L, y, d.club, { size: 18, bold: true }); y += 7;
  if (d.city) { pdf.text(L, y, d.city, { size: 10, color: '#4A5068' }); y += 6; }
  pdf.text(L, y, 'Association sportive · ' + (d.sport || ''), { size: 10, color: '#4A5068' }); y += 18;
  pdf.text(105, y, 'JUSTIFICATIF D’ADHÉSION', { size: 15, bold: true, align: 'center' }); y += 7;
  pdf.text(105, y, 'Saison ' + d.season, { size: 11, align: 'center', color: '#4A5068' }); y += 16;
  const who = `${d.first_name} ${d.last_name}`, born = d.birth_date ? ', né(e) le ' + new Date(d.birth_date).toLocaleDateString('fr-FR') : '';
  y = pdf.para(L, y, `Je soussigné(e) ${d.signer}, ${d.signer_role.toLowerCase()} de l’association ${d.club}, atteste que ${who}${born}, est adhérent(e) de l’association pour la saison ${d.season}${d.team ? ' (équipe ' + d.team + ')' : ''}.`, W, { size: 11 }) + 6;
  y = pdf.para(L, y, `Au titre de cette adhésion, la somme totale de ${eur(d.paid)} a été versée à l’association :`, W, { size: 11 }) + 4;
  for (const x of d.payments || []) { pdf.text(L + 6, y, `· ${new Date(x.paid_at).toLocaleDateString('fr-FR')} : ${eur(x.amount)}${x.method ? ' (' + x.method + ')' : ''}`, { size: 10.5 }); y += 6; }
  y += 6;
  y = pdf.para(L, y, 'Attestation délivrée à la demande de l’intéressé(e) ou de son représentant légal, pour servir et valoir ce que de droit, notamment auprès d’un comité social et économique.', W, { size: 10.5, color: '#4A5068' }) + 14;
  pdf.text(L, y, `Fait le ${now.toLocaleDateString('fr-FR')}`, { size: 11 }); y += 8;
  pdf.text(L, y, `${d.signer}, ${d.signer_role.toLowerCase()}`, { size: 11, bold: true }); y += 6;
  pdf.text(L, y, 'Signature et cachet de l’association :', { size: 10, color: '#4A5068' });
  pdf.rect(L, y + 3, 70, 28, null, '#D8DCEA');
  pdf.text(L, 285, `Document établi avec ${BRAND.name} à partir des versements notés par le club.`, { size: 8.5, color: '#4A5068' });
  return pdf.bytes();
}
// 5.8.0 · outil des captures (tools/captures_faq.py) : jusqu'où « Y aller » est arrivé
export const obProgress = (id) => { const L = showOf(FICHES[id] || {}), s = S.obShow; return { at: s && s.id === id ? s.i : null, last: L.length - 1, reached: !!s && s.id === id && s.i === L.length - 1 && !!document.querySelector('.ob-hl') }; };

// bêta 2.9.10 · n° 358 : le référent n'a pas le Carnet du coach (séances, tactiques, exercices, IA, dictée) ni « Mes heures » : ces fiches ne lui sont pas montrées
for (const id of CARNET_IDS) {
  const f = FICHES[id]; if (!f) continue;
  const w = f.who; f.who = () => (!w || w()) && moduleOn('carnet') && (fullCoach() || isBoard());
}
