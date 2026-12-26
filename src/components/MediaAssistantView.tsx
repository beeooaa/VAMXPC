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
  Send,
  Sparkles,
  Square,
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
import { FolderIcon } from './FolderIcon';
import { MediaDetailWorkspace } from './MediaDetailWorkspace';

type DetailSectionKey =
  | 'highlights'
  | 'notes'
  | 'transcript'
  | 'diarization'
  | 'speaker-summary'
  | 'polished';

interface MediaAssistantViewProps {
  unifiedMode?: boolean;
  folders: MediaFolder[];
  items: MediaTranscriptItem[];
  meetingNotes?: MeetingNoteRecord[];
  templates?: MeetingTemplateItem[];
  onCreateCustomTemplate?: (tpl: MeetingTemplateItem) => void;
  availableMinutes: number;
  linkedNoteIds?: Record<string, string>;
  initialSelectedItemId?: string | null;
  onConsumeInitialItem?: () => void;
  pendingImportType?: 'local' | 'link' | null;
  onConsumePendingImportType?: () => void;
  selectedFolderId?: string;
  onSelectFolderId?: (folderId: string) => void;
  onAddFolder: (name: string, meta?: { description?: string; icon?: string }) => void;
  onUpdateFolder?: (folderId: string, patch: Partial<Pick<MediaFolder, 'name' | 'description' | 'icon'>>) => void;
  onUpdateMediaItem: (itemId: string, patch: Partial<MediaTranscriptItem>) => void;
  onDeleteMediaItem?: (itemId: string) => void;
  onUpdateMeetingNoteFolder?: (noteId: string, folderId: string) => void;
  onDeleteMeetingNote?: (noteId: string) => void;
  onOpenInAiNotes?: (item: MediaTranscriptItem) => void;
  onOpenMeetingNote?: (noteId: string) => void;
  onAskInVamx?: (item: MediaTranscriptItem) => void;
  onAskFolderInVamx?: (folder: MediaFolder, query: string) => void;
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
  const safe = Math.max(0, Math.floor(sec));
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

function getDateGroupLabel(dateStr?: string): '今天' | '昨天' | '更早' {
  if (!dateStr) return '更早';
  const match = dateStr.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (!match) return '更早';
  const itemDate = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((today.getTime() - itemDate.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays <= 0) return '今天';
  if (diffDays === 1) return '昨天';
  return '更早';
}

function getRecordTime(dateStr: string): number {
  const timestamp = Date.parse(dateStr.replace(/[/.]/g, '-').replace(' ', 'T'));
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function getMediaSourceLabel(item: MediaTranscriptItem, isLinked: boolean): string {
  if (item.sourceType === 'link') return '链接导入';
  if (item.sourceType === 'recording') return isLinked ? 'PC记录' : '本地导入';
  return '本地导入';
}

function getMediaAiStatus(item: MediaTranscriptItem): { label: string; colorClass: string } {
  if (item.status === '转录中') return { label: '转写中', colorClass: 'text-amber-600' };
  if (item.enhancedMarkdown || item.polishedArticle) {
    return { label: '已生成纪要', colorClass: 'text-[#2563EB] font-medium' };
  }
  if (item.fullTranscript && item.fullTranscript.trim().length > 0) {
    return { label: '已转写', colorClass: 'text-emerald-700' };
  }
  return { label: '待转写', colorClass: 'text-slate-400' };
}

function getNoteSourceLabel(note: MeetingNoteRecord): string {
  switch (note.source) {
    case 'pc-meeting':
      return 'PC记录';
    case 'app-recording':
      return 'APP录音';
    case 'hardware-card':
      return '硬件录音';
    case 'interpretation-archive':
      return '同传归档';
    case 'realtime-translation':
      return '实时翻译';
    case 'media-import':
      return '本地导入';
    case 'text-note':
      return '文字笔记';
    default:
      return 'PC记录';
  }
}

function getNoteAiStatus(note: MeetingNoteRecord): { label: string; colorClass: string } {
  if (note.recordingState === 'recording') {
    return { label: '转写中', colorClass: 'text-emerald-700 font-medium' };
  }
  if (note.recordingState === 'paused') {
    return { label: '已暂停', colorClass: 'text-amber-700 font-medium' };
  }
  if (note.isPureTextNote || note.source === 'text-note') {
    return { label: '已保存', colorClass: 'text-slate-500' };
  }
  if (note.minutesStatus === 'pending') {
    return { label: '纪要生成中', colorClass: 'text-blue-600' };
  }
  if (note.minutesStatus === 'failed') {
    return { label: '纪要生成失败', colorClass: 'text-amber-700' };
  }
  if (note.generatedVersions.length > 0) {
    return { label: '已生成纪要', colorClass: 'text-[#2563EB] font-medium' };
  }
  if (note.rawTranscript.length > 0) {
    return { label: '已转写', colorClass: 'text-emerald-700' };
  }
  return note.recordingState === 'idle'
    ? { label: '待开始', colorClass: 'text-slate-400' }
    : { label: '已保存', colorClass: 'text-slate-400' };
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
  pendingImportType,
  onConsumePendingImportType,
  selectedFolderId: controlledFolderId,
  onSelectFolderId,
  onAddFolder,
  onUpdateFolder,
  onUpdateMediaItem,
  onDeleteMediaItem,
  onUpdateMeetingNoteFolder,
  onDeleteMeetingNote,
  onOpenInAiNotes,
  unifiedMode = false,
  onOpenMeetingNote,
  onAskInVamx,
  onAskFolderInVamx,
  onStartAiRecordingInFolder,
  onTranscribeImport,
  onGoToPricing,
}) => {
  const { t } = useI18n();
  const [internalFolderId, setInternalFolderId] = useState<string>('folder-all');
  const selectedFolderId = controlledFolderId ?? internalFolderId;
  const setSelectedFolderId = (fid: string) => {
    setInternalFolderId(fid);
    onSelectFolderId?.(fid);
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [folderAskInput, setFolderAskInput] = useState('');
  const [editingFolderDesc, setEditingFolderDesc] = useState(false);
  const [folderDescDraft, setFolderDescDraft] = useState('');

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
  const [recState, setRecState] = useState<'idle' | 'recording' | 'paused' | 'stopped'>('idle');
  const [recElapsedSec, setRecElapsedSec] = useState(0);
  const [recAudioUrl, setRecAudioUrl] = useState<string | null>(null);
  const [recError, setRecError] = useState<string | null>(null);
  const [recBars, setRecBars] = useState<number[]>(() => Array(14).fill(18));
  const [showImportMenu, setShowImportMenu] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [batchFolderTarget, setBatchFolderTarget] = useState<string>('');
  const [openRowMenuKey, setOpenRowMenuKey] = useState<string | null>(null);
  const [showMoveSubmenu, setShowMoveSubmenu] = useState(false);
  const importMenuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recStreamRef = useRef<MediaStream | null>(null);
  const recRecorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recAudioCtxRef = useRef<AudioContext | null>(null);
  const recAnalyserRef = useRef<AnalyserNode | null>(null);
  const recRafRef = useRef<number | null>(null);
  const recTimerRef = useRef<number | null>(null);
  const recElapsedRef = useRef<number>(0);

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
      const selected = items.find(item => item.id === initialSelectedItemId);
      if (unifiedMode && selected && onOpenInAiNotes) onOpenInAiNotes(selected);
      else {
        setActiveDetailId(initialSelectedItemId);
        setDetailTab('transcript');
      }
      onConsumeInitialItem?.();
    }
  }, [initialSelectedItemId, onConsumeInitialItem, items, unifiedMode, onOpenInAiNotes]);

  useEffect(() => {
    if (unifiedMode) setActiveDetailId(null);
  }, [unifiedMode]);

  useEffect(() => {
    if (pendingImportType) {
      handleOpenImport(pendingImportType);
      onConsumePendingImportType?.();
    }
  }, [pendingImportType]);

  const prevControlledFolderRef = useRef(controlledFolderId);
  useEffect(() => {
    if (
      controlledFolderId !== undefined &&
      prevControlledFolderRef.current !== controlledFolderId
    ) {
      prevControlledFolderRef.current = controlledFolderId;
      setActiveDetailId(null);
      setEditingFolderDesc(false);
      setFolderAskInput('');
    }
  }, [controlledFolderId]);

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
      if (!q) return true;
      return (
        it.fileName.toLowerCase().includes(q) ||
        (it.title || '').toLowerCase().includes(q) ||
        it.transcriptExcerpt.toLowerCase().includes(q) ||
        it.fullTranscript.toLowerCase().includes(q)
      );
    });
  }, [visibleItems, selectedFolderId, searchQuery]);

  const filteredMeetingOnlyNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedMeetingOnlyNotes.filter((n) => {
      if (selectedFolderId !== 'folder-all' && n.folderId !== selectedFolderId) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.manualNotes.toLowerCase().includes(q) ||
        n.generatedVersions.some(v => v.contentMarkdown.toLowerCase().includes(q) || v.summary.toLowerCase().includes(q)) ||
        n.rawTranscript.some(
          (s) =>
            s.sourceText.toLowerCase().includes(q) ||
            (s.translatedText || '').toLowerCase().includes(q)
        )
      );
    });
  }, [unifiedMeetingOnlyNotes, selectedFolderId, searchQuery]);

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
      getRecordTime(b.sortKey) - getRecordTime(a.sortKey)
    );
  }, [filteredItems, filteredMeetingOnlyNotes]);

  const totalEntries = unifiedEntries.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStartIndex = (safePage - 1) * pageSize;
  const paginatedEntries = useMemo(
    () => unifiedEntries.slice(pageStartIndex, pageStartIndex + pageSize),
    [unifiedEntries, pageStartIndex, pageSize]
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedFolderId, searchQuery, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginationItems = useMemo<Array<number | 'ellipsis'>>(() => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }
    const itemsList: Array<number | 'ellipsis'> = [1];
    if (safePage > 3) itemsList.push('ellipsis');
    const start = Math.max(2, safePage - 1);
    const end = Math.min(totalPages - 1, safePage + 1);
    for (let p = start; p <= end; p++) itemsList.push(p);
    if (safePage < totalPages - 2) itemsList.push('ellipsis');
    itemsList.push(totalPages);
    return itemsList;
  }, [totalPages, safePage]);

  const selectedFolder = folders.find((f) => f.id === selectedFolderId) || folders[0];
  const billedMinutesPreview = Math.max(1, Math.ceil(Math.max(1, importDurationSec) / 60));
  const isInsufficient = billedMinutesPreview > availableMinutes;

  const cleanupRecorderResources = () => {
    if (recTimerRef.current) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (recRafRef.current) {
      cancelAnimationFrame(recRafRef.current);
      recRafRef.current = null;
    }
    if (recStreamRef.current) {
      recStreamRef.current.getTracks().forEach((tr) => tr.stop());
      recStreamRef.current = null;
    }
    if (recAudioCtxRef.current) {
      recAudioCtxRef.current.close().catch(() => {});
      recAudioCtxRef.current = null;
    }
    recAnalyserRef.current = null;
  };

  const resetModalRecording = () => {
    if (recRecorderRef.current && recRecorderRef.current.state !== 'inactive') {
      recRecorderRef.current.onstop = null;
      recRecorderRef.current.stop();
    }
    recRecorderRef.current = null;
    cleanupRecorderResources();
    if (recAudioUrl) {
      URL.revokeObjectURL(recAudioUrl);
      setRecAudioUrl(null);
    }
    recChunksRef.current = [];
    recElapsedRef.current = 0;
    setRecElapsedSec(0);
    setRecState('idle');
    setRecError(null);
    setRecBars(Array(14).fill(18));
  };

  useEffect(() => {
    return () => {
      if (recRecorderRef.current && recRecorderRef.current.state !== 'inactive') {
        recRecorderRef.current.onstop = null;
        recRecorderRef.current.stop();
      }
      cleanupRecorderResources();
    };
  }, []);

  const handleCloseImportModal = () => {
    resetModalRecording();
    setImportModalType(null);
  };

  const startRecLevelLoop = () => {
    const tick = () => {
      if (!recAnalyserRef.current) return;
      const buf = new Uint8Array(recAnalyserRef.current.frequencyBinCount);
      recAnalyserRef.current.getByteFrequencyData(buf);
      const step = Math.max(1, Math.floor(buf.length / 14));
      const next = Array.from({ length: 14 }, (_, i) => {
        const val = buf[Math.min(buf.length - 1, i * step)] || 0;
        return Math.max(16, Math.min(100, Math.round((val / 255) * 100)));
      });
      setRecBars(next);
      recRafRef.current = requestAnimationFrame(tick);
    };
    recRafRef.current = requestAnimationFrame(tick);
  };

  const handleStartModalRecording = async () => {
    setRecError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setRecError('当前浏览器环境不支持麦克风录音，请使用 Chrome/Edge/Safari 或手动填写文件时长。');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      recStreamRef.current = stream;
      recChunksRef.current = [];
      if (recAudioUrl) {
        URL.revokeObjectURL(recAudioUrl);
        setRecAudioUrl(null);
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      recAudioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      recAnalyserRef.current = analyser;
      ctx.createMediaStreamSource(stream).connect(analyser);

      const mimeType =
        typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recChunksRef.current.push(ev.data);
        }
      };
      recorder.onstop = () => {
        const blobType = recorder.mimeType || 'audio/webm';
        const ext = blobType.includes('mp4') ? 'm4a' : blobType.includes('ogg') ? 'ogg' : 'webm';
        if (recChunksRef.current.length > 0) {
          const blob = new Blob(recChunksRef.current, { type: blobType });
          const url = URL.createObjectURL(blob);
          setRecAudioUrl(url);
        }
        const finalSec = Math.max(1, recElapsedRef.current);
        setImportDurationSec(finalSec);
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        setImportFileName(
          `网页录音_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(
            now.getHours()
          )}${pad(now.getMinutes())}.${ext}`
        );
        cleanupRecorderResources();
        setRecState('stopped');
        setRecBars(Array(14).fill(18));
      };

      recorder.start(500);
      recElapsedRef.current = 0;
      setRecElapsedSec(0);
      setRecState('recording');
      startRecLevelLoop();
      if (recTimerRef.current) window.clearInterval(recTimerRef.current);
      recTimerRef.current = window.setInterval(() => {
        if (recRecorderRef.current?.state !== 'recording') return;
        recElapsedRef.current += 1;
        setRecElapsedSec(recElapsedRef.current);
      }, 1000);
    } catch (err) {
      cleanupRecorderResources();
      const isDenied =
        err instanceof DOMException &&
        (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
      setRecError(
        isDenied
          ? '麦克风权限被拒绝。请在浏览器地址栏允许访问麦克风后重试，或点击下方「前往 AI 会议记录」。'
          : '未检测到可用麦克风设备，请检查设备连接后重试。'
      );
    }
  };

  const handleTogglePauseModalRecording = () => {
    const rec = recRecorderRef.current;
    if (!rec) return;
    if (rec.state === 'recording') {
      rec.pause();
      setRecState('paused');
      setRecBars(Array(14).fill(16));
      if (recRafRef.current) {
        cancelAnimationFrame(recRafRef.current);
        recRafRef.current = null;
      }
    } else if (rec.state === 'paused') {
      rec.resume();
      setRecState('recording');
      startRecLevelLoop();
    }
  };

  const handleStopModalRecording = () => {
    const rec = recRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      cleanupRecorderResources();
      setRecState('idle');
    }
  };

  const handleOpenImport = (type: 'local' | 'link' | 'recording') => {
    resetModalRecording();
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
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      setImportFileName(
        `网页录音_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(
          now.getHours()
        )}${pad(now.getMinutes())}.webm`
      );
      setImportDurationSec(60);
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
    handleCloseImportModal();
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

  return (
    <div className="min-h-screen flex flex-col relative bg-[#F7F9FC]">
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
        <main className="flex-1 flex flex-col min-w-0">
          {/* Clean Top Bar */}
          <div className="px-6 pt-5 pb-2 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              {selectedFolder?.id !== 'folder-all' ? (
                <div className="flex items-center gap-1.5 text-xs text-slate-400 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedFolderId('folder-all')}
                    className="hover:text-[#2563EB] transition-colors"
                  >
                    全部文件
                  </button>
                  <span>/</span>
                  <span className="text-slate-600 font-medium truncate max-w-[200px]">
                    {selectedFolder?.name}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 min-w-0">
                  <h1 className="text-[22px] font-bold text-slate-900 tracking-tight truncate">
                    全部文件
                  </h1>
                  <span className="text-xs text-slate-400 tabular-nums shrink-0">
                    · {t.platform.totalFilesPrefix} {filteredItems.length + filteredMeetingOnlyNotes.length} 条记录
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="relative" ref={importMenuRef}>
                <button
                  type="button"
                  onClick={() => setShowImportMenu((v) => !v)}
                  className="h-9 px-3.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5 text-slate-400" />
                  <span>导入文件</span>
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
                      导入本地文件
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
                      链接导入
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
            </div>
          </div>

          <div
            className={`flex-1 flex flex-col gap-5 w-full ${
              selectedFolder?.id !== 'folder-all'
                ? 'max-w-4xl mx-auto px-6 py-6'
                : 'px-6 pt-3 pb-6'
            }`}
          >
          {/* Subfolder Hero Header + Scoped Ask VAMX Box (Centered Granola Canvas) */}
          {selectedFolder && selectedFolder.id !== 'folder-all' && (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/90 shadow-2xs flex items-center justify-center text-slate-600 shrink-0">
                    <FolderIcon icon={selectedFolder.icon} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2.5 flex-wrap">
                      <h1 className="text-2xl font-bold text-slate-900 tracking-tight truncate">
                        {selectedFolder.name}
                      </h1>
                      <span className="text-xs text-slate-400 tabular-nums shrink-0">
                        {filteredItems.length + filteredMeetingOnlyNotes.length} 条记录
                      </span>
                    </div>
                    {editingFolderDesc ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          onUpdateFolder?.(selectedFolder.id, {
                            description: folderDescDraft.trim() || undefined,
                          });
                          setEditingFolderDesc(false);
                        }}
                        className="flex items-center gap-2 mt-1.5"
                      >
                        <input
                          type="text"
                          value={folderDescDraft}
                          onChange={(e) => setFolderDescDraft(e.target.value)}
                          placeholder="一句话说明文件夹用途（Ask VAMX 会作为上下文参考）..."
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') setEditingFolderDesc(false);
                          }}
                          className="w-full sm:w-96 h-7 px-2.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#2563EB]"
                        />
                        <button
                          type="submit"
                          className="h-7 px-2.5 rounded-md bg-[#2563EB] text-white text-xs font-medium shrink-0"
                        >
                          保存
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingFolderDesc(false)}
                          className="h-7 px-2 rounded-md border border-slate-200 bg-white text-xs text-slate-600 shrink-0"
                        >
                          取消
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setFolderDescDraft(selectedFolder.description || '');
                          setEditingFolderDesc(true);
                        }}
                        className={`text-xs mt-0.5 text-left transition-colors ${
                          selectedFolder.description
                            ? 'text-slate-500 hover:text-slate-800'
                            : 'text-slate-400 hover:text-[#2563EB]'
                        }`}
                      >
                        {selectedFolder.description || '添加描述...'}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {onAskFolderInVamx && (
                <div className="space-y-2.5">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const q = folderAskInput.trim();
                      if (!q) return;
                      setFolderAskInput('');
                      onAskFolderInVamx(selectedFolder, q);
                    }}
                    className="w-full flex items-center gap-3 bg-white border border-slate-200/90 rounded-2xl px-4 h-12 shadow-xs focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/10 transition-all"
                  >
                    <Sparkles className="w-4 h-4 text-[#2563EB] shrink-0" />
                    <input
                      type="text"
                      value={folderAskInput}
                      onChange={(e) => setFolderAskInput(e.target.value)}
                      placeholder={`向「${selectedFolder.name}」提问任何内容...`}
                      className="flex-1 min-w-0 bg-transparent text-[13px] text-slate-800 placeholder:text-slate-400 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!folderAskInput.trim()}
                      aria-label="发送提问"
                      className="h-7 w-7 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-200 text-white flex items-center justify-center shrink-0 transition-colors"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>

                  {unifiedEntries.length > 0 && (
                    <div className="flex items-center gap-4 flex-wrap px-1">
                      {[
                        {
                          label: '总结该文件夹',
                          prompt: `请总结文件夹「${selectedFolder.name}」中所有记录的核心内容、关键结论与进展变化。`,
                        },
                        {
                          label: '列出待跟进事项',
                          prompt: `请汇总文件夹「${selectedFolder.name}」中所有未完成的待跟进事项，并注明来源与负责人。`,
                        },
                        {
                          label: '提炼关键结论',
                          prompt: `请按时间顺序提炼文件夹「${selectedFolder.name}」中的重要决策与最新确认结论。`,
                        },
                      ].map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => onAskFolderInVamx(selectedFolder, item.prompt)}
                          className="text-xs text-slate-500 hover:text-[#2563EB] transition-colors inline-flex items-center gap-1"
                        >
                          <Sparkles className="w-3 h-3 opacity-60" />
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Search + View Toggle (hidden in empty subfolder for a calm canvas) */}
          {(unifiedEntries.length > 0 || searchQuery.trim().length > 0 || selectedFolder?.id === 'folder-all') && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="搜索文件名称、转写内容、会议纪要..."
                  className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-200/90 rounded-lg focus:outline-none focus:border-[#2563EB]"
                />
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
          )}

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
            <div className="bg-white/90 rounded-2xl border border-dashed border-slate-200 py-14 px-6 text-center space-y-3">
              <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200/80 mx-auto flex items-center justify-center text-slate-400">
                <FolderIcon icon={selectedFolder?.icon} className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="text-sm font-medium text-slate-700">当前文件夹暂无记录</div>
                <div className="text-xs text-slate-400">
                  导入音视频、新建会议记录，或从其他记录的「···」移动到这里后即可直接提问总结
                </div>
              </div>
              <div className="pt-1 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenImport('local')}
                  className="h-8 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  导入文件
                </button>
                {selectedFolder?.id !== 'folder-all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedFolderId('folder-all')}
                    className="h-8 px-3.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 text-xs font-medium transition-colors"
                  >
                    浏览全部文件
                  </button>
                )}
              </div>
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {paginatedEntries.map((entry) => {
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
                  const isPureText = Boolean(note.isPureTextNote || note.source === 'text-note');
                  const srcLabel = getNoteSourceLabel(note);
                  const aiStatus = getNoteAiStatus(note);
                  const activeVer =
                    note.generatedVersions.find((v) => v.id === note.activeVersionId) ||
                    note.generatedVersions[0];
                  const excerpt =
                    activeVer?.summary ||
                    note.manualNotes.replace(/^#+\s*/gm, '').replace(/^[-*]\s*/gm, '').trim() ||
                    note.rawTranscript.slice(0, 2).map((s) => s.sourceText).join(' ') ||
                    '点击查看记录详情与 AI 处理结果。';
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
                        <span>{isPureText ? '—' : formatDurationLabel(note.durationSec || 0)}</span>
                        <span className={aiStatus.colorClass}>{aiStatus.label}</span>
                      </div>
                    </div>
                  );
                }

                const item = entry.item;
                const isLinked = Boolean(linkedNoteIds?.[item.id] || item.linkedNoteId);
                const srcLabel = getMediaSourceLabel(item, isLinked);
                const aiStatus = getMediaAiStatus(item);
                return (
                  <div
                    key={entryKey}
                    onClick={() => {
                      if(unifiedMode && onOpenInAiNotes) { onOpenInAiNotes(item); return; }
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
                      <span className={aiStatus.colorClass}>{aiStatus.label}</span>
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
                    <th className="py-2.5 px-3 font-medium">AI 状态</th>
                    <th className="py-2.5 px-3 font-medium">时间</th>
                    <th className="py-2.5 px-4 font-medium text-right w-32">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedEntries.map((entry, entryIdx) => {
                    const currentGroup = getDateGroupLabel(entry.sortKey);
                    const prevGroup =
                      entryIdx > 0 ? getDateGroupLabel(paginatedEntries[entryIdx - 1].sortKey) : null;
                    const showGroupHeader = entryIdx === 0 || currentGroup !== prevGroup;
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

                    const groupHeaderRow = showGroupHeader ? (
                      <tr className="bg-slate-50/70">
                        <td
                          colSpan={7}
                          className="py-1.5 px-4 text-[11px] font-semibold text-slate-500 tracking-wide"
                        >
                          {currentGroup}
                        </td>
                      </tr>
                    ) : null;

                    if (entry.kind === 'meeting') {
                      const note = entry.note;
                      const isPureText = Boolean(note.isPureTextNote || note.source === 'text-note');
                      const srcLabel = getNoteSourceLabel(note);
                      const aiStatus = getNoteAiStatus(note);
                      return (
                        <React.Fragment key={entryKey}>
                        {groupHeaderRow}
                        <tr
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
                            {isPureText ? '—' : formatDurationLabel(note.durationSec || 0)}
                          </td>
                          <td className={`py-3 px-3 whitespace-nowrap text-[11px] ${aiStatus.colorClass}`}>
                            {aiStatus.label}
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
                                查看详情
                              </button>
                              {renderRowMoreMenu}
                            </div>
                          </td>
                        </tr>
                        </React.Fragment>
                      );
                    }

                    const item = entry.item;
                    const isLinked = Boolean(linkedNoteIds?.[item.id] || item.linkedNoteId);
                    const sourceLabel = getMediaSourceLabel(item, isLinked);
                    const aiStatus = getMediaAiStatus(item);
                    return (
                      <React.Fragment key={entryKey}>
                      {groupHeaderRow}
                      <tr
                        onClick={() => {
                          if (renamingId === item.id) return;
                          if(unifiedMode && onOpenInAiNotes) { onOpenInAiNotes(item); return; }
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
                        <td className={`py-3 px-3 whitespace-nowrap text-[11px] ${aiStatus.colorClass}`}>
                          {aiStatus.label}
                        </td>
                        <td className="py-3 px-3 text-slate-400 tabular-nums whitespace-nowrap font-mono text-[11px]">
                          {item.createdAt}
                        </td>
                        <td
                          className="py-3 px-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                if(unifiedMode && onOpenInAiNotes) { onOpenInAiNotes(item); return; }
                      setActiveDetailId(item.id);
                                setDetailTab('transcript');
                              }}
                              className="text-[11px] font-medium text-[#2563EB] hover:underline"
                            >
                              查看详情
                            </button>
                            {renderRowMoreMenu}
                          </div>
                        </td>
                      </tr>
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {totalEntries > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 text-xs text-slate-500">
              <div className="flex items-center gap-3 tabular-nums">
                <span>
                  共 {totalEntries} 条，当前第 {pageStartIndex + 1}–
                  {Math.min(pageStartIndex + pageSize, totalEntries)} 条
                </span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  aria-label="每页显示条数"
                  className="h-7 px-2 text-xs bg-white border border-slate-200 rounded-md text-slate-600 focus:outline-none focus:border-[#2563EB]"
                >
                  <option value={10}>10 条/页</option>
                  <option value={20}>20 条/页</option>
                  <option value={50}>50 条/页</option>
                </select>
              </div>

              <div className="flex items-center gap-1 self-end sm:self-auto">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="h-7 px-2.5 rounded-md bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  上一页
                </button>

                {paginationItems.map((item, idx) =>
                  item === 'ellipsis' ? (
                    <span key={`el-${idx}`} className="px-1.5 text-slate-400">
                      …
                    </span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setCurrentPage(item)}
                      className={`h-7 min-w-[28px] px-2 rounded-md border text-xs tabular-nums transition-colors ${
                        item === safePage
                          ? 'bg-[#2563EB] border-[#2563EB] text-white font-semibold'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}

                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="h-7 px-2.5 rounded-md bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors"
                >
                  下一页
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
          </div>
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
                {importModalType === 'recording'
                  ? '录音导入（实时麦克风录音并转录）'
                  : t.platform.modalImportTitle}
              </h2>
              <button
                type="button"
                onClick={handleCloseImportModal}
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

              {importModalType === 'recording' && (
                <div className="space-y-3">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            recState === 'recording'
                              ? 'bg-rose-500 animate-pulse'
                              : recState === 'paused'
                              ? 'bg-amber-500'
                              : recState === 'stopped'
                              ? 'bg-emerald-500'
                              : 'bg-slate-300'
                          }`}
                        />
                        <span>
                          {recState === 'recording'
                            ? '正在录音...'
                            : recState === 'paused'
                            ? '录音已暂停'
                            : recState === 'stopped'
                            ? '录音已完成，可试听后导入'
                            : '点击开始麦克风录音'}
                        </span>
                      </div>
                      <span className="text-xs font-mono font-semibold text-slate-900 tabular-nums">
                        {formatDurationLabel(recElapsedSec)}
                      </span>
                    </div>

                    {(recState === 'recording' || recState === 'paused') && (
                      <div className="h-8 flex items-center justify-center gap-1">
                        {recBars.map((h, idx) => (
                          <span
                            key={idx}
                            className={`w-1 rounded-full transition-all duration-100 ${
                              recState === 'recording' ? 'bg-[#2563EB]' : 'bg-slate-300'
                            }`}
                            style={{ height: `${Math.max(16, h)}%` }}
                          />
                        ))}
                      </div>
                    )}

                    {recState === 'stopped' && recAudioUrl && (
                      <audio controls src={recAudioUrl} className="w-full h-9" />
                    )}

                    {recError && (
                      <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-700 leading-relaxed flex items-start gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                        <span>{recError}</span>
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      {recState === 'idle' && (
                        <button
                          type="button"
                          onClick={() => void handleStartModalRecording()}
                          className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Mic className="w-3.5 h-3.5" />
                          开始录音
                        </button>
                      )}

                      {(recState === 'recording' || recState === 'paused') && (
                        <>
                          <button
                            type="button"
                            onClick={handleTogglePauseModalRecording}
                            className="h-9 px-3.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                          >
                            {recState === 'recording' ? (
                              <>
                                <Pause className="w-3.5 h-3.5" />
                                暂停
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5" />
                                继续
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={handleStopModalRecording}
                            className="h-9 px-3.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Square className="w-3 h-3 fill-current" />
                            停止录音
                          </button>
                        </>
                      )}

                      {recState === 'stopped' && (
                        <button
                          type="button"
                          onClick={() => {
                            resetModalRecording();
                            void handleStartModalRecording();
                          }}
                          className="h-8 px-3 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          重新录音
                        </button>
                      )}
                    </div>
                  </div>

                  {onStartAiRecordingInFolder && (
                    <div className="p-3 rounded-xl bg-[#EEF4FF] border border-blue-200/80 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-[#1E3A8A] flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                          <span className="truncate">需要边录边转写与 AI 问答？</span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5 truncate">
                          归档至「{folderNameMap[importFolderId] || '会议记录'}」
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const fid = importFolderId;
                          handleCloseImportModal();
                          onStartAiRecordingInFolder(fid);
                        }}
                        className="h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-medium shrink-0 inline-flex items-center gap-1 transition-colors"
                      >
                        <Mic className="w-3 h-3 text-white" />
                        会议记录
                      </button>
                    </div>
                  )}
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
                      handleCloseImportModal();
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
                  onClick={handleCloseImportModal}
                  className="h-9 px-4 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg"
                >
                  {t.platform.modalCancel}
                </button>
                <button
                  type="submit"
                  disabled={
                    isInsufficient ||
                    (importModalType === 'recording' &&
                      (recState === 'recording' || recState === 'paused'))
                  }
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
