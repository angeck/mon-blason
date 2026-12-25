// mypocketclub · bêta 2.7.0 (décisions de Gaël, 6 décembre 2026)
//   N° 349 · une équipe en entente choisit le lieu de ses rendez-vous parmi les gymnases des deux clubs, rangés par club
//            (team_gyms) ; le lieu ne se met tout seul que si les deux clubs n'ont qu'un gymnase en tout.
//   N° 202 · espace admin : devis dans la fiche d'un club (PDF au modèle V1, « Marquer signé » : fiche en « Client » et président
//            validé « devis accepté »), émetteur des devis et version de la base dans Entretien, « Restaurer le club » de la corbeille.
//   (n° 263 et 277 : js/v310.js, js/b110.js, js/v515.js ; n° 293 et 298 : js/b170.js)
// Rappel : chaque droit est vérifié par la base (supabase/beta_2_7_0.sql) ; l'écran n'est qu'un confort.
import { S, sb, esc, hooks, ACTIONS, FORMS, CHANGES, render, toast, run, team, armed, isArmed, NEXT_SEASON, fmtDay, G } from './core.js';
import { icon, field } from './ui.js';
import { keepForm } from './agenda.js';
import { gymPlace } from './v517.js';

// =====================================================================
// N° 349 · gymnases d'une équipe en entente
// =====================================================================
const entTeam = (f) => {
  if (!f || f.aud !== 'team' || !f.teams || f.teams.size !== 1) return null;
  const t = team([...f.teams][0]);
  return t && (t.foreign || t.partner_state === 'acceptee') ? t : null;
};
function tgymsNow(tid) {
  const c = (S.tgyms = S.tgyms || {});
  if (c[tid] === undefined) {
    c[tid] = null;
    sb.rpc('team_gyms', { p_team: tid }).then(({ data, error }) => { c[tid] = !error && Array.isArray(data) ? data : []; render(true); }).catch(() => { c[tid] = []; render(true); });
  }
  return c[tid];
}
const anyGym = (place) => {
  const p = String(place || '').trim(); if (!p) return null;
  for (const l of Object.values(S.tgyms || {})) for (const g of l || []) if (gymPlace(g) === p) return g;
  return null;
};
const basePlace = hooks.placeField;
hooks.placeField = (f, matchy) => {
  const t = entTeam(f), home = !matchy || f.at_home !== false;
  if (!t || !home || !basePlace) return basePlace ? basePlace(f, matchy) : '';
  const gs = tgymsNow(t.id);
  if (!gs || !gs.some((g) => !g.host)) return basePlace(f, matchy); // en lecture, ou le partenaire n'a pas de gymnase : comme avant
  S.formGyms = gs;
  const place = String(f.place || '').trim();
  if (!f.id && !place && !f.gymOther && gs.length === 1) f.place = gymPlace(gs[0]);
  const cur = gs.findIndex((g) => gymPlace(g) === String(f.place || '').trim()), other = f.gymOther || (cur < 0 && String(f.place || '').trim());
  const clubs = [...new Map(gs.map((g) => [g.club_id, g.club_name])).entries()];
  const opts = (cur < 0 && !other ? G('<option value="" selected>Choisir le gymnase…</option>') : '')
    + clubs.map(([cid, cn]) => `<optgroup label="${esc(cn)}">${gs.map((g, i) => (g.club_id === cid ? `<option value="${i}" ${!other && i === cur ? 'selected' : ''}>${esc(g.name)}</option>` : '')).join('')}</optgroup>`).join('')
    + `<option value="autre" ${other ? 'selected' : ''}>Autre lieu (écrire l’adresse)</option>`;
  const g = gs[cur];
  return `<div class="field"><label for="elg">Lieu</label><select id="elg" data-evgym2="1">${opts}</select>
    ${other ? `<input id="el" name="place" data-evauto="1" value="${esc(f.place || '')}" placeholder="Adresse du lieu" aria-label="Adresse du lieu" style="margin-top:8px">` : `<input type="hidden" name="place" value="${esc(f.place || '')}"><p class="note">${g ? esc([g.address, g.host ? '' : G('gymnase de ') + g.club_name].filter(Boolean).join(' · ')) : G('Équipe en entente : les gymnases des deux clubs.')}</p>`}</div>`;
};
CHANGES.push(async (t) => {
  if (!t.dataset.evgym2) return false;
  keepForm();
  const g = (S.formGyms || [])[+t.value];
  if (t.value === 'autre') { S.form.gymOther = true; if (anyGym(S.form.place)) S.form.place = ''; }
  else if (t.value === '' || !g) { S.form.gymOther = false; S.form.place = ''; }
  else { S.form.gymOther = false; S.form.place = gymPlace(g); }
  render(true);
  return true;
});
// titre automatique et carte « Lieu » : un gymnase du club partenaire se reconnaît aussi
const baseShort = hooks.placeShort;
hooks.placeShort = (place) => anyGym(place)?.name || (baseShort ? baseShort(place) : String(place || '').trim());

// =====================================================================
// N° 202 · espace admin : devis, émetteur, version de la base, restauration d'un club
// =====================================================================
const Q = () => (S.crmQ = S.crmQ || { lists: {}, issuer: undefined });
const eur = (c) => ((+c || 0) / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
const PAYERS = [['club', 'Le club', 240], ['mairie', 'Une mairie', 200], ['comite', 'Un comité ou une fédération', 180]];
const PAYER = Object.fromEntries(PAYERS.map((x) => [x[0], x]));
const STQ = { envoye: ['Envoyé', 'wait'], signe: ['Signé', 'ok'], refuse: ['Refusé', 'ko'] };
const VAT_DEFAULT = 'TVA non applicable, art. 293 B du CGI.';
async function arpc(name, args) { const r = await sb.rpc(name, args); if (r.error) { toast(/function|fonction|schema cache|relation/i.test(r.error.message || '') ? 'La base n’est pas à jour : lance beta_2_7_0.sql.' : r.error.message || 'Erreur'); return null; } return r.data; }
function quotesOf(cid) {
  const q = Q();
  if (q.lists[cid] === undefined) { q.lists[cid] = null; arpc('admin_quotes', { p_contact: cid }).then((d) => { q.lists[cid] = Array.isArray(d) ? d : []; render(true); }); }
  return q.lists[cid];
}
function issuerNow() {
  const q = Q();
  if (q.issuer === undefined) { q.issuer = null; arpc('admin_issuer_get').then((d) => { q.issuer = d || {}; render(true); }); }
  return q.issuer;
}
const clubRow = (k) => (k?.club_id ? (S.adm?.clubs || []).find((x) => x.id === k.club_id) : null);

hooks.crmQuotes = (k) => {
  if (!k || k.virt) return '';
  const l = quotesOf(k.id), q = Q(), open = q.form === k.id;
  let h = `<div class="sec"><h2>Devis</h2><span class="det">${l ? l.length || '' : ''}</span></div><section class="card" data-quotes="1">`;
  if (!l) h += '<p class="empty">Chargement…</p>';
  else if (!l.length && !open) h += '<p class="empty">Aucun devis pour ce club.</p>';
  else h += `<div class="list">${l.map((x) => { const [sl, sc] = STQ[x.status] || STQ.envoye, on = isArmed('qsign' + x.id);
    return `<div class="row static" style="flex-wrap:wrap"><span class="g">${esc(x.number)} · ${esc(eur(x.total_cents))}<small>Saison ${esc(x.season)} · ${x.players} joueurs × ${esc(eur(x.unit_cents))} · émis le ${esc(fmtDay(x.issued_on + 'T12:00:00'))}${x.decided_at ? ' · ' + esc(sl.toLowerCase()) + ' le ' + esc(fmtDay(x.decided_at)) : ''}</small></span><span class="pill ${sc}">${esc(sl)}</span>
      <div class="btns" style="flex:1 1 100%"><button class="btn small ghost" data-act="qpdf" data-id="${esc(x.id)}" data-k="${esc(k.id)}">${icon('doc', 18)}PDF</button>${x.status === 'envoye' ? `<button class="btn small ${on ? 'danger armed' : 'main'}" data-act="qsign" data-id="${esc(x.id)}" data-k="${esc(k.id)}">${on ? 'Confirmer : signé' : 'Marquer signé'}</button><button class="btn small ghost" data-act="qno" data-id="${esc(x.id)}" data-k="${esc(k.id)}">Refusé</button>` : ''}</div></div>`; }).join('')}</div>`;
  if (open) h += quoteForm(k);
  else h += `<div class="btns"><button class="btn ghost" data-act="qnew" data-k="${esc(k.id)}">${icon('plus', 20)}Préparer un devis</button></div>`;
  h += '<p class="note">« Marquer signé » passe la fiche en « Client » et, si le club est inscrit, valide son président (motif « devis accepté ») jusqu’à la fin de la saison du devis.</p></section>';
  return h;
};
function quoteForm(k) {
  const c = clubRow(k), d = new Date(); d.setDate(d.getDate() + 30);
  const att = [k.contact_name, k.contact_role].filter(Boolean).join(', ');
  return `<form id="crmquote" data-id="${esc(k.id)}" class="stack" style="margin-top:12px"><div class="kick">Nouveau devis</div>
    <div class="grid2">${field('qpay', 'Qui paie', `<select id="qpay" name="payer">${PAYERS.map(([v, l, c2]) => `<option value="${v}">${esc(l)} · ${esc(eur(c2))} par joueur</option>`).join('')}</select>`)}${field('qpl', 'Joueurs licenciés (estimation)', `<input id="qpl" name="players" type="number" min="1" max="100000" required value="${esc(String(c?.players || ''))}" inputmode="numeric">`)}</div>
    <div class="grid2">${field('qss', 'Saison', `<input id="qss" name="season" required pattern="\\d{4}-\\d{4}" value="${esc(NEXT_SEASON)}" placeholder="2027-2028">`)}${field('qvu', 'Valable jusqu’au', `<input id="qvu" name="valid_until" type="date" value="${d.toLocaleDateString('sv-SE')}">`)}</div>
    <div class="grid2">${field('qly', 'Clubs parrainés facturés (−10 % chacun)', `<input id="qly" name="loyalty_clubs" type="number" min="0" max="10" value="0" inputmode="numeric">`)}<div class="field"><span class="kick">Offert aux 50 premiers clubs</span><label class="check"><input type="checkbox" name="offered_carnet" checked><span>Carnet du coach</span></label><label class="check"><input type="checkbox" name="offered_vitrine" checked><span>Vitrine du club</span></label></div></div>
    <div class="kick">Destinataire</div>
    <div class="grid2">${field('qrn', 'Nom', `<input id="qrn" name="r_name" maxlength="160" required value="${esc(k.org || '')}">`)}${field('qra', 'À l’attention de', `<input id="qra" name="r_attention" maxlength="160" value="${esc(att)}" placeholder="Ex. : Marc D., président">`)}</div>
    <div class="grid2">${field('qrd', 'Adresse', `<input id="qrd" name="r_address" maxlength="200" placeholder="Adresse du club">`)}${field('qrs', 'SIRET ou RNA du club', `<input id="qrs" name="r_siret" maxlength="40" autocomplete="off">`)}</div>
    ${field('qnt', 'Note sur le devis (facultatif)', `<input id="qnt" name="note" maxlength="300" placeholder="Ex. : facture au nombre réel de joueurs au 31 octobre">`)}
    <div class="btns"><button class="btn main" type="submit">${icon('check', 20)}Créer le devis</button><button class="btn ghost" type="button" data-act="qcancel">Annuler</button></div></form>`;
}
FORMS.crmquote = async (v, f) => {
  const id = f.dataset.id, n = (x) => +String(x || '').replace(',', '.') || 0;
  const p = { payer: v.payer, players: Math.round(n(v.players)), season: String(v.season || '').trim(), valid_until: v.valid_until || null, loyalty_clubs: Math.round(n(v.loyalty_clubs)),
    unit_cents: (PAYER[v.payer] || PAYER.club)[2], offered_carnet: !!v.offered_carnet, offered_vitrine: !!v.offered_vitrine, note: v.note || '',
    recipient: { name: v.r_name || '', attention: v.r_attention || '', address: v.r_address || '', siret: v.r_siret || '' } };
  if (p.players < 1) return toast('Indique le nombre de joueurs.');
  if (!/^\d{4}-\d{4}$/.test(p.season)) return toast('Écris la saison ainsi : 2027-2028.');
  const qid = await arpc('admin_quote_save', { p_contact: id, p });
  if (!qid) return;
  toast('Devis créé et noté dans les échanges.');
  const q = Q(); q.form = null; delete q.lists[id];
  if (hooks.crmReload) await hooks.crmReload(id); else render(true);
};
Object.assign(ACTIONS, {
  qnew: (el, d) => { Q().form = d.k; issuerNow(); render(true); setTimeout(() => document.getElementById('qpl')?.focus(), 60); },
  qcancel: () => { Q().form = null; render(true); },
  qsign: async (el, d) => {
    if (!armed('qsign' + d.id)) return;
    const r = await arpc('admin_quote_mark', { p_id: d.id, p_status: 'signe' }); if (!r) return;
    toast(r.validated ? 'Devis signé : club en « Client », président validé (devis accepté).' : 'Devis signé : fiche en « Client ». Le club n’est pas encore inscrit : valide son président quand il le sera.', 5000);
    delete Q().lists[d.k]; if (hooks.crmReload) await hooks.crmReload(d.k); else render(true);
  },
  qno: async (el, d) => { if (await arpc('admin_quote_mark', { p_id: d.id, p_status: 'refuse' }) !== null) { toast('Devis noté « refusé ».'); delete Q().lists[d.k]; if (hooks.crmReload) await hooks.crmReload(d.k); else render(true); } },
  qpdf: async (el, d) => {
    const x = (Q().lists[d.k] || []).find((y) => y.id === d.id); if (!x) return;
    const iss = Q().issuer && Object.keys(Q().issuer).length ? Q().issuer : (await arpc('admin_issuer_get')) || {};
    Q().issuer = iss;
    const w = window.open('', '_blank'); if (!w) return toast('Autorise les fenêtres de mypocketclub pour ouvrir le devis.');
    w.document.open(); w.document.write(quoteHtml(x, iss)); w.document.close();
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) { console.error(e); } }, 500);
  },
});

// Page du devis (modèle V1 du 28 novembre, A4) ; enregistrée en PDF par la fenêtre d'impression du navigateur
export function quoteHtml(x, iss = {}) {
  const P = PAYER[x.payer] || PAYER.club, sub = x.unit_cents * x.players, loy = Math.max(0, sub - x.total_cents), r = x.recipient || {};
  const day = (iso) => new Date(String(iso).length === 10 ? iso + 'T12:00:00' : iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  const [y1, y2] = String(x.season).split('-');
  const draft = !String(iss.siret || '').trim();
  const issName = iss.name ? `mypocketclub · ${esc(iss.name)}` : 'mypocketclub · [nom de l’entreprise]';
  const base = location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, '');
  const row = (a, b, c2, d2, cls = '') => `<tr class="${cls}"><td>${a}</td><td class="r">${b}</td><td class="r">${c2}</td><td class="r b">${d2}</td></tr>`;
  const rows = [row(`<b>Abonnement annuel, par joueur licencié</b><small>Du 1er juillet ${esc(y1)} au 30 juin ${esc(y2)} · tarif « ${esc(x.payer === 'club' ? 'club' : x.payer === 'mairie' ? 'mairie' : 'comité ou fédération')} »</small><small>Compte du joueur, ou d’un de ses parents s’il a moins de 15 ans. Coachs, bureau, second parent et supporteurs : non comptés.</small>`, `${x.players} joueurs<small>estimation</small>`, esc(eur(x.unit_cents)), esc(eur(sub)))];
  if (x.offered_carnet) rows.push(row('<b>Carnet du coach</b><small>Exercices préparés avec l’IA, tactiques animées, séances types</small><small class="bl">Offert aux 50 premiers clubs inscrits</small>', '—', '—', '<span class="off">Offert</span>'));
  if (x.offered_vitrine) rows.push(row(G('<b>Vitrine du club</b><small>Page publique du club, à jour toute seule : calendrier des entraînements, équipes, gymnases</small><small class="bl">Offert aux 50 premiers clubs inscrits</small>'), '—', '—', '<span class="off">Offert</span>'));
  if (x.loyalty_clubs > 0) rows.push(row(`<b>Programme fidélité · parrainage</b><small>${x.loyalty_clubs} club${x.loyalty_clubs > 1 ? 's' : ''} parrainé${x.loyalty_clubs > 1 ? 's' : ''}, facturé${x.loyalty_clubs > 1 ? 's' : ''} : 10 % de remise chacun</small>`, `${x.loyalty_clubs} club${x.loyalty_clubs > 1 ? 's' : ''}`, '− 10 %<small>par club</small>', '− ' + esc(eur(loy)), 'fid'));
  const css = `@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;font-family:'DM Sans',system-ui,sans-serif;color:#11162E;font-size:13px;line-height:1.45;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .pg{width:210mm;height:296mm;display:flex;flex-direction:column}.top{height:10px;background:#2F5BFF;display:flex}.top i{width:160px;background:#FFC93C}.in{padding:18px 48px 10px;display:flex;flex-direction:column;gap:10px;flex:1}
  .hd{display:flex;justify-content:space-between;align-items:flex-start}.hd img{width:190px;display:block}.muted{color:#4A5068;font-size:12px}.h1{font-family:'Bricolage Grotesque',sans-serif;font-weight:800;font-size:40px;letter-spacing:-.03em;line-height:1}
  .two{display:grid;grid-template-columns:1fr 1fr;gap:16px}.box{border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:2px}.box.e{background:#F7F8FC;border:1px solid #D8DCEA}.box.d{border:1.5px solid #11162E}.kk{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#4A5068;margin-bottom:4px}
  .obj{font-family:'Bricolage Grotesque',sans-serif;font-weight:800;font-size:18px}table{width:100%;border-collapse:separate;border-spacing:0;border:1px solid #D8DCEA;border-radius:14px;overflow:hidden}th{background:#11162E;color:#fff;font-size:12px;text-align:left;padding:10px 16px}th.r,td.r{text-align:right;white-space:nowrap}td{padding:8px 14px;border-top:1px solid #D8DCEA;vertical-align:top}td small{display:block;font-size:12px;color:#4A5068}td small.bl{color:#2F5BFF;font-weight:700}td.b{font-weight:700}.off{color:#0B5C43}tr.fid td{background:#FFF8E6}
  .tot{display:flex;gap:16px}.px{flex:1;display:flex;flex-direction:column;gap:6px;font-size:12px}.px div{display:flex;justify-content:space-between;padding:6px 10px;border-radius:8px}.px .on{background:#F4F6FF}.sum{width:270px;display:flex;flex-direction:column;gap:6px}.sum div{display:flex;justify-content:space-between}.ttc{background:#FFC93C;border-radius:12px;padding:10px 14px;align-items:center}.ttc b{font-family:'Bricolage Grotesque',sans-serif;font-size:24px}
  .ok{width:270px;border:1.5px dashed #11162E;border-radius:14px;padding:12px 14px;display:flex;flex-direction:column;gap:6px;font-size:12px}.cond{flex:1;font-size:12px;display:flex;flex-direction:column;gap:4px}
  .ft{margin-top:auto;border-top:1px solid #D8DCEA;background:#F7F8FC;padding:12px 52px;display:flex;justify-content:space-between;font-size:11px;color:#4A5068}.draft{color:#9A3412;font-weight:700;font-size:11px;max-width:300px;text-align:right}`;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Devis ${esc(x.number)} · ${esc(r.name || '')}</title>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,800&family=DM+Sans:opsz,wght@9..40,400;9..40,700&display=swap" rel="stylesheet"><style>${css}</style></head><body><div class="pg"><div class="top"><i></i></div><div class="in">
<div class="hd"><div><img src="${esc(base)}img/logo-mypocketclub.svg" alt="mypocketclub"><div class="muted">Tout ton club dans ta poche</div></div><div style="text-align:right;display:flex;flex-direction:column;align-items:flex-end;gap:6px"><div class="h1">Devis</div><b>N° ${esc(x.number)}</b><div class="muted">Émis le ${esc(day(x.issued_on))} · valable jusqu’au ${esc(day(x.valid_until))}</div>${draft ? '<div class="draft">Brouillon : entreprise pas encore créée (émetteur à compléter dans Espace admin › Entretien)</div>' : ''}</div></div>
<div class="two"><div class="box e"><div class="kk">Émetteur</div><b>${issName}</b><div>${esc([iss.form || '[forme juridique]', iss.person || 'Gaël Raveneau'].join(' · '))}</div><div>${esc(iss.address || '[adresse]')}</div><div>SIRET ${esc(iss.siret || '[à venir]')}</div><div>${esc(iss.email || 'contact@mypocketclub.fr')}</div></div>
<div class="box d"><div class="kk">Destinataire</div><b>${esc(r.name || '')}</b>${r.attention ? `<div>À l’attention de ${esc(r.attention)}</div>` : ''}${r.address ? `<div>${esc(r.address)}</div>` : ''}${r.siret ? `<div>SIRET ou RNA ${esc(r.siret)}</div>` : ''}<div>Payeur : <b>${esc(P[1].toLowerCase())}</b></div></div></div>
<div class="obj">Objet : abonnement mypocketclub, saison ${esc(x.season)}</div>
<table><thead><tr><th>Désignation</th><th class="r">Quantité</th><th class="r">Prix unitaire</th><th class="r">Montant</th></tr></thead><tbody>${rows.join('')}</tbody></table>
<div class="tot"><div class="px"><b style="font-size:13px">Prix selon qui paie (par joueur et par an, TTC)</b>${PAYERS.map(([k, l, c2]) => `<div class="${k === x.payer ? 'on' : ''}"><span>${k === x.payer ? `<b>${esc(l)}</b> (ce devis)` : esc(l)}</span>${k === x.payer ? `<b>${esc(eur(c2))}</b>` : `<span>${esc(eur(c2))}</span>`}</div>`).join('')}</div>
<div class="sum"><div><span>Sous-total</span><span>${esc(eur(sub))}</span></div>${loy ? `<div><span>Remise fidélité</span><span>− ${esc(eur(loy))}</span></div>` : ''}<div><span>Total HT</span><span>${esc(eur(x.total_cents))}</span></div><div class="muted"><span>TVA</span><span>${esc(eur(0))}</span></div><div class="ttc"><span><b style="font-family:inherit;font-size:13px">Total TTC</b></span><b>${esc(eur(x.total_cents))}</b></div><div class="muted" style="font-size:11px">${esc(iss.vat || VAT_DEFAULT)}</div></div></div>
<div class="tot"><div class="cond"><b style="font-size:13px">Conditions</b><div>· La facture suit le nombre réel de joueurs licenciés${x.note ? '' : ' à la date d’arrêt fixée avec le club'}.</div>${x.note ? `<div>· ${esc(x.note)}</div>` : ''}<div>· Paiement par virement à 30 jours, à réception de la facture.</div><div>· Option « Supporteur du club » : 4 € par an payés par chaque supporteur, dont 50 % reversés au club ; hors devis.</div><div>· mypocketclub n’encaisse jamais les cotisations du club.</div></div>
<div class="ok"><b style="font-size:13px">Bon pour accord</b><div>Nom et fonction : ______________________</div><div>Date : ____ / ____ / ________</div><div>Signature et cachet du club :</div><div style="height:26px"></div></div></div>
</div><div class="ft"><span>mypocketclub · tout ton club dans ta poche · mypocketclub.fr</span><span>${esc(iss.name || '[nom de l’entreprise]')} · SIRET ${esc(iss.siret || '[à venir]')} · page 1 / 1</span></div></div></body></html>`;
}

// Entretien : émetteur des devis
hooks.admIssuerCard = () => {
  const i = issuerNow();
  if (!i) return '<div class="sec"><h2>Émetteur des devis</h2></div><p class="empty">Chargement…</p>';
  const inp = (id, k, l, ph = '') => field(id, l, `<input id="${id}" name="${k}" maxlength="200" value="${esc(i[k] || '')}" placeholder="${esc(ph)}" autocomplete="off">`);
  return `<div class="sec"><h2>Émetteur des devis</h2></div><form class="card" id="admissuer">
    <p class="note" style="margin:0">À remplir à la création de l’entreprise. Tant que le SIRET manque, chaque devis porte la mention « Brouillon ».</p>
    <div class="grid2">${inp('isn', 'name', 'Nom de l’entreprise')}${inp('isf', 'form', 'Forme juridique', 'Ex. : entreprise individuelle')}</div>
    <div class="grid2">${inp('isp', 'person', 'Dirigeant', 'Gaël Raveneau')}${inp('iss', 'siret', 'SIRET')}</div>
    ${inp('isa', 'address', 'Adresse', 'Adresse, code postal, ville')}
    <div class="grid2">${inp('ise', 'email', 'E-mail', 'contact@mypocketclub.fr')}${inp('isv', 'vat', 'Mention de TVA', VAT_DEFAULT)}</div>
    <button class="btn main" type="submit">${icon('check', 20)}Enregistrer l’émetteur</button></form>`;
};
FORMS.admissuer = async (v) => { if (await arpc('admin_issuer_set', { p: v }) !== null) { Q().issuer = { ...v }; toast('Émetteur des devis enregistré.'); render(true); } };

// Entretien › Santé : version de la base (notée par chaque script depuis la 2.7.0)
hooks.admBaseRow = () => {
  const q = Q();
  if (q.base === undefined) { q.base = null; sb.rpc('admin_base_version').then(({ data, error }) => { q.base = error ? { missing: true } : data || {}; render(true); }); }
  const b = q.base;
  const val = !b ? '…' : b.missing ? 'avant 2.7.0' : b.version ? 'bêta ' + b.version + (b.at ? ' · ' + fmtDay(b.at) : '') : 'avant 2.7.0';
  return `<div class="row static"><span class="g">Version de la base<small>dernier script passé</small></span><span class="pill ${b && b.version ? 'ok' : 'wait'}">${esc(val)}</span></div>`;
};

// Fiche d'un club en corbeille : « Restaurer le club »
hooks.admRestoreBtn = (c) => {
  const on = isArmed('admrest' + c.id);
  return `<div class="btns"><button class="btn small ${on ? 'danger armed' : 'main'}" data-act="admrestore" data-id="${esc(c.id)}">${on ? 'Confirmer : restaurer' : 'Restaurer le club'}</button></div>`;
};
ACTIONS.admrestore = async (el, d) => {
  if (!armed('admrest' + d.id)) return;
  if (await run(sb.rpc('admin_restore_club', { p_club: d.id }), 'Club restauré. Inscrit au journal admin et au journal du club.')) { if (hooks.admLoad) await hooks.admLoad('club'); render(true); }
};
