import type { MindMapNode } from './meetingNotes';

export type LangCode = 'zh' | 'vi' | 'en';
export type SubtitleLangCode = string;

export type RoomStatus =
  | '待开始'
  | '直播中'
  | '暂停'
  | '已结束'
  | '收尾中'
  | '可审阅'
  | '已发布';

export type CapabilityTag = '已有' | '需验收' | '规划';

export type RoleType = '主持人' | '发言人' | '主译员' | '替补译员' | '听众' | '组织管理员';

export type ListenMode = 'interpreted' | 'original' | 'mixed';

export type CaptionMode = 'bilingual' | 'source' | 'target';

export type OrgId = 'org-a' | 'org-b';

export type TopSection =
  | 'ai-notes'
  | 'realtime-translate'
  | 'workbench'
  | 'media-assistant'
  | 'pricing'
  | 'referral'
  | 'account'
  | 'audience';

export type WorkbenchTab = 'live' | 'archive';

export type RealtimeMode = 'single' | 'bilingual' | 'multilingual';

export type RealtimeProjectionMode = 'none' | 'fullscreen' | 'window' | 'floating';

export interface RealtimeUtterance {
  id: string;
  timeLabel: string;
  timestampSec: number;
  sourceLang: SubtitleLangCode;
  targetLang: SubtitleLangCode;
  sourceText: string;
  translatedText: string;
  status: 'translating' | 'done' | 'error';
  terminologyMatched?: string[];
}

export interface RealtimeSession {
  id: string;
  title: string;
  deviceType: 'mic' | 'file' | 'hardware';
  sourceLang: SubtitleLangCode;
  targetLang: SubtitleLangCode;
  mode: RealtimeMode;
  createdAt: string; // YYYY/MM/DD HH:mm
  durationSec: number;
  status: '已结束' | '已中断';
  utterances: RealtimeUtterance[];
}

export interface RealtimeTranslationSettings {
  autoRead: boolean;
  ttsLangMode: 'target' | 'source';
  voicePreset: string;
  listenRoute: 'speaker-pause' | 'earpiece-continuous';
  speechRate: number;
  micLabel: string;
  glossaryHints: string[];
}

export type PlanTier = 'free' | 'pro';
export type BillingCycle = 'monthly' | 'yearly';
export type QuotaBucketSource = 'free' | 'membership' | 'topup' | 'referral' | 'legacy';
export type MeteredServiceKey =
  | 'transcription'
  | 'realtimeText'
  | 'realtimeVoice'
  | 'interpretation'
  | 'askVamx'
  | 'summaryFirst'
  | 'summaryRegenerate';

export interface QuotaBucket {
  id: string;
  source: QuotaBucketSource;
  label: string;
  totalMin: number;
  remainingMin: number;
  /** YYYY-MM-DD expiry date, or null for permanent bucket (consumed last). */
  expiresAt: string | null;
  createdAt: string;
}

export interface BillingTopupPack {
  id: string;
  minutes: number;
  priceCny: number;
  label: string;
}

export interface BillingMultipliers {
  transcription: number;
  realtimeText: number;
  realtimeVoice: number;
  interpretation: number;
  askVamx: number;
  summaryFirst: number;
  summaryRegenerate: number;
}

export interface BillingConfig {
  version: string;
  note: string;
  freeMonthlyMin: number;
  proMonthlyPriceCny: number;
  proYearlyPriceCny: number;
  proMonthlyMin: number;
  topupValidityMonths: number;
  topupPacks: BillingTopupPack[];
  multipliers: BillingMultipliers;
  warningThresholdsMin: [number, number, number];
}

export type TestPersonaKey =
  | 'free'
  | 'pro-monthly'
  | 'pro-yearly'
  | 'topup-only'
  | 'expired'
  | 'exhausted';

export interface QuotaTransaction {
  id: string;
  timestamp: string;
  type: 'deduct' | 'topup' | 'referral' | 'monthly-grant' | 'upgrade' | 'expire' | 'legacy-migrate';
  bucket: 'monthly' | 'permanent' | 'topup' | 'legacy';
  minutesDelta: number; // negative for deduct, positive for grants/topups
  balanceAfterMin: number;
  title: string;
  detail?: string;
  serviceKey?: MeteredServiceKey;
  rawDurationSec?: number;
  multiplier?: number;
  sessionKey?: string;
}

export interface QuotaState {
  planTier: PlanTier;
  billingCycle?: BillingCycle;
  monthlyTotalMin: number;
  monthlyUsedMin: number;
  monthlyResetDate: string;
  planExpiresAt: string;
  permanentBonusMin: number;
  buckets?: QuotaBucket[];
  processedSessionKeys?: string[];
  legacyPoints?: number;
  legacyNote?: string;
  ledger: QuotaTransaction[];
}

export interface MediaFolder {
  id: string;
  name: string;
  description?: string;
  icon?: string;
}

export interface MediaSpeakerSegment {
  id: string;
  speaker: string;
  time: string;
  timeSec: number;
  text: string;
}

export interface MediaHighlight {
  time: string;
  timeSec: number;
  text: string;
}

export interface MediaSpeakerSummary {
  speaker: string;
  role?: string;
  summary: string;
}

export interface MediaCommentItem {
  id: string;
  author: string;
  avatarUrl?: string;
  avatarColor?: string;
  publishedAt: string;
  dateGroup: string;
  text: string;
}

export interface MediaTranscriptItem {
  id: string;
  folderId: string;
  fileName: string;
  title?: string;
  fileExt: string;
  durationSec: number;
  billedMinutes: number;
  sourceType: 'local' | 'link' | 'recording' | 'comment';
  sourceUrl?: string;
  status: '成功' | '转录中' | '失败';
  createdAt: string;
  transcriptExcerpt: string;
  fullTranscript: string;
  translatedSummary?: string;
  highlights?: MediaHighlight[];
  notes?: string;
  comments?: MediaCommentItem[];
  speakerSegments?: MediaSpeakerSegment[];
  speakerSummaries?: MediaSpeakerSummary[];
  polishedArticle?: string;
  enhancedMarkdown?: string;
  mindMap?: MindMapNode;
  appliedTemplateId?: string;
  appliedTemplateName?: string;
  askHistory?: Array<{
    id: string;
    role: 'user' | 'assistant';
    content: string;
    createdAt: string;
    citations?: Array<{ sourceTitle: string; timestamp?: string; quote: string }>;
    suggestedFollowUps?: string[];
  }>;
  linkedNoteId?: string;
  linkOptions?: {
    diarize?: boolean;
    downloadComments?: boolean;
    downloadAudio?: boolean;
    targetLang?: string;
  };
}

export interface ReferralRecord {
  id: string;
  inviteeName: string;
  contactMasked: string;
  clickedAt: string;
  registeredAt: string;
  status: '已注册' | '已开通专业版';
  rewardMinutes: number;
}

export interface SpeechLine {
  id: string;
  name: string;
  provider: string;
  supportedPairs: string[];
  avgLatencyMs: number;
  status: '可用' | '维护中' | '降级';
}

export interface PreflightItem {
  id: string;
  category: string;
  label: string;
  status: 'passed' | 'pending' | 'failed';
  capability: CapabilityTag;
  failureReason?: string;
  continueCondition: string;
  detail: string;
}

export interface UtteranceSegment {
  id: string;
  timestampSec: number;
  timeLabel: string;
  speakerRole: string;
  interpreterName: string;
  sourceText: string;
  detectedSourceLang?: string;
  targetLang?: string;
  draftTranslation: string;
  confirmedTranslation: string;
  interpreterConfirmedText?: string;
  interpreterConfirmedBy?: string;
  translationsByLang?: Record<string, string>;
  status: 'draft' | 'confirmed' | 'failed' | 'retranslating';
  terminologyMatched: string[];
  latencyMs?: number;
  errorMsg?: string;
}

export interface SpeakerInvite {
  id: string;
  name: string;
  lang: string;
  status: '待入席' | '已入席';
  inviteUrl: string;
  createdAt: string;
}

export interface SpeakerRequest {
  id: string;
  memberId?: string;
  requesterName: string;
  requestedAt: string;
  network: 'Wi-Fi' | '5G' | '有线';
  status: 'pending' | 'approved' | 'rejected' | 'ended';
}

export interface ProjectionDisplaySettings {
  theme: 'dark' | 'light';
  targetFontSize: number;
  sourceFontSize: number;
  fontWeight: number;
  showSource: boolean;
  showQrCard: boolean;
  showDraftTranslation: boolean;
  qrOffset: { x: number; y: number };
}

export interface RecordingSegment {
  id: string;
  startSec: number;
  endSec: number;
  status: '录制中' | '处理中' | '可用' | '缺段';
  gapReason?: string;
  label: string;
}

export interface RecordingTrack {
  trackType: 'original' | 'interpreted';
  lang: LangCode;
  label: string;
  durationSec: number;
  segments: RecordingSegment[];
  handoverAtSec?: number;
  handoverLabel?: string;
  audioUrl?: string;
}

export interface MinutesConclusion {
  conclusion: string;
  sourceTimestamp: string;
  sourceSegmentId: string;
}

export interface MinutesActionItem {
  task: string;
  owner: string;
  deadline: string;
  quantityOrDetail: string;
  sourceTimestamp: string;
  sourceSegmentId: string;
  sourceQuote: string;
}

export interface MinutesTopicAnalysis {
  topic: string;
  discussionPoints: string[];
  decisionOrOutcome: string;
  sourceTimestamps: string[];
}

export interface MeetingMinutes {
  version: number;
  status: '可审阅' | '已发布';
  generatedAt: string;
  publishedAt?: string;
  textVersionUsed: string;
  summary: string;
  topics: string[];
  topicAnalyses?: MinutesTopicAnalysis[];
  keyConclusions: MinutesConclusion[];
  actionItems: MinutesActionItem[];
  risksAndOpenQuestions?: string[];
  shareUrl?: string;
  shareRevoked?: boolean;
}

export interface RoomMember {
  id: string;
  name: string;
  role: RoleType;
  orgId: OrgId;
  online: boolean;
  micReady: boolean;
  network: 'Wi-Fi' | '5G' | '有线';
  device: string;
}

export interface InterpretationRoom {
  id: string;
  name: string;
  orgId: OrgId;
  creatorName: string;
  sourceLang: LangCode;
  targetLang: LangCode;
  status: RoomStatus;
  inviteCode: string;
  shareShortCode: string;
  entryOpen: boolean;
  audienceCaptionsEnabled: boolean;
  postMeetingCaptionsAllowed?: boolean;
  interpreterBroadcastPaused?: boolean;
  aiEnabled: boolean;
  aiFaultSimulated: boolean;
  speechLineId: string;
  speechLineName: string;
  glossaryHints: string[];
  notes: string;
  maxSeats: number;
  activeAudienceCount: number;
  createdAt: string;
  startedAt?: string;
  endedAt?: string;
  inTrash: boolean;
  trashExpireDays?: number;
  recordingNoticeRequired: boolean;
  recordingEnabled?: boolean;
  accessPolicy: '公开邀请' | '仅组织成员' | '实名名单' | '受控访问';
  activeSpeakerId: string;
  activeInterpreterId: string;
  humanInterpretationEnabled?: boolean;
  aiVoiceBroadcastEnabled?: boolean;
  subtitleLanguages?: string[];
  supportedSpeakerLanguages?: string[];
  activeSubtitleLang?: string;
  speakerSeatLimit?: number;
  speakerInvites?: SpeakerInvite[];
  speakerRequests?: SpeakerRequest[];
  inputLanguageMode?: 'transcribe-only' | 'fixed' | 'auto' | 'multilingual' | 'bilingual';
  bilingualPair?: [string, string];
  outputDecidedByAudience?: boolean;
  viewerPassword?: string;
  sharedWithMe?: boolean;
  sharedCollaborators?: string[];
  members: RoomMember[];
  preflight: PreflightItem[];
  utterances: UtteranceSegment[];
  tracks: {
    original: RecordingTrack;
    interpreted: RecordingTrack;
  };
  minutes?: MeetingMinutes;
  transcriptReviewed?: boolean;
  minutesReviewed?: boolean;
  archivedAt?: string;
  updatedAt?: number;
}

export interface SpecTask {
  id: string;
  terminal: '后端' | 'PC 端' | '手机端';
  priority: 'P0' | 'P1' | 'P2';
  title: string;
  existing: string;
  todo: string;
  dependencies: string;
  acceptance: string;
  done: boolean;
}

export interface RehearsalStep {
  id: string;
  phase: '会前与会中' | '会后与放行';
  title: string;
  actors: string;
  action: string;
  expectedEvidence: string;
  status: '待测' | '通过' | '失败' | '受阻';
  measuredValue: string;
  evidenceNote: string;
  owner: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  orgId: OrgId;
  actor: string;
  actionType: '建房与配置' | '录制告知确认' | '入场策略变更' | '角色指派与换人' | '导出与分享' | '回收站与删除';
  roomName: string;
  detail: string;
}
