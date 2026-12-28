import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getAudioAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const LANG_LABEL: Record<string, string> = {
  zh: '简体中文',
  vi: '越南语 (Tiếng Việt，必须准确保留完整声调与变音符号)',
  en: '英语 (English)',
  ja: '日语 (日本語)',
  ko: '韩语 (한국어)',
  th: '泰语 (ภาษาไทย)',
  id: '印度尼西亚语 (Bahasa Indonesia)',
  ms: '马来语 (Bahasa Melayu)',
  fr: '法语 (Français)',
  de: '德语 (Deutsch)',
  es: '西班牙语 (Español)',
  pt: '葡萄牙语 (Português)',
  it: '意大利语 (Italiano)',
  ru: '俄语 (Русский)',
  ar: '阿拉伯语 (العربية)',
  tr: '土耳其语 (Türkçe)',
  hi: '印地语 (हिन्दी)',
  nl: '荷兰语 (Nederlands)',
  ur: '乌尔都语 (اردو)',
  nb: '书面挪威语 (Norsk bokmål)',
  sv: '瑞典语 (Svenska)',
  yue: '粤语',
};

const UI_LOCALE_INSTRUCTION: Record<string, { langName: string; pendingToken: string }> = {
  zh: { langName: '简体中文', pendingToken: '待确认' },
  en: { langName: 'English', pendingToken: 'Pending Confirmation' },
  vi: { langName: 'Tiếng Việt', pendingToken: 'Chờ xác nhận' },
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientAiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('500') ||
    msg.includes('INTERNAL') ||
    msg.includes('ECONNRESET') ||
    msg.includes('fetch failed')
  );
}

function formatReadableAiError(err: unknown, fallbackMsg: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (!raw) return fallbackMsg;
  try {
    const parsed = JSON.parse(raw) as { error?: { code?: number; message?: string; status?: string } };
    if (parsed?.error?.message) {
      if (parsed.error.code === 503 || parsed.error.status === 'UNAVAILABLE') {
        return 'AI 服务当前请求高峰暂时繁忙，已自动重试仍未响应，请稍候几秒再试。';
      }
      if (parsed.error.code === 400 || parsed.error.code === 403) {
        return 'API Key 无效或权限不足，请在 Settings > Secrets 面板检查 GEMINI_API_KEY 配置。';
      }
      return parsed.error.message;
    }
  } catch {
    // non-JSON error text
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE')) {
    return 'AI 服务当前请求高峰暂时繁忙，请稍候重试。';
  }
  return raw;
}

function parseAiJson<T>(rawText: string | undefined): T {
  const cleaned = (rawText ?? '{}')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned || '{}') as T;
}

async function generateStructuredJsonWithRetry(
  ai: GoogleGenAI,
  opts: {
    contents: string;
    systemInstruction: string;
    responseSchema: Record<string, unknown>;
  }
): Promise<string | undefined> {
  const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel; delayBeforeMs: number }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayBeforeMs: 0 },
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, delayBeforeMs: 650 },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, delayBeforeMs: 800 },
  ];

  let lastError: unknown;
  for (const attempt of attempts) {
    if (attempt.delayBeforeMs > 0) {
      await sleep(attempt.delayBeforeMs);
    }
    try {
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents: opts.contents,
        config: {
          thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
          systemInstruction: opts.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: opts.responseSchema,
        },
      });
      if (response.text && response.text.trim()) {
        return response.text;
      }
      throw new Error('Empty response from Gemini model');
    } catch (err) {
      lastError = err;
      if (!isTransientAiError(err)) {
        throw err;
      }
    }
  }
  throw lastError;
}

async function generateInteractionJsonWithRetry(
  ai: GoogleGenAI,
  opts: {
    input: string;
    systemInstruction: string;
    schema: Record<string, unknown>;
    thinkingLevel?: 'minimal' | 'low' | 'medium';
  }
): Promise<string | undefined> {
  const attempts: Array<{ model: string; thinkingLevel: 'minimal' | 'low' | 'medium'; delayMs: number }> = [
    { model: 'gemini-helium', thinkingLevel: opts.thinkingLevel || 'low', delayMs: 0 },
    { model: 'gemini-helium', thinkingLevel: 'minimal', delayMs: 650 },
    { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal', delayMs: 800 },
  ];

  let lastError: unknown;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await sleep(attempt.delayMs);
    }
    try {
      const interaction = await ai.interactions.create({
        model: attempt.model,
        input: opts.input,
        system_instruction: opts.systemInstruction,
        generation_config: {
          thinking_level: attempt.thinkingLevel,
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: opts.schema,
        },
        store: false,
      });
      if (interaction.output_text && interaction.output_text.trim()) {
        return interaction.output_text;
      }
      throw new Error('Empty response from Gemini model');
    } catch (err) {
      lastError = err;
      if (!isTransientAiError(err)) {
        throw err;
      }
    }
  }
  throw lastError;
}

interface ServerMeetingNoteRecord {
  id: string;
  title?: string;
  updatedAt?: number;
  inTrash?: boolean;
  [key: string]: unknown;
}

const MEETING_NOTES_STORE_FILE = path.join(os.tmpdir(), 'vamx-meeting-notes-store.json');

function loadMeetingNotesFromDisk(): Map<string, ServerMeetingNoteRecord> {
  const map = new Map<string, ServerMeetingNoteRecord>();
  try {
    if (fs.existsSync(MEETING_NOTES_STORE_FILE)) {
      const raw = fs.readFileSync(MEETING_NOTES_STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as { notes?: ServerMeetingNoteRecord[] };
      if (Array.isArray(parsed.notes)) {
        for (const n of parsed.notes) {
          if (n && typeof n.id === 'string') {
            map.set(n.id, n);
          }
        }
      }
    }
  } catch {
    // ignore corrupt temp store
  }
  return map;
}

function saveMeetingNotesToDisk(map: Map<string, ServerMeetingNoteRecord>) {
  try {
    fs.writeFileSync(
      MEETING_NOTES_STORE_FILE,
      JSON.stringify({ notes: Array.from(map.values()) }),
      'utf8'
    );
  } catch {
    // ignore write issues
  }
}

interface ServerRoomRecord {
  id: string;
  inviteCode?: string;
  inTrash?: boolean;
  status?: string;
  updatedAt?: number;
  [key: string]: unknown;
}

const ROOMS_STORE_FILE = path.join(os.tmpdir(), 'vamx-rooms-store.json');

interface PersistedRoomsState {
  rooms: ServerRoomRecord[];
  deletedIds: string[];
}

function loadRoomsFromDisk(): { map: Map<string, ServerRoomRecord>; deletedIds: Set<string> } {
  const map = new Map<string, ServerRoomRecord>();
  const deletedIds = new Set<string>();
  try {
    if (fs.existsSync(ROOMS_STORE_FILE)) {
      const raw = fs.readFileSync(ROOMS_STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedRoomsState>;
      if (Array.isArray(parsed.rooms)) {
        for (const r of parsed.rooms) {
          if (r && typeof r.id === 'string') {
            map.set(r.id, r);
          }
        }
      }
      if (Array.isArray(parsed.deletedIds)) {
        for (const id of parsed.deletedIds) {
          if (typeof id === 'string') deletedIds.add(id);
        }
      }
    }
  } catch {
    // ignore corrupt temp store
  }
  return { map, deletedIds };
}

function saveRoomsToDisk(map: Map<string, ServerRoomRecord>, deletedIds: Set<string>) {
  try {
    const payload: PersistedRoomsState = {
      rooms: Array.from(map.values()),
      deletedIds: Array.from(deletedIds),
    };
    fs.writeFileSync(ROOMS_STORE_FILE, JSON.stringify(payload), 'utf8');
  } catch {
    // ignore disk write issues
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  const { map: roomStore, deletedIds: deletedRoomIds } = loadRoomsFromDisk();
  const meetingNotesStore = loadMeetingNotesFromDisk();
  const roomSubscribers = new Set<express.Response>();

  const broadcastRoomEvent = (event: Record<string, unknown>) => {
    const line = `data: ${JSON.stringify(event)}\n\n`;
    for (const client of roomSubscribers) {
      try {
        client.write(line);
      } catch {
        roomSubscribers.delete(client);
      }
    }
  };

  app.get('/api/health', (_req, res) => {
    const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
    res.json({
      ok: true,
      service: 'vamx-interpretation-server',
      aiConfigured: hasKey,
      roomCount: roomStore.size,
      timestamp: new Date().toISOString(),
    });
  });

  // Dynamic Billing Configuration Store (no hardcoded commercial values!)
  let billingConfigStore: {
    version: string;
    note: string;
    freeMonthlyMin: number;
    proMonthlyPriceCny: number;
    proYearlyPriceCny: number;
    proMonthlyMin: number;
    topupValidityMonths: number;
    topupPacks: Array<{ id: string; minutes: number; priceCny: number; label: string }>;
    multipliers: {
      transcription: number;
      realtimeText: number;
      realtimeVoice: number;
      interpretation: number;
      askVamx: number;
      summaryFirst: number;
      summaryRegenerate: number;
    };
    warningThresholdsMin: [number, number, number];
  } = {
    version: '2026.12',
    note: '当前套餐价格与时长倍率仅供参考，实际以账号结算说明为准。',
    freeMonthlyMin: 300,
    proMonthlyPriceCny: 39,
    proYearlyPriceCny: 299,
    proMonthlyMin: 3000,
    topupValidityMonths: 24,
    topupPacks: [
      { id: 'pack-300', minutes: 300, priceCny: 6.9, label: '300 分钟' },
      { id: 'pack-600', minutes: 600, priceCny: 12.9, label: '600 分钟' },
      { id: 'pack-1200', minutes: 1200, priceCny: 22.9, label: '1,200 分钟' },
      { id: 'pack-3000', minutes: 3000, priceCny: 49.9, label: '3,000 分钟' },
      { id: 'pack-6000', minutes: 6000, priceCny: 89.9, label: '6,000 分钟' },
    ],
    multipliers: {
      transcription: 1,
      realtimeText: 2,
      realtimeVoice: 3,
      interpretation: 3,
      askVamx: 0,
      summaryFirst: 0,
      summaryRegenerate: 0,
    },
    warningThresholdsMin: [30, 10, 5],
  };

  app.get('/api/billing/config', (_req, res) => {
    res.json({ config: billingConfigStore });
  });

  app.put('/api/billing/config', (req, res) => {
    const incoming = req.body?.config;
    if (!incoming || typeof incoming !== 'object') {
      res.status(400).json({ error: '无效的计费配置参数' });
      return;
    }
    const posNum = (v: unknown, fallback: number, allowZero = false) => {
      const n = Number(v);
      if (!Number.isFinite(n)) return fallback;
      return allowZero ? Math.max(0, n) : Math.max(1, n);
    };
    const nextPacks = Array.isArray(incoming.topupPacks)
      ? incoming.topupPacks
          .filter(
            (p: unknown): p is { id?: string; minutes: number; priceCny: number; label?: string } =>
              Boolean(p && typeof p === 'object' && Number((p as { minutes: unknown }).minutes) > 0)
          )
          .map((p: { id?: string; minutes: number; priceCny: number; label?: string }, idx: number) => {
            const mins = Math.round(posNum(p.minutes, 300));
            const price = Math.max(0.1, Math.round(Number(p.priceCny || 6.9) * 10) / 10);
            return {
              id: typeof p.id === 'string' && p.id ? p.id : `pack-${mins}-${idx}`,
              minutes: mins,
              priceCny: price,
              label: typeof p.label === 'string' && p.label ? p.label : `${mins.toLocaleString()} 分钟`,
            };
          })
      : billingConfigStore.topupPacks;

    const rawWarn = Array.isArray(incoming.warningThresholdsMin)
      ? incoming.warningThresholdsMin.map((x: unknown) => Math.max(1, Math.round(Number(x) || 5)))
      : billingConfigStore.warningThresholdsMin;

    billingConfigStore = {
      version:
        typeof incoming.version === 'string' && incoming.version.trim()
          ? incoming.version.trim()
          : billingConfigStore.version,
      note:
        typeof incoming.note === 'string'
          ? incoming.note.trim()
          : billingConfigStore.note,
      freeMonthlyMin: Math.round(posNum(incoming.freeMonthlyMin, billingConfigStore.freeMonthlyMin, true)),
      proMonthlyPriceCny: Math.round(posNum(incoming.proMonthlyPriceCny, billingConfigStore.proMonthlyPriceCny) * 10) / 10,
      proYearlyPriceCny: Math.round(posNum(incoming.proYearlyPriceCny, billingConfigStore.proYearlyPriceCny) * 10) / 10,
      proMonthlyMin: Math.round(posNum(incoming.proMonthlyMin, billingConfigStore.proMonthlyMin)),
      topupValidityMonths: Math.round(posNum(incoming.topupValidityMonths, billingConfigStore.topupValidityMonths)),
      topupPacks: nextPacks.length > 0 ? nextPacks : billingConfigStore.topupPacks,
      multipliers: {
        transcription: posNum(incoming.multipliers?.transcription, billingConfigStore.multipliers.transcription, true),
        realtimeText: posNum(incoming.multipliers?.realtimeText, billingConfigStore.multipliers.realtimeText, true),
        realtimeVoice: posNum(incoming.multipliers?.realtimeVoice, billingConfigStore.multipliers.realtimeVoice, true),
        interpretation: posNum(incoming.multipliers?.interpretation, billingConfigStore.multipliers.interpretation, true),
        askVamx: posNum(incoming.multipliers?.askVamx, billingConfigStore.multipliers.askVamx, true),
        summaryFirst: posNum(incoming.multipliers?.summaryFirst, billingConfigStore.multipliers.summaryFirst, true),
        summaryRegenerate: posNum(incoming.multipliers?.summaryRegenerate, billingConfigStore.multipliers.summaryRegenerate, true),
      },
      warningThresholdsMin: [
        rawWarn[0] ?? 30,
        rawWarn[1] ?? 10,
        rawWarn[2] ?? 5,
      ] as [number, number, number],
    };

    res.json({ ok: true, config: billingConfigStore });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: Array.from(roomStore.values()) });
  });

  app.get('/api/rooms/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    roomSubscribers.add(res);
    res.write(`data: ${JSON.stringify({ type: 'connected', rooms: Array.from(roomStore.values()) })}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        roomSubscribers.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      roomSubscribers.delete(res);
    });
  });

  app.get('/api/rooms/join', (req, res) => {
    const code = String(req.query.code || '').trim();
    const roomId = String(req.query.room || '').trim();
    const allRooms = Array.from(roomStore.values()).filter((r) => !r.inTrash);

    const exactMatch =
      code && roomId
        ? allRooms.find((r) => r.id === roomId && String(r.inviteCode || '').trim() === code)
        : undefined;
    const codeMatch = code
      ? allRooms.find((r) => String(r.inviteCode || '').trim() === code)
      : undefined;
    const idMatch = roomId ? allRooms.find((r) => r.id === roomId) : undefined;
    const matched = exactMatch || codeMatch || idMatch;

    if (!matched) {
      res.status(404).json({
        found: false,
        error: '未找到对应邀请码的会议房间，可能未在当前环境创建或已删除。',
      });
      return;
    }

    res.json({ found: true, room: matched });
  });

  app.post('/api/rooms/bootstrap', (req, res) => {
    const { rooms } = req.body as { rooms?: ServerRoomRecord[] };
    if (!Array.isArray(rooms)) {
      res.status(400).json({ error: 'rooms array required' });
      return;
    }
    let changed = false;
    for (const incoming of rooms) {
      if (!incoming || typeof incoming.id !== 'string') continue;
      if (deletedRoomIds.has(incoming.id)) continue;
      const existing = roomStore.get(incoming.id);
      if (!existing) {
        roomStore.set(incoming.id, {
          ...incoming,
          updatedAt: typeof incoming.updatedAt === 'number' ? incoming.updatedAt : Date.now(),
        });
        changed = true;
      } else {
        const incomingTs = typeof incoming.updatedAt === 'number' ? incoming.updatedAt : 0;
        const existingTs = typeof existing.updatedAt === 'number' ? existing.updatedAt : 0;
        if (incomingTs > existingTs) {
          roomStore.set(incoming.id, incoming);
          changed = true;
        }
      }
    }
    if (changed) {
      saveRoomsToDisk(roomStore, deletedRoomIds);
      broadcastRoomEvent({ type: 'sync', rooms: Array.from(roomStore.values()) });
    }
    res.json({ rooms: Array.from(roomStore.values()) });
  });

  app.post('/api/rooms', (req, res) => {
    const { room } = req.body as { room?: ServerRoomRecord };
    if (!room || typeof room.id !== 'string') {
      res.status(400).json({ error: 'room object with id required' });
      return;
    }
    deletedRoomIds.delete(room.id);
    const saved: ServerRoomRecord = {
      ...room,
      updatedAt: typeof room.updatedAt === 'number' ? room.updatedAt : Date.now(),
    };
    roomStore.set(saved.id, saved);
    saveRoomsToDisk(roomStore, deletedRoomIds);
    broadcastRoomEvent({ type: 'upsert', room: saved });
    res.json({ room: saved });
  });

  app.put('/api/rooms/:id', (req, res) => {
    const roomId = req.params.id;
    const {
      room,
      baseUpdatedAt,
      changedKeys,
      removedMemberIds,
      removedRequestIds,
      audienceCountDelta,
    } = req.body as {
      room?: ServerRoomRecord;
      baseUpdatedAt?: number;
      changedKeys?: string[];
      removedMemberIds?: string[];
      removedRequestIds?: string[];
      audienceCountDelta?: number;
    };
    if (!room || typeof room.id !== 'string') {
      res.status(400).json({ error: 'room object with id required' });
      return;
    }
    if (deletedRoomIds.has(roomId)) {
      res.status(404).json({ error: 'room deleted' });
      return;
    }

    const existing = roomStore.get(roomId);
    const existingTs = typeof existing?.updatedAt === 'number' ? existing.updatedAt : 0;
    const isConcurrent =
      Boolean(existing) &&
      typeof baseUpdatedAt === 'number' &&
      baseUpdatedAt > 0 &&
      existingTs > baseUpdatedAt &&
      Array.isArray(changedKeys);

    let merged: ServerRoomRecord;
    if (isConcurrent && existing) {
      merged = { ...existing };
      const removedMembersSet = new Set(Array.isArray(removedMemberIds) ? removedMemberIds : []);
      const removedReqsSet = new Set(Array.isArray(removedRequestIds) ? removedRequestIds : []);

      for (const key of changedKeys!) {
        if (key === 'id' || key === 'updatedAt') continue;

        if (key === 'utterances') {
          const existingUtts = Array.isArray(existing.utterances)
            ? (existing.utterances as Array<{ id: string; status?: string }>)
            : [];
          const incomingUtts = Array.isArray(room.utterances)
            ? (room.utterances as Array<{ id: string; status?: string }>)
            : [];
          const incomingMap = new Map(incomingUtts.map((u) => [u.id, u]));
          const mergedList = existingUtts.map((eu) => incomingMap.get(eu.id) || eu);
          const existingIdSet = new Set(existingUtts.map((u) => u.id));
          for (const iu of incomingUtts) {
            if (!existingIdSet.has(iu.id)) {
              mergedList.push(iu);
            }
          }
          merged.utterances = mergedList;
        } else if (key === 'members') {
          const existingMembers = Array.isArray(existing.members)
            ? (existing.members as Array<{ id: string }>)
            : [];
          const incomingMembers = Array.isArray(room.members)
            ? (room.members as Array<{ id: string }>)
            : [];
          const incomingMap = new Map(incomingMembers.map((m) => [m.id, m]));
          const keptExisting = existingMembers
            .filter((em) => !removedMembersSet.has(em.id))
            .map((em) => incomingMap.get(em.id) || em);
          const keptIds = new Set(keptExisting.map((m) => m.id));
          for (const im of incomingMembers) {
            if (!keptIds.has(im.id)) {
              keptExisting.push(im);
            }
          }
          merged.members = keptExisting;
        } else if (key === 'speakerRequests') {
          const existingReqs = Array.isArray(existing.speakerRequests)
            ? (existing.speakerRequests as Array<{ id: string }>)
            : [];
          const incomingReqs = Array.isArray(room.speakerRequests)
            ? (room.speakerRequests as Array<{ id: string }>)
            : [];
          const incomingMap = new Map(incomingReqs.map((r) => [r.id, r]));
          const keptExisting = existingReqs
            .filter((er) => !removedReqsSet.has(er.id))
            .map((er) => incomingMap.get(er.id) || er);
          const keptIds = new Set(keptExisting.map((r) => r.id));
          for (const ir of incomingReqs) {
            if (!keptIds.has(ir.id)) {
              keptExisting.push(ir);
            }
          }
          merged.speakerRequests = keptExisting;
        } else if (key === 'activeAudienceCount' && typeof audienceCountDelta === 'number') {
          const baseCount =
            typeof existing.activeAudienceCount === 'number' ? existing.activeAudienceCount : 0;
          merged.activeAudienceCount = Math.max(0, baseCount + audienceCountDelta);
        } else {
          merged[key] = room[key];
        }
      }
    } else {
      merged = { ...room };
    }

    const incomingTs = typeof room.updatedAt === 'number' ? room.updatedAt : 0;
    const saved: ServerRoomRecord = {
      ...merged,
      id: roomId,
      updatedAt: Math.max(Date.now(), existingTs + 1, incomingTs),
    };
    roomStore.set(roomId, saved);
    saveRoomsToDisk(roomStore, deletedRoomIds);
    broadcastRoomEvent({ type: 'upsert', room: saved });
    res.json({ room: saved });
  });

  app.delete('/api/rooms/:id', (req, res) => {
    const roomId = req.params.id;
    roomStore.delete(roomId);
    deletedRoomIds.add(roomId);
    saveRoomsToDisk(roomStore, deletedRoomIds);
    broadcastRoomEvent({ type: 'delete', roomId });
    res.json({ ok: true, roomId });
  });

  app.post('/api/translate', async (req, res) => {
    const startedAt = Date.now();
    try {
      const {
        text,
        sourceLang,
        targetLang,
        glossaryHints,
        instructionNote,
        bilingualPair,
        candidateSourceLangs,
      } = req.body as {
        text?: string;
        sourceLang?: string;
        targetLang?: string;
        glossaryHints?: string[];
        instructionNote?: string;
        bilingualPair?: string[];
        candidateSourceLangs?: string[];
      };

      if (!text || !text.trim()) {
        res.status(400).json({ error: '待翻译原文不能为空。' });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          error: '未检测到有效的 GEMINI_API_KEY，请在 Settings > Secrets 面板配置后使用实时 AI 字幕翻译。真人双轨广播可继续运行。',
        });
        return;
      }

      const hasBilingualPair =
        Array.isArray(bilingualPair) &&
        bilingualPair.length === 2 &&
        bilingualPair[0] &&
        bilingualPair[1] &&
        bilingualPair[0] !== bilingualPair[1];

      const srcLabel =
        sourceLang === 'auto'
          ? '自动识别实际发言语种'
          : LANG_LABEL[sourceLang || 'zh'] || sourceLang || '简体中文';
      const tgtLabel = LANG_LABEL[targetLang || 'vi'] || targetLang || '越南语';
      const glossaryText =
        glossaryHints && glossaryHints.length > 0
          ? `术语与专名提示（务必严格匹配或保留数字/日期）：${glossaryHints.join('、')}`
          : '无额外术语提示';

      let promptContents = '';
      if (hasBilingualPair) {
        const [pairA, pairB] = bilingualPair as [string, string];
        const labelA = LANG_LABEL[pairA] || pairA;
        const labelB = LANG_LABEL[pairB] || pairB;
        promptContents = `本场会议为【${pairA} (${labelA}) ↔ ${pairB} (${labelB})】双语言互转模式。
请先判断原文实际使用的语言（${pairA} 或 ${pairB}）：
- 若发言为 ${pairA}（${labelA}），请将 detectedSourceLang 设为 "${pairA}"，resolvedTargetLang 设为 "${pairB}"，并将原文精准翻译为【${labelB}】；
- 若发言为 ${pairB}（${labelB}），请将 detectedSourceLang 设为 "${pairB}"，resolvedTargetLang 设为 "${pairA}"，并将原文精准翻译为【${labelA}】；
- 若发言夹杂或偏其他语种，请按最接近的主导语种判定并互转为另一方语种，绝不可原样回显同语种文本。
${glossaryText}
${instructionNote ? `补充要求：${instructionNote}\n` : ''}原文：${text}`;
      } else {
        const candidateLabels =
          Array.isArray(candidateSourceLangs) && candidateSourceLangs.length > 0
            ? `本场会议预设的多语输入语种范围：${candidateSourceLangs
                .map((c) => `${c}(${LANG_LABEL[c] || c})`)
                .join('、')}。`
            : '';
        promptContents = `请先准确识别下面这段会议发言实际使用的语言代码（如 zh, en, vi, ja, ko, fr, de, es 等），再将其精准翻译为【${tgtLabel}】（参考源语言设置：${srcLabel}；${candidateLabels}如果发言者实际说的是另一语种，如在中文房间说了英语，请按实际语种识别并翻译为目标语，不要因为源语言标签而原样回显或拒译）。\n${glossaryText}\n${
          instructionNote ? `补充要求：${instructionNote}\n` : ''
        }原文：${text}`;
      }

      const responseText = await generateStructuredJsonWithRetry(ai, {
        contents: promptContents,
        systemInstruction:
          '你是 VAMX 企业级实时会议字幕与同声传译引擎。输出 JSON 格式，准确返回 detectedSourceLang（ISO 语种短代码：zh/en/vi/ja/ko/fr/de/es/th/id 等）、resolvedTargetLang（实际翻译输出的目标语种短代码）与 translation，准确保留人名、地名、日期时间与数字数量，确保越南语变音符号及日韩语文字完整无误。',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            detectedSourceLang: {
              type: Type.STRING,
              description: '实际发言文本的 ISO 语种短代码，例如 zh, en, vi, ja, ko。',
            },
            resolvedTargetLang: {
              type: Type.STRING,
              description: '实际输出译文对应的目标语种短代码。',
            },
            translation: {
              type: Type.STRING,
              description: '准确流畅的目标语译文，保留完整变音符号和数字。',
            },
            terminologyMatched: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '命中的专有术语或关键实体（例如 kho Hải Phòng, Lâm Lam, 25 thùng）。',
            },
          },
          required: ['detectedSourceLang', 'translation', 'terminologyMatched'],
        },
      });

      const parsed = parseAiJson<{
        detectedSourceLang?: string;
        resolvedTargetLang?: string;
        translation?: string;
        terminologyMatched?: string[];
      }>(responseText);

      const rawDetected = (parsed.detectedSourceLang || sourceLang || 'zh').toLowerCase().split('-')[0];
      let resolvedTargetLang = parsed.resolvedTargetLang || targetLang || 'en';
      if (hasBilingualPair) {
        const [pairA, pairB] = bilingualPair as [string, string];
        resolvedTargetLang = rawDetected === pairA ? pairB : rawDetected === pairB ? pairA : resolvedTargetLang;
      }

      res.json({
        detectedSourceLang: parsed.detectedSourceLang || sourceLang || 'zh',
        resolvedTargetLang,
        translation: parsed.translation ?? '',
        terminologyMatched: Array.isArray(parsed.terminologyMatched) ? parsed.terminologyMatched : [],
        latencyMs: Date.now() - startedAt,
      });
    } catch (err: unknown) {
      const readable = formatReadableAiError(err, 'AI 翻译服务暂时不可用');
      res.status(502).json({
        error: `AI 字幕线路异常：${readable}`,
        latencyMs: Date.now() - startedAt,
      });
    }
  });

  app.post('/api/minutes', async (req, res) => {
    try {
      const { roomName, sourceLang, targetLang, uiLocale, utterances } = req.body as {
        roomName?: string;
        sourceLang?: string;
        targetLang?: string;
        uiLocale?: string;
        utterances?: Array<{
          id: string;
          timeLabel: string;
          speakerRole: string;
          sourceText: string;
          confirmedTranslation?: string;
          status?: string;
        }>;
      };

      const validUtterances = (utterances || []).filter((u) => u.sourceText && u.sourceText.trim());
      if (validUtterances.length === 0) {
        res.status(400).json({ error: '当前会议缺少可用的语音转写文本，暂无法生成会议纪要。' });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.status(503).json({
          error: '未检测到有效的 GEMINI_API_KEY，请在 Settings > Secrets 面板配置后生成 AI 纪要。',
        });
        return;
      }

      const localeCfg = UI_LOCALE_INSTRUCTION[uiLocale || 'zh'] || UI_LOCALE_INSTRUCTION.zh;
      const missingOrDraftCount = validUtterances.filter(
        (u) => !u.confirmedTranslation?.trim() || u.status === 'failed' || u.status === 'draft'
      ).length;

      const transcriptBlock = validUtterances
        .map((u) => {
          const trans = u.confirmedTranslation?.trim()
            ? u.confirmedTranslation.trim()
            : '（该段译文缺失或待人工确认）';
          return `[ID:${u.id}] [${u.timeLabel}] (${u.speakerRole}) 原文: ${u.sourceText.trim()} | 译文: ${trans}`;
        })
        .join('\n');

      const responseText = await generateStructuredJsonWithRetry(ai, {
        contents: `请以专业会议秘书视角，对以下双语同声传译会议记录进行深度梳理与清晰分析，并用【${localeCfg.langName}】输出结构化会议纪要 JSON。

会议名称：${roomName || '双语同传会议'}
语言方向：${sourceLang || 'zh'} -> ${targetLang || 'vi'}
有效发言段落数：${validUtterances.length}（其中未确认或缺失译文段落：${missingOrDraftCount}）

会议发言逐段记录：
${transcriptBlock}

分析与输出要求：
1. summary：用 2–4 句清晰概括本次会议的核心目的、讨论重点、关键数据/时间节点及当前需要推进的重点。
2. topics：提炼 2–5 个简洁的议题标签。
3. topicAnalyses：逐一展开每个核心议题的详细分析：
   - topic：议题名称
   - discussionPoints：2–3 条具体讨论细节（保留关键数字、比率、日期、地点）
   - decisionOrOutcome：该议题目前的明确结论或待推进状态
   - sourceTimestamps：关联的原文时间戳数组（如 ["00:15", "01:08"]）
4. keyConclusions：提炼可验证的关键结论，严格对应原文 sourceSegmentId 与 sourceTimestamp。
5. actionItems：拆解所有可执行待办事项；若原文未明确指出负责人（owner）或截止时间（deadline），必须严格填写 "${localeCfg.pendingToken}"，禁止臆造。
6. risksAndOpenQuestions：明确指出尚未敲定的事项、缺少负责人/截止时间的待办风险，或记录中存在译文缺失/待人工核对的段落提示。`,
        systemInstruction: `你是 VAMX 企业级会后归档与纪要分析助手。请输出客观、清晰、结构完整的会议分析，严格依据给定逐段文本提取事实、数字与时间节点，不得编造未提及的内容。所有输出语言请使用 ${localeCfg.langName}。未明确提及负责人或截止时间的字段一律输出 "${localeCfg.pendingToken}"。`,
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING, description: '清晰完整的会议摘要。' },
            topics: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '核心议题标签列表。',
            },
            topicAnalyses: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  topic: { type: Type.STRING },
                  discussionPoints: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  decisionOrOutcome: { type: Type.STRING },
                  sourceTimestamps: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: ['topic', 'discussionPoints', 'decisionOrOutcome', 'sourceTimestamps'],
              },
            },
            keyConclusions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  conclusion: { type: Type.STRING },
                  sourceTimestamp: { type: Type.STRING },
                  sourceSegmentId: { type: Type.STRING },
                },
                required: ['conclusion', 'sourceTimestamp', 'sourceSegmentId'],
              },
            },
            actionItems: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  task: { type: Type.STRING },
                  owner: { type: Type.STRING },
                  deadline: { type: Type.STRING },
                  quantityOrDetail: { type: Type.STRING },
                  sourceTimestamp: { type: Type.STRING },
                  sourceSegmentId: { type: Type.STRING },
                  sourceQuote: { type: Type.STRING },
                },
                required: [
                  'task',
                  'owner',
                  'deadline',
                  'quantityOrDetail',
                  'sourceTimestamp',
                  'sourceSegmentId',
                  'sourceQuote',
                ],
              },
            },
            risksAndOpenQuestions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '待确认风险、缺口或译文异常提醒。',
            },
          },
          required: [
            'summary',
            'topics',
            'topicAnalyses',
            'keyConclusions',
            'actionItems',
            'risksAndOpenQuestions',
          ],
        },
      });

      const parsed = parseAiJson<Record<string, unknown>>(responseText);
      res.json(parsed);
    } catch (err: unknown) {
      const readable = formatReadableAiError(err, '纪要生成失败，请稍后重试。');
      res.status(502).json({ error: readable });
    }
  });

  // =========================================================================
  // VAMX AI Meeting Assistant V1.0 — Persistence, Ask VAMX, Notes, MCP
  // =========================================================================

  app.get('/api/meeting-notes', (_req, res) => {
    res.json({ notes: Array.from(meetingNotesStore.values()) });
  });

  app.post('/api/meeting-notes/bootstrap', (req, res) => {
    const { notes } = req.body as { notes?: ServerMeetingNoteRecord[] };
    if (!Array.isArray(notes)) {
      res.status(400).json({ error: 'notes array required' });
      return;
    }
    let changed = false;
    for (const incoming of notes) {
      if (!incoming || typeof incoming.id !== 'string') continue;
      const existing = meetingNotesStore.get(incoming.id);
      const inTs = typeof incoming.updatedAt === 'number' ? incoming.updatedAt : 0;
      const exTs = typeof existing?.updatedAt === 'number' ? existing.updatedAt : 0;
      if (!existing || inTs > exTs) {
        meetingNotesStore.set(incoming.id, incoming);
        changed = true;
      }
    }
    if (changed) saveMeetingNotesToDisk(meetingNotesStore);
    res.json({ notes: Array.from(meetingNotesStore.values()) });
  });

  app.post('/api/meeting-notes', (req, res) => {
    const { note } = req.body as { note?: ServerMeetingNoteRecord };
    if (!note || typeof note.id !== 'string') {
      res.status(400).json({ error: 'note object with id required' });
      return;
    }
    const saved: ServerMeetingNoteRecord = {
      ...note,
      updatedAt: typeof note.updatedAt === 'number' ? note.updatedAt : Date.now(),
    };
    meetingNotesStore.set(saved.id, saved);
    saveMeetingNotesToDisk(meetingNotesStore);
    res.json({ note: saved });
  });

  app.put('/api/meeting-notes/:id', (req, res) => {
    const noteId = req.params.id;
    const { note } = req.body as { note?: ServerMeetingNoteRecord };
    if (!note || typeof note.id !== 'string') {
      res.status(400).json({ error: 'note object with id required' });
      return;
    }
    const saved: ServerMeetingNoteRecord = {
      ...note,
      id: noteId,
      updatedAt: Date.now(),
    };
    meetingNotesStore.set(noteId, saved);
    saveMeetingNotesToDisk(meetingNotesStore);
    res.json({ note: saved });
  });

  app.delete('/api/meeting-notes/:id', (req, res) => {
    const noteId = req.params.id;
    meetingNotesStore.delete(noteId);
    saveMeetingNotesToDisk(meetingNotesStore);
    res.json({ ok: true, id: noteId });
  });

  interface ParsedContextLine {
    timeLabel?: string;
    speaker?: string;
    text: string;
    kind: 'transcript' | 'highlight' | 'note' | 'kb';
    sourceTitle: string;
  }

  const parseMeetingContextLines = (
    meetingContext: string,
    knowledgeBaseContext: string
  ): { title: string; entries: ParsedContextLine[] } => {
    const titleMatch = meetingContext.match(/会议标题[：:]\s*([^\n]+)/);
    const title = titleMatch ? titleMatch[1].trim() : '当前会议';
    const entries: ParsedContextLine[] = [];

    let section: 'none' | 'note' | 'highlight' | 'transcript' = 'none';
    for (const raw of meetingContext.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith('人工笔记')) { section = 'note'; continue; }
      if (line.startsWith('重点标记')) { section = 'highlight'; continue; }
      if (line.startsWith('转写记录')) { section = 'transcript'; continue; }
      if (line.startsWith('会议标题') || line.startsWith('（当前暂无')) continue;

      const tsMatch = line.match(/^\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*(.+)$/);
      if (section === 'transcript' && tsMatch) {
        const body = tsMatch[2].replace(/\s*\(译:.*\)$/, '').trim();
        const spMatch = body.match(/^([^:：]{1,20})[:：]\s*(.+)$/);
        entries.push({
          timeLabel: tsMatch[1],
          speaker: spMatch ? spMatch[1].trim() : undefined,
          text: spMatch ? spMatch[2].trim() : body,
          kind: 'transcript',
          sourceTitle: title,
        });
      } else if (section === 'highlight' && tsMatch) {
        entries.push({
          timeLabel: tsMatch[1],
          text: tsMatch[2].trim(),
          kind: 'highlight',
          sourceTitle: title,
        });
      } else if (section === 'note') {
        entries.push({
          text: line.replace(/^[-*#]+\s*/, '').trim(),
          kind: 'note',
          sourceTitle: title,
        });
      } else if (line.length >= 6) {
        entries.push({
          text: line,
          kind: 'note',
          sourceTitle: title,
        });
      }
    }

    if (knowledgeBaseContext) {
      let kbTitle = '历史会议';
      for (const raw of knowledgeBaseContext.split('\n')) {
        const line = raw.trim();
        if (!line) continue;
        const headerMatch = line.match(/^【([^】]+)】/);
        if (headerMatch) {
          kbTitle = headerMatch[1].trim();
          continue;
        }
        if (line.length >= 8) {
          entries.push({
            text: line.replace(/^[-*•]\s*/, ''),
            kind: 'kb',
            sourceTitle: kbTitle,
          });
        }
      }
    }
    return { title, entries };
  };

  const buildLocalAskVamxResponse = (params: {
    question: string;
    quickAction?: string;
    scopeLabel?: string;
    meetingContext: string;
    knowledgeBaseContext: string;
  }) => {
    const q = `${params.quickAction || ''} ${params.question}`.trim();
    const { title, entries } = parseMeetingContextLines(
      params.meetingContext,
      params.knowledgeBaseContext
    );
    const transcripts = entries.filter((e) => e.kind === 'transcript');
    const highlights = entries.filter((e) => e.kind === 'highlight');
    const notes = entries.filter((e) => e.kind === 'note');
    const kbEntries = entries.filter((e) => e.kind === 'kb');

    const toCitation = (e: ParsedContextLine, idx: number) => ({
      sourceType: e.kind === 'kb' ? 'history-meeting' : e.kind === 'highlight' ? 'highlight' : e.kind === 'note' ? 'manual-note' : 'current-meeting',
      sourceId: e.kind === 'kb' ? `kb-${idx}` : 'current',
      sourceTitle: e.sourceTitle,
      timestamp: e.timeLabel,
      quote: e.text.slice(0, 90),
    });

    if (entries.length === 0) {
      return {
        answer: '当前会议还没有录入转写记录或人工笔记。你可以先开启录音、在转写页补充几条发言记录，或打开顶部带有完整对话的测试会议（如「2026 Q1 东南亚新厂上线与跨境同传联调周会」）来体验实时问答。',
        dataCutoffLabel: `${params.scopeLabel || '当前会议'} · 暂无内容`,
        infoSufficient: false,
        statusFlags: ['待补充记录'],
        citations: [],
        suggestedFollowUps: ['汇总近期待办', '当前讨论重点', '总结分歧'],
      };
    }

    const firstTs = transcripts[0]?.timeLabel;
    const lastTs = transcripts[transcripts.length - 1]?.timeLabel;
    const cutoff = firstTs && lastTs ? `${title} ${firstTs}–${lastTs}` : `${params.scopeLabel || title} 现有记录`;

    if (/待办|行动|任务|跟进/.test(q)) {
      const actionRegex = /负责|下周|本周|之前|截止|完成|确认|提交|交付|发送|安排|验证|推进|准备|同步|上线|跟进|补齐/;
      const matched = [...transcripts, ...notes, ...highlights].filter((e) => actionRegex.test(e.text)).slice(0, 6);
      const list = matched.length > 0 ? matched : transcripts.slice(-3);
      return {
        answer: `根据当前会议内容，整理出以下需要重点跟进的事项：\n${list
          .map((e, i) => `${i + 1}. ${e.timeLabel ? `[${e.timeLabel}] ` : ''}${e.speaker ? `${e.speaker}：` : ''}${e.text}`)
          .join('\n')}\n\n提示：未明确说明负责人或截止日期的条目请以会后最终确认为准。`,
        dataCutoffLabel: cutoff,
        infoSufficient: matched.length > 0,
        statusFlags: ['已整理待办', '待确认项已标注'],
        citations: list.slice(0, 3).map(toCitation),
        suggestedFollowUps: ['提取会议中的关键数字与时间节点', '总结尚未达成一致的分歧点', '建议我接下来提问'],
      };
    }

    if (/数字|报价|价格|金额|预算|数量|时间|节点|指标|占比/.test(q)) {
      const numRegex = /\d+(\.\d+)?\s*(%|万|千|元|¥|\$|台|套|人|天|周|月|年|号|日|点|分钟|小时|Mbps|ms|USD|CNY|VND)/i;
      const matched = entries.filter((e) => numRegex.test(e.text) || /\d{2,}/.test(e.text)).slice(0, 7);
      const list = matched.length > 0 ? matched : transcripts.slice(-3);
      return {
        answer: matched.length > 0
          ? `已提取当前资料中提到的关键数字、时间与指标：\n${matched
              .map((e, i) => `${i + 1}. ${e.timeLabel ? `[${e.timeLabel}] ` : ''}${e.speaker ? `${e.speaker}：` : ''}${e.text}`)
              .join('\n')}`
          : '目前记录里暂未出现明确报价或量化数字，建议重点确认交付周期、预算范围和验收指标。',
        dataCutoffLabel: cutoff,
        infoSufficient: matched.length > 0,
        statusFlags: matched.length > 0 ? ['已提取量化信息'] : ['信息不足'],
        citations: list.slice(0, 3).map(toCitation),
        suggestedFollowUps: ['提取所有待办事项', '目前有哪些风险需要关注？'],
      };
    }

    if (/提问|建议我|怎么问/.test(q)) {
      const anchor = transcripts[transcripts.length - 1]?.text.slice(0, 28) || title;
      const hlAnchor = highlights[0]?.text.slice(0, 24);
      const questions = [
        `针对刚才提到的「${anchor}…」，目前的唯一负责人和验收截止日期分别是什么？`,
        hlAnchor
          ? `关于重点标记项「${hlAnchor}…」，是否存在外部依赖或预算阻塞？`
          : '如果本周五前必须给出第一版方案，哪些部分可以先行验证、哪些需要延后？',
        '各参与方对最终上线标准是否完全一致？有哪些边界情况尚未讨论？',
      ];
      return {
        answer: `结合当前讨论进展，建议你可以直接抛出以下 3 个问题推动收敛：\n${questions.map((t, i) => `${i + 1}. ${t}`).join('\n')}`,
        dataCutoffLabel: cutoff,
        infoSufficient: true,
        statusFlags: ['提问建议'],
        citations: (highlights.length ? highlights : transcripts.slice(-2)).slice(0, 2).map(toCitation),
        suggestedFollowUps: ['帮我组织一段专业回答', '汇总目前达成的一致结论'],
      };
    }

    if (/分歧|风险|争议|待确认|卡点|阻塞/.test(q)) {
      const riskRegex = /但是|不过|担心|风险|延期|冲突|待确认|还没|尚未|问题|卡点|不够|超支|缺|难点|分歧|权限/;
      const matched = entries.filter((e) => riskRegex.test(e.text)).slice(0, 6);
      const list = matched.length > 0 ? matched : transcripts.slice(-2);
      return {
        answer: matched.length > 0
          ? `当前会议中识别到以下待确认问题与潜在风险：\n${matched
              .map((e, i) => `${i + 1}. ${e.timeLabel ? `[${e.timeLabel}] ` : ''}${e.speaker ? `${e.speaker}：` : ''}${e.text}`)
              .join('\n')}`
          : '当前记录中暂未出现明显冲突，但仍建议会前确认负责人、交付时间与跨团队依赖。',
        dataCutoffLabel: cutoff,
        infoSufficient: matched.length > 0,
        statusFlags: ['风险与分歧梳理'],
        citations: list.slice(0, 3).map(toCitation),
        suggestedFollowUps: ['提取需要跟进的待办任务', '我错过了哪些关键结论？'],
      };
    }

    if (/错过|刚才|重点|议题|聚焦|小结|总结|回答/.test(q)) {
      const recent = transcripts.slice(-4);
      const bulletSources = [
        ...highlights.slice(0, 2).map((h) => `【重点标记】${h.timeLabel ? `[${h.timeLabel}] ` : ''}${h.text}`),
        ...recent.map((s) => `${s.timeLabel ? `[${s.timeLabel}] ` : ''}${s.speaker ? `${s.speaker}：` : ''}${s.text}`),
      ];
      if (bulletSources.length === 0) {
        bulletSources.push(...notes.slice(0, 4).map((n) => n.text));
      }
      const noteHint = notes.length > 0 ? `\n\n人工笔记备忘：${notes.slice(0, 2).map((n) => n.text).join('；')}` : '';
      return {
        answer: `为你整理了截至目前的最新讨论重点：\n${bulletSources
          .slice(0, 5)
          .map((line, idx) => `${idx + 1}. ${line}`)
          .join('\n')}${noteHint}`,
        dataCutoffLabel: cutoff,
        infoSufficient: true,
        statusFlags: ['基于当前会议实时整理'],
        citations: [...highlights.slice(0, 1), ...recent.slice(-2)].map(toCitation),
        suggestedFollowUps: ['提取所有待办事项', '提取关键数字与时间节点', '建议我提问'],
      };
    }

    // General keyword relevance search across current meeting + knowledge base
    const terms = params.question
      .replace(/[？?。！!，,、；;：:"'()（）]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2);
    const pool = [...transcripts, ...highlights, ...notes, ...kbEntries];
    const scored = pool
      .map((e) => {
        let score = 0;
        for (const t of terms) {
          if (e.text.includes(t)) score += 3;
          if (e.sourceTitle.includes(t)) score += 1;
        }
        // Fallback character bigram overlap for Chinese free-form questions
        if (score === 0 && params.question.length >= 2) {
          for (let i = 0; i < Math.min(params.question.length - 1, 10); i++) {
            const bg = params.question.slice(i, i + 2);
            if (!/[的了是在我你他有和与呢吗？]/.test(bg) && e.text.includes(bg)) score += 1;
          }
        }
        return { e, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map((x) => x.e);

    const picks = scored.length > 0 ? scored : [...highlights.slice(0, 1), ...transcripts.slice(-3)].slice(0, 4);
    return {
      answer:
        scored.length > 0
          ? `围绕你的问题，在当前会议记录中找到以下最相关的信息：\n${picks
              .map((e, i) => `${i + 1}. ${e.timeLabel ? `[${e.timeLabel}] ` : ''}${e.speaker ? `${e.speaker}：` : ''}${e.text}`)
              .join('\n')}`
          : `在现有记录中暂未找到与「${params.question.trim().slice(0, 20)}」完全匹配的原文，先为你展示最近的关键讨论：\n${picks
              .map((e, i) => `${i + 1}. ${e.timeLabel ? `[${e.timeLabel}] ` : ''}${e.speaker ? `${e.speaker}：` : ''}${e.text}`)
              .join('\n')}`,
      dataCutoffLabel: cutoff,
      infoSufficient: scored.length > 0,
      statusFlags: scored.length > 0 ? ['已关联原文出处'] : ['参考最近记录'],
      citations: picks.slice(0, 3).map(toCitation),
      suggestedFollowUps: ['我错过了什么？', '提取所有待办事项', '总结分歧与风险'],
    };
  };

  const buildLocalGenerateResponse = (params: {
    mode?: string;
    meetingTitle?: string;
    manualNotes?: string;
    transcriptText?: string;
    highlightsText?: string;
  }) => {
    const title = params.meetingTitle || '会议记录';
    const noteLines = (params.manualNotes || '')
      .split('\n')
      .map((l) => l.replace(/^[-*#]+\s*/, '').trim())
      .filter((l) => l.length >= 4);
    const hlLines = (params.highlightsText || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const txLines = (params.transcriptText || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const actionRegex = /负责|下周|本周|之前|截止|完成|确认|交付|发送|安排|验证|推进|准备|同步|上线|跟进/;
    const extractedActions = [...txLines, ...noteLines]
      .filter((l) => actionRegex.test(l))
      .slice(0, 5)
      .map((l) => {
        const ts = l.match(/^\[(\d{1,2}:\d{2})\]/)?.[1];
        const clean = l.replace(/^\[[^\]]+\]\s*/, '').slice(0, 60);
        return {
          task: clean,
          owner: '待确认',
          deadline: '待确认',
          sourceTimestamp: ts,
          sourceQuote: clean,
        };
      });

    if (params.mode === 'entities') {
      return {
        customerName: '',
        company: '',
        contact: '',
        projectName: title,
        productTags: ['会议记录', 'AI转写', '跨语言协作'],
        requirements: (noteLines.length ? noteLines : txLines).slice(0, 4),
        quoteInfo: '待确认',
      };
    }

    if (params.mode === 'crm') {
      return {
        customerName: '待确认客户',
        contactName: '待确认',
        summary: noteLines.slice(0, 2).join('；') || txLines.slice(0, 2).join('；') || title,
        requirements: (noteLines.length ? noteLines : txLines).slice(0, 4),
        quoteStatus: '待确认',
        purchaseIntent: '沟通推进中',
        openIssues: txLines.filter((l) => /风险|待确认|但是|不过|卡点|权限/.test(l)).slice(0, 3),
        nextSteps: extractedActions.map((a) => a.task).slice(0, 3),
      };
    }

    if (params.mode === 'mindmap') {
      return {
        mindMap: {
          id: 'mm-root',
          label: title,
          children: [
            {
              id: 'mm-notes',
              label: '核心要点',
              children: (noteLines.length ? noteLines : txLines).slice(0, 4).map((l, i) => ({
                id: `mm-n-${i}`,
                label: l.replace(/^\[[^\]]+\]\s*/, '').slice(0, 28),
              })),
            },
            {
              id: 'mm-actions',
              label: '后续待办',
              children: (extractedActions.length ? extractedActions.map((a) => a.task) : ['跟进会议待确认项']).slice(0, 4).map((l, i) => ({
                id: `mm-a-${i}`,
                label: l.slice(0, 28),
              })),
            },
          ],
        },
      };
    }

    const summary =
      noteLines.slice(0, 2).join('；') ||
      txLines.slice(0, 2).map((l) => l.replace(/^\[[^\]]+\]\s*/, '')).join('；') ||
      `已完成「${title}」结构化整理。`;
    const md = [
      `## 一、会议摘要\n${summary}`,
      noteLines.length ? `## 二、人工重点\n${noteLines.slice(0, 6).map((l) => `- ${l}`).join('\n')}` : '',
      hlLines.length ? `## 三、会中标记\n${hlLines.slice(0, 5).map((l) => `- ${l}`).join('\n')}` : '',
      txLines.length ? `## 四、关键讨论摘录\n${txLines.slice(0, 6).map((l) => `- ${l}`).join('\n')}` : '',
      extractedActions.length ? `## 五、行动项\n${extractedActions.map((a) => `- ${a.task}（负责人：${a.owner} / 截止：${a.deadline}）`).join('\n')}` : '',
    ].filter(Boolean).join('\n\n');

    return {
      contentMarkdown: md,
      summary,
      goal: `围绕「${title}」完成信息对齐与行动项收敛`,
      topics: (noteLines.length ? noteLines : ['会议讨论重点']).slice(0, 4).map((l) => l.slice(0, 18)),
      viewpoints: txLines.slice(0, 4),
      keyConclusions: (hlLines.length ? hlLines : noteLines).slice(0, 4).map((l) => ({
        text: l.replace(/^\[[^\]]+\]\s*/, ''),
        timestamp: l.match(/^\[(\d{1,2}:\d{2})\]/)?.[1],
      })),
      confirmedDecisions: noteLines.slice(0, 3),
      pendingQuestions: txLines.filter((l) => /待确认|是否|风险|但是|不过/.test(l)).slice(0, 3),
      risks: txLines.filter((l) => /风险|延期|卡点|超支|缺|权限/.test(l)).slice(0, 3),
      actionItems: extractedActions,
      mindMap: {
        id: 'mm-root',
        label: title,
        children: [
          {
            id: 'mm-key',
            label: '关键要点',
            children: (noteLines.length ? noteLines : txLines).slice(0, 3).map((l, i) => ({
              id: `mm-k-${i}`,
              label: l.replace(/^\[[^\]]+\]\s*/, '').slice(0, 26),
            })),
          },
          {
            id: 'mm-next',
            label: '待办推进',
            children: extractedActions.slice(0, 3).map((a, i) => ({
              id: `mm-nx-${i}`,
              label: a.task.slice(0, 26),
            })),
          },
        ],
      },
    };
  };

  app.post('/api/ask-vamx', async (req, res) => {
    try {
      const {
        question,
        scopeLabel,
        quickAction,
        uiLocale,
        meetingContext,
        knowledgeBaseContext,
        history,
      } = req.body as {
        question?: string;
        scopeLabel?: string;
        quickAction?: string;
        uiLocale?: string;
        meetingContext?: string;
        knowledgeBaseContext?: string;
        history?: Array<{ role: string; content: string }>;
      };

      if (!question || !question.trim()) {
        res.status(400).json({ error: '提问内容不能为空。' });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.json(
          buildLocalAskVamxResponse({
            question: question.trim(),
            quickAction,
            scopeLabel,
            meetingContext: meetingContext || '',
            knowledgeBaseContext: knowledgeBaseContext || '',
          })
        );
        return;
      }

      const localeCfg = UI_LOCALE_INSTRUCTION[uiLocale || 'zh'] || UI_LOCALE_INSTRUCTION.zh;
      const historyBlock = Array.isArray(history) && history.length > 0
        ? history.slice(-6).map((h) => `${h.role === 'user' ? '用户' : 'Ask VAMX'}: ${h.content}`).join('\n')
        : '（首轮提问）';

      const prompt = `回答语言：${localeCfg.langName}
问答范围：${scopeLabel || '当前会议'}
快捷指令：${quickAction || '自由提问'}

【当前上下文资料】
${meetingContext || '（无单场会议上下文）'}

【跨会议知识库资料】
${knowledgeBaseContext || '（未加载其他历史会议资料）'}

【最近对话历史】
${historyBlock}

【用户问题】
${question.trim()}

请严格基于上述资料作答：
1. 绝不编造未提及的事实、姓名、金额、负责人或截止时间。
2. 明确区分：已确认事实 / 客户表达的意向 / 历史报价 / 最新确认信息 / 待确认事项。若不同会议信息存在冲突，必须指出各自来源名称与时间。
3. 信息不足时将 infoSufficient 设为 false，并清楚告知缺少哪部分内容。
4. citations 数组必须引用真实的 sourceId、sourceTitle、timestamp（若有）和原文摘录 quote。
5. dataCutoffLabel 填写所依据资料的截止时间或范围说明。
6. suggestedFollowUps 提供 2-3 个可点击的追问建议。`;

      const output = await generateInteractionJsonWithRetry(ai, {
        input: prompt,
        systemInstruction: `你是 VAMX AI 会议助手中的 Ask VAMX 引擎。你擅长会中实时问答与跨会议知识库检索。严格依据给定资料回答，保持简洁专业、结构清晰，使用 ${localeCfg.langName} 输出 JSON。未明确指定的负责人或日期一律写 "${localeCfg.pendingToken}"。`,
        thinkingLevel: 'low',
        schema: {
          type: 'object',
          properties: {
            answer: { type: 'string' },
            dataCutoffLabel: { type: 'string' },
            infoSufficient: { type: 'boolean' },
            statusFlags: { type: 'array', items: { type: 'string' } },
            citations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  sourceType: { type: 'string' },
                  sourceId: { type: 'string' },
                  sourceTitle: { type: 'string' },
                  timestamp: { type: 'string' },
                  quote: { type: 'string' },
                },
                required: ['sourceType', 'sourceId', 'sourceTitle', 'quote'],
              },
            },
            suggestedFollowUps: { type: 'array', items: { type: 'string' } },
          },
          required: ['answer', 'dataCutoffLabel', 'infoSufficient', 'citations', 'suggestedFollowUps'],
        },
      });

      const parsed = parseAiJson<Record<string, unknown>>(output);
      res.json(parsed);
    } catch (err: unknown) {
      const readable = formatReadableAiError(err, 'Ask VAMX 暂时不可用，请稍后重试。');
      res.status(502).json({ error: readable });
    }
  });

  app.post('/api/meeting-notes/generate', async (req, res) => {
    try {
      const {
        mode,
        meetingTitle,
        dateLabel,
        manualNotes,
        transcriptText,
        highlightsText,
        askSummaryText,
        templateName,
        templatePrompt,
        uiLocale,
      } = req.body as {
        mode?: 'enhanced' | 'minutes' | 'mindmap' | 'entities' | 'crm';
        meetingTitle?: string;
        dateLabel?: string;
        manualNotes?: string;
        transcriptText?: string;
        highlightsText?: string;
        askSummaryText?: string;
        templateName?: string;
        templatePrompt?: string;
        uiLocale?: string;
      };

      const hasContent = Boolean(
        (manualNotes && manualNotes.trim()) ||
          (transcriptText && transcriptText.trim()) ||
          (highlightsText && highlightsText.trim())
      );
      if (!hasContent) {
        res.status(400).json({ error: '当前会议暂无转写文本或人工笔记，请先记录内容后再生成 AI 成果。' });
        return;
      }

      const ai = getAiClient();
      if (!ai) {
        res.json(
          buildLocalGenerateResponse({
            mode,
            meetingTitle,
            manualNotes,
            transcriptText,
            highlightsText,
          })
        );
        return;
      }

      const localeCfg = UI_LOCALE_INSTRUCTION[uiLocale || 'zh'] || UI_LOCALE_INSTRUCTION.zh;
      const contextBlock = `会议标题：${meetingTitle || '未命名会议'}
日期：${dateLabel || ''}
应用模板：${templateName || '通用会议模板'}
模板指令：${templatePrompt || '按结构化方式完整梳理会议目标、核心议题、观点、结论、决策、风险与待办。'}

【用户人工笔记（最高优先级关注）】
${manualNotes?.trim() || '（暂无手动笔记）'}

【会中重点标记（优先关注）】
${highlightsText?.trim() || '（暂无重点标记）'}

【会中 Ask VAMX 问答参考】
${askSummaryText?.trim() || '（暂无会中问答）'}

【原始会议转写】
${transcriptText?.trim() || '（暂无语音转写）'}`;

      if (mode === 'entities') {
        const output = await generateInteractionJsonWithRetry(ai, {
          input: `请从以下会议资料中识别并提取客户、联系人、公司、项目、产品标签、核心需求与商务报价信息（仅限原文真实出现的内容，未出现的留空或填"${localeCfg.pendingToken}"）：\n\n${contextBlock}`,
          systemInstruction: `你是 VAMX 智能知识关联引擎，输出 ${localeCfg.langName} JSON。禁止臆造未提及信息。`,
          thinkingLevel: 'low',
          schema: {
            type: 'object',
            properties: {
              customerName: { type: 'string' },
              company: { type: 'string' },
              contact: { type: 'string' },
              projectName: { type: 'string' },
              productTags: { type: 'array', items: { type: 'string' } },
              requirements: { type: 'array', items: { type: 'string' } },
              quoteInfo: { type: 'string' },
            },
            required: ['productTags', 'requirements'],
          },
        });
        res.json(parseAiJson<Record<string, unknown>>(output));
        return;
      }

      if (mode === 'crm') {
        const output = await generateInteractionJsonWithRetry(ai, {
          input: `请将以下会议整理为 AICRM 跟进记录草稿。严格区分客户意向与正式订单，禁止虚构报价或承诺，未明确事项填"${localeCfg.pendingToken}"：\n\n${contextBlock}`,
          systemInstruction: `你是 VAMX AICRM 协同助手，输出 ${localeCfg.langName} JSON。所有内容仅作为待用户确认的草稿。`,
          thinkingLevel: 'low',
          schema: {
            type: 'object',
            properties: {
              customerName: { type: 'string' },
              contactName: { type: 'string' },
              summary: { type: 'string' },
              requirements: { type: 'array', items: { type: 'string' } },
              quoteStatus: { type: 'string' },
              purchaseIntent: { type: 'string' },
              openIssues: { type: 'array', items: { type: 'string' } },
              nextSteps: { type: 'array', items: { type: 'string' } },
            },
            required: ['customerName', 'summary', 'requirements', 'quoteStatus', 'purchaseIntent', 'openIssues', 'nextSteps'],
          },
        });
        res.json(parseAiJson<Record<string, unknown>>(output));
        return;
      }

      const output = await generateInteractionJsonWithRetry(ai, {
        input: `生成模式：${mode === 'enhanced' ? 'AI增强笔记（重点扩充并保留用户人工笔记关注点）' : mode === 'mindmap' ? '会议思维导图' : '智能会议纪要（9段完整结构）'}

${contextBlock}

输出要求：
1. contentMarkdown：结构清晰、可直接阅读复制的 Markdown 完整文本（增强笔记优先围绕用户人工笔记与重点标记展开）。
2. summary：2-4句核心总结。
3. goal：会议目标。
4. topics：核心议题标签数组。
5. viewpoints：各方主要观点列表。
6. keyConclusions：关键结论数组，含 text、timestamp（如有）、quote。
7. confirmedDecisions：已确认决策。
8. pendingQuestions：待确认事项。
9. risks：风险及问题。
10. actionItems：待办事项数组。若原文未明确负责人(owner)或截止时间(deadline)，必须严格填写 "${localeCfg.pendingToken}"，严禁擅自分配！
11. mindMap：树形思维导图，根节点为会议主题，二级为 3-5 个核心维度（如会议目标、核心议题、关键决策、客户需求、待办行动），三级为具体要点。`,
        systemInstruction: `你是 VAMX 企业级会议 AI 内容处理引擎。复用行业模板视角进行专业整理，绝不覆盖或修改用户原始记录，绝不臆造未提及的负责人、日期或结论。输出语言：${localeCfg.langName}。未明确负责人或截止时间一律填写 "${localeCfg.pendingToken}"。`,
        thinkingLevel: 'low',
        schema: {
          type: 'object',
          properties: {
            contentMarkdown: { type: 'string' },
            summary: { type: 'string' },
            goal: { type: 'string' },
            topics: { type: 'array', items: { type: 'string' } },
            viewpoints: { type: 'array', items: { type: 'string' } },
            keyConclusions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  text: { type: 'string' },
                  timestamp: { type: 'string' },
                  quote: { type: 'string' },
                },
                required: ['text'],
              },
            },
            confirmedDecisions: { type: 'array', items: { type: 'string' } },
            pendingQuestions: { type: 'array', items: { type: 'string' } },
            risks: { type: 'array', items: { type: 'string' } },
            actionItems: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  task: { type: 'string' },
                  owner: { type: 'string' },
                  deadline: { type: 'string' },
                  sourceTimestamp: { type: 'string' },
                  sourceQuote: { type: 'string' },
                },
                required: ['task', 'owner', 'deadline'],
              },
            },
            mindMap: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                label: { type: 'string' },
                children: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      label: { type: 'string' },
                      tag: { type: 'string' },
                      children: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            id: { type: 'string' },
                            label: { type: 'string' },
                          },
                          required: ['id', 'label'],
                        },
                      },
                    },
                    required: ['id', 'label'],
                  },
                },
              },
              required: ['id', 'label', 'children'],
            },
          },
          required: ['contentMarkdown', 'summary', 'topics', 'actionItems', 'mindMap'],
        },
      });

      res.json(parseAiJson<Record<string, unknown>>(output));
    } catch (err: unknown) {
      const readable = formatReadableAiError(err, 'AI 内容生成失败，请稍后重试。');
      res.status(502).json({ error: readable });
    }
  });

  app.post('/api/meeting-notes/prep', async (req, res) => {
    try {
      const { eventTitle, attendees, relatedMeetingsText, uiLocale } = req.body as {
        eventTitle?: string;
        attendees?: string[];
        relatedMeetingsText?: string;
        uiLocale?: string;
      };
      const ai = getAiClient();
      if (!ai) {
        const who = Array.isArray(attendees) && attendees.length > 0 ? attendees.join('、') : '待确认';
        const excerpt = (relatedMeetingsText || '').split('\n').filter(Boolean).slice(0, 4).map((l) => `- ${l}`).join('\n');
        res.json({
          briefMarkdown: `## 会前准备简报：${eventTitle || '会议'}\n\n- **参会人员**：${who}\n\n### 一、历史关联背景\n${excerpt || '- 暂无关联历史会议记录'}\n\n### 二、建议重点确认问题\n1. 上次遗留行动项当前的完成进度与阻塞点是什么？\n2. 本次会议需要拍板的交付时间、负责人与预算边界？\n3. 跨团队/跨厂区联调有哪些依赖项需提前锁定？\n\n### 三、会中提醒\n- 涉及报价、时间节点与职责划分时建议点击「标记重点」，方便会后一键生成纪要。`,
        });
        return;
      }
      const localeCfg = UI_LOCALE_INSTRUCTION[uiLocale || 'zh'] || UI_LOCALE_INSTRUCTION.zh;
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `即将开始的会议：${eventTitle || '会议'}
参会人：${Array.isArray(attendees) ? attendees.join('、') : '待确认'}
关联历史会议资料：
${relatedMeetingsText || '（暂无历史关联记录）'}

请用 ${localeCfg.langName} 生成简洁实用的会前准备简报（Markdown），包含：1. 会议背景与上次遗留进度；2. 建议重点确认的 3-5 个问题；3. 相关风险与历史承诺提醒。未提及内容明确说明，不编造。`,
        system_instruction: '你是 VAMX 会前准备助手，仅依据给定历史资料生成简报。',
        generation_config: { thinking_level: 'low' },
        store: false,
      });
      res.json({ briefMarkdown: interaction.output_text || '' });
    } catch (err: unknown) {
      const readable = formatReadableAiError(err, '会前简报生成失败');
      res.status(502).json({ error: readable });
    }
  });

  app.post('/api/meeting-notes/transcribe-audio', async (req, res) => {
    try {
      const { audioBase64, mimeType, fileName } = req.body as {
        audioBase64?: string;
        mimeType?: string;
        fileName?: string;
      };
      if (!audioBase64) {
        res.status(400).json({ error: '缺少音频数据。' });
        return;
      }
      const audioAi = getAudioAiClient();
      if (!audioAi) {
        res.status(503).json({
          error: '当前预览环境暂未开启云端音频转写服务，原音频文件已安全保留；您可继续使用实时录音记录或查看已有会议转写示例。',
        });
        return;
      }
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.5-transcribe',
        input: [
          {
            type: 'audio',
            data: audioBase64,
            mime_type: (mimeType || 'audio/mp3') as 'audio/mp3' | 'audio/wav' | 'audio/webm' | 'audio/ogg' | 'audio/m4a',
          },
          {
            type: 'text',
            text: `请准确转写这段会议录音（文件：${fileName || 'recording'}），保留原语言内容与必要标点，不要臆造说话人姓名。`,
          },
        ],
        store: false,
      });
      res.json({ transcript: interaction.output_text || '' });
    } catch (err: unknown) {
      const readable = formatReadableAiError(err, '音频转写失败，请保留原文件后重试。');
      res.status(502).json({ error: readable });
    }
  });

  // In-memory cache for natural Gemini TTS clips (keyed by voice|style|text)
  const ttsAudioCache = new Map<string, { audioBase64: string; mimeType: string }>();

  app.post('/api/tts', async (req, res) => {
    try {
      const { text, voice, style, language } = req.body as {
        text?: string;
        voice?: string;
        style?: string;
        language?: string;
      };
      const cleanText = (text || '').trim();
      if (!cleanText) {
        res.status(400).json({ error: '缺少需要合成的文本内容。' });
        return;
      }
      if (cleanText.length > 500) {
        res.status(400).json({ error: '单次语音合成文本过长，请分段请求。' });
        return;
      }

      const audioAi = getAudioAiClient();
      if (!audioAi) {
        res.status(503).json({
          error: '未检测到 GEMINI_API_KEY，自然语音合成不可用。请在 Settings > Secrets 配置后启用。',
          code: 'NO_API_KEY',
        });
        return;
      }

      const resolvedVoice = (voice || 'Zephyr').trim();
      const resolvedLang = (language || 'zh-CN').trim();
      const resolvedStyle = (
        style ||
        'Warm, relaxed, natural young Chinese woman chatting with a colleague while showing an app. Conversational tone, gentle smile, natural pauses, human and authentic, not like a news anchor or robot.'
      ).trim();

      const cacheKey = `${resolvedVoice}|${resolvedLang}|${resolvedStyle}|${cleanText}`;
      const cached = ttsAudioCache.get(cacheKey);
      if (cached) {
        res.json({ ...cached, cached: true });
        return;
      }

      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: cleanText,
            annotations: [
              {
                type: 'speech_metadata',
                style: resolvedStyle,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: resolvedLang,
              voice: resolvedVoice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: '语音合成未返回音频数据，请稍后重试。' });
        return;
      }

      const payload = {
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      };
      if (ttsAudioCache.size >= 60) {
        const oldestKey = ttsAudioCache.keys().next().value;
        if (oldestKey) ttsAudioCache.delete(oldestKey);
      }
      ttsAudioCache.set(cacheKey, payload);
      res.json({ ...payload, cached: false });
    } catch (err: unknown) {
      const readable = formatReadableAiError(err, '自然语音合成失败，请稍后重试。');
      res.status(502).json({ error: readable });
    }
  });

  app.get('/api/mcp/manifest', (_req, res) => {
    res.json({
      server: 'vamx-mcp-server',
      version: '1.0.0',
      description: 'VAMX 授权范围会议知识库与多语言能力开放接口（遵循组织隔离与用户授权）',
      authMode: 'Bearer OAuth / Workspace Scoped Token',
      tools: [
        { name: 'search_meetings', description: '按关键词或客户检索授权范围内的会议记录', inputSchema: { query: 'string' } },
        { name: 'get_meeting_transcript', description: '获取指定会议的原始转写文本', inputSchema: { meetingId: 'string' } },
        { name: 'get_meeting_minutes', description: '获取指定会议的智能纪要与决策', inputSchema: { meetingId: 'string' } },
        { name: 'extract_action_items', description: '汇总所有或指定会议的待办任务与负责人', inputSchema: { meetingId: 'string?' } },
        { name: 'get_customer_meetings', description: '查询特定客户关联的历史会议列表', inputSchema: { customerName: 'string' } },
        { name: 'query_knowledge_base', description: '通过 Ask VAMX 跨会议问答（需配置 GEMINI_API_KEY）', inputSchema: { question: 'string' } },
        { name: 'translate_text', description: '调用 VAMX 多语言翻译能力（需配置 GEMINI_API_KEY）', inputSchema: { text: 'string', targetLang: 'string' } },
      ],
    });
  });

  app.post('/api/mcp/execute', (req, res) => {
    const { tool, params, notesSnapshot } = req.body as {
      tool?: string;
      params?: Record<string, string>;
      notesSnapshot?: Array<{
        id: string;
        title: string;
        dateLabel: string;
        source: string;
        manualNotes?: string;
        summary?: string;
        customerName?: string;
        actionItems?: Array<{ task: string; owner: string; deadline: string; status: string }>;
        rawTranscript?: Array<{ timeLabel: string; speaker: string; sourceText: string }>;
      }>;
    };

    const records = Array.isArray(notesSnapshot)
      ? notesSnapshot
      : Array.from(meetingNotesStore.values()).map((n) => ({
          id: n.id,
          title: String(n.title || '未命名会议'),
          dateLabel: String(n.dateLabel || ''),
          source: String(n.source || 'pc-meeting'),
          manualNotes: String(n.manualNotes || ''),
          summary: '',
          customerName: '',
          actionItems: Array.isArray(n.actionItems) ? n.actionItems : [],
          rawTranscript: Array.isArray(n.rawTranscript) ? n.rawTranscript : [],
        }));

    if (tool === 'search_meetings') {
      const q = (params?.query || '').trim().toLowerCase();
      const matched = records.filter((r) => {
        if (!q) return true;
        const haystack = [
          r.title,
          r.manualNotes || '',
          r.summary || '',
          r.customerName || '',
          ...(r.rawTranscript || []).map((u) => u.sourceText),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });
      res.json({ ok: true, tool, count: matched.length, results: matched.map((m) => ({ id: m.id, title: m.title, dateLabel: m.dateLabel, source: m.source, customerName: m.customerName })) });
      return;
    }

    if (tool === 'get_meeting_transcript') {
      const target = records.find((r) => r.id === params?.meetingId) || records[0];
      if (!target) {
        res.status(404).json({ ok: false, error: '未找到指定会议记录' });
        return;
      }
      res.json({ ok: true, tool, meetingId: target.id, title: target.title, segments: target.rawTranscript || [] });
      return;
    }

    if (tool === 'get_meeting_minutes') {
      const target = records.find((r) => r.id === params?.meetingId) || records[0];
      if (!target) {
        res.status(404).json({ ok: false, error: '未找到指定会议记录' });
        return;
      }
      res.json({ ok: true, tool, meetingId: target.id, title: target.title, summary: target.summary || target.manualNotes || '暂无已生成纪要' });
      return;
    }

    if (tool === 'extract_action_items') {
      const filtered = params?.meetingId ? records.filter((r) => r.id === params.meetingId) : records;
      const items = filtered.flatMap((r) => (r.actionItems || []).map((a) => ({ ...a, meetingTitle: r.title, meetingId: r.id })));
      res.json({ ok: true, tool, count: items.length, actionItems: items });
      return;
    }

    if (tool === 'get_customer_meetings') {
      const q = (params?.customerName || '').trim().toLowerCase();
      const matched = records.filter((r) => !q || (r.customerName || r.title).toLowerCase().includes(q));
      res.json({ ok: true, tool, count: matched.length, results: matched.map((m) => ({ id: m.id, title: m.title, dateLabel: m.dateLabel, customerName: m.customerName })) });
      return;
    }

    res.json({
      ok: true,
      tool: tool || 'unknown',
      note: '该能力在客户端直接通过对应的 Ask VAMX / 实时翻译受控端点调用。',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VAMX Interpretation Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
