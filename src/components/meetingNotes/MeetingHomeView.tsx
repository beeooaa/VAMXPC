import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  FileAudio,
  FileText,
  FolderOpen,
  Mic,
  Plus,
  Send,
  Sparkles,
  Upload,
} from 'lucide-react';
import { SOURCE_META } from '../../data/meetingNotesSpec';
import {
  CalendarEventItem,
  GlobalAskConversation,
  MeetingNoteRecord,
} from '../../types/meetingNotes';
import { MediaFolder, MediaTranscriptItem } from '../../types/vamx';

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

export const MeetingHomeView: React.FC<MeetingHomeViewProps> = ({
  notes,
  mediaFolders = [],
  calendarEvents,
  onCreateNewNote,
  onOpenNote,
  onOpenMediaImport,
  onAskGlobal,
  onOpenLibrary,
  onGeneratePrepBrief,
  prepLoadingId,
  prepError,
}) => {
  const [askInput, setAskInput] = useState('');
  const [showCreateMenu, setShowCreateMenu] = useState(false);
  const [showPendingDigest, setShowPendingDigest] = useState(false);
  const createMenuRef = useRef<HTMLDivElement | null>(null);
  const askInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (createMenuRef.current && !createMenuRef.current.contains(e.target as Node)) {
        setShowCreateMenu(false);
      }
    };
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        askInputRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleShortcut);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleShortcut);
    };
  }, []);

  const folderNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const f of mediaFolders) map[f.id] = f.name;
    return map;
  }, [mediaFolders]);

  const groupedNotes = useMemo(() => {
    const active = notes
      .filter((n) => !n.inTrash)
      .sort((a, b) => b.updatedAt - a.updatedAt);

    const today: MeetingNoteRecord[] = [];
    const yesterday: MeetingNoteRecord[] = [];
    const week: MeetingNoteRecord[] = [];
    const earlier: MeetingNoteRecord[] = [];

    active.forEach((n) => {
      const bucket = getDateBucket(n.updatedAt);
      if (bucket === 'today') today.push(n);
      else if (bucket === 'yesterday') yesterday.push(n);
      else if (bucket === 'week') week.push(n);
      else earlier.push(n);
    });

    return [
      { label: '今天', items: today },
      { label: '昨天', items: yesterday },
      { label: '近 7 天', items: week },
      { label: '更早', items: earlier },
    ].filter((g) => g.items.length > 0);
  }, [notes]);

  // Cross-meeting open action items for the calm digest strip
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
      .filter((n) => !n.inTrash)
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
    <div className="flex flex-col min-h-screen bg-white">
      <div className="flex-1 w-full max-w-3xl mx-auto px-6 sm:px-10 pt-10 pb-24 space-y-7">
        {/* Heading Row: 1 primary CTA + 1 quiet dropdown menu */}
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-[24px] font-bold text-slate-900 tracking-tight">
            即将开始
          </h1>
          <div className="flex items-center gap-2">
            <div className="relative" ref={createMenuRef}>
              <button
                type="button"
                onClick={() => setShowCreateMenu((v) => !v)}
                className="h-8 px-3 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-slate-400" />
                <span>新建 / 导入</span>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </button>
              {showCreateMenu && (
                <div className="absolute right-0 top-10 w-44 rounded-xl bg-white border border-slate-200 shadow-lg py-1 z-30 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateMenu(false);
                      onCreateNewNote({ pureText: true });
                    }}
                    className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    纯文字笔记
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateMenu(false);
                      onOpenMediaImport();
                    }}
                    className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <Upload className="w-3.5 h-3.5 text-slate-400" />
                    导入音视频文件
                  </button>
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateMenu(false);
                      onOpenLibrary();
                    }}
                    className="w-full px-3 py-2 text-left text-slate-600 hover:bg-slate-50 flex items-center gap-2"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-slate-400" />
                    浏览全部文件
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onCreateNewNote({ pureText: false, autoFocusStart: true })}
              className="h-8 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Mic className="w-3.5 h-3.5" />
              开始记录
            </button>
          </div>
        </div>

        {/* Calm Upcoming Event Card */}
        <div className="rounded-xl bg-[#F8FAFC] border border-slate-200/80 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-5">
          {primaryEvent ? (
            <>
              <div className="flex items-baseline gap-2.5 sm:pr-6 sm:border-r sm:border-slate-200/80 shrink-0">
                <span className="text-[36px] font-light text-slate-900 leading-none tabular-nums">
                  {primaryEvent.day}
                </span>
                <div className="leading-tight">
                  <div className="text-xs font-semibold text-slate-900">
                    {primaryEvent.monthLabel}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5">即将进行</div>
                </div>
              </div>

              <div className="flex-1 min-w-0 space-y-1">
                <div className="text-sm font-semibold text-slate-900 truncate">
                  {primaryEvent.title}
                </div>
                <div className="text-xs text-slate-500">
                  {primaryEvent.timeRange} · {primaryEvent.platform} · 参会：{primaryEvent.attendees.join('、')}
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      onCreateNewNote({ title: primaryEvent.title, pureText: false, autoFocusStart: true })
                    }
                    className="h-7 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Mic className="w-3 h-3" />
                    开始记录
                  </button>
                  <button
                    type="button"
                    onClick={() => onGeneratePrepBrief(primaryEvent)}
                    disabled={prepLoadingId === primaryEvent.id}
                    className="h-7 px-2.5 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/50 inline-flex items-center gap-1 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <Sparkles className="w-3 h-3 text-[#2563EB]" />
                    {prepLoadingId === primaryEvent.id ? '生成中...' : '生成会前简报'}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 text-center py-4 space-y-1.5">
              <Calendar className="w-5 h-5 mx-auto text-slate-400" />
              <div className="text-xs font-medium text-slate-700">暂无即将开始的会议</div>
              <div className="text-[11px] text-slate-400">可点击右上角「开始记录」随时启动录音转写</div>
            </div>
          )}
        </div>

        {(prepError || primaryEvent?.briefMarkdown) && (
          <div className="-mt-3 rounded-xl bg-slate-50 border border-slate-200/80 p-4 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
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

        {/* Collapsible Cross-Meeting Pending Actions Digest */}
        {pendingActions.length > 0 && (
          <div className="border-y border-slate-200/70 py-2.5">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowPendingDigest((v) => !v)}
                className="flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 font-medium transition-colors"
              >
                {showPendingDigest ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span>跨会议待跟进</span>
                <span className="font-mono text-slate-400 tabular-nums">{pendingActions.length} 项</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onAskGlobal('请汇总最近所有会议中尚未完成的待办任务，并标注来源会议与负责人。')
                }
                className="text-xs text-[#2563EB] hover:underline font-medium whitespace-nowrap"
              >
                汇总待办
              </button>
            </div>

            {showPendingDigest && (
              <div className="mt-2.5 space-y-1.5 pl-5">
                {pendingActions.slice(0, 5).map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => onOpenNote(act.noteId)}
                    className="w-full py-1.5 px-2.5 -mx-2.5 rounded-lg hover:bg-slate-50 flex items-baseline justify-between gap-4 text-left text-xs transition-colors"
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
          </div>
        )}

        {/* Grouped Quiet Notes Feed (Dynamic Date Buckets, Zero-Pill Metadata) */}
        <div className="space-y-6">
          {groupedNotes.map((group) => (
            <div key={group.label} className="space-y-1">
              <div className="text-[11px] font-medium text-slate-400 px-2.5">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((note) => {
                  const isLive =
                    note.recordingState === 'recording' || note.recordingState === 'paused';
                  const meta = SOURCE_META[note.source];
                  const folderName = folderNameMap[note.folderId];
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => onOpenNote(note.id)}
                      className="w-full px-2.5 py-2.5 rounded-xl hover:bg-slate-100/80 transition-colors flex items-center justify-between gap-4 text-left"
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
                          <div className="text-sm font-medium text-slate-900 truncate">
                            {note.title}
                          </div>
                          <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
                            {isLive && (
                              <>
                                <span className="text-emerald-700 font-medium">
                                  {note.recordingState === 'recording' ? '记录中' : '已暂停'}
                                </span>
                                <span aria-hidden="true">·</span>
                              </>
                            )}
                            <span>{meta.label}</span>
                            {folderName && folderName !== '全部' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{folderName}</span>
                              </>
                            )}
                            {note.generatedVersions.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#2563EB]">已整理纪要</span>
                              </>
                            )}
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
          ))}
        </div>
      </div>

      {/* Solid Crisp Sticky Bottom Ask VAMX Bar */}
      <div className="sticky bottom-5 px-6 pb-5 pt-2 pointer-events-none z-30">
        <form
          onSubmit={handleAskSubmit}
          className="pointer-events-auto max-w-2xl mx-auto h-12 pl-4 pr-1.5 rounded-full bg-white border border-slate-200 shadow-[0_8px_28px_rgba(15,23,42,0.08)] flex items-center gap-2 focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-blue-600/15 transition-shadow duration-150"
        >
          <Sparkles className="w-4 h-4 text-[#2563EB] shrink-0" />
          <input
            ref={askInputRef}
            type="text"
            value={askInput}
            onChange={(e) => setAskInput(e.target.value)}
            placeholder="向 Ask VAMX 提问任何会议内容... (⌘J)"
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none min-w-0"
          />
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

