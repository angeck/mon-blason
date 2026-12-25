// mypocketclub · bêta 1.11.0 (Gaël, 1er décembre 2026, 20 h 17 ; claude/75 partie E, variante B) : les blocs de la vitrine,
// partagés par la page publique (js/vitrine.js) et les onglets Club et Équipe de l'application (js/b1110.js).
// Une seule construction : ce qui change ici change partout. Le style vient de vitrine.css (page publique)
// et de vitrine-app.css (même fichier, limité à .vitin, fabriqué par tools/vitrine_app_css.py).
// V = état de la page (ed, draft, open) ; opts.here(h) = adresse d'un lien interne ; opts.member = membre connecté dans l'application.
import { BLOCKS, orderOf } from './vitrine_blocs.js';
import { ficheSport, enLieu } from './sports.js';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const arr = (x) => (Array.isArray(x) ? x : []);
const txt = (x) => (typeof x === 'string' ? x.trim() : '');
const LABEL = Object.fromEntries(BLOCKS);
export function makeRender(V, opts = {}) {
  const here = opts.here || ((h) => h), APP = opts.app || './';
  const G = (s) => enLieu(s, V.d?.club?.sport || opts.sport?.()); // n° 373
  const eur = (n) => (+n).toLocaleString('fr-FR', { minimumFractionDigits: Number.isInteger(+n) ? 0 : 2, maximumFractionDigits: 2 }) + ' €';
  function feeRows(d) {
    const by = new Map();
    arr(d.teams).filter((t) => t.fee != null).forEach((t) => { const k = +t.fee; by.set(k, [...(by.get(k) || []), t.name]); });
    return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([k, names]) => [names.join(' · '), eur(k)]);
  }
  // Écusson : même dessin que crest() de js/ui.js (n° 37 et n° 92). La vitrine est une page à part : elle ne charge pas ui.js.

  const ICON = {
    up: '<path d="M12 19V5M5 12l7-7 7 7"/>', down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M3 3l18 18"/>',
    pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    dl: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', link: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    chev: '<path d="M6 9l6 6 6-6"/>', right: '<path d="M9 6l6 6-6 6"/>', left: '<path d="M15 6l-6 6 6 6"/>', // bêta 1.11.0 x: '<path d="M6 6l12 12M18 6L6 18"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/>',
  };
  const ic = (k, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

  // ---------- planning ----------
  const hmOf = (min) => { const h = Math.floor(min / 60), m = min % 60; return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`; };
  const hmC = (min) => { const h = Math.floor(min / 60), m = min % 60; return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`; };
  const toMin = (s) => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
  const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  const PALETTE = ['#2F5BFF', '#0B5C43', '#8A5A00', '#6A2FD6', '#A52A12', '#11162E'];
  function gymColors(slots, club) {
    const names = [...new Set(slots.map((s) => s.gym || 'Lieu à préciser'))];
    const pal = [club, ...PALETTE.filter((c) => c.toLowerCase() !== String(club).toLowerCase())];
    return Object.fromEntries(names.map((n, i) => [n, pal[i % pal.length]]));
  }
  // bêta 2.9.2 · n° 355 : deux équipes au même moment (même gymnase ou non) se partagent la colonne du jour, côte à côte
  function lanes(list) {
    const it = list.map((s) => { const a = toMin(s.start); return { s, a, b: a + (+s.min || 90) }; }).sort((p, q) => p.a - q.a || p.b - q.b);
    let group = [], end = -1, ends = [];
    const close = () => { const n = ends.length; group.forEach((g) => { g.n = n; }); group = []; ends = []; };
    for (const g of it) {
      if (g.a >= end && group.length) close();
      let i = ends.findIndex((e) => e <= g.a); if (i < 0) { i = ends.length; ends.push(g.b); } else ends[i] = g.b;
      g.i = i; group.push(g); end = Math.max(end, g.b);
    }
    close();
    return it;
  }
  function planning(d) {
    const slots = arr(d.slots), teams = Object.fromEntries(arr(d.teams).map((t) => [t.id, t])), club = d.club.color1;
    const hidden = arr(d.teams).filter((t) => t.slots_hidden).map((t) => t.name);
    if (!slots.length) return `<div class="carte" style="padding:20px"><p class="empty">${hidden.length ? 'Horaires sur demande : écris au club.' : 'Le calendrier des entraînements sera bientôt en ligne.'}</p></div>`;
    const col = gymColors(arr(d.allSlots || slots), club), days = [...new Set(slots.map((s) => +s.day))].sort();
    const show = [1, 2, 3, 4, 5].concat(days.filter((x) => x > 5)).filter((x) => days.includes(x) || x <= 5);
    const t0 = Math.floor(Math.min(...slots.map((s) => toMin(s.start))) / 60), t1 = Math.ceil(Math.max(...slots.map((s) => toMin(s.start) + (+s.min || 90))) / 60);
    const pxH = innerWidth < 960 ? 44 : 52, H = (t1 - t0) * pxH;
    const short = innerWidth < 960;
    const cal = `<div class="carte cal"><div class="calrow"><div class="ax"></div>${show.map((x) => `<div class="calday"><h4>${short ? DAYS[x - 1].slice(0, 3) + '.' : DAYS[x - 1]}</h4></div>`).join('')}</div>
      <div class="calrow"><div class="ax" style="height:${H}px">${Array.from({ length: t1 - t0 }, (_, i) => `<span class="calax" style="top:${i * pxH - 8}px">${t0 + i} h</span>`).join('')}</div>
      ${show.map((x) => `<div class="calday"><div class="calcol" style="height:${H}px">${lanes(slots.filter((s) => +s.day === x)).map(({ s, a, b, i, n }) => {
        const pos = n > 1 ? `left:calc(${(i * 100) / n}% + 2px);right:auto;width:calc(${100 / n}% - 4px);padding:6px ${n > 2 ? 3 : 6}px` : '';
        return `<div class="slot${n > 1 ? ' slotn' : ''}" style="top:${(a / 60 - t0) * pxH + 2}px;height:${((b - a) / 60) * pxH - 4}px;${pos};background:${col[s.gym || 'Lieu à préciser']}" title="${esc(teams[s.team]?.name || 'Équipe')} · ${hmC(a)}–${hmC(b)}"><b>${esc(teams[s.team]?.name || 'Équipe')}</b><span>${hmC(a)}–${hmC(b)}</span></div>`; }).join('')}</div></div>`).join('')}</div></div>`;
    const list = `<div class="carte callist">${days.map((x) => `<div class="d"><b>${DAYS[x - 1]}</b>${slots.filter((s) => +s.day === x).map((s) => { const a = toMin(s.start), b = a + (+s.min || 90);
      return `<div class="l"><span class="dot" style="background:${col[s.gym || 'Lieu à préciser']}"></span><span style="flex:0 0 130px">${hmOf(a)} – ${hmOf(b)}</span><b style="flex:1;min-width:0">${esc(teams[s.team]?.name || 'Équipe')}</b></div>`; }).join('')}</div>`).join('')}</div>`;
    const legend = `<div class="legend">${Object.entries(col).filter(([g]) => slots.some((x) => (x.gym || 'Lieu à préciser') === g)).map(([g, c]) => `<span><span class="dot" style="background:${c}"></span>${esc(g)}</span>`).join('')}${hidden.length ? `<span>${esc(hidden.join(', '))} : horaires sur demande</span>` : ''}</div>`;
    return cal + list + legend;
  }
  function teamsBlock(d) {
    const ts = arr(d.teams); if (!ts.length) return '';
    const ed = V.ed, st = (t) => (ed ? V.draft.team_status[t.id] || 'recrute' : t.status), sh = (t) => (ed ? V.draft.slots_hidden.includes(t.id) : t.slots_hidden);
    return `<h3 class="h3">Nos équipes</h3><div class="teams">${ts.map((t) => `<div class="carte team"><div class="g"><b>${esc(t.name)}</b><small>${t.players ? `${t.players} joueur${t.players > 1 ? 's' : ''}` : esc(t.category || '')}${sh(t) && !ed ? ' · horaires sur demande' : ''}${!ed && rankTxt(stOf(d, t)) ? ` · <span class="rk">${rankTxt(stOf(d, t))}</span>` : ''}</small></div>
      ${ed ? `<button class="pill ${st(t) === 'complet' ? 'ko' : 'ok'}" style="border:0;cursor:pointer" data-a="status" data-id="${t.id}" title="Changer">${st(t) === 'complet' ? 'Complet' : 'On recrute'}</button><button class="rb" data-a="slots" data-id="${t.id}" aria-pressed="${sh(t)}" aria-label="${sh(t) ? 'Montrer les créneaux de cette équipe' : 'Cacher les créneaux de cette équipe'}">${ic(sh(t) ? 'eyeoff' : 'eye', 18)}</button>`
        : `<span class="pill ${st(t) === 'complet' ? 'ko' : 'ok'}">${st(t) === 'complet' ? 'Complet' : 'On recrute'}</span><a class="tlink" href="${esc(here('#e=' + t.id))}" aria-label="Voir l’équipe ${esc(t.name)}">${ic('right', 20)}</a>`}</div>`).join('')}</div>`; // bêta 1.11.0 : page de l'équipe
  }
  const when = (iso) => { const d = new Date(iso); const s = d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Paris' }); const h = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', ' h ').replace(/ h 00$/, ' h'); return `${s.charAt(0).toUpperCase() + s.slice(1)} · ${h}`; };

  // ---------- bêta 2.3.0 · n° 345 (chantier claude/79) : rendez-vous rendus publics ----------
  // d.events = [{ id, at, type, title, place, opponents, home, audience, team_ids, teams, duration_min, all_day, image }] (à venir, déjà filtrés par la base)
  // opts.evImg(path) ou d.evimg[path] = adresse lisible de l'affiche (lien signé), quand elle est arrivée
  const today0 = () => { const x = new Date(); x.setHours(0, 0, 0, 0); return x; };
  const upEvents = (d) => arr(d.events).filter((e) => new Date(e.at) >= today0());
  const evImg = (d, e) => (e.image ? (opts.evImg ? opts.evImg(e.image) : (d.evimg || {})[e.image]) || null : null);
  const evWhere = (e) => [e.place, e.home === false ? 'à l’extérieur' : ''].filter(Boolean).join(' · ');
  const evWhen = (e) => (e.all_day ? when(e.at).split(' · ')[0] + ' · toute la journée' : when(e.at));
  const evCover = (d, e, big) => { const u = evImg(d, e);
    if (u) return `<div class="evimg${big ? ' big' : ''}"><span class="bg" style="background-image:url('${esc(u)}')"></span><img src="${esc(u)}" alt="Affiche : ${esc(e.title)}"></div>`;
    return `<div class="evimg none${big ? ' big' : ''}" style="background:linear-gradient(150deg,var(--club,#2F5BFF),#11162E)"><b>${esc(e.title)}</b></div>`; };
  const evCard = (d, e) => `<a class="carte evcard" href="${esc(here('#ev=' + e.id))}">${evCover(d, e)}<div class="evt"><span class="pill${e.type === 'Événement' ? ' ok' : ''}">${esc(e.type)}</span><b>${esc(e.title)}</b><span class="doux">${esc(evWhen(e))}${e.place ? ' · ' + esc(String(e.place).split(',')[0]) : ''}</span></div></a>`;
  const evOf = (d, id) => upEvents(d).find((e) => e.id === id) || null;
  function eventBlocks(d, e) {
    const end = !e.all_day && e.duration_min ? new Date(new Date(e.at).getTime() + e.duration_min * 60e3) : null;
    const endTxt = end ? ' à ' + end.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).replace(':', ' h ').replace(/ h 00$/, ' h') : '';
    const forWho = e.audience === 'club' || !e.teams ? 'Ouvert à tous : familles, amis, voisins' : `${esc(e.teams)}${e.opponents ? ' contre ' + esc(e.opponents) : ''} · ouvert au public`;
    const q = e.place ? encodeURIComponent(e.place) : '';
    return `<section class="blk" data-b="ev"><div class="grid2 evpage" style="align-items:start">${evCover(d, e, true)}<div style="display:flex;flex-direction:column;gap:16px">
      <h2 class="h2" style="margin:0">${esc(e.title)}</h2>
      <div class="carte rows"><div class="r"><div class="a">Quand</div><div class="b">${esc(evWhen(e))}${esc(endTxt)}</div></div>${e.place ? `<div class="r"><div class="a">Où</div><div class="b">${esc(evWhere(e))}</div></div>` : ''}<div class="r"><div class="a">Pour qui</div><div class="b">${forWho}</div></div></div>
      <div class="vbtns">${q ? `<a class="btn jaune" href="https://www.google.com/maps/dir/?api=1&destination=${q}" target="_blank" rel="noopener">${ic('pin', 18)}Itinéraire</a>` : ''}<button class="btn blanc" data-a="evshare" data-id="${esc(e.id)}">Partager</button><button class="btn blanc" data-a="form" data-k="essai">Venir faire un essai au club</button></div>
    </div></div></section>`;
  }

  // ---------- contenu de chaque bloc (vide = rien en public, « à remplir » en édition) ----------
  function body(k, d) {
    const c = d.content || {}, club = d.club;
    if (k === 'presentation') {
      const p = txt(c.presentation), vals = arr(c.values).map(txt).filter(Boolean);
      if (!p && !vals.length) return '';
      return `<div class="grid2" style="align-items:start"><div><h2 class="h2">Le club</h2><p style="margin:0" class="doux">${esc(p)}</p></div>${vals.length ? `<div class="chips" style="align-content:flex-start">${vals.map((v) => `<span class="chip">${esc(v)}</span>`).join('')}</div>` : '<div></div>'}</div>`;
    }
    if (k === 'planning') return `<div class="vhead"><div><h2 class="h2" style="margin-bottom:4px">Calendrier des entraînements</h2><div class="doux" style="font-size:15px">Entraînements de la saison ${esc(d.season)}</div></div></div>${planning(d)}${teamsBlock(d)}`;
    if (k === 'matchs') {
      // bêta 2.3.0 · n° 345 : les rendez-vous rendus publics (cartes avec affiche), puis les autres matchs à domicile
      const evs = upEvents(d), same = (x) => evs.some((e) => +new Date(e.at) === +new Date(x.at) && String(arr(e.team_ids).sort()) === String(arr(x.team_ids).sort()));
      const m = arr(d.matches).filter((x) => !same(x));
      if (evs.length) return `<div class="vhead"><div><h2 class="h2" style="margin-bottom:4px">À venir au club</h2><div class="doux" style="font-size:15px">Matchs et événements ouverts à tous</div></div></div><div class="grid3 evcards">${evs.map((e) => evCard(d, e)).join('')}</div>${m.length ? `<div class="carte rows" style="margin-top:16px">${m.map((x) => `<div class="r"><div class="a">${esc(when(x.at))}</div><div class="b">${esc(x.teams || x.type)}${x.opponents ? ` reçoi${/·/.test(x.teams || '') ? 'vent' : 't'} ${esc(x.opponents)}` : ` · ${esc(x.type)}`}</div><div class="doux" style="font-size:14px">${esc(x.gym || '')}</div></div>`).join('')}</div>` : ''}`;
      if (!m.length) return '';
      return `<h2 class="h2">Viens nous encourager</h2><div class="carte rows">${m.map((x) => `<div class="r"><div class="a">${esc(when(x.at))}</div><div class="b">${esc(x.teams || x.type)}${x.opponents ? ` reçoi${/·/.test(x.teams || '') ? 'vent' : 't'} ${esc(x.opponents)}` : ` · ${esc(x.type)}`}</div><div class="doux" style="font-size:14px">${esc(x.gym || '')}</div></div>`).join('')}</div>`;
    }
    if (k === 'resultats') {
      { const off = clubOfficial(d); if (off) return off; } // maquette 1.12.0 : résultats officiels de toutes les équipes
      if (d.results == null) return `<h2 class="h2">Derniers résultats</h2><div class="carte lock"><div class="flou" aria-hidden="true">${ficheSport(d.club?.sport).ex.resultats.map((x) => `<div>${x}</div>`).join('')}</div><div class="sur"><strong style="font-size:18px">Les résultats sont réservés aux membres</strong><div class="vbtns" style="justify-content:center"><a class="btn bleu petit" href="${esc(APP)}">Se connecter</a><a class="btn blanc petit" href="${esc(APP)}">Devenir supporteur</a></div></div></div>`;
      const r = arr(d.results).slice(0, 5); if (!r.length) return `<h2 class="h2">Derniers résultats</h2><div class="carte" style="padding:20px"><p class="empty">Pas encore de résultat cette saison.</p></div>`;
      return `<h2 class="h2">Derniers résultats</h2><div class="carte rows">${r.map((x) => arr(x.scores).map((l) => { const v = +l.us > +l.them ? 'Victoire' : +l.us < +l.them ? 'Défaite' : 'Nul';
        return `<div class="r"><div class="a">${esc(when(x.at).split(' · ')[0])}</div><div class="b">${esc(x.teams || '')} · <b>${+l.us} – ${+l.them}</b> ${l.opponent ? 'contre ' + esc(l.opponent) : ''}</div><span class="pill ${v === 'Défaite' ? 'ko' : 'ok'}">${v}</span></div>`; }).join('')).join('')}</div>`;
    }
    if (k === 'gymnases') {
      const g = arr(d.gyms); if (!g.length) return '';
      const col = gymColors(arr(d.allSlots || d.slots), club.color1);
      return `<h2 class="h2">Nos ${G('gymnases')}</h2><div class="grid2">${g.map((x) => { const q = encodeURIComponent([x.name, x.address].filter(Boolean).join(', '));
        return `<div class="carte gym"><a class="map" href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener">${ic('pin', 22)}Voir sur la carte</a><div class="in">${col[x.name] ? `<span class="dot" style="background:${col[x.name]}"></span>` : ''}<div style="flex:1;min-width:0"><b>${esc(x.name)}</b><div class="doux" style="font-size:14px">${esc(x.address || '')}</div>${x.partner ? `<div class="doux" style="font-size:13px">${G('Gymnase')} de ${esc(x.partner)}, club partenaire</div>` : ''}</div><a href="https://www.google.com/maps/dir/?api=1&destination=${q}" target="_blank" rel="noopener" class="itin" style="font-weight:700;text-decoration:none;flex:none">Itinéraire</a></div></div>`; }).join('')}</div>`;
    }
    if (k === 'inscrire') {
      const tiles = [
        ['fees', 'Cotisation', feeRows(d)],
        ['docs', 'Pièces à fournir', arr(c.docs).map(txt).filter(Boolean).map((x) => [x, ''])],
        ['when', 'Quand ?', arr(c.when).map(txt).filter(Boolean).map((x) => [x, ''])],
      ].filter((t) => t[2].length);
      if (!tiles.length) return '';
      const sum = (t) => (t[0] === 'fees' ? (t[2].length > 1 ? `${t[2].length} tarifs selon l’âge` : t[2][0].join(' · ')) : t[2][0][0] + (t[2].length > 1 ? '…' : ''));
      return `<h2 class="h2">S’inscrire</h2><div class="grid3">${tiles.map((t) => `<div class="carte acc ${V.open === t[0] ? 'on' : ''}"><button data-a="acc" data-id="${t[0]}" aria-expanded="${V.open === t[0]}"><span class="g"><b>${t[1]}</b><span class="doux" style="font-size:15px">${esc(sum(t))}</span></span><span class="chev">${ic('chev', 18)}</span></button>${V.open === t[0] ? `<div class="det">${t[2].map(([a, b]) => `<div><span>${esc(a)}</span>${b ? `<b>${esc(b)}</b>` : ''}</div>`).join('')}</div>` : ''}</div>`).join('')}</div>`;
    }
    if (k === 'cherche') {
      const w = arr(c.wanted).map(txt).filter(Boolean); if (!w.length) return '';
      return `<div class="carte cherche"><div style="flex:1 1 280px"><h2 class="h2" style="margin-bottom:8px">On cherche du monde</h2><div style="font-size:15px">${w.map((x) => '· ' + esc(x)).join('<br>')}</div></div><button class="btn encre" data-a="form" data-k="ecrire" data-s="Aider le club">Je veux aider</button></div>`;
    }
    if (k === 'palmares') {
      const p = arr(c.palmares).filter((x) => txt(x?.[2]) || txt(x?.[1])); if (!p.length) return '';
      return `<h2 class="h2">Palmarès</h2><div class="carte rows">${p.map((x) => `<div class="r"><span class="doux" style="flex:0 0 110px;font-size:14px">${esc(txt(x[0]))}</span><b style="flex:0 0 140px">${esc(txt(x[1]))}</b><span style="flex:1 1 200px">${esc(txt(x[2]))}</span></div>`).join('')}</div>`;
    }
    if (k === 'partenaires') {
      const p = arr(c.partners).map(txt).filter(Boolean); if (!p.length) return '';
      const ini = (s) => s.split(/\s+/).filter((w) => w.length > 2 || /^[A-Z]/.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || s[0].toUpperCase();
      return `<h2 class="h2">Ils soutiennent le club</h2><div class="grid4">${p.map((x) => `<div class="carte partner"><i>${esc(ini(x))}</i><span style="font-weight:700;font-size:15px">${esc(x)}</span></div>`).join('')}</div>`;
    }
    if (k === 'liens') {
      const l = arr(c.links).filter((x) => /^https:\/\//i.test(txt(x?.[1]))); if (!l.length) return '';
      return `<h2 class="h2">Nous suivre</h2><div class="chips">${l.map((x) => `<a class="btn blanc petit" href="${esc(txt(x[1]))}" target="_blank" rel="noopener nofollow">${ic('link', 18)}${esc(txt(x[0]) || 'Lien')}</a>`).join('')}</div>`;
    }
    if (k === 'rejoindre') return `<div class="rejoindre"><div style="flex:1 1 260px"><h2 class="h2" style="margin-bottom:6px">Envie de nous rejoindre ?</h2><div style="opacity:.92">Tu veux essayer ? Ta demande arrive directement au club.${opts.join && opts.join() ? '<br>Tu es déjà au club (joueur, parent, coach) ? Rejoins-le sur mypocketclub.' : ''}</div></div><button class="btn jaune" data-a="form" data-k="essai">Venir faire un essai</button><button class="btn contour" data-a="form" data-k="ecrire">Écrire au club</button>${opts.join ? opts.join() : ''}</div>`;
    return '';
  }

  function blocks(d) {
    const order = V.ed ? V.draft.order : orderOf(d.layout, upEvents(d).length > 0),   // bêta 2.9.0 · n° 352
      hidden = new Set(V.ed ? V.draft.hidden : arr(d.layout?.hidden));
    return order.map((k, i) => {
      const h = body(k, d), off = hidden.has(k);
      if (!V.ed) return off || !h ? '' : `<section class="blk" data-b="${k}">${h}</section>`;
      const bar = `<div class="bar"><span class="l">${esc(G(LABEL[k]))}${off ? ' <em>· caché du public</em>' : ''}</span><button class="rb" data-a="up" data-k="${k}" aria-label="Monter le bloc" ${i ? '' : 'disabled'}>${ic('up')}</button><button class="rb" data-a="down" data-k="${k}" aria-label="Descendre le bloc" ${i < order.length - 1 ? '' : 'disabled'}>${ic('down')}</button><button class="rb" data-a="eye" data-k="${k}" aria-pressed="${off}" aria-label="${off ? 'Montrer le bloc' : 'Cacher le bloc'}">${ic(off ? 'eyeoff' : 'eye')}</button></div>`;
      return `<section class="blk ed ${off ? 'off' : ''}" data-b="${k}">${bar}${h || `<p class="empty">Rien à montrer pour l’instant : à remplir dans « Mes rôles › Vitrine › Textes et infos ».</p>`}</section>`;
    }).join('');
  }


  // ---------- bêta 1.12.0 (Gaël, 2 décembre ; chantier claude/70) : classement de la poule, venu de la fédération (pas de lien vers le site : on reste dans mypocketclub) ----------
  // d.standings[id équipe] = { comp, poule, source, url, at, sport, rows: [{ r, team, pts, j, g, p, bp, bc, sp, sc, me }], results: [{ at, home, away, sh, sa, sets, me }] }
  const ord = (n) => (n === 1 ? '1er' : n + 'e');
  const stOf = (d, t) => (d.standings || {})[t.id] || null;
  const rankTxt = (st) => { const me = arr(st?.rows).find((x) => x.me); return me ? `${ord(me.r)} sur ${arr(st.rows).length}` : ''; };
  const upd = (st) => { const x = new Date(st.at); return `Mis à jour le ${x.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'Europe/Paris' })} · source ${esc(st.source)}`; };
  function standBlock(d, t) {
    const st = stOf(d, t); if (!st || !arr(st.rows).length) return '';
    const volley = st.sport === 'volley', rows = arr(st.rows), full = rows.every((x) => x.j != null && x.g != null && x.p != null), diff = rows.every((x) => x.bp != null && x.bc != null);
    // colonnes selon ce que donne la fédération (une capture résumée n'a que les points)
    const head = `<tr><th>#</th><th class="tn">Équipe</th><th>Pts</th>${full ? '<th>J</th><th>G</th><th>P</th>' : ''}${volley && full ? '<th class="wide">Sets</th>' : !volley && diff ? '<th class="wide">Diff.</th>' : ''}</tr>`;
    const line = (x) => `<tr class="${x.me ? 'me' : ''}"><td>${x.r}</td><td class="tn">${esc(x.team)}</td><td><b>${x.pts}</b></td>${full ? `<td>${x.j}</td><td>${x.g}</td><td>${x.p}</td>` : ''}${volley && full ? `<td class="wide">${x.sp ?? 0}-${x.sc ?? 0}</td>` : !volley && diff ? `<td class="wide">${(x.bp - x.bc > 0 ? '+' : '') + (x.bp - x.bc)}</td>` : ''}</tr>`;
    const title = [st.comp, st.poule].filter(Boolean);
    return `<h2 class="h2">Classement</h2><div class="carte stand">${title.length ? `<div class="sthd"><b>${esc(title[0])}</b>${title[1] ? `<span>${esc(title[1])}</span>` : ''}</div>` : ''}<table>${head}${rows.map(line).join('')}</table>
      <div class="stft"><span>${st.at ? upd(st) : 'Source ' + esc(st.source)}</span></div></div>`;
  }
  function officialResults(d, t) {
    const st = stOf(d, t); if (!st || !arr(st.results).length) return '';
    const r = arr(st.results).filter((x) => x.me).slice(0, 5); if (!r.length) return '';
    return `<h2 class="h2">Derniers résultats</h2><div class="carte rows">${r.map((x) => { const us = x.me === 'home' ? x.sh : x.sa, them = x.me === 'home' ? x.sa : x.sh, k = us > them ? 'v' : us < them ? 'd' : 'n';
      return `<div class="r"><div class="a">${esc(when(x.at).split(' · ')[0])}</div><div class="b">${esc(x.home)} <b>${x.sh} – ${x.sa}</b> ${esc(x.away)}${x.sets ? `<br><small class="doux">${esc(x.sets)}</small>` : ''}</div><span class="pill ${k === 'v' ? 'ok' : 'ko'}">${k === 'v' ? 'Victoire' : k === 'd' ? 'Défaite' : 'Nul'}</span></div>`; }).join('')}</div>`;
  }
  function clubOfficial(d) {
    if (!d.standings) return '';
    const all = arr(d.teams).flatMap((t) => arr(stOf(d, t)?.results).filter((x) => x.me).slice(0, 2).map((x) => ({ ...x, tn: t.name }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
    if (!all.length) return '';
    return `<h2 class="h2">Derniers résultats</h2><div class="carte rows">${all.map((x) => { const us = x.me === 'home' ? x.sh : x.sa, them = x.me === 'home' ? x.sa : x.sh, k = us > them ? 'v' : us < them ? 'd' : 'n', opp = x.me === 'home' ? x.away : x.home;
      return `<div class="r"><div class="a">${esc(when(x.at).split(' · ')[0])}</div><div class="b"><b>${esc(x.tn)}</b> · ${us} – ${them} ${x.me === 'home' ? 'contre' : 'chez'} ${esc(opp)}</div><span class="pill ${k === 'v' ? 'ok' : 'ko'}">${k === 'v' ? 'Victoire' : k === 'd' ? 'Défaite' : 'Nul'}</span></div>`; }).join('')}</div>`;
  }

  const teamMatches = (d, t) => arr(d.team_matches || d.matches).filter((m) => arr(m.team_ids).includes(t.id) || String(m.teams || '').split(' · ').includes(t.name));
  function teamBlocks(d, t) {
    const sl = arr(d.slots).filter((x) => x.team === t.id), d2 = { ...d, slots: sl, allSlots: d.slots, teams: [t] }, out = [];
    out.push(`<h2 class="h2">Entraînements</h2>${t.slots_hidden ? '<div class="carte" style="padding:20px"><p class="empty">Horaires sur demande : écris au club.</p></div>' : planning(d2)}`);
    const ms = teamMatches(d, t).filter((m) => new Date(m.at) >= Date.now() - 3 * 3600e3);
    out.push(`<h2 class="h2">Calendrier des matchs</h2>${ms.length ? `<div class="carte rows">${ms.map((x) => `<div class="r"><div class="a">${esc(when(x.at))}</div><div class="b">${x.home === false ? 'À l’extérieur' : 'À domicile'}${x.opponents ? ` · contre ${esc(x.opponents)}` : ` · ${esc(x.type)}`}</div><div class="doux" style="font-size:14px">${x.home === false ? '' : esc(x.gym || '')}</div></div>`).join('')}</div>` : '<div class="carte" style="padding:20px"><p class="empty">Pas de match prévu pour l’instant.</p></div>'}${stOf(d, t) ? '' : '<p class="doux" style="font-size:13px;margin:8px 0 0">Classement : bientôt, avec le lien avec la fédération.</p>'}`);
    out.push(standBlock(d, t));
    const rs = d.results == null ? null : arr(d.results).filter((m) => arr(m.team_ids).includes(t.id) || String(m.teams || '').split(' · ').includes(t.name));
    out.push(officialResults(d, t) || body('resultats', { ...d, results: rs }));
    const gn = new Set(sl.map((x) => x.gym).filter(Boolean)), gy = arr(d.gyms).filter((g) => gn.has(g.name));
    if (gy.length) out.push(body('gymnases', { ...d, gyms: gy, allSlots: d.slots }));
    if (t.fee != null) out.push(`<h2 class="h2">S’inscrire</h2><div class="carte rows"><div class="r"><div class="b">Cotisation de la saison</div><b>${esc(eur(t.fee))}</b></div></div>`);
    out.push(`<div class="rejoindre"><div style="flex:1 1 260px"><h2 class="h2" style="margin-bottom:6px">${t.status === 'complet' ? 'L’équipe est complète' : 'Envie de jouer avec nous ?'}</h2><div style="opacity:.92">${t.status === 'complet' ? 'Écris au club : il te propose une autre équipe ou une liste d’attente.' : 'Ta demande arrive directement au club.'}</div></div>${t.status === 'complet' ? '' : `<button class="btn jaune" data-a="form" data-k="essai" data-t="${t.id}">Venir faire un essai</button>`}<button class="btn contour" data-a="form" data-k="ecrire">Écrire au club</button>${opts.join ? opts.join() : ''}</div>`);
    return out.filter(Boolean).map((h, i) => `<section class="blk" data-b="t${i}">${h}</section>`).join('');
  }
  return { eur, feeRows, ic, hmOf, planning, teamsBlock, when, body, blocks, teamMatches, teamBlocks, gymColors, standBlock, rankTxt, ord, upEvents, evOf, eventBlocks, evWhen };
}
