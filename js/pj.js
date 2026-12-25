// mypocketclub · bêta 2.9.18 · n° 372 (Gaël, 25 décembre 2026) : aperçu des images et des pièces jointes dans les messages.
// Image : miniature (réduite sur l'appareil à l'envoi), chargée seulement quand elle arrive à l'écran ; un toucher l'ouvre en grand.
// PDF, Word, Excel, texte : une carte avec le type, le nom et la taille. Image illisible par le navigateur (HEIC) : la carte.
// Accès : mêmes règles que le fichier (membres du groupe) ; la miniature est rangée dans le dossier du groupe.
import { sb, esc, hooks } from './core.js';

const BUCKET = 'message-files', KEEP = 50 * 60e3, OLD_MAX = 3 * 1048576; // lien signé 1 h ; ancienne image sans miniature : montrée jusqu'à 3 Mo
export const kb = (n) => (n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' Ko');
const urls = new Map(), bad = new Set(), local = new WeakMap();
const isImg = (f) => /^image\//.test(f.type || '') || /\.(png|jpe?g|gif|webp|avif|heic|heif)$/i.test(f.name || '');
const heic = (f) => /hei[cf]/i.test((f.type || '') + ' ' + (f.name || ''));
const mini = (f) => (!isImg(f) ? '' : f.thumb || (!heic(f) && (f.size || 0) <= OLD_MAX ? f.path : ''));
const kind = (f) => { const x = (/\.([a-z0-9]{1,5})$/i.exec(f.name || '') || [])[1] || ''; return isImg(f) ? 'IMG' : /^docx?$/i.test(x) ? 'DOC' : /^xlsx?$/i.test(x) ? 'XLS' : x.toUpperCase().slice(0, 4) || '?'; };
const card = (f) => `<button type="button" class="file" data-act="msgfile" data-path="${esc(f.path)}" data-name="${esc(f.name)}"><i class="fext" aria-hidden="true">${esc(kind(f))}</i><span>${esc(f.name)}</span> <small>${kb(f.size || 0)}</small></button>`;
export function fileHtml(f) {
  const m = mini(f); if (!m || bad.has(m)) return card(f);
  const u = urls.get(m), r = f.w && f.h ? Math.min(1.8, Math.max(0.7, f.w / f.h)) : 4 / 3;
  return `<button type="button" class="fimg" data-act="msgfile" data-path="${esc(f.path)}" data-name="${esc(f.name)}" data-size="${+f.size || 0}" data-mini="${esc(m)}" style="aspect-ratio:${r.toFixed(3)}" aria-label="Ouvrir l’image ${esc(f.name)}">${u && u.until > Date.now() ? `<img src="${esc(u.url)}" alt="">` : ''}</button>`;
}
// Avant l'envoi : miniature ou carte, à côté de « Retirer »
export function attHtml(f, i) {
  let u = ''; if (isImg(f) && !heic(f)) { u = local.get(f); if (!u) { u = URL.createObjectURL(f); local.set(f, u); } }
  return `<span class="attone">${u ? `<img src="${esc(u)}" alt="">` : `<i class="fext" aria-hidden="true">${esc(kind(f))}</i>`}<span class="g">${esc(f.name)}<small>${kb(f.size || 0)}</small></span><button type="button" class="linkbtn" data-act="attrm" data-i="${i}" aria-label="Retirer ${esc(f.name)}">Retirer</button></span>`;
}
export const dropAtt = (l) => l.forEach((f) => { const u = local.get(f); if (u) { URL.revokeObjectURL(u); local.delete(f); } });
// Miniature JPEG de 640 px au plus ; impossible (HEIC, image abîmée, envoi refusé) : le message part sans, avec la carte
export async function uploadMini(groupId, f) {
  if (!isImg(f)) return {};
  try {
    const img = await createImageBitmap(f), k = Math.min(1, 640 / Math.max(img.width, img.height)), w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h); img.close?.();
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.8)); if (!blob) return {};
    const thumb = `${groupId}/${crypto.randomUUID()}-mini.jpg`, { error } = await sb.storage.from(BUCKET).upload(thumb, blob, { contentType: 'image/jpeg', upsert: false });
    return error ? {} : { thumb, w, h };
  } catch { return {}; }
}

// ---------- chargement à l'arrivée à l'écran ----------
let obs = null, wait = new Set(), timer = 0;
const toCard = (b) => { bad.add(b.dataset.mini); const t = document.createElement('template'); t.innerHTML = card({ path: b.dataset.path, name: b.dataset.name, size: +b.dataset.size, type: 'image/' }); b.replaceWith(t.content.firstElementChild); };
const put = (b, url) => { if (b.querySelector('img')) return; const i = new Image(); i.alt = ''; i.onerror = () => toCard(b); i.src = url; b.append(i); };
async function load() {
  const l = [...wait]; wait = new Set(); timer = 0;
  try {
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(l, 3600); if (error) return; // pas de réseau : la case reste, un prochain dessin réessaie
    (data || []).forEach((x) => {
      if (x.signedUrl) urls.set(x.path, { url: x.signedUrl, until: Date.now() + KEEP });
      document.querySelectorAll('.fimg[data-mini]').forEach((b) => { if (b.dataset.mini === x.path) { if (x.signedUrl) put(b, x.signedUrl); else toCard(b); } });
    });
  } catch { /* un prochain dessin réessaie */ }
}
const want = (b) => { wait.add(b.dataset.mini); if (!timer) timer = setTimeout(load, 40); };
export function hydrate() {
  if (obs) obs.disconnect();
  const l = [...document.querySelectorAll('.fimg[data-mini]')]; if (!l.length) return;
  l.forEach((b) => { const i = b.querySelector('img'); if (i) i.onerror = () => toCard(b); });
  const todo = l.filter((b) => !b.querySelector('img')); if (!todo.length) return;
  if (!('IntersectionObserver' in window)) return todo.forEach(want);
  obs = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { obs.unobserve(e.target); want(e.target); } }), { rootMargin: '200px' });
  todo.forEach((b) => obs.observe(b));
}
hooks.pjAfter = hydrate;
