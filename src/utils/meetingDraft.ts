import { MeetingNoteRecord, TranslationMode } from '../types/meetingNotes';

export interface LanguageOption {
  code: string;
  label: string;
  short: string;
  speechLocale: string;
}

export const RECORD_LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'auto', label: '自动识别', short: '自动', speechLocale: 'zh-CN' },
  { code: 'zh', label: '中文', short: '中文', speechLocale: 'zh-CN' },
  { code: 'en', label: 'English', short: 'EN', speechLocale: 'en-US' },
  { code: 'vi', label: 'Tiếng Việt', short: 'VI', speechLocale: 'vi-VN' },
  { code: 'ja', label: '日本語', short: 'JA', speechLocale: 'ja-JP' },
  { code: 'ko', label: '한국어', short: 'KO', speechLocale: 'ko-KR' },
  { code: 'fr', label: 'Français', short: 'FR', speechLocale: 'fr-FR' },
  { code: 'de', label: 'Deutsch', short: 'DE', speechLocale: 'de-DE' },
  { code: 'es', label: 'Español', short: 'ES', speechLocale: 'es-ES' },
  { code: 'it', label: '意大利语', short: 'IT', speechLocale: 'it-IT' },
  { code: 'th', label: 'ไทย', short: 'TH', speechLocale: 'th-TH' },
];

export const TARGET_LANGUAGE_OPTIONS: LanguageOption[] = RECORD_LANGUAGE_OPTIONS.filter(
  (l) => l.code !== 'auto'
);

export function getRecordLangLabel(code: string): string {
  return RECORD_LANGUAGE_OPTIONS.find((l) => l.code === code)?.label || code;
}

export function getRecordLangShort(code: string): string {
  return RECORD_LANGUAGE_OPTIONS.find((l) => l.code === code)?.short || code;
}

const DEFAULT_TITLE_RE = /^(?:.+?\s*·\s*会议记录\s+\d{2}:\d{2}|新会议记录\s+\d{2}:\d{2}|新建记录|新建文字笔记|New note)$/i;

/**
 * Returns true if a record is an unstarted, empty draft that should NOT pollute
 * All Files, Home, folder counts, or Ask VAMX retrieval.
 */
export function isBlankMeetingRecord(note: MeetingNoteRecord): boolean {
  if (note.recordingState === 'recording' || note.recordingState === 'paused') {
    return false;
  }
  const hasAudio = Boolean(note.hasLocalAudio || note.localAudioUrl || note.durationSec > 0);
  const hasTranscript = note.rawTranscript.length > 0;
  const hasManual = note.manualNotes.trim().length > 0;
  const hasHighlights = note.highlights.length > 0;
  const hasVersions = note.generatedVersions.length > 0;
  const hasCollab = Boolean(note.collaborationEnabled && note.linkedRoomId);
  const hasLinkedMedia = Boolean(note.linkedMediaId);
  const hasCustomTitle =
    Boolean(note.titleManuallyEdited) ||
    (note.title.trim().length > 0 && !DEFAULT_TITLE_RE.test(note.title.trim()));

  if (
    hasAudio ||
    hasTranscript ||
    hasManual ||
    hasHighlights ||
    hasVersions ||
    hasCollab ||
    hasLinkedMedia ||
    hasCustomTitle
  ) {
    return false;
  }
  return Boolean(note.isDraft || note.recordingState === 'idle' || note.durationSec === 0);
}

/**
 * Auto-generates a clean, factual title when ending a recording whose title wasn't edited by the user.
 */
export function suggestAutoMeetingTitle(note: MeetingNoteRecord): string | null {
  if (note.titleManuallyEdited) return null;
  if (note.title.trim() && !DEFAULT_TITLE_RE.test(note.title.trim())) return null;

  const firstText =
    note.rawTranscript[0]?.sourceText?.trim() ||
    note.manualNotes
      .split('\n')
      .map((l) => l.replace(/^#+\s*|-\s*|\d+\.\s*/, '').trim())
      .find((l) => l.length > 0) ||
    '';
  if (!firstText) return null;
  const cleaned = firstText.replace(/[。？！.?!]+$/, '').trim();
  if (!cleaned) return null;
  return cleaned.length > 22 ? `${cleaned.slice(0, 22)}…` : cleaned;
}

export interface SavedLanguagePrefs {
  translationMode: TranslationMode;
  sourceLang: string;
  targetLang: string;
  bilingualPair: [string, string];
  multiInputLangs: string[];
  multiOutputLayout: 'unified' | 'per-source';
  perSourceTargets: Record<string, string[]>;
  fallbackTargetLangs: string[];
  onlySelectedInputLangs: boolean;
  targetLangs: string[];
  autoReadTts: boolean;
  ttsRate: number;
  glossaryHints: string[];
}

const LANG_PREFS_KEY = 'vamx_record_lang_prefs_v1';

export function buildDefaultPerSourceTargets(
  inputs: string[],
  existing: Record<string, string[]> | undefined,
  fallback: string[]
): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const src of inputs) {
    const prevList = existing?.[src]?.filter((c) => c !== src);
    if (prevList && prevList.length > 0) {
      result[src] = prevList;
    } else {
      const others = inputs.filter((c) => c !== src);
      result[src] = others.length > 0 ? others : fallback.filter((c) => c !== src);
      if (result[src].length === 0) {
        result[src] = [src === 'zh' ? 'en' : 'zh'];
      }
    }
  }
  return result;
}

export function loadSavedLanguagePrefs(): SavedLanguagePrefs {
  const fallback: SavedLanguagePrefs = {
    translationMode: 'transcribe-only',
    sourceLang: 'auto',
    targetLang: 'zh',
    bilingualPair: ['zh', 'en'],
    multiInputLangs: ['zh', 'en'],
    multiOutputLayout: 'unified',
    perSourceTargets: { zh: ['en'], en: ['zh'] },
    fallbackTargetLangs: ['zh'],
    onlySelectedInputLangs: false,
    targetLangs: ['en'],
    autoReadTts: false,
    ttsRate: 1.0,
    glossaryHints: [],
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(LANG_PREFS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavedLanguagePrefs>;
    const multiInputLangs =
      Array.isArray(parsed.multiInputLangs) && parsed.multiInputLangs.length > 0
        ? parsed.multiInputLangs
        : fallback.multiInputLangs;
    const targetLangs =
      Array.isArray(parsed.targetLangs) && parsed.targetLangs.length > 0
        ? parsed.targetLangs
        : fallback.targetLangs;
    const fallbackTargetLangs =
      Array.isArray(parsed.fallbackTargetLangs) && parsed.fallbackTargetLangs.length > 0
        ? parsed.fallbackTargetLangs
        : fallback.fallbackTargetLangs;
    return {
      translationMode: parsed.translationMode || fallback.translationMode,
      sourceLang: parsed.sourceLang || fallback.sourceLang,
      targetLang: parsed.targetLang || fallback.targetLang,
      bilingualPair:
        Array.isArray(parsed.bilingualPair) && parsed.bilingualPair.length === 2
          ? [parsed.bilingualPair[0], parsed.bilingualPair[1]]
          : fallback.bilingualPair,
      multiInputLangs,
      multiOutputLayout: parsed.multiOutputLayout === 'per-source' ? 'per-source' : 'unified',
      perSourceTargets: buildDefaultPerSourceTargets(
        multiInputLangs,
        parsed.perSourceTargets,
        targetLangs
      ),
      fallbackTargetLangs,
      onlySelectedInputLangs: Boolean(parsed.onlySelectedInputLangs),
      targetLangs,
      autoReadTts: Boolean(parsed.autoReadTts),
      ttsRate: typeof parsed.ttsRate === 'number' ? parsed.ttsRate : fallback.ttsRate,
      glossaryHints: Array.isArray(parsed.glossaryHints) ? parsed.glossaryHints : [],
    };
  } catch {
    return fallback;
  }
}

export function saveLanguagePrefs(patch: Partial<SavedLanguagePrefs>): void {
  if (typeof window === 'undefined') return;
  try {
    const next = { ...loadSavedLanguagePrefs(), ...patch };
    window.localStorage.setItem(LANG_PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function resolveTranslationMode(note: MeetingNoteRecord): TranslationMode {
  if (note.translationMode) return note.translationMode;
  return note.enableLiveTranslation ? 'fixed' : 'transcribe-only';
}

export function getMeetingRecordStateInfo(note: MeetingNoteRecord): {
  label: string;
  colorClass: string;
} {
  if (note.recordingState === 'recording') {
    return { label: '正在录音', colorClass: 'text-emerald-700 font-medium' };
  }
  if (note.recordingState === 'paused') {
    return { label: '已暂停', colorClass: 'text-amber-700 font-medium' };
  }
  if (note.recordingState === 'ended') {
    return { label: '已结束', colorClass: 'text-slate-500' };
  }
  return { label: '未开始', colorClass: 'text-slate-400' };
}

export function getMeetingAiStatusInfo(note: MeetingNoteRecord): {
  label: string;
  colorClass: string;
} {
  if (note.isPureTextNote || note.source === 'text-note') {
    if (note.generatedVersions.length > 0) {
      return { label: '已生成纪要', colorClass: 'text-[#2563EB] font-medium' };
    }
    return { label: '已保存', colorClass: 'text-slate-500' };
  }
  if (note.aiStatus === 'generating-minutes') {
    return { label: '纪要生成中', colorClass: 'text-[#2563EB] font-medium' };
  }
  if (note.aiStatus === 'failed') {
    return { label: '处理失败', colorClass: 'text-rose-600 font-medium' };
  }
  if (note.aiStatus === 'minutes-ready' || note.generatedVersions.length > 0) {
    return { label: '已生成纪要', colorClass: 'text-[#2563EB] font-medium' };
  }
  if (note.recordingState === 'recording' || note.aiStatus === 'transcribing') {
    return { label: '转写中', colorClass: 'text-emerald-700 font-medium' };
  }
  if (note.aiStatus === 'transcribed' || note.rawTranscript.length > 0) {
    return { label: '已转写', colorClass: 'text-emerald-700' };
  }
  return { label: '待转写', colorClass: 'text-slate-400' };
}

/**
 * Strips any internal technical wording (API keys, model names, secrets) from user-facing messages.
 */
export function sanitizeUserError(raw?: string, fallback = '当前服务暂时不可用，原始记录已保留，请稍后重试。'): string {
  if (!raw) return fallback;
  const leakPattern = /(api[\s_-]?key|gemini|openai|anthropic|secret|process\.env|stack|traceback|503|NO_API_KEY|Settings\s*>\s*Secrets)/i;
  if (leakPattern.test(raw)) {
    return fallback;
  }
  return raw;
}
