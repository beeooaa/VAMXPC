import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  AlertTriangle,
  AlignCenter,
  AlignLeft,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bold,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileAudio,
  FileText,
  Folder,
  Italic,
  LayoutGrid,
  Link2,
  List,
  ListOrdered,
  MessageSquare,
  Mic,
  MoreHorizontal,
  Redo2,
  RefreshCw,
  RotateCw,
  Search,
  Send,
  Share2,
  Sparkles,
  Star,
  Strikethrough,
  Trash2,
  Undo2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { INITIAL_MEETING_TEMPLATES } from '../data/meetingNotesSpec';
import { MeetingNoteRecord, MeetingTemplateItem } from '../types/meetingNotes';
import { MediaFolder, MediaTranscriptItem } from '../types/vamx';
import { isBlankMeetingRecord } from '../utils/meetingDraft';
import { FolderIcon } from './FolderIcon';
import {
  PlatformGlyph,
  detectMediaPlatform,
} from './MediaDetailWorkspace';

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
  activeRecordingNoteId?: string | null;
  templates?: MeetingTemplateItem[];
  onCreateCustomTemplate?: (tpl: MeetingTemplateItem) => void;
  onUpdateCustomTemplate?: (tpl: MeetingTemplateItem) => void;
  onDeleteCustomTemplate?: (templateId: string) => void;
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
    sourceType: 'local' | 'link' | 'recording' | 'comment';
    sourceUrl?: string;
    sampleText?: string;
    comments?: MediaTranscriptItem['comments'];
    linkOptions?: MediaTranscriptItem['linkOptions'];
  }) => { ok: boolean; error?: string };
  onGoToPricing: () => void;
  embedded?: boolean;
}

function isAbnormalDuration(sec: number): boolean {
  return !Number.isFinite(sec) || sec <= 0 || sec > 12 * 3600;
}

function formatDurationLabel(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '时长异常';
  const safe = Math.floor(sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    if (m === 0 && s === 0) return `${h}时`;
    if (s === 0) return `${h}时${m}分`;
    return `${h}时${m}分${s}秒`;
  }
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

function formatDisplayTitle(item: MediaTranscriptItem): { title: string; rawFileHint?: string } {
  if (item.title && item.title.trim()) {
    return { title: item.title.trim() };
  }
  const name = item.fileName.trim();
  const compactMatch = name.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?\.[a-z0-9]+$/i);
  if (compactMatch) {
    const [, , mo, d, h, mi] = compactMatch;
    return { title: `录音 · ${Number(mo)}月${Number(d)}日 ${h}:${mi}`, rawFileHint: name };
  }
  const sepMatch = name.match(/^(\d{4})[-_](\d{2})[-_](\d{2})[ T_](\d{2})[-_:](\d{2})(?:[-_:](\d{2}))?\.[a-z0-9]+$/i);
  if (sepMatch) {
    const [, , mo, d, h, mi] = sepMatch;
    return { title: `录音 · ${Number(mo)}月${Number(d)}日 ${h}:${mi}`, rawFileHint: name };
  }
  return { title: name };
}

type SourceFilterKey =
  | 'all'
  | 'meeting'
  | 'text-note'
  | 'local'
  | 'link'
  | 'comment'
  | 'shared-with-me'
  | 'starred'
  | 'shared-by-me';
type StatusFilterKey =
  | 'all'
  | 'recording'
  | 'paused'
  | 'transcribing'
  | 'transcribed'
  | 'minutes-ready'
  | 'saved'
  | 'pending';

const PRIMARY_SOURCE_FILTER_KEYS: SourceFilterKey[] = [
  'all',
  'meeting',
  'text-note',
  'local',
  'link',
  'comment',
];
const RELATION_SOURCE_FILTER_KEYS: SourceFilterKey[] = [
  'shared-with-me',
  'starred',
  'shared-by-me',
];
const SOURCE_FILTER_LABELS: Record<SourceFilterKey, string> = {
  all: '全部来源',
  meeting: '会议记录',
  'text-note': '文字笔记',
  local: '本地导入',
  link: '链接导入',
  comment: '下载评论',
  'shared-with-me': '他人授权',
  starred: '我的收藏',
  'shared-by-me': '我分享的',
};

function renderSourceFilterIcon(key: SourceFilterKey) {
  switch (key) {
    case 'meeting':
      return <Mic className="w-3.5 h-3.5" />;
    case 'text-note':
      return <FileText className="w-3.5 h-3.5" />;
    case 'local':
      return <Upload className="w-3.5 h-3.5" />;
    case 'link':
      return <Link2 className="w-3.5 h-3.5" />;
    case 'comment':
      return <MessageSquare className="w-3.5 h-3.5" />;
    case 'shared-with-me':
      return <Users className="w-3.5 h-3.5" />;
    case 'starred':
      return <Star className="w-3.5 h-3.5" />;
    case 'shared-by-me':
      return <Share2 className="w-3.5 h-3.5" />;
    default:
      return <LayoutGrid className="w-3.5 h-3.5" />;
  }
}

const STATUS_FILTER_KEYS: StatusFilterKey[] = [
  'all',
  'recording',
  'paused',
  'transcribing',
  'transcribed',
  'minutes-ready',
  'saved',
  'pending',
];
const STATUS_FILTER_LABELS: Record<StatusFilterKey, string> = {
  all: '全部状态',
  recording: '录音中',
  paused: '已暂停',
  transcribing: '转写中',
  transcribed: '已转写',
  'minutes-ready': '已生成纪要',
  saved: '已保存',
  pending: '待转写',
};

const STATUS_FILTER_DOTS: Record<StatusFilterKey, string> = {
  all: 'bg-slate-300',
  recording: 'bg-emerald-500',
  paused: 'bg-amber-400',
  transcribing: 'bg-[#2563EB]',
  transcribed: 'bg-emerald-500',
  'minutes-ready': 'bg-violet-500',
  saved: 'bg-slate-400',
  pending: 'bg-slate-300',
};

function formatListTimestamp(raw?: string): string {
  if (!raw) return '—';
  const trimmed = raw.trim();
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2})(?::\d{2})?/);
  if (match) return match[1].replace('T', ' ');
  return trimmed;
}

type SmartLinkPlatform = 'youtube' | 'bilibili' | 'douyin' | 'facebook' | 'twitter' | 'generic';

interface SmartLinkInfo {
  isValid: boolean;
  normalizedUrl: string;
  platform: SmartLinkPlatform;
  platformLabel: string;
  videoId?: string;
  suggestedFileName: string;
  suggestedTitle: string;
}

function extractSmartLinkInfo(rawUrl: string): SmartLinkInfo {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      isValid: false,
      normalizedUrl: '',
      platform: 'generic',
      platformLabel: '',
      suggestedFileName: '',
      suggestedTitle: '',
    };
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate) && /^[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const u = new URL(candidate);
    if (!u.hostname.includes('.')) {
      throw new Error('invalid hostname');
    }
    const platform = detectMediaPlatform({ sourceUrl: candidate, fileName: '', title: '' });
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    let videoId: string | undefined;
    let platformLabel = host;
    let suggestedTitle = '';
    let suggestedFileName = '';

    if (platform === 'youtube') {
      platformLabel = 'YouTube';
      if (host.includes('youtu.be')) {
        videoId = u.pathname.replace(/^\/+/, '').split('/')[0] || undefined;
      } else if (/^\/(shorts|live|embed)\//i.test(u.pathname)) {
        videoId = u.pathname.split('/')[2] || undefined;
      } else {
        videoId = u.searchParams.get('v') || undefined;
      }
      suggestedTitle = videoId ? `YouTube 视频 ${videoId}` : 'YouTube 视频导入';
      suggestedFileName = videoId ? `YouTube_${videoId}.mp4` : 'YouTube音视频导入.mp4';
    } else if (platform === 'bilibili') {
      platformLabel = 'B站';
      const bvMatch = u.pathname.match(/\/(BV[a-zA-Z0-9]+)/);
      videoId = bvMatch?.[1];
      suggestedTitle = videoId ? `B站视频 ${videoId}` : 'B站视频导入';
      suggestedFileName = videoId ? `B站_${videoId}.mp4` : 'B站视频导入.mp4';
    } else if (platform === 'douyin') {
      platformLabel = host.includes('tiktok') ? 'TikTok' : '抖音';
      suggestedTitle = `${platformLabel}视频导入`;
      suggestedFileName = `${platformLabel}_导入.mp4`;
    } else if (platform === 'twitter') {
      platformLabel = 'X (Twitter)';
      const statusMatch = u.pathname.match(/\/status\/(\d+)/);
      videoId = statusMatch?.[1];
      suggestedTitle = videoId ? `X 帖子 ${videoId}` : 'X 音视频导入';
      suggestedFileName = videoId ? `X_${videoId}.mp4` : 'X音视频导入.mp4';
    } else if (platform === 'facebook') {
      platformLabel = 'Facebook';
      suggestedTitle = 'Facebook 视频导入';
      suggestedFileName = 'Facebook_导入.mp4';
    } else {
      suggestedTitle = `${host} 音视频`;
      suggestedFileName = `${host.replace(/[^a-z0-9.-]/gi, '_')}.mp4`;
    }

    return {
      isValid: true,
      normalizedUrl: candidate,
      platform,
      platformLabel,
      videoId,
      suggestedFileName,
      suggestedTitle,
    };
  } catch {
    return {
      isValid: false,
      normalizedUrl: trimmed,
      platform: 'generic',
      platformLabel: '',
      suggestedFileName: '',
      suggestedTitle: '',
    };
  }
}

function getMediaSourceCategory(
  item: MediaTranscriptItem,
  isLinked: boolean
): Exclude<SourceFilterKey, 'all'> {
  if (item.sourceType === 'comment') return 'comment';
  if (item.sourceType === 'link') return 'link';
  if (item.sourceType === 'recording' && isLinked) return 'meeting';
  return 'local';
}

function getNoteSourceCategory(note: MeetingNoteRecord): Exclude<SourceFilterKey, 'all'> {
  if (note.isPureTextNote || note.source === 'text-note') return 'text-note';
  if (note.source === 'media-import') return 'local';
  return 'meeting';
}

function getMediaSourceLabel(item: MediaTranscriptItem, isLinked: boolean): string {
  if (item.sourceType === 'comment') return '下载评论';
  if (item.sourceType === 'link') return '链接导入';
  if (item.sourceType === 'recording') return isLinked ? 'PC记录' : '录音导入';
  return '本地导入';
}

function getMediaAiStatus(item: MediaTranscriptItem): {
  key: Exclude<StatusFilterKey, 'all'>;
  label: string;
  colorClass: string;
  dotClass: string;
} {
  if (item.status === '转录中') {
    return { key: 'transcribing', label: '转写中', colorClass: 'text-amber-600', dotClass: 'bg-amber-500 animate-pulse' };
  }
  if (item.enhancedMarkdown || item.polishedArticle) {
    return { key: 'minutes-ready', label: '已生成纪要', colorClass: 'text-[#2563EB] font-medium', dotClass: 'bg-[#2563EB]' };
  }
  if (item.fullTranscript && item.fullTranscript.trim().length > 0) {
    return { key: 'transcribed', label: '已转写', colorClass: 'text-emerald-700', dotClass: 'bg-emerald-500' };
  }
  return { key: 'pending', label: '待转写', colorClass: 'text-slate-400', dotClass: 'bg-slate-300' };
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
    case 'media-import':
      return '本地导入';
    case 'text-note':
      return '文字笔记';
    default:
      return 'PC记录';
  }
}

function getNoteAiStatus(note: MeetingNoteRecord): {
  key: Exclude<StatusFilterKey, 'all'>;
  label: string;
  colorClass: string;
  dotClass: string;
} {
  if (note.recordingState === 'recording') {
    return { key: 'recording', label: '录音中', colorClass: 'text-emerald-700 font-medium', dotClass: 'bg-emerald-500 animate-pulse' };
  }
  if (note.recordingState === 'paused') {
    return { key: 'paused', label: '已暂停', colorClass: 'text-amber-700 font-medium', dotClass: 'bg-amber-500' };
  }
  if (note.isPureTextNote || note.source === 'text-note') {
    return { key: 'saved', label: '已保存', colorClass: 'text-slate-500', dotClass: 'bg-slate-400' };
  }
  if (note.generatedVersions.length > 0) {
    return { key: 'minutes-ready', label: '已生成纪要', colorClass: 'text-[#2563EB] font-medium', dotClass: 'bg-[#2563EB]' };
  }
  if (note.rawTranscript.length > 0) {
    return { key: 'transcribed', label: '已转写', colorClass: 'text-emerald-700', dotClass: 'bg-emerald-500' };
  }
  return { key: 'pending', label: '待转写', colorClass: 'text-slate-400', dotClass: 'bg-slate-300' };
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
  onUpdateCustomTemplate,
  onDeleteCustomTemplate,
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
  onOpenMeetingNote,
  onAskInVamx,
  onAskFolderInVamx,
  onStartAiRecordingInFolder,
  onTranscribeImport,
  onGoToPricing,
  embedded = false,
}) => {
  const { t } = useI18n();
  const [internalFolderId, setInternalFolderId] = useState<string>('folder-all');
  const selectedFolderId = controlledFolderId ?? internalFolderId;
  const setSelectedFolderId = (fid: string) => {
    setInternalFolderId(fid);
    onSelectFolderId?.(fid);
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<SourceFilterKey>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('all');
  const [sortField, setSortField] = useState<'time' | 'duration'>('time');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [folderAskInput, setFolderAskInput] = useState('');
  const [editingFolderDesc, setEditingFolderDesc] = useState(false);
  const [folderDescDraft, setFolderDescDraft] = useState('');

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renamingValue, setRenamingValue] = useState('');

  const [importModalType, setImportModalType] = useState<'local' | 'link' | 'comment' | null>(null);
  const [importFileName, setImportFileName] = useState('跨国项目周例会录音.mp3');
  const [importUrl, setImportUrl] = useState('');
  const [importDurationSec, setImportDurationSec] = useState<number>(325);
  const [importFolderId, setImportFolderId] = useState<string>('folder-all');
  const [importLinkLang, setImportLinkLang] = useState<string>('auto');
  const [importDiarize, setImportDiarize] = useState<boolean>(true);
  const [importDownloadComments, setImportDownloadComments] = useState<boolean>(false);
  const [importDownloadAudio, setImportDownloadAudio] = useState<boolean>(true);
  const [importError, setImportError] = useState<string | null>(null);
  const [quickLinkUrl, setQuickLinkUrl] = useState('');
  const [quickLinkError, setQuickLinkError] = useState<string | null>(null);
  const [clipboardFeedback, setClipboardFeedback] = useState<string | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [batchFolderTarget, setBatchFolderTarget] = useState<string>('');
  const [openRowMenuKey, setOpenRowMenuKey] = useState<string | null>(null);
  const [showMoveSubmenu, setShowMoveSubmenu] = useState(false);
  const [showFolderAskPopover, setShowFolderAskPopover] = useState(false);
  const [openFilterMenu, setOpenFilterMenu] = useState<'source' | 'status' | null>(null);
  const [rowMenuAnchor, setRowMenuAnchor] = useState<{
    top: number;
    bottom: number;
    right: number;
    openUp: boolean;
  } | null>(null);
  const tableScrollRef = useRef<HTMLDivElement | null>(null);
  const folderAskPopoverRef = useRef<HTMLDivElement | null>(null);
  const filterBarRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const selectAllCheckboxRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (folderAskPopoverRef.current && !folderAskPopoverRef.current.contains(target)) {
        setShowFolderAskPopover(false);
      }
      if (filterBarRef.current && !filterBarRef.current.contains(target)) {
        setOpenFilterMenu(null);
      }
      if (!target.closest('[data-row-menu]')) {
        setOpenRowMenuKey(null);
        setShowMoveSubmenu(false);
        setRowMenuAnchor(null);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenFilterMenu(null);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, []);

  useEffect(() => {
    if (!openRowMenuKey || !rowMenuAnchor) return;
    const closeMenu = () => {
      setOpenRowMenuKey(null);
      setShowMoveSubmenu(false);
      setRowMenuAnchor(null);
    };
    const scrollEl = tableScrollRef.current;
    scrollEl?.addEventListener('scroll', closeMenu, { passive: true });
    window.addEventListener('resize', closeMenu);
    return () => {
      scrollEl?.removeEventListener('scroll', closeMenu);
      window.removeEventListener('resize', closeMenu);
    };
  }, [openRowMenuKey, rowMenuAnchor]);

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
      const target = items.find((it) => it.id === initialSelectedItemId);
      if (target && onOpenInAiNotes) {
        onOpenInAiNotes(target);
      } else {
        setActiveDetailId(initialSelectedItemId);
        setDetailTab('transcript');
      }
      onConsumeInitialItem?.();
    }
  }, [initialSelectedItemId, items, onOpenInAiNotes, onConsumeInitialItem]);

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
      if (isBlankMeetingRecord(n)) return false;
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
      if (it.folderId && it.folderId !== 'folder-all') {
        map[it.folderId] = (map[it.folderId] || 0) + 1;
      }
    });
    unifiedMeetingOnlyNotes.forEach((n) => {
      if (n.folderId && n.folderId !== 'folder-all') {
        map[n.folderId] = (map[n.folderId] || 0) + 1;
      }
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

  const folderAndSearchItems = useMemo(() => {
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

  const folderAndSearchNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedMeetingOnlyNotes.filter((n) => {
      if (selectedFolderId !== 'folder-all' && n.folderId !== selectedFolderId) return false;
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
  }, [unifiedMeetingOnlyNotes, selectedFolderId, searchQuery]);

  const noteById = useMemo(() => {
    const map = new Map<string, MeetingNoteRecord>();
    meetingNotes.forEach((n) => map.set(n.id, n));
    return map;
  }, [meetingNotes]);

  const matchesNoteSource = (n: MeetingNoteRecord, key: SourceFilterKey): boolean => {
    if (key === 'all') return true;
    if (key === 'shared-with-me') return Boolean(n.sharedWithMe);
    if (key === 'starred') return Boolean(n.starred);
    if (key === 'shared-by-me') {
      return Boolean(n.sharedMembers.length > 0 || (n.shareUrl && !n.shareRevoked));
    }
    return getNoteSourceCategory(n) === key;
  };

  const matchesMediaSource = (
    it: MediaTranscriptItem,
    key: SourceFilterKey
  ): boolean => {
    if (key === 'all') return true;
    const linkedId = linkedNoteIds?.[it.id] || it.linkedNoteId;
    const linkedNote = linkedId ? noteById.get(linkedId) : undefined;
    if (key === 'shared-with-me') return Boolean(linkedNote?.sharedWithMe);
    if (key === 'starred') return Boolean(linkedNote?.starred);
    if (key === 'shared-by-me') {
      return Boolean(
        linkedNote &&
          (linkedNote.sharedMembers.length > 0 ||
            (linkedNote.shareUrl && !linkedNote.shareRevoked))
      );
    }
    return getMediaSourceCategory(it, Boolean(linkedId)) === key;
  };

  const sourceCounts = useMemo(() => {
    const counts: Record<SourceFilterKey, number> = {
      all: 0,
      meeting: 0,
      'text-note': 0,
      local: 0,
      link: 0,
      comment: 0,
      'shared-with-me': 0,
      starred: 0,
      'shared-by-me': 0,
    };
    const allKeys: SourceFilterKey[] = [
      ...PRIMARY_SOURCE_FILTER_KEYS,
      ...RELATION_SOURCE_FILTER_KEYS,
    ];
    folderAndSearchItems.forEach((it) => {
      if (statusFilter !== 'all' && getMediaAiStatus(it).key !== statusFilter) return;
      allKeys.forEach((key) => {
        if (matchesMediaSource(it, key)) counts[key] += 1;
      });
    });
    folderAndSearchNotes.forEach((n) => {
      if (statusFilter !== 'all' && getNoteAiStatus(n).key !== statusFilter) return;
      allKeys.forEach((key) => {
        if (matchesNoteSource(n, key)) counts[key] += 1;
      });
    });
    return counts;
  }, [folderAndSearchItems, folderAndSearchNotes, linkedNoteIds, noteById, statusFilter]);

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilterKey, number> = {
      all: 0,
      recording: 0,
      paused: 0,
      transcribing: 0,
      transcribed: 0,
      'minutes-ready': 0,
      saved: 0,
      pending: 0,
    };
    folderAndSearchItems.forEach((it) => {
      if (!matchesMediaSource(it, sourceFilter)) return;
      const st = getMediaAiStatus(it).key;
      counts[st] += 1;
      counts.all += 1;
    });
    folderAndSearchNotes.forEach((n) => {
      if (!matchesNoteSource(n, sourceFilter)) return;
      const st = getNoteAiStatus(n).key;
      counts[st] += 1;
      counts.all += 1;
    });
    return counts;
  }, [folderAndSearchItems, folderAndSearchNotes, linkedNoteIds, noteById, sourceFilter]);

  const filteredItems = useMemo(() => {
    return folderAndSearchItems.filter((it) => {
      if (!matchesMediaSource(it, sourceFilter)) return false;
      if (statusFilter !== 'all' && getMediaAiStatus(it).key !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [folderAndSearchItems, linkedNoteIds, noteById, sourceFilter, statusFilter]);

  const filteredMeetingOnlyNotes = useMemo(() => {
    return folderAndSearchNotes.filter((n) => {
      if (!matchesNoteSource(n, sourceFilter)) return false;
      if (statusFilter !== 'all' && getNoteAiStatus(n).key !== statusFilter) return false;
      return true;
    });
  }, [folderAndSearchNotes, sourceFilter, statusFilter]);

  // Unify both media files and meeting-only notes into one consistent list
  type UnifiedEntry =
    | {
        kind: 'media';
        id: string;
        sortKey: string;
        durationSortVal: number | null;
        item: MediaTranscriptItem;
      }
    | {
        kind: 'meeting';
        id: string;
        sortKey: string;
        durationSortVal: number | null;
        note: MeetingNoteRecord;
      };

  const unifiedEntries = useMemo<UnifiedEntry[]>(() => {
    const mediaEntries: UnifiedEntry[] = filteredItems.map((item) => ({
      kind: 'media',
      id: item.id,
      sortKey: item.createdAt || '',
      durationSortVal: item.sourceType === 'comment' ? null : (item.durationSec ?? 0),
      item,
    }));
    const noteEntries: UnifiedEntry[] = filteredMeetingOnlyNotes.map((note) => {
      const isPureText = Boolean(note.isPureTextNote || note.source === 'text-note');
      return {
        kind: 'meeting',
        id: note.id,
        sortKey: note.createdAt || '',
        durationSortVal: isPureText ? null : (note.durationSec || 60),
        note,
      };
    });
    return [...noteEntries, ...mediaEntries].sort((a, b) => {
      if (sortField === 'duration') {
        const aNull = a.durationSortVal === null;
        const bNull = b.durationSortVal === null;
        if (aNull && bNull) return b.sortKey.localeCompare(a.sortKey);
        if (aNull) return 1;
        if (bNull) return -1;
        const diff = (a.durationSortVal as number) - (b.durationSortVal as number);
        if (diff !== 0) return sortDir === 'asc' ? diff : -diff;
        return b.sortKey.localeCompare(a.sortKey);
      }
      const cmp = a.sortKey.localeCompare(b.sortKey);
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filteredItems, filteredMeetingOnlyNotes, sortField, sortDir]);

  const totalEntries = unifiedEntries.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStartIndex = (safePage - 1) * pageSize;
  const paginatedEntries = useMemo(
    () => unifiedEntries.slice(pageStartIndex, pageStartIndex + pageSize),
    [unifiedEntries, pageStartIndex, pageSize]
  );

  const pageEntryKeys = useMemo(
    () =>
      paginatedEntries.map((entry) =>
        entry.kind === 'meeting' ? `note:${entry.note.id}` : `media:${entry.item.id}`
      ),
    [paginatedEntries]
  );
  const allPageSelected =
    pageEntryKeys.length > 0 && pageEntryKeys.every((k) => selectedKeys.includes(k));
  const somePageSelected = pageEntryKeys.some((k) => selectedKeys.includes(k));

  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = somePageSelected && !allPageSelected;
    }
  }, [somePageSelected, allPageSelected]);

  const handleToggleSelectAllPage = () => {
    if (pageEntryKeys.length === 0) return;
    if (allPageSelected) {
      setSelectedKeys((prev) => prev.filter((k) => !pageEntryKeys.includes(k)));
    } else {
      setSelectedKeys((prev) => {
        const set = new Set(prev);
        pageEntryKeys.forEach((k) => set.add(k));
        return Array.from(set);
      });
    }
  };

  const handleToggleSort = (field: 'time' | 'duration') => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedFolderId, searchQuery, sourceFilter, statusFilter, sortField, sortDir, pageSize]);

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

  const handleCloseImportModal = () => {
    setImportModalType(null);
  };

  const handleOpenImport = (
    type: 'local' | 'link' | 'comment',
    prefillUrl?: string
  ) => {
    setImportError(null);
    setClipboardFeedback(null);
    setImportModalType(type);
    setImportFolderId(selectedFolderId || 'folder-all');
    if (type === 'local') {
      setImportFileName('');
      setImportUrl('');
      setImportDiarize(false);
      setImportLinkLang('auto');
      setImportDurationSec(325);
    } else if (type === 'link') {
      const nextUrl = prefillUrl?.trim() || '';
      setImportFileName('');
      setImportUrl(nextUrl);
      setImportDiarize(true);
      setImportDownloadComments(false);
      setImportDownloadAudio(true);
      setImportLinkLang('auto');
      setImportDurationSec(600);
    } else {
      setImportFileName('');
      setImportUrl(prefillUrl?.trim() || '');
      setImportDiarize(false);
      setImportDownloadComments(true);
      setImportDownloadAudio(false);
      setImportLinkLang('auto');
      setImportDurationSec(600);
    }
  };

  const quickLinkInfo = useMemo(() => extractSmartLinkInfo(quickLinkUrl), [quickLinkUrl]);
  const modalLinkInfo = useMemo(() => extractSmartLinkInfo(importUrl), [importUrl]);

  const handleQuickLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickLinkUrl.trim();
    if (!trimmed) {
      setQuickLinkError(null);
      handleOpenImport('link');
      return;
    }
    const info = extractSmartLinkInfo(trimmed);
    if (!info.isValid) {
      setQuickLinkError('请输入有效的公开链接地址（如 https://www.youtube.com/watch?v=...）');
      return;
    }
    setQuickLinkError(null);
    handleOpenImport('link', info.normalizedUrl);
    setQuickLinkUrl('');
  };

  const handlePasteToTarget = (setter: (val: string) => void, onSuccess?: () => void) => {
    if (!navigator.clipboard?.readText) return;
    navigator.clipboard
      .readText()
      .then((txt) => {
        const clean = txt.trim();
        if (clean) {
          setter(clean);
          onSuccess?.();
        }
      })
      .catch(() => {});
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
    const cleanUrl = importUrl.trim();
    const isLinkFlow = importModalType === 'link' || importModalType === 'comment';
    if (isLinkFlow) {
      if (!cleanUrl) {
        setImportError(
          importModalType === 'comment'
            ? '请输入 YouTube 平台音视频链接地址'
            : '请输入音视频链接地址'
        );
        return;
      }
      const parsed = extractSmartLinkInfo(cleanUrl);
      if (!parsed.isValid) {
        setImportError('链接格式不正确，请粘贴完整的 http(s):// 公开页面地址');
        return;
      }
      if (importModalType === 'comment' && parsed.platform !== 'youtube') {
        setImportError('评论分析目前仅支持 YouTube 公开视频链接，请切换到「视频/音频转写」或输入 YouTube 链接');
        return;
      }
    }

    const parsedLink = isLinkFlow ? extractSmartLinkInfo(cleanUrl) : null;
    const rawCustomTitle = importFileName.trim();
    const finalName = isLinkFlow
      ? rawCustomTitle
        ? /\.[a-z0-9]{2,5}$/i.test(rawCustomTitle)
          ? rawCustomTitle
          : `${rawCustomTitle}.${importModalType === 'comment' ? 'json' : 'mp4'}`
        : parsedLink?.suggestedFileName ||
          (importModalType === 'comment' ? 'YouTube音视频导入.json' : '在线音视频链接.mp4')
      : rawCustomTitle || '新导入音频.mp3';

    const res = onTranscribeImport({
      folderId: importFolderId,
      fileName: finalName,
      durationSec: Math.max(1, importDurationSec),
      sourceType: importModalType || 'local',
      sourceUrl: isLinkFlow ? parsedLink?.normalizedUrl || cleanUrl : undefined,
      linkOptions: isLinkFlow
        ? {
            targetLang: importLinkLang,
            diarize: importDiarize,
            downloadComments:
              importModalType === 'comment'
                ? importDownloadComments
                : parsedLink?.platform === 'youtube'
                ? importDownloadComments
                : false,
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
    <div
      className={`${
        embedded
          ? 'h-full overflow-hidden'
          : 'min-h-screen md:min-h-0 md:h-screen md:overflow-hidden'
      } flex flex-col relative bg-[#F7F9FC]`}
    >
      {/* Unified Grid/List Overview — clicking any file opens the single unified MeetingDetailView */}
      {true && (
        /* Overview Grid / List Mode */
        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Clean Top Bar */}
          <div className="px-6 pt-5 pb-2 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              {selectedFolder && selectedFolder.id !== 'folder-all' ? (
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedFolderId('folder-all')}
                    title="返回全部文件"
                    aria-label="返回全部文件"
                    className="w-7 h-7 -ml-1 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-[#2563EB] hover:bg-slate-100 transition-colors shrink-0"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <h1 className="text-[22px] font-bold text-slate-900 tracking-tight truncate">
                    {selectedFolder.name}
                  </h1>
                  <span className="text-xs text-slate-400 tabular-nums shrink-0">
                    · {(() => {
                      const shown = filteredItems.length + filteredMeetingOnlyNotes.length;
                      const total = folderCounts[selectedFolder.id] ?? shown;
                      const isFilteredNow = Boolean(
                        searchQuery.trim() || sourceFilter !== 'all' || statusFilter !== 'all'
                      );
                      return isFilteredNow && total !== shown
                        ? `${shown} / ${total} 条记录`
                        : `${shown} 条记录`;
                    })()}
                  </span>
                  {editingFolderDesc ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        onUpdateFolder?.(selectedFolder.id, {
                          description: folderDescDraft.trim() || undefined,
                        });
                        setEditingFolderDesc(false);
                      }}
                      className="hidden sm:flex items-center gap-1.5 ml-1"
                    >
                      <input
                        type="text"
                        value={folderDescDraft}
                        onChange={(e) => setFolderDescDraft(e.target.value)}
                        placeholder="一句话说明文件夹用途..."
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setEditingFolderDesc(false);
                        }}
                        className="w-60 h-7 px-2.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#2563EB]"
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
                      title={selectedFolder.description ? `${selectedFolder.description}（点击编辑描述）` : '点击添加文件夹描述'}
                      className={`hidden lg:inline text-xs truncate max-w-[300px] transition-colors ${
                        selectedFolder.description
                          ? 'text-slate-400 hover:text-slate-600'
                          : 'text-slate-300 hover:text-[#2563EB]'
                      }`}
                    >
                      · {selectedFolder.description || '添加描述'}
                    </button>
                  )}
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
              <button
                type="button"
                onClick={() => handleOpenImport('link')}
                title="导入 YouTube / B站 / 抖音 / X 公开链接"
                className="h-9 px-3.5 rounded-lg bg-[#EEF4FF] hover:bg-blue-100/90 border border-blue-200/80 text-xs font-semibold text-[#2563EB] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-2xs"
              >
                <Link2 className="w-3.5 h-3.5 shrink-0" />
                <span>链接导入</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenImport('local')}
                title="上传音视频文件，自动转写总结"
                className="h-9 px-3.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 hover:text-[#2563EB] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-2xs"
              >
                <Upload className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>导入文件</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex flex-col gap-3 w-full px-6 pt-3 pb-5">

          {/* Quick Paste Link Bar for YouTube / B站 / 抖音 / X */}
          {selectedKeys.length === 0 && (
            <div className="space-y-1 shrink-0">
              <form
                onSubmit={handleQuickLinkSubmit}
                className={`h-10 px-2.5 rounded-xl bg-white border flex items-center gap-2 transition-all shadow-[0_1px_2px_rgba(15,23,42,0.03)] ${
                  quickLinkError
                    ? 'border-rose-300 ring-2 ring-rose-500/10'
                    : 'border-slate-200/90 focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/10'
                }`}
              >
                <span className="shrink-0 flex items-center justify-center w-6 h-6">
                  {quickLinkUrl.trim() && quickLinkInfo.isValid && quickLinkInfo.platform !== 'generic' ? (
                    <PlatformGlyph platform={quickLinkInfo.platform} />
                  ) : (
                    <Link2 className="w-3.5 h-3.5 text-[#2563EB]" />
                  )}
                </span>
                <input
                  type="text"
                  value={quickLinkUrl}
                  onChange={(e) => {
                    setQuickLinkUrl(e.target.value);
                    if (quickLinkError) setQuickLinkError(null);
                  }}
                  placeholder="粘贴 YouTube、B站、抖音、X 或播客链接，回车一键导入转写与摘要..."
                  aria-label="快速粘贴音视频链接"
                  className="flex-1 min-w-0 h-full bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
                />
                {quickLinkUrl.trim() ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {quickLinkInfo.isValid && (
                      <span className="hidden sm:inline text-[11px] font-medium text-emerald-700 whitespace-nowrap">
                        已识别 {quickLinkInfo.platformLabel}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setQuickLinkUrl('');
                        setQuickLinkError(null);
                      }}
                      aria-label="清空链接"
                      className="w-6 h-6 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    {quickLinkInfo.platform === 'youtube' && quickLinkInfo.isValid && (
                      <button
                        type="button"
                        onClick={() => {
                          handleOpenImport('comment', quickLinkInfo.normalizedUrl);
                          setQuickLinkUrl('');
                        }}
                        className="hidden md:inline-flex h-7 px-2.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-[11px] font-medium items-center gap-1 whitespace-nowrap transition-colors"
                      >
                        <MessageSquare className="w-3 h-3" />
                        <span>提取评论</span>
                      </button>
                    )}
                    <button
                      type="submit"
                      className="h-7 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold whitespace-nowrap transition-colors"
                    >
                      解析导入
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="hidden md:inline-flex items-center gap-1 pr-1 opacity-75">
                      <PlatformGlyph platform="youtube" />
                      <PlatformGlyph platform="bilibili" />
                      <PlatformGlyph platform="douyin" />
                      <PlatformGlyph platform="twitter" />
                    </span>
                    <button
                      type="button"
                      onClick={() => handlePasteToTarget(setQuickLinkUrl)}
                      className="h-7 px-2.5 rounded-lg bg-slate-50 hover:bg-[#EEF4FF] text-slate-600 hover:text-[#2563EB] text-[11px] font-medium whitespace-nowrap transition-colors"
                    >
                      粘贴链接
                    </button>
                  </div>
                )}
              </form>
              {quickLinkError && (
                <p className="text-[11px] text-rose-600 pl-2">{quickLinkError}</p>
              )}
            </div>
          )}

          {/* Search/Filter Toolbar — swaps in-place with Batch Action Bar when items are selected so the table never shifts */}
          {(unifiedEntries.length > 0 || searchQuery.trim().length > 0 || sourceFilter !== 'all' || statusFilter !== 'all' || selectedFolder?.id === 'folder-all') && (
            selectedKeys.length > 0 ? (
              <div className="min-h-9 sm:h-9 px-3 py-1.5 sm:py-0 rounded-lg bg-[#F0F5FF] border border-blue-200/80 shadow-[0_1px_2px_rgba(37,99,235,0.06)] flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 text-xs shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="inline-flex items-center gap-1.5 font-medium text-slate-700 whitespace-nowrap">
                    <span>已选择</span>
                    <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-md bg-[#2563EB] text-white text-[11px] font-semibold tabular-nums leading-none">
                      {selectedKeys.length}
                    </span>
                    <span>项记录</span>
                  </div>
                  {!allPageSelected && paginatedEntries.length > 0 && (
                    <>
                      <span className="h-3.5 w-px bg-blue-200/90 shrink-0" />
                      <button
                        type="button"
                        onClick={handleToggleSelectAllPage}
                        className="text-[#2563EB] hover:text-[#1D4ED8] font-medium whitespace-nowrap transition-colors"
                      >
                        全选本页 ({paginatedEntries.length})
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="relative">
                    <Folder className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      value={batchFolderTarget}
                      onChange={(e) => {
                        const val = e.target.value;
                        setBatchFolderTarget(val);
                        if (val) handleBatchMove(val);
                      }}
                      aria-label="移动到文件夹"
                      className="appearance-none h-7 pl-8 pr-7 rounded-md bg-white border border-slate-200/90 hover:border-blue-300 text-xs font-medium text-slate-700 focus:outline-none focus:border-[#2563EB] cursor-pointer transition-colors"
                    >
                      <option value="">移动到文件夹</option>
                      {folders
                        .filter((f) => f.id !== 'folder-all')
                        .map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  <button
                    type="button"
                    onClick={handleBatchDelete}
                    className="h-7 px-2.5 rounded-md bg-white border border-slate-200/90 hover:border-rose-200 hover:bg-rose-50 text-rose-600 font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>移入回收站</span>
                  </button>
                  <span className="h-3.5 w-px bg-blue-200/90 shrink-0" />
                  <button
                    type="button"
                    onClick={() => setSelectedKeys([])}
                    className="h-7 px-2 rounded-md text-slate-500 hover:text-slate-900 hover:bg-white/80 inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>取消</span>
                  </button>
                </div>
              </div>
            ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0">
              <div className="flex items-center gap-2 flex-1 min-w-0 flex-wrap sm:flex-nowrap">
                <div className="relative flex-1 min-w-[200px] max-w-md">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜索文件名称、转写内容、会议纪要..."
                    className="w-full h-9 pl-8 pr-8 text-xs bg-white border border-slate-200/90 rounded-lg focus:outline-none focus:border-[#2563EB] transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="清空搜索"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div ref={filterBarRef} className="flex items-center gap-2 shrink-0">
                  {/* Custom Source Filter Dropdown */}
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenFilterMenu((prev) => (prev === 'source' ? null : 'source'))
                      }
                      aria-label="筛选来源"
                      aria-haspopup="listbox"
                      aria-expanded={openFilterMenu === 'source'}
                      className={`h-9 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap border transition-all ${
                        openFilterMenu === 'source'
                          ? 'bg-white border-[#2563EB] text-slate-900 ring-2 ring-[#2563EB]/12'
                          : sourceFilter !== 'all'
                          ? 'bg-[#EEF4FF] border-blue-200/90 text-[#1D4ED8] hover:bg-blue-100/70'
                          : 'bg-white border-slate-200/90 text-slate-700 hover:border-slate-300 hover:bg-slate-50/70'
                      }`}
                    >
                      <span
                        className={`shrink-0 ${
                          sourceFilter === 'starred'
                            ? 'text-amber-500'
                            : sourceFilter !== 'all'
                            ? 'text-[#2563EB]'
                            : 'text-slate-400'
                        }`}
                      >
                        {renderSourceFilterIcon(sourceFilter)}
                      </span>
                      <span>{SOURCE_FILTER_LABELS[sourceFilter]}</span>
                      <span
                        className={`text-[11px] font-mono tabular-nums ${
                          sourceFilter !== 'all' ? 'text-[#2563EB]/75' : 'text-slate-400'
                        }`}
                      >
                        {sourceCounts[sourceFilter]}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 ml-0.5 transition-transform duration-150 ${
                          openFilterMenu === 'source' ? 'rotate-180 text-[#2563EB]' : 'text-slate-400'
                        }`}
                      />
                    </button>

                    {openFilterMenu === 'source' && (
                      <div
                        role="listbox"
                        aria-label="按来源筛选"
                        className="absolute left-0 top-10.5 min-w-[208px] rounded-xl bg-white border border-slate-200/90 shadow-[0_14px_38px_-10px_rgba(15,23,42,0.16),0_2px_8px_rgba(15,23,42,0.05)] p-1.5 z-40"
                      >
                        <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-medium text-slate-400">
                          按来源筛选
                        </div>
                        {PRIMARY_SOURCE_FILTER_KEYS.map((key) => {
                          const count = sourceCounts[key];
                          const isSelected = sourceFilter === key;
                          const isMuted = key !== 'all' && count === 0 && !isSelected;
                          return (
                            <button
                              key={key}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setSourceFilter(key);
                                setOpenFilterMenu(null);
                              }}
                              className={`w-full px-2.5 py-2 rounded-lg text-left text-[12.5px] flex items-center justify-between gap-3 transition-colors ${
                                isSelected
                                  ? 'bg-[#EEF4FF] text-[#1D4ED8] font-medium'
                                  : isMuted
                                  ? 'text-slate-400 hover:bg-slate-50 hover:text-slate-600'
                                  : 'text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <span className={isSelected ? 'text-[#2563EB]' : 'text-slate-400'}>
                                  {renderSourceFilterIcon(key)}
                                </span>
                                <span className="truncate">{SOURCE_FILTER_LABELS[key]}</span>
                              </span>
                              <span className="flex items-center gap-1.5 shrink-0">
                                <span
                                  className={`text-[11px] font-mono tabular-nums ${
                                    isSelected ? 'text-[#2563EB]/80' : 'text-slate-400'
                                  }`}
                                >
                                  {count}
                                </span>
                                <Check
                                  className={`w-3.5 h-3.5 text-[#2563EB] ${
                                    isSelected ? 'opacity-100' : 'opacity-0'
                                  }`}
                                />
                              </span>
                            </button>
                          );
                        })}

                        <div className="my-1.5 border-t border-slate-100" />

                        <div className="px-2.5 pt-0.5 pb-1.5 text-[11px] font-medium text-slate-400">
                          权限与收藏
                        </div>
                        {RELATION_SOURCE_FILTER_KEYS.map((key) => {
                          const count = sourceCounts[key];
                          const isSelected = sourceFilter === key;
                          const isMuted = count === 0 && !isSelected;
                          return (
                            <button
                              key={key}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setSourceFilter(key);
                                setOpenFilterMenu(null);
                              }}
                              className={`w-full px-2.5 py-2 rounded-lg text-left text-[12.5px] flex items-center justify-between gap-3 transition-colors ${
                                isSelected
                                  ? 'bg-[#EEF4FF] text-[#1D4ED8] font-medium'
                                  : isMuted
                                  ? 'text-slate-400 hover:bg-slate-50 hover:text-slate-600'
                                  : 'text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <span
                                  className={
                                    key === 'starred' && !isMuted
                                      ? 'text-amber-500'
                                      : isSelected
                                      ? 'text-[#2563EB]'
                                      : 'text-slate-400'
                                  }
                                >
                                  {renderSourceFilterIcon(key)}
                                </span>
                                <span className="truncate">{SOURCE_FILTER_LABELS[key]}</span>
                              </span>
                              <span className="flex items-center gap-1.5 shrink-0">
                                <span
                                  className={`text-[11px] font-mono tabular-nums ${
                                    isSelected ? 'text-[#2563EB]/80' : 'text-slate-400'
                                  }`}
                                >
                                  {count}
                                </span>
                                <Check
                                  className={`w-3.5 h-3.5 text-[#2563EB] ${
                                    isSelected ? 'opacity-100' : 'opacity-0'
                                  }`}
                                />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Custom Status Filter Dropdown */}
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenFilterMenu((prev) => (prev === 'status' ? null : 'status'))
                      }
                      aria-label="筛选状态"
                      aria-haspopup="listbox"
                      aria-expanded={openFilterMenu === 'status'}
                      className={`h-9 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap border transition-all ${
                        openFilterMenu === 'status'
                          ? 'bg-white border-[#2563EB] text-slate-900 ring-2 ring-[#2563EB]/12'
                          : statusFilter !== 'all'
                          ? 'bg-[#EEF4FF] border-blue-200/90 text-[#1D4ED8] hover:bg-blue-100/70'
                          : 'bg-white border-slate-200/90 text-slate-700 hover:border-slate-300 hover:bg-slate-50/70'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_FILTER_DOTS[statusFilter]}`}
                      />
                      <span>{STATUS_FILTER_LABELS[statusFilter]}</span>
                      <span
                        className={`text-[11px] font-mono tabular-nums ${
                          statusFilter !== 'all' ? 'text-[#2563EB]/75' : 'text-slate-400'
                        }`}
                      >
                        {statusCounts[statusFilter]}
                      </span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 ml-0.5 transition-transform duration-150 ${
                          openFilterMenu === 'status' ? 'rotate-180 text-[#2563EB]' : 'text-slate-400'
                        }`}
                      />
                    </button>

                    {openFilterMenu === 'status' && (
                      <div
                        role="listbox"
                        aria-label="按状态筛选"
                        className="absolute left-0 top-10.5 min-w-[196px] rounded-xl bg-white border border-slate-200/90 shadow-[0_14px_38px_-10px_rgba(15,23,42,0.16),0_2px_8px_rgba(15,23,42,0.05)] p-1.5 z-40"
                      >
                        <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-medium text-slate-400">
                          按状态筛选
                        </div>
                        {STATUS_FILTER_KEYS.map((key) => {
                          const count = statusCounts[key];
                          const isSelected = statusFilter === key;
                          const isMuted = key !== 'all' && count === 0 && !isSelected;
                          return (
                            <button
                              key={key}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setStatusFilter(key);
                                setOpenFilterMenu(null);
                              }}
                              className={`w-full px-2.5 py-2 rounded-lg text-left text-[12.5px] flex items-center justify-between gap-3 transition-colors ${
                                isSelected
                                  ? 'bg-[#EEF4FF] text-[#1D4ED8] font-medium'
                                  : isMuted
                                  ? 'text-slate-400 hover:bg-slate-50 hover:text-slate-600'
                                  : 'text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    isMuted ? 'bg-slate-200' : STATUS_FILTER_DOTS[key]
                                  }`}
                                />
                                <span className="truncate">{STATUS_FILTER_LABELS[key]}</span>
                              </span>
                              <span className="flex items-center gap-1.5 shrink-0">
                                <span
                                  className={`text-[11px] font-mono tabular-nums ${
                                    isSelected ? 'text-[#2563EB]/80' : 'text-slate-400'
                                  }`}
                                >
                                  {count}
                                </span>
                                <Check
                                  className={`w-3.5 h-3.5 text-[#2563EB] ${
                                    isSelected ? 'opacity-100' : 'opacity-0'
                                  }`}
                                />
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {(searchQuery.trim() || sourceFilter !== 'all' || statusFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSourceFilter('all');
                        setStatusFilter('all');
                        setOpenFilterMenu(null);
                      }}
                      className="h-9 px-2.5 rounded-lg text-xs font-medium text-slate-500 hover:text-[#2563EB] hover:bg-[#EEF4FF]/70 transition-colors whitespace-nowrap shrink-0"
                    >
                      重置
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                {onAskFolderInVamx && selectedFolder && unifiedEntries.length > 0 && (
                  selectedFolder.id === 'folder-all' ? (
                    <button
                      type="button"
                      onClick={() =>
                        onAskFolderInVamx(
                          selectedFolder,
                          '请跨全部文件汇总近期会议中所有未完成的待跟进事项、负责人和截止时间。'
                        )
                      }
                      className="h-9 px-3 rounded-lg bg-white hover:bg-[#EEF4FF] border border-slate-200/90 hover:border-blue-200 text-xs font-medium text-slate-600 hover:text-[#2563EB] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span className="hidden md:inline">汇总待跟进事项</span>
                    </button>
                  ) : (
                    <div className="relative" ref={folderAskPopoverRef}>
                      <button
                        type="button"
                        onClick={() => setShowFolderAskPopover((v) => !v)}
                        className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          showFolderAskPopover
                            ? 'bg-[#EEF4FF] border-blue-200 text-[#2563EB]'
                            : 'bg-white hover:bg-[#EEF4FF] border-slate-200/90 hover:border-blue-200 text-slate-600 hover:text-[#2563EB]'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span className="hidden md:inline">提问该文件夹</span>
                      </button>
                      {showFolderAskPopover && (
                        <div className="absolute right-0 top-11 w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl bg-white border border-slate-200/90 shadow-[0_16px_44px_-12px_rgba(15,23,42,0.2)] p-3 z-40 space-y-2.5">
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const q = folderAskInput.trim();
                              if (!q) return;
                              setFolderAskInput('');
                              setShowFolderAskPopover(false);
                              onAskFolderInVamx(selectedFolder, q);
                            }}
                            className="flex items-center gap-2 pl-3 pr-1.5 h-10 rounded-xl bg-slate-50 border border-slate-200/80 focus-within:bg-white focus-within:border-[#2563EB]/70 transition-colors"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                            <input
                              type="text"
                              value={folderAskInput}
                              onChange={(e) => setFolderAskInput(e.target.value)}
                              placeholder={`向「${selectedFolder.name}」提问...`}
                              autoFocus
                              className="flex-1 min-w-0 bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
                            />
                            <button
                              type="submit"
                              disabled={!folderAskInput.trim()}
                              aria-label="发送提问"
                              className="h-7 w-7 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-200 disabled:text-slate-400 text-white flex items-center justify-center shrink-0 transition-colors"
                            >
                              <Send className="w-3 h-3" />
                            </button>
                          </form>
                          <div className="flex flex-col gap-1">
                            <span className="px-2 text-[10.5px] font-medium text-slate-400">快捷提问</span>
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
                                onClick={() => {
                                  setShowFolderAskPopover(false);
                                  onAskFolderInVamx(selectedFolder, item.prompt);
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs text-slate-700 hover:bg-[#EEF4FF] hover:text-[#2563EB] transition-colors inline-flex items-center gap-2"
                              >
                                <Sparkles className="w-3 h-3 text-[#2563EB]/70 shrink-0" />
                                <span>{item.label}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                )}
                <button
                  type="button"
                  onClick={() => {
                    setIsRefreshing(true);
                    window.setTimeout(() => setIsRefreshing(false), 550);
                  }}
                  title="刷新列表"
                  aria-label="刷新列表"
                  className="w-9 h-9 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/90 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-[#2563EB]' : ''}`} />
                </button>
                <div className="h-9 inline-flex items-center p-0.5 bg-slate-100/90 border border-slate-200/60 rounded-lg shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`w-8 h-full inline-flex items-center justify-center rounded-md transition-all ${
                      viewMode === 'grid' ? 'bg-white text-[#2563EB] shadow-2xs' : 'text-slate-400 hover:text-slate-700'
                    }`}
                    aria-label="Grid view"
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={`w-8 h-full inline-flex items-center justify-center rounded-md transition-all ${
                      viewMode === 'list' ? 'bg-white text-[#2563EB] shadow-2xs' : 'text-slate-400 hover:text-slate-700'
                    }`}
                    aria-label="List view"
                  >
                    <List className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
            )
          )}

          {/* Single Unified Grid or List View with Granola-Style ··· Menu */}
          {unifiedEntries.length === 0 ? (() => {
            const isFiltered = Boolean(searchQuery.trim() || sourceFilter !== 'all' || statusFilter !== 'all');
            const activeConditions = [
              sourceFilter !== 'all' ? SOURCE_FILTER_LABELS[sourceFilter] : null,
              statusFilter !== 'all' ? STATUS_FILTER_LABELS[statusFilter] : null,
            ].filter(Boolean) as string[];
            const activeFolderTotal =
              selectedFolder?.id === 'folder-all'
                ? visibleItems.length + unifiedMeetingOnlyNotes.length
                : folderCounts[selectedFolder?.id || ''] || 0;

            return (
              <div className="bg-white rounded-xl border border-slate-200/80 py-14 px-6 text-center space-y-3">
                <div className="w-11 h-11 rounded-xl bg-slate-50 border border-slate-200/70 mx-auto flex items-center justify-center text-slate-400">
                  {isFiltered ? (
                    <Search className="w-5 h-5" />
                  ) : (
                    <FolderIcon icon={selectedFolder?.icon} className="w-5 h-5" />
                  )}
                </div>
                {isFiltered ? (
                  <>
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-slate-800">
                        未找到匹配的记录
                      </div>
                      <div className="text-xs text-slate-500">
                        {searchQuery.trim() && activeConditions.length > 0
                          ? `在「${activeConditions.join(' · ')}」下没有符合「${searchQuery.trim()}」的记录`
                          : searchQuery.trim()
                          ? `没有符合「${searchQuery.trim()}」的记录`
                          : `当前「${activeConditions.join(' · ')}」筛选下暂无记录`}
                        {activeFolderTotal > 0 ? `（该文件夹内共有 ${activeFolderTotal} 条其他记录）` : ''}
                      </div>
                    </div>
                    <div className="pt-1.5 flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSourceFilter('all');
                          setStatusFilter('all');
                        }}
                        className="h-8 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                      >
                        重置筛选条件
                      </button>
                      {selectedFolder?.id !== 'folder-all' && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFolderId('folder-all');
                          }}
                          className="h-8 px-3.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-600 text-xs font-medium transition-colors"
                        >
                          在全部文件中查看
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-1">
                      <div className="text-sm font-semibold text-slate-800">当前文件夹暂无记录</div>
                      <div className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                        导入音视频、新建会议记录，或从其他记录的「···」移动到这里后即可直接整理与提问。
                      </div>
                    </div>
                    <div className="pt-1.5 flex items-center justify-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleOpenImport('link')}
                        className="h-8 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        链接导入
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenImport('local')}
                        className="h-8 px-4 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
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
                  </>
                )}
              </div>
            );
          })() : viewMode === 'grid' ? (
            <div
              ref={tableScrollRef}
              className="flex-1 min-h-[260px] overflow-y-auto projection-scroll pr-1 pb-1"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 content-start">
              {paginatedEntries.map((entry) => {
                const entryKey = entry.kind === 'meeting' ? `note:${entry.note.id}` : `media:${entry.item.id}`;
                const isSelected = selectedKeys.includes(entryKey);
                const isMenuOpen = openRowMenuKey === entryKey;
                const currentFolderId = entry.kind === 'meeting' ? entry.note.folderId : entry.item.folderId;

                const renderActionMenu = (
                  <div className="relative" data-row-menu onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={(e) => {
                        if (isMenuOpen) {
                          setOpenRowMenuKey(null);
                          setRowMenuAnchor(null);
                          setShowMoveSubmenu(false);
                          return;
                        }
                        const rect = e.currentTarget.getBoundingClientRect();
                        const openUp =
                          window.innerHeight - rect.bottom < 320 && rect.top > 320;
                        setRowMenuAnchor({
                          top: rect.bottom + 6,
                          bottom: window.innerHeight - rect.top + 6,
                          right: Math.max(12, window.innerWidth - rect.right),
                          openUp,
                        });
                        setOpenRowMenuKey(entryKey);
                        setShowMoveSubmenu(false);
                      }}
                      title="更多操作"
                      className={`w-6 h-6 rounded-lg flex items-center justify-center transition-all ${
                        isMenuOpen
                          ? 'opacity-100 bg-slate-100 text-slate-800'
                          : 'opacity-0 group-hover:opacity-100 text-slate-400 hover:text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <MoreHorizontal className="w-3.5 h-3.5" />
                    </button>
                    {isMenuOpen &&
                      rowMenuAnchor &&
                      typeof document !== 'undefined' &&
                      createPortal(
                        <div
                          data-row-menu
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            position: 'fixed',
                            right: rowMenuAnchor.right,
                            ...(rowMenuAnchor.openUp
                              ? { bottom: rowMenuAnchor.bottom }
                              : { top: rowMenuAnchor.top }),
                          }}
                          className="w-48 rounded-xl bg-white border border-slate-200/90 shadow-[0_12px_36px_rgba(15,23,42,0.12)] p-1.5 z-50 text-[12.5px]"
                        >
                          <div className="px-2.5 pt-1 pb-1.5 text-[10.5px] font-medium text-slate-400">
                            移动到文件夹
                          </div>
                          <div className="max-h-44 overflow-y-auto projection-scroll space-y-0.5">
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
                                    setRowMenuAnchor(null);
                                  }}
                                  className={`w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors ${
                                    currentFolderId === f.id
                                      ? 'bg-[#EEF4FF] text-[#1D4ED8] font-medium'
                                      : 'text-slate-700 hover:bg-slate-100/80'
                                  }`}
                                >
                                  <span className="truncate">{f.name}</span>
                                  {currentFolderId === f.id && (
                                    <Check className="w-3.5 h-3.5 shrink-0 text-[#2563EB]" />
                                  )}
                                </button>
                              ))}
                          </div>
                          <div className="my-1.5 border-t border-slate-100" />
                          <div className="space-y-0.5">
                            {entry.kind === 'media' && onOpenInAiNotes && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenRowMenuKey(null);
                                  setRowMenuAnchor(null);
                                  onOpenInAiNotes(entry.item);
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg text-left text-slate-700 hover:bg-slate-100/80 flex items-center gap-2 transition-colors"
                              >
                                <FileText className="w-3.5 h-3.5 text-slate-400" />
                                打开详情
                              </button>
                            )}
                            {entry.kind === 'media' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenRowMenuKey(null);
                                  setRowMenuAnchor(null);
                                  setViewMode('list');
                                  setRenamingId(entry.item.id);
                                  setRenamingValue(entry.item.title || entry.item.fileName);
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg text-left text-slate-700 hover:bg-slate-100/80 flex items-center gap-2 transition-colors"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-slate-400" />
                                重命名
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setOpenRowMenuKey(null);
                                setRowMenuAnchor(null);
                                if (entry.kind === 'meeting') {
                                  onDeleteMeetingNote?.(entry.note.id);
                                } else {
                                  onDeleteMediaItem?.(entry.item.id);
                                }
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              {entry.kind === 'meeting' ? '移入回收站' : '删除'}
                            </button>
                          </div>
                        </div>,
                        document.body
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
                        isMenuOpen ? 'z-30' : ''
                      } ${
                        isSelected
                          ? 'border-[#2563EB] ring-1 ring-[#2563EB]/20'
                          : isMenuOpen
                          ? 'border-blue-300/90 shadow-sm'
                          : 'border-slate-200/80 hover:border-blue-300/90 hover:shadow-sm'
                      }`}
                    >
                      <div className="space-y-1.5 min-h-0 flex-1 flex flex-col">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 shrink-0">
                          <div className="min-w-0 flex items-center gap-1.5 overflow-hidden">
                            <span className="shrink-0 whitespace-nowrap font-medium text-slate-500">
                              {srcLabel}
                            </span>
                            {selectedFolder?.id === 'folder-all' ? (
                              <>
                                <span className="text-slate-300 shrink-0">·</span>
                                <span className="truncate min-w-0">
                                  {note.folderId === 'folder-all'
                                    ? '未归类'
                                    : folderNameMap[note.folderId] || '未归类'}
                                </span>
                              </>
                            ) : (
                              <>
                                <span className="text-slate-300 shrink-0">·</span>
                                <span className="tabular-nums shrink-0 whitespace-nowrap">
                                  {note.timeLabel}
                                </span>
                              </>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelectKey(entryKey)}
                              onClick={(e) => e.stopPropagation()}
                              aria-label={`选择 ${note.title}`}
                              className={`w-3.5 h-3.5 rounded border-slate-300 text-[#2563EB] cursor-pointer transition-opacity ${
                                isSelected || isMenuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                              }`}
                            />
                            {renderActionMenu}
                          </div>
                        </div>
                        <div className="space-y-1.5 min-h-0 flex-1 overflow-hidden">
                          <h3 className="text-[13.5px] font-semibold text-slate-900 group-hover:text-[#2563EB] transition-colors line-clamp-2 leading-snug">
                            {note.title}
                          </h3>
                          <p className="text-xs text-slate-500 leading-relaxed line-clamp-3 pt-0.5">
                            {excerpt}
                          </p>
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 tabular-nums shrink-0 gap-2">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            !isPureText && isAbnormalDuration(note.durationSec || 60) ? 'text-amber-600' : ''
                          }`}
                          title={
                            !isPureText && isAbnormalDuration(note.durationSec || 60)
                              ? '时长可能异常，请确认原音频'
                              : undefined
                          }
                        >
                          {!isPureText && isAbnormalDuration(note.durationSec || 60) && (
                            <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />
                          )}
                          {isPureText ? '—' : formatDurationLabel(note.durationSec || 60)}
                        </span>
                        <span className={`inline-flex items-center gap-1.5 ${aiStatus.colorClass}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${aiStatus.dotClass}`} />
                          {aiStatus.label}
                        </span>
                      </div>
                    </div>
                  );
                }

                const item = entry.item;
                const isLinked = Boolean(linkedNoteIds?.[item.id] || item.linkedNoteId);
                const srcLabel = getMediaSourceLabel(item, isLinked);
                const aiStatus = getMediaAiStatus(item);
                const platform = detectMediaPlatform(item);
                const displayMeta = formatDisplayTitle(item);
                const isCommentItem = item.sourceType === 'comment';
                const abnormal = !isCommentItem && isAbnormalDuration(item.durationSec);
                const commentCount = item.comments?.length || 0;
                return (
                  <div
                    key={entryKey}
                    onClick={() => {
                      if (onOpenInAiNotes) {
                        onOpenInAiNotes(item);
                      } else {
                        setActiveDetailId(item.id);
                        setDetailTab('transcript');
                      }
                    }}
                    className={`relative text-left bg-white rounded-xl border p-4 flex flex-col justify-between gap-3 transition-shadow duration-150 h-[216px] cursor-pointer group ${
                      isMenuOpen ? 'z-30' : ''
                    } ${
                      isSelected
                        ? 'border-[#2563EB] ring-1 ring-[#2563EB]/20'
                        : isMenuOpen
                        ? 'border-blue-300/90 shadow-sm'
                        : 'border-slate-200/80 hover:border-blue-300/90 hover:shadow-sm'
                    }`}
                  >
                    <div className="space-y-1.5 min-h-0 flex-1 flex flex-col">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 shrink-0">
                        <div className="min-w-0 flex items-center gap-1.5 overflow-hidden">
                          {(item.sourceType === 'link' || item.sourceType === 'comment') ? (
                            <PlatformGlyph platform={platform} />
                          ) : item.sourceType === 'recording' ? (
                            <Mic className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          ) : (
                            <FileAudio className="w-3.5 h-3.5 text-amber-500/80 shrink-0" />
                          )}
                          <span className="shrink-0 whitespace-nowrap font-medium text-slate-500">
                            {srcLabel}
                          </span>
                          {selectedFolder?.id === 'folder-all' ? (
                            <>
                              <span className="text-slate-300 shrink-0">·</span>
                              <span className="truncate min-w-0">
                                {item.folderId === 'folder-all'
                                  ? '未归类'
                                  : folderNameMap[item.folderId] || '未归类'}
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="text-slate-300 shrink-0">·</span>
                              <span className="tabular-nums shrink-0 whitespace-nowrap">
                                {item.createdAt.slice(5, 16)}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectKey(entryKey)}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`选择 ${displayMeta.title}`}
                            className={`w-3.5 h-3.5 rounded border-slate-300 text-[#2563EB] cursor-pointer transition-opacity ${
                              isSelected || isMenuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                            }`}
                          />
                          {renderActionMenu}
                        </div>
                      </div>
                      <div className="space-y-1.5 min-h-0 flex-1 overflow-hidden">
                        <h3 className="text-[13.5px] font-semibold text-slate-900 group-hover:text-[#2563EB] transition-colors line-clamp-2 leading-snug">
                          {displayMeta.title}
                        </h3>
                        <p className="text-xs text-slate-500 leading-relaxed line-clamp-3 pt-0.5">
                          {item.transcriptExcerpt}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 tabular-nums shrink-0 gap-2">
                      {isCommentItem ? (
                        <span className="inline-flex items-center gap-1 text-slate-500">
                          <MessageSquare className="w-3 h-3 text-slate-400 shrink-0" />
                          {commentCount > 0 ? `${commentCount} 条精选评论` : '评论样本'}
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 ${abnormal ? 'text-amber-600' : ''}`}
                          title={abnormal ? '时长可能异常，请确认原音频' : undefined}
                        >
                          {abnormal && <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />}
                          {formatDurationLabel(item.durationSec)}
                        </span>
                      )}
                      <span className={`inline-flex items-center gap-1.5 shrink-0 ${aiStatus.colorClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${aiStatus.dotClass}`} />
                        {aiStatus.label}
                      </span>
                    </div>
                  </div>
                );
              })}
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-[260px] flex flex-col">
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] max-h-full flex flex-col overflow-hidden">
                <div ref={tableScrollRef} className="flex-1 min-h-0 overflow-auto projection-scroll">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-slate-50 group/thead">
                  <tr className="text-slate-400 bg-slate-50 text-[11px]">
                    <th className="py-3 pl-4 pr-2 w-9 bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(241,245,249)]">
                      <input
                        ref={selectAllCheckboxRef}
                        type="checkbox"
                        checked={allPageSelected}
                        onChange={handleToggleSelectAllPage}
                        aria-label="全选当前页"
                        className={`w-3.5 h-3.5 rounded border-slate-300 text-[#2563EB] cursor-pointer align-middle transition-opacity ${
                          selectedKeys.length > 0
                            ? 'opacity-100'
                            : 'opacity-0 group-hover/thead:opacity-100 focus-visible:opacity-100'
                        }`}
                      />
                    </th>
                    <th className="py-3 px-3 font-medium bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(241,245,249)]">名称</th>
                    <th className="py-3 px-3 font-medium bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(241,245,249)]">来源</th>
                    <th className="py-3 px-3 font-medium bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(241,245,249)]">
                      <button
                        type="button"
                        onClick={() => handleToggleSort('duration')}
                        className={`inline-flex items-center gap-1 transition-colors cursor-pointer ${
                          sortField === 'duration' ? 'text-[#2563EB] font-semibold' : 'hover:text-slate-600'
                        }`}
                      >
                        <span>{t.platform.durationLabel}</span>
                        {sortField === 'duration' ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="w-3 h-3" />
                          ) : (
                            <ArrowDown className="w-3 h-3" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-50" />
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-3 font-medium bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(241,245,249)]">状态</th>
                    <th className="py-3 px-3 font-medium bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(241,245,249)]">
                      <button
                        type="button"
                        onClick={() => handleToggleSort('time')}
                        className={`inline-flex items-center gap-1 transition-colors cursor-pointer ${
                          sortField === 'time' ? 'text-[#2563EB] font-semibold' : 'hover:text-slate-600'
                        }`}
                      >
                        <span>创建时间</span>
                        {sortField === 'time' ? (
                          sortDir === 'asc' ? (
                            <ArrowUp className="w-3 h-3" />
                          ) : (
                            <ArrowDown className="w-3 h-3" />
                          )
                        ) : (
                          <ArrowUpDown className="w-3 h-3 opacity-50" />
                        )}
                      </button>
                    </th>
                    <th className="py-3 px-4 font-medium text-right w-16 bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(241,245,249)]">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedEntries.map((entry) => {
                    const entryKey = entry.kind === 'meeting' ? `note:${entry.note.id}` : `media:${entry.item.id}`;
                    const isSelected = selectedKeys.includes(entryKey);
                    const isMenuOpen = openRowMenuKey === entryKey;
                    const currentFolderId = entry.kind === 'meeting' ? entry.note.folderId : entry.item.folderId;

                    const renderRowMoreMenu = (
                      <div className="relative inline-block" data-row-menu>
                        <button
                          type="button"
                          onClick={(e) => {
                            if (isMenuOpen) {
                              setOpenRowMenuKey(null);
                              setRowMenuAnchor(null);
                              setShowMoveSubmenu(false);
                              return;
                            }
                            const rect = e.currentTarget.getBoundingClientRect();
                            const openUp =
                              window.innerHeight - rect.bottom < 250 && rect.top > 250;
                            setRowMenuAnchor({
                              top: rect.bottom + 6,
                              bottom: window.innerHeight - rect.top + 6,
                              right: Math.max(12, window.innerWidth - rect.right),
                              openUp,
                            });
                            setOpenRowMenuKey(entryKey);
                            setShowMoveSubmenu(false);
                          }}
                          title="更多操作"
                          className={`w-7 h-7 rounded-md inline-flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors ${
                            isMenuOpen ? 'bg-slate-100 text-slate-800' : ''
                          }`}
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                        {isMenuOpen &&
                          rowMenuAnchor &&
                          typeof document !== 'undefined' &&
                          createPortal(
                            <div
                              data-row-menu
                              onClick={(e) => e.stopPropagation()}
                              style={{
                                position: 'fixed',
                                right: rowMenuAnchor.right,
                                ...(rowMenuAnchor.openUp
                                  ? { bottom: rowMenuAnchor.bottom }
                                  : { top: rowMenuAnchor.top }),
                              }}
                              className="w-48 rounded-xl bg-white border border-slate-200/90 shadow-[0_12px_36px_rgba(15,23,42,0.12)] p-1.5 z-50 text-[12.5px] text-left"
                            >
                              <button
                                type="button"
                                onClick={() => setShowMoveSubmenu((v) => !v)}
                                className="w-full px-2.5 py-1.5 rounded-lg text-slate-700 hover:bg-slate-100/80 flex items-center justify-between transition-colors"
                              >
                                <span className="inline-flex items-center gap-2">
                                  <Folder className="w-3.5 h-3.5 text-slate-400" />
                                  移动到文件夹
                                </span>
                                <ChevronRight className={`w-3.5 h-3.5 text-slate-400 transition-transform ${showMoveSubmenu ? 'rotate-90' : ''}`} />
                              </button>
                              {showMoveSubmenu && (
                                <div className="mt-1 mb-1 p-1 rounded-lg bg-slate-50/80 border border-slate-100 max-h-44 overflow-y-auto projection-scroll space-y-0.5">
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
                                          setRowMenuAnchor(null);
                                          setShowMoveSubmenu(false);
                                        }}
                                        className={`w-full px-2.5 py-1.5 rounded-md text-left flex items-center justify-between gap-2 transition-colors ${
                                          currentFolderId === f.id
                                            ? 'bg-[#EEF4FF] text-[#1D4ED8] font-medium'
                                            : 'text-slate-600 hover:bg-white'
                                        }`}
                                      >
                                        <span className="truncate">{f.name}</span>
                                        {currentFolderId === f.id && <Check className="w-3.5 h-3.5 shrink-0 text-[#2563EB]" />}
                                      </button>
                                    ))}
                                </div>
                              )}
                              {entry.kind === 'media' && onOpenInAiNotes && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenRowMenuKey(null);
                                    setRowMenuAnchor(null);
                                    onOpenInAiNotes(entry.item);
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg text-slate-700 hover:bg-slate-100/80 flex items-center gap-2 transition-colors"
                                >
                                  <FileText className="w-3.5 h-3.5 text-slate-400" />
                                  打开详情
                                </button>
                              )}
                              {entry.kind === 'media' && onAskInVamx && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenRowMenuKey(null);
                                    setRowMenuAnchor(null);
                                    onAskInVamx(entry.item);
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg text-slate-700 hover:bg-slate-100/80 flex items-center gap-2 transition-colors"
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
                                    setRowMenuAnchor(null);
                                    setRenamingId(entry.item.id);
                                    setRenamingValue(entry.item.title || entry.item.fileName);
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg text-slate-700 hover:bg-slate-100/80 flex items-center gap-2 transition-colors"
                                >
                                  <Edit3 className="w-3.5 h-3.5 text-slate-400" />
                                  重命名
                                </button>
                              )}
                              <div className="my-1.5 border-t border-slate-100" />
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenRowMenuKey(null);
                                  setRowMenuAnchor(null);
                                  if (entry.kind === 'meeting') {
                                    onDeleteMeetingNote?.(entry.note.id);
                                  } else {
                                    onDeleteMediaItem?.(entry.item.id);
                                  }
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                {entry.kind === 'meeting' ? '移入回收站' : '删除'}
                              </button>
                            </div>,
                            document.body
                          )}
                      </div>
                    );

                    if (entry.kind === 'meeting') {
                      const note = entry.note;
                      const isPureText = Boolean(note.isPureTextNote || note.source === 'text-note');
                      const srcLabel = getNoteSourceLabel(note);
                      const aiStatus = getNoteAiStatus(note);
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
                          <td className="py-3.5 px-3 min-w-[220px]">
                            <div className="space-y-0.5">
                              <div className="text-[13px] font-semibold text-slate-900 group-hover:text-[#2563EB] truncate max-w-[560px]">
                                {note.title}
                              </div>
                              {selectedFolder?.id === 'folder-all' && (
                                <div className="text-[11px] text-slate-400">
                                  {note.folderId === 'folder-all'
                                    ? '未归类'
                                    : folderNameMap[note.folderId] || '未归类'}
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                            <span className="inline-flex items-center gap-1.5">
                              <Mic className="w-3.5 h-3.5 text-blue-500/80 shrink-0" />
                              <span>{srcLabel}</span>
                            </span>
                          </td>
                          <td className="py-3 px-3 text-slate-500 tabular-nums whitespace-nowrap font-mono text-[11px]">
                            <span
                              className={`inline-flex items-center gap-1 ${
                                !isPureText && isAbnormalDuration(note.durationSec || 60) ? 'text-amber-600' : ''
                              }`}
                              title={
                                !isPureText && isAbnormalDuration(note.durationSec || 60)
                                  ? '时长可能异常，请确认原音频'
                                  : undefined
                              }
                            >
                              {!isPureText && isAbnormalDuration(note.durationSec || 60) && (
                                <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />
                              )}
                              {isPureText ? '—' : formatDurationLabel(note.durationSec || 60)}
                            </span>
                          </td>
                          <td className={`py-3 px-3 whitespace-nowrap text-[11px] ${aiStatus.colorClass}`}>
                            <span className="inline-flex items-center gap-1.5">
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${aiStatus.dotClass}`} />
                              {aiStatus.label}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-slate-400 tabular-nums whitespace-nowrap font-mono text-[11px]">
                            {formatListTimestamp(note.createdAt)}
                          </td>
                          <td
                            className="py-3 px-4 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {renderRowMoreMenu}
                          </td>
                        </tr>
                      );
                    }

                    const item = entry.item;
                    const isLinked = Boolean(linkedNoteIds?.[item.id] || item.linkedNoteId);
                    const sourceLabel = getMediaSourceLabel(item, isLinked);
                    const aiStatus = getMediaAiStatus(item);
                    const platform = detectMediaPlatform(item);
                    const displayMeta = formatDisplayTitle(item);
                    const isCommentItem = item.sourceType === 'comment';
                    const abnormal = !isCommentItem && isAbnormalDuration(item.durationSec);
                    return (
                      <tr
                        key={entryKey}
                        onClick={() => {
                          if (renamingId === item.id) return;
                          if (onOpenInAiNotes) {
                            onOpenInAiNotes(item);
                          } else {
                            setActiveDetailId(item.id);
                            setDetailTab('transcript');
                          }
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
                            aria-label={`选择 ${displayMeta.title}`}
                            className={`w-3.5 h-3.5 rounded border-slate-300 text-[#2563EB] cursor-pointer transition-opacity ${
                              isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                            }`}
                          />
                        </td>
                        <td className="py-3.5 px-3 min-w-[220px]">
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
                              <div className="text-[13px] font-semibold text-slate-900 group-hover:text-[#2563EB] truncate max-w-[560px]">
                                {displayMeta.title}
                              </div>
                              {(selectedFolder?.id === 'folder-all' || displayMeta.rawFileHint) && (
                                <div className="text-[11px] text-slate-400 flex items-center gap-1.5 truncate max-w-[560px]">
                                  {selectedFolder?.id === 'folder-all' && (
                                    <span>
                                      {item.folderId === 'folder-all'
                                        ? '未归类'
                                        : folderNameMap[item.folderId] || '未归类'}
                                    </span>
                                  )}
                                  {selectedFolder?.id === 'folder-all' && displayMeta.rawFileHint && (
                                    <span className="text-slate-300">·</span>
                                  )}
                                  {displayMeta.rawFileHint && (
                                    <span className="font-mono text-[10px] truncate">{displayMeta.rawFileHint}</span>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                          <span className="inline-flex items-center gap-1.5">
                            {item.sourceType === 'link' || item.sourceType === 'comment' ? (
                              <PlatformGlyph platform={platform} />
                            ) : item.sourceType === 'recording' ? (
                              <Mic className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            ) : (
                              <FileAudio className="w-3.5 h-3.5 text-amber-500/80 shrink-0" />
                            )}
                            <span>{sourceLabel}</span>
                            {item.sourceType === 'comment' && item.comments && item.comments.length > 0 && (
                              <span className="text-[10px] text-slate-400 tabular-nums">
                                ({item.comments.length})
                              </span>
                            )}
                            {item.sourceUrl && (item.sourceType === 'link' || item.sourceType === 'comment') && (
                              <a
                                href={item.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                title="打开原始链接"
                                className="text-slate-400 hover:text-[#2563EB] transition-colors"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-500 tabular-nums whitespace-nowrap font-mono text-[11px]">
                          {isCommentItem ? (
                            <span className="font-sans text-slate-500">
                              {item.comments?.length ? `${item.comments.length} 条评论` : '评论样本'}
                            </span>
                          ) : (
                            <span
                              className={`inline-flex items-center gap-1 ${abnormal ? 'text-amber-600 font-medium' : ''}`}
                              title={abnormal ? '时长可能异常，请确认原音频' : undefined}
                            >
                              {abnormal && <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />}
                              {formatDurationLabel(item.durationSec)}
                            </span>
                          )}
                        </td>
                        <td className={`py-3 px-3 whitespace-nowrap text-[11px] ${aiStatus.colorClass}`}>
                          <span className="inline-flex items-center gap-1.5">
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${aiStatus.dotClass}`} />
                            {aiStatus.label}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-400 tabular-nums whitespace-nowrap font-mono text-[11px]">
                          {formatListTimestamp(item.createdAt)}
                        </td>
                        <td
                          className="py-3 px-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {renderRowMoreMenu}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
                </div>
              </div>
            </div>
          )}

          {totalEntries > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 text-xs text-slate-500 shrink-0">
              <div className="flex items-center gap-3 tabular-nums">
                <span>
                  共 {totalEntries} 条，当前第 {pageStartIndex + 1}–
                  {Math.min(pageStartIndex + pageSize, totalEntries)} 条
                </span>
                <div className="relative">
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    aria-label="每页显示条数"
                    className="appearance-none h-7 pl-2.5 pr-7 text-xs bg-white border border-slate-200 rounded-lg text-slate-600 hover:border-slate-300 focus:outline-none focus:border-[#2563EB] cursor-pointer transition-colors"
                  >
                    <option value={10}>10 条/页</option>
                    <option value={20}>20 条/页</option>
                    <option value={50}>50 条/页</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={handleCloseImportModal}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[520px] bg-white rounded-2xl border border-slate-200/90 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.28)] overflow-hidden"
          >
            {/* Unified Header with Tinted Icon Badge */}
            <div className="px-6 pt-5 pb-4 border-b border-slate-100 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    importModalType === 'comment'
                      ? 'bg-rose-50 text-rose-500'
                      : importModalType === 'link'
                      ? 'bg-emerald-50 text-emerald-600'
                      : 'bg-[#EEF4FF] text-[#2563EB]'
                  }`}
                >
                  {importModalType === 'comment' ? (
                    <MessageSquare className="w-4 h-4" />
                  ) : importModalType === 'link' ? (
                    <Link2 className="w-4 h-4" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold text-slate-900 leading-tight">
                    {importModalType === 'comment'
                      ? '下载评论'
                      : importModalType === 'link'
                      ? '链接导入'
                      : '本地导入'}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                    {importModalType === 'comment'
                      ? '抓取公开访问的 YouTube 视频评论并汇总观点'
                      : importModalType === 'link'
                      ? '粘贴公开音视频链接，自动提取文本与重点内容'
                      : '上传本地音频或视频文件，自动完成转写与整理'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleCloseImportModal}
                  aria-label="关闭弹窗"
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <form onSubmit={handleConfirmImport} className="px-6 py-5 space-y-4">
              {importModalType === 'local' && (
                <div className="space-y-4">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="audio/*,video/*,.mp4,.mov,.mp3,.aac,.m4a,.amr,.wav,.ogg"
                    onChange={handleFilePicked}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`w-full px-5 py-8 rounded-xl border transition-all flex flex-col items-center justify-center gap-2.5 text-center group ${
                      importFileName
                        ? 'bg-[#F4F8FF] border-[#2563EB]/40 hover:border-[#2563EB]'
                        : 'bg-slate-50/70 hover:bg-[#F4F8FF]/70 border-slate-200 hover:border-[#2563EB]/50'
                    }`}
                  >
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
                        importFileName
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-white border border-slate-200/90 text-slate-500 group-hover:text-[#2563EB] group-hover:border-blue-200 shadow-2xs'
                      }`}
                    >
                      {importFileName ? (
                        <Check className="w-5 h-5" />
                      ) : (
                        <Upload className="w-5 h-5" />
                      )}
                    </div>
                    {importFileName ? (
                      <div className="space-y-1 max-w-full">
                        <div className="text-[13px] font-semibold text-slate-900 truncate px-2">
                          {importFileName}
                        </div>
                        <div className="text-[11px] text-[#2563EB] font-medium">
                          点击重新选择文件
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="text-[13px] font-medium text-slate-800">
                          点击选择本地音视频文件
                        </div>
                        <div className="text-[11px] text-slate-400">
                          支持 MP4、MOV、MP3、AAC、M4A、AMR、WAV、OGG
                        </div>
                      </div>
                    )}
                  </button>

                  {/* Unified Settings Card */}
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 divide-y divide-slate-200/60">
                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-medium text-slate-800">目标语言</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">混合语种建议保持自动识别</div>
                      </div>
                      <div className="relative shrink-0">
                        <select
                          value={importLinkLang}
                          onChange={(e) => setImportLinkLang(e.target.value)}
                          className="appearance-none h-8 pl-3 pr-8 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 hover:border-slate-300 focus:outline-none focus:border-[#2563EB] cursor-pointer transition-colors"
                        >
                          <option value="auto">自动 / 混合</option>
                          <option value="zh">中文</option>
                          <option value="en">English</option>
                          <option value="vi">Tiếng Việt</option>
                          <option value="ja">日本語</option>
                          <option value="ko">한국어</option>
                          <option value="fr">Français</option>
                          <option value="de">Deutsch</option>
                          <option value="es">Español</option>
                        </select>
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      </div>
                    </div>
                    <label className="px-3.5 py-3 flex items-start gap-2.5 cursor-pointer hover:bg-slate-50 transition-colors">
                      <input
                        type="checkbox"
                        checked={importDiarize}
                        onChange={(e) => setImportDiarize(e.target.checked)}
                        className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 accent-[#2563EB] shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-medium text-slate-800">发言人区分与总结</span>
                        <span className="block text-[11px] text-slate-400 mt-0.5">
                          按不同说话人拆分成段，适合多人会议与访谈
                        </span>
                      </span>
                    </label>
                  </div>
                </div>
              )}


              {(importModalType === 'link' || importModalType === 'comment') && (
                <div className="space-y-4">
                  {/* Unified Mode Switcher: Video/Audio Transcribe vs YouTube Comments */}
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setImportModalType('link');
                        setImportError(null);
                      }}
                      className={`h-8 px-3 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        importModalType === 'link'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>视频 / 音频转写</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setImportModalType('comment');
                        setImportDownloadComments(true);
                        setImportError(null);
                      }}
                      className={`h-8 px-3 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        importModalType === 'comment'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>YouTube 评论分析</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-slate-800">
                        {importModalType === 'comment' ? 'YouTube 视频链接' : '音视频链接地址'}
                      </label>
                      <div className="flex items-center gap-1.5">
                        {clipboardFeedback && (
                          <span className="text-[11px] text-emerald-700 font-medium">{clipboardFeedback}</span>
                        )}
                        {importUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setImportUrl('');
                              setImportError(null);
                            }}
                            className="h-6 px-2 rounded-md text-[11px] font-medium text-slate-500 hover:bg-slate-100 transition-colors"
                          >
                            清空
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            handlePasteToTarget(
                              (val) => {
                                setImportUrl(val);
                                setImportError(null);
                              },
                              () => {
                                setClipboardFeedback('已粘贴');
                                setTimeout(() => setClipboardFeedback(null), 1500);
                              }
                            )
                          }
                          className="h-6 px-2 rounded-md text-[11px] font-medium text-[#2563EB] hover:bg-[#EEF4FF] transition-colors"
                        >
                          粘贴剪贴板
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      value={importUrl}
                      onChange={(e) => {
                        setImportUrl(e.target.value);
                        if (importError) setImportError(null);
                      }}
                      placeholder={
                        importModalType === 'comment'
                          ? 'https://www.youtube.com/watch?v=... 或 youtu.be/...'
                          : 'https://www.youtube.com/watch?v=... 或 B站 / 抖音 / X / 播客链接'
                      }
                      className="w-full p-3 text-xs leading-relaxed bg-slate-50/70 focus:bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/10 resize-none transition-all placeholder:text-slate-400"
                    />
                    <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] flex-wrap">
                      {importUrl.trim() && modalLinkInfo.isValid ? (
                        <div className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                          {modalLinkInfo.platform !== 'generic' && (
                            <PlatformGlyph platform={modalLinkInfo.platform} />
                          )}
                          <span>
                            已识别：{modalLinkInfo.platformLabel}
                            {modalLinkInfo.videoId ? ` · ${modalLinkInfo.videoId}` : ''}
                            {importModalType === 'comment' && modalLinkInfo.platform !== 'youtube'
                              ? '（评论提取仅支持 YouTube）'
                              : ''}
                          </span>
                        </div>
                      ) : importModalType === 'comment' ? (
                        <div className="inline-flex items-center gap-1.5 text-slate-400">
                          <PlatformGlyph platform="youtube" />
                          <span>支持 watch、youtu.be、shorts 等公开 YouTube 视频链接</span>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 text-slate-400">
                          <PlatformGlyph platform="youtube" />
                          <PlatformGlyph platform="bilibili" />
                          <PlatformGlyph platform="douyin" />
                          <PlatformGlyph platform="facebook" />
                          <PlatformGlyph platform="twitter" />
                          <span>支持公开访问的视频与音频页面链接</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Custom Title & Target Folder */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-slate-600">
                        自定义标题（选填）
                      </label>
                      <input
                        type="text"
                        value={importFileName}
                        onChange={(e) => setImportFileName(e.target.value)}
                        placeholder={modalLinkInfo.suggestedTitle || '默认自动根据链接生成'}
                        className="w-full h-8 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB] placeholder:text-slate-400"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-slate-600">
                        保存到文件夹
                      </label>
                      <select
                        value={importFolderId}
                        onChange={(e) => setImportFolderId(e.target.value)}
                        className="w-full h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-[#2563EB]"
                      >
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Unified Options Card */}
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 divide-y divide-slate-200/60">
                    {importModalType === 'link' && (
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <span className="text-xs font-medium text-slate-800">目标语言</span>
                        <div className="relative shrink-0">
                          <select
                            value={importLinkLang}
                            onChange={(e) => setImportLinkLang(e.target.value)}
                            className="appearance-none h-8 pl-3 pr-8 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 hover:border-slate-300 focus:outline-none focus:border-[#2563EB] cursor-pointer transition-colors"
                          >
                            <option value="auto">自动 / 混合</option>
                            <option value="zh">中文</option>
                            <option value="en">English</option>
                            <option value="vi">Tiếng Việt</option>
                            <option value="ja">日本語</option>
                            <option value="ko">한국어</option>
                            <option value="fr">Français</option>
                            <option value="de">Deutsch</option>
                            <option value="es">Español</option>
                          </select>
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>
                    )}
                    <label className="px-3.5 py-2.5 flex items-start gap-2.5 cursor-pointer hover:bg-slate-50 transition-colors">
                      <input
                        type="checkbox"
                        checked={importDiarize}
                        onChange={(e) => setImportDiarize(e.target.checked)}
                        className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 accent-[#2563EB] shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-medium text-slate-800">发言人区分与总结</span>
                        <span className="block text-[11px] text-slate-400 mt-0.5">
                          适用于多人对话、播客与访谈分析
                        </span>
                      </span>
                    </label>
                    {(importModalType === 'comment' ||
                      (importModalType === 'link' && modalLinkInfo.platform === 'youtube')) && (
                      <label className="px-3.5 py-2.5 flex items-start gap-2.5 cursor-pointer hover:bg-slate-50 transition-colors">
                        <input
                          type="checkbox"
                          checked={importDownloadComments}
                          onChange={(e) => setImportDownloadComments(e.target.checked)}
                          className="mt-0.5 w-3.5 h-3.5 rounded border-slate-300 accent-[#2563EB] shrink-0"
                        />
                        <span className="min-w-0">
                          <span className="block text-xs font-medium text-slate-800">
                            {importModalType === 'link' ? '同时提取 YouTube 公开评论' : '提取公开评论列表'}
                          </span>
                          <span className="block text-[11px] text-slate-400 mt-0.5">
                            自动归类高频问题、赞同点与改进建议
                          </span>
                        </span>
                      </label>
                    )}
                    <label className="px-3.5 py-2.5 flex items-center gap-2.5 cursor-pointer hover:bg-slate-50 transition-colors">
                      <input
                        type="checkbox"
                        checked={importDownloadAudio}
                        onChange={(e) => setImportDownloadAudio(e.target.checked)}
                        className="w-3.5 h-3.5 rounded border-slate-300 accent-[#2563EB] shrink-0"
                      />
                      <span className="text-xs font-medium text-slate-800">同时保存音频文件</span>
                    </label>
                  </div>
                </div>
              )}

              {(isInsufficient || importError) && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200/80 text-xs text-rose-800 space-y-2">
                  <div className="flex items-start gap-2 font-medium">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    <span>{importError || t.platform.insufficientTitle}</span>
                  </div>
                  {isInsufficient && (
                    <>
                      <p className="text-[11px] leading-relaxed pl-6 text-rose-700">
                        {t.platform.insufficientDesc
                          .replace('{need}', String(billedMinutesPreview))
                          .replace('{avail}', String(availableMinutes))}
                      </p>
                      <div className="pl-6">
                        <button
                          type="button"
                          onClick={() => {
                            handleCloseImportModal();
                            onGoToPricing();
                          }}
                          className="h-7 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-medium transition-colors"
                        >
                          {t.platform.goPricing}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleCloseImportModal}
                  className="h-9 px-4 text-xs font-medium text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={isInsufficient}
                  className="h-9 px-5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 rounded-lg transition-colors shadow-2xs"
                >
                  {importModalType === 'comment'
                    ? '开始提取'
                    : importModalType === 'link'
                    ? '开始解析'
                    : '开始导入'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
