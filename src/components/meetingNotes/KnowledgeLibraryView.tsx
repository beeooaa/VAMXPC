import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Database,
  FileAudio,
  Folder,
  ListChecks,
  Radio,
  RotateCcw,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { SOURCE_META } from '../../data/meetingNotesSpec';
import {
  CustomerKnowledgeRecord,
  MeetingNoteRecord,
  MeetingNoteSource,
} from '../../types/meetingNotes';
import { InterpretationRoom, MediaFolder, MediaTranscriptItem } from '../../types/vamx';

interface KnowledgeLibraryViewProps {
  notes: MeetingNoteRecord[];
  rooms: InterpretationRoom[];
  mediaItems: MediaTranscriptItem[];
  mediaFolders: MediaFolder[];
  customers: CustomerKnowledgeRecord[];
  linkedNoteIds?: Record<string, string>;
  onOpenNote: (noteId: string) => void;
  onUpdateNote: (noteId: string, updater: (prev: MeetingNoteRecord) => MeetingNoteRecord) => void;
  onDeleteNotePermanent: (noteId: string) => void;
  onOpenWorkbenchArchive: (roomId: string) => void;
  onOpenMediaAssistant: () => void;
  onOpenMediaItem?: (mediaId: string) => void;
  onOpenMediaInAiNotes?: (item: MediaTranscriptItem) => void;
}

type LibrarySubTab = 'records' | 'customers' | 'actions' | 'trash';

interface UnifiedRecord {
  id: string;
  title: string;
  dateLabel: string;
  source: MeetingNoteSource;
  snippet: string;
  starred?: boolean;
  tags: string[];
  kind: 'note' | 'room' | 'media';
  folderId: string;
  lang: string;
  rawNote?: MeetingNoteRecord;
  rawMedia?: MediaTranscriptItem;
}

export const KnowledgeLibraryView: React.FC<KnowledgeLibraryViewProps> = ({
  notes,
  rooms,
  mediaItems,
  mediaFolders,
  customers,
  linkedNoteIds,
  onOpenNote,
  onUpdateNote,
  onDeleteNotePermanent,
  onOpenWorkbenchArchive,
  onOpenMediaAssistant,
  onOpenMediaItem,
  onOpenMediaInAiNotes,
}) => {
  const [subTab, setSubTab] = useState<LibrarySubTab>('records');
  const [sourceFilter, setSourceFilter] = useState<'all' | MeetingNoteSource>('all');
  const [folderFilter, setFolderFilter] = useState<string>('folder-all');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyStarred, setOnlyStarred] = useState(false);

  const unifiedRecords = useMemo<UnifiedRecord[]>(() => {
    const fromNotes: UnifiedRecord[] = notes
      .filter((n) => !n.inTrash)
      .map((n) => ({
        id: n.id,
        title: n.title,
        dateLabel: `${n.dateLabel} ${n.timeLabel}`,
        source: n.source,
        snippet: n.manualNotes.slice(0, 80) || n.rawTranscript[0]?.sourceText || '暂无摘要',
        starred: n.starred,
        tags: n.tags,
        kind: 'note',
        folderId: n.folderId,
        lang: n.sourceLang,
        rawNote: n,
      }));

    const fromRooms: UnifiedRecord[] = rooms
      .filter((r) => !r.inTrash)
      .map((r) => ({
        id: r.id,
        title: r.name,
        dateLabel: r.createdAt,
        source: 'interpretation-archive',
        snippet: r.minutes?.summary || r.utterances[0]?.sourceText || `${r.sourceLang} → ${r.targetLang} 同传会议`,
        starred: false,
        tags: [r.status, `${r.sourceLang}→${r.targetLang}`],
        kind: 'room',
        folderId: 'folder-meeting',
        lang: r.sourceLang,
      }));

    const fromMedia: UnifiedRecord[] = mediaItems.map((m) => ({
      id: m.id,
      title: m.title || m.fileName,
      dateLabel: m.createdAt,
      source: 'media-import',
      snippet: m.transcriptExcerpt,
      starred: false,
      tags: [m.fileExt.toUpperCase()],
      kind: 'media',
      folderId: m.folderId,
      lang: 'auto',
      rawMedia: m,
    }));

    return [...fromNotes, ...fromRooms, ...fromMedia];
  }, [notes, rooms, mediaItems]);

  const folderCounts = useMemo(() => {
    const counts: Record<string, number> = { 'folder-all': unifiedRecords.length };
    for (const rec of unifiedRecords) {
      counts[rec.folderId] = (counts[rec.folderId] || 0) + 1;
    }
    return counts;
  }, [unifiedRecords]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedRecords.filter((rec) => {
      if (sourceFilter !== 'all' && rec.source !== sourceFilter) return false;
      if (folderFilter !== 'folder-all' && rec.folderId !== folderFilter) return false;
      if (onlyStarred && !rec.starred) return false;
      if (!q) return true;
      return (
        rec.title.toLowerCase().includes(q) ||
        rec.snippet.toLowerCase().includes(q) ||
        rec.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [unifiedRecords, sourceFilter, folderFilter, onlyStarred, searchQuery]);

  const trashedNotes = useMemo(() => notes.filter((n) => n.inTrash), [notes]);

  const allActions = useMemo(() => {
    return notes
      .filter((n) => !n.inTrash)
      .flatMap((n) =>
        n.actionItems.map((a) => ({
          ...a,
          meetingId: n.id,
          meetingTitle: n.title,
        }))
      );
  }, [notes]);

  return (
    <div className="max-w-6xl mx-auto px-5 sm:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Database className="w-5 h-5 text-[#2563EB]" />
            统一会议知识库
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            打通 PC 会议、APP 录音、VAMX 录音硬件、同传归档、音视频助手及人工笔记（共 {unifiedRecords.length} 条记录）
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200/90 text-xs">
            {(
              [
                { id: 'records', label: '全部记录' },
                { id: 'customers', label: '客户与项目库' },
                { id: 'actions', label: `跨会议待办 (${allActions.length})` },
                { id: 'trash', label: `回收站 (${trashedNotes.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
                  subTab === t.id ? 'bg-[#EEF4FF] text-[#2563EB]' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onOpenMediaAssistant}
            className="h-9 px-3.5 rounded-full bg-white border border-slate-200/90 hover:border-blue-300 hover:text-[#2563EB] text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-2xs"
          >
            <FileAudio className="w-3.5 h-3.5 text-amber-600" />
            <span>打开音视频助手</span>
          </button>
        </div>
      </div>

      {subTab === 'records' && (
        <div className="flex flex-col lg:flex-row gap-5">
          {/* Folder Filter Rail */}
          <div className="w-full lg:w-52 shrink-0 bg-white rounded-2xl border border-slate-200/90 p-3 space-y-1 h-fit">
            <div className="px-2 py-1 text-[11px] font-semibold text-slate-400">文件夹分类（统一）</div>
            {mediaFolders.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFolderFilter(f.id)}
                className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs font-medium flex items-center justify-between gap-2 ${
                  folderFilter === f.id ? 'bg-[#EEF4FF] text-[#2563EB]' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Folder className="w-3.5 h-3.5 opacity-70 shrink-0" />
                  <span className="truncate">{f.name}</span>
                </span>
                <span className="text-[10px] font-mono tabular-nums opacity-60 shrink-0">
                  {folderCounts[f.id] || 0}
                </span>
              </button>
            ))}
          </div>

          {/* Records Content */}
          <div className="flex-1 min-w-0 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索标题、摘要、标签或客户..."
                  className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as typeof sourceFilter)}
                className="h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
              >
                <option value="all">全部来源（6类）</option>
                {(Object.keys(SOURCE_META) as MeetingNoteSource[]).map((key) => (
                  <option key={key} value={key}>
                    {SOURCE_META[key].label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setOnlyStarred((v) => !v)}
                className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1 ${
                  onlyStarred
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${onlyStarred ? 'fill-amber-400 text-amber-400' : ''}`} />
                仅收藏
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/90 divide-y divide-slate-100 overflow-hidden">
              {filteredRecords.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">暂无匹配记录</div>
              ) : (
                filteredRecords.map((rec) => {
                  const meta = SOURCE_META[rec.source];
                  return (
                    <div
                      key={`${rec.kind}-${rec.id}`}
                      className="px-5 py-3.5 hover:bg-slate-50/80 transition-colors flex items-center justify-between gap-4"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (rec.kind === 'note') onOpenNote(rec.id);
                          else if (rec.kind === 'room') onOpenWorkbenchArchive(rec.id);
                          else if (onOpenMediaItem) onOpenMediaItem(rec.id);
                          else onOpenMediaAssistant();
                        }}
                        className="flex-1 text-left min-w-0 flex items-start gap-3"
                      >
                        <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
                          {rec.kind === 'room' ? (
                            <Radio className="w-4 h-4 text-violet-600" />
                          ) : rec.kind === 'media' ? (
                            <FileAudio className="w-4 h-4 text-amber-600" />
                          ) : (
                            <Database className="w-4 h-4 text-[#2563EB]" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 truncate">{rec.title}</span>
                            <span className={`px-1.5 py-0.2 rounded text-[10px] font-medium border ${meta.colorClass}`}>
                              {meta.label}
                            </span>
                            {rec.kind === 'media' && linkedNoteIds?.[rec.id] && (
                              <span className="px-1.5 py-0.2 rounded text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                                已关联AI笔记
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{rec.snippet}</p>
                          <div className="text-[11px] text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                            <span>{rec.dateLabel}</span>
                            {rec.tags.slice(0, 3).map((tg, i) => (
                              <span key={i} className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                                #{tg}
                              </span>
                            ))}
                          </div>
                        </div>
                      </button>

                      {rec.kind === 'media' && rec.rawMedia && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onOpenMediaInAiNotes && (
                            <button
                              type="button"
                              onClick={() => onOpenMediaInAiNotes(rec.rawMedia!)}
                              className="h-7 px-2.5 rounded-lg bg-[#EEF4FF] hover:bg-blue-100 text-[#2563EB] text-[11px] font-medium whitespace-nowrap transition-colors"
                            >
                              {linkedNoteIds?.[rec.id] ? '打开AI笔记' : '用 AI 笔记打开'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onOpenMediaItem ? onOpenMediaItem(rec.id) : onOpenMediaAssistant()
                            }
                            className="h-7 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-[11px] font-medium whitespace-nowrap transition-colors"
                          >
                            音视频详情
                          </button>
                        </div>
                      )}

                      {rec.kind === 'note' && rec.rawNote && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateNote(rec.id, (prev) => ({
                                ...prev,
                                starred: !prev.starred,
                                updatedAt: Date.now(),
                              }))
                            }
                            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400"
                            title="收藏"
                          >
                            <Star className={`w-3.5 h-3.5 ${rec.starred ? 'fill-amber-400 text-amber-400' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateNote(rec.id, (prev) => ({
                                ...prev,
                                inTrash: true,
                                updatedAt: Date.now(),
                              }))
                            }
                            className="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600"
                            title="移入回收站"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'customers' && (
        <div className="grid grid-cols-1 gap-4">
          {customers.map((cust) => (
            <div key={cust.id} className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#EEF4FF] text-[#2563EB] flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{cust.name}</h3>
                    <div className="text-xs text-slate-500">
                      {cust.company} · 联系人：{cust.contact} · {cust.region}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md">
                  {cust.linkedMeetingIds.length} 场关联会议
                </span>
              </div>

              <div className="overflow-x-auto border border-slate-200/80 rounded-xl">
                <table className="w-full text-xs text-left">
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="px-4 py-2.5 bg-slate-50 font-semibold text-slate-600 w-32">产品需求</td>
                      <td className="px-4 py-2.5 text-slate-800">{cust.productNeeds.join('、')}</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 bg-slate-50 font-semibold text-slate-600">商务信息</td>
                      <td className="px-4 py-2.5 text-slate-800">{cust.commercialInfo}</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 bg-slate-50 font-semibold text-slate-600">技术问题</td>
                      <td className="px-4 py-2.5 text-slate-800">{cust.technicalIssues.join('、')}</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 bg-slate-50 font-semibold text-slate-600">当前进展</td>
                      <td className="px-4 py-2.5 text-slate-800">{cust.latestProgress}</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 bg-slate-50 font-semibold text-slate-600">待办事项</td>
                      <td className="px-4 py-2.5 text-[#2563EB] font-medium">{cust.nextAction}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {cust.linkedMeetingIds.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {cust.linkedMeetingIds.map((mid) => {
                    const mn = notes.find((n) => n.id === mid);
                    if (!mn) return null;
                    return (
                      <button
                        key={mid}
                        type="button"
                        onClick={() => onOpenNote(mid)}
                        className="px-3 py-1 rounded-lg bg-slate-50 border border-slate-200 hover:border-blue-300 text-xs text-slate-700"
                      >
                        查看会议：{mn.title}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {subTab === 'actions' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-100 flex items-center gap-2 text-xs font-semibold text-slate-700">
            <ListChecks className="w-4 h-4 text-[#2563EB]" />
            跨会议任务跟踪
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-2.5 font-semibold">任务</th>
                  <th className="px-4 py-2.5 font-semibold">来源会议</th>
                  <th className="px-4 py-2.5 font-semibold">负责人</th>
                  <th className="px-4 py-2.5 font-semibold">截止时间</th>
                  <th className="px-4 py-2.5 font-semibold">状态</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allActions.map((act) => (
                  <tr key={act.id} className="hover:bg-slate-50/60">
                    <td className="px-5 py-3 font-medium text-slate-900">{act.task}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onOpenNote(act.meetingId)}
                        className="text-[#2563EB] hover:underline"
                      >
                        {act.meetingTitle}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{act.owner}</td>
                    <td className="px-4 py-3 text-slate-600">{act.deadline}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateNote(act.meetingId, (prev) => ({
                            ...prev,
                            actionItems: prev.actionItems.map((x) =>
                              x.id === act.id
                                ? { ...x, status: x.status === '已完成' ? '待处理' : '已完成' }
                                : x
                            ),
                            updatedAt: Date.now(),
                          }))
                        }
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-medium ${
                          act.status === '已完成'
                            ? 'bg-emerald-50 text-emerald-700'
                            : act.status === '进行中'
                            ? 'bg-blue-50 text-blue-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {act.status === '已完成' && <CheckCircle2 className="w-3 h-3" />}
                        {act.status}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'trash' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 divide-y divide-slate-100">
          {trashedNotes.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">回收站为空</div>
          ) : (
            trashedNotes.map((n) => (
              <div key={n.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-slate-800">{n.title}</div>
                  <div className="text-xs text-slate-400">{n.dateLabel} · 已软删除</div>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateNote(n.id, (prev) => ({ ...prev, inTrash: false, updatedAt: Date.now() }))
                    }
                    className="h-8 px-3 rounded-lg bg-[#EEF4FF] text-[#2563EB] font-medium inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    恢复
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteNotePermanent(n.id)}
                    className="h-8 px-3 rounded-lg bg-rose-50 text-rose-700 font-medium"
                  >
                    永久删除
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
