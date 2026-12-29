export type MeetingNoteSubSection = 'home' | 'library' | 'ask' | 'shared' | 'integrations' | 'detail';

export type MeetingNoteSource =
  | 'pc-meeting'
  | 'app-recording'
  | 'hardware-card'
  | 'interpretation-archive'
  | 'media-import'
  | 'text-note';

export type AudioSourceMode = 'auto' | 'mic' | 'system' | 'mic+system' | 'hardware';

export type MeetingRecordingState = 'idle' | 'recording' | 'paused' | 'ended';

export type FloatingWidgetMode = 'hidden' | 'collapsed' | 'controls' | 'transcript';

export type TranslationMode = 'transcribe-only' | 'fixed' | 'bilingual' | 'multilingual';

export type SubtitleViewMode = 'source' | 'target' | 'bilingual' | 'focus' | 'projection';

export type MeetingAiStatus =
  | 'pending'
  | 'transcribing'
  | 'transcribed'
  | 'generating-minutes'
  | 'minutes-ready'
  | 'failed';

export interface MeetingTranscriptSegment {
  id: string;
  speaker: string;
  speakerId?: string;
  speakerSource?: 'my-mic' | 'system-audio' | 'manual' | 'file';
  speakerConfirmed?: boolean;
  timeLabel: string;
  timestampSec: number;
  lang: string;
  sourceText: string;
  translatedText?: string;
  /** Optional multi-language translations keyed by language code */
  translations?: Record<string, string>;
  isEdited?: boolean;
  isHighlight?: boolean;
  noteRef?: string;
  /** True when the translation comes from a human interpreter rather than AI */
  isHumanInterpreted?: boolean;
  interpreterName?: string;
}

export interface MeetingHighlightMark {
  id: string;
  timestampSec: number;
  timeLabel: string;
  segmentId?: string;
  quote?: string;
  note: string;
  createdAt: string;
}

export interface AskVamxCitation {
  sourceType: 'current-meeting' | 'history-meeting' | 'manual-note' | 'highlight' | 'media-file' | 'interpretation';
  sourceId: string;
  sourceTitle: string;
  timestamp?: string;
  quote: string;
}

export interface AskVamxMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  scopeLabel?: string;
  quickAction?: string;
  citations?: AskVamxCitation[];
  dataCutoffLabel?: string;
  statusFlags?: string[];
  suggestedFollowUps?: string[];
  infoSufficient?: boolean;
  error?: string;
}

export interface GlobalAskConversation {
  id: string;
  title: string;
  scope: string;
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
  messages: AskVamxMessage[];
}

export interface MeetingActionItem {
  id: string;
  task: string;
  owner: string;
  deadline: string;
  status: '待处理' | '进行中' | '已完成';
  sourceTimestamp?: string;
  sourceQuote?: string;
  sourceMeetingId?: string;
  sourceMeetingTitle?: string;
}

export interface MindMapNode {
  id: string;
  label: string;
  tag?: string;
  children?: MindMapNode[];
}

export interface GeneratedNoteVersion {
  id: string;
  templateId: string;
  templateName: string;
  createdAt: string;
  kind: 'enhanced' | 'minutes';
  contentMarkdown: string;
  summary: string;
  goal?: string;
  topics?: string[];
  viewpoints?: string[];
  keyConclusions?: Array<{ text: string; timestamp?: string; quote?: string }>;
  confirmedDecisions?: string[];
  pendingQuestions?: string[];
  risks?: string[];
  actionItems?: MeetingActionItem[];
  mindMap?: MindMapNode;
}

export interface MeetingEntityLink {
  customerId?: string;
  customerName?: string;
  company?: string;
  contact?: string;
  projectName?: string;
  productTags: string[];
  requirements: string[];
  quoteInfo?: string;
  confirmed: boolean;
}

export interface CrmFollowUpDraft {
  id: string;
  meetingId: string;
  customerName: string;
  contactName?: string;
  meetingTime: string;
  summary: string;
  requirements: string[];
  quoteStatus: string;
  purchaseIntent: string;
  openIssues: string[];
  nextSteps: string[];
  status: 'draft' | 'synced';
  syncedAt?: string;
}

export interface MeetingSharedMember {
  id: string;
  name: string;
  email: string;
  accountType?: 'email' | 'phone' | 'vamx';
  permission: 'view' | 'edit';
  addedAt: string;
}

export interface MeetingNoteRecord {
  id: string;
  title: string;
  titleManuallyEdited?: boolean;
  createdAt: string;
  updatedAt: number;
  dateLabel: string;
  timeLabel: string;
  durationSec: number;
  billedMinutes: number;
  billedSessionKeys?: string[];
  source: MeetingNoteSource;
  sourceLang: string;
  targetLang: string;
  enableLiveTranslation: boolean;
  /** Unified language mode inside the single record workspace */
  translationMode?: TranslationMode;
  bilingualPair?: [string, string];
  multiInputLangs?: string[];
  multiOutputLayout?: 'unified' | 'per-source';
  perSourceTargets?: Record<string, string[]>;
  fallbackTargetLangs?: string[];
  onlySelectedInputLangs?: boolean;
  targetLangs?: string[];
  autoReadTts?: boolean;
  ttsRate?: number;
  glossaryHints?: string[];
  audioSourceMode: AudioSourceMode;
  micDeviceName: string;
  /** Live audio retention toggle, decoupled from live audio capture permission */
  saveAudioEnabled?: boolean;
  recordingState: MeetingRecordingState;
  /** AI processing status kept separate from live recording state */
  aiStatus?: MeetingAiStatus;
  aiStatusError?: string;
  isDraft?: boolean;
  /** Opt-in meeting collaboration room linked to this single primary record */
  collaborationEnabled?: boolean;
  linkedRoomId?: string;
  folderId: string;
  tags: string[];
  starred: boolean;
  inTrash: boolean;
  isPureTextNote?: boolean;
  manualNotes: string;
  rawTranscript: MeetingTranscriptSegment[];
  highlights: MeetingHighlightMark[];
  askHistory: AskVamxMessage[];
  generatedVersions: GeneratedNoteVersion[];
  activeVersionId?: string;
  actionItems: MeetingActionItem[];
  mindMap?: MindMapNode;
  entityLink?: MeetingEntityLink;
  crmDraft?: CrmFollowUpDraft;
  sharedWithMe?: boolean;
  sharedOwner?: string;
  sharedPermission?: 'view' | 'edit';
  sharedMembers: MeetingSharedMember[];
  shareUrl?: string;
  shareRevoked?: boolean;
  localAudioUrl?: string;
  hasLocalAudio?: boolean;
  originalAudioUrl?: string;
  interpretedAudioUrl?: string;
  dualTrackStatus?: 'both' | 'original-only' | 'unavailable';
  dualTrackNote?: string;
  humanInterpretationEnabled?: boolean;
  linkedMediaId?: string;
  sourceUrl?: string;
  mediaComments?: Array<{
    id: string;
    author: string;
    avatarUrl?: string;
    avatarColor?: string;
    publishedAt: string;
    dateGroup: string;
    text: string;
  }>;
  recoverySavedAt?: string;
  statusNote?: string;
}

export interface MeetingTemplateItem {
  id: string;
  name: string;
  category:
    | '通用会议'
    | '销售拜访'
    | '客户需求'
    | '产品评审'
    | '商务谈判'
    | '项目进度'
    | '技术会议'
    | '培训学习'
    | '自定义';
  description: string;
  promptInstruction: string;
  usageCount?: string;
  isRecommended?: boolean;
  isCustom?: boolean;
}

export interface CustomerKnowledgeRecord {
  id: string;
  name: string;
  company: string;
  contact: string;
  region: string;
  productNeeds: string[];
  commercialInfo: string;
  technicalIssues: string[];
  latestProgress: string;
  linkedMeetingIds: string[];
  nextAction: string;
}

export interface CalendarEventItem {
  id: string;
  day: string;
  monthLabel: string;
  title: string;
  timeRange: string;
  attendees: string[];
  relatedMeetingIds: string[];
  platform: '腾讯会议' | 'Zoom' | 'Teams' | '飞书会议' | 'Google Meet' | '线下会议';
  briefMarkdown?: string;
  briefGeneratedAt?: string;
}

export interface HardwareDeviceRecord {
  id: string;
  name: string;
  model: string;
  type: 'card' | 'pod' | 'app' | 'pc';
  connectionStatus: 'connected' | 'syncing' | 'standby' | 'disconnected';
  batteryPct?: number;
  storageUsedPct?: number;
  pendingFiles: number;
  lastSyncedAt: string;
  autoSync: boolean;
}

export interface AppIntegrationItem {
  id: string;
  name: string;
  category: 'CRM' | 'MCP' | '日历' | '知识协作' | '消息通知';
  description: string;
  connected: boolean;
  lastSyncLabel?: string;
  permissions: string[];
}

export interface MeetingConflictRecord {
  id: string;
  meetingId: string;
  meetingTitle: string;
  localUpdatedAt: string;
  remoteUpdatedAt: string;
  localPreview: string;
  remotePreview: string;
  resolved: boolean;
}
