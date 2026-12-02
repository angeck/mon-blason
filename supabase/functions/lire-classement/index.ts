// mypocketclub · bêta 1.12.0 (Gaël, 2 décembre 2026 ; chantier claude/70) · fonction Edge « lire-classement »
// Basket : l'administrateur dépose une capture de la page FFBB (classement, matchs) ; l'IA (Claude, d'Anthropic) la lit et rend
// un tableau. Rien n'est enregistré ici : l'application retrouve le club et l'équipe, vérifie les chiffres et l'administrateur enregistre
// (standings_save). L'image n'est jamais gardée. Jamais un nom de personne (joueur, arbitre) dans ce qui est rendu.
// Réservée à l'administrateur de mypocketclub (is_app_admin, double vérification). Coût noté dans ai_usage (club vide).
// Secrets : ANTHROPIC_API_KEY (déjà là pour les exercices), AI_MODEL facultatif.

export const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const PRICES: Record<string, [number, number]> = { 'claude-sonnet-5-5': [2, 10] };
export const cost = (model: string, tin: number, tout: number) => { const p = PRICES[model] || PRICES['claude-sonnet-5-5']; return (tin * p[0] + tout * p[1]) / 1e6; };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const MAX_B64 = 4_500_000; // ≈ 3,3 Mo d'image (l'application réduit avant d'envoyer)

const TOOL = {
  name: 'lecture',
  description: 'Rend ce qui est écrit sur la capture d’une page de compétition de basket (site de la FFBB).',
  input_schema: {
    type: 'object',
    properties: {
      lisible: { type: 'boolean', description: 'false si ce n’est pas une page de compétition ou si on ne peut pas lire les chiffres' },
      code: { type: 'string', description: 'code de la compétition tel qu’affiché, ex. « 0091 - DMU13-2 » ; vide sinon' },
      competition: { type: 'string', description: 'nom de la compétition tel qu’affiché' },
      categorie: { type: 'string', description: 'catégorie d’âge affichée, ex. U13, U15, Seniors ; vide si absente' },
      genre: { type: 'string', enum: ['Masculin', 'Féminin', 'Mixte', ''] },
      poule: { type: 'string', description: 'nom de la poule s’il est affiché ; vide sinon' },
      classement: { type: 'array', description: 'lignes du classement visibles, dans l’ordre', items: { type: 'object', properties: {
        r: { type: 'integer' }, team: { type: 'string', description: 'nom de l’équipe tel qu’écrit, sans « … » final' }, pts: { type: 'integer' },
        j: { type: 'integer', description: 'matchs joués, seulement si la colonne est visible' }, g: { type: 'integer' }, p: { type: 'integer' },
        bp: { type: 'integer', description: 'points marqués, si visible' }, bc: { type: 'integer', description: 'points encaissés, si visible' } }, required: ['r', 'team', 'pts'] } },
      rencontres: { type: 'array', description: 'matchs visibles avec leur score (les matchs sans score sont ignorés)', items: { type: 'object', properties: {
        date: { type: 'string', description: 'AAAA-MM-JJ' }, heure: { type: 'string', description: 'HH:MM ou vide' }, home: { type: 'string' }, away: { type: 'string' },
        sh: { type: 'integer', description: 'score de l’équipe à domicile' }, sa: { type: 'integer', description: 'score de l’équipe à l’extérieur' } }, required: ['date', 'home', 'away', 'sh', 'sa'] } },
      remarque: { type: 'string', description: 'courte remarque si quelque chose est douteux ; vide sinon' },
    },
    required: ['lisible', 'classement', 'rencontres'],
  },
};
const SYSTEM = 'Tu lis une capture d’écran d’une page de compétition de basket du site de la Fédération française de basket. '
  + 'Recopie exactement ce qui est écrit : noms d’équipes tels qu’affichés (sans le « … » de fin), chiffres tels qu’affichés. N’invente rien, ne complète rien, ne calcule rien : '
  + 'une colonne qui n’est pas visible est omise. Ne recopie jamais le nom d’une personne (joueur, arbitre, entraîneur). Dans « Calendrier », les deux nombres entre les équipes sont les scores '
  + '(le premier est celui de l’équipe de gauche, qui reçoit). Les dates sont à rendre en AAAA-MM-JJ (année affichée, sinon la saison en cours). Réponds en appelant l’outil « lecture ».';

export function buildRequest(model: string, b64: string, type: string, today: string) {
  return { model, max_tokens: 2500, system: SYSTEM, tools: [TOOL], tool_choice: { type: 'auto' },
    messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: type, data: b64 } }, { type: 'text', text: `Nous sommes le ${today}. Lis cette capture.` }] }] };
}
const txt = (v: unknown, n: number) => String(v ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').replace(/(\s*(…|\.\.\.))+$/, '').trim().slice(0, n);
const int = (v: unknown) => (Number.isFinite(+v!) && Math.abs(+v!) < 10000 ? Math.round(+v!) : null);
// remise en forme : seulement les champs attendus (jamais de nom de personne : aucun champ n'en porte)
export function clean(x: any) {
  if (!x || typeof x !== 'object') return null;
  const rows = (Array.isArray(x.classement) ? x.classement : []).slice(0, 24).map((r: any) => {
    const o: any = { r: int(r?.r), team: txt(r?.team, 120), pts: int(r?.pts) };
    for (const k of ['j', 'g', 'p', 'bp', 'bc']) { const v = int(r?.[k]); if (v != null) o[k] = v; }
    return o;
  }).filter((r: any) => r.r != null && r.team && r.pts != null);
  const games = (Array.isArray(x.rencontres) ? x.rencontres : []).slice(0, 40).map((m: any) => ({ date: /^\d{4}-\d{2}-\d{2}$/.test(String(m?.date)) ? String(m.date) : '',
    heure: /^\d{2}:\d{2}$/.test(String(m?.heure || '')) ? String(m.heure) : '', home: txt(m?.home, 120), away: txt(m?.away, 120), sh: int(m?.sh), sa: int(m?.sa) }))
    .filter((m: any) => m.date && m.home && m.away && m.sh != null && m.sa != null);
  return { lisible: x.lisible !== false, code: txt(x.code, 40), competition: txt(x.competition, 160), categorie: txt(x.categorie, 20), genre: ['Masculin', 'Féminin', 'Mixte'].includes(x.genre) ? x.genre : '',
    poule: txt(x.poule, 80), classement: rows, rencontres: games, remarque: txt(x.remarque, 200) };
}

type Env = { url: string; anon: string; service: string; apiKey: string; model: string };
export async function handle(req: Request, env: Env, doFetch: typeof fetch = fetch): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, message: 'Méthode refusée.' }, 405);
  const auth = req.headers.get('Authorization') || '';
  if (!/^Bearer\s+\S+/.test(auth)) return json({ ok: false, message: 'Connexion introuvable : reconnecte-toi.' });
  let b: any; try { b = await req.json(); } catch { return json({ ok: false, message: 'Demande illisible.' }, 400); }
  const data = String(b?.image || ''), type = ['image/jpeg', 'image/png', 'image/webp'].includes(b?.type) ? b.type : 'image/jpeg';
  if (!/^[A-Za-z0-9+/=]{100,}$/.test(data)) return json({ ok: false, message: 'Image illisible.' }, 400);
  if (data.length > MAX_B64) return json({ ok: false, message: 'Image trop lourde.' }, 400);
  if (!env.apiKey) return json({ ok: false, message: 'La lecture par l’IA n’est pas configurée.' });
  // 1. réservé à l'administrateur (même session, double vérification)
  const ad = await doFetch(`${env.url}/rest/v1/rpc/is_app_admin`, { method: 'POST', headers: { apikey: env.anon, Authorization: auth, 'Content-Type': 'application/json' }, body: '{}' });
  if (!ad.ok || (await ad.json()) !== true) return json({ ok: false, message: 'Réservé à l’administrateur de mypocketclub.' }, 403);
  const me = await doFetch(`${env.url}/auth/v1/user`, { headers: { apikey: env.anon, Authorization: auth } });
  const uid = me.ok ? (await me.json())?.id || null : null;
  // 2. lecture par l'IA
  const today = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris' });
  let r: Response;
  try { r = await doFetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': env.apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify(buildRequest(env.model, data, type, today)) }); }
  catch { return json({ ok: false, message: 'L’IA ne répond pas. Réessaie dans un moment.' }); }
  if (!r.ok) return json({ ok: false, message: r.status === 429 || r.status === 529 ? 'L’IA est occupée. Réessaie dans une minute.' : `L’IA a refusé la demande (${r.status}).` });
  const out = await r.json();
  const tin = (out?.usage?.input_tokens || 0) + (out?.usage?.cache_creation_input_tokens || 0) + (out?.usage?.cache_read_input_tokens || 0), tout = out?.usage?.output_tokens || 0;
  const use = (out?.content || []).find((c: any) => c?.type === 'tool_use' && c?.name === 'lecture');
  const res = clean(use?.input);
  // 3. note de l'appel (sans l'image ni ce qui a été lu)
  await doFetch(`${env.url}/rest/v1/rpc/ai_log_usage`, { method: 'POST', headers: { apikey: env.service, 'Content-Type': 'application/json', ...(env.service.startsWith('eyJ') ? { Authorization: 'Bearer ' + env.service } : {}) },
    body: JSON.stringify({ p_club: null, p_user: uid, p_model: env.model, p_in: tin, p_out: tout, p_cost: Number(cost(env.model, tin, tout).toFixed(5)), p_ok: !!res?.lisible }) }).catch(() => {});
  if (!res) return json({ ok: false, message: 'La capture n’a pas pu être lue. Essaie une capture plus nette.' });
  if (!res.lisible || (!res.classement.length && !res.rencontres.length)) return json({ ok: false, message: 'Pas de classement ni de score lisible sur cette capture.' + (res.remarque ? ' (' + res.remarque + ')' : '') });
  return json({ ok: true, lecture: res });
}

declare const Deno: any;
if (typeof Deno !== 'undefined' && Deno.serve) {
  Deno.serve((req: Request) => handle(req, {
    url: Deno.env.get('SUPABASE_URL') || '', anon: Deno.env.get('SUPABASE_ANON_KEY') || '',
    service: (() => { try { return JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || ''; } catch { return ''; } })() || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '',
    apiKey: Deno.env.get('ANTHROPIC_API_KEY') || '', model: Deno.env.get('AI_MODEL') || 'claude-sonnet-5-5',
  }));
}
