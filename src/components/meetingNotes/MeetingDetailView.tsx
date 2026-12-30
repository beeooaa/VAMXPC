import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  HelpCircle,
  Home,
  Languages,
  Layers,
  LayoutGrid,
  Link2,
  List as ListIcon,
  ListOrdered,
  Mail,
  Maximize2,
  MessageSquare,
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
  RefreshCw,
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
  Users,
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
  MindMapNode,
  SubtitleViewMode,
  TranslationMode,
} from '../../types/meetingNotes';
import { InterpretationRoom, MediaFolder } from '../../types/vamx';
import {
  detectDesktopRuntime,
  formatClockMMSS,
  formatNowFull,
  formatNowHHMM,
  meetingAudioCapture,
} from '../../utils/meetingAudioCapture';
import {
  approveSpeakerRequestInRoom,
  endRemoteSpeakerInRoom,
  getActiveRemoteSpeaker,
  getPendingSpeakerRequests,
  rejectSpeakerRequestInRoom,
} from '../../utils/speakerRequests';
import {
  buildDefaultPerSourceTargets,
  getMeetingAiStatusInfo,
  getMeetingRecordStateInfo,
  getRecordLangLabel,
  getRecordLangShort,
  RECORD_LANGUAGE_OPTIONS,
  resolveTranslationMode,
  sanitizeUserError,
  saveLanguagePrefs,
  suggestAutoMeetingTitle,
  TARGET_LANGUAGE_OPTIONS,
} from '../../utils/meetingDraft';
import {
  buildNoteRoleDataset,
  downloadAudioFile,
  downloadDocx,
  downloadRoleDatasetJson,
  downloadRoleDatasetMarkdown,
  downloadSrt,
  downloadTextArtifact,
  exportPdfViaPrint,
  getAudioFormatLabel,
} from '../../utils/meetingExport';
import { MindMapRenderer } from './MindMapRenderer';
import { RecordCollaborationDrawer } from './RecordCollaborationDrawer';
import { SubtitleOverlayModal } from './SubtitleOverlayModal';
import { TemplateCatalogModal } from './TemplateCatalogModal';

function renderFormattedAskText(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const tokens = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
    return (
      <React.Fragment key={lineIdx}>
        {tokens.map((token, tokIdx) => {
          if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
            return (
              <strong key={tokIdx} className="font-semibold text-slate-900">
                {token.slice(2, -2)}
              </strong>
            );
          }
          if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
            return (
              <code
                key={tokIdx}
                className="px-1 py-0.5 rounded bg-slate-100 text-[12px] font-mono text-slate-800"
              >
                {token.slice(1, -1)}
              </code>
            );
          }
          return <React.Fragment key={tokIdx}>{token}</React.Fragment>;
        })}
        {lineIdx < lines.length - 1 ? '\n' : null}
      </React.Fragment>
    );
  });
}

interface MeetingDetailViewProps {
  note: MeetingNoteRecord;
  currentUserName?: string;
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
  onEnableCollaboration?: (
    noteId: string,
    mode: 'ai-caption' | 'human-interpretation',
    options?: { aiVoiceBroadcastEnabled?: boolean }
  ) => void;
  onUpdateRoom?: (roomId: string, updater: (prev: InterpretationRoom) => InterpretationRoom) => void;
  onEndCollaboration?: (noteId: string) => void;
  onOpenFullBooth?: (roomId: string) => void;
  onCreateCustomTemplate: (tpl: MeetingTemplateItem) => void;
  onUpdateCustomTemplate?: (tpl: MeetingTemplateItem) => void;
  onDeleteCustomTemplate?: (templateId: string) => void;
  onSyncCrmDraft: (noteId: string) => void;
  onDeductMinutes: (noteId: string, minutes: number, sessionKey: string, label: string) => boolean;
  onOpenInMediaAssistant?: (noteId: string) => void;
  onPopoutToGlobalAsk?: (query?: string) => void;
  embedded?: boolean;
  portalContainer?: HTMLElement | null;
  tutorialControl?: {
    stepKey: string;
    forceTab?: DetailTab;
    openSubtitleMenu?: boolean;
    openSubtitleOverlay?: SubtitleViewMode | null;
    openLangMenu?: boolean;
    openCollabDrawer?: boolean;
    openShareModal?: boolean;
    openExportMenu?: boolean;
    openAskCard?: boolean;
    selectSegIds?: string[];
    highlight?:
      | 'start'
      | 'subtitle'
      | 'lang'
      | 'collab'
      | 'transcript'
      | 'ask'
      | 'end'
      | 'minutes'
      | 'share'
      | 'export'
      | null;
  };
  sandboxAskHandler?: (question: string, scopeLabel: string) => Promise<AskVamxMessage>;
  sandboxGenerateHandler?: (
    mode: 'enhanced' | 'minutes' | 'mindmap',
    templateName?: string
  ) => Promise<{ version: GeneratedNoteVersion; actions: MeetingActionItem[]; mindMap?: MindMapNode }>;
  sandboxTranslateHandler?: (text: string, targetLang: string) => string;
}

type DetailTab = 'notes' | 'transcript' | 'ai-minutes' | 'mindmap' | 'highlights' | 'comments';
type AiSubTab = 'minutes' | 'actions';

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
  currentUserName = 'Min',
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
  onUpdateCustomTemplate,
  onDeleteCustomTemplate,
  onDeductMinutes,
  onPopoutToGlobalAsk,
  embedded = false,
  portalContainer = null,
  tutorialControl,
  sandboxAskHandler,
  sandboxGenerateHandler,
  sandboxTranslateHandler,
}) => {
  const isPureTextNote = Boolean(note.isPureTextNote || note.source === 'text-note');
  const [activeTab, setActiveTab] = useState<DetailTab>(() =>
    isPureTextNote ? 'notes' : note.recordingState === 'ended' ? 'ai-minutes' : 'transcript'
  );
  const [aiSubTab, setAiSubTab] = useState<AiSubTab>('minutes');

  // Inline popovers & unified overlays
  const [showNotesMenu, setShowNotesMenu] = useState(false);
  const [showLangMenu, setShowLangMenu] = useState(false);
  const [showMicMenu, setShowMicMenu] = useState(false);
  const [showSubtitleMenu, setShowSubtitleMenu] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [subtitleOverlayMode, setSubtitleOverlayMode] = useState<SubtitleViewMode | null>(null);
  const [showCollabDrawer, setShowCollabDrawer] = useState(false);
  const [showSearchBar, setShowSearchBar] = useState(false);
  const [showTroubleshoot, setShowTroubleshoot] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const subtitleMenuRef = useRef<HTMLDivElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const titleRowRef = useRef<HTMLDivElement | null>(null);
  const [showStickyTitle, setShowStickyTitle] = useState(false);

  // Real microphone device list
  const [audioDevices, setAudioDevices] = useState<AudioDeviceOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('auto');

  // Transcript controls & original Media Assistant 5-view parity
  const [transcriptSubTab, setTranscriptSubTab] = useState<
    'content' | 'diarization' | 'speaker-summary' | 'highlights' | 'polished'
  >('content');
  const [transcriptSearch, setTranscriptSearch] = useState('');
  const [showBilingual, setShowBilingual] = useState(true);
  const [transcriptDisplayMode, setTranscriptDisplayMode] = useState<'bilingual' | 'source' | 'target'>('bilingual');
  const [transcriptTargetLangFilter, setTranscriptTargetLangFilter] = useState<string>('all');
  const [retranslatingAll, setRetranslatingAll] = useState(false);
  const [editingSegId, setEditingSegId] = useState<string | null>(null);
  const [editingSegText, setEditingSegText] = useState('');
  const [highlightNoteDraft, setHighlightNoteDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [renamingSpeaker, setRenamingSpeaker] = useState<string | null>(null);
  const [renamingSegId, setRenamingSegId] = useState<string | null>(null);
  const [renamingSpeakerValue, setRenamingSpeakerValue] = useState('');
  const [selectedSegIds, setSelectedSegIds] = useState<string[]>([]);
  const [batchTranslating, setBatchTranslating] = useState(false);
  const [selectionNotice, setSelectionNotice] = useState<string | null>(null);

  const showSelectionToast = (msg: string) => {
    setSelectionNotice(msg);
    window.setTimeout(() => {
      setSelectionNotice((curr) => (curr === msg ? null : curr));
    }, 2200);
  };

  useEffect(() => {
    const el = titleRowRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowStickyTitle(!entry.isIntersecting);
      },
      { rootMargin: '-48px 0px 0px 0px', threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [note.id]);

  useEffect(() => {
    setSelectedSegIds([]);
    setRenamingSpeaker(null);
    setRenamingSegId(null);
    setTranscriptTargetLangFilter('all');
    setTranscriptDisplayMode('bilingual');
    setShowExportMenu(false);
    setAiSubTab('minutes');
    setActiveTab(
      isPureTextNote ? 'notes' : note.recordingState === 'ended' ? 'ai-minutes' : 'transcript'
    );
    setShowStickyTitle(false);
    try {
      askRecognitionRef.current?.stop?.();
    } catch {
      // ignore stop error
    }
    askRecognitionRef.current = null;
    setAskVoiceListening(false);
    if (audioElRef.current) {
      audioElRef.current.pause();
    }
    setAudioIsPlaying(false);
    setAudioCurrentSec(0);
    setActiveAudioTrack('original');
    setShowAudioPlayer(
      !isPureTextNote &&
        note.recordingState === 'ended' &&
        Boolean(note.localAudioUrl || note.originalAudioUrl || note.interpretedAudioUrl || note.durationSec > 0)
    );
  }, [note.id, isPureTextNote]);

  // Pre-share guide modal for web system audio capture (Tencent Meeting / Zoom / Feishu)
  const [showSysAudioGuide, setShowSysAudioGuide] = useState(false);
  const [pendingStartMode, setPendingStartMode] = useState<typeof note.audioSourceMode | null>(null);
  const [skipSysAudioGuide, setSkipSysAudioGuide] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem('vamx_skip_sys_audio_guide') === '1';
    } catch {
      return false;
    }
  });

  const handleRequestStartRecording = (targetMode: typeof note.audioSourceMode) => {
    const needsSystem =
      targetMode === 'mic+system' || targetMode === 'system' || targetMode === 'auto';
    const isWeb = detectDesktopRuntime() === 'web';
    const alreadyAuthorized = meetingAudioCapture.hasReusableSystemAudio();
    if (needsSystem && isWeb && !alreadyAuthorized && !skipSysAudioGuide) {
      setPendingStartMode(targetMode);
      setShowSysAudioGuide(true);
      return;
    }
    void onStartRecording(note.id, targetMode);
  };

  // Collapsible inline audio player with timestamp seeking
  const [showAudioPlayer, setShowAudioPlayer] = useState(
    () =>
      !isPureTextNote &&
      note.recordingState === 'ended' &&
      Boolean(note.localAudioUrl || note.originalAudioUrl || note.interpretedAudioUrl || note.durationSec > 0)
  );
  const [audioIsPlaying, setAudioIsPlaying] = useState(false);
  const [audioCurrentSec, setAudioCurrentSec] = useState(0);
  const [activeAudioTrack, setActiveAudioTrack] = useState<'original' | 'interpreted'>('original');
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const origAudioElRef = useRef<HTMLAudioElement | null>(null);
  const interpAudioElRef = useRef<HTMLAudioElement | null>(null);

  // Strict gate: ordinary records NEVER display human-interpretation audio tracks
  const isHumanInterpretationSession = Boolean(
    note.humanInterpretationEnabled ||
      linkedRoom?.humanInterpretationEnabled ||
      note.interpretedAudioUrl ||
      note.rawTranscript.some((s) => s.isHumanInterpreted)
  );
  const resolvedOriginalAudioUrl =
    note.originalAudioUrl || linkedRoom?.tracks?.original?.audioUrl || note.localAudioUrl || '';
  const resolvedInterpretedAudioUrl =
    note.interpretedAudioUrl || linkedRoom?.tracks?.interpreted?.audioUrl || '';

  // File sharing permission guards
  const isSharedItem = Boolean(note.sharedWithMe);
  const isSharedReadOnly = isSharedItem && (note.sharedPermission || 'view') === 'view';

  const translationMode = resolveTranslationMode(note);
  const isTranscribeOnly = translationMode === 'transcribe-only';
  const isPostMeeting = note.recordingState === 'ended';
  const prevIsPostRef = useRef(isPostMeeting);
  useEffect(() => {
    if (!isPureTextNote && !prevIsPostRef.current && isPostMeeting) {
      setActiveTab('ai-minutes');
      setAiSubTab('minutes');
      setShowSubtitleMenu(false);
      setSubtitleOverlayMode(null);
      setShowMicMenu(false);
      setShowLangMenu(false);
      setShowAudioPlayer(Boolean(note.localAudioUrl || note.durationSec > 0));
    }
    prevIsPostRef.current = isPostMeeting;
  }, [isPureTextNote, isPostMeeting, note.localAudioUrl, note.durationSec]);

  useEffect(() => {
    if (!tutorialControl) return;
    if (tutorialControl.forceTab) {
      setActiveTab(tutorialControl.forceTab);
    }
    setShowSubtitleMenu(Boolean(tutorialControl.openSubtitleMenu));
    if (tutorialControl.openSubtitleOverlay !== undefined) {
      setSubtitleOverlayMode(tutorialControl.openSubtitleOverlay);
    }
    setShowLangMenu(Boolean(tutorialControl.openLangMenu));
    setShowCollabDrawer(Boolean(tutorialControl.openCollabDrawer));
    setShowShareModal(Boolean(tutorialControl.openShareModal));
    setShowExportMenu(Boolean(tutorialControl.openExportMenu));
    if (tutorialControl.openAskCard !== undefined) {
      setAskCardOpen(tutorialControl.openAskCard);
    }
    if (tutorialControl.selectSegIds) {
      setSelectedSegIds(tutorialControl.selectSegIds);
    }
  }, [tutorialControl?.stepKey]);
  const hl = tutorialControl?.highlight ?? null;
  const effectiveTranscriptSubTab = isPostMeeting ? transcriptSubTab : 'content';
  const multiInputs =
    note.multiInputLangs && note.multiInputLangs.length > 0 ? note.multiInputLangs : ['zh', 'en'];
  const multiTargets =
    note.targetLangs && note.targetLangs.length > 0 ? note.targetLangs : [note.targetLang || 'en'];
  const multiOutputLayout: 'unified' | 'per-source' = note.multiOutputLayout || 'unified';
  const multiFallbackTargets =
    note.fallbackTargetLangs && note.fallbackTargetLangs.length > 0
      ? note.fallbackTargetLangs
      : [note.targetLang || 'en'];
  const multiPerSourceTargets = buildDefaultPerSourceTargets(
    multiInputs,
    note.perSourceTargets,
    multiTargets
  );
  const multiTargetSummary =
    multiOutputLayout === 'per-source'
      ? Array.from(
          new Set([
            ...multiInputs.flatMap((src) => multiPerSourceTargets[src] || []),
            ...(!note.onlySelectedInputLangs ? multiFallbackTargets : []),
          ])
        )
      : multiTargets;
  const recordStateInfo = getMeetingRecordStateInfo(note);
  const aiStatusInfo = getMeetingAiStatusInfo(note);

  // Granola bottom floating Ask anything bar + upward expanding card (collapsed by default to avoid blocking content)
  const [askOpen, setAskOpen] = useState(false);
  const [askFocused, setAskFocused] = useState(false);
  const [askCardOpen, setAskCardOpen] = useState(false);
  const [askExpanded, setAskExpanded] = useState(false);
  const [showAllRecipes, setShowAllRecipes] = useState(false);
  const isAskDockOpen = askOpen || askCardOpen || askFocused || hl === 'ask';
  const [showAskHistoryDropdown, setShowAskHistoryDropdown] = useState(false);
  const [showScopeMenu, setShowScopeMenu] = useState(false);
  const [askInput, setAskInput] = useState('');
  const [askVoiceListening, setAskVoiceListening] = useState(false);
  const askRecognitionRef = useRef<{ stop?: () => void; abort?: () => void } | null>(null);
  const askVoicePrefixRef = useRef('');
  const [askScope, setAskScope] = useState<'current' | 'recent5' | 'selected' | 'customer' | 'all'>('current');
  const [askLoading, setAskLoading] = useState(false);
  const [selectedQuote, setSelectedQuote] = useState('');
  const [feedbackMap, setFeedbackMap] = useState<Record<string, 'up' | 'down'>>({});

  // Templates & AI Generation
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(templates[0]?.id || 'tpl-general');
  const [aiGenLoading, setAiGenLoading] = useState<string | null>(null);
  const [aiGenError, setAiGenError] = useState<string | null>(null);

  // Share fields (only 'view' and 'edit' supported — comment permission removed)
  const [shareEmail, setShareEmail] = useState('');
  const [sharePerm, setSharePerm] = useState<'view' | 'edit'>('view');

  // Audio upload transcription
  const audioFileRef = useRef<HTMLInputElement | null>(null);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  const manualEditorRef = useRef<HTMLTextAreaElement | null>(null);
  const askInputRef = useRef<HTMLInputElement | null>(null);
  const askScrollRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);

  const stopAskVoiceInput = () => {
    try {
      askRecognitionRef.current?.stop?.();
    } catch {
      // ignore
    }
    askRecognitionRef.current = null;
    setAskVoiceListening(false);
  };

  useEffect(() => {
    return () => {
      try {
        askRecognitionRef.current?.abort?.();
      } catch {
        // ignore
      }
      askRecognitionRef.current = null;
    };
  }, []);

  const handleToggleAskVoiceInput = () => {
    if (askVoiceListening) {
      stopAskVoiceInput();
      return;
    }
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((ev: { results: ArrayLike<{ 0?: { transcript?: string } }> }) => void) | null;
        onerror: ((ev: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((ev: { results: ArrayLike<{ 0?: { transcript?: string } }> }) => void) | null;
        onerror: ((ev: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
        abort: () => void;
      };
    };
    const RecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecCtor) {
      showSelectionToast('当前浏览器暂不支持语音提问，请直接输入文字');
      askInputRef.current?.focus();
      return;
    }

    try {
      const rec = new RecCtor();
      rec.lang = note.sourceLang === 'en' ? 'en-US' : note.sourceLang === 'ja' ? 'ja-JP' : note.sourceLang === 'vi' ? 'vi-VN' : 'zh-CN';
      rec.interimResults = true;
      rec.continuous = false;
      askVoicePrefixRef.current = askInput.trim() ? `${askInput.trim()} ` : '';

      rec.onresult = (ev) => {
        let transcript = '';
        for (let i = 0; i < ev.results.length; i += 1) {
          transcript += ev.results[i]?.[0]?.transcript || '';
        }
        if (transcript) {
          setAskInput(`${askVoicePrefixRef.current}${transcript}`);
        }
      };
      rec.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          showSelectionToast('未获取到麦克风权限，无法进行语音提问');
        } else if (ev.error && ev.error !== 'aborted' && ev.error !== 'no-speech') {
          showSelectionToast('语音提问识别失败，请重试');
        }
        setAskVoiceListening(false);
        askRecognitionRef.current = null;
      };
      rec.onend = () => {
        setAskVoiceListening(false);
        askRecognitionRef.current = null;
      };

      askRecognitionRef.current = rec;
      setAskFocused(true);
      setAskVoiceListening(true);
      rec.start();
      askInputRef.current?.focus();
    } catch {
      setAskVoiceListening(false);
      askRecognitionRef.current = null;
      showSelectionToast('无法启动语音提问，请稍后重试');
    }
  };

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
        setShowMicMenu(false);
        setShowNotesMenu(false);
      }
      if (subtitleMenuRef.current && !subtitleMenuRef.current.contains(e.target as Node)) {
        setShowSubtitleMenu(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setShowExportMenu(false);
      }
    };
    const onShortcut = (e: KeyboardEvent) => {
      if (isPureTextNote) return;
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
  }, [isPureTextNote]);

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

  const pendingSpeakerRequests = useMemo(
    () => getPendingSpeakerRequests(linkedRoom),
    [linkedRoom]
  );
  const activeRemoteSpeaker = useMemo(
    () => getActiveRemoteSpeaker(linkedRoom),
    [linkedRoom]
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

  const isMyMicSegment = (seg: MeetingTranscriptSegment) =>
    seg.speakerSource === 'my-mic' || seg.speakerId === 'self-mic';

  const selectedSegments = useMemo(() => {
    if (selectedSegIds.length === 0) return [];
    const idSet = new Set(selectedSegIds);
    return note.rawTranscript.filter((s) => idSet.has(s.id));
  }, [note.rawTranscript, selectedSegIds]);

  const selectedSpeakerCount = useMemo(
    () => new Set(selectedSegments.map((s) => s.speaker)).size,
    [selectedSegments]
  );

  const allFilteredSelected =
    filteredSegments.length > 0 &&
    filteredSegments.every((s) => selectedSegIds.includes(s.id));

  const toggleSelectSeg = (segId: string) => {
    setSelectedSegIds((prev) =>
      prev.includes(segId) ? prev.filter((id) => id !== segId) : [...prev, segId]
    );
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const visibleSet = new Set(filteredSegments.map((s) => s.id));
      setSelectedSegIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const nextSet = new Set(selectedSegIds);
      filteredSegments.forEach((s) => nextSet.add(s.id));
      setSelectedSegIds(Array.from(nextSet));
    }
  };

  const formatSegmentsText = (segs: MeetingTranscriptSegment[]) =>
    segs
      .map((s) => {
        const micTag = isMyMicSegment(s) ? '（我的麦克风）' : '';
        const trans = s.translatedText ? `\n  译：${s.translatedText}` : '';
        return `[${s.timeLabel}] ${s.speaker}${micTag}：${s.sourceText}${trans}`;
      })
      .join('\n\n');

  const handleBatchCopySelected = () => {
    if (selectedSegments.length === 0) return;
    navigator.clipboard?.writeText(formatSegmentsText(selectedSegments));
    showSelectionToast(`已复制 ${selectedSegments.length} 段转写`);
  };

  const handleBatchHighlightSelected = () => {
    if (selectedSegments.length === 0) return;
    const idSet = new Set(selectedSegments.map((s) => s.id));
    const existingSegIds = new Set(note.highlights.map((h) => h.segmentId).filter(Boolean));
    const newMarks = selectedSegments
      .filter((s) => !existingSegIds.has(s.id))
      .map((s, idx) => ({
        id: `hl-batch-${Date.now()}-${idx}`,
        timestampSec: s.timestampSec,
        timeLabel: s.timeLabel,
        segmentId: s.id,
        quote: s.sourceText,
        note: `${s.speaker} 重点片段`,
        createdAt: formatNowFull(),
      }));
    onUpdateNote(note.id, (prev) => ({
      ...prev,
      highlights: [...newMarks, ...prev.highlights],
      rawTranscript: prev.rawTranscript.map((s) =>
        idSet.has(s.id) ? { ...s, isHighlight: true } : s
      ),
      updatedAt: Date.now(),
    }));
    showSelectionToast(`已标记 ${selectedSegments.length} 段重点`);
  };

  const handleBatchAddSelectedToNotes = () => {
    if (selectedSegments.length === 0) return;
    const block = selectedSegments
      .map((s) => `> [${s.timeLabel}] ${s.speaker}${isMyMicSegment(s) ? '（我的麦克风）' : ''}：${s.sourceText}`)
      .join('\n');
    insertIntoManualNotes(block);
    showSelectionToast(`已添加 ${selectedSegments.length} 段至我的笔记`);
  };

  const handleBatchTranslateSelected = async () => {
    if (selectedSegments.length === 0 || batchTranslating) return;
    const targetLang = note.targetLang || (note.sourceLang === 'en' ? 'zh' : 'en');
    setBatchTranslating(true);
    setShowBilingual(true);
    try {
      let count = 0;
      for (const seg of selectedSegments) {
        let translated = '';
        if (sandboxTranslateHandler) {
          translated = sandboxTranslateHandler(seg.sourceText, targetLang);
        } else {
          const resp = await fetch('/api/translate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: seg.sourceText,
              sourceLang: seg.lang || note.sourceLang || 'auto',
              targetLang,
            }),
          });
          if (!resp.ok) continue;
          const data = (await resp.json()) as { translation?: string };
          if (!data.translation) continue;
          translated = data.translation;
        }
        if (!translated) continue;
        count += 1;
        onUpdateNote(note.id, (prev) => ({
          ...prev,
          rawTranscript: prev.rawTranscript.map((s) =>
            s.id === seg.id
              ? {
                  ...s,
                  translatedText: translated,
                  translations: { ...(s.translations || {}), [targetLang]: translated },
                }
              : s
          ),
          updatedAt: Date.now(),
        }));
      }
      showSelectionToast(count > 0 ? `已翻译 ${count} 段至${getRecordLangLabel(targetLang)}` : '翻译服务暂不可用');
    } catch {
      showSelectionToast('翻译失败，请稍后重试');
    } finally {
      setBatchTranslating(false);
    }
  };

  const handleRetranslateAll = async (targetLangOverride?: string) => {
    if (note.rawTranscript.length === 0 || retranslatingAll) return;
    const targetLang =
      targetLangOverride && targetLangOverride !== 'all'
        ? targetLangOverride
        : transcriptTargetLangFilter !== 'all'
        ? transcriptTargetLangFilter
        : note.targetLang || (note.sourceLang === 'en' ? 'zh' : 'en');
    setRetranslatingAll(true);
    setTranscriptDisplayMode('bilingual');
    setShowBilingual(true);
    try {
      let count = 0;
      for (const seg of note.rawTranscript) {
        let translated = '';
        if (sandboxTranslateHandler) {
          translated = sandboxTranslateHandler(seg.sourceText, targetLang);
        } else {
          const resp = await fetch('/api/translate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: seg.sourceText,
              sourceLang: seg.lang || note.sourceLang || 'auto',
              targetLang,
            }),
          });
          if (!resp.ok) continue;
          const data = (await resp.json()) as { translation?: string };
          if (!data.translation) continue;
          translated = data.translation;
        }
        if (!translated) continue;
        count += 1;
        onUpdateNote(note.id, (prev) => ({
          ...prev,
          rawTranscript: prev.rawTranscript.map((s) =>
            s.id === seg.id
              ? {
                  ...s,
                  translatedText: translated,
                  translations: { ...(s.translations || {}), [targetLang]: translated },
                }
              : s
          ),
          updatedAt: Date.now(),
        }));
      }
      if (count > 0) {
        setTranscriptTargetLangFilter(targetLang);
        showSelectionToast(`已重新翻译 ${count} 段至${getRecordLangLabel(targetLang)}`);
      } else {
        showSelectionToast('翻译服务暂不可用，请稍后重试');
      }
    } catch {
      showSelectionToast('重新翻译失败，请稍后重试');
    } finally {
      setRetranslatingAll(false);
    }
  };

  const handleAskSelectedSegments = (promptOverride?: string, quickAction?: string) => {
    if (selectedSegments.length === 0) return;
    setAskScope('selected');
    setAskFocused(true);
    setAskCardOpen(true);
    if (promptOverride) {
      void handleAsk(promptOverride, quickAction);
    } else {
      window.setTimeout(() => askInputRef.current?.focus(), 20);
    }
  };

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

  const getActiveAudioEl = (track: 'original' | 'interpreted' = activeAudioTrack) => {
    if (isHumanInterpretationSession) {
      return track === 'interpreted'
        ? interpAudioElRef.current
        : origAudioElRef.current || audioElRef.current;
    }
    return audioElRef.current;
  };

  const switchAudioTrack = (nextTrack: 'original' | 'interpreted') => {
    if (!isHumanInterpretationSession || nextTrack === activeAudioTrack) return;
    const prevEl = getActiveAudioEl(activeAudioTrack);
    const resumeTime = prevEl ? prevEl.currentTime : audioCurrentSec;
    const wasPlaying = audioIsPlaying;
    if (prevEl) prevEl.pause();
    setActiveAudioTrack(nextTrack);
    setAudioCurrentSec(resumeTime);
    const nextEl = getActiveAudioEl(nextTrack);
    if (nextEl) {
      try {
        nextEl.currentTime = resumeTime;
        if (wasPlaying) {
          void nextEl.play().catch(() => {});
        }
      } catch {
        // ignore seek race
      }
    }
  };

  const seekToTimestamp = (sec: number) => {
    if (!isPostMeeting) return;
    const safe = Math.max(0, Math.min(Math.max(1, note.durationSec || sec), sec));
    setShowAudioPlayer(true);
    setAudioCurrentSec(safe);
    if (isHumanInterpretationSession) {
      [origAudioElRef.current, interpAudioElRef.current].forEach((el) => {
        if (el) {
          try {
            el.currentTime = safe;
          } catch {
            // ignore
          }
        }
      });
      const activeEl = getActiveAudioEl(activeAudioTrack);
      if (activeEl) {
        try {
          void activeEl.play().catch(() => {});
          setAudioIsPlaying(true);
        } catch {
          // ignore
        }
      }
      return;
    }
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

  // Silently auto-generate a concise title from transcript/notes when not manually edited
  useEffect(() => {
    if (note.titleManuallyEdited) return;
    const candidate = suggestAutoMeetingTitle(note);
    if (!candidate || candidate === note.title.trim()) return;
    onUpdateNote(note.id, (prev) => {
      if (prev.titleManuallyEdited) return prev;
      const latest = suggestAutoMeetingTitle(prev);
      if (!latest || latest === prev.title.trim()) return prev;
      return {
        ...prev,
        title: latest,
        isDraft: false,
        updatedAt: Date.now(),
      };
    });
  }, [note.id, note.title, note.titleManuallyEdited, note.rawTranscript, note.manualNotes, onUpdateNote]);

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
      const existingUnknowns = note.rawTranscript
        .map((s) => s.speaker.match(/^未知发言人\s*(\d+)$/)?.[1])
        .filter(Boolean)
        .map(Number);
      const nextRemoteNum = existingUnknowns.length > 0 ? Math.max(...existingUnknowns) + 1 : 1;
      const seg: MeetingTranscriptSegment = {
        id: `seg-file-${Date.now()}`,
        speaker: `未知发言人 ${nextRemoteNum}`,
        speakerId: `remote-${nextRemoteNum}`,
        speakerSource: 'file',
        speakerConfirmed: false,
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
    if (scope === 'selected' && selectedSegments.length > 0) {
      return [
        `会议标题：${note.title}（${note.dateLabel} ${note.timeLabel}）`,
        `【当前问答范围：仅限用户选中的 ${selectedSegments.length} 段转写（涉及 ${selectedSpeakerCount} 位发言人）】`,
        formatSegmentsText(selectedSegments),
      ].join('\n\n');
    }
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
            .map((s) => `[${s.timeLabel}] ${s.speaker}${isMyMicSegment(s) ? '（我的麦克风）' : ''}: ${s.sourceText}${s.translatedText ? ` (译: ${s.translatedText})` : ''}`)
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

    const scopeLabel =
      askScope === 'selected' && selectedSegments.length > 0
        ? `已选 ${selectedSegments.length} 段转写`
        : SCOPE_LABELS[askScope];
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
      if (sandboxAskHandler) {
        const botMsg = await sandboxAskHandler(cleanQ, scopeLabel);
        onUpdateNote(note.id, (prev) => ({
          ...prev,
          askHistory: [...prev.askHistory, botMsg],
          updatedAt: Date.now(),
        }));
        return;
      }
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
      setAiGenError(
        isPureTextNote
          ? '当前笔记内容为空，请先输入文字后再生成总结。'
          : '当前还没有转写内容、笔记或重点标记，请先记录内容后再生成。'
      );
      setActiveTab('ai-minutes');
      return;
    }

    setAiGenError(null);
    setAiGenLoading(mode);
    if (mode === 'mindmap') {
      setActiveTab('mindmap');
    } else {
      setActiveTab('ai-minutes');
      setAiSubTab('minutes');
    }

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
      if (sandboxGenerateHandler) {
        const res = await sandboxGenerateHandler(mode, selectedTemplate?.name);
        onUpdateNote(note.id, (prev) => ({
          ...prev,
          generatedVersions: [res.version, ...prev.generatedVersions],
          activeVersionId: res.version.id,
          actionItems: res.actions.length > 0 ? res.actions : prev.actionItems,
          mindMap: res.mindMap || prev.mindMap,
          aiStatus: 'minutes-ready',
          aiStatusError: undefined,
          updatedAt: Date.now(),
        }));
        return;
      }
      const resp = await fetch('/api/meeting-notes/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode:
            mode === 'mindmap'
              ? 'mindmap'
              : selectedTemplate?.id === 'tpl-enhanced-granola'
              ? 'enhanced'
              : mode,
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

  const [exportingKind, setExportingKind] = useState<string | null>(null);

  const handleDownloadExport = async (
    kind:
      | 'transcript'
      | 'manual'
      | 'ai'
      | 'actions'
      | 'json'
      | 'docx'
      | 'pdf'
      | 'srt'
      | 'audio-original'
      | 'audio-interpreted'
      | 'roles-json'
      | 'roles-md'
  ) => {
    setExportingKind(kind);
    try {
      if (kind === 'docx') {
        await downloadDocx(note, activeVersion);
        showSelectionToast('已开始下载 Word 文档');
        return;
      }
      if (kind === 'pdf') {
        exportPdfViaPrint(note, activeVersion);
        showSelectionToast('已打开 PDF 打印导出');
        return;
      }
      if (kind === 'srt') {
        downloadSrt(note);
        showSelectionToast('已开始下载 SRT 字幕');
        return;
      }
      if (kind === 'audio-original') {
        if (!resolvedOriginalAudioUrl) {
          showSelectionToast('当前记录暂无可导出的音频原文件');
          return;
        }
        const res = await downloadAudioFile(resolvedOriginalAudioUrl, note.title, 'audio');
        showSelectionToast(
          res.ok
            ? `已开始下载音频原文件${res.ext ? ` (.${res.ext})` : ''}`
            : '音频下载失败，请稍后重试'
        );
        return;
      }
      if (kind === 'audio-interpreted') {
        if (!resolvedInterpretedAudioUrl) {
          showSelectionToast('当前记录暂无人工同传音轨');
          return;
        }
        const res = await downloadAudioFile(
          resolvedInterpretedAudioUrl,
          note.title,
          'interpreted_audio'
        );
        showSelectionToast(
          res.ok
            ? `已开始下载人工同传音轨${res.ext ? ` (.${res.ext})` : ''}`
            : '音轨下载失败，请稍后重试'
        );
        return;
      }
      if (kind === 'transcript') {
        const content = note.rawTranscript
          .map(
            (s) =>
              `[${s.timeLabel}] ${s.speaker}: ${s.sourceText}${
                s.translatedText ? `\n  译文: ${s.translatedText}` : ''
              }`
          )
          .join('\n\n');
        downloadTextArtifact(content, note.title, 'transcript', 'txt');
        showSelectionToast('已开始下载转写文本');
        return;
      }
      if (kind === 'manual') {
        downloadTextArtifact(note.manualNotes || '', note.title, 'notes', 'md', 'text/markdown;charset=utf-8');
        showSelectionToast(isPureTextNote ? '已开始下载笔记正文' : '已开始下载人工笔记');
        return;
      }
      if (kind === 'ai') {
        const content =
          activeVersion?.contentMarkdown || activeVersion?.summary || '暂无已生成的 AI 纪要版本';
        downloadTextArtifact(content, note.title, 'summary', 'md', 'text/markdown;charset=utf-8');
        showSelectionToast(isPureTextNote ? '已开始下载 AI 总结' : '已开始下载 AI 纪要');
        return;
      }
      if (kind === 'actions') {
        const content = note.actionItems
          .map((a) => `- [${a.status}] ${a.task} | 负责人: ${a.owner} | 截止: ${a.deadline}`)
          .join('\n');
        downloadTextArtifact(content, note.title, 'actions', 'md', 'text/markdown;charset=utf-8');
        showSelectionToast('已开始下载行动清单');
        return;
      }
      if (kind === 'roles-json') {
        downloadRoleDatasetJson(buildNoteRoleDataset(note, linkedRoom), note.title);
        showSelectionToast('已开始下载发言人/译员/听众数据 (.json)');
        return;
      }
      if (kind === 'roles-md') {
        downloadRoleDatasetMarkdown(buildNoteRoleDataset(note, linkedRoom), note.title);
        showSelectionToast('已开始下载角色发言报告 (.md)');
        return;
      }
      downloadTextArtifact(
        JSON.stringify(note, null, 2),
        note.title,
        'archive',
        'json',
        'application/json;charset=utf-8'
      );
      showSelectionToast('已开始下载完整存档');
    } catch {
      showSelectionToast('导出失败，请稍后重试');
    } finally {
      setExportingKind(null);
    }
  };

  const srcMeta = SOURCE_META[note.source];
  const featuredRecipes = IN_MEETING_QUICK_COMMANDS.slice(0, 4);
  const segmentedActiveCount = Math.round(((isRecording ? audioLevel : 0) / 100) * 8);

  return (
    <div className={`relative flex flex-col bg-[#F6F8FC] text-slate-900 ${embedded ? 'h-full overflow-y-auto' : 'min-h-[calc(100vh-3.5rem)]'}`}>
      {/* Hidden audio upload input (shared by toolbar & Ask paperclip; disabled in pure text mode) */}
      {!isPureTextNote && (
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
      )}

      {/* Calm Distraction-Free Action Header */}
      <header className="sticky top-0 z-30 shrink-0 px-5 sm:px-8 min-h-14 py-2.5 bg-white/95 backdrop-blur-md border-b border-slate-200/70 flex items-center justify-between gap-4">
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
          {showStickyTitle ? (
            <button
              type="button"
              onClick={(e) => {
                const container =
                  e.currentTarget.closest('[data-app-scroll-container]') ||
                  e.currentTarget.closest('.overflow-y-auto');
                if (container) {
                  container.scrollTo({ top: 0, behavior: 'smooth' });
                } else {
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }
              }}
              title={`${note.title || '未命名记录'}（点击回到顶部）`}
              className="text-[13px] font-semibold text-slate-900 hover:text-[#2563EB] truncate max-w-[240px] sm:max-w-[340px] lg:max-w-[420px] text-left transition-colors"
            >
              {note.title || (isPureTextNote ? '新建文字笔记' : '未命名记录')}
            </button>
          ) : (
            <span className="hidden sm:inline text-xs text-slate-400 shrink-0">
              {srcMeta.label}
            </span>
          )}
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
              className={`${
                showStickyTitle ? 'hidden lg:inline-block' : 'hidden sm:inline-block'
              } h-7 px-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] font-medium text-slate-700 hover:border-slate-300 focus:outline-none focus:border-[#2563EB] max-w-[150px] truncate cursor-pointer`}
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
          {!showStickyTitle && note.recoverySavedAt && (
            <span className="hidden md:inline text-[11px] text-slate-400 shrink-0">
              已保存 {note.recoverySavedAt}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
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

          {/* In-Meeting ONLY: Live Subtitle & Floating Assistant Menu */}
          {!isPureTextNote && !isPostMeeting && (
          <div className="relative" ref={subtitleMenuRef}>
            <button
              type="button"
              onClick={() => setShowSubtitleMenu((v) => !v)}
              className={`h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-all border ${
                subtitleOverlayMode || showSubtitleFloat || showRecorderFloat || floatingMode !== 'hidden'
                  ? 'bg-[#EEF4FF] border-blue-200 text-[#2563EB]'
                  : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              } ${hl === 'subtitle' ? 'ring-2 ring-[#2563EB] ring-offset-2 shadow-[0_0_0_6px_rgba(37,99,235,0.12)]' : ''}`}
              title="字幕展示与悬浮助手"
            >
              <Subtitles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">字幕</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>

            {showSubtitleMenu && (
              <div className="absolute right-0 top-10 w-[268px] rounded-2xl bg-white border border-slate-200/90 shadow-[0_14px_40px_-12px_rgba(15,23,42,0.18)] p-1.5 z-50 text-xs">
                <div className="px-2.5 pt-1 pb-1.5 text-[10.5px] font-medium text-slate-400">
                  字幕展示方式
                </div>
                <div className="space-y-0.5">
                  {(
                    [
                      {
                        id: 'source' as const,
                        label: '原文展示',
                        desc: '仅显示发言人实时原文',
                        Icon: Subtitles,
                        iconBg: 'bg-slate-100 text-slate-600',
                      },
                      ...(!isTranscribeOnly
                        ? [
                            {
                              id: 'target' as const,
                              label: '译文展示',
                              desc: '仅显示实时翻译字幕',
                              Icon: Languages,
                              iconBg: 'bg-indigo-50 text-indigo-600',
                            },
                            {
                              id: 'bilingual' as const,
                              label: '双语对照',
                              desc: '原文与译文上下同步对照',
                              Icon: Layers,
                              iconBg: 'bg-[#EEF4FF] text-[#2563EB]',
                            },
                          ]
                        : []),
                      {
                        id: 'focus' as const,
                        label: '专注阅读',
                        desc: '大字号沉浸式阅读视图',
                        Icon: Maximize2,
                        iconBg: 'bg-emerald-50 text-emerald-600',
                      },
                      {
                        id: 'projection' as const,
                        label: '全屏投屏',
                        desc: '适合会议室大屏展示',
                        Icon: Monitor,
                        iconBg: 'bg-violet-50 text-violet-600',
                      },
                    ]
                  ).map((item) => {
                    const ItemIcon = item.Icon;
                    const isActive = subtitleOverlayMode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setSubtitleOverlayMode(item.id);
                          setShowSubtitleMenu(false);
                        }}
                        className={`w-full px-2 py-2 rounded-xl text-left flex items-center gap-2.5 transition-colors group ${
                          isActive ? 'bg-[#EEF4FF]/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className={`w-8 h-8 rounded-lg ${item.iconBg} flex items-center justify-center shrink-0`}
                        >
                          <ItemIcon className="w-4 h-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block text-[12.5px] font-medium leading-tight transition-colors ${
                              isActive
                                ? 'text-[#2563EB]'
                                : 'text-slate-900 group-hover:text-[#2563EB]'
                            }`}
                          >
                            {item.label}
                          </span>
                          <span className="block text-[11px] text-slate-400 mt-0.5 leading-snug truncate">
                            {item.desc}
                          </span>
                        </span>
                        {isActive && <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />}
                      </button>
                    );
                  })}
                </div>

                <div className="my-1.5 border-t border-slate-100" />
                <div className="px-2.5 pt-0.5 pb-1.5 text-[10.5px] font-medium text-slate-400">
                  悬浮窗
                </div>
                {(() => {
                  const isFloatOpen =
                    Boolean(showRecorderFloat) || Boolean(showSubtitleFloat) || floatingMode !== 'hidden';
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        if (onToggleRecorderFloat) onToggleRecorderFloat(!isFloatOpen);
                        if (onToggleSubtitleFloat) onToggleSubtitleFloat(false);
                        onOpenFloating(isFloatOpen ? 'hidden' : 'controls');
                        setShowSubtitleMenu(false);
                      }}
                      className={`w-full px-2 py-2 rounded-xl text-left flex items-center gap-2.5 transition-colors group ${
                        isFloatOpen ? 'bg-[#EEF4FF]/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          isFloatOpen
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-sky-50 text-sky-600'
                        }`}
                      >
                        <PictureInPicture2 className="w-4 h-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={`block text-[12.5px] font-medium leading-tight transition-colors ${
                            isFloatOpen
                              ? 'text-[#2563EB]'
                              : 'text-slate-900 group-hover:text-[#2563EB]'
                          }`}
                        >
                          悬浮助手窗
                        </span>
                        <span className="block text-[11px] text-slate-400 mt-0.5 leading-snug truncate">
                          录音控制 · 可选展开字幕
                        </span>
                      </span>
                      <span
                        className={`relative w-8 h-[18px] rounded-full transition-colors shrink-0 ${
                          isFloatOpen ? 'bg-[#2563EB]' : 'bg-slate-200'
                        }`}
                        aria-hidden="true"
                      >
                        <span
                          className={`absolute top-[2px] w-3.5 h-3.5 rounded-full bg-white shadow-xs transition-transform ${
                            isFloatOpen ? 'left-[16px]' : 'left-[2px]'
                          }`}
                        />
                      </span>
                    </button>
                  );
                })()}
              </div>
            )}
          </div>
          )}

          {/* Post-meeting: Read-only Historical Members / In-meeting: Live Collaboration */}
          {!isPureTextNote && (isPostMeeting ? (
            <button
              type="button"
              onClick={() => setShowCollabDrawer(true)}
              className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 inline-flex items-center gap-1.5 transition-colors"
              title="查看历史参与成员"
            >
              <Users className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">
                参与成员{linkedRoom?.members?.length ? ` (${linkedRoom.members.length})` : ''}
              </span>
            </button>
          ) : (
            onEnableCollaboration && (
              <button
                type="button"
                onClick={() => setShowCollabDrawer(true)}
                className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-all ${
                  pendingSpeakerRequests.length > 0
                    ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                    : note.collaborationEnabled && linkedRoom?.status !== '已结束'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                } ${hl === 'collab' ? 'ring-2 ring-[#2563EB] ring-offset-2 shadow-[0_0_0_6px_rgba(37,99,235,0.12)]' : ''}`}
                title="会议协作（扫码看字幕 / 人工同传 / 发言申请）"
              >
                <Radio className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {note.collaborationEnabled && linkedRoom?.status !== '已结束'
                    ? `协作中${linkedRoom?.members?.length ? ` (${linkedRoom.members.length})` : ''}`
                    : linkedRoom?.members?.length
                    ? `成员 (${linkedRoom.members.length})`
                    : '协作 / 成员'}
                </span>
                {pendingSpeakerRequests.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-semibold leading-none tabular-nums">
                    待批 {pendingSpeakerRequests.length}
                  </span>
                )}
              </button>
            )
          ))}

          {!isSharedItem && (
            <button
              type="button"
              onClick={() => setShowShareModal(true)}
              className={`h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50 inline-flex items-center gap-1 transition-all ${hl === 'share' ? 'ring-2 ring-[#2563EB] ring-offset-2 shadow-[0_0_0_6px_rgba(37,99,235,0.12)]' : ''}`}
              title={isPureTextNote ? '分享笔记' : '分享记录'}
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">分享</span>
            </button>
          )}
          {isSharedItem && (
            <span
              className={`h-8 px-2.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 border ${
                isSharedReadOnly
                  ? 'bg-slate-50 border-slate-200 text-slate-600'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-700'
              }`}
              title={isSharedReadOnly ? '仅查看权限' : '可编辑内容，不可删除原文件或修改共享权限'}
            >
              {isSharedReadOnly ? '共享 · 仅查看' : '共享 · 可编辑'}
            </span>
          )}

          {(isPureTextNote || isPostMeeting) && (
            <div className="relative" ref={exportMenuRef}>
              <button
                type="button"
                onClick={() => setShowExportMenu((v) => !v)}
                className={`${
                  isPureTextNote
                    ? 'h-8 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium inline-flex items-center gap-1 transition-all'
                    : 'h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1 transition-all'
                } ${hl === 'export' ? 'ring-2 ring-[#2563EB] ring-offset-2 shadow-[0_0_0_6px_rgba(37,99,235,0.12)]' : ''}`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>导出</span>
                <ChevronDown className="w-3 h-3 opacity-80" />
              </button>
              {showExportMenu && (
                <div className="absolute right-0 top-10 w-[308px] rounded-2xl bg-white border border-slate-200/90 shadow-[0_18px_48px_-12px_rgba(15,23,42,0.16),0_2px_10px_rgba(15,23,42,0.05)] p-2 z-50 text-xs">
                  {/* Primary Formats */}
                  <div className="px-2 pt-1 pb-1.5 text-[10.5px] font-medium text-slate-400">
                    文档与字幕
                  </div>
                  <div className="space-y-0.5">
                    {(isPureTextNote
                      ? [
                          {
                            id: 'docx' as const,
                            label: 'Word 文档',
                            tag: 'DOCX',
                            desc: '排版完整，可直接编辑与分发',
                            iconBg: 'bg-[#EEF4FF] text-[#2563EB]',
                            Icon: FileText,
                            disabled: false,
                          },
                          {
                            id: 'pdf' as const,
                            label: 'PDF 文档',
                            tag: 'PDF',
                            desc: '打印级排版，适合归档与发送',
                            iconBg: 'bg-rose-50 text-rose-500',
                            Icon: FileText,
                            disabled: false,
                          },
                        ]
                      : [
                          {
                            id: 'docx' as const,
                            label: 'Word 文档',
                            tag: 'DOCX',
                            desc: '包含纪要、待办与完整转写',
                            iconBg: 'bg-[#EEF4FF] text-[#2563EB]',
                            Icon: FileText,
                            disabled: false,
                          },
                          {
                            id: 'pdf' as const,
                            label: 'PDF 文档',
                            tag: 'PDF',
                            desc: '打印级排版，适合归档与发送',
                            iconBg: 'bg-rose-50 text-rose-500',
                            Icon: FileText,
                            disabled: false,
                          },
                          {
                            id: 'srt' as const,
                            label: 'SRT 字幕',
                            tag: 'SRT',
                            desc:
                              note.rawTranscript.length > 0
                                ? '标准时间轴字幕（含译文）'
                                : '暂无可导出的转写内容',
                            iconBg: 'bg-amber-50 text-amber-600',
                            Icon: Subtitles,
                            disabled: note.rawTranscript.length === 0,
                          },
                        ]
                    ).map((exp) => {
                      const ItemIcon = exp.Icon;
                      return (
                        <button
                          key={exp.id}
                          type="button"
                          onClick={() => {
                            void handleDownloadExport(exp.id);
                            setShowExportMenu(false);
                          }}
                          disabled={exp.disabled || exportingKind === exp.id}
                          className="w-full px-2 py-2 rounded-xl text-left hover:bg-slate-50 flex items-center gap-2.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed group"
                        >
                          <span
                            className={`w-8 h-8 rounded-lg ${exp.iconBg} flex items-center justify-center shrink-0`}
                          >
                            <ItemIcon className="w-4 h-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="font-medium text-slate-900 group-hover:text-[#2563EB] transition-colors truncate">
                                {exp.label}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              {exp.desc}
                            </div>
                          </div>
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-mono text-[10px] font-medium shrink-0">
                            {exp.tag}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Original Audio Track Section (Meeting Records Only) */}
                  {!isPureTextNote && (
                    <>
                      <div className="my-2 border-t border-slate-100" />
                      <div className="px-2 pb-1.5 text-[10.5px] font-medium text-slate-400">
                        音频原文件
                      </div>
                      <div className="space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            void handleDownloadExport('audio-original');
                            setShowExportMenu(false);
                          }}
                          disabled={!resolvedOriginalAudioUrl || exportingKind === 'audio-original'}
                          className="w-full px-2 py-2 rounded-xl text-left hover:bg-slate-50 flex items-center gap-2.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed group"
                        >
                          <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                            <FileAudio className="w-4 h-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-slate-900 group-hover:text-emerald-700 transition-colors truncate">
                              原声录音
                            </div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              {resolvedOriginalAudioUrl
                                ? '导出原始录制的完整音频文件'
                                : '当前记录暂无可下载的音频文件'}
                            </div>
                          </div>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-mono text-[10px] font-medium shrink-0">
                            {resolvedOriginalAudioUrl
                              ? getAudioFormatLabel(resolvedOriginalAudioUrl)
                              : '无'}
                          </span>
                        </button>

                        {isHumanInterpretationSession && resolvedInterpretedAudioUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              void handleDownloadExport('audio-interpreted');
                              setShowExportMenu(false);
                            }}
                            disabled={exportingKind === 'audio-interpreted'}
                            className="w-full px-2 py-2 rounded-xl text-left hover:bg-slate-50 flex items-center gap-2.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed group"
                          >
                            <span className="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
                              <Headphones className="w-4 h-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="font-medium text-slate-900 group-hover:text-teal-700 transition-colors truncate">
                                人工同传音轨
                              </div>
                              <div className="text-[11px] text-slate-400 truncate mt-0.5">
                                独立保存的同传译员音轨
                              </div>
                            </div>
                            <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 font-mono text-[10px] font-medium shrink-0">
                              {getAudioFormatLabel(resolvedInterpretedAudioUrl)}
                            </span>
                          </button>
                        )}
                      </div>
                    </>
                  )}

                  {/* Compact Secondary Text & Archive Grid */}
                  <div className="my-2 border-t border-slate-100" />
                  <div className="px-2 pb-1.5 text-[10.5px] font-medium text-slate-400">
                    文本与存档
                  </div>
                  <div className="grid grid-cols-2 gap-1 px-0.5">
                    {(isPureTextNote
                      ? [
                          {
                            id: 'manual' as const,
                            label: '笔记正文',
                            ext: '.md',
                            disabled: !note.manualNotes.trim(),
                          },
                          {
                            id: 'ai' as const,
                            label: 'AI 总结',
                            ext: '.md',
                            disabled: !activeVersion,
                          },
                          {
                            id: 'actions' as const,
                            label: `待办 (${note.actionItems.length})`,
                            ext: '.md',
                            disabled: note.actionItems.length === 0,
                          },
                        ]
                      : [
                          {
                            id: 'transcript' as const,
                            label: '转写文本',
                            ext: '.txt',
                            disabled: note.rawTranscript.length === 0,
                          },
                          {
                            id: 'manual' as const,
                            label: '人工笔记',
                            ext: '.md',
                            disabled: !note.manualNotes.trim(),
                          },
                          {
                            id: 'ai' as const,
                            label: 'AI 纪要',
                            ext: '.md',
                            disabled: !activeVersion,
                          },
                          {
                            id: 'actions' as const,
                            label: `行动 (${note.actionItems.length})`,
                            ext: '.md',
                            disabled: note.actionItems.length === 0,
                          },
                        ]
                    ).map((exp) => (
                      <button
                        key={exp.id}
                        type="button"
                        onClick={() => {
                          void handleDownloadExport(exp.id);
                          setShowExportMenu(false);
                        }}
                        disabled={exp.disabled}
                        className="h-8 px-2.5 rounded-lg bg-slate-50/80 hover:bg-slate-100 border border-slate-200/60 text-left flex items-center justify-between gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <span className="text-[11.5px] font-medium text-slate-700 truncate">
                          {exp.label}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 shrink-0">
                          {exp.ext}
                        </span>
                      </button>
                    ))}
                    {!isPureTextNote && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            void handleDownloadExport('roles-json');
                            setShowExportMenu(false);
                          }}
                          className="h-8 px-2.5 rounded-lg bg-slate-50/80 hover:bg-slate-100 border border-slate-200/60 text-left flex items-center justify-between gap-1.5 transition-colors"
                        >
                          <span className="text-[11.5px] font-medium text-slate-700 truncate">
                            发言/译员/听众
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 shrink-0">.json</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void handleDownloadExport('roles-md');
                            setShowExportMenu(false);
                          }}
                          className="h-8 px-2.5 rounded-lg bg-slate-50/80 hover:bg-slate-100 border border-slate-200/60 text-left flex items-center justify-between gap-1.5 transition-colors"
                        >
                          <span className="text-[11.5px] font-medium text-slate-700 truncate">
                            角色发言报告
                          </span>
                          <span className="font-mono text-[10px] text-slate-400 shrink-0">.md</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void handleDownloadExport('json');
                        setShowExportMenu(false);
                      }}
                      className="col-span-2 h-8 px-2.5 rounded-lg bg-slate-50/80 hover:bg-slate-100 border border-slate-200/60 text-left flex items-center justify-between gap-2 transition-colors"
                    >
                      <span className="text-[11.5px] font-medium text-slate-700 truncate">
                        完整结构化存档
                        <span className="text-[10.5px] text-slate-400 font-normal ml-1.5">
                          含元数据与历史版本
                        </span>
                      </span>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">.json</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Calm Distraction-Free Document Canvas */}
      <main
        className={`flex-1 w-full max-w-[920px] mx-auto px-6 sm:px-10 pt-8 space-y-5 ${
          isPureTextNote ? 'pb-14' : 'pb-20'
        }`}
      >
        {/* Live Listener Speaking Request / Active Remote Speaker Banner (in-meeting only) */}
        {!isPureTextNote && !isPostMeeting && linkedRoom && onUpdateRoom && (pendingSpeakerRequests.length > 0 || activeRemoteSpeaker) && (
          <div className="space-y-2">
            {pendingSpeakerRequests.length > 0 && (
              <div className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
                  <Mic className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="text-amber-900 truncate">
                    <strong>{pendingSpeakerRequests[0].requesterName}</strong> 申请发言
                    {pendingSpeakerRequests.length > 1 ? `（另有 ${pendingSpeakerRequests.length - 1} 人排队）` : ''}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateRoom(linkedRoom.id, (prev) =>
                        approveSpeakerRequestInRoom(prev, pendingSpeakerRequests[0])
                      )
                    }
                    className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors"
                  >
                    批准发言
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateRoom(linkedRoom.id, (prev) =>
                        rejectSpeakerRequestInRoom(prev, pendingSpeakerRequests[0].id)
                      )
                    }
                    className="h-7 px-2.5 rounded-lg bg-white border border-amber-200 hover:bg-amber-100 text-amber-900 text-[11px] font-medium transition-colors"
                  >
                    拒绝
                  </button>
                  {pendingSpeakerRequests.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setShowCollabDrawer(true)}
                      className="h-7 px-2 rounded-lg text-amber-800 hover:bg-amber-100 text-[11px] font-medium transition-colors"
                    >
                      查看队列
                    </button>
                  )}
                </div>
              </div>
            )}

            {activeRemoteSpeaker && (
              <div className="px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <span className="text-emerald-900 truncate">
                    远程听众 <strong>{activeRemoteSpeaker.name}</strong> 正在发言
                    {!activeRemoteSpeaker.online ? '（已离线）' : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateRoom(linkedRoom.id, endRemoteSpeakerInRoom)}
                  className="h-7 px-2.5 rounded-lg bg-white border border-emerald-300 hover:bg-emerald-100 text-emerald-800 text-[11px] font-semibold shrink-0 transition-colors"
                >
                  结束发言
                </button>
              </div>
            )}
          </div>
        )}

        {/* Editable Display Title (Auto-generated from content unless manually renamed) */}
        <div ref={titleRowRef} className="space-y-1">
          <div className="flex items-start gap-2.5">
            <input
              type="text"
              value={note.title}
              readOnly={isSharedReadOnly}
              onChange={(e) => {
                if (isSharedReadOnly) return;
                onUpdateNote(note.id, (prev) => ({
                  ...prev,
                  title: e.target.value,
                  titleManuallyEdited: true,
                  isDraft: false,
                  updatedAt: Date.now(),
                }));
              }}
              placeholder={
                isPureTextNote
                  ? '输入笔记标题...'
                  : '输入记录标题（留空将根据内容自动生成）...'
              }
              className="flex-1 min-w-0 text-2xl sm:text-[26px] font-bold text-slate-900 placeholder:text-slate-300 bg-transparent border-none focus:outline-none tracking-tight leading-snug"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
            <span>{note.dateLabel} · {note.timeLabel}</span>
            {isPureTextNote ? (
              <>
                <span aria-hidden="true">·</span>
                <span className={activeVersion ? 'text-[#2563EB] font-medium' : 'text-slate-500'}>
                  {note.aiStatus === 'generating-minutes' || aiGenLoading
                    ? '总结生成中'
                    : note.aiStatus === 'failed'
                    ? '生成失败'
                    : activeVersion
                    ? '已生成总结'
                    : '已保存'}
                </span>
              </>
            ) : (
              <>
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
                {note.sourceUrl && (
                  <>
                    <span aria-hidden="true">·</span>
                    <a
                      href={note.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#2563EB] hover:underline font-medium"
                    >
                      <Link2 className="w-3 h-3 shrink-0" />
                      <span>原链接</span>
                      <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                    </a>
                  </>
                )}
              </>
            )}
          </div>
        </div>

        {/* Compact Toolbar — Pure Text Mode vs Post-Meeting vs In-Meeting */}
        <div
          ref={toolbarRef}
          className="sticky top-14 z-20 -mx-6 sm:-mx-10 px-6 sm:px-10 py-2.5 bg-[#F6F8FC] border-b border-slate-200/70 flex flex-wrap items-center justify-between gap-x-3 gap-y-2"
        >
          {isPureTextNote ? (
            <>
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 border border-slate-200/70 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('notes')}
                  className={`h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    activeTab === 'notes'
                      ? 'bg-white text-[#2563EB] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>文字编辑</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('ai-minutes');
                    setAiSubTab('minutes');
                  }}
                  className={`h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    activeTab === 'ai-minutes'
                      ? 'bg-white text-[#2563EB] shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>AI 总结</span>
                  {note.generatedVersions.length > 0 && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => setShowTemplateModal(true)}
                  title="切换或管理总结模板"
                  className="h-8 px-3 rounded-full bg-white border border-slate-200 hover:border-blue-300 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 transition-colors max-w-[180px]"
                >
                  <Layers className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                  <span className="truncate">{selectedTemplate?.name || '通用模板'}</span>
                  <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleGenerateAi(
                      selectedTemplate?.id === 'tpl-enhanced-granola' ? 'enhanced' : 'minutes'
                    )
                  }
                  disabled={Boolean(aiGenLoading) || note.aiStatus === 'generating-minutes'}
                  className="h-8 px-3.5 rounded-full bg-[#2563EB] text-white hover:bg-[#1D4ED8] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {aiGenLoading === 'minutes' ||
                    aiGenLoading === 'enhanced' ||
                    note.aiStatus === 'generating-minutes'
                      ? '生成中...'
                      : activeVersion
                      ? '重新生成总结'
                      : '生成总结'}
                  </span>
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
              </div>
            </>
          ) : isPostMeeting ? (
            /* Post-Meeting Flat Unified Tab Bar: AI 纪要 | 转写与翻译 | 我的笔记 | 重点标记 | 思维导图 | (可选) 来源评论 */
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 border border-slate-200/70 overflow-x-auto max-w-full">
              {(
                [
                  { id: 'ai-minutes' as const, label: 'AI 纪要', icon: Sparkles },
                  {
                    id: 'transcript' as const,
                    label: `转写与翻译${note.rawTranscript.length > 0 ? ` (${note.rawTranscript.length})` : ''}`,
                    icon: Quote,
                  },
                  { id: 'notes' as const, label: '我的笔记', icon: FileText },
                  {
                    id: 'highlights' as const,
                    label: `重点标记${note.highlights.length > 0 ? ` (${note.highlights.length})` : ''}`,
                    icon: Bookmark,
                  },
                  { id: 'mindmap' as const, label: '思维导图', icon: GitBranch },
                  ...(note.mediaComments && note.mediaComments.length > 0
                    ? [
                        {
                          id: 'comments' as const,
                          label: `来源评论 (${note.mediaComments.length})`,
                          icon: MessageSquare,
                        },
                      ]
                    : []),
                ]
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`h-7 px-2.5 sm:px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-[#2563EB] shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    } ${hl === 'minutes' && tab.id === 'ai-minutes' ? 'ring-2 ring-[#2563EB] ring-offset-1' : ''}`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          ) : (
          /* In-Meeting: [ 我的笔记/AI 纪要 ▾ | 转写记录 ] + Real-time Language Select */
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="relative inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200/70 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowLangMenu(false);
                  setShowMicMenu(false);
                  setShowNotesMenu((v) => !v);
                }}
                className={`h-7 px-2.5 sm:px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  activeTab === 'notes' || activeTab === 'ai-minutes'
                    ? 'bg-white text-[#2563EB] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {activeTab === 'ai-minutes' ? (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>AI 纪要</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-3.5 h-3.5" />
                    <span>我的笔记</span>
                  </>
                )}
                <ChevronDown
                  className={`w-3 h-3 opacity-60 transition-transform ${
                    showNotesMenu ? 'rotate-180' : ''
                  }`}
                />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowNotesMenu(false);
                  setActiveTab('transcript');
                }}
                className={`h-7 px-2.5 sm:px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  activeTab === 'transcript'
                    ? 'bg-white text-[#2563EB] shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Quote className="w-3.5 h-3.5" />
                <span>转写记录{note.rawTranscript.length > 0 ? ` (${note.rawTranscript.length})` : ''}</span>
              </button>

              {/* Merged Notes / AI Minutes Dropdown */}
              {showNotesMenu && (
                <div className="absolute left-0 top-9 w-[236px] rounded-2xl bg-white border border-slate-200/90 shadow-[0_12px_36px_rgba(15,23,42,0.12)] p-1.5 z-[60] text-xs space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('notes');
                      setShowNotesMenu(false);
                    }}
                    className={`w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 transition-colors ${
                      activeTab === 'notes'
                        ? 'bg-slate-100 text-slate-900 font-medium'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 text-slate-500" />
                      <span>我的笔记</span>
                    </span>
                    {activeTab === 'notes' && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                  </button>

                  <div
                    className={`w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-1.5 transition-colors ${
                      activeTab === 'ai-minutes'
                        ? 'bg-slate-100 text-slate-900 font-medium'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('ai-minutes');
                        setShowNotesMenu(false);
                      }}
                      className="flex-1 min-w-0 py-0.5 flex items-center gap-2 text-left"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                      <span className="truncate">AI 纪要</span>
                      {!isPostMeeting && (
                        <span className="text-[10px] text-slate-400 font-normal shrink-0">
                          结束后生成
                        </span>
                      )}
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {isPostMeeting && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowNotesMenu(false);
                            void handleGenerateAi('minutes');
                          }}
                          disabled={Boolean(aiGenLoading) || note.aiStatus === 'generating-minutes'}
                          title="重新生成 AI 纪要"
                          aria-label="重新生成 AI 纪要"
                          className="h-6 px-1.5 rounded-lg bg-white border border-slate-200 hover:bg-[#EEF4FF] hover:border-blue-200 hover:text-[#2563EB] text-slate-600 inline-flex items-center gap-1 text-[10px] font-medium transition-colors disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${
                              aiGenLoading || note.aiStatus === 'generating-minutes'
                                ? 'animate-spin'
                                : ''
                            }`}
                          />
                          <span>重生成</span>
                        </button>
                      )}
                      {activeTab === 'ai-minutes' && (
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      )}
                    </div>
                  </div>

                  {templates.length > 0 && (
                    <>
                      <div className="my-1 border-t border-slate-100" />
                      <div className="px-2.5 py-1 text-[10px] font-medium text-slate-400">
                        {isPostMeeting ? '切换模板并生成' : '默认纪要模板'}
                      </div>
                      {templates.slice(0, 3).map((tpl) => {
                        const isSel = selectedTemplateId === tpl.id;
                        return (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() => {
                              setSelectedTemplateId(tpl.id);
                              setShowNotesMenu(false);
                              if (isPostMeeting) {
                                void handleGenerateAi('minutes');
                              } else {
                                setActiveTab('ai-minutes');
                              }
                            }}
                            className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-[11px] transition-colors ${
                              isSel
                                ? 'text-[#2563EB] bg-[#EEF4FF]/70 font-medium'
                                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                            }`}
                          >
                            <span className="truncate">{tpl.name}</span>
                            {isSel && <Check className="w-3 h-3 shrink-0" />}
                          </button>
                        );
                      })}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Unified 4-Mode Language & Translation Drawer Trigger (In-Meeting Only) */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowLangMenu((v) => !v);
                  setShowMicMenu(false);
                }}
                className={`h-8 max-w-[180px] px-2.5 rounded-full bg-white border border-slate-200/90 hover:bg-slate-50 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 shadow-2xs transition-all ${hl === 'lang' ? 'ring-2 ring-[#2563EB] ring-offset-2 shadow-[0_0_0_6px_rgba(37,99,235,0.12)]' : ''}`}
                title={
                  translationMode === 'multilingual'
                    ? `${multiInputs.map((c) => getRecordLangLabel(c)).join('/')} → ${multiTargetSummary.map((c) => getRecordLangLabel(c)).join('/')}（多语言翻译设置）`
                    : '语言与实时翻译设置'
                }
              >
                <Languages className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span className="truncate whitespace-nowrap">
                  {translationMode === 'transcribe-only'
                    ? `${getRecordLangShort(note.sourceLang)} · 仅转写`
                    : translationMode === 'bilingual'
                    ? `${getRecordLangShort(note.bilingualPair?.[0] || 'zh')} ↔ ${getRecordLangShort(note.bilingualPair?.[1] || 'en')}`
                    : translationMode === 'multilingual'
                    ? multiInputs.length <= 2
                      ? `多语 · ${multiInputs.map((c) => getRecordLangShort(c)).join('/')}`
                      : `多语 (${multiInputs.length}语)`
                    : `${getRecordLangShort(note.sourceLang)} → ${getRecordLangShort(note.targetLang)}`}
                </span>
                <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
              </button>

              {showLangMenu &&
                typeof document !== 'undefined' &&
                (() => {
                  const langDrawerEl = (
                <>
                  <div
                    className="fixed inset-0 bg-slate-900/15 z-[65]"
                    onClick={() => setShowLangMenu(false)}
                    aria-hidden="true"
                  />
                  <div
                    role="dialog"
                    aria-label="翻译设置"
                    className={`fixed inset-y-0 right-0 w-full bg-white border-l border-slate-200 shadow-2xl z-[70] flex flex-col text-xs ${
                      embedded ? 'max-w-[340px]' : 'max-w-[380px]'
                    }`}
                  >
                    <div className="px-5 h-14 border-b border-slate-100 flex items-center justify-between shrink-0">
                      <div className="flex items-center gap-2">
                        <Languages className="w-4 h-4 text-[#2563EB]" />
                        <span className="text-sm font-semibold text-slate-900">翻译设置</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowLangMenu(false)}
                        aria-label="关闭翻译设置"
                        className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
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
                            if (isRecording || isPaused) {
                              showSelectionToast(`已切换为「${m.label}」，无需结束当前记录`);
                            }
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
                          if (isRecording || isPaused) {
                            showSelectionToast(`识别语言已切换为「${getRecordLangLabel(val)}」，无需结束当前记录`);
                          }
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
                    <div className="space-y-3.5">
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        识别一次，分别生成各语种译文。输入语言和目标语言均可选择一种或多种。
                      </p>

                      {/* Multi Input Languages */}
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-medium text-slate-600">输入语言</div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {multiInputs.map((code) => (
                            <span
                              key={code}
                              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#EEF4FF] border border-blue-200/80 text-[#2563EB] font-medium text-[11.5px]"
                            >
                              {getRecordLangLabel(code)}
                              {multiInputs.length > 1 && (
                                <button
                                  type="button"
                                  aria-label={`移除${getRecordLangLabel(code)}`}
                                  onClick={() => {
                                    const nextInputs = multiInputs.filter((c) => c !== code);
                                    const nextMap = buildDefaultPerSourceTargets(
                                      nextInputs,
                                      note.perSourceTargets,
                                      multiTargets
                                    );
                                    saveLanguagePrefs({
                                      multiInputLangs: nextInputs,
                                      perSourceTargets: nextMap,
                                    });
                                    onUpdateNote(note.id, (prev) => ({
                                      ...prev,
                                      sourceLang: 'auto',
                                      multiInputLangs: nextInputs,
                                      perSourceTargets: nextMap,
                                      updatedAt: Date.now(),
                                    }));
                                  }}
                                  className="text-blue-400 hover:text-blue-700"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </span>
                          ))}
                          {TARGET_LANGUAGE_OPTIONS.some((o) => !multiInputs.includes(o.code)) && (
                            <select
                              value=""
                              aria-label="添加输入语言"
                              onChange={(e) => {
                                const val = e.target.value;
                                if (!val) return;
                                const nextInputs = [...multiInputs, val];
                                const nextMap = buildDefaultPerSourceTargets(
                                  nextInputs,
                                  note.perSourceTargets,
                                  multiTargets
                                );
                                saveLanguagePrefs({
                                  multiInputLangs: nextInputs,
                                  perSourceTargets: nextMap,
                                });
                                onUpdateNote(note.id, (prev) => ({
                                  ...prev,
                                  sourceLang: 'auto',
                                  multiInputLangs: nextInputs,
                                  perSourceTargets: nextMap,
                                  updatedAt: Date.now(),
                                }));
                              }}
                              className="h-7 px-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-[11px] focus:outline-none focus:border-[#2563EB]"
                            >
                              <option value="">添加语言</option>
                              {TARGET_LANGUAGE_OPTIONS.filter((o) => !multiInputs.includes(o.code)).map(
                                (opt) => (
                                  <option key={opt.code} value={opt.code}>
                                    {opt.label}
                                  </option>
                                )
                              )}
                            </select>
                          )}
                        </div>
                      </div>

                      {/* Output Layout Mode */}
                      <div className="flex items-center gap-2.5">
                        <label className="text-[11px] font-medium text-slate-600 shrink-0">输出方式</label>
                        <select
                          value={multiOutputLayout}
                          onChange={(e) => {
                            const nextLayout = e.target.value as 'unified' | 'per-source';
                            const nextMap = buildDefaultPerSourceTargets(
                              multiInputs,
                              note.perSourceTargets,
                              multiTargets
                            );
                            saveLanguagePrefs({
                              multiOutputLayout: nextLayout,
                              perSourceTargets: nextMap,
                            });
                            onUpdateNote(note.id, (prev) => ({
                              ...prev,
                              multiOutputLayout: nextLayout,
                              perSourceTargets: nextMap,
                              updatedAt: Date.now(),
                            }));
                          }}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-slate-800 text-[11.5px] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                        >
                          <option value="unified">统一输出目标语言</option>
                          <option value="per-source">按源语言配置目标</option>
                        </select>
                      </div>

                      {multiOutputLayout === 'per-source' ? (
                        <div className="space-y-2.5">
                          <p className="text-[10.5px] text-slate-500 leading-relaxed">
                            选择多种输入语言时，每种语言默认翻译为其余输入语言，仍可手动调整。
                          </p>
                          {multiInputs.map((src) => {
                            const targetsForSrc = multiPerSourceTargets[src] || [];
                            const availableForSrc = TARGET_LANGUAGE_OPTIONS.filter(
                              (o) => o.code !== src && !targetsForSrc.includes(o.code)
                            );
                            return (
                              <div
                                key={src}
                                className="rounded-xl bg-slate-50/80 border border-slate-200/75 p-2.5 space-y-1.5"
                              >
                                <div className="text-[11px] font-medium text-slate-700">
                                  {getRecordLangLabel(src)} → 目标语言
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {targetsForSrc.map((tgt) => (
                                    <span
                                      key={tgt}
                                      className="inline-flex items-center gap-1 h-7 px-2 rounded-lg bg-white border border-blue-200/80 text-[#2563EB] font-medium text-[11px]"
                                    >
                                      {getRecordLangLabel(tgt)}
                                      {targetsForSrc.length > 1 && (
                                        <button
                                          type="button"
                                          aria-label={`移除${getRecordLangLabel(src)}目标${getRecordLangLabel(tgt)}`}
                                          onClick={() => {
                                            const nextList = targetsForSrc.filter((c) => c !== tgt);
                                            const nextMap = { ...multiPerSourceTargets, [src]: nextList };
                                            saveLanguagePrefs({ perSourceTargets: nextMap });
                                            onUpdateNote(note.id, (prev) => ({
                                              ...prev,
                                              perSourceTargets: nextMap,
                                              updatedAt: Date.now(),
                                            }));
                                          }}
                                          className="text-blue-400 hover:text-blue-700"
                                        >
                                          <X className="w-3 h-3" />
                                        </button>
                                      )}
                                    </span>
                                  ))}
                                  {availableForSrc.length > 0 && (
                                    <select
                                      value=""
                                      aria-label={`为${getRecordLangLabel(src)}添加目标语言`}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        if (!val) return;
                                        const nextMap = {
                                          ...multiPerSourceTargets,
                                          [src]: [...targetsForSrc, val],
                                        };
                                        saveLanguagePrefs({ perSourceTargets: nextMap });
                                        onUpdateNote(note.id, (prev) => ({
                                          ...prev,
                                          perSourceTargets: nextMap,
                                          updatedAt: Date.now(),
                                        }));
                                      }}
                                      className="h-7 px-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-[11px] focus:outline-none focus:border-[#2563EB]"
                                    >
                                      <option value="">添加语言</option>
                                      {availableForSrc.map((opt) => (
                                        <option key={opt.code} value={opt.code}>
                                          {opt.label}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>
                              </div>
                            );
                          })}

                          {!note.onlySelectedInputLangs && (
                            <div className="rounded-xl bg-slate-50/50 border border-dashed border-slate-200 p-2.5 space-y-1.5">
                              <div className="text-[11px] font-medium text-slate-600">
                                未匹配语言的默认目标
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {multiFallbackTargets.map((code) => (
                                  <span
                                    key={code}
                                    className="inline-flex items-center gap-1 h-7 px-2 rounded-lg bg-white border border-slate-200 text-slate-700 font-medium text-[11px]"
                                  >
                                    {getRecordLangLabel(code)}
                                    {multiFallbackTargets.length > 1 && (
                                      <button
                                        type="button"
                                        aria-label={`移除默认目标${getRecordLangLabel(code)}`}
                                        onClick={() => {
                                          const nextFallback = multiFallbackTargets.filter((c) => c !== code);
                                          saveLanguagePrefs({ fallbackTargetLangs: nextFallback });
                                          onUpdateNote(note.id, (prev) => ({
                                            ...prev,
                                            fallbackTargetLangs: nextFallback,
                                            updatedAt: Date.now(),
                                          }));
                                        }}
                                        className="text-slate-400 hover:text-slate-700"
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    )}
                                  </span>
                                ))}
                                {TARGET_LANGUAGE_OPTIONS.some((o) => !multiFallbackTargets.includes(o.code)) && (
                                  <select
                                    value=""
                                    aria-label="添加默认目标语言"
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      if (!val) return;
                                      const nextFallback = [...multiFallbackTargets, val];
                                      saveLanguagePrefs({ fallbackTargetLangs: nextFallback });
                                      onUpdateNote(note.id, (prev) => ({
                                        ...prev,
                                        fallbackTargetLangs: nextFallback,
                                        updatedAt: Date.now(),
                                      }));
                                    }}
                                    className="h-7 px-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-[11px] focus:outline-none focus:border-[#2563EB]"
                                  >
                                    <option value="">添加语言</option>
                                    {TARGET_LANGUAGE_OPTIONS.filter(
                                      (o) => !multiFallbackTargets.includes(o.code)
                                    ).map((opt) => (
                                      <option key={opt.code} value={opt.code}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-medium text-slate-600">目标语言</div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {multiTargets.map((code) => (
                              <span
                                key={code}
                                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[#EEF4FF] border border-blue-200/80 text-[#2563EB] font-medium text-[11.5px]"
                              >
                                {getRecordLangLabel(code)}
                                {multiTargets.length > 1 && (
                                  <button
                                    type="button"
                                    aria-label={`移除目标${getRecordLangLabel(code)}`}
                                    onClick={() => {
                                      const nextTargets = multiTargets.filter((c) => c !== code);
                                      saveLanguagePrefs({
                                        targetLangs: nextTargets,
                                        targetLang: nextTargets[0],
                                      });
                                      onUpdateNote(note.id, (prev) => ({
                                        ...prev,
                                        targetLangs: nextTargets,
                                        targetLang: nextTargets[0],
                                        updatedAt: Date.now(),
                                      }));
                                    }}
                                    className="text-blue-400 hover:text-blue-700"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                )}
                              </span>
                            ))}
                            {TARGET_LANGUAGE_OPTIONS.some((o) => !multiTargets.includes(o.code)) && (
                              <select
                                value=""
                                aria-label="添加目标语言"
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (!val) return;
                                  const nextTargets = [...multiTargets, val];
                                  saveLanguagePrefs({
                                    targetLangs: nextTargets,
                                    targetLang: nextTargets[0],
                                  });
                                  onUpdateNote(note.id, (prev) => ({
                                    ...prev,
                                    targetLangs: nextTargets,
                                    targetLang: nextTargets[0],
                                    updatedAt: Date.now(),
                                  }));
                                }}
                                className="h-7 px-2 rounded-lg border border-slate-200 bg-white text-slate-600 text-[11px] focus:outline-none focus:border-[#2563EB]"
                              >
                                <option value="">添加语言</option>
                                {TARGET_LANGUAGE_OPTIONS.filter((o) => !multiTargets.includes(o.code)).map(
                                  (opt) => (
                                    <option key={opt.code} value={opt.code}>
                                      {opt.label}
                                    </option>
                                  )
                                )}
                              </select>
                            )}
                          </div>
                        </div>
                      )}

                      <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer select-none text-[11.5px]">
                        <input
                          type="checkbox"
                          checked={Boolean(note.onlySelectedInputLangs)}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            saveLanguagePrefs({ onlySelectedInputLangs: checked });
                            onUpdateNote(note.id, (prev) => ({
                              ...prev,
                              onlySelectedInputLangs: checked,
                              updatedAt: Date.now(),
                            }));
                          }}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                        />
                        <span>仅翻译所选输入语言</span>
                        <span
                          title="开启后，识别到输入语言列表之外的语种时仅保留原文，不触发翻译。"
                          className="inline-flex items-center text-slate-400 hover:text-slate-600"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                        </span>
                      </label>
                    </div>
                  )}

                  {/* Translation-only settings hidden in transcribe-only mode */}
                  {!isTranscribeOnly && (
                    <div className="pt-2.5 border-t border-slate-100 space-y-2">
                      <label className="flex items-center justify-between gap-2 cursor-pointer">
                        <span className="text-slate-700">转写区显示双语对照</span>
                        <input
                          type="checkbox"
                          checked={showBilingual}
                          onChange={(e) => {
                            setShowBilingual(e.target.checked);
                            setTranscriptDisplayMode(e.target.checked ? 'bilingual' : 'source');
                          }}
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

                    </div>
                    <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/60 shrink-0">
                      <p className="text-[11px] text-slate-400">
                        会中切换语言不会影响此前已生成的原文与译文。
                      </p>
                    </div>
                  </div>
                </>
                  );
                  return createPortal(langDrawerEl, portalContainer || document.body);
                })()}
            </div>
          </div>
          )}

          {/* Right: Copy, Search (+ Audio Player Toggle ONLY Post-Meeting, + Live Mic Controls ONLY In-Meeting) */}
          {!isPureTextNote && (
          <div className="flex flex-wrap items-center gap-1.5 max-w-full">
            {!isPostMeeting && activeTab === 'transcript' && (filteredSegments.length > 0 || !isTranscribeOnly) && (
              <>
                {filteredSegments.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleSelectAllFiltered}
                    className={`h-8 px-2.5 rounded-full text-[11.5px] font-medium border whitespace-nowrap shadow-2xs transition-colors ${
                      allFilteredSelected
                        ? 'bg-[#EEF4FF] border-blue-200 text-[#2563EB]'
                        : 'bg-white border-slate-200/90 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    {allFilteredSelected ? '取消全选' : '全选'}
                  </button>
                )}
                {!isTranscribeOnly && (
                  <div
                    role="group"
                    aria-label="字幕显示模式"
                    className="inline-flex items-center p-0.5 rounded-full bg-slate-100 border border-slate-200/70 shrink-0"
                  >
                    {(
                      [
                        { id: 'bilingual', label: '双语' },
                        { id: 'source', label: '原文' },
                        { id: 'target', label: '译文' },
                      ] as const
                    ).map((dm) => {
                      const active = transcriptDisplayMode === dm.id;
                      return (
                        <button
                          key={dm.id}
                          type="button"
                          onClick={() => {
                            setTranscriptDisplayMode(dm.id);
                            setShowBilingual(dm.id !== 'source');
                          }}
                          className={`h-7 px-2.5 rounded-full text-[11.5px] font-medium whitespace-nowrap transition-all ${
                            active
                              ? 'bg-white text-[#2563EB] shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {dm.label}
                        </button>
                      );
                    })}
                  </div>
                )}
                <span className="h-4 w-px bg-slate-200/80 mx-0.5 hidden sm:block shrink-0" />
              </>
            )}
            {isPostMeeting && (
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
            )}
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

            {/* Live Recording & Mic Settings ONLY when In-Meeting (Forbidden Post-Meeting) */}
            {!isPostMeeting && (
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
                  onClick={() => handleRequestStartRecording(note.audioSourceMode)}
                  className={`h-6 px-2.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-medium inline-flex items-center gap-1 transition-all ${hl === 'start' ? 'ring-2 ring-[#2563EB] ring-offset-2 shadow-[0_0_0_6px_rgba(37,99,235,0.14)] animate-pulse' : ''}`}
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
                    className={`h-6 w-6 rounded-full bg-slate-200/90 hover:bg-slate-300 text-slate-800 flex items-center justify-center transition-all ${hl === 'end' ? 'ring-2 ring-[#2563EB] ring-offset-2 bg-red-500 hover:bg-red-600 text-white shadow-[0_0_0_6px_rgba(37,99,235,0.14)]' : ''}`}
                  >
                    <Square className="w-2.5 h-2.5 fill-current" />
                  </button>
                </div>
              )}

              {/* Granola Screenshot 5: Transcription Settings Dropdown */}
              {showMicMenu && (
                <div className="absolute right-0 top-10 w-[268px] rounded-2xl bg-white border border-slate-200/90 shadow-[0_12px_40px_rgba(0,0,0,0.12)] py-2 z-[60] text-xs">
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
                </div>
              )}
            </div>
            )}
          </div>
          )}
        </div>

        {/* Status / Warning Banners (only shown when active; hidden in pure text mode) */}
        {!isPureTextNote && (
          audioWarning ||
          uploadStatus ||
          showTroubleshoot ||
          systemAudioActive ||
          (isRecording && note.audioSourceMode === 'mic' && !systemAudioActive)
        ) && (
          <div className="space-y-2 text-xs">
            {systemAudioActive && !audioWarning && (
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EEF4FF] text-[#2563EB] text-[11px]">
                <Monitor className="w-3 h-3 shrink-0" />
                <span>
                  {isRecording || isPaused
                    ? '正在同步采集系统共享音频'
                    : '已保留系统音频共享，下次开会点「开始」免弹窗直接复用'}
                </span>
                <button
                  type="button"
                  onClick={() => meetingAudioCapture.releaseSystemAudio()}
                  className="text-[11px] font-medium text-[#1D4ED8]/80 hover:text-[#1D4ED8] underline underline-offset-2 ml-0.5"
                >
                  停止共享
                </button>
              </div>
            )}
            {isRecording && note.audioSourceMode === 'mic' && !systemAudioActive && !audioWarning && (
              <div className="px-3.5 py-2 rounded-xl bg-amber-50/90 border border-amber-200/80 text-amber-900 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-xs">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>当前仅录麦克风。如正在使用腾讯会议、Zoom 或飞书会议，请开启系统音频以录制对方声音。</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleRequestStartRecording('mic+system')}
                  className="h-7 px-2.5 rounded-lg bg-white hover:bg-amber-100/70 border border-amber-300/90 text-[11px] font-semibold text-amber-900 whitespace-nowrap transition-colors"
                >
                  开启系统音频
                </button>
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

        {/* Collapsible Inline Audio Player Card (Post-Meeting Only; Dual-Track strictly hidden on normal records) */}
        {!isPureTextNote && isPostMeeting && (showAudioPlayer || audioIsPlaying) && (
          <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3 space-y-2.5 shadow-2xs">
            {isHumanInterpretationSession ? (
              <>
                {resolvedOriginalAudioUrl && (
                  <audio
                    ref={origAudioElRef}
                    src={resolvedOriginalAudioUrl}
                    onTimeUpdate={(e) => {
                      if (activeAudioTrack === 'original') setAudioCurrentSec(e.currentTarget.currentTime);
                    }}
                    onPlay={() => {
                      if (activeAudioTrack === 'original') setAudioIsPlaying(true);
                    }}
                    onPause={() => {
                      if (activeAudioTrack === 'original') setAudioIsPlaying(false);
                    }}
                    onEnded={() => {
                      if (activeAudioTrack === 'original') setAudioIsPlaying(false);
                    }}
                    className="hidden"
                  />
                )}
                {resolvedInterpretedAudioUrl && (
                  <audio
                    ref={interpAudioElRef}
                    src={resolvedInterpretedAudioUrl}
                    onTimeUpdate={(e) => {
                      if (activeAudioTrack === 'interpreted') setAudioCurrentSec(e.currentTarget.currentTime);
                    }}
                    onPlay={() => {
                      if (activeAudioTrack === 'interpreted') setAudioIsPlaying(true);
                    }}
                    onPause={() => {
                      if (activeAudioTrack === 'interpreted') setAudioIsPlaying(false);
                    }}
                    onEnded={() => {
                      if (activeAudioTrack === 'interpreted') setAudioIsPlaying(false);
                    }}
                    className="hidden"
                  />
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 text-[11px]">
                    <button
                      type="button"
                      onClick={() => switchAudioTrack('original')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors inline-flex items-center gap-1.5 ${
                        activeAudioTrack === 'original'
                          ? 'bg-white text-[#2563EB] shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
                      发言人原声
                      <span className="text-[10px] text-slate-400">
                        {resolvedOriginalAudioUrl ? '已保存' : '时间轴'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => switchAudioTrack('interpreted')}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors inline-flex items-center gap-1.5 ${
                        activeAudioTrack === 'interpreted'
                          ? 'bg-white text-emerald-700 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      人工同传译音
                      <span className="text-[10px] text-slate-400">
                        {resolvedInterpretedAudioUrl ? '已保存' : '未独立捕获'}
                      </span>
                    </button>
                  </div>
                  <span className="text-[10.5px] text-slate-400">
                    {note.dualTrackNote ||
                      (resolvedOriginalAudioUrl && resolvedInterpretedAudioUrl
                        ? '双音轨已分别保存 · 点击时间戳同步定位'
                        : '点击任意时间戳可同步定位双音轨')}
                  </span>
                </div>
              </>
            ) : (
              note.localAudioUrl && (
                <audio
                  ref={audioElRef}
                  src={note.localAudioUrl}
                  onTimeUpdate={(e) => setAudioCurrentSec(e.currentTarget.currentTime)}
                  onPlay={() => setAudioIsPlaying(true)}
                  onPause={() => setAudioIsPlaying(false)}
                  onEnded={() => setAudioIsPlaying(false)}
                  className="hidden"
                />
              )
            )}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => {
                  const activeEl = getActiveAudioEl();
                  if (activeEl) {
                    if (audioIsPlaying) activeEl.pause();
                    else void activeEl.play().catch(() => {});
                  } else {
                    setAudioIsPlaying((v) => !v);
                  }
                }}
                aria-label={audioIsPlaying ? '暂停播放' : '播放音频'}
                className={`w-8 h-8 rounded-full text-white flex items-center justify-center shrink-0 transition-colors ${
                  isHumanInterpretationSession && activeAudioTrack === 'interpreted'
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-[#2563EB] hover:bg-[#1D4ED8]'
                }`}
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
                className={`flex-1 min-w-0 h-1.5 cursor-pointer ${
                  isHumanInterpretationSession && activeAudioTrack === 'interpreted'
                    ? 'accent-emerald-600'
                    : 'accent-[#2563EB]'
                }`}
              />
              <span className="text-[11px] font-mono text-slate-600 tabular-nums shrink-0 whitespace-nowrap">
                {formatClockMMSS(audioCurrentSec)} / {formatClockMMSS(note.durationSec || 0)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1.5 truncate">
                <Headphones className="w-3 h-3 shrink-0" />
                {isHumanInterpretationSession
                  ? activeAudioTrack === 'interpreted'
                    ? resolvedInterpretedAudioUrl
                      ? '正在回放人工同传译音轨 · 点击任意时间戳即可跳转定位'
                      : '当前记录未捕获到独立译音文件（需译员/系统独立音轨权限），可切换「发言人原声」回放'
                    : resolvedOriginalAudioUrl
                    ? '正在回放发言人原声音轨 · 点击任意时间戳即可跳转定位'
                    : '发言人原声时间轴预览 · 点击时间戳可定位'
                  : note.localAudioUrl
                  ? '原始录音文件已就绪 · 点击任意时间戳即可跳转定位'
                  : note.durationSec > 0
                  ? `${note.micDeviceName || '会议录音轨'} · 当前为时间轴定位预览（点击时间戳可跳转）`
                  : '尚未录制音频，点击「开始」录制后可回放'}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (audioElRef.current) audioElRef.current.pause();
                  if (origAudioElRef.current) origAudioElRef.current.pause();
                  if (interpAudioElRef.current) interpAudioElRef.current.pause();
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

        {/* TAB 1: My Notes — Minimal Open Canvas */}
        {activeTab === 'notes' && (
          <div className="pt-2 space-y-6">
            <div className="group">
              <textarea
                ref={manualEditorRef}
                value={note.manualNotes}
                readOnly={isSharedReadOnly}
                onChange={(e) => {
                  if (isSharedReadOnly) return;
                  onUpdateNote(note.id, (prev) => ({
                    ...prev,
                    manualNotes: e.target.value,
                    recoverySavedAt: formatNowHHMM(),
                    updatedAt: Date.now(),
                  }));
                }}
                placeholder={isPureTextNote ? '在这里开始书写你的文字笔记...' : '在这里记录你的笔记...'}
                className={`w-full px-1 py-1 text-[15px] leading-[1.85] text-slate-800 bg-transparent border-none resize-none focus:outline-none placeholder:text-slate-400/80 ${
                  isPureTextNote ? 'min-h-[520px]' : 'min-h-[420px]'
                }`}
              />

              {/* Subtle Formatting Strip — Revealed Only on Focus/Hover */}
              {!isSharedReadOnly && (
              <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => appendManualMarkdown('## 标题\n')}
                    className="h-6 px-2 rounded-md hover:bg-slate-100 hover:text-slate-700 font-semibold transition-colors"
                  >
                    H2
                  </button>
                  <button
                    type="button"
                    onClick={() => appendManualMarkdown('- ')}
                    className="h-6 px-2 rounded-md hover:bg-slate-100 hover:text-slate-700 inline-flex items-center gap-1 transition-colors"
                  >
                    <ListIcon className="w-3 h-3" />
                    列表
                  </button>
                  <button
                    type="button"
                    onClick={() => appendManualMarkdown('1. ')}
                    className="h-6 px-2 rounded-md hover:bg-slate-100 hover:text-slate-700 inline-flex items-center gap-1 transition-colors"
                  >
                    <ListOrdered className="w-3 h-3" />
                    编号
                  </button>
                  {!isPureTextNote && (
                    <button
                      type="button"
                      onClick={() => appendManualMarkdown(`\n> [标记 ${formatClockMMSS(note.durationSec)}] `)}
                      className="h-6 px-2 rounded-md hover:bg-[#EEF4FF] hover:text-[#2563EB] inline-flex items-center gap-1 transition-colors"
                    >
                      <Bookmark className="w-3 h-3" />
                      时间戳
                    </button>
                  )}
                </div>
                <span className="text-[11px] text-slate-400/80 tabular-nums">
                  {isPureTextNote
                    ? `${note.manualNotes.trim().length} 字 · 自动保存`
                    : '自动保存 · 不覆盖人工笔记'}
                </span>
              </div>
              )}
            </div>

            {/* Highlights — Only Shown When Markers Exist (hidden in pure text mode) */}
            {!isPureTextNote && note.highlights.length > 0 && (
              <div className="pt-5 border-t border-slate-200/70 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                    <Bookmark className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>重点标记</span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      ({note.highlights.length})
                    </span>
                  </h4>
                </div>

                <div className="space-y-2">
                  {note.highlights.map((h) => (
                    <div
                      key={h.id}
                      className="px-3.5 py-2.5 rounded-xl bg-white/80 border border-slate-200/70 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => seekToTimestamp(h.timestampSec)}
                          title="定位到对应录音时间"
                          className="font-mono font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1 tabular-nums"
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
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Transcript — Live-only while recording/idle; full 5-view post-meeting */}
        {activeTab === 'transcript' && (
          <div className="space-y-4 pt-1">
            {isPostMeeting ? (
              <div className="flex flex-col gap-2.5 border-b border-slate-200/80 pb-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-5 overflow-x-auto">
                    {(
                      [
                        { id: 'content', label: '原文内容' },
                        { id: 'diarization', label: '区分发言人' },
                        { id: 'speaker-summary', label: '发言人总结' },
                        { id: 'polished', label: '书面化整理' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setTranscriptSubTab(st.id)}
                        className={`relative pb-1.5 text-xs whitespace-nowrap transition-colors ${
                          effectiveTranscriptSubTab === st.id
                            ? 'text-[#2563EB] font-semibold'
                            : 'text-slate-500 hover:text-slate-900 font-medium'
                        }`}
                      >
                        {st.label}
                        {effectiveTranscriptSubTab === st.id && (
                          <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#2563EB] rounded-full" />
                        )}
                      </button>
                    ))}
                  </div>

                  {/* Post-Meeting Transcript Actions: Retranscribe & Retranslate (hidden for view-only shared users) */}
                  {!isSharedReadOnly && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        if (note.localAudioUrl) {
                          showSelectionToast('请重新上传或选择原始音视频文件以重新转写');
                        }
                        audioFileRef.current?.click();
                      }}
                      title="上传音视频并重新转写"
                      className="h-7 px-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <RefreshCw className="w-3 h-3" />
                      重新转写
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRetranslateAll()}
                      disabled={retranslatingAll || note.rawTranscript.length === 0}
                      title="将全部转写重新翻译为当前目标语言"
                      className="h-7 px-2.5 rounded-lg bg-[#EEF4FF] border border-blue-200/80 hover:bg-blue-100 text-[#2563EB] text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
                    >
                      <Languages className="w-3 h-3" />
                      {retranslatingAll ? '翻译中...' : '重新翻译'}
                    </button>
                  </div>
                  )}
                </div>

                {(effectiveTranscriptSubTab === 'content' || effectiveTranscriptSubTab === 'diarization') && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    {/* View Switcher: 双语对照 / 仅原文 / 仅译文 */}
                    <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 border border-slate-200/60">
                      {(
                        [
                          { id: 'bilingual', label: '双语对照' },
                          { id: 'source', label: '仅原文' },
                          { id: 'target', label: '仅译文' },
                        ] as const
                      ).map((dm) => (
                        <button
                          key={dm.id}
                          type="button"
                          onClick={() => {
                            setTranscriptDisplayMode(dm.id);
                            setShowBilingual(dm.id !== 'source');
                          }}
                          className={`h-6 px-2.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                            transcriptDisplayMode === dm.id
                              ? 'bg-white text-[#2563EB] shadow-2xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {dm.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <select
                        value={transcriptTargetLangFilter}
                        onChange={(e) => setTranscriptTargetLangFilter(e.target.value)}
                        aria-label="切换目标语言"
                        className="h-7 px-2 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-700 focus:outline-none focus:border-[#2563EB]"
                      >
                        <option value="all">目标语言：全部已译</option>
                        <option value="zh">中文</option>
                        <option value="en">English</option>
                        <option value="ja">日本語</option>
                        <option value="ko">한국어</option>
                        <option value="vi">Tiếng Việt</option>
                        <option value="fr">Français</option>
                        <option value="de">Deutsch</option>
                        <option value="es">Español</option>
                      </select>

                      {filteredSegments.length > 0 && (
                        <button
                          type="button"
                          onClick={toggleSelectAllFiltered}
                          className={`h-7 px-2.5 rounded-lg text-[11px] font-medium border transition-colors ${
                            allFilteredSelected
                              ? 'bg-[#EEF4FF] border-blue-200 text-[#2563EB]'
                              : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {allFilteredSelected ? '取消全选' : '全选'}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : null}

            {showSearchBar && (effectiveTranscriptSubTab === 'content' || effectiveTranscriptSubTab === 'diarization') && (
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
            {effectiveTranscriptSubTab === 'speaker-summary' && (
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
            {effectiveTranscriptSubTab === 'highlights' && (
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
            {effectiveTranscriptSubTab === 'polished' && (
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
            {(effectiveTranscriptSubTab === 'content' || effectiveTranscriptSubTab === 'diarization') && (
              filteredSegments.length === 0 && !interimText ? (
                <div className="py-14 text-center text-xs text-slate-500 space-y-2">
                  <p>暂无语音转写内容</p>
                  <p>
                    {isPostMeeting
                      ? '本条记录已结束且不允许继续录音；可点击上方「重新转写」上传音视频，或新建记录。'
                      : '点击右上方「开始」启动录音与实时转写。'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                {filteredSegments.map((seg) => {
                  const isSelected = selectedSegIds.includes(seg.id);
                  const isSelfMic = isMyMicSegment(seg);
                  const isRenamingThis = renamingSegId === seg.id;
                  return (
                  <div key={seg.id} className="group flex items-start gap-2.5 sm:gap-3">
                    {/* Left Margin: Timestamp + Selection Checkbox */}
                    <div className="w-[62px] shrink-0 pt-2.5 flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => seekToTimestamp(seg.timestampSec)}
                        title="点击定位到此时间点播放"
                        className="text-[11px] font-mono text-slate-400 hover:text-[#2563EB] tabular-nums select-none transition-colors"
                      >
                        {seg.timeLabel}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSelectSeg(seg.id)}
                        aria-label={isSelected ? '取消选中此段' : '选中此段'}
                        aria-pressed={isSelected}
                        className={`w-4 h-4 rounded-[5px] border flex items-center justify-center shrink-0 transition-all ${
                          isSelected
                            ? 'bg-[#2563EB] border-[#2563EB] text-white opacity-100'
                            : selectedSegIds.length > 0
                            ? 'bg-white border-slate-300 text-transparent hover:border-[#2563EB] opacity-100'
                            : 'bg-white border-slate-300 text-transparent hover:border-[#2563EB] opacity-35 group-hover:opacity-100'
                        }`}
                      >
                        <Check className="w-2.5 h-2.5 stroke-[3]" />
                      </button>
                    </div>

                    {/* Soft Transcript Card with Selected Highlight & Mic Identity */}
                    <div
                      onClick={(e) => {
                        if (selectedSegIds.length > 0 && (e.target as HTMLElement).closest('button,input,textarea,form') === null) {
                          toggleSelectSeg(seg.id);
                        }
                      }}
                      className={`flex-1 min-w-0 rounded-2xl px-4 py-3 border transition-colors ${
                        isSelected
                          ? 'bg-[#EEF4FF]/65 border-[#2563EB]/45 shadow-2xs'
                          : seg.isHighlight
                          ? 'bg-amber-50/70 border-amber-200/80'
                          : 'bg-[#F8FAFC] border-transparent hover:bg-slate-100/80'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                        {isRenamingThis ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const nextName = renamingSpeakerValue.trim();
                              if (nextName && nextName !== seg.speaker) {
                                const oldName = seg.speaker;
                                onUpdateNote(note.id, (prev) => ({
                                  ...prev,
                                  rawTranscript: prev.rawTranscript.map((s) =>
                                    s.speaker === oldName
                                      ? {
                                          ...s,
                                          speaker: nextName,
                                          speakerConfirmed: true,
                                        }
                                      : s
                                  ),
                                  updatedAt: Date.now(),
                                }));
                              }
                              setRenamingSpeaker(null);
                              setRenamingSegId(null);
                            }}
                            className="flex flex-wrap items-center gap-1"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={renamingSpeakerValue}
                              onChange={(e) => setRenamingSpeakerValue(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setRenamingSpeaker(null);
                                  setRenamingSegId(null);
                                }
                              }}
                              placeholder="输入发言人姓名"
                              className="h-6 px-2 text-[11px] bg-white border border-blue-400 rounded-md text-slate-800 focus:outline-none w-32"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const nextName = renamingSpeakerValue.trim();
                                if (nextName) {
                                  onUpdateNote(note.id, (prev) => ({
                                    ...prev,
                                    rawTranscript: prev.rawTranscript.map((s) =>
                                      s.id === seg.id
                                        ? {
                                            ...s,
                                            speaker: nextName,
                                            speakerSource:
                                              nextName === currentUserName ? 'my-mic' : 'manual',
                                            speakerId:
                                              nextName === currentUserName
                                                ? 'self-mic'
                                                : `named-${Date.now()}`,
                                            speakerConfirmed: true,
                                          }
                                        : s
                                    ),
                                    updatedAt: Date.now(),
                                  }));
                                }
                                setRenamingSpeaker(null);
                                setRenamingSegId(null);
                              }}
                              className="h-6 px-2 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-medium"
                            >
                              仅改此段
                            </button>
                            <button
                              type="submit"
                              className="h-6 px-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[10px] font-medium"
                            >
                              全部同名
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateNote(note.id, (prev) => ({
                                  ...prev,
                                  rawTranscript: prev.rawTranscript.map((s) =>
                                    s.id === seg.id
                                      ? {
                                          ...s,
                                          speaker: currentUserName,
                                          speakerId: 'self-mic',
                                          speakerSource: 'my-mic',
                                          speakerConfirmed: true,
                                        }
                                      : s
                                  ),
                                  updatedAt: Date.now(),
                                }));
                                setRenamingSpeaker(null);
                                setRenamingSegId(null);
                              }}
                              className="h-6 px-2 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[10px] font-medium"
                            >
                              设为我
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingSpeaker(null);
                                setRenamingSegId(null);
                              }}
                              className="h-6 px-1.5 rounded-md text-slate-400 hover:text-slate-700 text-[10px]"
                            >
                              取消
                            </button>
                          </form>
                        ) : (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingSpeaker(seg.speaker);
                                setRenamingSegId(seg.id);
                                setRenamingSpeakerValue(seg.speaker);
                              }}
                              title="点击修改发言人名称（支持仅改此段或全局重命名）"
                              className={`text-[11.5px] font-semibold transition-colors text-left inline-flex items-center gap-1 ${
                                isSelfMic
                                  ? 'text-emerald-700 hover:text-emerald-800'
                                  : seg.speaker.startsWith('未知发言人')
                                  ? 'text-slate-500 hover:text-[#2563EB]'
                                  : 'text-slate-700 hover:text-[#2563EB]'
                              }`}
                            >
                              <span>{seg.speaker}</span>
                              {seg.isEdited ? <span className="font-normal text-slate-400">· 已修订</span> : null}
                            </button>
                            {isSelfMic && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200/70 text-[10px] font-medium text-emerald-700">
                                <Mic className="w-2.5 h-2.5" />
                                我的麦克风
                              </span>
                            )}
                          </div>
                        )}
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          {!isSharedReadOnly && (
                            <button
                              type="button"
                              onClick={() => handleAddHighlight(seg)}
                              className="px-2 py-0.5 rounded-full text-[10px] text-amber-700 hover:bg-amber-100"
                            >
                              标记
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSegIds([seg.id]);
                              setAskScope('selected');
                              setAskFocused(true);
                              setAskCardOpen(true);
                              window.setTimeout(() => askInputRef.current?.focus(), 20);
                            }}
                            className="px-2 py-0.5 rounded-full text-[10px] text-[#2563EB] hover:bg-blue-50"
                          >
                            问 AI
                          </button>
                          {!isSharedReadOnly && (
                            <>
                              <button
                                type="button"
                                onClick={() => insertIntoManualNotes(`> [${seg.timeLabel}] ${seg.speaker}${isSelfMic ? '（我的麦克风）' : ''}: ${seg.sourceText}`)}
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
                            </>
                          )}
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
                      ) : (() => {
                        const effectiveMode = isTranscribeOnly
                          ? 'source'
                          : transcriptDisplayMode;
                        const allTransEntries =
                          seg.translations && Object.keys(seg.translations).length > 0
                            ? Object.entries(seg.translations).filter(
                                ([code, text]) => Boolean(text) && code !== seg.lang
                              )
                            : [];
                        const filteredTransEntries =
                          transcriptTargetLangFilter === 'all'
                            ? allTransEntries
                            : allTransEntries.filter(([code]) => code === transcriptTargetLangFilter);
                        const fallbackTranslated =
                          transcriptTargetLangFilter === 'all'
                            ? seg.translatedText
                            : seg.translations?.[transcriptTargetLangFilter] || '';
                        const hasTranslation = filteredTransEntries.length > 0 || Boolean(fallbackTranslated);

                        if (effectiveMode === 'source') {
                          return <p className="text-[14px] leading-relaxed text-slate-800">{seg.sourceText}</p>;
                        }

                        if (effectiveMode === 'target') {
                          if (!hasTranslation) {
                            return (
                              <div className="space-y-1">
                                <p className="text-[12px] text-slate-400">
                                  {transcriptTargetLangFilter !== 'all'
                                    ? `暂无${getRecordLangLabel(transcriptTargetLangFilter)}译文，可点击上方「重新翻译」`
                                    : '暂无译文'}
                                </p>
                                <p className="text-[13px] text-slate-600">{seg.sourceText}</p>
                              </div>
                            );
                          }
                          return filteredTransEntries.length > 0 ? (
                            <div className="space-y-2">
                              {filteredTransEntries.map(([code, text]) => (
                                <div key={code} className="space-y-0.5">
                                  <div className="text-[10.5px] font-medium text-slate-400">
                                    {getRecordLangLabel(code)}
                                  </div>
                                  <p className="text-[14px] leading-relaxed text-[#2563EB]">{text}</p>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-[14px] leading-relaxed text-[#2563EB]">{fallbackTranslated}</p>
                          );
                        }

                        if (translationMode === 'multilingual' && hasTranslation) {
                          return (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5 items-start pt-0.5">
                              <p className="text-[14px] leading-relaxed text-slate-800">{seg.sourceText}</p>
                              <div className="space-y-2.5 md:pl-4 md:border-l md:border-slate-200/80">
                                {filteredTransEntries.length > 0 ? (
                                  filteredTransEntries.map(([code, text]) => (
                                    <div key={code} className="space-y-0.5">
                                      <div className="text-[10.5px] font-medium text-slate-400">
                                        {getRecordLangLabel(code)}
                                      </div>
                                      <p className="text-[13px] leading-relaxed text-[#2563EB]">{text}</p>
                                    </div>
                                  ))
                                ) : (
                                  <p className="text-[13px] leading-relaxed text-[#2563EB]">
                                    {fallbackTranslated}
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        }

                        if (isHumanInterpretationSession && hasTranslation) {
                          const isHumanTrans = Boolean(seg.isHumanInterpreted);
                          return (
                            <div className="space-y-1.5">
                              <div className="flex items-start gap-2">
                                <span className="shrink-0 mt-0.5 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200/80 text-[10px] font-medium text-slate-600">
                                  发言原文
                                </span>
                                <p className="text-[14px] leading-relaxed text-slate-800">{seg.sourceText}</p>
                              </div>
                              <div className="flex items-start gap-2">
                                <span
                                  className={`shrink-0 mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                                    isHumanTrans
                                      ? 'bg-emerald-50 border-emerald-200/80 text-emerald-700'
                                      : 'bg-[#EEF4FF] border-blue-200/80 text-[#2563EB]'
                                  }`}
                                >
                                  {isHumanTrans
                                    ? `人工译文${seg.interpreterName ? ` · ${seg.interpreterName}` : ''}`
                                    : 'AI 参考译文'}
                                </span>
                                <p
                                  className={`text-[13.5px] leading-relaxed ${
                                    isHumanTrans ? 'text-emerald-800 font-medium' : 'text-[#2563EB]'
                                  }`}
                                >
                                  {fallbackTranslated || filteredTransEntries[0]?.[1]}
                                </p>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <>
                            <p className="text-[14px] leading-relaxed text-slate-800">{seg.sourceText}</p>
                            {hasTranslation && (
                              filteredTransEntries.length > 0 ? (
                                <div className="mt-1.5 space-y-1">
                                  {filteredTransEntries.map(([code, text]) => (
                                    <p key={code} className="text-xs leading-relaxed text-[#2563EB]/90">
                                      <span className="text-[10px] text-slate-400 mr-1.5">
                                        {getRecordLangLabel(code)}
                                      </span>
                                      {text}
                                    </p>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-xs leading-relaxed text-[#2563EB]/90 mt-1.5">
                                  {fallbackTranslated}
                                </p>
                              )
                            )}
                          </>
                        );
                      })()}
                    </div>
                  </div>
                  );
                })}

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

          </div>
        )}

        {/* TAB 3: AI Minutes & VAMX Full Post-Meeting Capabilities */}
        {activeTab === 'ai-minutes' && (
          <div className="space-y-4 pt-1">
            {!isPureTextNote && !isPostMeeting ? (
              <div className="rounded-2xl bg-white border border-slate-200/80 px-6 py-12 text-center space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#EEF4FF] text-[#2563EB] flex items-center justify-center mx-auto">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="text-sm font-semibold text-slate-900">
                  会议结束后自动生成 AI 纪要
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  当前处于「{recordStateInfo.label}」状态，你可以先专注记录笔记与查看实时转写。点击右上角「结束」后，系统会自动提炼标准纪要、行动事项与思维导图。
                </p>
              </div>
            ) : (
              <>
            {note.aiStatus === 'generating-minutes' && (
              <div className="rounded-xl bg-[#EEF4FF] border border-blue-200/70 px-4 py-2.5 text-xs text-[#2563EB] font-medium flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 animate-pulse shrink-0" />
                <span>
                  {isPureTextNote
                    ? '正在基于笔记内容与所选模板生成 AI 总结…'
                    : '会议已结束，正在自动生成 AI 纪要、行动事项与思维导图…'}
                </span>
              </div>
            )}
            {/* Summary Template Toolbar (hidden for view-only shared users) */}
            {!isPureTextNote && !isSharedReadOnly && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowTemplateModal(true)}
                    title="切换或管理总结模板"
                    className="h-8 px-3 rounded-full bg-white border border-slate-200 hover:border-blue-300 text-xs font-medium text-slate-700 inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>{selectedTemplate?.name || '通用纪要'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleGenerateAi(
                        selectedTemplate?.id === 'tpl-enhanced-granola' ? 'enhanced' : 'minutes'
                      )
                    }
                    disabled={Boolean(aiGenLoading) || note.aiStatus === 'generating-minutes'}
                    className="h-8 px-3.5 rounded-full bg-[#2563EB] text-white hover:bg-[#1D4ED8] text-xs font-semibold disabled:opacity-50 transition-colors"
                  >
                    {aiGenLoading === 'minutes' ||
                    aiGenLoading === 'enhanced' ||
                    note.aiStatus === 'generating-minutes'
                      ? '生成中...'
                      : '重新生成纪要'}
                  </button>
                </div>

                {note.generatedVersions.length > 1 && (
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
            )}

            {isPureTextNote && note.generatedVersions.length > 1 && (
              <div className="flex items-center justify-end">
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
              </div>
            )}

            {/* Clean inline AI Sub-Tabs (no duplicate Enhanced Notes or Mind Map) */}
            <div className="flex items-center justify-between gap-2 overflow-x-auto">
              <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100/90 shrink-0">
                {(isPureTextNote
                  ? ([
                      { id: 'minutes', label: '智能总结' },
                      { id: 'actions', label: `待办事项 (${note.actionItems.length})` },
                    ] as const)
                  : ([
                      { id: 'minutes', label: '智能纪要' },
                      { id: 'actions', label: `行动事项 (${note.actionItems.length})` },
                    ] as const)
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
                <div className="py-16 text-center text-xs text-slate-400 space-y-3">
                  <p>
                    {isPureTextNote
                      ? '尚未生成 AI 总结，点击「生成总结」即可基于当前笔记内容与所选模板自动提炼。'
                      : '尚未生成 AI 纪要，点击上方「重新生成纪要」即可基于当前模板、转写、人工笔记与重点标记生成。'}
                  </p>
                  {isPureTextNote && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleGenerateAi(
                          selectedTemplate?.id === 'tpl-enhanced-granola' ? 'enhanced' : 'minutes'
                        )
                      }
                      disabled={Boolean(aiGenLoading) || note.aiStatus === 'generating-minutes'}
                      className="h-8 px-4 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>生成总结</span>
                    </button>
                  )}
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
                <div className="max-h-[420px] overflow-auto projection-scroll bg-white border border-slate-200/80 rounded-2xl">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="sticky top-0 z-10 bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(226,232,240)]">任务</th>
                        <th className="px-3.5 py-2.5 font-semibold w-28 bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(226,232,240)]">负责人</th>
                        <th className="px-3.5 py-2.5 font-semibold w-28 bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(226,232,240)]">截止时间</th>
                        <th className="px-3.5 py-2.5 font-semibold w-28 bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(226,232,240)]">状态</th>
                        <th className="px-3.5 py-2.5 font-semibold w-10 bg-slate-50 shadow-[inset_0_-1px_0_0_rgb(226,232,240)]" />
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

              </>
            )}
          </div>
        )}

        {/* TAB 4: Top-Level Mind Map Tab (Post-Meeting) */}
        {activeTab === 'mindmap' && (
          <div className="space-y-4 pt-1">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70">
              <div className="text-xs font-medium text-slate-600 inline-flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5 text-[#2563EB]" />
                会议思维导图
              </div>
              <button
                type="button"
                onClick={() => void handleGenerateAi('mindmap')}
                disabled={Boolean(aiGenLoading)}
                className="h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${aiGenLoading === 'mindmap' ? 'animate-spin' : ''}`} />
                {aiGenLoading === 'mindmap'
                  ? '生成中...'
                  : note.mindMap
                  ? '重新生成导图'
                  : '生成思维导图'}
              </button>
            </div>

            {note.mindMap ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
                <MindMapRenderer root={note.mindMap} title={note.title} />
              </div>
            ) : (
              <div className="py-14 text-center space-y-3 text-xs text-slate-400 bg-white rounded-2xl border border-dashed border-slate-200">
                <GitBranch className="w-8 h-8 mx-auto text-slate-300" />
                <p>尚未生成思维导图，点击右上方「生成思维导图」一键拆解会议结构。</p>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: Top-Level Highlights Tab (Post-Meeting) */}
        {activeTab === 'highlights' && (
          <div className="space-y-4 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={highlightNoteDraft}
                onChange={(e) => setHighlightNoteDraft(e.target.value)}
                placeholder="输入重点备注..."
                className="flex-1 min-w-[200px] h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
              />
              <button
                type="button"
                onClick={() => handleAddHighlight()}
                className="h-9 px-4 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 text-xs font-medium shrink-0"
              >
                + 添加重点标记
              </button>
            </div>

            {note.highlights.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-2xl bg-white/70">
                暂无重点标记，可在上方添加或在「转写与翻译」中勾选重点段落标记。
              </div>
            ) : (
              <div className="space-y-2.5">
                {note.highlights.map((h) => (
                  <div
                    key={h.id}
                    className="p-4 rounded-2xl bg-white border border-slate-200/80 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => seekToTimestamp(h.timestampSec)}
                        className="font-mono font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1 tabular-nums"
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

        {/* Conditional TAB: Source Comments (for imported link/YouTube comment files) */}
        {activeTab === 'comments' && note.mediaComments && note.mediaComments.length > 0 && (
          <div className="pt-2 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-700">
                已导入来源评论 · 共 {note.mediaComments.length} 条
              </div>
              {note.sourceUrl && (
                <a
                  href={note.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1"
                >
                  <span>查看原视频</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-white overflow-hidden">
              {note.mediaComments.map((c) => (
                <div key={c.id} className="p-4 flex items-start gap-3">
                  <div
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold text-white shrink-0 bg-slate-500"
                    style={c.avatarColor ? { backgroundColor: c.avatarColor } : undefined}
                  >
                    {(c.author || '?').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 flex-wrap">
                      <span className="font-semibold text-slate-800">{c.author}</span>
                      {c.publishedAt && <span>{c.publishedAt}</span>}
                    </div>
                    <p className="text-[13.5px] leading-relaxed text-slate-700 whitespace-pre-wrap">
                      {c.text}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Mathematically Centered Sticky Bottom Selection Action Bar + Ask VAMX Command Bar (Hidden in pure text mode) */}
      {!isPureTextNote && (
      <div className="sticky bottom-3 px-4 sm:px-6 pb-2 pt-1.5 pointer-events-none z-40 space-y-2">
        {selectedSegments.length > 0 && (
          <div className="pointer-events-auto mx-auto max-w-2xl flex flex-wrap items-center justify-center gap-1 px-2.5 py-1 rounded-full bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-[0_8px_24px_rgba(15,23,42,0.10)] text-xs">
            <span className="inline-flex items-center gap-1.5 pl-1 pr-2 font-semibold text-slate-900 whitespace-nowrap">
              <span className="w-5 h-5 rounded-full bg-[#2563EB] text-white text-[11px] font-bold inline-flex items-center justify-center tabular-nums">
                {selectedSegments.length}
              </span>
              <span>已选段</span>
              {selectedSpeakerCount > 1 && (
                <span className="text-[11px] font-normal text-slate-500">
                  · {selectedSpeakerCount} 位发言人
                </span>
              )}
            </span>

            <span className="w-px h-4 bg-slate-200" />

            <button
              type="button"
              onClick={toggleSelectAllFiltered}
              className="h-7 px-2 rounded-full hover:bg-slate-100 text-slate-600 font-medium text-[11.5px] whitespace-nowrap"
            >
              {allFilteredSelected ? '取消全选' : '全选'}
            </button>
            <button
              type="button"
              onClick={handleBatchCopySelected}
              className="h-7 px-2 rounded-full hover:bg-slate-100 text-slate-700 font-medium text-[11.5px] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Copy className="w-3 h-3" />
              复制
            </button>
            <button
              type="button"
              onClick={handleBatchHighlightSelected}
              className="h-7 px-2 rounded-full hover:bg-amber-50 text-amber-700 font-medium text-[11.5px] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Bookmark className="w-3 h-3" />
              重点
            </button>
            <button
              type="button"
              onClick={handleBatchAddSelectedToNotes}
              className="h-7 px-2 rounded-full hover:bg-slate-100 text-slate-700 font-medium text-[11.5px] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <FileText className="w-3 h-3" />
              加到笔记
            </button>
            <button
              type="button"
              onClick={() => void handleBatchTranslateSelected()}
              disabled={batchTranslating}
              className="h-7 px-2 rounded-full hover:bg-[#EEF4FF] text-[#2563EB] font-medium text-[11.5px] inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
            >
              <Languages className="w-3 h-3" />
              {batchTranslating ? '翻译中...' : '翻译'}
            </button>
            <button
              type="button"
              onClick={() => handleAskSelectedSegments()}
              className="h-7 px-2.5 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-[11.5px] inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Sparkles className="w-3 h-3" />
              问 Ask VAMX
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedSegIds([]);
                if (askScope === 'selected' && !selectedQuote) setAskScope('current');
              }}
              aria-label="取消选择"
              className="h-7 w-7 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 inline-flex items-center justify-center shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {selectionNotice && (
          <div className="pointer-events-none mx-auto w-fit px-3 py-1 rounded-full bg-slate-900 text-white text-[11px] font-medium shadow-lg">
            {selectionNotice}
          </div>
        )}

        {!isAskDockOpen ? (
          <div className="pointer-events-none flex justify-end">
            <button
              type="button"
              onClick={() => {
                setAskOpen(true);
                setAskFocused(true);
                if (note.askHistory.length > 0) {
                  setAskCardOpen(false);
                }
                window.setTimeout(() => askInputRef.current?.focus(), 20);
              }}
              className="pointer-events-auto h-9 px-3.5 rounded-full bg-white/95 backdrop-blur-md border border-slate-200/90 hover:border-[#2563EB]/50 shadow-[0_6px_22px_rgba(15,23,42,0.09)] text-xs font-medium text-slate-700 hover:text-[#2563EB] inline-flex items-center gap-1.5 transition-all cursor-pointer"
              title="打开 Ask VAMX"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Ask VAMX</span>
            </button>
          </div>
        ) : (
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
              <div className="px-4 py-2 border-b border-slate-100 bg-white rounded-t-2xl flex items-center justify-between gap-2">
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
                      stopAskVoiceInput();
                      setAskCardOpen(false);
                      setAskFocused(false);
                      setAskOpen(false);
                      setShowAllRecipes(false);
                      setShowScopeMenu(false);
                      setShowAskHistoryDropdown(false);
                    }}
                    title="收起 Ask VAMX"
                    className="h-7 w-7 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-800 flex items-center justify-center transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Scrollable Answer Body */}
              <div
                ref={askScrollRef}
                className={`px-4 py-3 overflow-y-auto space-y-3 ${
                  askExpanded ? 'max-h-[52vh]' : 'max-h-[34vh]'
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
                        <div className="w-full space-y-2 text-[13px] leading-[1.65] text-slate-700">
                          <div
                            className={`whitespace-pre-wrap ${
                              msg.error
                                ? 'p-3 rounded-xl bg-amber-50 border border-amber-200/80 text-amber-800 text-xs'
                                : ''
                            }`}
                          >
                            {msg.error ? msg.content : renderFormattedAskText(msg.content)}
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
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-slate-400">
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
              {((askScope === 'selected' && selectedSegments.length > 0) ||
                (askScope === 'selected' && selectedQuote)) && (
                <div className="px-2.5 py-1.5 rounded-xl bg-[#EEF4FF]/90 border border-blue-200/70 text-[11px] text-[#1D4ED8] flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-medium truncate">
                    <Sparkles className="w-3 h-3 shrink-0" />
                    {selectedSegments.length > 0
                      ? `问答范围：已选 ${selectedSegments.length} 段转写${selectedSpeakerCount > 1 ? `（${selectedSpeakerCount} 位发言人）` : ''}`
                      : `选中引用：「${selectedQuote}」`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedQuote('');
                      setSelectedSegIds([]);
                      setAskScope('current');
                    }}
                    className="text-blue-600 hover:underline shrink-0"
                  >
                    清除范围
                  </button>
                </div>
              )}

              {selectedSegments.length > 0 && askScope === 'selected' ? (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    disabled={askLoading}
                    onClick={() =>
                      void handleAsk('请总结当前选中的转写内容，提炼核心信息与结论。', '总结选中内容')
                    }
                    className="h-7 px-2.5 rounded-full bg-[#EEF4FF] hover:bg-blue-100 border border-blue-200/80 text-[11px] font-medium text-[#2563EB] transition-colors disabled:opacity-50"
                  >
                    总结选中内容
                  </button>
                  <button
                    type="button"
                    disabled={askLoading}
                    onClick={() =>
                      void handleAsk('请分析当前选中内容中各位发言人的核心观点、共识与分歧。', '观点分析')
                    }
                    className="h-7 px-2.5 rounded-full bg-slate-50 hover:bg-[#EEF4FF] border border-slate-200/70 hover:border-blue-300 text-[11px] font-medium text-slate-600 hover:text-[#2563EB] transition-colors disabled:opacity-50"
                  >
                    观点分析
                  </button>
                  <button
                    type="button"
                    disabled={askLoading}
                    onClick={() =>
                      void handleAsk('请从当前选中内容中提取明确的待办事项、负责人与时间节点。', '提取待办')
                    }
                    className="h-7 px-2.5 rounded-full bg-slate-50 hover:bg-[#EEF4FF] border border-slate-200/70 hover:border-blue-300 text-[11px] font-medium text-slate-600 hover:text-[#2563EB] transition-colors disabled:opacity-50"
                  >
                    提取待办
                  </button>
                </div>
              ) : (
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
              )}
            </div>
          )}

          {/* Input Bar Row (green ring on focus — Granola Screenshot 6!) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              stopAskVoiceInput();
              void handleAsk(askInput);
            }}
            className={`${askCardOpen ? 'p-2.5' : ''}`}
          >
            <div
              className={`flex items-center gap-2 transition-all ${
                askFocused || askCardOpen
                  ? 'h-11 pl-4 pr-1.5 rounded-full bg-white border-[1.5px] border-[#2563EB] ring-2 ring-blue-600/15'
                  : hl === 'ask'
                  ? 'h-12 pl-5 pr-2 rounded-full bg-white ring-2 ring-[#2563EB] ring-offset-2 shadow-[0_0_0_6px_rgba(37,99,235,0.12)]'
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
                    stopAskVoiceInput();
                    setAskOpen(false);
                    setAskFocused(false);
                    setShowAllRecipes(false);
                    setShowScopeMenu(false);
                    askInputRef.current?.blur();
                  }
                }}
                placeholder={
                  askVoiceListening
                    ? '正在听你提问… 再次点击麦克风停止'
                    : selectedSegments.length > 0 && askScope === 'selected'
                    ? `基于已选 ${selectedSegments.length} 段转写向 Ask VAMX 提问...`
                    : '向 Ask VAMX 提问任何内容...'
                }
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
                  {isPostMeeting ? (
                    <button
                      type="button"
                      onClick={() => void handleAsk('请提炼本次记录的核心结论、待办事项及负责人。', '提取核心结论')}
                      className="hidden sm:inline-flex h-8 px-3 rounded-full bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-xs font-medium text-slate-600 whitespace-nowrap items-center"
                    >
                      提取核心结论
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleAsk('我刚刚错过了什么？请总结最近几分钟的核心讨论。', '我错过了什么')}
                      className="hidden sm:inline-flex h-8 px-3 rounded-full bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-xs font-medium text-slate-600 whitespace-nowrap items-center"
                    >
                      我错过了什么
                    </button>
                  )}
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

                  <button
                    type="button"
                    onClick={handleToggleAskVoiceInput}
                    title={
                      askVoiceListening
                        ? '停止语音提问（不影响会议录音）'
                        : '语音输入提问（独立于会议录音）'
                    }
                    aria-label={askVoiceListening ? '停止语音提问' : '语音输入提问'}
                    aria-pressed={askVoiceListening}
                    className={`h-7 w-7 rounded-full flex items-center justify-center transition-all ${
                      askVoiceListening
                        ? 'bg-rose-50 text-rose-600 ring-2 ring-rose-200 animate-pulse'
                        : 'bg-slate-100 text-slate-500 hover:bg-[#EEF4FF] hover:text-[#2563EB]'
                    }`}
                  >
                    <Mic className="w-3.5 h-3.5" />
                  </button>

                  {askInput.trim() && (
                    <button
                      type="submit"
                      disabled={askLoading}
                      title="发送提问"
                      className="h-7 w-7 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center disabled:opacity-40 transition-colors"
                    >
                      <Send className="w-3 h-3" />
                    </button>
                  )}

                  {!askCardOpen && (
                    <button
                      type="button"
                      onClick={() => {
                        stopAskVoiceInput();
                        setAskOpen(false);
                        setAskFocused(false);
                        setShowAllRecipes(false);
                        setShowScopeMenu(false);
                        askInputRef.current?.blur();
                      }}
                      title="收起 Ask VAMX"
                      aria-label="收起 Ask VAMX"
                      className="h-7 w-7 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </form>
        </div>
        )}
      </div>
      )}

      {/* Summary Templates Modal */}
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
          onUpdateCustomTemplate={onUpdateCustomTemplate}
          onDeleteCustomTemplate={onDeleteCustomTemplate}
          onClose={() => setShowTemplateModal(false)}
        />
      )}

      {/* Share Modal */}
      {showShareModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {isPureTextNote ? '共享文字笔记' : '共享会议笔记'}
              </h3>
              <button type="button" onClick={() => setShowShareModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={shareEmail}
                onChange={(e) => setShareEmail(e.target.value)}
                placeholder="输入邮箱、手机号或 VAMX 账号..."
                className="flex-1 h-9 px-3 border border-slate-200 rounded-xl focus:outline-none focus:border-[#2563EB]"
              />
              <select
                value={sharePerm}
                onChange={(e) => setSharePerm(e.target.value as 'view' | 'edit')}
                className="h-9 px-2 border border-slate-200 rounded-xl bg-slate-50"
              >
                <option value="view">仅查看</option>
                <option value="edit">可编辑</option>
              </select>
              <button
                type="button"
                onClick={() => {
                  const target = shareEmail.trim();
                  if (!target) return;
                  const accountType: 'email' | 'phone' | 'vamx' = target.includes('@')
                    ? 'email'
                    : /^[\d+\-\s]{6,}$/.test(target)
                    ? 'phone'
                    : 'vamx';
                  const typeLabel =
                    accountType === 'email' ? '邮箱' : accountType === 'phone' ? '手机号' : 'VAMX 账号';
                  const displayName =
                    accountType === 'email' ? target.split('@')[0] : target;
                  onUpdateNote(note.id, (prev) => ({
                    ...prev,
                    sharedMembers: [
                      ...prev.sharedMembers,
                      {
                        id: `mem-${Date.now()}`,
                        name: displayName,
                        email: target,
                        accountType,
                        permission: sharePerm,
                        addedAt: formatNowFull(),
                      },
                    ],
                    updatedAt: Date.now(),
                  }));
                  setShareEmail('');
                  showSelectionToast(
                    `已向「${displayName}」（${typeLabel}）发送共享邀请（${
                      sharePerm === 'edit' ? '可编辑' : '仅查看'
                    }），对方将在消息通知及「与我共享」中收到`
                  );
                }}
                className="h-9 px-3.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold shrink-0"
              >
                邀请
              </button>
            </div>
            <p className="text-[11px] text-slate-400">
              仅支持「仅查看」与「可编辑」两种权限；可编辑成员不能删除原文件或修改共享权限。
            </p>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {note.sharedMembers.length === 0 ? (
                <p className="text-slate-400 py-3 text-center">当前仅自己可见</p>
              ) : (
                note.sharedMembers.map((m) => (
                  <div key={m.id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800 truncate">{m.name}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {m.email}
                        {m.accountType
                          ? ` · ${
                              m.accountType === 'email'
                                ? '邮箱'
                                : m.accountType === 'phone'
                                ? '手机号'
                                : 'VAMX 账号'
                            }`
                          : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <select
                        value={m.permission === 'edit' ? 'edit' : 'view'}
                        onChange={(e) => {
                          const nextPerm = e.target.value as 'view' | 'edit';
                          onUpdateNote(note.id, (prev) => ({
                            ...prev,
                            sharedMembers: prev.sharedMembers.map((x) =>
                              x.id === m.id ? { ...x, permission: nextPerm } : x
                            ),
                            updatedAt: Date.now(),
                          }));
                        }}
                        className="h-7 px-1.5 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-700"
                      >
                        <option value="view">仅查看</option>
                        <option value="edit">可编辑</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateNote(note.id, (prev) => ({
                            ...prev,
                            sharedMembers: prev.sharedMembers.filter((x) => x.id !== m.id),
                            updatedAt: Date.now(),
                          }))
                        }
                        aria-label={`移除${m.name}`}
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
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

      {/* Opt-in Meeting Collaboration Drawer / Read-Only Historical Members Drawer */}
      {!isPureTextNote && (
        <RecordCollaborationDrawer
          isOpen={showCollabDrawer}
          note={note}
          linkedRoom={linkedRoom}
          readOnly={isPostMeeting}
          onClose={() => setShowCollabDrawer(false)}
          onEnableCollaboration={(mode, options) => onEnableCollaboration?.(note.id, mode, options)}
          onUpdateRoom={(roomId, updater) => onUpdateRoom?.(roomId, updater)}
          onEndCollaboration={() => {
            onEndCollaboration?.(note.id);
            setShowCollabDrawer(false);
          }}
          onOpenFullBooth={onOpenFullBooth}
        />
      )}

      {/* Unified Subtitle Overlay (In-Meeting Only) */}
      {!isPureTextNote && !isPostMeeting && (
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
      )}
      {/* Pre-share guide modal for web system audio capture */}
      {showSysAudioGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowSysAudioGuide(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] bg-white rounded-2xl border border-slate-200/90 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.28)] overflow-hidden"
          >
            <div className="px-6 pt-5 pb-4 border-b border-slate-100 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#EEF4FF] text-[#2563EB] flex items-center justify-center shrink-0">
                  <Monitor className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold text-slate-900 leading-tight">
                    开启系统音频以录制线上会议
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                    腾讯会议 / Zoom / 飞书会议等需采集系统声音，否则只能录到自己的声音。
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSysAudioGuide(false)}
                aria-label="关闭提示"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-6 py-4 space-y-3 text-xs text-slate-600 leading-relaxed">
              <div className="rounded-xl bg-slate-50/90 border border-slate-200/80 p-3.5 space-y-2">
                <div className="flex items-start gap-2">
                  <span className="w-4 h-4 rounded-full bg-[#2563EB] text-white text-[10px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    在接下来的浏览器弹窗中，选择 <strong className="text-slate-900">「整个屏幕」</strong>（推荐用于腾讯会议桌面端）或 <strong className="text-slate-900">「会议标签页」</strong>。
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <span className="w-4 h-4 rounded-full bg-[#2563EB] text-white text-[10px] font-semibold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    确保打开 <strong className="text-slate-900">「同时分享系统音频」</strong> 开关，然后点击「分享」。
                  </span>
                </div>
              </div>

              <p className="text-[11.5px] text-slate-500">
                仅采集声音，不会录制屏幕画面。授权一次后，本标签页内连续开会可自动复用，无需每次重复弹窗。
              </p>

              <label className="inline-flex items-center gap-2 text-[11.5px] text-slate-500 cursor-pointer select-none pt-0.5">
                <input
                  type="checkbox"
                  checked={skipSysAudioGuide}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setSkipSysAudioGuide(checked);
                    try {
                      if (checked) {
                        window.localStorage.setItem('vamx_skip_sys_audio_guide', '1');
                      } else {
                        window.localStorage.removeItem('vamx_skip_sys_audio_guide');
                      }
                    } catch {
                      // ignore storage error
                    }
                  }}
                  className="rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                />
                <span>下次不再提示</span>
              </label>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowSysAudioGuide(false);
                  if (isRecording && note.audioSourceMode === 'mic') return;
                  onUpdateNote(note.id, (prev) => ({
                    ...prev,
                    audioSourceMode: 'mic',
                    updatedAt: Date.now(),
                  }));
                  void onStartRecording(note.id, 'mic');
                }}
                className="h-9 px-3.5 text-xs font-medium text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                仅录麦克风
              </button>
              <button
                type="button"
                onClick={() => {
                  const modeToStart = pendingStartMode || note.audioSourceMode;
                  setShowSysAudioGuide(false);
                  void onStartRecording(note.id, modeToStart);
                }}
                className="h-9 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors shadow-2xs whitespace-nowrap"
              >
                继续并开启系统音频
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
