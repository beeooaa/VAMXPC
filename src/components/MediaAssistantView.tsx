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
import { MediaFolder, MediaTranscriptItem } from '../types/vamx';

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
  availableMinutes: number;
  onAddFolder: (name: string) => void;
  onUpdateMediaItem: (itemId: string, patch: Partial<MediaTranscriptItem>) => void;
  onTranscribeImport: (params: {
    folderId: string;
    fileName: string;
    durationSec: number;
    sourceType: 'local' | 'link' | 'recording';
    sourceUrl?: string;
    sampleText?: string;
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
  availableMinutes,
  onAddFolder,
  onUpdateMediaItem,
  onTranscribeImport,
  onGoToPricing,
}) => {
  const { t } = useI18n();
  const [selectedFolderId, setSelectedFolderId] = useState<string>('folder-all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const [importModalType, setImportModalType] = useState<'local' | 'link' | 'recording' | null>(null);
  const [importFileName, setImportFileName] = useState('跨国项目周例会录音.mp3');
  const [importUrl, setImportUrl] = useState('https://meeting.vamx.ai/rec/20261123');
  const [importDurationSec, setImportDurationSec] = useState<number>(325);
  const [importFolderId, setImportFolderId] = useState<string>('folder-meeting');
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

  const folderCounts = useMemo(() => {
    const map: Record<string, number> = { 'folder-all': items.length };
    items.forEach((it) => {
      map[it.folderId] = (map[it.folderId] || 0) + 1;
    });
    return map;
  }, [items]);

  const folderNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    folders.forEach((f) => {
      map[f.id] = f.name;
    });
    return map;
  }, [folders]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((it) => {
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
  }, [items, selectedFolderId, searchQuery]);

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
    <div className="min-h-[calc(100vh-56px)] flex flex-col lg:flex-row relative">
      {/* Column 1: Collapsible Folder Sidebar */}
      {FolderSidebar}

      {/* Collapse / Expand Sidebar Toggle Handle (Desktop) */}
      <button
        type="button"
        onClick={() => setSidebarCollapsed((v) => !v)}
        aria-label={sidebarCollapsed ? '展开文件夹' : '收起文件夹'}
        className="hidden lg:flex items-center justify-center w-5 h-10 bg-white border border-slate-200/90 rounded-r-md shadow-2xs text-slate-400 hover:text-[#2563EB] absolute top-14 z-20 transition-all"
        style={{ left: sidebarCollapsed ? 0 : 216 }}
      >
        {sidebarCollapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
      </button>

      {/* Either 4-Column Detail Workspace OR Grid/List Overview */}
      {activeItem && resolvedDetail ? (
        <div className="flex-1 min-w-0 flex flex-col lg:flex-row min-h-[calc(100vh-56px)] bg-white">
          {/* Column 2: File List Rail */}
          <section className="w-full lg:w-[272px] shrink-0 bg-[#F8FAFC] border-b lg:border-b-0 lg:border-r border-slate-200/80 flex flex-col max-h-[420px] lg:max-h-[calc(100vh-56px)]">
            {/* Folder Header + Blue Close Button */}
            <div className="px-3.5 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 min-w-0">
                <Folder className="w-4 h-4 text-slate-600 shrink-0" />
                <span className="text-sm font-bold text-slate-900 truncate">
                  {selectedFolder?.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveDetailId(null)}
                title="返回列表视图"
                className="w-7 h-7 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center shrink-0 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Input */}
            <div className="px-3.5 pb-3">
              <div className="relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.platform.searchFilePlaceholder}
                  className="w-full h-8 pl-3 pr-8 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#2563EB]"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {/* Scrollable File Cards */}
            <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-2.5">
              {filteredItems.map((item) => {
                const isSelected = item.id === activeItem.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveDetailId(item.id)}
                    className={`w-full text-left rounded-lg border p-3 transition-all space-y-2 ${
                      isSelected
                        ? 'bg-white border-[#2563EB] ring-1 ring-[#2563EB]/20 shadow-2xs'
                        : 'bg-white border-slate-200/80 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {item.fileName}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 text-[10px] font-medium rounded shrink-0 ${
                          item.status === '失败'
                            ? 'bg-rose-50 text-rose-600'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {item.status === '失败' ? '解析失败' : t.platform.statusSuccess}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 leading-relaxed line-clamp-3">
                      {item.transcriptExcerpt || '无内容'}
                    </p>

                    <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
                      <span>
                        {t.platform.durationLabel}: {formatDurationLabel(item.durationSec)}
                      </span>
                      <span>{item.createdAt}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Bottom File Count */}
            <div className="px-3.5 py-2.5 border-t border-slate-200/80 bg-[#F8FAFC] text-[11px] text-slate-500 flex items-center gap-1.5 tabular-nums">
              <Mic className="w-3 h-3 text-slate-400" />
              <span>
                {t.platform.totalFilesPrefix}: {filteredItems.length}
              </span>
            </div>
          </section>

          {/* Column 3: Vertical Section Stepper Rail */}
          <nav
            aria-label="内容整理目录"
            className="w-full lg:w-[124px] shrink-0 bg-[#F8FAFC] border-b lg:border-b-0 lg:border-r border-slate-200/80 px-2.5 py-4 flex lg:flex-col gap-1.5 overflow-x-auto"
          >
            {DETAIL_TABS.map((tab) => {
              const active = detailTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setDetailTab(tab.key);
                    setIsEditingText(false);
                  }}
                  className={`relative px-3 py-2 rounded-lg text-xs whitespace-nowrap flex items-center justify-between gap-2 transition-all shrink-0 ${
                    active
                      ? 'bg-white text-slate-900 font-bold shadow-2xs border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white/60 font-medium'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`hidden lg:inline-block w-1.5 h-1.5 rounded-full transition-colors ${
                      active ? 'bg-[#2563EB]' : 'bg-slate-300'
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          {/* Column 4: Main Document & Player Workspace */}
          <main className="flex-1 min-w-0 flex flex-col bg-white">
            {/* Top Title & Quick Actions Bar */}
            <div className="px-6 py-3.5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-medium shrink-0">
                  {folderNameMap[activeItem.folderId] || '全部'}
                </span>
                <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  {activeItem.title || activeItem.fileName}
                </h1>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="px-2 py-1 rounded-md bg-[#EEF4FF] text-[#2563EB] text-[11px] font-mono font-semibold tabular-nums mr-1">
                  -{activeItem.billedMinutes} {t.header.minutesUnit}
                </span>
                <button
                  type="button"
                  onClick={handleCopyDoc}
                  title="复制当前内容"
                  className="h-8 px-2.5 rounded-md border border-slate-200 hover:bg-slate-50 text-xs text-slate-600 inline-flex items-center gap-1"
                >
                  {copiedDoc ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span className="text-emerald-700">已复制</span>
                    </>
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadDoc}
                  title="导出 Markdown"
                  className="h-8 w-8 rounded-md border border-slate-200 hover:bg-slate-50 text-slate-600 inline-flex items-center justify-center"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                {(detailTab === 'transcript' || detailTab === 'polished') && (
                  <button
                    type="button"
                    onClick={() => setIsEditingText((v) => !v)}
                    title={isEditingText ? '完成编辑' : '编辑文本'}
                    className={`h-8 w-8 rounded-md border inline-flex items-center justify-center transition-colors ${
                      isEditingText
                        ? 'bg-[#EEF4FF] border-[#2563EB] text-[#2563EB]'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                    }`}
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Audio Player & Source Link Row */}
            <div className="px-6 py-3 border-b border-slate-200/70 bg-white flex flex-col xl:flex-row xl:items-center justify-between gap-4">
              {/* Left Audio Scrubber */}
              <div className="flex-1 min-w-0 flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                  {activeItem.sourceType === 'link' ? (
                    <Link2 className="w-4 h-4" />
                  ) : activeItem.sourceType === 'recording' ? (
                    <Mic className="w-4 h-4" />
                  ) : (
                    <FileAudio className="w-4 h-4" />
                  )}
                </span>

                <button
                  type="button"
                  onClick={() => setIsPlaying((v) => !v)}
                  aria-label={isPlaying ? '暂停播放' : '播放音频'}
                  className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-900 text-white flex items-center justify-center shrink-0 transition-colors"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => setPlaybackSec((s) => Math.max(0, s - 15))}
                  title="快退 15 秒"
                  className="text-slate-500 hover:text-slate-900 p-1 rounded shrink-0"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPlaybackSec((s) => Math.min(activeItem.durationSec, s + 15))
                  }
                  title="快进 15 秒"
                  className="text-slate-500 hover:text-slate-900 p-1 rounded shrink-0"
                >
                  <RotateCw className="w-4 h-4" />
                </button>

                <input
                  type="range"
                  min={0}
                  max={activeItem.durationSec}
                  value={playbackSec}
                  onChange={(e) => setPlaybackSec(Number(e.target.value))}
                  aria-label="播放进度"
                  className="flex-1 min-w-[120px] accent-[#2563EB] h-1.5 cursor-pointer"
                />

                <span className="text-xs font-mono text-slate-600 tabular-nums shrink-0">
                  {formatClockTime(playbackSec)} / {formatClockTime(activeItem.durationSec)}
                </span>
              </div>

              {/* Right Source Link + Copy */}
              <div className="xl:w-[330px] shrink-0 flex flex-col gap-1 xl:pl-5 xl:border-l border-slate-200">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#2563EB] truncate font-mono">
                    {resolvedDetail.shareLink}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(resolvedDetail.shareLink).catch(() => {});
                      setCopiedLink(true);
                      window.setTimeout(() => setCopiedLink(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-[#2563EB] shrink-0 font-medium"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">已复制</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>复制</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  {activeItem.fileName} · {activeItem.createdAt}
                </div>
              </div>
            </div>

            {/* Rich Text Formatting Toolbar */}
            <div className="px-6 py-2 border-b border-slate-200/70 bg-[#FAFBFD] flex items-center gap-1 flex-wrap text-slate-600">
              <button
                type="button"
                onClick={() => setIsEditingText(false)}
                title="还原阅读视图"
                className="p-1.5 rounded hover:bg-slate-200/60"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsEditingText(true)}
                title="进入编辑模式"
                className="p-1.5 rounded hover:bg-slate-200/60"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
              <span className="w-px h-4 bg-slate-200 mx-1" />
              {['H', 'H1', 'H2', 'H3'].map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => handleInsertFormatting(`## `)}
                  className="px-1.5 py-1 text-[11px] font-semibold rounded hover:bg-slate-200/60"
                >
                  {h}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleInsertFormatting('**重点** ')}
                className="p-1.5 rounded hover:bg-slate-200/60"
                title="加粗"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleInsertFormatting('*斜体* ')}
                className="p-1.5 rounded hover:bg-slate-200/60"
                title="斜体"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleInsertFormatting('~~删除~~ ')}
                className="p-1.5 rounded hover:bg-slate-200/60"
                title="删除线"
              >
                <Strikethrough className="w-3.5 h-3.5" />
              </button>
              <span className="w-px h-4 bg-slate-200 mx-1" />
              <button
                type="button"
                onClick={() => handleInsertFormatting('- ')}
                className="p-1.5 rounded hover:bg-slate-200/60"
                title="无序列表"
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleInsertFormatting('1. ')}
                className="p-1.5 rounded hover:bg-slate-200/60"
                title="有序列表"
              >
                <ListOrdered className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setTextAlignCenter(false)}
                className={`p-1.5 rounded hover:bg-slate-200/60 ${!textAlignCenter ? 'bg-slate-200/70 text-slate-900' : ''}`}
                title="左对齐"
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setTextAlignCenter(true)}
                className={`p-1.5 rounded hover:bg-slate-200/60 ${textAlignCenter ? 'bg-slate-200/70 text-slate-900' : ''}`}
                title="居中对齐"
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <span className="w-px h-4 bg-slate-200 mx-1" />
              <button
                type="button"
                onClick={handleDownloadDoc}
                className="p-1.5 rounded hover:bg-slate-200/60 inline-flex items-center gap-1 text-[11px]"
                title="导出 Markdown"
              >
                <FileText className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Scrollable Document Body */}
            <div className="flex-1 overflow-y-auto px-7 sm:px-10 py-6 bg-white">
              {detailTab === 'transcript' && (
                <div className={`max-w-4xl space-y-4 ${textAlignCenter ? 'text-center mx-auto' : ''}`}>
                  {isEditingText ? (
                    <textarea
                      value={activeItem.fullTranscript}
                      onChange={(e) =>
                        onUpdateMediaItem(activeItem.id, {
                          fullTranscript: e.target.value,
                          transcriptExcerpt: e.target.value.slice(0, 90),
                        })
                      }
                      rows={18}
                      className="w-full p-4 text-sm text-slate-800 leading-7 bg-[#FAFBFD] border border-slate-200 rounded-xl focus:outline-none focus:border-[#2563EB]"
                    />
                  ) : (
                    activeItem.fullTranscript
                      .split(/\n+/)
                      .filter(Boolean)
                      .map((para, idx) => (
                        <p key={idx} className="text-[14px] text-slate-800 leading-7">
                          {para}
                        </p>
                      ))
                  )}
                </div>
              )}

              {detailTab === 'highlights' && (
                <div className="max-w-3xl space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-2">
                    <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>核心重点与时间戳溯源（点击时间可定位音频播放）</span>
                  </div>
                  {resolvedDetail.highlights.map((hl, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200/80 flex items-start gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setPlaybackSec(hl.timeSec);
                          setIsPlaying(true);
                        }}
                        className="px-2 py-0.5 rounded bg-[#EEF4FF] text-[#2563EB] font-mono text-[11px] font-semibold shrink-0 hover:bg-blue-100 tabular-nums"
                      >
                        {hl.time}
                      </button>
                      <p className="text-sm text-slate-800 leading-relaxed">{hl.text}</p>
                    </div>
                  ))}
                </div>
              )}

              {detailTab === 'notes' && (
                <div className="max-w-3xl space-y-3">
                  <div className="text-xs font-semibold text-slate-500">
                    个人笔记（修改后自动保存）
                  </div>
                  <textarea
                    value={activeItem.notes || ''}
                    onChange={(e) => onUpdateMediaItem(activeItem.id, { notes: e.target.value })}
                    placeholder="在此记录会议待办、关键决策或个人批注..."
                    rows={14}
                    className="w-full p-4 text-sm text-slate-800 leading-7 bg-[#FAFBFD] border border-slate-200 rounded-xl focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              )}

              {detailTab === 'diarization' && (
                <div className="max-w-3xl space-y-4">
                  {resolvedDetail.speakerSegments.map((seg, idx) => (
                    <div
                      key={seg.id}
                      className="p-4 rounded-xl border border-slate-200/80 bg-[#FAFBFD] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center ${
                              idx % 2 === 0
                                ? 'bg-[#EEF4FF] text-[#2563EB]'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {seg.speaker.slice(0, 1)}
                          </span>
                          <span className="text-xs font-bold text-slate-900">{seg.speaker}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setPlaybackSec(seg.timeSec);
                            setIsPlaying(true);
                          }}
                          className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-mono text-[#2563EB] hover:bg-[#EEF4FF] tabular-nums"
                        >
                          {seg.time}
                        </button>
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed pl-8">{seg.text}</p>
                    </div>
                  ))}
                </div>
              )}

              {detailTab === 'speaker-summary' && (
                <div className="max-w-3xl space-y-4">
                  {resolvedDetail.speakerSummaries.map((sp, idx) => (
                    <div
                      key={idx}
                      className="p-5 rounded-xl border border-slate-200/80 bg-white shadow-2xs space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{sp.speaker}</span>
                        {sp.role && (
                          <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px]">
                            {sp.role}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed">{sp.summary}</p>
                    </div>
                  ))}
                </div>
              )}

              {detailTab === 'polished' && (
                <div className="max-w-3xl space-y-4">
                  {isEditingText ? (
                    <textarea
                      value={resolvedDetail.polishedArticle}
                      onChange={(e) =>
                        onUpdateMediaItem(activeItem.id, { polishedArticle: e.target.value })
                      }
                      rows={18}
                      className="w-full p-4 text-sm text-slate-800 leading-7 bg-[#FAFBFD] border border-slate-200 rounded-xl focus:outline-none focus:border-[#2563EB]"
                    />
                  ) : (
                    resolvedDetail.polishedArticle
                      .split(/\n+/)
                      .filter(Boolean)
                      .map((para, idx) => (
                        <p key={idx} className="text-[14px] text-slate-800 leading-7">
                          {para}
                        </p>
                      ))
                  )}
                </div>
              )}
            </div>
          </main>
        </div>
      ) : (
        /* Overview Grid / List Mode */
        <main className="flex-1 px-6 py-6 flex flex-col gap-5 min-w-0">
          {/* Top Action Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <h1 className="text-lg font-bold text-slate-900 truncate">{selectedFolder?.name}</h1>
              <span className="text-xs text-slate-400 tabular-nums shrink-0">
                {t.platform.totalFilesPrefix}: {filteredItems.length}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => handleOpenImport('local')}
                className="h-9 px-3.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg inline-flex items-center gap-1.5 transition-colors"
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

          {/* Search + View Toggle */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.platform.searchFilePlaceholder}
                className="w-full h-9 pl-8 pr-3 text-xs bg-white border border-slate-200/90 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="flex items-center gap-3">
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

          {/* Grid or List View */}
          {viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveDetailId(item.id);
                    setDetailTab('transcript');
                  }}
                  className="text-left bg-white rounded-xl border border-slate-200/90 hover:border-blue-300 hover:shadow-sm p-4 flex flex-col justify-between gap-3 transition-all h-[224px]"
                >
                  <div className="space-y-2.5 min-h-0 flex-1 overflow-hidden">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">{item.fileName}</span>
                      <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-emerald-50 text-emerald-700 shrink-0">
                        {t.platform.statusSuccess}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-5">
                      {item.transcriptExcerpt}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 tabular-nums shrink-0">
                    <span>
                      {t.platform.durationLabel}: {formatDurationLabel(item.durationSec)}
                    </span>
                    <span className="font-mono font-medium text-[#2563EB]">
                      -{item.billedMinutes} {t.header.minutesUnit}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-slate-200/90 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-500">
                    <th className="py-3 px-4 font-medium">文件名</th>
                    <th className="py-3 px-4 font-medium">{t.platform.durationLabel}</th>
                    <th className="py-3 px-4 font-medium">{t.platform.billedMinLabel}</th>
                    <th className="py-3 px-4 font-medium">创建时间</th>
                    <th className="py-3 px-4 font-medium">状态</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.map((item) => (
                    <tr
                      key={item.id}
                      onClick={() => {
                        setActiveDetailId(item.id);
                        setDetailTab('transcript');
                      }}
                      className="hover:bg-slate-50 cursor-pointer"
                    >
                      <td className="py-3 px-4 font-semibold text-slate-900">{item.fileName}</td>
                      <td className="py-3 px-4 text-slate-600 tabular-nums">
                        {formatDurationLabel(item.durationSec)}
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-[#2563EB] tabular-nums">
                        -{item.billedMinutes} {t.header.minutesUnit}
                      </td>
                      <td className="py-3 px-4 text-slate-500 tabular-nums">{item.createdAt}</td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 text-[11px] font-medium rounded bg-emerald-50 text-emerald-700">
                          {t.platform.statusSuccess}
                        </span>
                      </td>
                    </tr>
                  ))}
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

              {importModalType === 'link' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    {t.platform.modalUrlLabel}
                  </label>
                  <input
                    type="url"
                    value={importUrl}
                    onChange={(e) => setImportUrl(e.target.value)}
                    className="w-full h-9 px-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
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
