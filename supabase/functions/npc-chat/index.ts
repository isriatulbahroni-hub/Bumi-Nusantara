// Edge Function `npc-chat` (A5). Runtime: Deno (Supabase Edge Functions).
//
// Permintaan:  POST { npcId, message, context? }  + header Authorization: Bearer <JWT pemain>
// Jawaban:     200 { reply, emotion, cached?, moderated? }
// Galat:       400 invalid_input | 401 not_authenticated | 404 npc_unknown | 413 too_large |
//              429 rate_limited | 500 server_misconfigured | 502 upstream_error
//
// Kunci Claude API hanya dibaca dari secret server (ANTHROPIC_API_KEY); nama model dari NPC_MODEL.
// Tidak ada nilai rahasia di repo. Lihat supabase/.env.example.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import {
  FALLBACK_REPLY,
  MAX_BODY_BYTES,
  REFUSAL_REPLY,
  buildSystemPrompt,
  buildUserPrompt,
  cacheKeyMaterial,
  moderateText,
  parseModelOutput,
  validateRequest,
} from '../_shared/npc-logic.ts';

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';

function env(name: string): string | undefined {
  const v = Deno.env.get(name);
  return v && v.length > 0 ? v : undefined;
}

function envInt(name: string, fallback: number): number {
  const n = Number(env(name));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

function corsHeaders(): Record<string, string> {
  return {
    'access-control-allow-origin': env('ALLOWED_ORIGIN') ?? '*',
    'access-control-allow-headers': 'authorization, content-type, apikey, x-client-info',
    'access-control-allow-methods': 'POST, OPTIONS',
    vary: 'origin',
  };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(), 'content-type': 'application/json; charset=utf-8' },
  });
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Cache memori kecil untuk data yang jarang berubah (instans fungsi hidup singkat).
interface Cached<T> {
  at: number;
  value: T;
}
const TTL_MS = 5 * 60 * 1000;
let termsCache: Cached<string[]> | null = null;
const personaCache = new Map<string, Cached<{ name: string; persona: string } | null>>();

async function blockedTerms(admin: SupabaseClient): Promise<string[]> {
  if (termsCache && Date.now() - termsCache.at < TTL_MS) return termsCache.value;
  const { data, error } = await admin.from('moderation_terms').select('term');
  if (error) throw new Error('db_error');
  const terms = (data ?? []).map((r: { term: string }) => r.term);
  termsCache = { at: Date.now(), value: terms };
  return terms;
}

async function persona(admin: SupabaseClient, npcId: string): Promise<{ name: string; persona: string } | null> {
  const hit = personaCache.get(npcId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const { data, error } = await admin.from('npc_personas').select('name, persona').eq('id', npcId).maybeSingle();
  if (error) throw new Error('db_error');
  personaCache.set(npcId, { at: Date.now(), value: data ?? null });
  return data ?? null;
}

async function callClaude(apiKey: string, model: string, system: string, user: string): Promise<string | null> {
  const res = await fetch(ANTHROPIC_URL, {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model,
      max_tokens: 300,
      system,
      messages: [{ role: 'user', content: user }],
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    // Jangan mencatat isi permintaan atau kunci; cukup status.
    console.error('npc-chat: upstream status', res.status);
    return null;
  }
  const data = (await res.json()) as { content?: Array<{ type: string; text?: string }> };
  const text = (data.content ?? [])
    .filter((b) => b.type === 'text' && typeof b.text === 'string')
    .map((b) => b.text as string)
    .join('');
  return text.length > 0 ? text : null;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders() });
  if (req.method !== 'POST') return json(405, { error: 'method_not_allowed' });

  const url = env('SUPABASE_URL');
  const anonKey = env('SUPABASE_ANON_KEY');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  const apiKey = env('ANTHROPIC_API_KEY');
  const model = env('NPC_MODEL');
  if (!url || !anonKey || !serviceKey || !apiKey || !model) {
    console.error('npc-chat: konfigurasi server belum lengkap');
    return json(500, { error: 'server_misconfigured' });
  }

  // 1. Autentikasi pemain dari JWT.
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.toLowerCase().startsWith('bearer ')) return json(401, { error: 'not_authenticated' });
  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return json(401, { error: 'not_authenticated' });
  const playerId = userData.user.id;

  // 2. Baca dan validasi badan.
  const raw = await req.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) return json(413, { error: 'too_large' });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(400, { error: 'invalid_input' });
  }
  const parsed = validateRequest(body);
  if (!parsed.ok) return json(400, { error: parsed.error });
  const request = parsed.value;

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    // 3. Batas laju per pemain (tabel rate_limits, fungsi hanya untuk service role).
    const { data: allowed, error: rlError } = await admin.rpc('rate_limit_hit', {
      p_player: playerId,
      p_action: 'npc_chat',
      p_max: envInt('NPC_RATE_MAX', 12),
      p_window_s: envInt('NPC_RATE_WINDOW_S', 60),
    });
    if (rlError) throw new Error('db_error');
    if (allowed === false) return json(429, { error: 'rate_limited' });

    // 4. Moderasi masukan.
    const terms = await blockedTerms(admin);
    const inMod = moderateText(request.message, terms, true);
    if (!inMod.allowed) return json(200, { reply: REFUSAL_REPLY, emotion: 'netral', moderated: true });

    // 5. Persona NPC.
    const npc = await persona(admin, request.npcId);
    if (!npc) return json(404, { error: 'npc_unknown' });

    // 6. Cache.
    const key = await sha256Hex(cacheKeyMaterial(request));
    const ttlMs = envInt('NPC_CACHE_TTL_S', 86_400) * 1000;
    const { data: cached } = await admin
      .from('npc_cache')
      .select('reply, emotion, created_at, hits')
      .eq('cache_key', key)
      .maybeSingle();
    if (cached && Date.now() - new Date(cached.created_at).getTime() < ttlMs) {
      void admin.from('npc_cache').update({ hits: cached.hits + 1 }).eq('cache_key', key);
      return json(200, { reply: cached.reply, emotion: cached.emotion, cached: true });
    }

    // 7. Panggil Claude.
    const output = await callClaude(
      apiKey,
      model,
      buildSystemPrompt(npc.name, npc.persona),
      buildUserPrompt(request.message, request.context),
    );
    if (output === null) return json(502, { error: 'upstream_error' });

    // 8. Validasi dan moderasi keluaran; gagal = jawaban cadangan (tidak di-cache).
    const reply = parseModelOutput(output);
    if (!reply || !moderateText(reply.reply, terms, false).allowed) {
      return json(200, { reply: FALLBACK_REPLY, emotion: 'netral', moderated: true });
    }

    await admin.from('npc_cache').upsert({
      cache_key: key,
      npc_id: request.npcId,
      reply: reply.reply,
      emotion: reply.emotion,
      hits: 0,
      created_at: new Date().toISOString(),
    });
    return json(200, { reply: reply.reply, emotion: reply.emotion, cached: false });
  } catch (e) {
    console.error('npc-chat: galat internal', e instanceof Error ? e.message : 'unknown');
    return json(500, { error: 'internal_error' });
  }
});
