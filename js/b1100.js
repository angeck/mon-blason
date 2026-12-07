// mypocketclub · bêta 1.10.0 (Gaël, 1er décembre 2026, 17 h 50 et 17 h 53 ; chantier claude/75, retours de Lardy)
//   Fiche joueur : numéro de maillot (un par équipe), poste, taille de vêtement, photo (accord précis du joueur ou d'un parent,
//   vue dans le club seulement), présence de la saison séparée (entraînements / matchs), historique des équipes, rappel du contact d'urgence.
//   Onglet Équipe : numéro, poste et photo des joueurs pour les membres de l'équipe (team_cards), créneaux et gymnase.
import { S, sb, esc, run, toast, render, refresh, hooks, ACTIONS, club, pl, isParentOf, isMajor, canManagePlayer, coachOf, isBoard, contactsHidden, team, teamName, plural } from './core.js';
import { icon, field } from './ui.js';

const BUCKET = 'player-photos';
export const POSTES = {
  volley: ['Passeur', 'Réceptionneur-attaquant', 'Central', 'Pointu', 'Libéro'],
  basket: ['Meneur', 'Arrière', 'Ailier', 'Ailier fort', 'Pivot'],
};
export const SIZES = ['4 ans', '6 ans', '8 ans', '10 ans', '12 ans', '14 ans', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];
const postesOf = () => (/volley/i.test(club()?.sport || '') ? POSTES.volley : POSTES.basket);
const arr = (x) => (Array.isArray(x) ? x : []);

// ---------- données ----------
export const numOf = (pid, tid) => arr(S.pnums).find((x) => x.player_id === pid && x.team_id === tid)?.num ?? null;
const photoOk = (p) => !!(p?.consents?.photo || {}).ok;
const isSelfOrParent = (p) => p.user_id === S.me.id || isParentOf(p.id);
const canPhoto = (p) => photoOk(p) && (isSelfOrParent(p) || canManagePlayer(p));
const seesSize = (p) => isSelfOrParent(p) || canManagePlayer(p) || isBoard();

// URL signées des photos (privées), gardées 50 minutes
S.purl = S.purl || {};
let pending = new Set(), timer = 0;
export function photoUrl(path) {
  if (!path) return null;
  const c = S.purl[path];
  if (c && c.t > Date.now()) return c.u;
  if (!pending.has(path)) {
    pending.add(path); clearTimeout(timer);
    timer = setTimeout(async () => {
      const paths = [...pending]; pending = new Set();
      try {
        const r = await sb.storage.from(BUCKET).createSignedUrls(paths, 3600);
        (r.data || []).forEach((x) => { if (x.signedUrl) S.purl[x.path] = { u: x.signedUrl, t: Date.now() + 50 * 60e3 }; });
      } catch (e) { /* photo non lisible : on garde les initiales */ }
      paths.forEach((p) => { if (!S.purl[p]) S.purl[p] = { u: null, t: Date.now() + 5 * 60e3 }; });
      render(true);
    }, 30);
  }
  return null;
}
// Pastille ronde : photo si elle existe et se lit, sinon initiales
export function face(initials, path, size = 40) {
  const u = photoUrl(path), st = `width:${size}px;height:${size}px;border-radius:${size / 2}px`;
  return u ? `<img class="avatar pphoto" src="${esc(u)}" alt="" style="${st};object-fit:cover;padding:0">` : `<span class="avatar" style="${st}">${esc(initials)}</span>`;
}

// Cartes de l'équipe (numéro, poste, photo) pour les membres de l'équipe : une lecture par équipe
S.tcards = S.tcards || {};
export function teamCards(tid) {
  if (!tid) return [];
  const c = S.tcards[tid];
  if (c !== undefined) return c || [];
  S.tcards[tid] = null;
  (async () => {
    let r; try { r = await sb.rpc('team_cards', { p_team: tid }); } catch (e) { r = { error: e }; }
    S.tcards[tid] = r.error || !Array.isArray(r.data) ? [] : r.data; render(true);
  })();
  return [];
}
export const cardOf = (tid, pid) => teamCards(tid).find((x) => x.player_id === pid) || null;
hooks.tcardsReset = () => { S.tcards = {}; };

// Présence de la saison et historique : lus à l'ouverture de la fiche
S.pstats = S.pstats || {}; S.phist = S.phist || {};
function stats(pid) {
  if (S.pstats[pid] !== undefined) return S.pstats[pid];
  S.pstats[pid] = null;
  (async () => {
    let r; try { r = await sb.rpc('player_season_stats', { p_player: pid }); } catch (e) { r = { error: e }; }
    S.pstats[pid] = r.error || !r.data || typeof r.data !== 'object' ? false : r.data; render(true);
  })();
  return null;
}
function history(pid) {
  if (S.phist[pid] !== undefined) return S.phist[pid];
  S.phist[pid] = null;
  (async () => {
    let r; try { r = await sb.from('player_history').select('*').eq('player_id', pid); } catch (e) { r = { error: e }; }
    S.phist[pid] = r.error ? false : arr(r.data).sort((a, b) => String(b.season).localeCompare(String(a.season)) || String(a.since).localeCompare(String(b.since))); render(true);
  })();
  return null;
}
hooks.playerCacheReset = () => { S.pstats = {}; S.phist = {}; S.tcards = {}; };

// ---------- fiche joueur : champs du formulaire ----------
hooks.playerFields = (p) => {
  const ps = postesOf(), n = p.team_id ? numOf(p.id, p.team_id) : null;
  let h = `<div class="kick">Sur le terrain</div><div class="grid2">`;
  if (canManagePlayer(p) && p.team_id) h += field('fx1', `Numéro de maillot (${esc(teamName(p.team_id))})`, `<input id="fx1" name="jersey" type="number" min="0" max="99" inputmode="numeric" value="${n ?? ''}">`);
  h += field('fx2', 'Poste', `<select id="fx2" name="position"><option value="">—</option>${ps.concat(p.position && !ps.includes(p.position) ? [p.position] : []).map((x) => `<option ${x === p.position ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`);
  h += `</div>` + field('fx3', 'Taille de vêtement', `<select id="fx3" name="apparel_size"><option value="">—</option>${SIZES.map((x) => `<option ${x === p.apparel_size ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`);
  return h + '<p class="note">La taille sert aux commandes de maillots : vue par la famille, le coach et le bureau.</p>';
};
// Enregistrement : ajoute poste et taille à la ligne ; le numéro part dans player_numbers
hooks.playerSave = async (v, pid, row) => {
  if (v.position !== undefined) row.position = v.position || null;
  if (v.apparel_size !== undefined) row.apparel_size = v.apparel_size || null;
  const p = pl(pid);
  if (v.jersey === undefined || !p?.team_id) return true;
  const n = String(v.jersey).trim();
  if (n === '') { await sb.from('player_numbers').delete().eq('player_id', pid).eq('team_id', p.team_id); return true; }
  const k = Number(n);
  if (!Number.isInteger(k) || k < 0 || k > 99) { toast('Le numéro de maillot va de 0 à 99.'); return false; }
  const same = arr(S.pnums).find((x) => x.team_id === p.team_id && x.num === k && x.player_id !== pid);
  if (same) toast(`Attention : ${pl(same.player_id)?.first_name || 'un autre joueur'} porte déjà le ${k}.`);
  return !!(await run(sb.from('player_numbers').upsert({ player_id: pid, team_id: p.team_id, num: k })));
};

// ---------- fiche joueur : blocs ----------
hooks.playerExtra = (p, ed, fam) => {
  let h = '';
  const staff = !fam && (coachOf(p.team_id) || isBoard()); // bêta 1.12.1 · n° 328 : dans Mon profil et Mes enfants, jamais la vue de l'encadrement
  // rappel du contact d'urgence (encadrement), sauf si le président masque les coordonnées
  if (staff && !p.emergency_phone && !contactsHidden()) h += `<div class="card warn"><b>Contact d’urgence à compléter</b><span class="note" style="color:var(--pc-texte-ecran)">Demande-le à la famille : il sert le jour d’un accident.</span></div>`;
  // sur le terrain (lecture)
  if (!ed) {
    const n = p.team_id ? numOf(p.id, p.team_id) : null, bits = [n != null ? `Maillot n° ${n}` : '', p.position || '', seesSize(p) && p.apparel_size ? `Taille ${p.apparel_size}` : ''].filter(Boolean);
    if (bits.length) h += `<div class="card"><div class="kick">Sur le terrain</div><div>${bits.map(esc).join(' · ')}</div></div>`;
  }
  // photo
  if (photoOk(p)) {
    const ini = (p.first_name[0] || '') + (p.last_name?.[0] || '');
    h += `<div class="card"><div class="kick">Photo</div><div class="row static" style="gap:14px">${face(ini, p.photo_path, 72)}<span class="g">${p.photo_path ? 'Vue par l’équipe et le bureau, jamais en public.' : 'Pas encore de photo.'}</span></div>`;
    if (canPhoto(p)) h += `<div class="btns"><label class="btn small">${icon('plus', 18)}${p.photo_path ? 'Changer la photo' : 'Ajouter une photo'}<input type="file" accept="image/*" data-pphoto="${p.id}" hidden></label>${p.photo_path ? `<button class="btn small ghost" data-act="pphotodel" data-id="${p.id}">Retirer la photo</button>` : ''}</div>`;
    h += '</div>';
  } else if (isSelfOrParent(p)) h += `<p class="note">Photo sur la fiche : donne l’accord dans « Autorisations » pour en ajouter une.</p>`;
  // présence de la saison
  const st = stats(p.id);
  if (st) {
    const cell = (x, l) => `<div><div class="kick">${l}</div><b class="big" style="font-size:24px">${x.n ? Math.round((100 * x.ok) / x.n) + ' %' : '—'}</b><div class="note">${x.n ? `${x.ok} / ${x.n}${x.late ? ' · ' + plural(x.late, 'retard') : ''}` : 'Pas encore d’appel'}</div></div>`;
    h += `<div class="sec"><h2>Présence</h2><span class="det">saison ${esc(st.season || '')}</span></div><div class="card"><div class="grid2">${cell(st.train || {}, 'Entraînements')}${cell(st.match || {}, 'Matchs')}</div></div>`;
  }
  // historique dans le club
  const hi = history(p.id);
  const since = p.created_at ? new Date(p.created_at).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) : '';
  if (hi && hi.length) h += `<div class="sec"><h2>Au club</h2>${since ? `<span class="det">depuis ${esc(since)}</span>` : ''}</div><div class="card"><div class="list">${hi.map((x) => `<div class="row static"><span class="g">${esc(x.team_name)}<small>Saison ${esc(x.season)}</small></span></div>`).join('')}</div></div>`;
  return h;
};

// ---------- photo : réduite sur l'appareil (480 px, JPEG), rangée dans l'espace privé ----------
async function shrink(file) {
  const img = await createImageBitmap(file), k = Math.min(1, 480 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob((b) => ok(b), 'image/jpeg', 0.82));
}
document.addEventListener('change', async (e) => {
  const t = e.target; if (!t?.dataset?.pphoto || !t.files?.[0]) return;
  const p = pl(t.dataset.pphoto); if (!p || !canPhoto(p)) return;
  let blob; try { blob = await shrink(t.files[0]); } catch (er) { return toast('Cette image ne se lit pas : choisis une photo JPEG ou PNG.'); }
  const path = `${p.id}/photo.jpg`;
  const up = await sb.storage.from(BUCKET).upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '60' });
  if (up?.error) return toast('La photo n’est pas partie : réessaie.');
  delete S.purl[path];
  if (await run(sb.from('players').update({ photo_path: path }).eq('id', p.id), 'Photo enregistrée.')) { p.photo_path = path; S.tcards = {}; render(true); }
});
async function dropPhoto(p) {
  if (!p?.photo_path) return true;
  try { await sb.storage.from(BUCKET).remove([p.photo_path]); } catch (e) { /* le fichier reste illisible sans accord */ }
  delete S.purl[p.photo_path];
  const ok = await run(sb.from('players').update({ photo_path: null }).eq('id', p.id));
  if (ok) { p.photo_path = null; S.tcards = {}; }
  return ok;
}
hooks.photoConsentOff = dropPhoto; // appelé quand l'accord « photo » est retiré
Object.assign(ACTIONS, {
  pphotodel: async (el, d) => { const p = pl(d.id); if (await dropPhoto(p)) { toast('Photo retirée.'); render(true); } },
});

// ---------- onglet Équipe : numéro, poste, photo ----------
hooks.teamCardSub = (tid, pid) => { const c = pid ? cardOf(tid, pid) : null; return c ? [c.num != null ? 'n° ' + c.num : '', c.position || ''].filter(Boolean).join(' · ') : ''; };
hooks.teamCardFace = (tid, pid, initials) => face(initials, pid ? cardOf(tid, pid)?.photo : null);
hooks.teamSlots = (tid) => { const t = team(tid), l = t && hooks.slotsLabel ? hooks.slotsLabel(t) : t?.slots; return l ? `<div class="card"><div class="kick">Créneaux d'entraînement</div><div>${esc(l)}</div></div>` : ''; };   // bêta 2.9.6
