import React, { useMemo, useState } from 'react';
import {
  Calendar,
  FileAudio,
  FileText,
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
    const earlier: MeetingNoteRecord[] = [];

    active.forEach((n) => {
      if (n.dateLabel.includes('12月24日')) today.push(n);
      else if (n.dateLabel.includes('12月23日')) yesterday.push(n);
      else earlier.push(n);
    });

    return [
      { label: '今天', items: today },
      { label: '昨天', items: yesterday },
      { label: '更早', items: earlier },
    ].filter((g) => g.items.length > 0);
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
      {/* Main calm Granola-style desktop feed dressed in crisp VAMX blue/slate */}
      <div className="flex-1 w-full max-w-3xl mx-auto px-6 sm:px-10 pt-10 pb-10 space-y-8">
        {/* Heading Row */}
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-[26px] font-bold text-slate-900 tracking-tight">
            即将开始
          </h1>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenMediaImport}
              className="h-8 px-3 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-xs font-medium text-slate-600 inline-flex items-center gap-1.5 transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-slate-400" />
              导入音视频
            </button>
            <button
              type="button"
              onClick={() => onCreateNewNote({ pureText: false })}
              className="h-8 px-3.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 shadow-2xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              新建笔记
            </button>
          </div>
        </div>

        {/* Calm Date Card (Granola signature card, clean VAMX slate/blue tokens) */}
        <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200/80 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-5">
          {primaryEvent ? (
            <>
              <div className="flex items-baseline gap-2.5 sm:pr-6 sm:border-r sm:border-slate-200/80 shrink-0">
                <span className="text-[36px] font-light text-slate-900 leading-none tabular-nums">
                  {primaryEvent.day}
                </span>
                <div className="leading-tight">
                  <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                    {primaryEvent.monthLabel}
                    <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB] inline-block" />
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
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => onGeneratePrepBrief(primaryEvent)}
                    disabled={prepLoadingId === primaryEvent.id}
                    className="h-7 px-3 rounded-full bg-white border border-slate-200 hover:bg-slate-50 text-[11px] font-medium text-slate-700 inline-flex items-center gap-1 disabled:opacity-50"
                  >
                    <Sparkles className="w-3 h-3 text-[#2563EB]" />
                    {prepLoadingId === primaryEvent.id ? '生成中...' : '生成会前简报'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onCreateNewNote({ title: primaryEvent.title, pureText: false, autoFocusStart: true })}
                    className="h-7 px-3 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-medium inline-flex items-center gap-1"
                  >
                    <Mic className="w-3 h-3" />
                    开始记录
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 text-center py-4 space-y-1.5">
              <Calendar className="w-5 h-5 mx-auto text-slate-400" />
              <div className="text-xs font-medium text-slate-700">暂无即将开始的会议</div>
              <div className="text-[11px] text-slate-400">可点击左侧「新建记录」随时开始录音转写</div>
            </div>
          )}
        </div>

        {(prepError || primaryEvent?.briefMarkdown) && (
          <div className="-mt-4 rounded-xl bg-slate-50 border border-slate-200/80 p-4 text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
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

        {/* Quiet Quick Action Row */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => onCreateNewNote({ pureText: false, autoFocusStart: true })}
            className="h-8 px-3.5 rounded-full bg-[#EEF4FF] hover:bg-blue-100/80 text-[#2563EB] font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <Mic className="w-3.5 h-3.5" />
            直接开始会议记录
          </button>
          <button
            type="button"
            onClick={() => onCreateNewNote({ pureText: true })}
            className="h-8 px-3.5 rounded-full bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <FileText className="w-3.5 h-3.5" />
            新建纯文字笔记
          </button>
          <button
            type="button"
            onClick={onOpenLibrary}
            className="h-8 px-3 rounded-full text-slate-400 hover:text-slate-900 font-medium transition-colors"
          >
            浏览全部知识库 →
          </button>
        </div>

        {/* Grouped Quiet Notes Feed (Today / Yesterday / Earlier) */}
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
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-slate-900 truncate">
                              {note.title}
                            </span>
                            {isLive && (
                              <span className="text-[10px] font-medium px-1.5 py-0.2 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                                {note.recordingState === 'recording' ? '记录中' : '已暂停'}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
                            <span>{meta.label}</span>
                            {folderName && folderName !== '全部' && (
                              <>
                                <span>·</span>
                                <span>{folderName}</span>
                              </>
                            )}
                            {note.generatedVersions.length > 0 && (
                              <>
                                <span>·</span>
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

      {/* Mathematically centered sticky bottom Ask bar (always centered inside main column!) */}
      <div className="sticky bottom-5 px-6 pb-5 pt-2 pointer-events-none">
        <form
          onSubmit={handleAskSubmit}
          className="pointer-events-auto max-w-2xl mx-auto h-12 pl-4 pr-1.5 rounded-full bg-white/95 backdrop-blur-md border border-slate-200 shadow-[0_8px_30px_rgba(15,23,42,0.08)] flex items-center gap-2 focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-blue-600/15 transition-all"
        >
          <Sparkles className="w-4 h-4 text-[#2563EB] shrink-0" />
          <input
            type="text"
            value={askInput}
            onChange={(e) => setAskInput(e.target.value)}
            placeholder="向 Ask VAMX 提问任何会议内容..."
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none min-w-0"
          />
          <button
            type="button"
            onClick={() =>
              onAskGlobal('请汇总最近所有会议中尚未完成的待办任务，并标注来源会议与负责人。')
            }
            className="hidden sm:inline-flex h-8 px-3 rounded-full bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-xs font-medium text-slate-600 items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
          >
            汇总近期待办
          </button>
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
