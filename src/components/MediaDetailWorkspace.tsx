import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  ArrowDown,
  Bold,
  Check,
  ChevronDown,
  ChevronLeft,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileAudio,
  FileText,
  Folder,
  FolderPlus,
  GitBranch,
  Globe,
  Headphones,
  History,
  Italic,
  LayoutGrid,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Mail,
  Maximize2,
  MessageSquare,
  Mic,
  Minimize2,
  NotebookPen,
  Pause,
  Play,
  Plus,
  Quote,
  Radio,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Search,
  Send,
  Sparkles,
  Strikethrough,
  Subtitles,
  X,
} from 'lucide-react';
import { MeetingTemplateItem, MindMapNode } from '../types/meetingNotes';
import { MediaFolder, MediaTranscriptItem } from '../types/vamx';
import { MindMapRenderer } from './meetingNotes/MindMapRenderer';
import { TemplateCatalogModal } from './meetingNotes/TemplateCatalogModal';

export type DetectedPlatform = 'youtube' | 'bilibili' | 'douyin' | 'facebook' | 'twitter' | 'generic';

export function detectMediaPlatform(item: Pick<MediaTranscriptItem, 'sourceUrl' | 'fileName' | 'title'>): DetectedPlatform {
  const hint = `${item.sourceUrl || ''} ${item.fileName || ''} ${item.title || ''}`.toLowerCase();
  if (/(youtube\.com|youtu\.be|youtube_|油管)/i.test(hint)) return 'youtube';
  if (/(bilibili\.com|b23\.tv|b站)/i.test(hint)) return 'bilibili';
  if (/(douyin\.com|tiktok\.com|v\.douyin|抖音)/i.test(hint)) return 'douyin';
  if (/(facebook\.com|fb\.watch|fb\.com)/i.test(hint)) return 'facebook';
  if (/(twitter\.com|x\.com)/i.test(hint)) return 'twitter';
  return 'generic';
}

function getPlatformDisplayLabel(platform: DetectedPlatform, sourceUrl?: string): string {
  switch (platform) {
    case 'youtube':
      return 'YouTube';
    case 'bilibili':
      return 'B站';
    case 'douyin':
      return sourceUrl && /tiktok\.com/i.test(sourceUrl) ? 'TikTok' : '抖音';
    case 'facebook':
      return 'Facebook';
    case 'twitter':
      return 'X';
    default:
      return '来源';
  }
}

export const PlatformGlyph: React.FC<{ platform: DetectedPlatform; className?: string }> = ({
  platform,
  className = 'w-3.5 h-3.5 shrink-0',
}) => {
  switch (platform) {
    case 'youtube':
      return (
        <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
          <rect x="1" y="3" width="14" height="10" rx="2.6" fill="#EF4444" />
          <path d="M6.6 5.6L10.8 8L6.6 10.4V5.6Z" fill="#FFFFFF" />
        </svg>
      );
    case 'bilibili':
      return (
        <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
          <rect x="1.5" y="4" width="13" height="9.2" rx="2.4" fill="#FB7299" />
          <path d="M5.2 2.3L7 4M10.8 2.3L9 4" stroke="#FB7299" strokeWidth="1.2" strokeLinecap="round" />
          <rect x="4.7" y="7.4" width="1.8" height="2.4" rx="0.8" fill="#FFFFFF" />
          <rect x="9.5" y="7.4" width="1.8" height="2.4" rx="0.8" fill="#FFFFFF" />
        </svg>
      );
    case 'douyin':
      return (
        <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
          <rect x="1" y="1" width="14" height="14" rx="3.5" fill="#18181B" />
          <path
            d="M9.6 4.1V9.3a2.2 2.2 0 1 1-1.5-2.1"
            stroke="#FFFFFF"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path d="M9.6 4.6c.4 1.1 1.2 1.7 2.2 1.8" stroke="#22D3EE" strokeWidth="1.2" strokeLinecap="round" fill="none" />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
          <rect x="1" y="1" width="14" height="14" rx="3.5" fill="#1877F2" />
          <path
            d="M9.3 13V8.6h1.5l.25-1.75H9.3V5.75c0-.5.16-.85.88-.85h.92V3.33a11 11 0 0 0-1.36-.08c-1.35 0-2.27.82-2.27 2.33v1.27H5.95V8.6h1.52V13H9.3Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'twitter':
      return (
        <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
          <rect x="1" y="1" width="14" height="14" rx="3.5" fill="#0F172A" />
          <path
            d="M4.2 4.1h2l2.1 2.9 2.4-2.9h1.1L8.9 7.6 12 11.9H10L7.7 8.8 5.1 11.9H4l3.1-3.7L4.2 4.1Z"
            fill="#FFFFFF"
          />
        </svg>
      );
    default:
      return <Globe className={className.includes('text-') ? className : `${className} text-slate-400`} />;
  }
};

type WorkspaceMode = 'enhanced' | 'my-notes' | 'original';
type OriginalSubTab = 'highlights' | 'notes' | 'transcript' | 'comments' | 'diarization' | 'speaker-summary' | 'polished' | 'mindmap';

interface ResolvedMediaDetail {
  highlights: Array<{ time: string; timeSec: number; text: string }>;
  speakerSegments: Array<{ id: string; speaker: string; time: string; timeSec: number; text: string }>;
  speakerSummaries: Array<{ speaker: string; role?: string; summary: string }>;
  polishedArticle: string;
  shareLink: string;
}

interface MediaDetailWorkspaceProps {
  item: MediaTranscriptItem;
  folders: MediaFolder[];
  items: MediaTranscriptItem[];
  templates: MeetingTemplateItem[];
  resolvedDetail: ResolvedMediaDetail;
  folderName: string;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  onBack: () => void;
  onSelectItem: (itemId: string) => void;
  onUpdateItem: (itemId: string, patch: Partial<MediaTranscriptItem>) => void;
  onCreateCustomTemplate: (tpl: MeetingTemplateItem) => void;
  onUpdateCustomTemplate?: (tpl: MeetingTemplateItem) => void;
  onDeleteCustomTemplate?: (templateId: string) => void;
  onOpenInAiNotes?: (item: MediaTranscriptItem) => void;
  onStartAiRecordingInFolder?: (folderId: string) => void;
  isLinked?: boolean;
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
  if (h > 0) {
    return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
  }
  return [m, s].map((v) => String(v).padStart(2, '0')).join(':');
}

function formatNowHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function buildDefaultEnhancedMarkdown(
  item: MediaTranscriptItem,
  resolved: ResolvedMediaDetail
): string {
  if (item.enhancedMarkdown && item.enhancedMarkdown.trim()) {
    return item.enhancedMarkdown;
  }
  const paragraphs = item.fullTranscript
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const lines: string[] = [];

  lines.push('## 核心摘要');
  if (item.translatedSummary?.trim()) {
    lines.push(`- ${item.translatedSummary.trim()}`);
  } else if (paragraphs[0]) {
    lines.push(`- ${paragraphs[0].slice(0, 140)}`);
  } else {
    lines.push(`- ${item.transcriptExcerpt || item.title || item.fileName}`);
  }

  if (resolved.highlights.length > 0) {
    lines.push('');
    lines.push('## 关键重点');
    resolved.highlights.slice(0, 4).forEach((hl) => {
      lines.push(`- **${hl.time}** ${hl.text}`);
    });
  }

  if (resolved.speakerSummaries.length > 0) {
    lines.push('');
    lines.push('## 发言人观点');
    resolved.speakerSummaries.slice(0, 4).forEach((sp) => {
      lines.push(`- **${sp.speaker}${sp.role ? `（${sp.role}）` : ''}**：${sp.summary}`);
    });
  }

  if (paragraphs.length > 1) {
    lines.push('');
    lines.push('## 内容脉络');
    paragraphs.slice(0, 4).forEach((p) => {
      lines.push(`- ${p.slice(0, 160)}${p.length > 160 ? '…' : ''}`);
    });
  }

  return lines.join('\n');
}

function renderInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const EnhancedMarkdownBody: React.FC<{ markdown: string }> = ({ markdown }) => {
  const lines = markdown.split('\n');
  return (
    <div className="space-y-1.5 text-[14px] leading-7 text-slate-700">
      {lines.map((raw, idx) => {
        const trimmed = raw.trim();
        if (!trimmed) return <div key={idx} className="h-2" />;
        if (/^#{1,3}\s+/.test(trimmed)) {
          const title = trimmed.replace(/^#{1,3}\s+/, '').replace(/^[一二三四五六七八九十]+、/, (m) => m);
          return (
            <h3
              key={idx}
              className="pt-4 pb-1 flex items-center gap-2 text-[15px] font-bold text-[#0F172A]"
            >
              <span className="text-[#2563EB]/45 font-mono text-sm select-none">#</span>
              <span>{title}</span>
            </h3>
          );
        }
        const indentMatch = raw.match(/^(\s{2,})[-*•]\s+(.+)$/);
        if (indentMatch) {
          return (
            <div key={idx} className="pl-9 flex items-start gap-2.5 text-[13.5px] leading-relaxed text-slate-600">
              <span className="mt-2.5 w-1.5 h-1.5 rounded-full border border-slate-400 shrink-0" />
              <span>{renderInlineBold(indentMatch[2])}</span>
            </div>
          );
        }
        const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
        if (bulletMatch) {
          return (
            <div key={idx} className="pl-3 flex items-start gap-2.5 text-[14px] leading-relaxed text-slate-700">
              <span className="mt-2.5 w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
              <span>{renderInlineBold(bulletMatch[1])}</span>
            </div>
          );
        }
        const numMatch = trimmed.match(/^(\d+)\.\s+(.+)$/);
        if (numMatch) {
          return (
            <div key={idx} className="pl-3 flex items-start gap-2 text-[14px] leading-relaxed text-slate-700">
              <span className="text-[#2563EB] font-mono text-xs font-semibold pt-1 w-4 shrink-0 tabular-nums">
                {numMatch[1]}.
              </span>
              <span>{renderInlineBold(numMatch[2])}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="text-[14px] leading-7 text-slate-700">
            {renderInlineBold(trimmed)}
          </p>
        );
      })}
    </div>
  );
};

const ORIGINAL_TABS: Array<{ key: OriginalSubTab; label: string }> = [
  { key: 'transcript', label: '原文内容' },
  { key: 'comments', label: '关联评论' },
  { key: 'diarization', label: '区分发言人' },
  { key: 'speaker-summary', label: '发言人总结' },
  { key: 'highlights', label: '重点' },
  { key: 'polished', label: '书面化整理' },
  { key: 'mindmap', label: '思维导图' },
];

export const MediaDetailWorkspace: React.FC<MediaDetailWorkspaceProps> = ({
  item,
  folders,
  items,
  templates,
  resolvedDetail,
  folderName,
  searchQuery,
  onSearchQueryChange,
  onBack,
  onSelectItem,
  onUpdateItem,
  onCreateCustomTemplate,
  onUpdateCustomTemplate,
  onDeleteCustomTemplate,
  onOpenInAiNotes,
  onStartAiRecordingInFolder,
  isLinked,
}) => {
  const [mode, setMode] = useState<WorkspaceMode>('enhanced');
  const [originalTab, setOriginalTab] = useState<OriginalSubTab>('transcript');
  const [showModeMenu, setShowModeMenu] = useState(false);
  const [templateQuery, setTemplateQuery] = useState('');
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [templateModalMode, setTemplateModalMode] = useState<'list' | 'create'>('list');
  const [showArchiveMenu, setShowArchiveMenu] = useState(false);
  const [showPlayer, setShowPlayer] = useState(false);
  const [isEditingText, setIsEditingText] = useState(false);
  const [textAlignCenter, setTextAlignCenter] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedSourceUrl, setCopiedSourceUrl] = useState(false);
  const [copiedDoc, setCopiedDoc] = useState(false);
  const [archiveNotice, setArchiveNotice] = useState<string | null>(null);

  // Audio playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSec, setPlaybackSec] = useState(0);

  // Live generation progress state
  const [genProgress, setGenProgress] = useState<{ label: string; pct: number } | null>(null);

  // Inline Ask VAMX drawer state
  const [askExpanded, setAskExpanded] = useState(false);
  const [askMaximized, setAskMaximized] = useState(false);
  const [askInput, setAskInput] = useState('');
  const [askLoading, setAskLoading] = useState(false);
  const askScrollRef = useRef<HTMLDivElement | null>(null);
  const modeMenuRef = useRef<HTMLDivElement | null>(null);
  const archiveMenuRef = useRef<HTMLDivElement | null>(null);

  const selectedTemplateId = item.appliedTemplateId || templates[0]?.id || 'tpl-general';
  const selectedTemplate = templates.find((tpl) => tpl.id === selectedTemplateId) || templates[0];
  const askHistory = item.askHistory || [];
  const enhancedMarkdown = useMemo(
    () => buildDefaultEnhancedMarkdown(item, resolvedDetail),
    [item, resolvedDetail]
  );

  // Reset transient UI when switching files
  useEffect(() => {
    setPlaybackSec(0);
    setIsPlaying(false);
    setIsEditingText(false);
    setShowModeMenu(false);
    setShowArchiveMenu(false);
    setCopiedLink(false);
    setCopiedSourceUrl(false);
    setCopiedDoc(false);
  }, [item.id]);

  const detectedPlatform = useMemo(
    () => detectMediaPlatform(item),
    [item.sourceUrl, item.fileName, item.title]
  );
  const platformLabel = getPlatformDisplayLabel(detectedPlatform, item.sourceUrl);
  const isYouTubeSource = Boolean(
    item.sourceType === 'comment' || detectedPlatform === 'youtube'
  );
  const showCommentsTab = Boolean(
    item.sourceType === 'comment' ||
      item.linkOptions?.downloadComments ||
      (item.comments && item.comments.length > 0) ||
      isYouTubeSource
  );
  const visibleOriginalTabs = useMemo(
    () => ORIGINAL_TABS.filter((tab) => tab.key !== 'comments' || showCommentsTab),
    [showCommentsTab]
  );
  const groupedComments = useMemo(() => {
    const list = item.comments || [];
    const map = new Map<string, typeof list>();
    list.forEach((c) => {
      const key = c.dateGroup || c.publishedAt.slice(0, 10) || '未知日期';
      const arr = map.get(key) || [];
      arr.push(c);
      map.set(key, arr);
    });
    return Array.from(map.entries()).map(([dateKey, entries]) => {
      const parts = dateKey.split('-');
      return {
        dateKey,
        day: parts[2] || dateKey,
        yearMonth: parts.length >= 2 ? `${parts[0]}-${parts[1]}` : '',
        entries,
      };
    });
  }, [item.comments]);

  // Playback simulator
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setPlaybackSec((prev) => {
        if (prev + 1 >= item.durationSec) {
          setIsPlaying(false);
          return item.durationSec;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, item.durationSec]);

  // Close popovers on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (modeMenuRef.current && !modeMenuRef.current.contains(e.target as Node)) {
        setShowModeMenu(false);
      }
      if (archiveMenuRef.current && !archiveMenuRef.current.contains(e.target as Node)) {
        setShowArchiveMenu(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  // Auto-scroll Ask panel on new messages
  useEffect(() => {
    if (askExpanded && askScrollRef.current) {
      askScrollRef.current.scrollTop = askScrollRef.current.scrollHeight;
    }
  }, [askHistory.length, askExpanded, askLoading]);

  const filteredMenuTemplates = useMemo(() => {
    const q = templateQuery.trim().toLowerCase();
    const list = templates.filter(
      (tpl) =>
        !q ||
        tpl.name.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q)
    );
    return list.slice(0, 6);
  }, [templates, templateQuery]);

  const derivedMindMap = useMemo<MindMapNode>(() => {
    const rootLabel = item.title || item.fileName.replace(/\.[^.]+$/, '') || '会议思维导图';
    const children: MindMapNode[] = [];

    if (item.translatedSummary) {
      children.push({
        id: `${item.id}-mm-summary`,
        label: '核心摘要',
        children: item.translatedSummary
          .split(/[。；\n]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 4)
          .map((line, idx) => ({ id: `${item.id}-mm-sum-${idx}`, label: line })),
      });
    }

    if (resolvedDetail.highlights.length > 0) {
      children.push({
        id: `${item.id}-mm-highlights`,
        label: '关键重点',
        tag: String(resolvedDetail.highlights.length),
        children: resolvedDetail.highlights.slice(0, 6).map((hl, idx) => ({
          id: `${item.id}-mm-hl-${idx}`,
          label: `${hl.time} ${hl.text}`,
        })),
      });
    }

    if (resolvedDetail.speakerSummaries.length > 0) {
      children.push({
        id: `${item.id}-mm-speakers`,
        label: '发言人观点',
        tag: String(resolvedDetail.speakerSummaries.length),
        children: resolvedDetail.speakerSummaries.slice(0, 5).map((sp, idx) => ({
          id: `${item.id}-mm-sp-${idx}`,
          label: `${sp.speaker}：${sp.summary}`,
        })),
      });
    }

    if (item.notes && item.notes.trim()) {
      const noteLines = item.notes
        .split(/\n+/)
        .map((line) => line.replace(/^[-*#\s]+/, '').trim())
        .filter(Boolean)
        .slice(0, 4);
      if (noteLines.length > 0) {
        children.push({
          id: `${item.id}-mm-notes`,
          label: '我的笔记',
          children: noteLines.map((line, idx) => ({
            id: `${item.id}-mm-note-${idx}`,
            label: line,
          })),
        });
      }
    }

    if (children.length === 0) {
      const paras = (item.fullTranscript || '')
        .split(/\n+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4);
      children.push({
        id: `${item.id}-mm-transcript`,
        label: '内容脉络',
        children:
          paras.length > 0
            ? paras.map((p, idx) => ({
                id: `${item.id}-mm-tr-${idx}`,
                label: p.length > 64 ? `${p.slice(0, 64)}…` : p,
              }))
            : [{ id: `${item.id}-mm-empty`, label: '暂无足够内容生成分支' }],
      });
    }

    return {
      id: `${item.id}-mm-root`,
      label: rootLabel,
      children,
    };
  }, [item.id, item.title, item.fileName, item.translatedSummary, item.notes, item.fullTranscript, resolvedDetail.highlights, resolvedDetail.speakerSummaries]);

  const runLiveProgress = async (
    stages: Array<{ label: string; pct: number }>,
    task: () => Promise<void>
  ) => {
    setGenProgress(stages[0]);
    let idx = 0;
    const timer = window.setInterval(() => {
      idx = Math.min(stages.length - 1, idx + 1);
      setGenProgress(stages[idx]);
    }, 420);
    try {
      await task();
      setGenProgress({ label: '已完成更新', pct: 100 });
      window.setTimeout(() => setGenProgress(null), 700);
    } finally {
      window.clearInterval(timer);
    }
  };

  const handleGenerateTitle = async () => {
    if (genProgress) return;
    await runLiveProgress(
      [
        { label: '正在提炼关键主题...', pct: 35 },
        { label: '正在生成简洁标题...', pct: 75 },
      ],
      async () => {
        const cleanTranscript = item.fullTranscript.trim();
        const rawFirst =
          (item.translatedSummary || '').split(/[。！？\n]/)[0]?.trim() ||
          cleanTranscript.split(/[。！？\n]/)[0]?.trim() ||
          item.fileName.replace(/\.[^.]+$/, '');
        const fallbackTitle = rawFirst
          .replace(/^(大家好|欢迎来到|好的|嗯|那个|关于|首先|今天)[，,\s]*/, '')
          .slice(0, 26);
        let nextTitle = fallbackTitle || item.fileName.replace(/\.[^.]+$/, '');
        try {
          const resp = await fetch('/api/meeting-notes/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'enhanced',
              meetingTitle: item.title || item.fileName,
              dateLabel: item.createdAt,
              manualNotes: item.notes || '',
              transcriptText: cleanTranscript.slice(0, 1200),
              highlightsText: resolvedDetail.highlights.map((h) => `[${h.time}] ${h.text}`).join('\n'),
              templateName: '智能标题提炼',
              templatePrompt: '提炼简洁主题',
            }),
          });
          if (resp.ok) {
            const data = (await resp.json()) as { topics?: string[]; summary?: string };
            const topicHint = data.topics?.[0]?.trim();
            if (topicHint && topicHint.length >= 4 && topicHint.length <= 28) {
              nextTitle = topicHint;
            }
          }
        } catch {
          // Graceful local fallback title already computed
        }
        onUpdateItem(item.id, { title: nextTitle });
      }
    );
  };

  const handleGenerateEnhanced = async (tpl?: MeetingTemplateItem) => {
    if (genProgress) return;
    const activeTpl = tpl || selectedTemplate;
    setShowModeMenu(false);
    setMode('enhanced');
    await runLiveProgress(
      [
        { label: `正在读取原文与人工笔记...`, pct: 25 },
        { label: `正在按「${activeTpl?.name || 'AI 增强笔记'}」整理要点...`, pct: 60 },
        { label: '正在生成结构化增强笔记...', pct: 88 },
      ],
      async () => {
        const transcriptText = resolvedDetail.speakerSegments
          .map((s) => `[${s.time}] ${s.speaker}: ${s.text}`)
          .join('\n');
        const highlightsText = resolvedDetail.highlights
          .map((h) => `[${h.time}] ${h.text}`)
          .join('\n');
        try {
          const resp = await fetch('/api/meeting-notes/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'enhanced',
              meetingTitle: item.title || item.fileName,
              dateLabel: item.createdAt,
              manualNotes: item.notes || '',
              transcriptText,
              highlightsText,
              templateName: activeTpl?.name || 'AI 增强笔记',
              templatePrompt: activeTpl?.promptInstruction || '融合人工笔记与转写原文生成结构化增强笔记。',
            }),
          });
          if (resp.ok) {
            const data = (await resp.json()) as { contentMarkdown?: string; summary?: string };
            onUpdateItem(item.id, {
              enhancedMarkdown: data.contentMarkdown || buildDefaultEnhancedMarkdown(item, resolvedDetail),
              translatedSummary: data.summary || item.translatedSummary,
              appliedTemplateId: activeTpl?.id,
              appliedTemplateName: activeTpl?.name,
            });
            return;
          }
        } catch {
          // Keep smooth non-blocking local synthesis below
        }
        onUpdateItem(item.id, {
          enhancedMarkdown: buildDefaultEnhancedMarkdown(item, resolvedDetail),
          appliedTemplateId: activeTpl?.id,
          appliedTemplateName: activeTpl?.name,
        });
      }
    );
  };

  const handleRegenerateMindMap = async () => {
    if (genProgress) return;
    await runLiveProgress(
      [
        { label: '正在读取摘要、重点与人工笔记...', pct: 30 },
        { label: '正在重构思维导图分支结构...', pct: 72 },
      ],
      async () => {
        const transcriptText = resolvedDetail.speakerSegments
          .map((s) => `[${s.time}] ${s.speaker}: ${s.text}`)
          .join('\n');
        const highlightsText = resolvedDetail.highlights
          .map((h) => `[${h.time}] ${h.text}`)
          .join('\n');
        try {
          const resp = await fetch('/api/meeting-notes/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'mindmap',
              meetingTitle: item.title || item.fileName,
              dateLabel: item.createdAt,
              manualNotes: item.notes || '',
              transcriptText,
              highlightsText,
              templateName: selectedTemplate?.name || '思维导图重构',
              templatePrompt: '梳理核心主题、关键重点、各方观点、结论与行动项为清晰的树形思维导图。',
            }),
          });
          if (resp.ok) {
            const data = (await resp.json()) as { mindMap?: MindMapNode };
            if (data.mindMap && data.mindMap.label && Array.isArray(data.mindMap.children)) {
              onUpdateItem(item.id, { mindMap: data.mindMap });
              return;
            }
          }
        } catch {
          // Graceful local fallback below
        }
        onUpdateItem(item.id, {
          mindMap: {
            ...derivedMindMap,
            id: `${item.id}-mm-${Date.now()}`,
          },
        });
      }
    );
  };

  const handleAskSubmit = async (customPrompt?: string, quickAction?: string) => {
    const q = (customPrompt ?? askInput).trim();
    if (!q || askLoading) return;
    if (!customPrompt) setAskInput('');
    setAskExpanded(true);

    const userMsg = {
      id: `ma-u-${Date.now()}`,
      role: 'user' as const,
      content: q,
      createdAt: formatNowHHMM(),
    };
    const nextWithUser = [...askHistory, userMsg];
    onUpdateItem(item.id, { askHistory: nextWithUser });
    setAskLoading(true);

    const meetingContext = [
      `会议标题：${item.title || item.fileName}（${item.createdAt}）`,
      item.notes?.trim() ? `人工笔记：\n${item.notes.trim()}` : '',
      resolvedDetail.highlights.length > 0
        ? `重点标记：\n${resolvedDetail.highlights.map((h) => `[${h.time}] ${h.text}`).join('\n')}`
        : '',
      resolvedDetail.speakerSegments.length > 0
        ? `转写记录：\n${resolvedDetail.speakerSegments.map((s) => `[${s.time}] ${s.speaker}: ${s.text}`).join('\n')}`
        : `转写记录：\n${item.fullTranscript}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const resp = await fetch('/api/ask-vamx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          scopeLabel: '当前音视频文件',
          quickAction,
          meetingContext,
          history: askHistory.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = (await resp.json()) as {
        answer?: string;
        citations?: Array<{ sourceTitle: string; timestamp?: string; quote: string }>;
        suggestedFollowUps?: string[];
      };
      const botMsg = {
        id: `ma-a-${Date.now()}`,
        role: 'assistant' as const,
        content: data.answer || '已根据当前文件完成分析，可继续追问细节。',
        createdAt: formatNowHHMM(),
        citations: data.citations || [],
        suggestedFollowUps: data.suggestedFollowUps || [],
      };
      onUpdateItem(item.id, { askHistory: [...nextWithUser, botMsg] });
    } catch {
      const botMsg = {
        id: `ma-a-${Date.now()}`,
        role: 'assistant' as const,
        content: '当前网络波动，已为你保留提问，请稍后重试。',
        createdAt: formatNowHHMM(),
      };
      onUpdateItem(item.id, { askHistory: [...nextWithUser, botMsg] });
    } finally {
      setAskLoading(false);
    }
  };

  const getCurrentExportText = (): string => {
    if (mode === 'enhanced') return `# ${item.title || item.fileName}\n\n${enhancedMarkdown}`;
    if (mode === 'my-notes') return `# ${item.title || item.fileName} - 我的笔记\n\n${item.notes || ''}`;
    switch (originalTab) {
      case 'highlights':
        return resolvedDetail.highlights.map((h) => `[${h.time}] ${h.text}`).join('\n');
      case 'diarization':
        return resolvedDetail.speakerSegments.map((s) => `${s.speaker} (${s.time})\n${s.text}`).join('\n\n');
      case 'speaker-summary':
        return resolvedDetail.speakerSummaries.map((s) => `${s.speaker}${s.role ? ` · ${s.role}` : ''}\n${s.summary}`).join('\n\n');
      case 'polished':
        return resolvedDetail.polishedArticle;
      default:
        return item.fullTranscript;
    }
  };

  const handleCopyDoc = () => {
    navigator.clipboard?.writeText(getCurrentExportText()).catch(() => {});
    setCopiedDoc(true);
    window.setTimeout(() => setCopiedDoc(false), 1800);
  };

  const handleDownloadDoc = () => {
    const content = getCurrentExportText();
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(item.title || item.fileName).replace(/\.[^.]+$/, '')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleInsertFormatting = (token: string) => {
    if (originalTab === 'polished') {
      onUpdateItem(item.id, {
        polishedArticle: `${resolvedDetail.polishedArticle}\n${token}`,
      });
    } else if (mode === 'my-notes') {
      onUpdateItem(item.id, {
        notes: `${item.notes || ''}${token}`,
      });
    } else {
      onUpdateItem(item.id, {
        fullTranscript: `${item.fullTranscript}\n${token}`,
        transcriptExcerpt: `${item.fullTranscript}\n${token}`.slice(0, 90),
      });
    }
  };

  const handleArchiveToFolder = (folder: MediaFolder) => {
    onUpdateItem(item.id, { folderId: folder.id });
    setShowArchiveMenu(false);
    setArchiveNotice(`已归档至「${folder.name}」`);
    window.setTimeout(() => setArchiveNotice(null), 2200);
  };

  const handleResumeRecording = () => {
    if (onOpenInAiNotes) {
      onOpenInAiNotes(item);
      return;
    }
    onStartAiRecordingInFolder?.(item.folderId);
  };

  return (
    <div className="flex-1 min-w-0 flex flex-col min-h-screen bg-white">
      {/* Main Serene Document Workspace (Enhanced Notes + Transcript + Inline Ask VAMX) */}
      <main className="flex-1 min-w-0 flex flex-col bg-white relative">
        {/* Subtle Sticky Top Action Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-sm border-b border-slate-200/60 px-6 h-12 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onBack}
              title="返回文件列表"
              className="inline-flex items-center gap-1 h-7 px-2 -ml-2 rounded-md text-xs font-medium text-slate-600 hover:text-[#2563EB] hover:bg-slate-100/80 transition-colors shrink-0"
            >
              <ChevronLeft className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-[140px]">{folderName}</span>
            </button>
            <span className="text-slate-200 shrink-0">/</span>
            {archiveNotice && (
              <span className="px-2 py-0.5 rounded-md bg-[#EEF4FF] text-[#2563EB] text-[11px] font-medium shrink-0">
                {archiveNotice}
              </span>
            )}
            <span className="text-[11px] text-slate-400 truncate hidden sm:inline">
              {item.createdAt} · {formatDurationLabel(item.durationSec)}
              {isLinked ? ' · 已关联笔记' : ''}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyDoc}
              title="复制当前内容"
              className="h-7 px-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs text-slate-600 inline-flex items-center gap-1"
            >
              {copiedDoc ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700 text-[11px]">已复制</span>
                </>
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadDoc}
              title="导出 Markdown"
              className="h-7 w-7 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 inline-flex items-center justify-center"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(resolvedDetail.shareLink).catch(() => {});
                setCopiedLink(true);
                window.setTimeout(() => setCopiedLink(false), 1800);
              }}
              className="h-7 px-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
            >
              {copiedLink ? <Check className="w-3 h-3" /> : <Link2 className="w-3 h-3" />}
              <span>{copiedLink ? '已复制链接' : '分享'}</span>
            </button>
          </div>
        </header>

        {/* Scrollable Document Area */}
        <div className="flex-1 overflow-y-auto pb-40">
          <div className="max-w-3xl mx-auto px-6 sm:px-10 pt-8 space-y-5">
            {/* Editable Document Title (no manual auto-title button) */}
            <div className="group flex items-start gap-2.5">
              <input
                type="text"
                value={item.title ?? item.fileName.replace(/\.[^.]+$/, '')}
                onChange={(e) => onUpdateItem(item.id, { title: e.target.value })}
                placeholder="输入文件标题..."
                className="flex-1 min-w-0 text-2xl sm:text-[26px] font-bold tracking-tight text-[#0F172A] bg-transparent border-0 focus:outline-none focus:ring-0 p-0 leading-snug"
              />
            </div>

            {/* Unified Mode & Action Controls Row (Enhanced Notes | Original | Audio | Archive | Resume) */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-wrap">
                {/* Segmented Pill: [Enhanced/My notes v | "] */}
                <div className="relative inline-flex items-center rounded-full bg-slate-100/90 p-0.5 border border-slate-200/80" ref={modeMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      if (mode === 'original') {
                        setMode('enhanced');
                      } else {
                        setShowModeMenu((v) => !v);
                      }
                    }}
                    className={`h-8 pl-3 pr-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                      mode !== 'original'
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {mode === 'my-notes' ? (
                      <NotebookPen className="w-3.5 h-3.5 text-[#2563EB]" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                    )}
                    <span>{mode === 'my-notes' ? '我的笔记' : selectedTemplate?.name || 'AI 总结'}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMode('original');
                      setShowModeMenu(false);
                    }}
                    title="查看原文转写、发言人区分与重点"
                    className={`h-8 w-8 rounded-full inline-flex items-center justify-center transition-all ${
                      mode === 'original'
                        ? 'bg-white text-[#2563EB] shadow-xs'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    <Quote className="w-3.5 h-3.5" />
                  </button>

                  {/* Template & Mode Switcher Popover */}
                  {showModeMenu && (
                    <div className="absolute left-0 top-10 z-30 w-64 bg-white rounded-2xl border border-slate-200/90 shadow-xl py-1.5 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => {
                          setMode('my-notes');
                          setShowModeMenu(false);
                        }}
                        className="w-full px-3 py-2 text-left text-xs hover:bg-slate-50 flex items-center justify-between gap-2"
                      >
                        <span className="inline-flex items-center gap-2 text-slate-700 font-medium">
                          <NotebookPen className="w-3.5 h-3.5 text-slate-400" />
                          我的笔记（人工记录）
                        </span>
                        {mode === 'my-notes' && <Check className="w-3.5 h-3.5 text-[#2563EB]" />}
                      </button>

                      <div className="px-3 py-2 hover:bg-[#EEF4FF]/60 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setMode('enhanced');
                            setShowModeMenu(false);
                          }}
                          className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] flex-1 text-left"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                          AI 总结
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleGenerateEnhanced(selectedTemplate)}
                          title="按当前总结模板重新生成"
                          className="p-1 rounded-md text-slate-400 hover:text-[#2563EB] hover:bg-white transition-colors"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${genProgress ? 'animate-spin text-[#2563EB]' : ''}`} />
                        </button>
                        {mode === 'enhanced' && <Check className="w-3.5 h-3.5 text-[#2563EB]" />}
                      </div>

                      <div className="my-1.5 border-t border-slate-100" />

                      <div className="px-3 pb-1.5 flex items-center gap-2">
                        <span className="text-[11px] font-semibold text-slate-400 shrink-0">模板</span>
                        <div className="relative flex-1">
                          <Search className="w-3 h-3 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={templateQuery}
                            onChange={(e) => setTemplateQuery(e.target.value)}
                            placeholder="搜索..."
                            className="w-full h-6 pl-2 pr-6 text-[11px] bg-slate-50 border border-slate-200/80 rounded-md focus:outline-none focus:border-[#2563EB]"
                          />
                        </div>
                      </div>

                      <div className="max-h-48 overflow-y-auto px-1">
                        {filteredMenuTemplates.map((tpl) => {
                          const isActiveTpl = tpl.id === item.appliedTemplateId;
                          return (
                            <button
                              key={tpl.id}
                              type="button"
                              onClick={() => void handleGenerateEnhanced(tpl)}
                              className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors"
                            >
                              <span className="truncate text-slate-700">
                                {tpl.isCustom ? '★ ' : ''}
                                {tpl.name}
                              </span>
                              {isActiveTpl && <Check className="w-3 h-3 text-[#2563EB] shrink-0" />}
                            </button>
                          );
                        })}
                      </div>

                      <div className="my-1.5 border-t border-slate-100" />

                      <button
                        type="button"
                        onClick={() => {
                          setShowModeMenu(false);
                          setTemplateModalMode('list');
                          setShowTemplateModal(true);
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                      >
                        <LayoutGrid className="w-3.5 h-3.5 text-slate-400" />
                        <span>全部总结模板...</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowModeMenu(false);
                          setTemplateModalMode('create');
                          setShowTemplateModal(true);
                        }}
                        className="w-full px-3 py-1.5 text-left text-xs text-[#2563EB] hover:bg-[#EEF4FF]/60 font-medium flex items-center gap-2"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>新建自定义模板</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Audio Player Toggle Icon */}
                <button
                  type="button"
                  onClick={() => setShowPlayer((v) => !v)}
                  title={showPlayer ? '收起音频播放器' : '展开音频播放器'}
                  className={`h-8 w-8 rounded-full border inline-flex items-center justify-center transition-colors ${
                    showPlayer || isPlaying
                      ? 'bg-[#EEF4FF] border-[#2563EB]/40 text-[#2563EB]'
                      : 'bg-white border-slate-200/90 text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <Headphones className="w-3.5 h-3.5" />
                </button>

                {/* File Archive / Move Folder Popover */}
                <div className="relative" ref={archiveMenuRef}>
                  <button
                    type="button"
                    onClick={() => setShowArchiveMenu((v) => !v)}
                    title="归档 / 移动至文件夹"
                    className={`h-8 w-8 rounded-full border inline-flex items-center justify-center transition-colors ${
                      showArchiveMenu
                        ? 'bg-[#EEF4FF] border-[#2563EB]/40 text-[#2563EB]'
                        : 'bg-white border-slate-200/90 text-slate-500 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                  </button>

                  {showArchiveMenu && (
                    <div className="absolute left-0 top-10 z-30 w-52 bg-white rounded-xl border border-slate-200 shadow-lg py-1.5">
                      <div className="px-3 py-1 text-[11px] font-semibold text-slate-400">
                        归档至文件夹
                      </div>
                      <div className="max-h-56 overflow-y-auto px-1">
                        {folders
                          .filter((f) => f.id !== 'folder-all')
                          .map((folder) => {
                            const active = folder.id === item.folderId;
                            return (
                              <button
                                key={folder.id}
                                type="button"
                                onClick={() => handleArchiveToFolder(folder)}
                                className={`w-full px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center justify-between gap-2 ${
                                  active
                                    ? 'bg-[#EEF4FF] text-[#2563EB] font-semibold'
                                    : 'text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <span className="inline-flex items-center gap-2 truncate">
                                  <Folder className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">{folder.name}</span>
                                </span>
                                {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>

                {item.appliedTemplateName && mode === 'enhanced' && (
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[11px] hidden sm:inline">
                    模板：{item.appliedTemplateName}
                  </span>
                )}
              </div>
            </div>

            {/* Unified Source Link & Audio Player Surface */}
            {(item.sourceUrl || showPlayer || isPlaying) && (
              <div className="rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)] overflow-hidden divide-y divide-slate-100">
                {item.sourceUrl && (
                  <div className="px-3.5 py-2.5 bg-slate-50/50 flex items-center justify-between gap-3">
                    <div className="min-w-0 flex items-center gap-2.5 flex-1">
                      {detectedPlatform !== 'generic' ? (
                        <PlatformGlyph platform={detectedPlatform} className="w-[18px] h-[18px] shrink-0" />
                      ) : (
                        <span className="w-6 h-6 rounded-lg bg-[#EEF4FF] text-[#2563EB] inline-flex items-center justify-center shrink-0">
                          <Link2 className="w-3.5 h-3.5" />
                        </span>
                      )}
                      <span
                        className={`text-[11px] font-medium shrink-0 hidden sm:inline ${
                          detectedPlatform !== 'generic' ? 'text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        {platformLabel}
                      </span>
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[12.5px] font-medium text-slate-700 hover:text-[#2563EB] hover:underline truncate inline-flex items-center gap-1.5 max-w-full transition-colors group/link"
                      >
                        <span className="truncate">{item.sourceUrl}</span>
                        <ExternalLink className="w-3 h-3 shrink-0 text-slate-400 group-hover/link:text-[#2563EB] transition-colors" />
                      </a>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {showCommentsTab && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('original');
                            setOriginalTab('comments');
                            setIsEditingText(false);
                          }}
                          className="h-7 px-2.5 rounded-lg bg-white border border-slate-200/90 hover:bg-[#EEF4FF] hover:border-blue-200 hover:text-[#2563EB] text-slate-600 text-[11px] font-medium inline-flex items-center gap-1 transition-colors"
                        >
                          <MessageSquare className="w-3 h-3" />
                          <span>关联评论{item.comments?.length ? ` (${item.comments.length})` : ''}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(item.sourceUrl || '').catch(() => {});
                          setCopiedSourceUrl(true);
                          window.setTimeout(() => setCopiedSourceUrl(false), 1800);
                        }}
                        className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                          copiedSourceUrl
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-white border-slate-200/90 hover:bg-slate-50 text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {copiedSourceUrl ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>已复制</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 text-slate-400" />
                            <span>复制</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {(showPlayer || isPlaying) && (() => {
                  const safeDuration = Math.max(1, item.durationSec || 0);
                  const progressPct = Math.min(100, Math.max(0, (playbackSec / safeDuration) * 100));
                  return (
                    <div className="px-3.5 py-2.5 flex items-center gap-3 min-w-0">
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setIsPlaying((v) => !v)}
                          aria-label={isPlaying ? '暂停播放' : '播放音频'}
                          className="w-8 h-8 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center shrink-0 shadow-sm shadow-blue-600/20 active:scale-95 transition-all"
                        >
                          {isPlaying ? (
                            <Pause className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 ml-0.5 fill-current" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPlaybackSec((s) => Math.max(0, s - 15))}
                          title="后退 15 秒"
                          aria-label="后退 15 秒"
                          className="h-7 px-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 inline-flex items-center gap-0.5 text-[10px] font-medium tabular-nums transition-colors"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span className="hidden sm:inline">15</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPlaybackSec((s) => Math.min(item.durationSec, s + 15))}
                          title="前进 15 秒"
                          aria-label="前进 15 秒"
                          className="h-7 px-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 inline-flex items-center gap-0.5 text-[10px] font-medium tabular-nums transition-colors"
                        >
                          <RotateCw className="w-3 h-3" />
                          <span className="hidden sm:inline">15</span>
                        </button>
                      </div>

                      <div className="flex-1 min-w-0 flex items-center gap-2.5">
                        <span className="text-[11px] font-mono font-medium text-slate-700 tabular-nums shrink-0 whitespace-nowrap text-right min-w-[36px]">
                          {formatClockTime(playbackSec)}
                        </span>
                        <div className="relative flex-1 min-w-[80px] h-5 flex items-center group/seek">
                          <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#2563EB] transition-[width] duration-75"
                              style={{ width: `${progressPct}%` }}
                            />
                          </div>
                          <div
                            className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-white border-2 border-[#2563EB] shadow-sm transition-transform duration-100 group-hover/seek:scale-115"
                            style={{ left: `${progressPct}%` }}
                          />
                          <input
                            type="range"
                            min={0}
                            max={safeDuration}
                            value={playbackSec}
                            onChange={(e) => setPlaybackSec(Number(e.target.value))}
                            aria-label="播放进度"
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                          />
                        </div>
                        <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0 whitespace-nowrap min-w-[36px]">
                          {formatClockTime(item.durationSec)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          title={item.fileName}
                          className="hidden md:inline-flex items-center gap-1.5 max-w-[160px] px-2 py-1 rounded-md bg-slate-50 border border-slate-100 text-[11px] text-slate-500"
                        >
                          {item.sourceType === 'link' ? (
                            <FileAudio className="w-3 h-3 shrink-0 text-slate-400" />
                          ) : item.sourceType === 'recording' ? (
                            <Mic className="w-3 h-3 shrink-0 text-slate-400" />
                          ) : (
                            <FileAudio className="w-3 h-3 shrink-0 text-slate-400" />
                          )}
                          <span className="truncate">{item.fileName}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowPlayer(false)}
                          title="收起播放器"
                          className="h-7 px-2 rounded-lg text-[11px] text-slate-400 hover:text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 transition-colors"
                        >
                          <span>收起</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* VIEW 1: AI Enhanced Notes (Serene Granola-inspired Document Flow) */}
            {mode === 'enhanced' && (
              <div className="space-y-4 pt-1">
                {/* Inline Thoughts / Quick Manual Note Input */}
                <input
                  type="text"
                  value={item.notes || ''}
                  onChange={(e) => onUpdateItem(item.id, { notes: e.target.value })}
                  placeholder="补充你的想法或关键备忘（自动保存，不覆盖 AI 总结）..."
                  className="w-full text-[14px] text-slate-700 placeholder:text-slate-400 bg-transparent border-0 border-b border-transparent focus:border-slate-200 focus:outline-none py-1.5 transition-colors"
                />

                {/* Clean Structured AI Enhanced Notes Body */}
                <EnhancedMarkdownBody markdown={enhancedMarkdown} />

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span>内容已融合录音转写与人工笔记 · 可随时切换行业模板重新整理</span>
                  <button
                    type="button"
                    onClick={() => void handleGenerateEnhanced(selectedTemplate)}
                    disabled={Boolean(genProgress)}
                    className="inline-flex items-center gap-1 text-[#2563EB] hover:text-[#1D4ED8] font-medium disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${genProgress ? 'animate-spin' : ''}`} />
                    <span>重新生成总结</span>
                  </button>
                </div>
              </div>
            )}

            {/* VIEW 2: My Notes (Pure Manual Notes Editor) */}
            {mode === 'my-notes' && (
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>人工笔记（与原文、AI 增强笔记独立保存）</span>
                  <button
                    type="button"
                    onClick={() => void handleGenerateEnhanced(selectedTemplate)}
                    className="inline-flex items-center gap-1 text-[#2563EB] hover:text-[#1D4ED8] font-medium"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>融合原文生成增强笔记</span>
                  </button>
                </div>
                <textarea
                  value={item.notes || ''}
                  onChange={(e) => onUpdateItem(item.id, { notes: e.target.value })}
                  placeholder="在这里记录你的会议思考、待办事项或客户原话..."
                  rows={16}
                  className="w-full p-4 text-[14px] text-slate-800 leading-7 bg-[#FAFBFD] border border-slate-200/80 rounded-2xl focus:outline-none focus:border-[#2563EB]"
                />
              </div>
            )}

            {/* VIEW 3: Original Transcript & Existing Media Assistant Tabs */}
            {mode === 'original' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200/75 gap-2">
                  <div className="flex items-center gap-5 overflow-x-auto">
                    {visibleOriginalTabs.map((tab) => {
                      const active = originalTab === tab.key;
                      return (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => {
                            setOriginalTab(tab.key);
                            setIsEditingText(false);
                          }}
                          className={`relative py-2.5 text-xs whitespace-nowrap transition-colors shrink-0 ${
                            active
                              ? 'text-[#2563EB] font-semibold'
                              : 'text-slate-500 hover:text-slate-900 font-medium'
                          }`}
                        >
                          {tab.label}
                          {active && (
                            <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB] rounded-full" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {(originalTab === 'transcript' || originalTab === 'polished') && (
                    <button
                      type="button"
                      onClick={() => setIsEditingText((v) => !v)}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 shrink-0 transition-colors ${
                        isEditingText
                          ? 'bg-[#EEF4FF] text-[#2563EB]'
                          : 'text-slate-500 hover:bg-slate-100'
                      }`}
                    >
                      <Edit3 className="w-3 h-3" />
                      {isEditingText ? '完成' : '编辑'}
                    </button>
                  )}
                </div>

                {isEditingText && (
                  <div className="px-3 py-1.5 rounded-lg bg-[#FAFBFD] border border-slate-200/70 flex items-center gap-1 flex-wrap text-slate-600">
                    {['H1', 'H2'].map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => handleInsertFormatting('## ')}
                        className="px-1.5 py-1 text-[11px] font-semibold rounded hover:bg-slate-200/60"
                      >
                        {h}
                      </button>
                    ))}
                    <button type="button" onClick={() => handleInsertFormatting('**重点** ')} className="p-1 rounded hover:bg-slate-200/60"><Bold className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => handleInsertFormatting('*斜体* ')} className="p-1 rounded hover:bg-slate-200/60"><Italic className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => handleInsertFormatting('~~删除~~ ')} className="p-1 rounded hover:bg-slate-200/60"><Strikethrough className="w-3.5 h-3.5" /></button>
                    <span className="w-px h-4 bg-slate-200 mx-1" />
                    <button type="button" onClick={() => handleInsertFormatting('- ')} className="p-1 rounded hover:bg-slate-200/60"><List className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => handleInsertFormatting('1. ')} className="p-1 rounded hover:bg-slate-200/60"><ListOrdered className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => setTextAlignCenter(false)} className={`p-1 rounded hover:bg-slate-200/60 ${!textAlignCenter ? 'bg-slate-200/70' : ''}`}><AlignLeft className="w-3.5 h-3.5" /></button>
                    <button type="button" onClick={() => setTextAlignCenter(true)} className={`p-1 rounded hover:bg-slate-200/60 ${textAlignCenter ? 'bg-slate-200/70' : ''}`}><AlignCenter className="w-3.5 h-3.5" /></button>
                  </div>
                )}

                {originalTab === 'transcript' && (
                  <div className={`space-y-4 ${textAlignCenter ? 'text-center' : ''}`}>
                    {isEditingText ? (
                      <textarea
                        value={item.fullTranscript}
                        onChange={(e) =>
                          onUpdateItem(item.id, {
                            fullTranscript: e.target.value,
                            transcriptExcerpt: e.target.value.slice(0, 90),
                          })
                        }
                        rows={16}
                        className="w-full p-4 text-sm text-slate-800 leading-7 bg-[#FAFBFD] border border-slate-200 rounded-xl focus:outline-none focus:border-[#2563EB]"
                      />
                    ) : (
                      item.fullTranscript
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

                {originalTab === 'comments' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
                        <MessageSquare className="w-4 h-4 text-[#2563EB]" />
                        <span>关联评论</span>
                        {item.comments && item.comments.length > 0 && (
                          <span className="text-xs font-normal text-slate-400 tabular-nums">
                            （{item.comments.length} 条）
                          </span>
                        )}
                      </h3>
                    </div>

                    {groupedComments.length === 0 ? (
                      <div className="py-12 px-6 rounded-2xl border border-dashed border-slate-200 bg-[#FAFBFD] text-center space-y-2">
                        <MessageSquare className="w-6 h-6 text-slate-300 mx-auto" />
                        <p className="text-xs font-medium text-slate-600">暂无已同步的关联评论</p>
                        <p className="text-[11px] text-slate-400 max-w-md mx-auto leading-relaxed">
                          仅支持通过公开的 YouTube 链接勾选「下载评论（只适用于油管）」抓取评论并按日期展示。
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-6">
                        {groupedComments.map((group) => (
                          <div key={group.dateKey} className="flex items-start gap-5">
                            <div className="w-16 shrink-0 text-right pt-0.5 select-none">
                              <div className="text-xl font-bold text-slate-900 leading-none tabular-nums">
                                {group.day}
                              </div>
                              {group.yearMonth && (
                                <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                                  {group.yearMonth}
                                </div>
                              )}
                            </div>
                            <div className="flex-1 min-w-0 divide-y divide-slate-100">
                              {group.entries.map((c) => {
                                const initial = c.author.replace(/^@/, '').slice(0, 1).toUpperCase() || 'U';
                                return (
                                  <div key={c.id} className="py-3 first:pt-0 flex items-start gap-3">
                                    {c.avatarUrl ? (
                                      <img
                                        src={c.avatarUrl}
                                        alt={c.author}
                                        className="w-8 h-8 rounded-full object-cover shrink-0 border border-slate-200/70"
                                      />
                                    ) : (
                                      <span
                                        className={`w-8 h-8 rounded-full text-xs font-semibold flex items-center justify-center shrink-0 ${
                                          c.avatarColor || 'bg-slate-200 text-slate-700'
                                        }`}
                                      >
                                        {initial}
                                      </span>
                                    )}
                                    <div className="min-w-0 flex-1 space-y-1">
                                      <div className="text-xs font-semibold text-slate-900 truncate">
                                        {c.author}
                                      </div>
                                      <div className="text-[11px] text-slate-400 tabular-nums">
                                        {c.publishedAt}
                                      </div>
                                      <p className="text-[13px] text-slate-800 leading-relaxed whitespace-pre-wrap break-words pt-0.5">
                                        {c.text}
                                      </p>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {originalTab === 'diarization' && (
                  <div className="space-y-3">
                    {resolvedDetail.speakerSegments.map((seg, idx) => (
                      <div key={seg.id} className="p-4 rounded-xl border border-slate-200/80 bg-[#FAFBFD] space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center ${idx % 2 === 0 ? 'bg-[#EEF4FF] text-[#2563EB]' : 'bg-slate-200 text-slate-700'}`}>
                              {seg.speaker.slice(0, 1)}
                            </span>
                            <span className="text-xs font-bold text-slate-900">{seg.speaker}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setShowPlayer(true);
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

                {originalTab === 'speaker-summary' && (
                  <div className="space-y-3">
                    {resolvedDetail.speakerSummaries.map((sp, idx) => (
                      <div key={idx} className="p-4 rounded-xl border border-slate-200/80 bg-white space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">{sp.speaker}</span>
                          {sp.role && <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px]">{sp.role}</span>}
                        </div>
                        <p className="text-sm text-slate-700 leading-relaxed">{sp.summary}</p>
                      </div>
                    ))}
                  </div>
                )}

                {originalTab === 'highlights' && (
                  <div className="space-y-3">
                    {resolvedDetail.highlights.map((hl, idx) => (
                      <div key={idx} className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200/80 flex items-start gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setShowPlayer(true);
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

                {originalTab === 'polished' && (
                  <div className="space-y-4">
                    {isEditingText ? (
                      <textarea
                        value={resolvedDetail.polishedArticle}
                        onChange={(e) => onUpdateItem(item.id, { polishedArticle: e.target.value })}
                        rows={16}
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

                {originalTab === 'mindmap' && (
                  <div className="space-y-3">
                    <MindMapRenderer
                      root={item.mindMap || derivedMindMap}
                      title={item.title || item.fileName.replace(/\.[^.]+$/, '')}
                    />
                    <div className="flex items-center justify-between gap-3 text-xs text-slate-400 px-1">
                      <span>已自动基于摘要、重点、发言人观点与人工笔记构建结构导图</span>
                      <button
                        type="button"
                        onClick={() => void handleRegenerateMindMap()}
                        disabled={Boolean(genProgress)}
                        className="inline-flex items-center gap-1.5 text-[#2563EB] hover:text-[#1D4ED8] font-medium shrink-0 disabled:opacity-50 transition-colors"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${genProgress ? 'animate-spin' : ''}`} />
                        <span>{genProgress ? '正在生成...' : '重新生成导图'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom Area: Live Progress Pill + Inline Ask VAMX Drawer & Bar */}
        <div className="sticky bottom-0 z-20 px-4 sm:px-8 pb-5 pt-2 bg-gradient-to-t from-white via-white/95 to-transparent pointer-events-none">
          <div className="max-w-2xl mx-auto space-y-2.5 pointer-events-auto">
            {/* Live Generation Progress Bar (mirrors Writing notes pill) */}
            {genProgress && (
              <div className="rounded-2xl bg-white border border-slate-200/90 shadow-lg px-4 py-2.5 flex items-center gap-3">
                <Loader2 className="w-4 h-4 text-[#2563EB] animate-spin shrink-0" />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 truncate">{genProgress.label}</span>
                    <span className="font-mono text-[11px] text-[#2563EB] tabular-nums shrink-0 ml-2">
                      {genProgress.pct}%
                    </span>
                  </div>
                  <div className="h-1 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-[#2563EB] rounded-full transition-all duration-300"
                      style={{ width: `${genProgress.pct}%` }}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Expandable Inline Ask VAMX Conversation Card */}
            {askExpanded && (
              <div
                className={`rounded-2xl bg-white border border-slate-200/90 shadow-2xl flex flex-col overflow-hidden transition-all ${
                  askMaximized ? 'h-[440px]' : 'h-[300px]'
                }`}
              >
                <div className="px-4 h-10 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
                  <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <History className="w-3.5 h-3.5 text-slate-400" />
                    <span>Ask VAMX · 当前文件问答</span>
                  </div>
                  <div className="flex items-center gap-1">
                    {askHistory.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onUpdateItem(item.id, { askHistory: [] })}
                        className="text-[11px] text-slate-400 hover:text-slate-700 px-2 py-0.5 rounded"
                      >
                        清空
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setAskMaximized((v) => !v)}
                      title={askMaximized ? '缩小' : '放大'}
                      className="p-1 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100"
                    >
                      {askMaximized ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAskExpanded(false)}
                      title="收起"
                      className="p-1 text-slate-400 hover:text-slate-700 rounded hover:bg-slate-100"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div ref={askScrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3 relative">
                  {askHistory.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center gap-3">
                      <div className="text-xs text-slate-400">围绕当前文件随时提问、提炼核心观点或整理要点</div>
                      <div className="flex flex-wrap justify-center gap-1.5">
                        {['总结核心结论', '提取所有待办', '提取关键数字', '帮我写跟进邮件'].map((chip) => (
                          <button
                            key={chip}
                            type="button"
                            onClick={() => void handleAskSubmit(chip, chip)}
                            className="h-7 px-3 rounded-full bg-slate-100 hover:bg-[#EEF4FF] hover:text-[#2563EB] text-xs text-slate-600 transition-colors"
                          >
                            {chip}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      {askHistory.map((msg) =>
                        msg.role === 'user' ? (
                          <div key={msg.id} className="flex justify-end">
                            <div className="max-w-[82%] px-3.5 py-2 rounded-2xl bg-[#EEF4FF] text-slate-800 text-xs leading-relaxed">
                              {msg.content}
                            </div>
                          </div>
                        ) : (
                          <div key={msg.id} className="space-y-2 text-xs text-slate-700 leading-relaxed">
                            <div className="whitespace-pre-line">{msg.content}</div>
                            {msg.citations && msg.citations.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {msg.citations.slice(0, 3).map((cit, i) => (
                                  <button
                                    key={i}
                                    type="button"
                                    onClick={() => {
                                      setMode('original');
                                      setOriginalTab('diarization');
                                    }}
                                    className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-[#EEF4FF] text-[10px] text-slate-600 hover:text-[#2563EB] inline-flex items-center gap-1"
                                  >
                                    {cit.timestamp && <span className="font-mono font-semibold">{cit.timestamp}</span>}
                                    <span className="truncate max-w-[160px]">{cit.quote}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )
                      )}
                      {askLoading && (
                        <div className="inline-flex items-center gap-2 text-xs text-slate-400">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB]" />
                          <span>正在结合当前文件分析...</span>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {askHistory.length > 0 && (
                  <div className="px-4 py-1.5 border-t border-slate-100 flex items-center justify-between gap-2 bg-slate-50/50">
                    <div className="flex items-center gap-1.5 overflow-x-auto">
                      {['总结核心结论', '提取待办', '帮我提问'].map((q) => (
                        <button
                          key={q}
                          type="button"
                          onClick={() => void handleAskSubmit(q, q)}
                          className="h-6 px-2.5 rounded-full bg-white border border-slate-200 hover:border-blue-300 hover:text-[#2563EB] text-[11px] text-slate-600 whitespace-nowrap shrink-0"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (askScrollRef.current) askScrollRef.current.scrollTop = askScrollRef.current.scrollHeight;
                      }}
                      className="w-6 h-6 rounded-full border border-slate-200 bg-white flex items-center justify-center text-slate-400 hover:text-slate-700 shrink-0"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Floating Ask VAMX Input Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAskSubmit();
              }}
              className="rounded-full bg-white border border-slate-200/95 shadow-lg pl-4 pr-2 h-12 flex items-center gap-2 focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#2563EB]/10 transition-all"
            >
              <input
                type="text"
                value={askInput}
                onFocus={() => {
                  if (askHistory.length > 0) setAskExpanded(true);
                }}
                onChange={(e) => setAskInput(e.target.value)}
                placeholder={askHistory.length > 0 ? '继续追问...' : '向 Ask VAMX 提问任何内容...'}
                className="flex-1 min-w-0 text-sm text-slate-800 placeholder:text-slate-400 bg-transparent focus:outline-none"
              />
              {!askInput.trim() && (
                <button
                  type="button"
                  onClick={() => void handleAskSubmit('请提炼这份内容的核心观点、关键结论与可复用建议。', '提炼核心观点')}
                  className="hidden sm:inline-flex h-8 px-3 rounded-full border border-slate-200/90 hover:bg-[#EEF4FF] hover:border-blue-200 hover:text-[#2563EB] text-xs font-medium text-slate-600 items-center gap-1.5 shrink-0 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>提炼核心观点</span>
                </button>
              )}
              <button
                type="submit"
                disabled={askLoading}
                aria-label="发送提问"
                className={`w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 transition-colors ${
                  askInput.trim()
                    ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-500'
                }`}
              >
                {askLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              </button>
            </form>
          </div>
        </div>
      </main>

      {/* Summary Templates Modal */}
      <TemplateCatalogModal
        isOpen={showTemplateModal}
        templates={templates}
        selectedTemplateId={selectedTemplateId}
        initialMode={templateModalMode}
        onSelectTemplate={(tpl) => {
          setShowTemplateModal(false);
          void handleGenerateEnhanced(tpl);
        }}
        onCreateCustomTemplate={onCreateCustomTemplate}
        onUpdateCustomTemplate={onUpdateCustomTemplate}
        onDeleteCustomTemplate={onDeleteCustomTemplate}
        onClose={() => setShowTemplateModal(false)}
      />
    </div>
  );
};
