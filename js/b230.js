// mypocketclub · bêta 2.3.0 (Gaël, 5 décembre 2026, 10 h 42 ; chantier claude/79, n° 345)
//   Rendre public un rendez-vous : interrupteur « Rendre public » à la création et dans « Modifier » (jamais coché d'office) ;
//   matchs, plateaux, tournois et événements, jamais un entraînement ni « Personnes choisies » ; seulement si la vitrine est en ligne
//   (tout est vérifié par la base, script beta_2_3_0.sql). Public = sur la vitrine du club (bloc « À venir au club », fiche #ev=…).
//   Page du rendez-vous : cadre « Public » avec « Partager » (menu du téléphone), Facebook et WhatsApp sur ordinateur,
//   « Copier le lien », « Télécharger l'affiche » ; ceux qui gèrent le rendez-vous le retirent (« Ne plus le rendre public »).
// bêta 2.9.13 · n° 361 (point « Légal » du 10 décembre) : avec une affiche, case d'accord « aucun enfant reconnaissable, ou
//   ses parents sont d'accord », jamais cochée d'office ; sans elle, pas de publication. L'accord vaut pour CETTE affiche
//   (events.public_consent_image), daté et signé par la base ; une autre affiche demande un nouvel accord.
import { S, sb, esc, run, toast, render, refresh, hooks, ACTIONS, armed, isArmed, fmtDay } from './core.js';
import { canManageEvent } from './agenda.js';
import { imgUrl } from './b210.js';
import { icon } from './ui.js';

const NO_PUBLIC = ['Entraînement'];
export const publicAllowed = (type, aud) => !NO_PUBLIC.includes(type) && aud !== 'people';
const vit = () => (hooks.vitData ? hooks.vitData() : undefined); // undefined = encore en lecture ; null = pas de vitrine
const pageUrl = (slug) => new URL('./' + slug, location.href.split('#')[0].replace(/[^/]*$/, '')).href;
export const eventLink = (e) => { const v = vit(); return v?.slug ? pageUrl(v.slug) + '#ev=' + e.id : ''; };
const canShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';
const when = (e) => { const d = new Date(e.starts_at); const h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ').replace(/ h 00$/, ' h'); return fmtDay(e.starts_at) + (e.all_day ? '' : ' à ' + h); };
const shareText = (e) => [e.title, when(e), (e.place || '').split(',')[0].trim()].filter(Boolean).join(' · ');

hooks.evImgUrl = imgUrl; // les affiches des rendez-vous publics dans l'onglet Club (vitrine dans l'application)

// ---------- formulaire : interrupteur « Rendre public » (sous l'image et la discussion) ----------
const prevExtra = hooks.evFormExtra;
hooks.evFormExtra = (f) => {
  const h = prevExtra ? prevExtra(f) : '';
  if (!publicAllowed(f.type, f.aud)) return h;
  const e0 = f.id ? S.events.find((x) => x.id === f.id) : null, v = vit();
  if (v && !v.enabled && !e0?.is_public) return h + `<p class="note">${icon('share', 16)} Pour le rendre public et le partager sur les réseaux, mets d’abord la vitrine du club en ligne (Président › Vitrine).</p>`;
  const on = f.evpublic !== undefined ? f.evpublic : !!e0?.is_public;
  const newImg = !!f.imgBlob, img = newImg || (!f.imgDel && !!e0?.image_path);
  // l'accord déjà donné vaut pour l'affiche en place ; une nouvelle affiche demande de cocher à nouveau
  const ok = f.evconsent !== undefined ? f.evconsent : (!newImg && !!e0?.image_path && e0.public_consent_image === e0.image_path);
  const consent = img ? `<label class="check evconsent"><input type="checkbox" name="evconsent" ${ok ? 'checked' : ''}><span><b>Aucun enfant n’est reconnaissable sur l’affiche, ou ses parents sont d’accord</b><br><span class="det">Obligatoire pour rendre public avec cette affiche. Ton accord est gardé avec le rendez-vous.</span></span></label>` : '';
  return h + `<div class="card flat evpub"><input type="hidden" name="evpublicbox" value="1"><label class="check"><input type="checkbox" name="evpublic" ${on ? 'checked' : ''}><span><b>Rendre public</b><br><span class="det">Visible par tout le monde sur la vitrine du club, avec l’affiche, la date et le lieu. Pas de photo d’enfant sans l’accord de ses parents.</span></span></label>${consent}</div>`;
};

// ---------- après l'enregistrement : publié ou retiré ----------
const prevAfter = hooks.evAfterSave;
hooks.evAfterSave = async (eid, f) => {
  let changed = prevAfter ? await prevAfter(eid, f) : false;
  const e = S.events.find((x) => x.id === eid);
  if (!e || !f || !f.evpublicBox) return changed;
  const img = e.image_path || null, asked = !!f.evpublic && publicAllowed(e.type, e.audience);
  // n° 361 : avec une affiche, pas de publication sans l'accord coché pour cette affiche
  const want = asked && (!img || !!f.evconsent);
  const patch = { is_public: want };
  if (want && img) patch.public_consent_image = img;
  // la base a pu retirer le rendez-vous de la vitrine quand l'affiche a changé : on renvoie toujours si l'accord porte sur une autre affiche
  if (want !== !!e.is_public || (want && img && e.public_consent_image !== img) || (asked && !want)) {
    const msg = asked && !want ? 'Pas rendu public : coche l’accord des parents pour l’affiche, puis enregistre à nouveau.'
      : want ? 'Rendez-vous public : il est sur la vitrine du club, tu peux le partager.' : 'Rendez-vous retiré de la vitrine.';
    if (await run(sb.from('events').update(patch).eq('id', e.id), msg)) {
      e.is_public = want; if (patch.public_consent_image) e.public_consent_image = img; changed = true; if (hooks.vitInReset) hooks.vitInReset();
    }
  }
  return changed;
};

// ---------- page du rendez-vous : cadre « Public » et partage ----------
hooks.evPublic = (e) => {
  if (!e?.is_public || e.cancelled) return '';
  const link = eventLink(e), man = canManageEvent(e), k = 'evunpub' + e.id, img = !!e.image_path;
  const since = e.public_at ? `Sur la vitrine du club depuis le ${esc(fmtDay(e.public_at))}` : 'Sur la vitrine du club';
  const btns = canShare()
    ? `<button class="btn small main" data-act="evshare" data-id="${e.id}">${icon('share', 18)}Partager</button>`
    : `<a class="btn small ghost" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}" target="_blank" rel="noopener">Facebook</a><a class="btn small ghost" href="https://wa.me/?text=${encodeURIComponent(shareText(e) + ' ' + link)}" target="_blank" rel="noopener">WhatsApp</a>`;
  return `<div class="card evpubc"><div class="row" style="gap:10px;align-items:center"><span class="pill ok">Public</span><span class="det" style="flex:1">${since}</span></div>
  ${link ? `<div class="btns">${btns}<button class="btn small ${canShare() ? 'ghost' : 'main'}" data-act="evcopy" data-id="${e.id}">Copier le lien</button>${img ? `<button class="btn small ghost" data-act="evposter" data-id="${e.id}">${icon('down', 18)}Télécharger l’affiche</button>` : ''}</div>
  <p class="note" style="margin:0">Instagram et TikTok : ${img ? 'télécharge l’affiche, puis mets le lien dans ta publication' : 'mets le lien dans ta publication'}.</p>` : '<p class="note" style="margin:0">Le lien arrive…</p>'}
  ${man ? `<button class="linkbtn" style="align-self:flex-start" data-act="evunpub" data-id="${e.id}">${isArmed(k) ? 'Confirmer : ne plus le rendre public' : 'Ne plus le rendre public'}</button>` : ''}</div>`;
};

Object.assign(ACTIONS, {
  evshare: async (el, d) => {
    const e = S.events.find((x) => x.id === d.id), url = e && eventLink(e); if (!url) return;
    try { await navigator.share({ title: e.title, text: shareText(e), url }); } catch (er) { /* partage annulé */ }
  },
  evcopy: async (el, d) => {
    const e = S.events.find((x) => x.id === d.id), url = e && eventLink(e); if (!url) return;
    try { await navigator.clipboard.writeText(url); toast('Lien copié : colle-le dans ta publication ou ton message.'); }
    catch (er) { window.prompt('Copie ce lien :', url); }
  },
  evposter: async (el, d) => {
    const e = S.events.find((x) => x.id === d.id), u = e?.image_path && imgUrl(e.image_path);
    if (!u) return toast('L’affiche arrive : réessaie dans un instant.');
    try {
      const b = await (await fetch(u)).blob(), a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = (e.title || 'affiche').replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60) + '.jpg';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (er) { window.open(u, '_blank', 'noopener'); }
  },
  evunpub: async (el, d) => {
    if (!armed('evunpub' + d.id)) return;
    if (await run(sb.from('events').update({ is_public: false }).eq('id', d.id), 'Rendez-vous retiré de la vitrine.')) { if (hooks.vitInReset) hooks.vitInReset(); await refresh(); }
  },
});
