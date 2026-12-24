import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlignCenter,
  AlignLeft,
  Bold,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Edit3,
  FileAudio,
  FileText,
  Folder,
  FolderPlus,
  Italic,
  LayoutGrid,
  Link2,
  List,
  ListOrdered,
  Mic,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  RotateCw,
  Search,
  Sparkles,
  Strikethrough,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { INITIAL_MEETING_TEMPLATES } from '../data/meetingNotesSpec';
import { MeetingNoteRecord, MeetingTemplateItem } from '../types/meetingNotes';
import { MediaFolder, MediaTranscriptItem } from '../types/vamx';
import { MediaDetailWorkspace } from './MediaDetailWorkspace';

type DetailSectionKey =
  | 'highlights'
  | 'notes'
  | 'transcript'
  | 'diarization'
  | 'speaker-summary'
  | 'polished';

interface MediaAssistantViewProps {
  folders: MediaFolder[];
  items: MediaTranscriptItem[];
  meetingNotes?: MeetingNoteRecord[];
  templates?: MeetingTemplateItem[];
  onCreateCustomTemplate?: (tpl: MeetingTemplateItem) => void;
  availableMinutes: number;
  linkedNoteIds?: Record<string, string>;
  showMeetingRecordings?: boolean;
  onToggleShowMeetingRecordings?: () => void;
  initialSelectedItemId?: string | null;
  onConsumeInitialItem?: () => void;
  onAddFolder: (name: string) => void;
  onUpdateMediaItem: (itemId: string, patch: Partial<MediaTranscriptItem>) => void;
  onDeleteMediaItem?: (itemId: string) => void;
  onOpenInAiNotes?: (item: MediaTranscriptItem) => void;
  onOpenMeetingNote?: (noteId: string) => void;
  onAskInVamx?: (item: MediaTranscriptItem) => void;
  onStartAiRecordingInFolder?: (folderId: string) => void;
  onTranscribeImport: (params: {
    folderId: string;
    fileName: string;
    durationSec: number;
    sourceType: 'local' | 'link' | 'recording';
    sourceUrl?: string;
    sampleText?: string;
    linkOptions?: MediaTranscriptItem['linkOptions'];
  }) => { ok: boolean; error?: string };
  onGoToPricing: () => void;
}

function formatDurationLabel(sec: number): string {
  const safe = Math.max(1, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  if (m === 0) return `${s}秒`;
  if (s === 0) return `${m}分`;
  return `${m}分${s}秒`;
}

function formatClockTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

const DETAIL_TABS: Array<{ key: DetailSectionKey; label: string }> = [
  { key: 'highlights', label: '重点' },
  { key: 'notes', label: '笔记' },
  { key: 'transcript', label: '原文内容' },
  { key: 'diarization', label: '区分发言人' },
  { key: 'speaker-summary', label: '发言人总结' },
  { key: 'polished', label: '书面化整理' },
];

export const MediaAssistantView: React.FC<MediaAssistantViewProps> = ({
  folders,
  items,
  meetingNotes = [],
  templates = INITIAL_MEETING_TEMPLATES,
  onCreateCustomTemplate,
  availableMinutes,
  linkedNoteIds,
  showMeetingRecordings = false,
  onToggleShowMeetingRecordings,
  initialSelectedItemId,
  onConsumeInitialItem,
  onAddFolder,
  onUpdateMediaItem,
  onDeleteMediaItem,
  onOpenInAiNotes,
  onOpenMeetingNote,
  onAskInVamx,
  onStartAiRecordingInFolder,
  onTranscribeImport,
  onGoToPricing,
}) => {
  const { t } = useI18n();
  const [selectedFolderId, setSelectedFolderId] = useState<string>('folder-all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'meeting' | 'import' | 'device'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renamingValue, setRenamingValue] = useState('');

  const [importModalType, setImportModalType] = useState<'local' | 'link' | 'recording' | null>(null);
  const [importFileName, setImportFileName] = useState('跨国项目周例会录音.mp3');
  const [importUrl, setImportUrl] = useState('https://meeting.vamx.ai/rec/20261123');
  const [importDurationSec, setImportDurationSec] = useState<number>(325);
  const [importFolderId, setImportFolderId] = useState<string>('folder-meeting');
  const [importLinkLang, setImportLinkLang] = useState<string>('auto');
  const [importDiarize, setImportDiarize] = useState<boolean>(true);
  const [importDownloadComments, setImportDownloadComments] = useState<boolean>(false);
  const [importDownloadAudio, setImportDownloadAudio] = useState<boolean>(true);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Detail workspace state
  const [activeDetailId, setActiveDetailId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<DetailSectionKey>('transcript');
  const [isEditingText, setIsEditingText] = useState(false);
  const [textAlignCenter, setTextAlignCenter] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedDoc, setCopiedDoc] = useState(false);

  // Audio playback simulator state
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSec, setPlaybackSec] = useState(0);

  const activeItem = useMemo(
    () => items.find((it) => it.id === activeDetailId) || null,
    [items, activeDetailId]
  );

  useEffect(() => {
    setPlaybackSec(0);
    setIsPlaying(false);
    setIsEditingText(false);
    setCopiedLink(false);
    setCopiedDoc(false);
  }, [activeDetailId]);

  useEffect(() => {
    if (initialSelectedItemId) {
      setActiveDetailId(initialSelectedItemId);
      setDetailTab('transcript');
      onConsumeInitialItem?.();
    }
  }, [initialSelectedItemId, onConsumeInitialItem]);

  useEffect(() => {
    if (!isPlaying || !activeItem) return;
    const timer = window.setInterval(() => {
      setPlaybackSec((prev) => {
        if (prev + 1 >= activeItem.durationSec) {
          setIsPlaying(false);
          return activeItem.durationSec;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, activeItem]);

  // Count of meeting-linked or meeting-only recordings hidden when toggle is OFF
  const hiddenMeetingCount = useMemo(() => {
    const linkedSet = new Set(Object.values(linkedNoteIds || {}));
    const linkedMediaCount = items.filter((it) => Boolean(it.linkedNoteId)).length;
    const unlinkedNotesCount = meetingNotes.filter((n) => {
      if (n.inTrash) return false;
      if (linkedSet.has(n.id)) return false;
      if (n.linkedMediaId && items.some((it) => it.id === n.linkedMediaId)) return false;
      return true;
    }).length;
    return linkedMediaCount + unlinkedNotesCount;
  }, [items, meetingNotes, linkedNoteIds]);

  // Visible media items respect the user's opt-in preference (default OFF: do not forcibly mix meeting recordings)
  const visibleItems = useMemo(() => {
    if (showMeetingRecordings) return items;
    return items.filter((it) => !it.linkedNoteId);
  }, [items, showMeetingRecordings]);

  // Unlinked meeting notes (not already mirrored from a media item) only show when user enables the toggle
  const unifiedMeetingOnlyNotes = useMemo(() => {
    if (!showMeetingRecordings) return [];
    const linkedSet = new Set(Object.values(linkedNoteIds || {}));
    return meetingNotes.filter((n) => {
      if (n.inTrash) return false;
      if (linkedSet.has(n.id)) return false;
      if (n.linkedMediaId && items.some((it) => it.id === n.linkedMediaId)) return false;
      return true;
    });
  }, [meetingNotes, linkedNoteIds, items, showMeetingRecordings]);

  const folderCounts = useMemo(() => {
    const map: Record<string, number> = {
      'folder-all': visibleItems.length + unifiedMeetingOnlyNotes.length,
    };
    visibleItems.forEach((it) => {
      map[it.folderId] = (map[it.folderId] || 0) + 1;
    });
    unifiedMeetingOnlyNotes.forEach((n) => {
      map[n.folderId] = (map[n.folderId] || 0) + 1;
    });
    return map;
  }, [visibleItems, unifiedMeetingOnlyNotes]);

  const folderNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    folders.forEach((f) => {
      map[f.id] = f.name;
    });
    return map;
  }, [folders]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleItems.filter((it) => {
      if (selectedFolderId !== 'folder-all' && it.folderId !== selectedFolderId) {
        return false;
      }
      if (sourceFilter === 'meeting' && it.sourceType !== 'recording') return false;
      if (sourceFilter === 'import' && it.sourceType !== 'local' && it.sourceType !== 'link') return false;
      if (sourceFilter === 'device') return false;
      if (!q) return true;
      return (
        it.fileName.toLowerCase().includes(q) ||
        (it.title || '').toLowerCase().includes(q) ||
        it.transcriptExcerpt.toLowerCase().includes(q) ||
        it.fullTranscript.toLowerCase().includes(q)
      );
    });
  }, [visibleItems, selectedFolderId, searchQuery, sourceFilter]);

  const filteredMeetingOnlyNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedMeetingOnlyNotes.filter((n) => {
      if (selectedFolderId !== 'folder-all' && n.folderId !== selectedFolderId) return false;
      if (sourceFilter === 'import') return false;
      if (sourceFilter === 'device' && n.source !== 'app-recording' && n.source !== 'hardware-card') return false;
      if (sourceFilter === 'meeting' && (n.source === 'app-recording' || n.source === 'hardware-card' || n.source === 'media-import')) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.manualNotes.toLowerCase().includes(q) ||
        n.rawTranscript.some(
          (s) =>
            s.sourceText.toLowerCase().includes(q) ||
            (s.translatedText || '').toLowerCase().includes(q)
        )
      );
    });
  }, [unifiedMeetingOnlyNotes, selectedFolderId, searchQuery, sourceFilter]);

  const selectedFolder = folders.find((f) => f.id === selectedFolderId) || folders[0];
  const billedMinutesPreview = Math.max(1, Math.ceil(Math.max(1, importDurationSec) / 60));
  const isInsufficient = billedMinutesPreview > availableMinutes;

  const handleOpenImport = (type: 'local' | 'link' | 'recording') => {
    setImportError(null);
    setImportModalType(type);
    setImportFolderId(selectedFolderId === 'folder-all' ? 'folder-meeting' : selectedFolderId);
    if (type === 'local') {
      setImportFileName('2026_11_23_供应链同步录音.mp3');
      setImportDurationSec(325);
    } else if (type === 'link') {
      setImportFileName('海防仓在线会议回放链接.mp4');
      setImportDurationSec(740);
    } else {
      setImportFileName('网页实时麦克风录音.wav');
      setImportDurationSec(185);
    }
  };

  const handleFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    const url = URL.createObjectURL(file);
    const audio = new Audio(url);
    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setImportDurationSec(Math.round(audio.duration));
      }
      URL.revokeObjectURL(url);
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
    };
  };

  const handleConfirmImport = (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    const finalName =
      importModalType === 'link'
        ? importFileName.trim() || importUrl.trim() || '在线音视频链接.mp4'
        : importFileName.trim() || '新导入音频.mp3';

    const res = onTranscribeImport({
      folderId: importFolderId,
      fileName: finalName,
      durationSec: Math.max(1, importDurationSec),
      sourceType: importModalType || 'local',
      sourceUrl: importModalType === 'link' ? importUrl.trim() : undefined,
      linkOptions:
        importModalType === 'link'
          ? {
              targetLang: importLinkLang,
              diarize: importDiarize,
              downloadComments: importDownloadComments,
              downloadAudio: importDownloadAudio,
            }
          : undefined,
    });

    if (!res.ok) {
      setImportError(res.error || t.platform.insufficientTitle);
      return;
    }
    setImportModalType(null);
  };

  const handleCreateFolderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFolderName.trim();
    if (!clean) return;
    onAddFolder(clean);
    setNewFolderName('');
    setCreatingFolder(false);
  };

  // Synthesize rich fallback content for any item lacking explicit structured sections
  const resolvedDetail = useMemo(() => {
    if (!activeItem) return null;
    const paragraphs = activeItem.fullTranscript
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);

    const highlights =
      activeItem.highlights && activeItem.highlights.length > 0
        ? activeItem.highlights
        : [
            {
              time: '00:15',
              timeSec: Math.min(15, activeItem.durationSec),
              text: paragraphs[0] || activeItem.transcriptExcerpt,
            },
            ...(activeItem.translatedSummary
              ? [
                  {
                    time: formatClockTime(Math.floor(activeItem.durationSec / 2)).slice(3),
                    timeSec: Math.floor(activeItem.durationSec / 2),
                    text: activeItem.translatedSummary,
                  },
                ]
              : []),
          ];

    const speakerSegments =
      activeItem.speakerSegments && activeItem.speakerSegments.length > 0
        ? activeItem.speakerSegments
        : paragraphs.map((p, idx) => {
            const sec = Math.min(
              activeItem.durationSec,
              Math.floor((activeItem.durationSec / Math.max(1, paragraphs.length)) * idx)
            );
            return {
              id: `auto-seg-${idx}`,
              speaker: idx % 2 === 0 ? '发言人 A' : '发言人 B',
              time: formatClockTime(sec).slice(3),
              timeSec: sec,
              text: p,
            };
          });

    const speakerSummaries =
      activeItem.speakerSummaries && activeItem.speakerSummaries.length > 0
        ? activeItem.speakerSummaries
        : [
            {
              speaker: '发言人 A',
              role: '主讲人',
              summary: paragraphs[0] || activeItem.transcriptExcerpt,
            },
            ...(paragraphs.length > 1
              ? [
                  {
                    speaker: '发言人 B',
                    role: '参与方',
                    summary: paragraphs[1],
                  },
                ]
              : []),
          ];

    const polishedArticle =
      activeItem.polishedArticle ||
      `核心要点整理\n\n${paragraphs.join('\n\n')}${
        activeItem.translatedSummary ? `\n\n双语概要：${activeItem.translatedSummary}` : ''
      }`;

    const shareLink =
      activeItem.sourceUrl || `https://v.vamx.ai/media/${activeItem.id}`;

    return {
      highlights,
      speakerSegments,
      speakerSummaries,
      polishedArticle,
      shareLink,
    };
  }, [activeItem]);

  const getCurrentTabText = (): string => {
    if (!activeItem || !resolvedDetail) return '';
    switch (detailTab) {
      case 'highlights':
        return resolvedDetail.highlights.map((h) => `[${h.time}] ${h.text}`).join('\n');
      case 'notes':
        return activeItem.notes || '';
      case 'transcript':
        return activeItem.fullTranscript;
      case 'diarization':
        return resolvedDetail.speakerSegments
          .map((s) => `${s.speaker} (${s.time})\n${s.text}`)
          .join('\n\n');
      case 'speaker-summary':
        return resolvedDetail.speakerSummaries
          .map((s) => `${s.speaker}${s.role ? ` · ${s.role}` : ''}\n${s.summary}`)
          .join('\n\n');
      case 'polished':
        return resolvedDetail.polishedArticle;
    }
  };

  const handleCopyDoc = () => {
    const content = getCurrentTabText();
    navigator.clipboard?.writeText(content).catch(() => {});
    setCopiedDoc(true);
    window.setTimeout(() => setCopiedDoc(false), 1800);
  };

  const handleDownloadDoc = () => {
    if (!activeItem) return;
    const content = `# ${activeItem.title || activeItem.fileName}\n\n${getCurrentTabText()}`;
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeItem.fileName.replace(/\.[^.]+$/, '')}-${detailTab}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleInsertFormatting = (prefix: string) => {
    if (!activeItem) return;
    if (detailTab === 'notes') {
      const prev = activeItem.notes || '';
      onUpdateMediaItem(activeItem.id, {
        notes: prev ? `${prev}\n${prefix}` : prefix,
      });
      return;
    }
    if (detailTab === 'transcript') {
      setIsEditingText(true);
      onUpdateMediaItem(activeItem.id, {
        fullTranscript: `${activeItem.fullTranscript}\n${prefix}`,
      });
      return;
    }
    if (detailTab === 'polished' && resolvedDetail) {
      setIsEditingText(true);
      onUpdateMediaItem(activeItem.id, {
        polishedArticle: `${resolvedDetail.polishedArticle}\n${prefix}`,
      });
    }
  };

  const FolderSidebar = (
    <aside
      className={`relative shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200/80 transition-all duration-200 ${
        sidebarCollapsed ? 'lg:w-0 lg:overflow-hidden lg:border-r-0 lg:p-0' : 'w-full lg:w-[216px] p-3.5'
      }`}
    >
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={() => setCreatingFolder((v) => !v)}
          className="w-full h-9 px-3 rounded-lg border border-blue-200 bg-[#EEF4FF]/70 hover:bg-[#EEF4FF] text-[#2563EB] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          {t.platform.createFolder}
        </button>

        {creatingFolder && (
          <form onSubmit={handleCreateFolderSubmit} className="flex items-center gap-1.5">
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder={t.platform.newFolderPlaceholder}
              autoFocus
              className="flex-1 min-w-0 h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-blue-600"
            />
            <button
              type="submit"
              className="h-8 px-2.5 text-xs font-medium bg-[#2563EB] text-white rounded-md shrink-0"
            >
              OK
            </button>
          </form>
        )}

        <nav className="space-y-0.5 overflow-y-auto max-h-[620px]">
          {folders.map((folder) => {
            const active = folder.id === selectedFolderId;
            return (
              <button
                key={folder.id}
                type="button"
                onClick={() => setSelectedFolderId(folder.id)}
                className={`w-full px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors ${
                  active
                    ? 'bg-[#EEF4FF] text-[#2563EB] font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <Folder className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{folder.name}</span>
                </span>
                <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                  {folderCounts[folder.id] || 0}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </aside>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row relative bg-[#F7F9FC]">
      {/* Column 1: Collapsible Folder Sidebar (hidden in detail reading mode to prevent crowding) */}
      {!activeItem && FolderSidebar}

      {/* Collapse / Expand Sidebar Toggle Handle (Desktop overview mode only) */}
      {!activeItem && (
        <button
          type="button"
          onClick={() => setSidebarCollapsed((v) => !v)}
          aria-label={sidebarCollapsed ? '展开文件夹' : '收起文件夹'}
          className="hidden lg:flex items-center justify-center w-5 h-10 bg-white border border-slate-200/90 rounded-r-md shadow-2xs text-slate-400 hover:text-[#2563EB] absolute top-14 z-20 transition-all"
          style={{ left: sidebarCollapsed ? 0 : 216 }}
        >
          {sidebarCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
        </button>
      )}

      {/* Either spacious 2-Pane Detail Workspace OR Grid/List Overview */}
      {activeItem && resolvedDetail ? (
        <MediaDetailWorkspace
          item={activeItem}
          folders={folders}
          items={filteredItems}
          templates={templates}
          resolvedDetail={resolvedDetail}
          folderName={folderNameMap[activeItem.folderId] || selectedFolder?.name || '全部文件'}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          onBack={() => setActiveDetailId(null)}
          onSelectItem={(id) => setActiveDetailId(id)}
          onUpdateItem={onUpdateMediaItem}
          onCreateCustomTemplate={(tpl) => onCreateCustomTemplate?.(tpl)}
          onOpenInAiNotes={onOpenInAiNotes}
          onStartAiRecordingInFolder={onStartAiRecordingInFolder}
          isLinked={Boolean(linkedNoteIds?.[activeItem.id] || activeItem.linkedNoteId)}
        />
      ) : (
        /* Overview Grid / List Mode */
        <main className="flex-1 px-6 py-6 flex flex-col gap-5 min-w-0">
          {/* Top Action Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <h1 className="text-lg font-bold text-slate-900 truncate">
                {selectedFolder?.id === 'folder-all' ? '全部文件' : selectedFolder?.name}
              </h1>
              <span className="text-xs text-slate-400 tabular-nums shrink-0">
                {t.platform.totalFilesPrefix}: {filteredItems.length + filteredMeetingOnlyNotes.length}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {onStartAiRecordingInFolder && (
                <button
                  type="button"
                  onClick={() => onStartAiRecordingInFolder(selectedFolderId)}
                  className="h-9 px-3.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg inline-flex items-center gap-1.5 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  新建会议记录
                </button>
              )}
              <button
                type="button"
                onClick={() => handleOpenImport('local')}
                className={`h-9 px-3.5 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors ${
                  onStartAiRecordingInFolder
                    ? 'text-slate-700 bg-white hover:bg-slate-50 border border-slate-200'
                    : 'text-white bg-[#2563EB] hover:bg-[#1D4ED8] font-semibold'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                {t.platform.localImport}
              </button>
              <button
                type="button"
                onClick={() => handleOpenImport('link')}
                className="h-9 px-3.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors"
              >
                <Link2 className="w-3.5 h-3.5" />
                {t.platform.linkImport}
              </button>
              <button
                type="button"
                onClick={() => handleOpenImport('recording')}
                className="h-9 px-3.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors"
              >
                <Mic className="w-3.5 h-3.5" />
                {t.platform.recordImport}
              </button>
            </div>
          </div>

          {/* Search + Source Filter Chips + View Toggle */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-1 min-w-[260px] flex-wrap">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索会议记录、导入音视频、APP或硬件录音..."
                  className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-200/90 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="inline-flex items-center gap-1 bg-white p-0.5 rounded-lg border border-slate-200/80 text-[11px]">
                {(
                  [
                    ['all', '全部来源'],
                    ['meeting', '实时会议'],
                    ['import', '导入音视频'],
                    ['device', 'APP / 硬件'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSourceFilter(k)}
                    className={`h-7 px-2.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                      sourceFilter === k
                        ? 'bg-[#EEF4FF] text-[#2563EB]'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              {onToggleShowMeetingRecordings && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={showMeetingRecordings}
                  onClick={onToggleShowMeetingRecordings}
                  title="默认将会议录音仅保留在 AI 会议笔记；开启后可在此统一查看与处理，不重复存储或计费"
                  className={`h-8 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    showMeetingRecordings
                      ? 'bg-[#EEF4FF] border-[#2563EB]/40 text-[#2563EB]'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`w-6 h-3.5 rounded-full p-0.5 transition-colors inline-flex items-center ${
                      showMeetingRecordings ? 'bg-[#2563EB] justify-end' : 'bg-slate-300 justify-start'
                    }`}
                  >
                    <span className="w-2.5 h-2.5 rounded-full bg-white shadow-xs" />
                  </span>
                  <span>显示会议录音</span>
                  {!showMeetingRecordings && hiddenMeetingCount > 0 && (
                    <span className="text-[10px] text-slate-400 tabular-nums">
                      ({hiddenMeetingCount})
                    </span>
                  )}
                </button>
              )}

              <div className="inline-flex items-center p-0.5 bg-white border border-slate-200 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-md ${
                    viewMode === 'grid' ? 'bg-[#EEF4FF] text-[#2563EB]' : 'text-slate-400 hover:text-slate-700'
                  }`}
                  aria-label="Grid view"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`p-1.5 rounded-md ${
                    viewMode === 'list' ? 'bg-[#EEF4FF] text-[#2563EB]' : 'text-slate-400 hover:text-slate-700'
                  }`}
                  aria-label="List view"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {!showMeetingRecordings && hiddenMeetingCount > 0 && (
            <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                已默认隐藏 {hiddenMeetingCount} 条会议录音（保存在 AI 会议笔记，两者共享底层文件、不重复存储或计费）。
              </span>
              {onToggleShowMeetingRecordings && (
                <button
                  type="button"
                  onClick={onToggleShowMeetingRecordings}
                  className="text-[#2563EB] hover:underline font-medium shrink-0"
                >
                  展开查看
                </button>
              )}
            </div>
          )}

          {/* Unified Meeting Records Band (reuses the same folders, Ask VAMX & AI note tools) */}
          {filteredMeetingOnlyNotes.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-medium text-slate-400 px-0.5">
                会议记录 / APP 与硬件同步（{filteredMeetingOnlyNotes.length}）
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {filteredMeetingOnlyNotes.map((note) => {
                  const srcLabel =
                    note.source === 'hardware-card'
                      ? '硬件录音'
                      : note.source === 'app-recording'
                      ? 'APP录音'
                      : note.source === 'interpretation-archive'
                      ? '同传归档'
                      : note.source === 'media-import'
                      ? '音视频导入'
                      : note.source === 'text-note'
                      ? '文字笔记'
                      : '实时会议';
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => onOpenMeetingNote?.(note.id)}
                      className="text-left bg-white hover:bg-[#FAFBFD] rounded-xl border border-slate-200/85 hover:border-blue-300 px-4 py-3 flex items-center justify-between gap-3 transition-all"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[#0F172A] truncate">
                            {note.title}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#EEF4FF] text-[#2563EB] text-[10px] font-medium shrink-0">
                            {srcLabel}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1.5 truncate">
                          <span>{folderNameMap[note.folderId] || '会议记录'}</span>
                          <span>·</span>
                          <span>{formatDurationLabel(note.durationSec || 60)}</span>
                          <span>·</span>
                          <span>{note.timeLabel}</span>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Grid or List View */}
          {viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredItems.map((item) => {
                const isLinked = Boolean(linkedNoteIds?.[item.id] || item.linkedNoteId);
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      setActiveDetailId(item.id);
                      setDetailTab('transcript');
                    }}
                    className="text-left bg-white rounded-xl border border-slate-200/90 hover:border-blue-300 hover:shadow-sm p-4 flex flex-col justify-between gap-3 transition-all h-[236px] cursor-pointer group"
                  >
                    <div className="space-y-2 min-h-0 flex-1 overflow-hidden">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {item.title || item.fileName}
                        </span>
                        <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-emerald-50 text-emerald-700 shrink-0">
                          {t.platform.statusSuccess}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                        <span>{folderNameMap[item.folderId] || '全部'}</span>
                        {isLinked && (
                          <span className="px-1.5 py-0.2 rounded bg-[#EEF4FF] text-[#2563EB] font-medium">
                            已关联AI笔记
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-4">
                        {item.transcriptExcerpt}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 tabular-nums shrink-0 gap-2">
                      <span>{formatDurationLabel(item.durationSec)}</span>
                      <div className="flex items-center gap-2">
                        {onOpenInAiNotes && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenInAiNotes(item);
                            }}
                            className="text-[11px] font-medium text-[#2563EB] hover:underline"
                          >
                            AI 笔记
                          </button>
                        )}
                        <span className="font-mono font-medium text-slate-500">
                          -{item.billedMinutes}{t.header.minutesUnit}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200/90 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500 bg-slate-50/60">
                    <th className="py-3 px-4 font-medium">文件名称</th>
                    <th className="py-3 px-3 font-medium">来源</th>
                    <th className="py-3 px-3 font-medium">{t.platform.durationLabel}</th>
                    <th className="py-3 px-3 font-medium">状态</th>
                    <th className="py-3 px-3 font-medium">创建时间</th>
                    <th className="py-3 px-4 font-medium text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.map((item) => {
                    const isLinked = Boolean(linkedNoteIds?.[item.id] || item.linkedNoteId);
                    const sourceLabel =
                      item.sourceType === 'link'
                        ? '链接导入'
                        : item.sourceType === 'recording'
                        ? '录音导入'
                        : '本地导入';
                    return (
                      <tr
                        key={item.id}
                        onClick={() => {
                          if (renamingId === item.id) return;
                          setActiveDetailId(item.id);
                          setDetailTab('transcript');
                        }}
                        className="hover:bg-slate-50/80 cursor-pointer"
                      >
                        <td className="py-3 px-4 min-w-[220px]">
                          {renamingId === item.id ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const clean = renamingValue.trim();
                                if (clean) onUpdateMediaItem(item.id, { title: clean, fileName: clean });
                                setRenamingId(null);
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className="flex items-center gap-1.5"
                            >
                              <input
                                type="text"
                                autoFocus
                                value={renamingValue}
                                onChange={(e) => setRenamingValue(e.target.value)}
                                className="h-7 px-2 border border-blue-400 rounded text-xs flex-1 focus:outline-none"
                              />
                              <button type="submit" className="h-7 px-2 rounded bg-[#2563EB] text-white text-[11px]">
                                保存
                              </button>
                              <button
                                type="button"
                                onClick={() => setRenamingId(null)}
                                className="h-7 px-2 rounded border border-slate-200 text-slate-600 text-[11px]"
                              >
                                取消
                              </button>
                            </form>
                          ) : (
                            <div className="space-y-0.5">
                              <div className="font-semibold text-[#2563EB] hover:underline truncate max-w-[320px]">
                                {item.title || item.fileName}
                              </div>
                              <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                                <span>{folderNameMap[item.folderId] || '全部'}</span>
                                {isLinked && (
                                  <span className="px-1.5 py-0.2 rounded bg-[#EEF4FF] text-[#2563EB] font-medium">
                                    已关联AI笔记
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            {item.sourceType === 'link' ? (
                              <Link2 className="w-3 h-3 text-blue-500" />
                            ) : item.sourceType === 'recording' ? (
                              <Mic className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <FileAudio className="w-3 h-3 text-amber-500" />
                            )}
                            {sourceLabel}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-600 tabular-nums whitespace-nowrap">
                          {formatDurationLabel(item.durationSec)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 text-[11px] font-medium rounded bg-emerald-50 text-emerald-700">
                            {t.platform.statusSuccess}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-500 tabular-nums whitespace-nowrap">
                          {item.createdAt}
                        </td>
                        <td
                          className="py-3 px-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-2.5 text-[11px] font-medium">
                            {onOpenInAiNotes && (
                              <button
                                type="button"
                                onClick={() => onOpenInAiNotes(item)}
                                className="text-stone-800 hover:text-[#2563EB] inline-flex items-center gap-0.5"
                              >
                                <FileText className="w-3 h-3" />
                                AI笔记
                              </button>
                            )}
                            {onAskInVamx && (
                              <button
                                type="button"
                                onClick={() => onAskInVamx(item)}
                                className="text-[#2563EB] hover:underline"
                              >
                                问AI
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingId(item.id);
                                setRenamingValue(item.title || item.fileName);
                              }}
                              className="text-slate-500 hover:text-slate-900"
                            >
                              重命名
                            </button>
                            {onDeleteMediaItem && (
                              <button
                                type="button"
                                onClick={() => onDeleteMediaItem(item.id)}
                                className="text-rose-500 hover:text-rose-700"
                              >
                                删除
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </main>
      )}

      {/* Import & Transcribe Modal (Deducts Exact Minutes) */}
      {importModalType && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                {t.platform.modalImportTitle}
              </h2>
              <button
                type="button"
                onClick={() => setImportModalType(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmImport} className="p-5 space-y-4">
              {importModalType === 'local' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    {t.platform.modalFileLabel}
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*,video/*"
                    onChange={handleFilePicked}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full h-10 px-3 text-xs font-medium text-[#2563EB] bg-[#EEF4FF]/60 hover:bg-[#EEF4FF] border border-dashed border-blue-300 rounded-lg inline-flex items-center justify-center gap-2"
                  >
                    <FileAudio className="w-4 h-4" />
                    {t.platform.modalPickFile}
                  </button>
                </div>
              )}

              {importModalType === 'recording' && onStartAiRecordingInFolder && (
                <div className="p-3.5 rounded-xl bg-[#EEF4FF] border border-blue-200 space-y-2 text-xs">
                  <div className="font-semibold text-[#1E3A8A] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                    推荐：使用 AI 会议实时记录（含悬浮转写与问答）
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    直接在当前文件夹「{folderNameMap[importFolderId] || '会议记录'}」发起系统音频/麦克风实时录音、实时翻译、人工笔记、重点标记与 Ask VAMX 问答，结束后自动统一归入全部文件。
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const fid = importFolderId;
                      setImportModalType(null);
                      onStartAiRecordingInFolder(fid);
                    }}
                    className="h-8 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Mic className="w-3.5 h-3.5 text-white" />
                    立即开启 AI 会议记录
                  </button>
                </div>
              )}

              {importModalType === 'link' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      {t.platform.modalUrlLabel}
                    </label>
                    <input
                      type="url"
                      value={importUrl}
                      onChange={(e) => setImportUrl(e.target.value)}
                      placeholder="支持抖音、B站、快手、YouTube、Facebook、Twitter 公开链接"
                      className="w-full h-9 px-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600">目标语言</span>
                    <select
                      value={importLinkLang}
                      onChange={(e) => setImportLinkLang(e.target.value)}
                      className="h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                    >
                      <option value="auto">不确定 / 混合</option>
                      <option value="zh">中文</option>
                      <option value="en">English</option>
                      <option value="vi">Tiếng Việt</option>
                    </select>
                  </div>
                  <div className="space-y-1.5 text-xs text-slate-600">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={importDiarize}
                        onChange={(e) => setImportDiarize(e.target.checked)}
                        className="rounded border-slate-300 text-[#2563EB]"
                      />
                      发言人区分及发言总结（适用于会议分析与总结）
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={importDownloadComments}
                        onChange={(e) => setImportDownloadComments(e.target.checked)}
                        className="rounded border-slate-300 text-[#2563EB]"
                      />
                      下载评论（仅适用于 YouTube）
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={importDownloadAudio}
                        onChange={(e) => setImportDownloadAudio(e.target.checked)}
                        className="rounded border-slate-300 text-[#2563EB]"
                      />
                      同时下载音频文件
                    </label>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  文件名
                </label>
                <input
                  type="text"
                  value={importFileName}
                  onChange={(e) => setImportFileName(e.target.value)}
                  className="w-full h-9 px-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    {t.platform.modalDurationLabel}
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={36000}
                    value={importDurationSec}
                    onChange={(e) => setImportDurationSec(Math.max(1, Number(e.target.value)))}
                    className="w-full h-9 px-3 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    {t.platform.modalFolderLabel}
                  </label>
                  <select
                    value={importFolderId}
                    onChange={(e) => setImportFolderId(e.target.value)}
                    className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  >
                    {folders
                      .filter((f) => f.id !== 'folder-all')
                      .map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {/* Transparent Minute Calculation Preview */}
              <div
                className={`p-3 rounded-lg border text-xs flex items-center justify-between ${
                  isInsufficient
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-[#F8FAFC] border-slate-200 text-slate-700'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>
                    {formatDurationLabel(importDurationSec)} →{' '}
                    <strong className="font-mono text-slate-900">
                      -{billedMinutesPreview} {t.header.minutesUnit}
                    </strong>
                  </span>
                </span>
                <span className="tabular-nums text-[11px]">
                  {t.header.minutesRemainingPrefix}: {availableMinutes} {t.header.minutesUnit}
                </span>
              </div>

              {(isInsufficient || importError) && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-2">
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{importError || t.platform.insufficientTitle}</span>
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    {t.platform.insufficientDesc
                      .replace('{need}', String(billedMinutesPreview))
                      .replace('{avail}', String(availableMinutes))}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setImportModalType(null);
                      onGoToPricing();
                    }}
                    className="h-7 px-3 rounded-md bg-rose-600 text-white text-[11px] font-semibold"
                  >
                    {t.platform.goPricing}
                  </button>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setImportModalType(null)}
                  className="h-9 px-4 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg"
                >
                  {t.platform.modalCancel}
                </button>
                <button
                  type="submit"
                  disabled={isInsufficient}
                  className="h-9 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 rounded-lg transition-colors"
                >
                  {t.platform.modalStartTranscribe}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
