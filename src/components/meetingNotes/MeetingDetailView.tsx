import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileAudio,
  FileText,
  GitBranch,
  Headphones,
  Home,
  Languages,
  Layers,
  LayoutGrid,
  Link2,
  List as ListIcon,
  ListOrdered,
  Mail,
  Maximize2,
  Mic,
  Minimize2,
  Monitor,
  Paperclip,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  Quote,
  Radio,
  RotateCcw,
  RotateCw,
  Search,
  Send,
  Share2,
  Sparkles,
  Square,
  Star,
  Subtitles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  IN_MEETING_QUICK_COMMANDS,
  SOURCE_META,
} from '../../data/meetingNotesSpec';
import {
  AskVamxMessage,
  AudioSourceMode,
  CustomerKnowledgeRecord,
  FloatingWidgetMode,
  GeneratedNoteVersion,
  MeetingActionItem,
  MeetingNoteRecord,
  MeetingTemplateItem,
  MeetingTranscriptSegment,
  SubtitleViewMode,
  TranslationMode,
} from '../../types/meetingNotes';
import { InterpretationRoom, MediaFolder } from '../../types/vamx';
import {
  formatClockMMSS,
  formatNowFull,
  formatNowHHMM,
} from '../../utils/meetingAudioCapture';
import {
  getMeetingAiStatusInfo,
  getMeetingRecordStateInfo,
  getRecordLangShort,
  RECORD_LANGUAGE_OPTIONS,
  resolveTranslationMode,
  sanitizeUserError,
  saveLanguagePrefs,
  suggestAutoMeetingTitle,
  TARGET_LANGUAGE_OPTIONS,
} from '../../utils/meetingDraft';
import { MindMapRenderer } from './MindMapRenderer';
import { RecordCollaborationDrawer } from './RecordCollaborationDrawer';
import { SubtitleOverlayModal } from './SubtitleOverlayModal';
import { TemplateCatalogModal } from './TemplateCatalogModal';

interface MeetingDetailViewProps {
  note: MeetingNoteRecord;
  allNotes: MeetingNoteRecord[];
  customers: CustomerKnowledgeRecord[];
  templates: MeetingTemplateItem[];
  mediaFolders?: MediaFolder[];
  availableMinutes: number;
  audioBars: number[];
  audioLevel: number;
  micPermission: 'granted' | 'denied' | 'prompt' | 'unknown';
  systemAudioActive: boolean;
  audioWarning?: string;
  interimText: string;
  isCurrentRecordingSession: boolean;
  floatingMode: FloatingWidgetMode;
  showRecorderFloat?: boolean;
  showSubtitleFloat?: boolean;
  linkedRoom?: InterpretationRoom | null;
  onBack: () => void;
  onUpdateNote: (noteId: string, updater: (prev: MeetingNoteRecord) => MeetingNoteRecord) => void;
  onStartRecording: (noteId: string, mode: AudioSourceMode) => Promise<void>;
  onPauseRecording: () => void;
  onResumeRecording: () => void;
  onEndRecording: () => void;
  onOpenFloating: (mode: FloatingWidgetMode) => void;
  onToggleRecorderFloat?: (open: boolean) => void;
  onToggleSubtitleFloat?: (open: boolean) => void;
  onEnableCollaboration?: (noteId: string, mode: 'ai-caption' | 'human-interpretation') => void;
  onUpdateRoom?: (roomId: string, updater: (prev: InterpretationRoom) => InterpretationRoom) => void;
  onEndCollaboration?: (noteId: string) => void;
  onOpenFullBooth?: (roomId: string) => void;
  onCreateCustomTemplate: (tpl: MeetingTemplateItem) => void;
  onSyncCrmDraft: (noteId: string) => void;
  onDeductMinutes: (noteId: string, minutes: number, sessionKey: string, label: string) => boolean;
  onOpenInMediaAssistant?: (noteId: string) => void;
  onPopoutToGlobalAsk?: (query?: string) => void;
}

type DetailTab = 'notes' | 'transcript' | 'ai-minutes';
type AiSubTab = 'enhanced' | 'minutes' | 'actions' | 'mindmap' | 'export';

interface AudioDeviceOption {
  deviceId: string;
  label: string;
}

const SCOPE_LABELS: Record<'current' | 'recent5' | 'selected' | 'customer' | 'all', string> = {
  current: '当前会议',
  recent5: '最近 5 分钟',
  selected: '选中文本',
  customer: '关联客户',
  all: '全部会议',
};

export const MeetingDetailView: React.FC<MeetingDetailViewProps> = ({
  note,
  allNotes,
  templates,
  mediaFolders,
  availableMinutes,
  audioBars,
  audioLevel,
  micPermission,
  systemAudioActive,
  audioWarning,
  interimText,
  isCurrentRecordingSession,
  floatingMode,
  showRecorderFloat,
  showSubtitleFloat,
  linkedRoom = null,
  onBack,
  onUpdateNote,
  onStartRecording,
  onPauseRecording,
  onResumeRecording,
  onEndRecording,
  onOpenFloating,
  onToggleRecorderFloat,
  onToggleSubtitleFloat,
  onEnableCollaboration,
  onUpdateRoom,
  onEndCollaboration,
  onOpenFullBooth,
  onCreateCustomTemplate,
  onDeductMinutes,
  onPopoutToGlobalAsk,
}) => {
  const [activeTab, setActiveTab] = useState<DetailTab>('notes');
  const [aiSubTab, setAiSubTab] = useState<AiSubTab>('minutes');

  // Inline popovers & unified overlays
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [showMicMenu, setShowMicMenu] = useState(false);
  const [showSubtitleMenu, setShowSubtitleMenu] = useState(false);
  const [subtitleOverlayMode, setSubtitleOverlayMode] = useState<SubtitleViewMode | null>(null);
  const [showCollabDrawer, setShowCollabDrawer] = useState(false);
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [showTroubleshoot, setShowTroubleshoot] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [glossaryDraft, setGlossaryDraft] = useState((note.glossaryHints || []).join('，'));
  const subtitleMenuRef = useRef<HTMLDivElement | null>(null);

  // Real microphone device list
  const [audioDevices, setAudioDevices] = useState<AudioDeviceOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('auto');

  // Transcript controls & original Media Assistant 5-view parity
  const [transcriptSubTab, setTranscriptSubTab] = useState<
    'content' | 'diarization' | 'speaker-summary' | 'highlights' | 'polished'
  >('content');
  const [transcriptSearch, setTranscriptSearch] = useState('');
  const [showBilingual, setShowBilingual] = useState(true);
  const [manualUtterance, setManualUtterance] = useState('');
  const [editingSegId, setEditingSegId] = useState<string | null>(null);
  const [editingSegText, setEditingSegText] = useState('');
  const [highlightNoteDraft, setHighlightNoteDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [renamingSpeaker, setRenamingSpeaker] = useState<string | null>(null);
  const [renamingSpeakerValue, setRenamingSpeakerValue] = useState('');
  const [autoTitleHint, setAutoTitleHint] = useState<string | null>(null);

  // Collapsible inline audio player with timestamp seeking
  const [showAudioPlayer, setShowAudioPlayer] = useState(false);
  const [audioIsPlaying, setAudioIsPlaying] = useState(false);
  const [audioCurrentSec, setAudioCurrentSec] = useState(0);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  const translationMode = resolveTranslationMode(note);
  const isTranscribeOnly = translationMode === 'transcribe-only';
  const recordStateInfo = getMeetingRecordStateInfo(note);
  const aiStatusInfo = getMeetingAiStatusInfo(note);

  // Granola bottom floating Ask anything bar + upward expanding card
  const [askFocused, setAskFocused] = useState(false);
  const [askCardOpen, setAskCardOpen] = useState(false);
  const [askExpanded, setAskExpanded] = useState(false);
  const [showAllRecipes, setShowAllRecipes] = useState(false);
  const [showAskHistoryDropdown, setShowAskHistoryDropdown] = useState(false);
  const [showScopeMenu, setShowScopeMenu] = useState(false);
  const [askInput, setAskInput] = useState('');
  const [askScope, setAskScope] = useState<'current' | 'recent5' | 'selected' | 'customer' | 'all'>('current');
  const [askLoading, setAskLoading] = useState(false);
  const [selectedQuote, setSelectedQuote] = useState('');
  const [feedbackMap, setFeedbackMap] = useState<Record<string, 'up' | 'down'>>({});

  // Templates & AI Generation
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(templates[0]?.id || 'tpl-general');
  const [aiGenLoading, setAiGenLoading] = useState<string | null>(null);
  const [aiGenError, setAiGenError] = useState<string | null>(null);

  // Share fields
  const [shareEmail, setShareEmail] = useState('');
  const [sharePerm, setSharePerm] = useState<'view' | 'comment' | 'edit'>('view');

  // Audio upload transcription
  const audioFileRef = useRef<HTMLInputElement | null>(null);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  const manualEditorRef = useRef<HTMLTextAreaElement | null>(null);
  const askInputRef = useRef<HTMLInputElement | null>(null);
  const askScrollRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);

  const isRecording = isCurrentRecordingSession && note.recordingState === 'recording';
  const isPaused = isCurrentRecordingSession && note.recordingState === 'paused';

  // Enumerate real microphones whenever the Transcription settings dropdown opens
  useEffect(() => {
    if (!showMicMenu || typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return;
    }
    let cancelled = false;
    navigator.mediaDevices
      .enumerateDevices()
      .then((list) => {
        if (cancelled) return;
        const mics = list
          .filter((d) => d.kind === 'audioinput')
          .map((d, idx) => ({
            deviceId: d.deviceId || `mic-${idx}`,
            label: d.label || `麦克风设备 ${idx + 1}`,
          }));
        setAudioDevices(mics);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [showMicMenu]);

  const addHighlightRef = useRef<(() => void) | null>(null);

  // Close floating popovers on outside click + Cmd+J / Cmd+/ shortcuts
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setShowLangMenu(false);
        setShowMicMenu(false);
      }
      if (subtitleMenuRef.current && !subtitleMenuRef.current.contains(e.target as Node)) {
        setShowSubtitleMenu(false);
      }
    };
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setAskFocused(true);
        setAskCardOpen(true);
        window.setTimeout(() => askInputRef.current?.focus(), 20);
      } else if ((e.metaKey || e.ctrlKey) && e.key === '/') {
        e.preventDefault();
        addHighlightRef.current?.();
      }
    };
    window.addEventListener('mousedown', onClick);
    window.addEventListener('keydown', onShortcut);
    return () => {
      window.removeEventListener('mousedown', onClick);
      window.removeEventListener('keydown', onShortcut);
    };
  }, []);

  // Scroll Ask card to newest message
  useEffect(() => {
    if (askCardOpen && askScrollRef.current) {
      askScrollRef.current.scrollTop = askScrollRef.current.scrollHeight;
    }
  }, [askCardOpen, note.askHistory.length, askLoading]);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) || templates[0],
    [templates, selectedTemplateId]
  );

  const activeVersion = useMemo(
    () =>
      note.generatedVersions.find((v) => v.id === note.activeVersionId) ||
      note.generatedVersions[0] ||
      null,
    [note.generatedVersions, note.activeVersionId]
  );

  const filteredSegments = useMemo(() => {
    const q = transcriptSearch.trim().toLowerCase();
    if (!q) return note.rawTranscript;
    return note.rawTranscript.filter(
      (s) =>
        s.sourceText.toLowerCase().includes(q) ||
        (s.translatedText || '').toLowerCase().includes(q) ||
        s.speaker.toLowerCase().includes(q)
    );
  }, [note.rawTranscript, transcriptSearch]);

  const speakerSummaryList = useMemo(() => {
    const map = new Map<
      string,
      { speaker: string; count: number; highlights: number; firstTime: string; snippets: string[] }
    >();
    note.rawTranscript.forEach((seg) => {
      const existing = map.get(seg.speaker) || {
        speaker: seg.speaker,
        count: 0,
        highlights: 0,
        firstTime: seg.timeLabel,
        snippets: [],
      };
      existing.count += 1;
      if (seg.isHighlight) existing.highlights += 1;
      if (existing.snippets.length < 3 && seg.sourceText.trim()) {
        existing.snippets.push(seg.sourceText.trim());
      }
      map.set(seg.speaker, existing);
    });
    return Array.from(map.values());
  }, [note.rawTranscript]);

  const polishedParagraphs = useMemo(() => {
    if (note.rawTranscript.length === 0) return [];
    const chunks: string[] = [];
    let buffer = '';
    note.rawTranscript.forEach((seg, idx) => {
      const text = seg.sourceText.trim();
      if (!text) return;
      buffer += (buffer ? ' ' : '') + text;
      if ((idx + 1) % 2 === 0 || buffer.length > 140) {
        chunks.push(buffer);
        buffer = '';
      }
    });
    if (buffer) chunks.push(buffer);
    return chunks;
  }, [note.rawTranscript]);

  const seekToTimestamp = (sec: number) => {
    const safe = Math.max(0, Math.min(Math.max(1, note.durationSec || sec), sec));
    setShowAudioPlayer(true);
    setAudioCurrentSec(safe);
    if (audioElRef.current) {
      try {
        audioElRef.current.currentTime = safe;
        void audioElRef.current.play().catch(() => {});
        setAudioIsPlaying(true);
      } catch {
        // ignore media errors
      }
    }
  };

  const handleAutoTitle = () => {
    const candidate = suggestAutoMeetingTitle({ ...note, titleManuallyEdited: false });
    if (candidate) {
      onUpdateNote(note.id, (prev) => ({
        ...prev,
        title: candidate,
        isDraft: false,
        updatedAt: Date.now(),
      }));
      setAutoTitleHint('已根据内容生成标题');
      window.setTimeout(() => setAutoTitleHint(null), 1800);
      return;
    }
    const firstQuote =
      note.highlights[0]?.note ||
      note.rawTranscript[0]?.sourceText?.slice(0, 22) ||
      note.manualNotes.replace(/^#+\s*/gm, '').trim().slice(0, 22);
    if (firstQuote) {
      const clean = firstQuote.replace(/[，。！？、；：]+$/, '').trim();
      if (clean) {
        onUpdateNote(note.id, (prev) => ({
          ...prev,
          title: clean,
          isDraft: false,
          updatedAt: Date.now(),
        }));
        setAutoTitleHint('已根据内容生成标题');
        window.setTimeout(() => setAutoTitleHint(null), 1800);
        return;
      }
    }
    setAutoTitleHint('请先补充转写或笔记内容');
    window.setTimeout(() => setAutoTitleHint(null), 1800);
  };

  const latestUserQuestions = useMemo(
    () => note.askHistory.filter((m) => m.role === 'user').slice(-8).reverse(),
    [note.askHistory]
  );

  const copyText = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handleCopyActiveTab = () => {
    if (activeTab === 'notes') {
      copyText('header-copy', note.manualNotes || '');
    } else if (activeTab === 'transcript') {
      copyText(
        'header-copy',
        note.rawTranscript.map((s) => `[${s.timeLabel}] ${s.speaker}: ${s.sourceText}`).join('\n')
      );
    } else {
      copyText('header-copy', activeVersion?.contentMarkdown || activeVersion?.summary || '');
    }
  };

  const insertIntoManualNotes = (snippet: string) => {
    onUpdateNote(note.id, (prev) => ({
      ...prev,
      manualNotes: `${prev.manualNotes.trimEnd()}${prev.manualNotes.trim() ? '\n\n' : ''}${snippet}`,
      updatedAt: Date.now(),
    }));
    setActiveTab('notes');
  };

  const appendManualMarkdown = (prefix: string) => {
    const el = manualEditorRef.current;
    if (!el) {
      insertIntoManualNotes(prefix);
      return;
    }
    const start = el.selectionStart ?? note.manualNotes.length;
    const next = `${note.manualNotes.slice(0, start)}${prefix}${note.manualNotes.slice(start)}`;
    onUpdateNote(note.id, (prev) => ({
      ...prev,
      manualNotes: next,
      updatedAt: Date.now(),
    }));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length);
    });
  };

  const handleAddHighlight = (segment?: MeetingTranscriptSegment) => {
    const tsSec = segment ? segment.timestampSec : note.durationSec;
    const tsLabel = segment ? segment.timeLabel : formatClockMMSS(tsSec);
    const quote = segment?.sourceText || note.rawTranscript[note.rawTranscript.length - 1]?.sourceText || '';
    const mark = {
      id: `hl-${Date.now()}`,
      timestampSec: tsSec,
      timeLabel: tsLabel,
      segmentId: segment?.id,
      quote,
      note: highlightNoteDraft.trim() || '会中重点标记',
      createdAt: formatNowFull(),
    };
    onUpdateNote(note.id, (prev) => ({
      ...prev,
      highlights: [mark, ...prev.highlights],
      rawTranscript: segment
        ? prev.rawTranscript.map((s) => (s.id === segment.id ? { ...s, isHighlight: true } : s))
        : prev.rawTranscript,
      updatedAt: Date.now(),
    }));
    setHighlightNoteDraft('');
  };
  addHighlightRef.current = () => handleAddHighlight();

  const handleAddManualUtterance = async () => {
    const text = manualUtterance.trim();
    if (!text) return;
    setManualUtterance('');
    const segId = `seg-${Date.now()}`;
    const newSeg: MeetingTranscriptSegment = {
      id: segId,
      speaker: '发言人 A',
      timeLabel: formatNowHHMM(),
      timestampSec: note.durationSec,
      lang: note.sourceLang,
      sourceText: text,
    };
    onUpdateNote(note.id, (prev) => ({
      ...prev,
      rawTranscript: [...prev.rawTranscript, newSeg],
      updatedAt: Date.now(),
    }));

    if (note.enableLiveTranslation && note.sourceLang !== note.targetLang) {
      try {
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            sourceLang: note.sourceLang,
            targetLang: note.targetLang,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as { translation?: string };
          if (data.translation) {
            onUpdateNote(note.id, (prev) => ({
              ...prev,
              rawTranscript: prev.rawTranscript.map((s) =>
                s.id === segId ? { ...s, translatedText: data.translation } : s
              ),
              updatedAt: Date.now(),
            }));
          }
        }
      } catch {
        // translation failure must never drop transcript
      }
    }
  };

  const handleAudioFileUpload = async (file: File) => {
    if (file.size > 15 * 1024 * 1024) {
      setUploadStatus('文件超过 15MB 限制，请压缩或在「全部文件」分段处理。');
      return;
    }
    const estMinutes = Math.max(1, Math.ceil(file.size / (1024 * 1024)));
    const sessionKey = `upload-${note.id}-${file.name}-${file.size}`;
    if (!note.billedSessionKeys?.includes(sessionKey) && estMinutes > availableMinutes) {
      setUploadStatus(`额度不足（预计需要 ${estMinutes} 分钟），已保留原文件，可充值后再转写。`);
      return;
    }

    setUploadingAudio(true);
    setUploadStatus('正在转写音频内容...');
    try {
      const reader = new FileReader();
      const base64 = await new Promise<string>((resolve, reject) => {
        reader.onload = () => {
          const res = String(reader.result || '');
          resolve(res.split(',')[1] || '');
        };
        reader.onerror = () => reject(new Error('文件读取失败'));
        reader.readAsDataURL(file);
      });
      const resp = await fetch('/api/meeting-notes/transcribe-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: file.type || 'audio/mp3',
          fileName: file.name,
        }),
      });
      const data = (await resp.json()) as { transcript?: string; error?: string };
      if (!resp.ok || !data.transcript) {
        setUploadStatus(data.error || '转写失败，原文件已保留，可稍后重试。');
        return;
      }

      onDeductMinutes(note.id, estMinutes, sessionKey, `音频转写 · ${file.name}`);
      const seg: MeetingTranscriptSegment = {
        id: `seg-file-${Date.now()}`,
        speaker: '未知发言人',
        timeLabel: formatNowHHMM(),
        timestampSec: note.durationSec,
        lang: note.sourceLang,
        sourceText: data.transcript,
      };
      onUpdateNote(note.id, (prev) => ({
        ...prev,
        rawTranscript: [...prev.rawTranscript, seg],
        billedSessionKeys: [...(prev.billedSessionKeys || []), sessionKey],
        updatedAt: Date.now(),
      }));
      setUploadStatus(`已完成「${file.name}」转写并加入原文记录。`);
      setActiveTab('transcript');
    } catch (err) {
      setUploadStatus(err instanceof Error ? err.message : '音频转写失败，请重试。');
    } finally {
      setUploadingAudio(false);
    }
  };

  const buildMeetingContext = (scopeOverride?: typeof askScope): string => {
    const scope = scopeOverride || askScope;
    const segs = scope === 'recent5' ? note.rawTranscript.slice(-6) : note.rawTranscript;

    const lines = [
      `会议标题：${note.title}（${note.dateLabel} ${note.timeLabel}）`,
      scope === 'selected' && selectedQuote ? `用户选中文本：${selectedQuote}` : '',
      note.manualNotes.trim() ? `人工笔记：\n${note.manualNotes.trim()}` : '',
      note.highlights.length > 0
        ? `重点标记：\n${note.highlights.map((h) => `[${h.timeLabel}] ${h.note} — ${h.quote || ''}`).join('\n')}`
        : '',
      segs.length > 0
        ? `转写记录：\n${segs
            .map((s) => `[${s.timeLabel}] ${s.speaker}: ${s.sourceText}${s.translatedText ? ` (译: ${s.translatedText})` : ''}`)
            .join('\n')}`
        : '（当前暂无语音转写文本）',
    ];
    return lines.filter(Boolean).join('\n\n');
  };

  const buildKnowledgeContext = (): string => {
    if (askScope !== 'all' && askScope !== 'customer') return '';
    const related = allNotes.filter((n) => !n.inTrash && n.id !== note.id);
    return related
      .slice(0, 8)
      .map(
        (n) =>
          `[来源ID:${n.id}] ${n.title}（${n.dateLabel} ${n.timeLabel}）\n笔记：${n.manualNotes.slice(0, 220)}\n转写摘要：${n.rawTranscript
            .map((s) => `[${s.timeLabel}] ${s.sourceText}`)
            .join(' ')
            .slice(0, 420)}`
      )
      .join('\n---\n');
  };

  const handleAsk = async (question: string, quickAction?: string) => {
    const cleanQ = question.trim();
    if (!cleanQ || askLoading) return;
    setAskInput('');
    setAskFocused(true);
    setAskCardOpen(true);
    setShowAllRecipes(false);

    const scopeLabel = SCOPE_LABELS[askScope];
    const userMsg: AskVamxMessage = {
      id: `ask-u-${Date.now()}`,
      role: 'user',
      content: cleanQ,
      createdAt: formatNowHHMM(),
      scopeLabel,
      quickAction,
    };

    onUpdateNote(note.id, (prev) => ({
      ...prev,
      askHistory: [...prev.askHistory, userMsg],
      updatedAt: Date.now(),
    }));

    setAskLoading(true);
    try {
      const resp = await fetch('/api/ask-vamx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: cleanQ,
          scopeLabel,
          quickAction,
          meetingContext: buildMeetingContext(),
          knowledgeBaseContext: buildKnowledgeContext(),
          history: note.askHistory.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = (await resp.json()) as {
        answer?: string;
        dataCutoffLabel?: string;
        infoSufficient?: boolean;
        statusFlags?: string[];
        citations?: AskVamxMessage['citations'];
        suggestedFollowUps?: string[];
        error?: string;
      };
      if (!resp.ok || data.error) {
        const errMsg: AskVamxMessage = {
          id: `ask-e-${Date.now()}`,
          role: 'assistant',
          content: data.error || 'Ask VAMX 暂时不可用，不影响实时录音与转写。',
          createdAt: formatNowHHMM(),
          error: data.error || '请求失败',
        };
        onUpdateNote(note.id, (prev) => ({
          ...prev,
          askHistory: [...prev.askHistory, errMsg],
          updatedAt: Date.now(),
        }));
      } else {
        const botMsg: AskVamxMessage = {
          id: `ask-a-${Date.now()}`,
          role: 'assistant',
          content: data.answer || '',
          createdAt: formatNowHHMM(),
          scopeLabel,
          dataCutoffLabel: data.dataCutoffLabel,
          infoSufficient: data.infoSufficient,
          statusFlags: data.statusFlags,
          citations: data.citations || [],
          suggestedFollowUps: data.suggestedFollowUps || [],
        };
        onUpdateNote(note.id, (prev) => ({
          ...prev,
          askHistory: [...prev.askHistory, botMsg],
          updatedAt: Date.now(),
        }));
      }
    } catch {
      const errMsg: AskVamxMessage = {
        id: `ask-e-${Date.now()}`,
        role: 'assistant',
        content: '网络连接异常，问题已保留，不会影响实时录音与转写。',
        createdAt: formatNowHHMM(),
        error: '网络异常',
      };
      onUpdateNote(note.id, (prev) => ({
        ...prev,
        askHistory: [...prev.askHistory, errMsg],
        updatedAt: Date.now(),
      }));
    } finally {
      setAskLoading(false);
    }
  };

  const handleGenerateAi = async (mode: 'enhanced' | 'minutes' | 'mindmap') => {
    const hasContent =
      note.rawTranscript.length > 0 ||
      note.manualNotes.trim().length > 0 ||
      note.highlights.length > 0;
    if (!hasContent) {
      setAiGenError('当前还没有转写内容、笔记或重点标记，请先记录内容后再生成。');
      setActiveTab('ai-minutes');
      return;
    }

    setAiGenError(null);
    setAiGenLoading(mode);
    setActiveTab('ai-minutes');
    if (mode === 'enhanced') setAiSubTab('enhanced');
    else if (mode === 'minutes') setAiSubTab('minutes');
    else if (mode === 'mindmap') setAiSubTab('mindmap');

    if (mode === 'minutes' || mode === 'enhanced') {
      onUpdateNote(note.id, (prev) => ({ ...prev, aiStatus: 'generating-minutes' }));
    }

    const transcriptText = note.rawTranscript
      .map((s) => `[${s.timeLabel}] ${s.speaker}: ${s.sourceText}`)
      .join('\n');
    const highlightsText = note.highlights
      .map((h) => `[${h.timeLabel}] ${h.note} | 原文: ${h.quote || ''}`)
      .join('\n');
    const askSummaryText = note.askHistory
      .filter((m) => m.role === 'assistant' && !m.error)
      .slice(-3)
      .map((m) => m.content)
      .join('\n');

    try {
      const resp = await fetch('/api/meeting-notes/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          meetingTitle: note.title,
          dateLabel: `${note.dateLabel} ${note.timeLabel}`,
          manualNotes: note.manualNotes,
          transcriptText,
          highlightsText,
          askSummaryText,
          templateName: selectedTemplate?.name,
          templatePrompt: selectedTemplate?.promptInstruction,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || data.error) {
        const cleanErr = sanitizeUserError(data.error, 'AI 整理暂时不可用，原始记录已完整保留，可稍后重试。');
        setAiGenError(cleanErr);
        onUpdateNote(note.id, (prev) => ({ ...prev, aiStatus: 'failed', aiStatusError: cleanErr }));
        return;
      }

      const actions: MeetingActionItem[] = Array.isArray(data.actionItems)
        ? data.actionItems.map((a: { task: string; owner?: string; deadline?: string; sourceTimestamp?: string; sourceQuote?: string }, idx: number) => ({
            id: `act-${Date.now()}-${idx}`,
            task: a.task || '',
            owner: a.owner || '待确认',
            deadline: a.deadline || '待确认',
            status: '待处理',
            sourceTimestamp: a.sourceTimestamp,
            sourceQuote: a.sourceQuote,
            sourceMeetingId: note.id,
            sourceMeetingTitle: note.title,
          }))
        : [];

      const newVer: GeneratedNoteVersion = {
        id: `ver-${Date.now()}`,
        templateId: selectedTemplate?.id || 'tpl-general',
        templateName: selectedTemplate?.name || '通用会议模板',
        createdAt: formatNowFull(),
        kind: mode === 'enhanced' ? 'enhanced' : 'minutes',
        contentMarkdown: data.contentMarkdown || '',
        summary: data.summary || '',
        goal: data.goal,
        topics: Array.isArray(data.topics) ? data.topics : [],
        viewpoints: Array.isArray(data.viewpoints) ? data.viewpoints : [],
        keyConclusions: Array.isArray(data.keyConclusions) ? data.keyConclusions : [],
        confirmedDecisions: Array.isArray(data.confirmedDecisions) ? data.confirmedDecisions : [],
        pendingQuestions: Array.isArray(data.pendingQuestions) ? data.pendingQuestions : [],
        risks: Array.isArray(data.risks) ? data.risks : [],
        actionItems: actions,
        mindMap: data.mindMap,
      };

      onUpdateNote(note.id, (prev) => ({
        ...prev,
        generatedVersions: [newVer, ...prev.generatedVersions],
        activeVersionId: newVer.id,
        actionItems: actions.length > 0 ? actions : prev.actionItems,
        mindMap: data.mindMap || prev.mindMap,
        aiStatus: 'minutes-ready',
        aiStatusError: undefined,
        updatedAt: Date.now(),
      }));
    } catch {
      const cleanErr = '网络异常导致 AI 生成中断，原始笔记与转写未受影响，请重试。';
      setAiGenError(cleanErr);
      onUpdateNote(note.id, (prev) => ({ ...prev, aiStatus: 'failed', aiStatusError: cleanErr }));
    } finally {
      setAiGenLoading(null);
    }
  };

  const handleDownloadExport = (kind: 'transcript' | 'manual' | 'ai' | 'actions' | 'json') => {
    let content = '';
    let ext = 'md';
    if (kind === 'transcript') {
      content = note.rawTranscript
        .map((s) => `[${s.timeLabel}] ${s.speaker}: ${s.sourceText}${s.translatedText ? `\n  译文: ${s.translatedText}` : ''}`)
        .join('\n\n');
      ext = 'txt';
    } else if (kind === 'manual') {
      content = note.manualNotes;
    } else if (kind === 'ai') {
      content = activeVersion?.contentMarkdown || activeVersion?.summary || '暂无已生成的 AI 纪要版本';
    } else if (kind === 'actions') {
      content = note.actionItems
        .map((a) => `- [${a.status}] ${a.task} | 负责人: ${a.owner} | 截止: ${a.deadline}`)
        .join('\n');
    } else {
      content = JSON.stringify(note, null, 2);
      ext = 'json';
    }
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${note.title.replace(/\s+/g, '_')}_${kind}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const srcMeta = SOURCE_META[note.source];
  const featuredRecipes = IN_MEETING_QUICK_COMMANDS.slice(0, 4);
  const segmentedActiveCount = Math.round(((isRecording ? audioLevel : 0) / 100) * 8);

  return (
    <div className="relative flex flex-col min-h-[calc(100vh-3.5rem)] bg-[#F6F8FC] text-slate-900">
      {/* Hidden audio upload input (shared by toolbar & Ask paperclip) */}
      <input
        ref={audioFileRef}
        type="file"
        accept="audio/*,video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleAudioFileUpload(file);
          e.target.value = '';
        }}
      />

      {/* Calm Distraction-Free Action Header */}
      <header className="sticky top-0 z-20 px-5 sm:px-8 h-12 bg-white/95 backdrop-blur-md border-b border-slate-200/70 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            title="返回会议首页"
            className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 text-xs font-medium inline-flex items-center gap-1 transition-colors shrink-0"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>返回</span>
          </button>
          <span className="hidden sm:inline text-xs text-slate-400 shrink-0">
            {srcMeta.label}
          </span>
          {mediaFolders && mediaFolders.length > 0 && (
            <select
              value={note.folderId}
              onChange={(e) =>
                onUpdateNote(note.id, (prev) => ({
                  ...prev,
                  folderId: e.target.value,
                  updatedAt: Date.now(),
                }))
              }
              title="所属共享文件夹"
              className="hidden sm:inline-block h-7 px-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-medium text-slate-700 hover:border-slate-300 focus:outline-none focus:border-[#2563EB] max-w-[150px] truncate cursor-pointer"
            >
              {mediaFolders
                .filter((f) => f.id !== 'folder-all')
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
            </select>
          )}
          {note.recoverySavedAt && (
            <span className="hidden md:inline text-[11px] text-slate-400 shrink-0">
              已保存 {note.recoverySavedAt}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {note.billedMinutes > 0 && (
            <span className="hidden sm:inline px-2 py-0.5 rounded-md bg-[#EEF4FF] text-[#2563EB] text-[11px] font-mono font-semibold tabular-nums">
              -{note.billedMinutes} 分钟
            </span>
          )}
          <button
            type="button"
            onClick={() =>
              onUpdateNote(note.id, (prev) => ({
                ...prev,
                starred: !prev.starred,
                updatedAt: Date.now(),
              }))
            }
            className="h-8 w-8 rounded-lg border border-transparent hover:border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-400 hover:text-slate-700 transition-colors"
            title="收藏"
          >
            <Star className={`w-3.5 h-3.5 ${note.starred ? 'text-amber-400 fill-amber-400' : ''}`} />
          </button>

          {/* Unified Subtitle & Floating Assistant Menu */}
          <div className="relative" ref={subtitleMenuRef}>
            <button
              type="button"
              onClick={() => setShowSubtitleMenu((v) => !v)}
              className={`h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-colors border ${
                subtitleOverlayMode || showSubtitleFloat || showRecorderFloat || floatingMode !== 'hidden'
                  ? 'bg-[#EEF4FF] border-blue-200 text-[#2563EB]'
                  : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
              title="字幕展示与悬浮助手"
            >
              <Subtitles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">字幕</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>

            {showSubtitleMenu && (
              <div className="absolute right-0 top-10 w-52 rounded-xl bg-white border border-slate-200 shadow-2xl py-1.5 z-50 text-xs">
                <div className="px-3 py-1 text-[10px] font-medium text-slate-400">字幕展示方式</div>
                <button
                  type="button"
                  onClick={() => {
                    setSubtitleOverlayMode('source');
                    setShowSubtitleMenu(false);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-slate-50 text-slate-700"
                >
                  原文展示
                </button>
                {!isTranscribeOnly && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSubtitleOverlayMode('target');
                        setShowSubtitleMenu(false);
                      }}
                      className="w-full px-3 py-1.5 text-left hover:bg-slate-50 text-slate-700"
                    >
                      译文展示
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSubtitleOverlayMode('bilingual');
                        setShowSubtitleMenu(false);
                      }}
                      className="w-full px-3 py-1.5 text-left hover:bg-slate-50 text-slate-700"
                    >
                      双语对照
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSubtitleOverlayMode('focus');
                    setShowSubtitleMenu(false);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-slate-50 text-slate-700"
                >
                  专注阅读
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubtitleOverlayMode('projection');
                    setShowSubtitleMenu(false);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-slate-50 text-slate-700"
                >
                  全屏投屏
                </button>

                <div className="my-1.5 border-t border-slate-100" />
                <div className="px-3 py-1 text-[10px] font-medium text-slate-400">悬浮助手（可同时开启）</div>
                <button
                  type="button"
                  onClick={() => {
                    if (onToggleRecorderFloat) onToggleRecorderFloat(!showRecorderFloat);
                    else onOpenFloating(floatingMode === 'controls' ? 'hidden' : 'controls');
                    setShowSubtitleMenu(false);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center justify-between text-slate-700"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Mic className="w-3.5 h-3.5 text-slate-400" />
                    录音悬浮助手
                  </span>
                  {(showRecorderFloat || floatingMode === 'controls') && (
                    <Check className="w-3.5 h-3.5 text-[#2563EB]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onToggleSubtitleFloat) onToggleSubtitleFloat(!showSubtitleFloat);
                    else onOpenFloating(floatingMode === 'transcript' ? 'hidden' : 'transcript');
                    setShowSubtitleMenu(false);
                  }}
                  className="w-full px-3 py-1.5 text-left hover:bg-slate-50 flex items-center justify-between text-slate-700"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <PictureInPicture2 className="w-3.5 h-3.5 text-slate-400" />
                    独立字幕浮窗
                  </span>
                  {(showSubtitleFloat || floatingMode === 'transcript') && (
                    <Check className="w-3.5 h-3.5 text-[#2563EB]" />
                  )}
                </button>
              </div>
            )}
          </div>

          {/* Opt-in Meeting Collaboration Button */}
          {onEnableCollaboration && (
            <button
              type="button"
              onClick={() => setShowCollabDrawer(true)}
              className={`h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-colors border ${
                note.collaborationEnabled && linkedRoom?.status !== '已结束'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
              title="会议协作（扫码看字幕 / 人工同传）"
            >
              <Radio className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {note.collaborationEnabled && linkedRoom?.status !== '已结束'
                  ? `协作中${linkedRoom?.members?.length ? ` (${linkedRoom.members.length})` : ''}`
                  : linkedRoom?.members?.length
                  ? `成员 (${linkedRoom.members.length})`
                  : '协作 / 成员'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 inline-flex items-center gap-1 transition-colors"
            title="共享记录"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">共享</span>
          </button>
          <button
            type="button"
            onClick={() => handleGenerateAi('minutes')}
            disabled={Boolean(aiGenLoading)}
            className="h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{aiGenLoading ? '整理中...' : '生成纪要'}</span>
          </button>
        </div>
      </header>

      {/* Calm Distraction-Free Document Canvas */}
      <main className="flex-1 w-full max-w-[780px] mx-auto px-6 sm:px-10 pt-8 pb-16 space-y-5">
        {/* Editable Display Title + Auto Title + Clearly Separated Recording State vs AI Status */}
        <div className="space-y-1">
          <div className="flex items-start gap-2.5">
            <input
              type="text"
              value={note.title}
              onChange={(e) =>
                onUpdateNote(note.id, (prev) => ({
                  ...prev,
                  title: e.target.value,
                  titleManuallyEdited: true,
                  isDraft: false,
                  updatedAt: Date.now(),
                }))
              }
              placeholder="输入记录标题..."
              className="flex-1 min-w-0 text-2xl sm:text-[26px] font-bold text-slate-900 placeholder:text-slate-300 bg-transparent border-none focus:outline-none tracking-tight leading-snug"
            />
            <button
              type="button"
              onClick={handleAutoTitle}
              title="根据原文与重点自动提炼标题"
              className="mt-1 h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-[#EEF4FF] hover:border-blue-200 hover:text-[#2563EB] text-slate-500 text-[11px] font-medium inline-flex items-center gap-1 shrink-0 transition-colors"
            >
              <Sparkles className="w-3 h-3" />
              <span>{autoTitleHint || '自动标题'}</span>
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
            <span>{note.dateLabel} · {note.timeLabel}</span>
            {note.durationSec > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums font-mono">{formatClockMMSS(note.durationSec)}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className={recordStateInfo.colorClass}>
              {recordStateInfo.label}
              {(isRecording || isPaused) ? ` ${formatClockMMSS(note.durationSec)}` : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span className={aiStatusInfo.colorClass}>{aiStatusInfo.label}</span>
          </div>
        </div>

        {/* Compact VAMX Segmented Toolbar */}
        <div ref={toolbarRef} className="relative flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-100">
          {/* Left: [ 我的笔记 | 转写记录 | AI 纪要 ] + Language Select */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200/70">
              <button
                type="button"
                onClick={() => setActiveTab('notes')}
                className={`h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  activeTab === 'notes'
                    ? 'bg-white text-[#2563EB] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>我的笔记</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('transcript')}
                className={`h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  activeTab === 'transcript'
                    ? 'bg-white text-[#2563EB] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Quote className="w-3.5 h-3.5" />
                <span>转写记录{note.rawTranscript.length > 0 ? ` (${note.rawTranscript.length})` : ''}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ai-minutes')}
                className={`h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  activeTab === 'ai-minutes'
                    ? 'bg-white text-[#2563EB] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI 纪要</span>
              </button>
            </div>

            {/* Unified 4-Mode Language & Translation Popover (Progressive Disclosure) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowLangMenu((v) => !v);
                  setShowMicMenu(false);
                }}
                className="h-8 px-3 rounded-full bg-white border border-slate-200/90 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 shadow-2xs transition-colors"
                title="语言与实时翻译设置"
              >
                <Languages className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  {translationMode === 'transcribe-only'
                    ? `${getRecordLangShort(note.sourceLang)} · 仅转写`
                    : translationMode === 'bilingual'
                    ? `${getRecordLangShort(note.bilingualPair?.[0] || 'zh')} ↔ ${getRecordLangShort(note.bilingualPair?.[1] || 'en')}`
                    : translationMode === 'multilingual'
                    ? `多语言 → ${(note.targetLangs || [note.targetLang]).map((c) => getRecordLangShort(c)).join('/')}`
                    : `${getRecordLangShort(note.sourceLang)} → ${getRecordLangShort(note.targetLang)}`}
                </span>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </button>

              {showLangMenu && (
                <div className="absolute left-0 top-10 w-72 rounded-2xl bg-white border border-slate-200 shadow-2xl p-3.5 space-y-3 z-40 text-xs">
                  <div className="space-y-1.5">
                    <div className="text-[10.5px] font-semibold text-slate-500">语言处理模式</div>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: 'transcribe-only', label: '仅转写' },
                          { id: 'fixed', label: '固定语言翻译' },
                          { id: 'bilingual', label: '双向互译' },
                          { id: 'multilingual', label: '多语言翻译' },
                        ] as Array<{ id: TranslationMode; label: string }>
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            const nextEnable = m.id !== 'transcribe-only';
                            saveLanguagePrefs({ translationMode: m.id });
                            onUpdateNote(note.id, (prev) => ({
                              ...prev,
                              translationMode: m.id,
                              enableLiveTranslation: nextEnable,
                              bilingualPair: prev.bilingualPair || ['zh', 'en'],
                              targetLangs: prev.targetLangs || ['zh', 'en'],
                              updatedAt: Date.now(),
                            }));
                          }}
                          className={`h-7 px-2 rounded-lg text-[11px] font-medium border transition-colors ${
                            translationMode === m.id
                              ? 'bg-[#EEF4FF] border-[#2563EB] text-[#2563EB]'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Mode-specific controls (progressive disclosure) */}
                  {translationMode === 'transcribe-only' && (
                    <div className="space-y-1">
                      <div className="text-[10.5px] font-medium text-slate-500">识别语言</div>
                      <select
                        value={note.sourceLang}
                        onChange={(e) => {
                          const val = e.target.value;
                          saveLanguagePrefs({ sourceLang: val });
                          onUpdateNote(note.id, (prev) => ({
                            ...prev,
                            sourceLang: val,
                            updatedAt: Date.now(),
                          }));
                        }}
                        className="w-full h-8 px-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-800"
                      >
                        {RECORD_LANGUAGE_OPTIONS.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <p className="text-[10.5px] text-slate-400">
                        说什么语言即记录什么语言，不产生翻译费用。
                      </p>
                    </div>
                  )}

                  {translationMode === 'fixed' && (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <div className="text-[10.5px] font-medium text-slate-500">识别语言</div>
                        <select
                          value={note.sourceLang}
                          onChange={(e) => {
                            const val = e.target.value;
                            saveLanguagePrefs({ sourceLang: val });
                            onUpdateNote(note.id, (prev) => ({
                              ...prev,
                              sourceLang: val,
                              updatedAt: Date.now(),
                            }));
                          }}
                          className="w-full h-8 px-2 rounded-lg bg-slate-50 border border-slate-200 text-slate-800"
                        >
                          {RECORD_LANGUAGE_OPTIONS.map((opt) => (
                            <option key={opt.code} value={opt.code}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <div className="text-[10.5px] font-medium text-slate-500">目标译文</div>
                        <select
                          value={note.targetLang}
                          onChange={(e) => {
                            const val = e.target.value;
                            saveLanguagePrefs({ targetLang: val });
                            onUpdateNote(note.id, (prev) => ({
                              ...prev,
                              targetLang: val,
                              updatedAt: Date.now(),
                            }));
                          }}
                          className="w-full h-8 px-2 rounded-lg bg-slate-50 border border-slate-200 text-slate-800"
                        >
                          {TARGET_LANGUAGE_OPTIONS.map((opt) => (
                            <option key={opt.code} value={opt.code}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {translationMode === 'bilingual' && (
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <div className="text-[10.5px] font-medium text-slate-500">语言 A</div>
                        <select
                          value={note.bilingualPair?.[0] || 'zh'}
                          onChange={(e) => {
                            const pair: [string, string] = [e.target.value, note.bilingualPair?.[1] || 'en'];
                            saveLanguagePrefs({ bilingualPair: pair });
                            onUpdateNote(note.id, (prev) => ({
                              ...prev,
                              sourceLang: 'auto',
                              bilingualPair: pair,
                              targetLang: pair[1],
                              updatedAt: Date.now(),
                            }));
                          }}
                          className="w-full h-8 px-2 rounded-lg bg-slate-50 border border-slate-200 text-slate-800"
                        >
                          {TARGET_LANGUAGE_OPTIONS.map((opt) => (
                            <option key={opt.code} value={opt.code}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <div className="text-[10.5px] font-medium text-slate-500">语言 B</div>
                        <select
                          value={note.bilingualPair?.[1] || 'en'}
                          onChange={(e) => {
                            const pair: [string, string] = [note.bilingualPair?.[0] || 'zh', e.target.value];
                            saveLanguagePrefs({ bilingualPair: pair });
                            onUpdateNote(note.id, (prev) => ({
                              ...prev,
                              sourceLang: 'auto',
                              bilingualPair: pair,
                              targetLang: pair[1],
                              updatedAt: Date.now(),
                            }));
                          }}
                          className="w-full h-8 px-2 rounded-lg bg-slate-50 border border-slate-200 text-slate-800"
                        >
                          {TARGET_LANGUAGE_OPTIONS.map((opt) => (
                            <option key={opt.code} value={opt.code}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {translationMode === 'multilingual' && (
                    <div className="space-y-1.5">
                      <div className="text-[10.5px] font-medium text-slate-500">
                        自动识别多语发言，选择输出译文语言
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {TARGET_LANGUAGE_OPTIONS.slice(0, 6).map((opt) => {
                          const current = note.targetLangs || [note.targetLang];
                          const checked = current.includes(opt.code);
                          return (
                            <button
                              key={opt.code}
                              type="button"
                              onClick={() => {
                                const next = checked
                                  ? current.filter((c) => c !== opt.code)
                                  : [...current, opt.code];
                                const finalLangs = next.length > 0 ? next : [opt.code];
                                saveLanguagePrefs({ targetLangs: finalLangs, targetLang: finalLangs[0] });
                                onUpdateNote(note.id, (prev) => ({
                                  ...prev,
                                  sourceLang: 'auto',
                                  targetLangs: finalLangs,
                                  targetLang: finalLangs[0],
                                  updatedAt: Date.now(),
                                }));
                              }}
                              className={`px-2 py-0.5 rounded-md text-[11px] border ${
                                checked
                                  ? 'bg-[#EEF4FF] border-[#2563EB] text-[#2563EB] font-medium'
                                  : 'bg-slate-50 border-slate-200 text-slate-600'
                              }`}
                            >
                              {opt.short}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Translation-only settings hidden in transcribe-only mode */}
                  {!isTranscribeOnly && (
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <label className="flex items-center justify-between gap-2 cursor-pointer">
                        <span className="text-slate-700">转写区显示双语对照</span>
                        <input
                          type="checkbox"
                          checked={showBilingual}
                          onChange={(e) => setShowBilingual(e.target.checked)}
                          className="rounded border-slate-300 text-[#2563EB]"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 cursor-pointer">
                        <span className="text-slate-700">自动朗读译文</span>
                        <input
                          type="checkbox"
                          checked={Boolean(note.autoReadTts)}
                          onChange={(e) => {
                            saveLanguagePrefs({ autoReadTts: e.target.checked });
                            onUpdateNote(note.id, (prev) => ({
                              ...prev,
                              autoReadTts: e.target.checked,
                              updatedAt: Date.now(),
                            }));
                          }}
                          className="rounded border-slate-300 text-[#2563EB]"
                        />
                      </label>
                    </div>
                  )}

                  {/* Hotwords / Glossary */}
                  <div className="pt-2 border-t border-slate-100 space-y-1">
                    <div className="text-[10.5px] font-medium text-slate-500">热词与专业术语（逗号分隔）</div>
                    <input
                      type="text"
                      value={glossaryDraft}
                      onChange={(e) => setGlossaryDraft(e.target.value)}
                      onBlur={() => {
                        const hints = glossaryDraft
                          .split(/[,，、]/)
                          .map((s) => s.trim())
                          .filter(Boolean);
                        saveLanguagePrefs({ glossaryHints: hints });
                        onUpdateNote(note.id, (prev) => ({
                          ...prev,
                          glossaryHints: hints,
                          updatedAt: Date.now(),
                        }));
                      }}
                      placeholder="如：VAMX，半导体，BOM"
                      className="w-full h-7 px-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] focus:outline-none focus:border-[#2563EB]"
                    />
                    <p className="text-[10px] text-slate-400">
                      会中切换语言不会影响此前已生成的原文与译文。
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Audio Player Toggle, Copy, Search, Live Green Waveform Pill [ ||||| v | ■ ] */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowAudioPlayer((v) => !v)}
              title={showAudioPlayer ? '收起原始音视频播放器' : '展开原始音视频播放器'}
              className={`h-8 w-8 rounded-full border flex items-center justify-center shadow-2xs transition-colors ${
                showAudioPlayer || audioIsPlaying
                  ? 'bg-[#EEF4FF] border-[#2563EB]/40 text-[#2563EB]'
                  : 'bg-white border-slate-200/90 hover:bg-slate-50 text-slate-500'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleCopyActiveTab}
              title="复制当前内容"
              className="h-8 w-8 rounded-full bg-white border border-slate-200/90 hover:bg-slate-50 flex items-center justify-center text-slate-500 shadow-2xs transition-colors"
            >
              {copiedId === 'header-copy' ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowSearchBar((v) => !v);
                setActiveTab('transcript');
              }}
              title="搜索转写"
              className={`h-8 w-8 rounded-full border flex items-center justify-center shadow-2xs transition-colors ${
                showSearchBar
                  ? 'bg-[#EEF4FF] border-blue-200 text-[#2563EB]'
                  : 'bg-white border-slate-200/90 hover:bg-slate-50 text-slate-500'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
            </button>

            {/* Granola Signature Green Live Waveform Pill + Transcription Settings Dropdown */}
            <div className="relative flex items-center h-8 rounded-full bg-white border border-slate-200/90 shadow-2xs pl-2.5 pr-1 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setShowMicMenu((v) => !v);
                  setShowLangMenu(false);
                }}
                className="flex items-center gap-1.5 h-full pr-1 hover:opacity-80 transition-opacity"
                title="音频与转写设置"
              >
                <span className="flex items-center gap-[2px] h-3.5">
                  {audioBars.slice(0, 6).map((h, i) => (
                    <span
                      key={i}
                      className={`w-[2.5px] rounded-full transition-all duration-75 ${
                        isRecording ? 'bg-emerald-500' : 'bg-slate-300'
                      }`}
                      style={{ height: `${isRecording ? Math.max(24, Math.min(100, h)) : 32}%` }}
                    />
                  ))}
                </span>
                <ChevronDown className="w-3 h-3 text-slate-400" />
              </button>

              {!isRecording && !isPaused ? (
                <button
                  type="button"
                  onClick={() => void onStartRecording(note.id, note.audioSourceMode)}
                  className="h-6 px-2.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-medium inline-flex items-center gap-1 transition-colors"
                >
                  <Mic className="w-3 h-3 text-emerald-300" />
                  <span>开始</span>
                </button>
              ) : (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={isRecording ? onPauseRecording : onResumeRecording}
                    title={isRecording ? '暂停录音' : '继续录音'}
                    className="h-6 w-6 rounded-full hover:bg-slate-100 text-slate-600 flex items-center justify-center transition-colors"
                  >
                    {isRecording ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
                  </button>
                  <button
                    type="button"
                    onClick={onEndRecording}
                    title="结束录音"
                    className="h-6 w-6 rounded-full bg-slate-200/90 hover:bg-slate-300 text-slate-800 flex items-center justify-center transition-colors"
                  >
                    <Square className="w-2.5 h-2.5 fill-current" />
                  </button>
                </div>
              )}

              {/* Granola Screenshot 5: Transcription Settings Dropdown */}
              {showMicMenu && (
                <div className="absolute right-0 top-10 w-[268px] rounded-2xl bg-white border border-slate-200/90 shadow-[0_12px_40px_rgba(0,0,0,0.12)] py-2 z-50 text-xs">
                  <div className="px-3 pb-1.5 text-[10px] font-medium text-slate-400">转写与音频设置</div>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenFloating('transcript');
                      setShowMicMenu(false);
                    }}
                    className="w-full px-3 py-2 hover:bg-slate-50 flex items-center gap-2 text-slate-800 font-medium"
                  >
                    <Quote className="w-3.5 h-3.5 text-slate-500" />
                    打开悬浮转写窗
                  </button>

                  <div className="my-1.5 border-t border-slate-100" />

                  {/* Live Segmented Microphone Level Bar */}
                  <div className="px-3 py-1.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>麦克风电平</span>
                      <span className="font-mono tabular-nums text-[10px]">
                        {isRecording ? `${audioLevel}%` : '待机'}
                      </span>
                    </div>
                    <div className="grid grid-cols-8 gap-1">
                      {Array.from({ length: 8 }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`h-1.5 rounded-full transition-colors duration-75 ${
                            idx < segmentedActiveCount ? 'bg-emerald-500' : 'bg-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Auto + Real Enumerated Microphones */}
                  <div className="py-1 max-h-40 overflow-y-auto">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDeviceId('auto');
                        onUpdateNote(note.id, (prev) => ({
                          ...prev,
                          audioSourceMode: 'mic+system',
                          updatedAt: Date.now(),
                        }));
                      }}
                      className="w-full px-3 py-1.5 hover:bg-slate-50 flex items-start gap-2 text-left"
                    >
                      <Check
                        className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                          selectedDeviceId === 'auto' ? 'text-slate-900 opacity-100' : 'opacity-0'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="text-slate-800 font-medium">Auto</div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {note.micDeviceName || '自动匹配麦克风 + 系统音频'}
                        </div>
                      </div>
                    </button>

                    {audioDevices.map((dev) => (
                      <button
                        key={dev.deviceId}
                        type="button"
                        onClick={() => {
                          setSelectedDeviceId(dev.deviceId);
                          onUpdateNote(note.id, (prev) => ({
                            ...prev,
                            micDeviceName: dev.label,
                            audioSourceMode: 'mic',
                            updatedAt: Date.now(),
                          }));
                        }}
                        className="w-full px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-left"
                      >
                        <Check
                          className={`w-3.5 h-3.5 shrink-0 ${
                            selectedDeviceId === dev.deviceId ? 'text-slate-900 opacity-100' : 'opacity-0'
                          }`}
                        />
                        <span className="truncate text-slate-700">{dev.label}</span>
                      </button>
                    ))}
                  </div>

                  {/* Audio Capture Source Mode */}
                  <div className="my-1.5 border-t border-slate-100" />
                  <div className="px-3 py-1 text-[10px] font-medium text-slate-400">采集源模式</div>
                  <div className="px-2 pb-1 flex flex-wrap gap-1">
                    {(
                      [
                        { id: 'mic', label: '仅麦克风' },
                        { id: 'system', label: '系统音频' },
                        { id: 'mic+system', label: '麦克风+系统' },
                        { id: 'hardware', label: '录音硬件' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() =>
                          onUpdateNote(note.id, (prev) => ({
                            ...prev,
                            audioSourceMode: m.id,
                            updatedAt: Date.now(),
                          }))
                        }
                        className={`px-2 py-1 rounded-full text-[10px] font-medium border transition-colors ${
                          note.audioSourceMode === m.id
                            ? 'bg-[#2563EB] text-white border-[#2563EB]'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  <div className="my-1.5 border-t border-slate-100" />
                  <label className="px-3 py-1.5 flex items-center justify-between gap-2 cursor-pointer text-[11px]">
                    <span className="text-slate-700">保存原始录音文件</span>
                    <input
                      type="checkbox"
                      checked={note.saveAudioEnabled !== false}
                      onChange={(e) =>
                        onUpdateNote(note.id, (prev) => ({
                          ...prev,
                          saveAudioEnabled: e.target.checked,
                          updatedAt: Date.now(),
                        }))
                      }
                      className="rounded border-slate-300 text-[#2563EB]"
                    />
                  </label>
                  <p className="px-3 pb-1 text-[10px] text-slate-400 leading-snug">
                    关闭后仅保留转写、翻译与纪要。系统音频授权仅采集声音，不录制屏幕。
                  </p>
                  <div className="my-1.5 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={() => {
                      audioFileRef.current?.click();
                      setShowMicMenu(false);
                    }}
                    className="w-full px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                  >
                    <Upload className="w-3.5 h-3.5 text-slate-400" />
                    上传音视频文件转写
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowTroubleshoot((v) => !v);
                      setShowMicMenu(false);
                    }}
                    className="w-full px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between text-slate-700"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Wrench className="w-3.5 h-3.5 text-slate-400" />
                      音频故障排查
                    </span>
                    <ExternalLink className="w-3 h-3 text-slate-400" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleAddHighlight();
                      setShowMicMenu(false);
                    }}
                    className="w-full px-3 py-1.5 hover:bg-slate-50 flex items-center gap-2 text-amber-700"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    标记当前时刻重点
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Status / Warning Banners (only shown when active) */}
        {(audioWarning || uploadStatus || showTroubleshoot || systemAudioActive) && (
          <div className="space-y-2 text-xs">
            {systemAudioActive && !audioWarning && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF4FF] text-[#2563EB] text-[11px]">
                <Monitor className="w-3 h-3" />
                正在同步采集系统共享音频
              </div>
            )}
            {audioWarning && (
              <div className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-800 flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                {audioWarning}
              </div>
            )}
            {uploadStatus && (
              <div className="px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-200/80 text-blue-800 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2">
                  <FileAudio className="w-3.5 h-3.5 shrink-0" />
                  {uploadStatus}
                </span>
                <button
                  type="button"
                  onClick={() => setUploadStatus(null)}
                  className="text-blue-400 hover:text-blue-700"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {showTroubleshoot && (
              <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-semibold text-slate-900">音频与转写排查</div>
                  <button type="button" onClick={() => setShowTroubleshoot(false)} className="text-slate-400 hover:text-slate-700">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-600">
                  <div className="p-2.5 rounded-lg bg-slate-50">
                    麦克风权限：<span className="font-semibold text-slate-900">{micPermission}</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50">
                    系统音频：<span className="font-semibold text-slate-900">{systemAudioActive ? '已采集' : '未开启'}</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-slate-50">
                    剩余 AI 额度：<span className="font-semibold text-slate-900 tabular-nums">{availableMinutes} 分钟</span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  提示：如需采集腾讯会议、Zoom 等软件的对方声音，请选择「系统音频」或「麦克风+系统」并在弹窗勾选「共享音频」（仅采集声音，不录制屏幕画面）。
                </p>
              </div>
            )}
          </div>
        )}

        {/* Collapsible Inline Original Audio Player Card */}
        {(showAudioPlayer || audioIsPlaying) && (
          <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3 space-y-2 shadow-2xs">
            {note.localAudioUrl && (
              <audio
                ref={audioElRef}
                src={note.localAudioUrl}
                onTimeUpdate={(e) => setAudioCurrentSec(e.currentTarget.currentTime)}
                onPlay={() => setAudioIsPlaying(true)}
                onPause={() => setAudioIsPlaying(false)}
                onEnded={() => setAudioIsPlaying(false)}
                className="hidden"
              />
            )}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (audioElRef.current) {
                    if (audioIsPlaying) audioElRef.current.pause();
                    else void audioElRef.current.play().catch(() => {});
                  } else {
                    setAudioIsPlaying((v) => !v);
                  }
                }}
                aria-label={audioIsPlaying ? '暂停播放' : '播放音频'}
                className="w-8 h-8 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center shrink-0 transition-colors"
              >
                {audioIsPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
              </button>
              <button
                type="button"
                onClick={() => seekToTimestamp(audioCurrentSec - 15)}
                title="后退 15 秒"
                className="text-slate-500 hover:text-slate-900 p-1 rounded hover:bg-slate-100 shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => seekToTimestamp(audioCurrentSec + 15)}
                title="前进 15 秒"
                className="text-slate-500 hover:text-slate-900 p-1 rounded hover:bg-slate-100 shrink-0"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={0}
                max={Math.max(1, note.durationSec || 60)}
                value={Math.min(audioCurrentSec, Math.max(1, note.durationSec || 60))}
                onChange={(e) => seekToTimestamp(Number(e.target.value))}
                className="flex-1 min-w-0 accent-[#2563EB] h-1.5 cursor-pointer"
              />
              <span className="text-[11px] font-mono text-slate-600 tabular-nums shrink-0 whitespace-nowrap">
                {formatClockMMSS(audioCurrentSec)} / {formatClockMMSS(note.durationSec || 0)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5 truncate">
                <Headphones className="w-3 h-3 shrink-0" />
                {note.localAudioUrl
                  ? '原始录音文件已就绪 · 点击任意时间戳即可跳转定位'
                  : note.durationSec > 0
                  ? `${note.micDeviceName || '会议录音轨'} · 当前为时间轴定位预览（点击时间戳可跳转）`
                  : '尚未录制音频，点击「开始」录制后可回放'}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (audioElRef.current) audioElRef.current.pause();
                  setAudioIsPlaying(false);
                  setShowAudioPlayer(false);
                }}
                className="text-slate-500 hover:text-slate-900 shrink-0"
              >
                收起
              </button>
            </div>
          </div>
        )}

        {/* TAB 1: My Notes — Distraction-Free Granola Writing Canvas */}
        {activeTab === 'notes' && (
          <div className="space-y-8 pt-1">
            <textarea
              ref={manualEditorRef}
              value={note.manualNotes}
              onChange={(e) =>
                onUpdateNote(note.id, (prev) => ({
                  ...prev,
                  manualNotes: e.target.value,
                  recoverySavedAt: formatNowHHMM(),
                  updatedAt: Date.now(),
                }))
              }
              placeholder="在这里随手记下你的想法、重点或问题..."
              className="w-full min-h-[340px] text-[15px] leading-[1.85] text-slate-800 bg-transparent border-none resize-none focus:outline-none placeholder:text-slate-300"
            />

            {/* Subtle Formatting Micro-Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200/70 text-[11px] text-slate-400">
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => appendManualMarkdown('## 标题\n')}
                  className="px-2 py-1 rounded-md hover:bg-slate-200/60 hover:text-slate-800 font-semibold transition-colors"
                >
                  H2
                </button>
                <button
                  type="button"
                  onClick={() => appendManualMarkdown('- ')}
                  className="px-2 py-1 rounded-md hover:bg-slate-200/60 hover:text-slate-800 inline-flex items-center gap-1 transition-colors"
                >
                  <ListIcon className="w-3 h-3" />
                  列表
                </button>
                <button
                  type="button"
                  onClick={() => appendManualMarkdown('1. ')}
                  className="px-2 py-1 rounded-md hover:bg-slate-200/60 hover:text-slate-800 inline-flex items-center gap-1 transition-colors"
                >
                  <ListOrdered className="w-3 h-3" />
                  编号
                </button>
                <button
                  type="button"
                  onClick={() => appendManualMarkdown(`\n> [标记 ${formatClockMMSS(note.durationSec)}] `)}
                  className="px-2 py-1 rounded-md hover:bg-amber-100/70 text-amber-700 inline-flex items-center gap-1 transition-colors"
                >
                  <Bookmark className="w-3 h-3" />
                  插入时间戳
                </button>
              </div>
              <span>独立保存 · AI 不会覆盖人工笔记</span>
            </div>

            {/* Highlights Section */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                  <Bookmark className="w-3.5 h-3.5 text-amber-500" />
                  会中重点标记 ({note.highlights.length})
                </h4>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={highlightNoteDraft}
                    onChange={(e) => setHighlightNoteDraft(e.target.value)}
                    placeholder="备注..."
                    className="h-7 px-2.5 text-xs bg-white border border-slate-200 rounded-full w-36 focus:outline-none focus:border-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddHighlight()}
                    className="h-7 px-3 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 text-[11px] font-medium"
                  >
                    添加标记
                  </button>
                </div>
              </div>

              {note.highlights.length === 0 ? (
                <div className="p-4 rounded-2xl border border-dashed border-slate-200 bg-white/70 text-xs text-slate-400 flex items-center justify-between gap-3">
                  <span>暂无重点标记。在上方输入备注并点击「添加标记」，可在当前时间点打标并关联录音位置。</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {note.highlights.map((h) => (
                    <div
                      key={h.id}
                      className="p-3.5 rounded-2xl bg-amber-50/50 border border-amber-200/60 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => seekToTimestamp(h.timestampSec)}
                          title="定位到对应录音时间"
                          className="font-mono font-semibold text-amber-800 hover:text-[#2563EB] inline-flex items-center gap-1"
                        >
                          <Play className="w-3 h-3" />
                          {h.timeLabel}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('transcript');
                            setTranscriptSubTab('content');
                            seekToTimestamp(h.timestampSec);
                          }}
                          className="text-[11px] text-[#2563EB] hover:underline"
                        >
                          定位原文
                        </button>
                      </div>
                      <div className="font-medium text-slate-900">{h.note}</div>
                      {h.quote && <p className="text-slate-600 italic">「{h.quote}」</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: Transcript & Original Media Assistant 5-View Parity */}
        {activeTab === 'transcript' && (
          <div className="space-y-4 pt-1">
            {/* Restored Original 5 Sub-Tabs: 原文内容 | 区分发言人 | 发言人总结 | 重点 | 书面化整理 */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80">
              <div className="flex items-center gap-5 overflow-x-auto">
                {(
                  [
                    { id: 'content', label: '原文内容' },
                    { id: 'diarization', label: '区分发言人' },
                    { id: 'speaker-summary', label: '发言人总结' },
                    { id: 'highlights', label: `重点${note.highlights.length > 0 ? ` (${note.highlights.length})` : ''}` },
                    { id: 'polished', label: '书面化整理' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setTranscriptSubTab(st.id)}
                    className={`relative pb-2.5 text-xs whitespace-nowrap transition-colors ${
                      transcriptSubTab === st.id
                        ? 'text-[#2563EB] font-semibold'
                        : 'text-slate-500 hover:text-slate-900 font-medium'
                    }`}
                  >
                    {st.label}
                    {transcriptSubTab === st.id && (
                      <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB] rounded-full" />
                    )}
                  </button>
                ))}
              </div>
              {!isTranscribeOnly && (transcriptSubTab === 'content' || transcriptSubTab === 'diarization') && (
                <button
                  type="button"
                  onClick={() => setShowBilingual((v) => !v)}
                  className={`mb-2 h-6 px-2 rounded-md text-[11px] font-medium border transition-colors ${
                    showBilingual
                      ? 'bg-[#EEF4FF] border-blue-200 text-[#2563EB]'
                      : 'bg-white border-slate-200 text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {showBilingual ? '隐藏译文' : '显示译文'}
                </button>
              )}
            </div>

            {showSearchBar && (transcriptSubTab === 'content' || transcriptSubTab === 'diarization') && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={transcriptSearch}
                  onChange={(e) => setTranscriptSearch(e.target.value)}
                  placeholder="搜索转写关键词或发言人..."
                  className="w-full h-9 pl-9 pr-8 text-xs bg-white border border-slate-200 rounded-full focus:outline-none focus:border-slate-400"
                />
                {transcriptSearch && (
                  <button
                    type="button"
                    onClick={() => setTranscriptSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* SUB-VIEW: 发言人总结 */}
            {transcriptSubTab === 'speaker-summary' && (
              speakerSummaryList.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  暂无发言人数据，开始录音或补充发言后将自动按发言人聚合要点。
                </div>
              ) : (
                <div className="space-y-3">
                  {speakerSummaryList.map((sp) => (
                    <div key={sp.speaker} className="p-4 rounded-2xl bg-white border border-slate-200/80 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingSpeaker(sp.speaker);
                            setRenamingSpeakerValue(sp.speaker);
                            setTranscriptSubTab('content');
                          }}
                          className="font-semibold text-slate-900 hover:text-[#2563EB]"
                          title="点击前往重命名该发言人"
                        >
                          {sp.speaker}
                        </button>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {sp.count} 段发言{sp.highlights > 0 ? ` · ${sp.highlights} 处重点` : ''} · 首次出现 {sp.firstTime}
                        </span>
                      </div>
                      <ul className="space-y-1 text-slate-700 list-disc pl-4 leading-relaxed">
                        {sp.snippets.map((sn, i) => (
                          <li key={i}>{sn}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )
            )}

            {/* SUB-VIEW: 重点（空状态也不隐藏添加入口） */}
            {transcriptSubTab === 'highlights' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={highlightNoteDraft}
                    onChange={(e) => setHighlightNoteDraft(e.target.value)}
                    placeholder="输入重点备注..."
                    className="flex-1 min-w-[180px] h-8 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddHighlight()}
                    className="h-8 px-3.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 text-xs font-medium shrink-0"
                  >
                    + 添加重点标记
                  </button>
                </div>
                {note.highlights.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-2xl bg-white/70">
                    暂无重点标记，可点击上方「+ 添加重点标记」或在原文气泡中点击「标记」。
                  </div>
                ) : (
                  <div className="space-y-2">
                    {note.highlights.map((h) => (
                      <div key={h.id} className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200/70 text-xs space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => seekToTimestamp(h.timestampSec)}
                            className="font-mono font-semibold text-amber-800 hover:text-[#2563EB] inline-flex items-center gap-1"
                          >
                            <Play className="w-3 h-3" />
                            {h.timeLabel}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTranscriptSubTab('content');
                              seekToTimestamp(h.timestampSec);
                            }}
                            className="text-[11px] text-[#2563EB] hover:underline"
                          >
                            跳转原文
                          </button>
                        </div>
                        <div className="font-medium text-slate-900">{h.note}</div>
                        {h.quote && <p className="text-slate-600 italic">「{h.quote}」</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SUB-VIEW: 书面化整理 */}
            {transcriptSubTab === 'polished' && (
              polishedParagraphs.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  暂无可整理的转写文本。
                </div>
              ) : (
                <div className="p-6 rounded-2xl bg-white border border-slate-200/80 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">书面化阅读视图</span>
                    <button
                      type="button"
                      onClick={() => copyText('polished-copy', polishedParagraphs.join('\n\n'))}
                      className="text-xs text-[#2563EB] hover:underline inline-flex items-center gap-1"
                    >
                      {copiedId === 'polished-copy' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedId === 'polished-copy' ? '已复制' : '复制全文'}
                    </button>
                  </div>
                  {polishedParagraphs.map((para, idx) => (
                    <p key={idx} className="text-[14.5px] leading-[1.9] text-slate-800">
                      {para}
                    </p>
                  ))}
                </div>
              )
            )}

            {/* SUB-VIEW: 原文内容 & 区分发言人 */}
            {(transcriptSubTab === 'content' || transcriptSubTab === 'diarization') && (
              filteredSegments.length === 0 && !interimText ? (
                <div className="py-14 text-center text-xs text-slate-500 space-y-2">
                  <p>暂无语音转写内容</p>
                  <p>点击右上方「开始」启动录音与实时转写，或在下方补充文字发言。</p>
                </div>
              ) : (
                <div className="space-y-4">
                {filteredSegments.map((seg) => (
                  <div key={seg.id} className="group flex items-start gap-4">
                    {/* Left Margin Timestamp — Click to seek audio player */}
                    <button
                      type="button"
                      onClick={() => seekToTimestamp(seg.timestampSec)}
                      title="点击定位到此时间点播放"
                      className="w-11 shrink-0 pt-3 text-right text-[11px] font-mono text-slate-400 hover:text-[#2563EB] tabular-nums select-none transition-colors"
                    >
                      {seg.timeLabel}
                    </button>

                    {/* Soft Warm-Stone Bubble */}
                    <div
                      className={`flex-1 min-w-0 rounded-2xl px-4 py-3 transition-colors ${
                        seg.isHighlight
                          ? 'bg-amber-50/70 border border-amber-200/80'
                          : 'bg-[#F8FAFC] hover:bg-slate-100/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        {renamingSpeaker === seg.speaker ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const nextName = renamingSpeakerValue.trim();
                              if (nextName && nextName !== seg.speaker) {
                                const oldName = seg.speaker;
                                onUpdateNote(note.id, (prev) => ({
                                  ...prev,
                                  rawTranscript: prev.rawTranscript.map((s) =>
                                    s.speaker === oldName ? { ...s, speaker: nextName } : s
                                  ),
                                  updatedAt: Date.now(),
                                }));
                              }
                              setRenamingSpeaker(null);
                            }}
                            className="flex items-center gap-1"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={renamingSpeakerValue}
                              onChange={(e) => setRenamingSpeakerValue(e.target.value)}
                              onBlur={() => setRenamingSpeaker(null)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') setRenamingSpeaker(null);
                              }}
                              className="h-5 px-1.5 text-[11px] bg-white border border-blue-400 rounded text-slate-800 focus:outline-none w-28"
                            />
                            <button
                              type="submit"
                              onMouseDown={(e) => e.preventDefault()}
                              className="h-5 px-1.5 rounded bg-[#2563EB] text-white text-[10px] font-medium"
                            >
                              全改
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingSpeaker(seg.speaker);
                              setRenamingSpeakerValue(seg.speaker);
                            }}
                            title="点击全局重命名该发言人"
                            className="text-[11px] font-medium text-slate-500 hover:text-[#2563EB] transition-colors text-left"
                          >
                            {seg.speaker}
                            {seg.isEdited ? ' · 已修订' : ''}
                          </button>
                        )}
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => handleAddHighlight(seg)}
                            className="px-2 py-0.5 rounded-full text-[10px] text-amber-700 hover:bg-amber-100"
                          >
                            标记
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedQuote(seg.sourceText);
                              setAskScope('selected');
                              setAskFocused(true);
                              setAskCardOpen(true);
                              askInputRef.current?.focus();
                            }}
                            className="px-2 py-0.5 rounded-full text-[10px] text-[#2563EB] hover:bg-blue-50"
                          >
                            问 AI
                          </button>
                          <button
                            type="button"
                            onClick={() => insertIntoManualNotes(`> [${seg.timeLabel}] ${seg.speaker}: ${seg.sourceText}`)}
                            className="px-2 py-0.5 rounded-full text-[10px] text-slate-600 hover:bg-white/80"
                          >
                            加入笔记
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSegId(seg.id);
                              setEditingSegText(seg.sourceText);
                            }}
                            className="px-2 py-0.5 rounded-full text-[10px] text-slate-600 hover:bg-white/80"
                          >
                            编辑
                          </button>
                        </div>
                      </div>

                      {editingSegId === seg.id ? (
                        <div className="space-y-2 mt-1">
                          <textarea
                            rows={2}
                            value={editingSegText}
                            onChange={(e) => setEditingSegText(e.target.value)}
                            className="w-full p-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none"
                          />
                          <div className="flex items-center gap-2 justify-end">
                            <button
                              type="button"
                              onClick={() => setEditingSegId(null)}
                              className="px-2.5 py-1 text-[11px] rounded-full border border-slate-200 bg-white"
                            >
                              取消
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateNote(note.id, (prev) => ({
                                  ...prev,
                                  rawTranscript: prev.rawTranscript.map((s) =>
                                    s.id === seg.id ? { ...s, sourceText: editingSegText, isEdited: true } : s
                                  ),
                                  updatedAt: Date.now(),
                                }));
                                setEditingSegId(null);
                              }}
                              className="px-3 py-1 text-[11px] rounded-full bg-slate-900 text-white"
                            >
                              保存
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p className="text-[14px] leading-relaxed text-slate-800">{seg.sourceText}</p>
                          {showBilingual && seg.translatedText && (
                            <p className="text-xs leading-relaxed text-[#2563EB]/90 mt-1.5">
                              {seg.translatedText}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))}

                {/* Live Interim Speech & Animated Dots */}
                {(interimText || isRecording) && (
                  <div className="flex items-start gap-4">
                    <span className="w-11 shrink-0 pt-2.5 text-right text-[11px] font-mono text-slate-400">
                      {formatNowHHMM()}
                    </span>
                    <div className="flex-1 rounded-xl px-4 py-2.5 bg-slate-100/80 border border-slate-200/60 text-sm text-slate-600">
                      {interimText && <span className="mr-2">{interimText}</span>}
                      <span className="inline-flex items-center gap-1 align-middle">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]/60 animate-pulse" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]/60 animate-pulse [animation-delay:150ms]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]/60 animate-pulse [animation-delay:300ms]" />
                      </span>
                    </div>
                  </div>
                )}
                </div>
              )
            )}

            {/* Quiet Inline Supplemental Transcript Input */}
            <div className="flex items-center gap-4 pt-2">
              <div className="w-11 shrink-0" />
              <div className="flex-1 flex items-center gap-2 border-b border-slate-200 focus-within:border-[#2563EB] transition-colors py-1.5">
                <Plus className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={manualUtterance}
                  onChange={(e) => setManualUtterance(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleAddManualUtterance();
                    }
                  }}
                  placeholder={
                    note.enableLiveTranslation
                      ? '补充一条发言记录，回车写入并自动翻译...'
                      : '补充一条发言记录，回车写入转写流...'
                  }
                  className="flex-1 bg-transparent text-[13px] text-slate-700 placeholder:text-slate-400 focus:outline-none"
                />
                {manualUtterance.trim() && (
                  <button
                    type="button"
                    onClick={() => void handleAddManualUtterance()}
                    className="h-6 px-2.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-medium shrink-0 transition-colors"
                  >
                    添加
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: AI Minutes & VAMX Full Post-Meeting Capabilities */}
        {activeTab === 'ai-minutes' && (
          <div className="space-y-4 pt-1">
            {/* Template Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowTemplateModal(true)}
                  className="h-8 px-3 rounded-full bg-white border border-slate-200 hover:border-blue-300 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5"
                >
                  <Layers className="w-3.5 h-3.5 text-[#2563EB]" />
                  {selectedTemplate?.name}
                </button>
                <button
                  type="button"
                  onClick={() => handleGenerateAi('enhanced')}
                  disabled={Boolean(aiGenLoading)}
                  className="h-8 px-3 rounded-full bg-[#EEF4FF] text-[#2563EB] hover:bg-blue-100 text-xs font-semibold disabled:opacity-50"
                >
                  {aiGenLoading === 'enhanced' ? '生成中...' : 'AI 增强笔记'}
                </button>
                <button
                  type="button"
                  onClick={() => handleGenerateAi('minutes')}
                  disabled={Boolean(aiGenLoading)}
                  className="h-8 px-3 rounded-full bg-[#2563EB] text-white hover:bg-[#1D4ED8] text-xs font-semibold disabled:opacity-50"
                >
                  {aiGenLoading === 'minutes' ? '生成中...' : '生成标准纪要'}
                </button>
              </div>

              {note.generatedVersions.length > 0 && (
                <select
                  value={activeVersion?.id || ''}
                  onChange={(e) =>
                    onUpdateNote(note.id, (prev) => ({ ...prev, activeVersionId: e.target.value }))
                  }
                  className="h-8 px-2.5 text-xs bg-white border border-slate-200 rounded-full text-slate-700"
                  aria-label="切换生成版本"
                >
                  {note.generatedVersions.map((v, idx) => (
                    <option key={v.id} value={v.id}>
                      v{note.generatedVersions.length - idx} · {v.templateName}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Clean inline AI Sub-Tabs (no 更多视图 dropdown, no AICRM) */}
            <div className="flex items-center justify-between gap-2 overflow-x-auto">
              <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100/90 shrink-0">
                {(
                  [
                    { id: 'minutes', label: '智能纪要' },
                    { id: 'enhanced', label: '增强笔记' },
                    { id: 'actions', label: `行动事项 (${note.actionItems.length})` },
                    { id: 'mindmap', label: '思维导图' },
                    { id: 'export', label: '导出' },
                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setAiSubTab(sub.id)}
                    className={`h-7 px-3 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      aiSubTab === sub.id
                        ? 'bg-white text-[#2563EB] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>
            </div>

            {aiGenError && (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">AI 生成未能完成</div>
                  <p className="mt-0.5">{aiGenError}</p>
                </div>
              </div>
            )}

            {aiSubTab === 'minutes' && (
              activeVersion ? (
                <div className="space-y-5 text-xs bg-white rounded-2xl border border-slate-200/80 p-6">
                  <div className="p-4 rounded-xl bg-[#EEF4FF]/60 border border-blue-100 space-y-1.5">
                    <div className="font-semibold text-[#2563EB]">核心摘要</div>
                    <p className="text-slate-800 leading-relaxed text-sm">{activeVersion.summary}</p>
                  </div>

                  {activeVersion.goal && (
                    <div className="space-y-1">
                      <div className="font-semibold text-slate-900">1. 会议目标</div>
                      <p className="text-slate-700 leading-relaxed">{activeVersion.goal}</p>
                    </div>
                  )}

                  {activeVersion.topics && activeVersion.topics.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-semibold text-slate-900">2. 核心讨论议题</div>
                      <div className="flex flex-wrap gap-1.5">
                        {activeVersion.topics.map((tp, i) => (
                          <span key={i} className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-medium">
                            {tp}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeVersion.viewpoints && activeVersion.viewpoints.length > 0 && (
                    <div className="space-y-1">
                      <div className="font-semibold text-slate-900">3. 各方主要观点</div>
                      <ul className="list-disc pl-5 space-y-1 text-slate-700">
                        {activeVersion.viewpoints.map((vp, i) => (
                          <li key={i}>{vp}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {activeVersion.keyConclusions && activeVersion.keyConclusions.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-semibold text-slate-900">4. 关键结论</div>
                      <div className="space-y-1.5">
                        {activeVersion.keyConclusions.map((c, i) => (
                          <div key={i} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-start justify-between gap-2">
                            <span className="text-slate-800">{c.text}</span>
                            {c.timestamp && (
                              <span className="font-mono text-[10px] text-slate-500 shrink-0">{c.timestamp}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeVersion.confirmedDecisions && activeVersion.confirmedDecisions.length > 0 && (
                    <div className="space-y-1">
                      <div className="font-semibold text-emerald-800">5. 已确认决策</div>
                      <ul className="list-disc pl-5 space-y-1 text-slate-700">
                        {activeVersion.confirmedDecisions.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {activeVersion.pendingQuestions && activeVersion.pendingQuestions.length > 0 && (
                    <div className="space-y-1">
                      <div className="font-semibold text-amber-800">6. 待确认事项</div>
                      <ul className="list-disc pl-5 space-y-1 text-slate-700">
                        {activeVersion.pendingQuestions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {activeVersion.risks && activeVersion.risks.length > 0 && (
                    <div className="space-y-1">
                      <div className="font-semibold text-rose-800">7. 风险及问题</div>
                      <ul className="list-disc pl-5 space-y-1 text-slate-700">
                        {activeVersion.risks.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-16 text-center text-xs text-slate-400">
                  尚未生成智能会议纪要，点击上方「生成标准纪要」基于转写、人工笔记与重点标记生成。
                </div>
              )
            )}

            {aiSubTab === 'enhanced' && (
              activeVersion ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">
                      版本：{activeVersion.templateName} · 不覆盖原始人工笔记
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText('enhanced', activeVersion.contentMarkdown)}
                      className="h-7 px-3 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1"
                    >
                      {copiedId === 'enhanced' ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      复制 Markdown
                    </button>
                  </div>
                  <div className="p-6 rounded-2xl bg-white border border-slate-200/80 text-sm text-slate-800 whitespace-pre-wrap leading-7">
                    {activeVersion.contentMarkdown}
                  </div>
                </div>
              ) : (
                <div className="py-16 text-center text-xs text-slate-400">
                  点击上方「AI 增强笔记」，系统将以你的人工笔记和重点标记为主骨架补全细节。
                </div>
              )
            )}

            {aiSubTab === 'actions' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs text-slate-500">
                    未明确负责人的任务默认标为「待确认」。
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateNote(note.id, (prev) => ({
                        ...prev,
                        actionItems: [
                          ...prev.actionItems,
                          {
                            id: `act-${Date.now()}`,
                            task: '新待办任务',
                            owner: '待确认',
                            deadline: '待确认',
                            status: '待处理',
                            sourceMeetingId: prev.id,
                            sourceMeetingTitle: prev.title,
                          },
                        ],
                        updatedAt: Date.now(),
                      }))
                    }
                    className="h-7 px-3 rounded-full border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    新增待办
                  </button>
                </div>
                <div className="overflow-x-auto bg-white border border-slate-200/80 rounded-2xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-slate-50 text-slate-500 border-b border-slate-200/70">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold">任务</th>
                        <th className="px-3.5 py-2.5 font-semibold w-28">负责人</th>
                        <th className="px-3.5 py-2.5 font-semibold w-28">截止时间</th>
                        <th className="px-3.5 py-2.5 font-semibold w-28">状态</th>
                        <th className="px-3.5 py-2.5 font-semibold w-10" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {note.actionItems.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-400">
                            暂无行动事项，可生成纪要自动提取或手动新增。
                          </td>
                        </tr>
                      ) : (
                        note.actionItems.map((act) => (
                          <tr key={act.id} className="hover:bg-slate-50/70">
                            <td className="px-3.5 py-2.5">
                              <input
                                type="text"
                                value={act.task}
                                onChange={(e) =>
                                  onUpdateNote(note.id, (prev) => ({
                                    ...prev,
                                    actionItems: prev.actionItems.map((x) =>
                                      x.id === act.id ? { ...x, task: e.target.value } : x
                                    ),
                                    updatedAt: Date.now(),
                                  }))
                                }
                                className="w-full bg-transparent text-slate-800 font-medium focus:outline-none"
                              />
                              {act.sourceTimestamp && (
                                <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                  来源 {act.sourceTimestamp}
                                  {act.sourceQuote ? ` · 「${act.sourceQuote.slice(0, 42)}」` : ''}
                                </div>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5">
                              <input
                                type="text"
                                value={act.owner}
                                onChange={(e) =>
                                  onUpdateNote(note.id, (prev) => ({
                                    ...prev,
                                    actionItems: prev.actionItems.map((x) =>
                                      x.id === act.id ? { ...x, owner: e.target.value } : x
                                    ),
                                    updatedAt: Date.now(),
                                  }))
                                }
                                className="w-full bg-transparent text-slate-700 focus:outline-none"
                              />
                            </td>
                            <td className="px-3.5 py-2.5">
                              <input
                                type="text"
                                value={act.deadline}
                                onChange={(e) =>
                                  onUpdateNote(note.id, (prev) => ({
                                    ...prev,
                                    actionItems: prev.actionItems.map((x) =>
                                      x.id === act.id ? { ...x, deadline: e.target.value } : x
                                    ),
                                    updatedAt: Date.now(),
                                  }))
                                }
                                className="w-full bg-transparent text-slate-700 focus:outline-none"
                              />
                            </td>
                            <td className="px-3.5 py-2.5">
                              <select
                                value={act.status}
                                onChange={(e) =>
                                  onUpdateNote(note.id, (prev) => ({
                                    ...prev,
                                    actionItems: prev.actionItems.map((x) =>
                                      x.id === act.id
                                        ? { ...x, status: e.target.value as MeetingActionItem['status'] }
                                        : x
                                    ),
                                    updatedAt: Date.now(),
                                  }))
                                }
                                className="h-7 px-2 rounded-full border border-slate-200 bg-white text-[11px]"
                              >
                                <option value="待处理">待处理</option>
                                <option value="进行中">进行中</option>
                                <option value="已完成">已完成</option>
                              </select>
                            </td>
                            <td className="px-3.5 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateNote(note.id, (prev) => ({
                                    ...prev,
                                    actionItems: prev.actionItems.filter((x) => x.id !== act.id),
                                    updatedAt: Date.now(),
                                  }))
                                }
                                className="p-1 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {aiSubTab === 'mindmap' && (
              note.mindMap ? (
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
                  <MindMapRenderer root={note.mindMap} title={note.title} />
                </div>
              ) : (
                <div className="py-12 text-center space-y-3 text-xs text-slate-400">
                  <GitBranch className="w-8 h-8 mx-auto text-slate-300" />
                  <p>尚未生成思维导图，点击下方按钮一键拆解会议结构。</p>
                  <button
                    type="button"
                    onClick={() => handleGenerateAi('mindmap')}
                    disabled={Boolean(aiGenLoading)}
                    className="h-8 px-4 rounded-full bg-[#2563EB] text-white font-semibold"
                  >
                    生成会议思维导图
                  </button>
                </div>
              )
            )}

            {aiSubTab === 'export' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {(
                  [
                    { id: 'transcript', label: '原始转写文本 (.txt)', desc: '保留时间戳与发言人标注' },
                    { id: 'manual', label: '人工笔记 (.md)', desc: '独立保存的个人记录内容' },
                    { id: 'ai', label: '当前 AI 纪要 (.md)', desc: activeVersion ? activeVersion.templateName : '请先生成 AI 纪要' },
                    { id: 'actions', label: '行动事项清单 (.md)', desc: `共 ${note.actionItems.length} 条任务` },
                    { id: 'json', label: '完整结构化存档 (.json)', desc: '包含元数据、标记、引用及历史版本' },
                  ] as const
                ).map((exp) => (
                  <button
                    key={exp.id}
                    type="button"
                    onClick={() => handleDownloadExport(exp.id)}
                    className="text-left p-4 rounded-2xl border border-slate-200/80 hover:border-slate-400 bg-white flex items-center justify-between gap-3 transition-colors"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">{exp.label}</div>
                      <div className="text-slate-500 mt-0.5">{exp.desc}</div>
                    </div>
                    <Download className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Mathematically Centered Sticky Bottom Ask VAMX Command Bar */}
      <div className="sticky bottom-5 px-6 pb-5 pt-2 pointer-events-none z-40">
        <div
          className={`pointer-events-auto mx-auto bg-white transition-shadow duration-150 ${
            askExpanded ? 'max-w-4xl' : 'max-w-2xl'
          } ${
            askCardOpen
              ? 'rounded-2xl border border-slate-200 shadow-[0_18px_50px_rgba(15,23,42,0.16)]'
              : askFocused
              ? 'rounded-2xl border border-slate-200 shadow-[0_14px_40px_rgba(15,23,42,0.12)] p-2.5 space-y-2'
              : 'rounded-full border border-slate-200 shadow-[0_8px_30px_rgba(15,23,42,0.08)]'
          }`}
        >
          {/* Expanded Floating Q&A Card */}
          {askCardOpen && (
            <div className="flex flex-col bg-white rounded-2xl">
              {/* Top Mini Header */}
              <div className="px-4 py-2.5 border-b border-slate-100 bg-white rounded-t-2xl flex items-center justify-between gap-2">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowAskHistoryDropdown((v) => !v)}
                    className="h-7 px-2 rounded-full hover:bg-slate-100 text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 text-[11px]"
                    title="历史提问"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <ChevronDown className="w-3 h-3" />
                  </button>

                  {showAskHistoryDropdown && (
                    <div className="absolute left-0 top-8 w-64 rounded-2xl bg-white border border-slate-200 shadow-xl py-1.5 z-50 text-xs">
                      <div className="px-3 py-1 text-[10px] font-medium text-slate-400">本场提问历史</div>
                      {latestUserQuestions.length === 0 ? (
                        <div className="px-3 py-2 text-slate-400">暂无提问记录</div>
                      ) : (
                        latestUserQuestions.map((q) => (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => {
                              setShowAskHistoryDropdown(false);
                              void handleAsk(q.content);
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-700 truncate"
                          >
                            {q.content}
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  {onPopoutToGlobalAsk && (
                    <button
                      type="button"
                      onClick={() => {
                        const lastQ = latestUserQuestions[0]?.content;
                        onPopoutToGlobalAsk(lastQ);
                      }}
                      title="在 Ask VAMX 全屏打开"
                      className="h-7 w-7 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-800 flex items-center justify-center transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setAskExpanded((v) => !v)}
                    title={askExpanded ? '收窄窗口' : '加宽窗口'}
                    className="h-7 w-7 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-800 flex items-center justify-center transition-colors"
                  >
                    {askExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAskCardOpen(false);
                      setAskFocused(false);
                    }}
                    title="收起对话卡片"
                    className="h-7 w-7 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-800 flex items-center justify-center transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Scrollable Answer Body */}
              <div
                ref={askScrollRef}
                className={`px-5 py-4 overflow-y-auto space-y-4 ${
                  askExpanded ? 'max-h-[58vh]' : 'max-h-[42vh]'
                }`}
              >
                {note.askHistory.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    基于本场真实转写、人工笔记与重点标记随时提问。
                  </div>
                ) : (
                  note.askHistory.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      {msg.role === 'user' ? (
                        <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-[#EEF4FF] border border-slate-200/70 text-xs font-medium text-slate-800 max-w-[85%]">
                          <span>{msg.content}</span>
                        </div>
                      ) : (
                        <div className="w-full space-y-2.5 text-[13.5px] leading-relaxed text-slate-800">
                          <div
                            className={`whitespace-pre-wrap ${
                              msg.error
                                ? 'p-3 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-800 text-xs'
                                : ''
                            }`}
                          >
                            {msg.content}
                          </div>

                          {!msg.error && msg.citations && msg.citations.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {msg.citations.map((cit, ci) => (
                                <button
                                  key={ci}
                                  type="button"
                                  onClick={() => {
                                    setActiveTab('transcript');
                                    setAskCardOpen(false);
                                  }}
                                  className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-blue-50 text-[11px] text-slate-600 hover:text-[#2563EB] inline-flex items-center gap-1 max-w-full"
                                >
                                  <Quote className="w-2.5 h-2.5 shrink-0" />
                                  <span className="truncate max-w-[260px]">
                                    {cit.timestamp ? `[${cit.timestamp}] ` : ''}{cit.quote}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}

                          {!msg.error && (
                            <div className="flex items-center gap-1.5 pt-0.5 text-slate-400">
                              <button
                                type="button"
                                onClick={() => void handleAsk(`请基于上一条回答继续展开说明关键细节和依据：${msg.content.slice(0, 100)}`)}
                                className="h-7 px-3 rounded-full border border-slate-200 hover:bg-slate-50 text-[11px] font-medium text-slate-700"
                              >
                                展开说说
                              </button>
                              <button
                                type="button"
                                onClick={() => copyText(msg.id, msg.content)}
                                title="复制回答"
                                className="h-7 w-7 rounded-full hover:bg-slate-100 flex items-center justify-center hover:text-slate-800"
                              >
                                {copiedId === msg.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => insertIntoManualNotes(`\n> Ask VAMX：\n${msg.content}`)}
                                title="加入人工笔记"
                                className="h-7 px-2 rounded-full hover:bg-slate-100 text-[11px] text-slate-500 hover:text-slate-800"
                              >
                                加入笔记
                              </button>
                              <button
                                type="button"
                                onClick={() => setFeedbackMap((prev) => ({ ...prev, [msg.id]: 'up' }))}
                                className={`h-7 w-7 rounded-full hover:bg-slate-100 flex items-center justify-center ${
                                  feedbackMap[msg.id] === 'up' ? 'text-emerald-600' : ''
                                }`}
                                title="有帮助"
                              >
                                <ThumbsUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setFeedbackMap((prev) => ({ ...prev, [msg.id]: 'down' }))}
                                className={`h-7 w-7 rounded-full hover:bg-slate-100 flex items-center justify-center ${
                                  feedbackMap[msg.id] === 'down' ? 'text-rose-500' : ''
                                }`}
                                title="待改进"
                              >
                                <ThumbsDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}

                {askLoading && (
                  <div className="inline-flex items-center gap-2 text-xs text-slate-500">
                    <span className="w-3 h-3 rounded-full border-2 border-[#2563EB] border-t-transparent animate-spin" />
                    正在结合当前会议转写与笔记整理回答...
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Inline Recipe Chips (shown when focused or card open — Granola Screenshot 6 & 7) */}
          {(askFocused || askCardOpen) && (
            <div className={`${askCardOpen ? 'px-3.5 pt-2.5' : 'px-1'} space-y-1.5`}>
              {askScope === 'selected' && selectedQuote && (
                <div className="px-3 py-1.5 rounded-xl bg-blue-50/70 text-[11px] text-blue-800 flex items-center justify-between gap-2">
                  <span className="truncate">选中引用：「{selectedQuote}」</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedQuote('');
                      setAskScope('current');
                    }}
                    className="text-blue-500 hover:underline shrink-0"
                  >
                    清除
                  </button>
                </div>
              )}

              <div className="flex items-center gap-1.5 flex-wrap">
                {(showAllRecipes ? IN_MEETING_QUICK_COMMANDS : featuredRecipes).map((cmd) => (
                  <button
                    key={cmd.id}
                    type="button"
                    disabled={askLoading}
                    onClick={() => void handleAsk(cmd.prompt, cmd.label)}
                    className="h-7 px-2.5 rounded-full bg-slate-50 hover:bg-[#EEF4FF] border border-slate-200/70 hover:border-blue-300 text-[11px] font-medium text-slate-600 hover:text-[#2563EB] transition-colors disabled:opacity-50"
                  >
                    {cmd.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowAllRecipes((v) => !v)}
                  className="h-7 px-2.5 rounded-full text-[11px] font-medium text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
                >
                  <LayoutGrid className="w-3 h-3" />
                  {showAllRecipes ? '收起指令' : '全部指令'}
                </button>
              </div>
            </div>
          )}

          {/* Input Bar Row (green ring on focus — Granola Screenshot 6!) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAsk(askInput);
            }}
            className={`${askCardOpen ? 'p-2.5' : ''}`}
          >
            <div
              className={`flex items-center gap-2 transition-all ${
                askFocused || askCardOpen
                  ? 'h-11 pl-4 pr-1.5 rounded-full bg-white border-[1.5px] border-[#2563EB] ring-2 ring-blue-600/15'
                  : 'h-12 pl-5 pr-2 rounded-full'
              }`}
            >
              <input
                ref={askInputRef}
                type="text"
                value={askInput}
                onFocus={() => setAskFocused(true)}
                onChange={(e) => setAskInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && !askInput.trim() && !askCardOpen) {
                    setAskFocused(false);
                    askInputRef.current?.blur();
                  }
                }}
                placeholder="向 Ask VAMX 提问任何内容..."
                className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none min-w-0"
              />

              {!askFocused && !askCardOpen ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  {note.askHistory.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setAskCardOpen(true)}
                      className="h-8 px-2.5 rounded-full bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-xs text-slate-600 inline-flex items-center gap-1"
                    >
                      <Clock className="w-3 h-3" />
                      历史
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleAsk('根据这份记录帮我起草一封专业得体的跟进邮件。', '撰写跟进邮件')}
                    className="h-8 px-3 rounded-full bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-xs font-medium text-slate-600 inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Mail className="w-3 h-3 text-slate-500" />
                    撰写跟进邮件
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleAsk('我刚刚错过了什么？请总结最近几分钟的核心讨论。', '我错过了什么')}
                    className="hidden sm:inline-flex h-8 px-3 rounded-full bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-xs font-medium text-slate-600 whitespace-nowrap items-center"
                  >
                    我错过了什么
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1 shrink-0">
                  {/* Scope Auto v selector */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowScopeMenu((v) => !v)}
                      className="h-7 px-2 rounded-full text-[11px] font-medium text-slate-500 hover:bg-slate-100 inline-flex items-center gap-0.5"
                    >
                      {askScope === 'current' ? 'Auto' : SCOPE_LABELS[askScope]}
                      <ChevronDown className="w-3 h-3" />
                    </button>
                    {showScopeMenu && (
                      <div className="absolute right-0 bottom-9 w-36 rounded-xl bg-white border border-slate-200 shadow-lg py-1 z-50 text-xs">
                        {(['current', 'recent5', 'selected', 'customer', 'all'] as const).map((sc) => (
                          <button
                            key={sc}
                            type="button"
                            onClick={() => {
                              setAskScope(sc);
                              setShowScopeMenu(false);
                            }}
                            className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 ${
                              askScope === sc ? 'font-semibold text-[#2563EB]' : 'text-slate-700'
                            }`}
                          >
                            {SCOPE_LABELS[sc]}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => audioFileRef.current?.click()}
                    title="上传音视频转写"
                    className="h-7 w-7 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                  </button>

                  {askInput.trim() ? (
                    <button
                      type="submit"
                      disabled={askLoading}
                      className="h-7 w-7 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center disabled:opacity-40"
                    >
                      <Send className="w-3 h-3" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (isRecording) onPauseRecording();
                        else if (isPaused) onResumeRecording();
                        else void onStartRecording(note.id, note.audioSourceMode);
                      }}
                      title={isRecording ? '暂停录音' : '开始/继续录音'}
                      className={`h-7 w-7 rounded-full flex items-center justify-center transition-colors ${
                        isRecording
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      <Mic className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </form>
        </div>
      </div>

      {/* Template Catalog Modal (10,000+ Industry + Custom Templates) */}
      {showTemplateModal && (
        <TemplateCatalogModal
          isOpen={showTemplateModal}
          templates={templates}
          selectedTemplateId={selectedTemplateId}
          onSelectTemplate={(tpl) => {
            setSelectedTemplateId(tpl.id);
            setShowTemplateModal(false);
          }}
          onCreateCustomTemplate={onCreateCustomTemplate}
          onClose={() => setShowTemplateModal(false)}
        />
      )}

      {/* Share Modal */}
      {showShareModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">共享会议笔记</h3>
              <button type="button" onClick={() => setShowShareModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="email"
                value={shareEmail}
                onChange={(e) => setShareEmail(e.target.value)}
                placeholder="输入成员邮箱..."
                className="flex-1 h-9 px-3 border border-slate-200 rounded-xl focus:outline-none focus:border-slate-400"
              />
              <select
                value={sharePerm}
                onChange={(e) => setSharePerm(e.target.value as typeof sharePerm)}
                className="h-9 px-2 border border-slate-200 rounded-xl bg-slate-50"
              >
                <option value="view">仅查看</option>
                <option value="comment">可评论</option>
                <option value="edit">可编辑</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  const mail = shareEmail.trim();
                  if (!mail) return;
                  onUpdateNote(note.id, (prev) => ({
                    ...prev,
                    sharedMembers: [
                      ...prev.sharedMembers,
                      {
                        id: `mem-${Date.now()}`,
                        name: mail.split('@')[0],
                        email: mail,
                        permission: sharePerm,
                        addedAt: formatNowFull(),
                      },
                    ],
                    updatedAt: Date.now(),
                  }));
                  setShareEmail('');
                }}
                className="h-9 px-3.5 rounded-xl bg-[#2563EB] text-white font-semibold"
              >
                邀请
              </button>
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {note.sharedMembers.length === 0 ? (
                <p className="text-slate-400 py-3 text-center">当前仅自己可见</p>
              ) : (
                note.sharedMembers.map((m, idx) => (
                  <div key={idx} className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-50">
                    <div>
                      <div className="font-medium text-slate-800">{m.name}</div>
                      <div className="text-[10px] text-slate-400">{m.email}</div>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {m.permission === 'edit' ? '可编辑' : m.permission === 'comment' ? '可评论' : '仅查看'}
                    </span>
                  </div>
                ))
              )}
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => copyText('share-link', `${window.location.origin}/?note=${note.id}`)}
                className="h-8 px-3.5 rounded-full border border-slate-200 hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1"
              >
                {copiedId === 'share-link' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                复制链接
              </button>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="h-8 px-4 rounded-full bg-[#2563EB] text-white font-medium"
              >
                完成
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Opt-in Meeting Collaboration Drawer (no second record created) */}
      <RecordCollaborationDrawer
        isOpen={showCollabDrawer}
        note={note}
        linkedRoom={linkedRoom}
        onClose={() => setShowCollabDrawer(false)}
        onEnableCollaboration={(mode) => onEnableCollaboration?.(note.id, mode)}
        onUpdateRoom={(roomId, updater) => onUpdateRoom?.(roomId, updater)}
        onEndCollaboration={() => {
          onEndCollaboration?.(note.id);
          setShowCollabDrawer(false);
        }}
        onOpenFullBooth={onOpenFullBooth}
      />

      {/* Unified Subtitle Overlay (source / target / bilingual / focus / projection) */}
      <SubtitleOverlayModal
        isOpen={Boolean(subtitleOverlayMode)}
        note={note}
        mode={subtitleOverlayMode || 'source'}
        interimText={interimText}
        joinUrl={
          note.collaborationEnabled && linkedRoom
            ? `${typeof window !== 'undefined' ? window.location.origin : ''}/?join=${encodeURIComponent(
                linkedRoom.inviteCode
              )}&room=${encodeURIComponent(linkedRoom.id)}`
            : undefined
        }
        onChangeMode={(m) => setSubtitleOverlayMode(m)}
        onClose={() => setSubtitleOverlayMode(null)}
      />
    </div>
  );
};
