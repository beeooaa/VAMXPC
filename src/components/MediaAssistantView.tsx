import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlignCenter,
  AlignLeft,
  Bold,
  Check,
  ChevronDown,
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
  MoreHorizontal,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  RotateCw,
  Search,
  Sparkles,
  Strikethrough,
  Trash2,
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
  initialSelectedItemId?: string | null;
  onConsumeInitialItem?: () => void;
  onAddFolder: (name: string) => void;
  onUpdateMediaItem: (itemId: string, patch: Partial<MediaTranscriptItem>) => void;
  onDeleteMediaItem?: (itemId: string) => void;
  onUpdateMeetingNoteFolder?: (noteId: string, folderId: string) => void;
  onDeleteMeetingNote?: (noteId: string) => void;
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
  initialSelectedItemId,
  onConsumeInitialItem,
  onAddFolder,
  onUpdateMediaItem,
  onDeleteMediaItem,
  onUpdateMeetingNoteFolder,
  onDeleteMeetingNote,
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
  const [showImportMenu, setShowImportMenu] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [batchFolderTarget, setBatchFolderTarget] = useState<string>('');
  const [openRowMenuKey, setOpenRowMenuKey] = useState<string | null>(null);
  const [showMoveSubmenu, setShowMoveSubmenu] = useState(false);
  const importMenuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (importMenuRef.current && !importMenuRef.current.contains(target)) {
        setShowImportMenu(false);
      }
      if (!target.closest('[data-row-menu]')) {
        setOpenRowMenuKey(null);
        setShowMoveSubmenu(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const toggleSelectKey = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
    );
  };

  const handleBatchMove = (folderId: string) => {
    if (!folderId || selectedKeys.length === 0) return;
    selectedKeys.forEach((key) => {
      if (key.startsWith('media:')) {
        onUpdateMediaItem(key.slice(6), { folderId });
      } else if (key.startsWith('note:')) {
        onUpdateMeetingNoteFolder?.(key.slice(5), folderId);
      }
    });
    setSelectedKeys([]);
    setBatchFolderTarget('');
  };

  const handleBatchDelete = () => {
    if (selectedKeys.length === 0) return;
    selectedKeys.forEach((key) => {
      if (key.startsWith('media:')) {
        onDeleteMediaItem?.(key.slice(6));
      } else if (key.startsWith('note:')) {
        onDeleteMeetingNote?.(key.slice(5));
      }
    });
    setSelectedKeys([]);
  };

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

  // Granola-style default folder flow: every recorded meeting lives right in the list (default: 会议记录 folder)
  const visibleItems = items;

  const unifiedMeetingOnlyNotes = useMemo(() => {
    const linkedSet = new Set(Object.values(linkedNoteIds || {}));
    return meetingNotes.filter((n) => {
      if (n.inTrash) return false;
      if (linkedSet.has(n.id)) return false;
      if (n.linkedMediaId && items.some((it) => it.id === n.linkedMediaId)) return false;
      return true;
    });
  }, [meetingNotes, linkedNoteIds, items]);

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

  // Unify both media files and (when opted in) meeting-only notes into one consistent list
  type UnifiedEntry =
    | {
        kind: 'media';
        id: string;
        sortKey: string;
        item: MediaTranscriptItem;
      }
    | {
        kind: 'meeting';
        id: string;
        sortKey: string;
        note: MeetingNoteRecord;
      };

  const unifiedEntries = useMemo<UnifiedEntry[]>(() => {
    const mediaEntries: UnifiedEntry[] = filteredItems.map((item) => ({
      kind: 'media',
      id: item.id,
      sortKey: item.createdAt || '',
      item,
    }));
    const noteEntries: UnifiedEntry[] = filteredMeetingOnlyNotes.map((note) => ({
      kind: 'meeting',
      id: note.id,
      sortKey: note.createdAt || '',
      note,
    }));
    return [...noteEntries, ...mediaEntries].sort((a, b) =>
      b.sortKey.localeCompare(a.sortKey)
    );
  }, [filteredItems, filteredMeetingOnlyNotes]);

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
        sidebarCollapsed ? 'lg:w-0 lg:overflow-hidden lg:border-r-0 lg:p-0' : 'w-full lg:w-[196px] p-3'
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
          style={{ left: sidebarCollapsed ? 0 : 196 }}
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

            <div className="flex items-center gap-2 shrink-0">
              <div className="relative" ref={importMenuRef}>
                <button
                  type="button"
                  onClick={() => setShowImportMenu((v) => !v)}
                  className="h-9 px-3.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 text-slate-400" />
                  <span>导入</span>
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                </button>
                {showImportMenu && (
                  <div className="absolute right-0 top-10 w-44 rounded-xl bg-white border border-slate-200 shadow-lg py-1 z-30 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setShowImportMenu(false);
                        handleOpenImport('local');
                      }}
                      className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <Upload className="w-3.5 h-3.5 text-slate-400" />
                      {t.platform.localImport}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowImportMenu(false);
                        handleOpenImport('link');
                      }}
                      className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <Link2 className="w-3.5 h-3.5 text-slate-400" />
                      {t.platform.linkImport}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowImportMenu(false);
                        handleOpenImport('recording');
                      }}
                      className="w-full px-3 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <Mic className="w-3.5 h-3.5 text-slate-400" />
                      {t.platform.recordImport}
                    </button>
                  </div>
                )}
              </div>

              {onStartAiRecordingInFolder && (
                <button
                  type="button"
                  onClick={() => onStartAiRecordingInFolder(selectedFolderId)}
                  className="h-9 px-3.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Mic className="w-3.5 h-3.5" />
                  新建会议记录
                </button>
              )}
            </div>
          </div>

          {/* Search + Clean Source Filter + View Toggle (No Hide/Show Switch) */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1 min-w-0 flex-wrap sm:flex-nowrap">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索文件、会议记录或内容..."
                  className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-200/90 rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              <div className="inline-flex items-center gap-0.5 bg-slate-100/80 p-0.5 rounded-lg text-[11px] shrink-0">
                {(
                  [
                    ['all', '全部'],
                    ['meeting', '会议记录'],
                    ['import', '音视频导入'],
                    ['device', 'APP / 硬件'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setSourceFilter(k)}
                    className={`h-7 px-2.5 rounded-md font-medium transition-all whitespace-nowrap ${
                      sourceFilter === k
                        ? 'bg-white text-[#2563EB] shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="inline-flex items-center p-0.5 bg-slate-100/80 rounded-lg shrink-0 self-end lg:self-auto">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-md transition-all ${
                  viewMode === 'grid' ? 'bg-white text-[#2563EB] shadow-2xs' : 'text-slate-400 hover:text-slate-700'
                }`}
                aria-label="Grid view"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-md transition-all ${
                  viewMode === 'list' ? 'bg-white text-[#2563EB] shadow-2xs' : 'text-slate-400 hover:text-slate-700'
                }`}
                aria-label="List view"
              >
                <List className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Compact Batch Selection Toolbar (supports both media files & meeting notes) */}
          {selectedKeys.length > 0 && (
            <div className="px-3.5 py-2 rounded-lg bg-[#EEF4FF] border border-blue-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-800 tabular-nums">
                已选择 {selectedKeys.length} 项记录
              </span>
              <div className="flex items-center gap-2">
                <select
                  value={batchFolderTarget}
                  onChange={(e) => {
                    const val = e.target.value;
                    setBatchFolderTarget(val);
                    if (val) handleBatchMove(val);
                  }}
                  className="h-7 px-2 rounded-md bg-white border border-slate-200 text-xs text-slate-700 focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="">移动到文件夹...</option>
                  {folders
                    .filter((f) => f.id !== 'folder-all')
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={handleBatchDelete}
                  className="h-7 px-2.5 rounded-md bg-white border border-rose-200 text-rose-600 hover:bg-rose-50 font-medium"
                >
                  移入回收站
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedKeys([])}
                  className="h-7 px-2 text-slate-500 hover:text-slate-900"
                >
                  取消
                </button>
              </div>
            </div>
          )}

          {/* Single Unified Grid or List View with Granola-Style ··· Menu */}
          {unifiedEntries.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200/80 py-16 text-center space-y-2">
              <div className="text-sm font-medium text-slate-700">当前文件夹暂无记录</div>
              <div className="text-xs text-slate-400">
                可点击右上角新建会议记录或导入音视频，也可从「···」将其他记录移动到此处
              </div>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {unifiedEntries.map((entry) => {
                const entryKey = entry.kind === 'meeting' ? `note:${entry.note.id}` : `media:${entry.item.id}`;
                const isSelected = selectedKeys.includes(entryKey);
                const isMenuOpen = openRowMenuKey === entryKey;
                const currentFolderId = entry.kind === 'meeting' ? entry.note.folderId : entry.item.folderId;

                const renderActionMenu = (
                  <div className="relative" data-row-menu onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenRowMenuKey(isMenuOpen ? null : entryKey);
                        setShowMoveSubmenu(false);
                      }}
                      title="更多操作"
                      className={`w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-opacity ${
                        isMenuOpen ? 'opacity-100 bg-slate-100 text-slate-800' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <MoreHorizontal className="w-3.5 h-3.5" />
                    </button>
                    {isMenuOpen && (
                      <div className="absolute right-0 top-7 w-44 rounded-xl bg-white border border-slate-200 shadow-xl py-1 z-40 text-xs">
                        <div className="px-3 py-1 text-[10px] font-medium text-slate-400">
                          移动到文件夹
                        </div>
                        <div className="max-h-40 overflow-y-auto">
                          {folders
                            .filter((f) => f.id !== 'folder-all')
                            .map((f) => (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => {
                                  if (entry.kind === 'meeting') {
                                    onUpdateMeetingNoteFolder?.(entry.note.id, f.id);
                                  } else {
                                    onUpdateMediaItem(entry.item.id, { folderId: f.id });
                                  }
                                  setOpenRowMenuKey(null);
                                }}
                                className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-slate-50 ${
                                  currentFolderId === f.id ? 'text-[#2563EB] font-medium' : 'text-slate-700'
                                }`}
                              >
                                <span className="truncate">{f.name}</span>
                                {currentFolderId === f.id && <Check className="w-3 h-3 shrink-0" />}
                              </button>
                            ))}
                        </div>
                        <div className="my-1 border-t border-slate-100" />
                        {entry.kind === 'media' && onOpenInAiNotes && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenRowMenuKey(null);
                              onOpenInAiNotes(entry.item);
                            }}
                            className="w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                          >
                            <FileText className="w-3.5 h-3.5 text-slate-400" />
                            打开 AI 笔记
                          </button>
                        )}
                        {entry.kind === 'media' && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenRowMenuKey(null);
                              setViewMode('list');
                              setRenamingId(entry.item.id);
                              setRenamingValue(entry.item.title || entry.item.fileName);
                            }}
                            className="w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-slate-400" />
                            重命名
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setOpenRowMenuKey(null);
                            if (entry.kind === 'meeting') {
                              onDeleteMeetingNote?.(entry.note.id);
                            } else {
                              onDeleteMediaItem?.(entry.item.id);
                            }
                          }}
                          className="w-full px-3 py-1.5 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {entry.kind === 'meeting' ? '移入回收站' : '删除'}
                        </button>
                      </div>
                    )}
                  </div>
                );

                if (entry.kind === 'meeting') {
                  const note = entry.note;
                  const srcLabel =
                    note.source === 'hardware-card'
                      ? '硬件录音'
                      : note.source === 'app-recording'
                      ? 'APP 录音'
                      : note.source === 'interpretation-archive'
                      ? '同传归档'
                      : note.source === 'text-note'
                      ? '文字笔记'
                      : '实时会议';
                  const activeVer =
                    note.generatedVersions.find((v) => v.id === note.activeVersionId) ||
                    note.generatedVersions[0];
                  const excerpt =
                    activeVer?.summary ||
                    note.manualNotes.replace(/^#+\s*/gm, '').replace(/^[-*]\s*/gm, '').trim() ||
                    note.rawTranscript.slice(0, 2).map((s) => s.sourceText).join(' ') ||
                    '点击查看会议记录与 AI 总结。';
                  return (
                    <div
                      key={entryKey}
                      onClick={() => onOpenMeetingNote?.(note.id)}
                      className={`relative text-left bg-white rounded-xl border p-4 flex flex-col justify-between gap-3 transition-shadow duration-150 h-[216px] cursor-pointer group ${
                        isSelected
                          ? 'border-[#2563EB] ring-1 ring-[#2563EB]/20'
                          : 'border-slate-200/80 hover:border-blue-300/90 hover:shadow-sm'
                      }`}
                    >
                      <div className="space-y-1.5 min-h-0 flex-1 overflow-hidden">
                        <div className="flex items-center justify-between gap-1 text-[11px] text-slate-400">
                          <div className="truncate min-w-0">
                            <span>{srcLabel}</span>
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span>{folderNameMap[note.folderId] || '会议记录'}</span>
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span className="tabular-nums">{note.timeLabel}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectKey(entryKey)}
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`选择 ${note.title}`}
                              className={`w-3.5 h-3.5 rounded border-slate-300 text-[#2563EB] cursor-pointer transition-opacity ${
                                isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                              }`}
                            />
                            {renderActionMenu}
                          </div>
                        </div>
                        <h3 className="text-[13.5px] font-semibold text-slate-900 group-hover:text-[#2563EB] transition-colors line-clamp-2 leading-snug">
                          {note.title}
                        </h3>
                        <p className="text-xs text-slate-500 leading-relaxed line-clamp-3 pt-0.5">
                          {excerpt}
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 tabular-nums shrink-0 gap-2">
                        <span>{formatDurationLabel(note.durationSec || 60)}</span>
                        <span className="text-[#2563EB] font-medium opacity-80 group-hover:opacity-100 transition-opacity">
                          打开笔记
                        </span>
                      </div>
                    </div>
                  );
                }

                const item = entry.item;
                const isLinked = Boolean(linkedNoteIds?.[item.id] || item.linkedNoteId);
                const srcLabel =
                  item.sourceType === 'link'
                    ? '链接导入'
                    : item.sourceType === 'recording'
                    ? isLinked
                      ? '会议关联'
                      : '录音导入'
                    : '本地导入';
                return (
                  <div
                    key={entryKey}
                    onClick={() => {
                      setActiveDetailId(item.id);
                      setDetailTab('transcript');
                    }}
                    className={`relative text-left bg-white rounded-xl border p-4 flex flex-col justify-between gap-3 transition-shadow duration-150 h-[216px] cursor-pointer group ${
                      isSelected
                        ? 'border-[#2563EB] ring-1 ring-[#2563EB]/20'
                        : 'border-slate-200/80 hover:border-blue-300/90 hover:shadow-sm'
                    }`}
                  >
                    <div className="space-y-1.5 min-h-0 flex-1 overflow-hidden">
                      <div className="flex items-center justify-between gap-1 text-[11px] text-slate-400">
                        <div className="truncate min-w-0">
                          <span>{srcLabel}</span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span>{folderNameMap[item.folderId] || '全部'}</span>
                          <span className="mx-1.5 text-slate-300">·</span>
                          <span className="tabular-nums">{item.createdAt.slice(5, 16)}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectKey(entryKey)}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`选择 ${item.title || item.fileName}`}
                            className={`w-3.5 h-3.5 rounded border-slate-300 text-[#2563EB] cursor-pointer transition-opacity ${
                              isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                            }`}
                          />
                          {renderActionMenu}
                        </div>
                      </div>
                      <h3 className="text-[13.5px] font-semibold text-slate-900 group-hover:text-[#2563EB] transition-colors line-clamp-2 leading-snug">
                        {item.title || item.fileName}
                      </h3>
                      <p className="text-xs text-slate-500 leading-relaxed line-clamp-3 pt-0.5">
                        {item.transcriptExcerpt}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 tabular-nums shrink-0 gap-2">
                      <span>{formatDurationLabel(item.durationSec)}</span>
                      {onOpenInAiNotes && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenInAiNotes(item);
                          }}
                          className="font-medium text-[#2563EB] hover:underline opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          AI 笔记
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200/80 overflow-visible">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 bg-slate-50/50 text-[11px]">
                    <th className="py-2.5 pl-4 pr-2 w-8">
                      <span className="sr-only">选择</span>
                    </th>
                    <th className="py-2.5 px-3 font-medium">名称</th>
                    <th className="py-2.5 px-3 font-medium">来源</th>
                    <th className="py-2.5 px-3 font-medium">{t.platform.durationLabel}</th>
                    <th className="py-2.5 px-3 font-medium">时间</th>
                    <th className="py-2.5 px-4 font-medium text-right w-36">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {unifiedEntries.map((entry) => {
                    const entryKey = entry.kind === 'meeting' ? `note:${entry.note.id}` : `media:${entry.item.id}`;
                    const isSelected = selectedKeys.includes(entryKey);
                    const isMenuOpen = openRowMenuKey === entryKey;
                    const currentFolderId = entry.kind === 'meeting' ? entry.note.folderId : entry.item.folderId;

                    const renderRowMoreMenu = (
                      <div className="relative inline-block" data-row-menu>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenRowMenuKey(isMenuOpen ? null : entryKey);
                            setShowMoveSubmenu(false);
                          }}
                          title="更多操作"
                          className={`w-7 h-7 rounded-md inline-flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors ${
                            isMenuOpen ? 'bg-slate-100 text-slate-800' : ''
                          }`}
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                        {isMenuOpen && (
                          <div className="absolute right-0 top-8 w-44 rounded-xl bg-white border border-slate-200 shadow-xl py-1 z-40 text-xs text-left">
                            <button
                              type="button"
                              onClick={() => setShowMoveSubmenu((v) => !v)}
                              className="w-full px-3 py-2 text-slate-700 hover:bg-slate-50 flex items-center justify-between"
                            >
                              <span className="inline-flex items-center gap-2">
                                <Folder className="w-3.5 h-3.5 text-slate-400" />
                                移动到文件夹
                              </span>
                              <ChevronRight className="w-3 h-3 text-slate-400" />
                            </button>
                            {showMoveSubmenu && (
                              <div className="px-1.5 py-1 bg-slate-50/70 border-y border-slate-100 max-h-44 overflow-y-auto space-y-0.5">
                                {folders
                                  .filter((f) => f.id !== 'folder-all')
                                  .map((f) => (
                                    <button
                                      key={f.id}
                                      type="button"
                                      onClick={() => {
                                        if (entry.kind === 'meeting') {
                                          onUpdateMeetingNoteFolder?.(entry.note.id, f.id);
                                        } else {
                                          onUpdateMediaItem(entry.item.id, { folderId: f.id });
                                        }
                                        setOpenRowMenuKey(null);
                                        setShowMoveSubmenu(false);
                                      }}
                                      className={`w-full px-2.5 py-1.5 rounded-md text-left flex items-center justify-between hover:bg-white ${
                                        currentFolderId === f.id ? 'text-[#2563EB] font-medium' : 'text-slate-600'
                                      }`}
                                    >
                                      <span className="truncate">{f.name}</span>
                                      {currentFolderId === f.id && <Check className="w-3 h-3 shrink-0" />}
                                    </button>
                                  ))}
                              </div>
                            )}
                            {entry.kind === 'media' && onOpenInAiNotes && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenRowMenuKey(null);
                                  onOpenInAiNotes(entry.item);
                                }}
                                className="w-full px-3 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                              >
                                <FileText className="w-3.5 h-3.5 text-slate-400" />
                                打开 AI 笔记
                              </button>
                            )}
                            {entry.kind === 'media' && onAskInVamx && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenRowMenuKey(null);
                                  onAskInVamx(entry.item);
                                }}
                                className="w-full px-3 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                              >
                                <Sparkles className="w-3.5 h-3.5 text-slate-400" />
                                在 Ask VAMX 提问
                              </button>
                            )}
                            {entry.kind === 'media' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenRowMenuKey(null);
                                  setRenamingId(entry.item.id);
                                  setRenamingValue(entry.item.title || entry.item.fileName);
                                }}
                                className="w-full px-3 py-2 text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-slate-400" />
                                重命名
                              </button>
                            )}
                            <div className="my-1 border-t border-slate-100" />
                            <button
                              type="button"
                              onClick={() => {
                                setOpenRowMenuKey(null);
                                if (entry.kind === 'meeting') {
                                  onDeleteMeetingNote?.(entry.note.id);
                                } else {
                                  onDeleteMediaItem?.(entry.item.id);
                                }
                              }}
                              className="w-full px-3 py-2 text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {entry.kind === 'meeting' ? '移入回收站' : '删除'}
                            </button>
                          </div>
                        )}
                      </div>
                    );

                    if (entry.kind === 'meeting') {
                      const note = entry.note;
                      const srcLabel =
                        note.source === 'hardware-card'
                          ? '硬件录音'
                          : note.source === 'app-recording'
                          ? 'APP 录音'
                          : note.source === 'interpretation-archive'
                          ? '同传归档'
                          : note.source === 'text-note'
                          ? '文字笔记'
                          : '实时会议';
                      return (
                        <tr
                          key={entryKey}
                          onClick={() => onOpenMeetingNote?.(note.id)}
                          className={`cursor-pointer group ${
                            isSelected ? 'bg-[#EEF4FF]/50' : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td
                            className="py-3 pl-4 pr-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectKey(entryKey)}
                              aria-label={`选择 ${note.title}`}
                              className={`w-3.5 h-3.5 rounded border-slate-300 text-[#2563EB] cursor-pointer transition-opacity ${
                                isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                              }`}
                            />
                          </td>
                          <td className="py-3 px-3 min-w-[220px]">
                            <div className="space-y-0.5">
                              <div className="font-semibold text-slate-900 group-hover:text-[#2563EB] truncate max-w-[360px]">
                                {note.title}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {folderNameMap[note.folderId] || '会议记录'}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap text-slate-500">
                            {srcLabel}
                          </td>
                          <td className="py-3 px-3 text-slate-500 tabular-nums whitespace-nowrap font-mono text-[11px]">
                            {formatDurationLabel(note.durationSec || 60)}
                          </td>
                          <td className="py-3 px-3 text-slate-400 tabular-nums whitespace-nowrap font-mono text-[11px]">
                            {note.createdAt}
                          </td>
                          <td
                            className="py-3 px-4 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => onOpenMeetingNote?.(note.id)}
                                className="text-[11px] font-medium text-[#2563EB] hover:underline"
                              >
                                打开笔记
                              </button>
                              {renderRowMoreMenu}
                            </div>
                          </td>
                        </tr>
                      );
                    }

                    const item = entry.item;
                    const isLinked = Boolean(linkedNoteIds?.[item.id] || item.linkedNoteId);
                    const sourceLabel =
                      item.sourceType === 'link'
                        ? '链接导入'
                        : item.sourceType === 'recording'
                        ? isLinked
                          ? '会议关联'
                          : '录音导入'
                        : '本地导入';
                    return (
                      <tr
                        key={entryKey}
                        onClick={() => {
                          if (renamingId === item.id) return;
                          setActiveDetailId(item.id);
                          setDetailTab('transcript');
                        }}
                        className={`cursor-pointer group ${
                          isSelected ? 'bg-[#EEF4FF]/50' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td
                          className="py-3 pl-4 pr-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectKey(entryKey)}
                            aria-label={`选择 ${item.title || item.fileName}`}
                            className={`w-3.5 h-3.5 rounded border-slate-300 text-[#2563EB] cursor-pointer transition-opacity ${
                              isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                            }`}
                          />
                        </td>
                        <td className="py-3 px-3 min-w-[220px]">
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
                              <div className="font-semibold text-slate-900 group-hover:text-[#2563EB] truncate max-w-[360px]">
                                {item.title || item.fileName}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {folderNameMap[item.folderId] || '全部'}
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-slate-500">
                          {sourceLabel}
                        </td>
                        <td className="py-3 px-3 text-slate-500 tabular-nums whitespace-nowrap font-mono text-[11px]">
                          {formatDurationLabel(item.durationSec)}
                        </td>
                        <td className="py-3 px-3 text-slate-400 tabular-nums whitespace-nowrap font-mono text-[11px]">
                          {item.createdAt}
                        </td>
                        <td
                          className="py-3 px-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            {onOpenInAiNotes && (
                              <button
                                type="button"
                                onClick={() => onOpenInAiNotes(item)}
                                className="text-[11px] font-medium text-[#2563EB] hover:underline"
                              >
                                AI 笔记
                              </button>
                            )}
                            {renderRowMoreMenu}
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
