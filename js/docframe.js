// bêta 2.9.0 · n° 280 (Gaël, 7 décembre : « comme sur les convocations ou autres, juste un en-tête pied de page mpc ») :
// le même en-tête (blason, nom et couleurs du club ; sinon la charte mypocketclub) et le même pied de page (logo mypocketclub,
// « créé et généré avec mypocketclub », date, référence) que la convocation, pour les autres documents imprimés.
// Rien de plus : pas de message de pub. Le contenu reste propre à chaque document (o.body, o.css).
// bêta 2.9.13 · n° 363 (point « Légal » du 10 décembre) : o.confidential = un document avec des noms de personnes
//   (feuille de présences, bilan des comptes) : « Document interne du club · données personnelles · ne pas diffuser » en pied de page.
// Utilisé par : séance imprimée et feuille de présences (coach.js), bilan des comptes (b260.js).
// Pas ici : la convocation (modèle d'origine), les stats d'équipe (déjà au modèle, statspdf.js), le devis (document de
// mypocketclub, son propre modèle), l'attestation de paiement (avis « Légal » attendu avant de changer sa mise en page).
import { BRAND } from '../config.js';
import { esc, contrast } from './core.js';
import { crest, ballSrc } from './ui.js';

const abs = (u) => { try { return new URL(u, location.href).href; } catch { return u; } };
export const tint = (hex, k = 0.9) => { const n = parseInt(String(hex).slice(1), 16), m = (v) => Math.round(v + (255 - v) * k); return '#' + [m(n >> 16), m((n >> 8) & 255), m(n & 255)].map((v) => v.toString(16).padStart(2, '0')).join(''); };
export const colorsOf = (c) => { const c1 = /^#[0-9a-f]{6}$/i.test(c?.color1 || '') ? c.color1 : '#2F5BFF', c2 = /^#[0-9a-f]{6}$/i.test(c?.color2 || '') ? c.color2 : '#FFC93C'; return { c1, c2, soft: tint(c1), head: contrast(c1, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#11162E' }; };
export const docRef = (prefix, name, now = new Date()) => `${prefix}-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${String(name || '').normalize('NFD').replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase() || 'CLUB'}`;

// o = { club, title, tag, body, css, ref, made ('Document créé et généré'), now, print, landscape, confidential }
export const CONFIDENTIAL = 'Document interne du club · données personnelles · ne pas diffuser';
export function docPage(o) {
  const c = o.club || {}, { c1, c2, soft, head } = colorsOf(c), now = o.now || new Date();
  const logo = c.logo ? `<span class="lg">${crest(c, 58, c1)}</span>` : `<span class="lg"><img src="${abs(ballSrc(c.sport))}" width="58" height="58" alt=""></span>`;
  const W = o.landscape ? 297 : 210, H = o.landscape ? 210 : 297;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(o.title || 'Document')}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,800&family=DM+Sans:wght@400;500;700&display=swap">
<style>@page{size:A4${o.landscape ? ' landscape' : ''};margin:0}*{box-sizing:border-box}body{margin:0;font-family:'DM Sans',Arial,sans-serif;color:#11162E;font-size:13px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{width:${W}mm;min-height:${H}mm;display:flex;flex-direction:column}
.hd{background:${c1};color:${head};padding:14mm 14mm 8mm;display:flex;gap:14px;align-items:center}.lg{display:flex;align-items:center;justify-content:center;flex:none}.lg .ecu{display:flex;align-items:center;justify-content:center}
.hd .nm{font-family:'Bricolage Grotesque',sans-serif;font-weight:800;font-size:22px;line-height:1.1}.tag{margin-left:auto;border:1.5px solid ${head};border-radius:20px;padding:5px 12px;font-weight:700;font-size:11px;white-space:nowrap}
.lis{height:8px;background:${c2}}.ct{padding:9mm 14mm;flex:1}
.ct h2{margin:0;font-size:13px;color:${c1};text-transform:uppercase;letter-spacing:.06em}.ct h1{font-family:'Bricolage Grotesque',sans-serif;font-weight:800;font-size:26px;margin:4px 0 10px;line-height:1.1}
.ct table{border-collapse:collapse;width:100%;margin:12px 0}.ct th{color:${c1};text-align:left;font-size:11px;text-transform:uppercase;border-bottom:2px solid ${c1};padding:6px}.ct td{border-bottom:1px solid ${soft};padding:7px 6px;vertical-align:top}
.ct p{margin:4px 0}.sm,small{color:#4A5068;font-size:11.5px}.box{background:${soft};border-left:4px solid ${c1};padding:10px 12px;border-radius:6px;margin:14px 0}
.ft{background:#F7F8FC;border-top:1px solid #D8DCEA;padding:5mm 14mm;display:flex;align-items:center;gap:12px;font-size:10.5px;color:#4A5068}.wm{font-family:'Bricolage Grotesque',sans-serif;font-weight:800;font-size:16px;letter-spacing:-.04em;color:#11162E;white-space:nowrap}.wm .my{display:inline-block;background:#FFC93C;color:#11162E;border-radius:.2em;padding:0 .09em .12em;letter-spacing:-.03em;transform:rotate(-5deg);margin-right:.07em}.wm .cl{color:#2F5BFF}.ft .r{margin-left:auto;text-align:right}.ft .conf{color:#11162E}
@media screen{body{background:#E9ECF5}.page{margin:12px auto;background:#fff;box-shadow:0 4px 18px rgba(0,0,0,.12)}}
${o.css || ''}</style></head><body><div class="page">
<div class="hd">${logo}<div class="nm">${esc(c.name || '')}</div>${o.tag ? `<span class="tag">${esc(o.tag)}</span>` : ''}</div><div class="lis"></div>
<div class="ct">${o.body || ''}</div>
<div class="ft"><span class="wm" role="img" aria-label="${esc(BRAND.aria)}"><span class="my">my</span>p<img src="${abs(ballSrc(c.sport))}" width="13" height="13" alt="" style="vertical-align:-0.1em">cket<span class="cl">club</span></span><span>${esc(o.made || 'Document créé et généré')} avec ${esc(BRAND.name)}${o.confidential ? `<br><b class="conf">${esc(CONFIDENTIAL)}</b>` : ''}</span><span class="r">Émis le ${now.toLocaleDateString('fr-FR')}${o.ref ? `<br>Réf. ${esc(o.ref)}` : ''}</span></div>
</div>${o.print ? '<script>document.fonts&&document.fonts.ready.then(function(){setTimeout(function(){print()},300)})<\/script>' : ''}</body></html>`;
}
