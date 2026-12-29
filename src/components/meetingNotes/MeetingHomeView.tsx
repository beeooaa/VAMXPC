import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileAudio,
  FileText,
  Mic,
  Play,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { DEMO_HOST_THUMB_URL } from './DemoMeetingTutorial';
import {
  CalendarEventItem,
  GlobalAskConversation,
  MeetingNoteRecord,
} from '../../types/meetingNotes';
import { MediaFolder, MediaTranscriptItem } from '../../types/vamx';
import { getRecordLangShort, isBlankMeetingRecord, resolveTranslationMode } from '../../utils/meetingDraft';

interface MeetingHomeViewProps {
  notes: MeetingNoteRecord[];
  mediaItems?: MediaTranscriptItem[];
  mediaFolders?: MediaFolder[];
  activeRecordingNoteId: string | null;
  calendarEvents: CalendarEventItem[];
  recentConversations: GlobalAskConversation[];
  availableMinutes: number;
  onCreateNewNote: (opts?: { pureText?: boolean; autoFocusStart?: boolean; title?: string; folderId?: string }) => void;
  onOpenNote: (noteId: string) => void;
  onOpenMediaImport: () => void;
  onOpenMediaItem?: (mediaId: string) => void;
  onAskGlobal: (query: string) => void;
  onOpenConversation: (convId: string) => void;
  onOpenLibrary: () => void;
  onGeneratePrepBrief: (event: CalendarEventItem) => Promise<void>;
  prepLoadingId: string | null;
  prepError: string | null;
  onStartDemoTutorial?: () => void;
  demoTutorialDone?: boolean;
}

function parseRecordTimestamp(createdAt: string | undefined, fallback: number): number {
  if (createdAt) {
    const normalized = createdAt.replace(' ', 'T');
    const parsed = Date.parse(normalized);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback && Number.isFinite(fallback) ? fallback : 0;
}

function getDateBucket(timestamp: number): 'today' | 'yesterday' | 'week' | 'earlier' {
  if (!timestamp || Number.isNaN(timestamp)) return 'earlier';
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 86_400_000;
  const startWeek = startToday - 6 * 86_400_000;
  if (timestamp >= startToday) return 'today';
  if (timestamp >= startYesterday) return 'yesterday';
  if (timestamp >= startWeek) return 'week';
  return 'earlier';
}

function formatDurationLabel(sec: number): string {
  const safe = Math.max(1, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  if (m === 0) return `${s}秒`;
  if (s === 0) return `${m}分`;
  return `${m}分${s}秒`;
}

function getSourceDisplayLabel(source: MeetingNoteRecord['source']): string {
  switch (source) {
    case 'pc-meeting':
      return 'PC会议记录';
    case 'hardware-card':
      return 'VAMX录音硬件';
    case 'app-recording':
      return 'APP录音';
    case 'media-import':
      return '本地导入';
    case 'interpretation-archive':
      return '同传归档';
    case 'text-note':
      return '文字笔记';
    default:
      return 'PC会议记录';
  }
}

function getScenarioModeLabel(note: MeetingNoteRecord): string | null {
  if (note.isPureTextNote || note.source === 'text-note') return null;
  if (note.source === 'interpretation-archive') return '人工同传';
  if (note.collaborationEnabled) return 'AI字幕协作';
  const mode = resolveTranslationMode(note);
  if (mode === 'bilingual' && note.bilingualPair) {
    return `${getRecordLangShort(note.bilingualPair[0])}⇄${getRecordLangShort(note.bilingualPair[1])}双向`;
  }
  if (mode === 'multilingual') return '多语翻译';
  if (mode === 'fixed' && note.targetLang) {
    const src = note.sourceLang && note.sourceLang !== 'auto' ? getRecordLangShort(note.sourceLang) : '自动';
    return `${src}→${getRecordLangShort(note.targetLang)}`;
  }
  return '仅转写';
}

function getAiStatusInfo(note: MeetingNoteRecord): { label: string; colorClass: string } {
  if (note.recordingState === 'recording') {
    return { label: '记录中', colorClass: 'text-emerald-700 font-medium' };
  }
  if (note.recordingState === 'paused') {
    return { label: '已暂停', colorClass: 'text-amber-700 font-medium' };
  }
  if (note.isPureTextNote || note.source === 'text-note') {
    return { label: '已保存', colorClass: 'text-slate-500' };
  }
  if (note.generatedVersions.length > 0) {
    return { label: '已生成纪要', colorClass: 'text-[#2563EB] font-medium' };
  }
  if (note.rawTranscript.length > 0) {
    return { label: '已转写', colorClass: 'text-emerald-700' };
  }
  return { label: '待转写', colorClass: 'text-slate-400' };
}

export const MeetingHomeView: React.FC<MeetingHomeViewProps> = ({
  notes,
  mediaFolders = [],
  calendarEvents,
  onCreateNewNote,
  onOpenNote,
  onAskGlobal,
  onOpenLibrary,
  onGeneratePrepBrief,
  prepLoadingId,
  prepError,
  onStartDemoTutorial,
  demoTutorialDone = false,
}) => {
  const [askInput, setAskInput] = useState('');
  const [showPendingDigest, setShowPendingDigest] = useState(false);
  const [demoBannerDismissed, setDemoBannerDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('vamx_demo_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });
  const askInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        askInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  const folderNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const f of mediaFolders) map[f.id] = f.name;
    return map;
  }, [mediaFolders]);

  // Sort deterministically by exact parsed createdAt timestamp so Today / Yesterday grouping stays consistent
  const groupedNotes = useMemo(() => {
    const active = notes
      .filter((n) => !n.inTrash && !isBlankMeetingRecord(n))
      .map((n) => ({ note: n, ts: parseRecordTimestamp(n.createdAt, n.updatedAt) }))
      .sort((a, b) => b.ts - a.ts);

    const today: MeetingNoteRecord[] = [];
    const yesterday: MeetingNoteRecord[] = [];
    const week: MeetingNoteRecord[] = [];
    const earlier: MeetingNoteRecord[] = [];

    active.forEach(({ note, ts }) => {
      const bucket = getDateBucket(ts);
      if (bucket === 'today') today.push(note);
      else if (bucket === 'yesterday') yesterday.push(note);
      else if (bucket === 'week') week.push(note);
      else earlier.push(note);
    });

    return [
      { label: '今天', items: today },
      { label: '昨天', items: yesterday },
      { label: '近 7 天', items: week },
      { label: '更早', items: earlier },
    ].filter((g) => g.items.length > 0);
  }, [notes]);

  const pendingActions = useMemo(() => {
    const items: Array<{
      id: string;
      task: string;
      owner: string;
      deadline: string;
      noteId: string;
      noteTitle: string;
    }> = [];
    notes
      .filter((n) => !n.inTrash && !isBlankMeetingRecord(n))
      .forEach((n) => {
        n.actionItems.forEach((a) => {
          if (a.status !== '已完成') {
            items.push({
              id: `${n.id}-${a.id}`,
              task: a.task,
              owner: a.owner,
              deadline: a.deadline,
              noteId: n.id,
              noteTitle: n.title,
            });
          }
        });
      });
    return items;
  }, [notes]);

  const primaryEvent = calendarEvents[0];

  const handleAskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!askInput.trim()) return;
    onAskGlobal(askInput.trim());
    setAskInput('');
  };

  return (
    <div className="flex flex-col min-h-screen bg-[#F7F9FC] relative">
      <div className="flex-1 w-full max-w-4xl mx-auto px-6 sm:px-10 pt-8 pb-32 space-y-6">
        {/* Heading Row: Calm Title + Single Contextual Shortcut */}
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-[22px] font-bold text-slate-900 tracking-tight">
            首页
          </h1>
          <button
            type="button"
            onClick={() => onCreateNewNote({ pureText: false, autoFocusStart: true })}
            className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Mic className="w-3.5 h-3.5" />
            开始记录
          </button>
        </div>

        {/* Section 1: Compact Upcoming Meeting Card + Featured 2-min Demo Tutorial */}
        <section className="space-y-2.5">
          <div className="text-xs font-semibold text-slate-500">即将开始</div>
          <div className="rounded-2xl bg-white border border-slate-200/80 p-3 space-y-2.5">
            {onStartDemoTutorial && !demoBannerDismissed && (
              <div className="group rounded-xl bg-[#EEF4FF]/70 border border-blue-200/80 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-3">
                <button
                  type="button"
                  onClick={onStartDemoTutorial}
                  className="relative w-16 h-11 rounded-lg overflow-hidden shrink-0 bg-slate-900 shadow-2xs ring-1 ring-blue-200/70"
                  aria-label="播放示例会议教程"
                >
                  <img
                    src={DEMO_HOST_THUMB_URL}
                    alt="Mina · VAMX 向导"
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                  />
                  <span className="absolute inset-0 bg-[#0F172A]/25 flex items-center justify-center">
                    <span className="w-6 h-6 rounded-full bg-white/95 text-[#2563EB] flex items-center justify-center shadow-sm">
                      <Play className="w-3 h-3 fill-[#2563EB] ml-0.5" />
                    </span>
                  </span>
                </button>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13.5px] font-semibold text-[#0F172A] truncate">
                      体验示例会议
                    </span>
                    {demoTutorialDone && (
                      <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[#2563EB] shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                        已体验
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5 truncate">
                    2 分钟手把手学会录音转写、随手记笔记与 AI 纪要
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onStartDemoTutorial}
                    className="h-8 px-4 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors whitespace-nowrap shadow-xs shadow-blue-600/20"
                  >
                    {demoTutorialDone ? '再看一遍' : '立即开始'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDemoBannerDismissed(true);
                      try {
                        window.localStorage.setItem('vamx_demo_banner_dismissed', '1');
                      } catch {
                        // ignore storage error
                      }
                    }}
                    title="收起教程入口（可随时在左下角重新打开）"
                    aria-label="收起教程入口"
                    className="w-7 h-7 rounded-full text-slate-400 hover:text-slate-700 hover:bg-blue-100/70 flex items-center justify-center transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            <div className="px-2 py-1.5 flex flex-col sm:flex-row sm:items-center gap-4">
            {primaryEvent ? (
              <>
                <div className="flex items-baseline gap-2.5 sm:pr-5 sm:border-r sm:border-slate-100 shrink-0">
                  <span className="text-[32px] font-light text-slate-900 leading-none tabular-nums">
                    {primaryEvent.day}
                  </span>
                  <div className="leading-tight">
                    <div className="text-xs font-semibold text-slate-800">
                      {primaryEvent.monthLabel}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">即将进行</div>
                  </div>
                </div>

                <div className="flex-1 min-w-0 space-y-0.5">
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {primaryEvent.title}
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    {primaryEvent.timeRange} · {primaryEvent.platform} · 参会：{primaryEvent.attendees.join('、')}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onGeneratePrepBrief(primaryEvent)}
                    disabled={prepLoadingId === primaryEvent.id}
                    className="h-8 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                    {prepLoadingId === primaryEvent.id ? '生成中...' : '生成会前简报'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onCreateNewNote({ title: primaryEvent.title, pureText: false, autoFocusStart: true })
                    }
                    className="h-8 px-3 rounded-lg bg-[#EEF4FF] hover:bg-blue-100/80 text-[#2563EB] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    进入记录
                  </button>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center gap-2 py-2 text-xs text-slate-400">
                <Calendar className="w-4 h-4 text-slate-300" />
                <span>暂无即将开始的日程，可随时点击「开始记录」启动录音转写</span>
              </div>
            )}
            </div>
          </div>

          {(prepError || primaryEvent?.briefMarkdown) && (
            <div className="rounded-xl bg-white border border-slate-200/80 p-4 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
              {prepError ? (
                <span className="text-amber-700">{prepError}</span>
              ) : (
                <>
                  <div className="text-[11px] font-semibold text-[#2563EB] mb-1">
                    会前准备简报 · {primaryEvent?.briefGeneratedAt}
                  </div>
                  {primaryEvent?.briefMarkdown}
                </>
              )}
            </div>
          )}
        </section>

        {/* Section 2: Compact Collapsible Pending Follow-up Actions */}
        {pendingActions.length > 0 && (
          <section className="rounded-xl bg-white border border-slate-200/80 px-4 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowPendingDigest((v) => !v)}
                className="flex items-center gap-1.5 text-xs text-slate-700 hover:text-slate-900 font-medium transition-colors"
              >
                {showPendingDigest ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span>待跟进事项</span>
                <span className="font-mono text-slate-400 tabular-nums">{pendingActions.length} 项</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onAskGlobal('请汇总最近所有会议中尚未完成的待办任务，并标注来源会议与负责人。')
                }
                className="text-xs text-[#2563EB] hover:underline font-medium whitespace-nowrap"
              >
                查看全部
              </button>
            </div>

            {showPendingDigest && (
              <div className="mt-2 pt-2 border-t border-slate-100 space-y-1">
                {pendingActions.slice(0, 6).map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => onOpenNote(act.noteId)}
                    className="w-full py-1.5 px-2.5 rounded-lg hover:bg-slate-50 flex items-baseline justify-between gap-4 text-left text-xs transition-colors"
                  >
                    <div className="min-w-0 truncate text-slate-700">
                      <span className="font-medium text-slate-900">{act.task}</span>
                      <span className="mx-1.5 text-slate-300">·</span>
                      <span className="text-slate-400">{act.noteTitle}</span>
                    </div>
                    <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                      {act.owner} · {act.deadline}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Section 3: Explicit Recent Records Feed */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">最近记录</h2>
            <button
              type="button"
              onClick={onOpenLibrary}
              className="text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap"
            >
              查看全部文件
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
            {groupedNotes.length === 0 ? (
              <div className="py-14 text-center text-xs text-slate-400">
                暂无记录，点击上方「开始记录」或左侧「新建记录」即可创建
              </div>
            ) : (
              groupedNotes.map((group) => (
                <div key={group.label}>
                  <div className="px-4 py-2 bg-slate-50/70 border-b border-slate-100 text-[11px] font-medium text-slate-400">
                    {group.label}
                  </div>
                  <div className="divide-y divide-slate-100">
                    {group.items.map((note) => {
                      const isLive =
                        note.recordingState === 'recording' || note.recordingState === 'paused';
                      const isPureText = Boolean(note.isPureTextNote || note.source === 'text-note');
                      const sourceLabel = getSourceDisplayLabel(note.source);
                      const scenarioLabel = getScenarioModeLabel(note);
                      const statusInfo = getAiStatusInfo(note);
                      const folderName = folderNameMap[note.folderId];
                      return (
                        <button
                          key={note.id}
                          type="button"
                          onClick={() => onOpenNote(note.id)}
                          className="w-full px-4 py-3 hover:bg-slate-50/90 transition-colors flex items-center justify-between gap-4 text-left"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border ${
                                isLive
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                                  : note.source === 'media-import'
                                  ? 'bg-amber-50 border-amber-200/80 text-amber-600'
                                  : 'bg-[#F8FAFC] border-slate-200/80 text-slate-500'
                              }`}
                            >
                              {note.source === 'media-import' ? (
                                <FileAudio className="w-3.5 h-3.5" />
                              ) : (
                                <FileText className="w-3.5 h-3.5" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="text-[13.5px] font-semibold text-slate-900 truncate">
                                {note.title}
                              </div>
                              <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
                                <span>{sourceLabel}</span>
                                {scenarioLabel && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-slate-500">{scenarioLabel}</span>
                                  </>
                                )}
                                {!isPureText && note.durationSec > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="tabular-nums">{formatDurationLabel(note.durationSec)}</span>
                                  </>
                                )}
                                {folderName && folderName !== '全部' && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{folderName}</span>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span className={statusInfo.colorClass}>{statusInfo.label}</span>
                              </div>
                            </div>
                          </div>
                          <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
                            {note.timeLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Bottom Docked Ask Bar with Clean Backdrop Gradient so List Content is Never Obscured */}
      <div className="sticky bottom-0 z-20 px-6 pb-5 pt-6 bg-gradient-to-t from-[#F7F9FC] via-[#F7F9FC]/95 to-transparent pointer-events-none">
        <form
          onSubmit={handleAskSubmit}
          className="pointer-events-auto max-w-3xl mx-auto h-12 pl-4 pr-1.5 rounded-full bg-white border border-slate-200 shadow-[0_6px_24px_rgba(15,23,42,0.06)] flex items-center gap-2 focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-blue-600/15 transition-shadow duration-150"
        >
          <Sparkles className="w-4 h-4 text-[#2563EB] shrink-0" />
          <input
            ref={askInputRef}
            type="text"
            value={askInput}
            onChange={(e) => setAskInput(e.target.value)}
            placeholder="向 Ask VAMX 提问任何文件内容..."
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none min-w-0"
          />
          {!askInput && (
            <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-[10px] font-mono text-slate-400 shrink-0 select-none">
              ⌘J
            </kbd>
          )}
          <button
            type="submit"
            disabled={!askInput.trim()}
            className="h-9 w-9 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center disabled:opacity-35 shrink-0 transition-colors"
            aria-label="提问"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
};
