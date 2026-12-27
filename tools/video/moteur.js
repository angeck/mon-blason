// mypocketclub · tutos en vidéo : le moteur. window.seek(t) dessine l'image de l'instant t (les images sont demandées dans l'ordre).
(() => {
  const id = new URLSearchParams(location.search).get('v') || 'tuto-famille', V = VIDEOS[id];
  const scr = document.getElementById('scr'), cur = document.getElementById('cur'), rip = document.getElementById('rip'), toast = document.getElementById('toast');
  const chap = document.getElementById('chap'), cpill = document.getElementById('cpill'), ctitle = document.getElementById('ctitle'), csub = document.getElementById('csub');
  // la liste des scènes, avec leur heure de début
  const L = []; let T = 0; const chaps = [];
  V.chapitres.forEach((c, ci) => { chaps.push({ t: Math.round(T * 10) / 10, titre: c.titre }); c.scenes.forEach((s, si) => { L.push({ ...s, c: ci, first: si === 0, t0: T }); T += s.dur; }); });
  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x)), clamp = (x) => Math.max(0, Math.min(1, x));
  let mounted = -1, done = 0, pos = { x: 420, y: 900 }, from = { x: 420, y: 900 }, seen = false;
  const center = (k) => { const e = scr.querySelector(`[data-k="${k}"]`); if (!e) return null; const r = e.getBoundingClientRect(); if (!r.width) return null; return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 40) }; };
  window.VID = { id, total: T, chapitres: chaps };
  window.seek = (t) => {
    let i = L.findIndex((s) => t < s.t0 + s.dur); if (i < 0) i = L.length - 1;
    const s = L[i], tl = t - s.t0, ops = s.ops || [];
    if (i !== mounted) {
      scr.innerHTML = E[s.ecran](); mounted = i; done = 0; if (s.init) s.init(scr); from = { ...pos };
      const c = V.chapitres[s.c]; cpill.textContent = `${s.c + 1} / ${V.chapitres.length} · ${V.role}`; ctitle.textContent = c.titre; csub.textContent = c.sous;
    }
    // ce qui change d'un coup
    while (done < ops.length && ops[done].t <= tl) { const o = ops[done]; if (o.tap) { const p = center(o.tap); if (p) { pos = p; from = { ...p }; } } if (o.then) o.then(scr); done++; }
    // bêta 2.2.0 : texte tapé lettre par lettre ({ t, type: 'k', text, dur }) et animation libre de la scène (tick)
    for (const o of ops) if (o.type && tl >= o.t && tl < o.t + (o.dur || 1.2) + 0.1) { const e = scr.querySelector(`[data-k="${o.type}"]`); if (e) { const n = Math.round(o.text.length * clamp((tl - o.t) / (o.dur || 1.2))); e.textContent = o.text.slice(0, n) || '\u00a0'; e.classList.remove('e'); } }
    if (s.tick) s.tick(scr, tl);
    // entrée de la scène, titre du chapitre
    const a = ease(tl / 0.35), pgEl = scr.querySelector('.pg');
    scr.style.opacity = a; scr.style.transform = `translateX(${(1 - a) * 22}px)`;
    const ca = s.first ? ease(tl / 0.45) : 1; chap.style.opacity = ca; chap.style.transform = `translateY(${(1 - ca) * 10}px)`;
    // défilement
    let y = 0; for (const o of ops) if (o.scroll != null && tl >= o.t) { const y0 = y; y = y0 + (o.scroll - y0) * ease((tl - o.t) / (o.dur || 1)); }
    if (pgEl) pgEl.style.transform = `translateY(${-y}px)`;
    // le doigt : il part vers la prochaine zone 0,8 s avant de la toucher
    const nx = ops.find((o) => o.tap && o.t > tl), lastTap = [...ops].reverse().find((o) => o.tap && o.t <= tl);
    let p = pos, vis = seen ? 1 : 0;
    if (nx && nx.t - tl <= 0.8) { const to = center(nx.tap) || pos, k = ease(1 - (nx.t - tl) / 0.8); p = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }; vis = seen ? 1 : k; if (k > 0.98) seen = true; }
    if (lastTap) { seen = true; if (!(nx && nx.t - tl <= 0.8)) { const q = center(lastTap.tap) || pos; p = q; pos = q; from = { ...q }; } }
    const fade = lastTap && !nx ? 1 - clamp((tl - lastTap.t - 1.4) / 0.5) : !lastTap && !nx ? 1 - clamp(tl / 0.4) : 1;
    cur.style.opacity = vis * fade * (tl < 0.2 && s.first ? 0 : 1); cur.style.transform = `translate(${p.x}px,${p.y}px)`;
    if (lastTap && tl - lastTap.t < 0.45) { const k = (tl - lastTap.t) / 0.45; rip.style.opacity = 1 - k; rip.style.transform = `scale(${1 + k * 1.1})`; cur.style.transform += ` scale(${1 - 0.14 * Math.sin(k * Math.PI)})`; } else rip.style.opacity = 0;
    // le message
    const to = [...ops].reverse().find((o) => o.toast && o.t <= tl);
    if (to && tl < to.t + to.dur) { const k = Math.min(ease((tl - to.t) / 0.25), ease((to.t + to.dur - tl) / 0.25)); toast.textContent = to.toast; toast.style.opacity = k; toast.style.transform = `translateY(${(1 - k) * 14}px)`; } else toast.style.opacity = 0;
    if (fade <= 0 && !nx) seen = false;
  };
  // bêta 2.9.25 (chantier claude/86) : aller à un instant quelconque (retour en arrière, chapitre) : la scène est refaite depuis son début
  window.allerA = (t) => {
    t = Math.max(0, Math.min(T - 0.01, t)); const s = L.find((x) => t < x.t0 + x.dur) || L[L.length - 1];
    mounted = -1; seen = false; pos = { x: 420, y: 900 }; from = { ...pos };
    for (let u = s.t0; u < t; u += 0.1) window.seek(u);
    window.seek(t);
  };
  window.seek(0);
})();
