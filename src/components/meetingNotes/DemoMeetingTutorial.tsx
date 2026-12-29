import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  CheckCircle2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import minaHostImg from '../../assets/images/mina_tutorial_host_1798552895380.jpg';
import { INITIAL_MEETING_TEMPLATES } from '../../data/meetingNotesSpec';
import { INITIAL_MEDIA_FOLDERS, INITIAL_QUOTA_STATE } from '../../data/quotaSpec';
import {
  AskVamxMessage,
  GeneratedNoteVersion,
  GlobalAskConversation,
  MeetingActionItem,
  MeetingNoteRecord,
  MeetingNoteSubSection,
  MeetingTranscriptSegment,
  MindMapNode,
  SubtitleViewMode,
} from '../../types/meetingNotes';
import { InterpretationRoom, MediaFolder, MediaTranscriptItem, TopSection } from '../../types/vamx';
import { DEFAULT_BILLING_CONFIG } from '../../utils/billingEngine';
import { MediaAssistantView } from '../MediaAssistantView';
import { VamxSidebar } from '../VamxSidebar';
import { GlobalAskVamxView } from './GlobalAskVamxView';
import { MeetingDetailView } from './MeetingDetailView';
import { SharedNotesView } from './SharedNotesView';

export const DEMO_HOST_THUMB_URL = minaHostImg;

export type DemoTutorialStepId =
  | 'create'
  | 'start'
  | 'transcript'
  | 'translate'
  | 'collab'
  | 'mark-ask'
  | 'end'
  | 'minutes'
  | 'files'
  | 'done';

interface DemoMeetingTutorialProps {
  isOpen: boolean;
  currentUserName?: string;
  onClose: () => void;
  onComplete: () => void;
  onStartRealMeeting: () => void;
  onOpenAllFiles: () => void;
}

interface TutorialStepSpec {
  id: DemoTutorialStepId;
  shortLabel: string;
  title: string;
  durationSec: number;
  narration: string;
  tipTitle: string;
  tipBody: string;
}

function buildSteps(userName: string): TutorialStepSpec[] {
  return [
    {
      id: 'create',
      shortLabel: '新建',
      title: '新建记录与桌面开会提醒',
      durationSec: 12,
      narration: `嗨 ${userName}，我是 Mina。接下来两分钟，我带你直接操作一遍真实的 VAMX 界面。平时开会，点击左侧「新建记录」，就会进入统一的转写记录页面；客户端检测到会议活动时也会轻提示，点提醒同样不会自动录音。`,
      tipTitle: '试一试真实入口',
      tipBody: '点击左侧高亮的「新建记录」，或点右上角开会检测提醒，即可进入记录页面。',
    },
    {
      id: 'start',
      shortLabel: '开始',
      title: '主动点击「开始」才启动录音',
      durationSec: 10,
      narration: `进入新建记录页后，默认处于仅转写模式，由你主动点击右上角「开始」才会采集音频，避免误录或提前消耗分钟数。现在可以点一下「开始」看看实时转写效果。`,
      tipTitle: '由你掌控开始时机',
      tipBody: '当前为模拟演示环境，点击高亮的「开始」按钮不会开启真实麦克风或扣减分钟。',
    },
    {
      id: 'transcript',
      shortLabel: '转写',
      title: '实时转写与发言人区分',
      durationSec: 13,
      narration: `录音开始后，转写流会实时区分当前账号 ${userName}（我的麦克风）与其他参会发言人，并同步标记每段发言时间。你可以直接在段落里改名、编辑或核对原文。`,
      tipTitle: '发言人自动识别',
      tipBody: '列表中已区分「我的麦克风」与他人发言，时间戳同步对齐，方便会后回溯。',
    },
    {
      id: 'translate',
      shortLabel: '翻译',
      title: '实时翻译与双语字幕悬浮窗',
      durationSec: 13,
      narration: `遇到跨国会议时，随时点开语言设置，就能切换单向翻译或中英双语互译，原文与译文上下对照显示。右上角「字幕」菜单还支持专注阅读、投屏和悬浮助手窗。`,
      tipTitle: '按需开启翻译与字幕',
      tipBody: '右侧已为你打开真实的翻译设置抽屉，也可以点击「字幕」体验双语悬浮预览。',
    },
    {
      id: 'collab',
      shortLabel: '协作',
      title: '会议协作与扫码看字幕',
      durationSec: 13,
      narration: `需要把字幕同步给同事或客户时，点击右上角「协作 / 成员」打开会议协作面板，就能生成邀请链接与二维码。听众扫码即可观看实时字幕，还能按需切换接收语言。`,
      tipTitle: '一键分享实时字幕',
      tipBody: '右侧已打开真实的「会议协作」抽屉，扫码与链接均使用演示数据，不会发送真实邀请。',
    },
    {
      id: 'mark-ask',
      shortLabel: '标记与提问',
      title: '重点标记、笔记与会中 Ask VAMX',
      durationSec: 15,
      narration: `听到关键结论时，可以勾选发言段落，批量标记重点、复制内容或添加到「我的笔记」。底部 Ask VAMX 支持围绕当前会议或已选段落随时提问，比如「刚才确定了哪些事项？」。`,
      tipTitle: '选中即提问、即归档',
      tipBody: '已模拟勾选关键发言并展开会中 Ask VAMX，你也可以直接点击或输入其他问题体验。',
    },
    {
      id: 'end',
      shortLabel: '结束',
      title: '结束记录自动保存并生成纪要',
      durationSec: 10,
      narration: `会议结束后，不再需要在录音中手动拼凑纪要。只要点击右上角「结束」按钮，系统就会自动保存文件到全部文件、提炼 AI 纪要与行动项，并切换至会后详情页。`,
      tipTitle: '点击结束进入会后页',
      tipBody: '点击高亮的红色「结束」按钮，体验自动保存与 AI 纪要生成的完整衔接。',
    },
    {
      id: 'minutes',
      shortLabel: '纪要',
      title: '会后五大标签页、模板与分享导出',
      durationSec: 16,
      narration: `会后详情页统一呈现 AI 纪要、转写与翻译、我的笔记、重点标记和思维导图五个标签页，不再显示录音与协作按钮。你可以在这里切换总结模板、重新生成纪要、导出文件，或按「仅查看 / 可编辑」分享给同事。`,
      tipTitle: '完整会后工作台',
      tipBody: '可自由切换五个标签页、点「切换模板」「分享」或「导出」体验真实交互。',
    },
    {
      id: 'files',
      shortLabel: '文件',
      title: '全部文件、导入与跨文件 Ask VAMX',
      durationSec: 15,
      narration: `所有有效记录都会自动归档到「全部文件」，支持本地音视频导入、链接导入、文字笔记与文件夹管理。需要跨会议回溯时，点左侧 Ask VAMX，就能一键汇总最近一周的待办事项；收到的共享文件也会出现在「与我共享」中。`,
      tipTitle: '切换左侧真实导航',
      tipBody: '试试切换右侧工具条的「全部文件 / 跨文件 Ask VAMX / 与我共享」，查看完整归档流。',
    },
  ];
}

const DEMO_FOLDERS: MediaFolder[] = [
  INITIAL_MEDIA_FOLDERS[0],
  INITIAL_MEDIA_FOLDERS[1],
  INITIAL_MEDIA_FOLDERS[2],
];

const DEMO_NOTE_ID = 'demo-note-q1-launch';

function buildBaseSegments(userName: string): MeetingTranscriptSegment[] {
  return [
    {
      id: 'demo-seg-1',
      speaker: userName,
      speakerSource: 'my-mic',
      speakerConfirmed: true,
      timeLabel: '00:12',
      timestampSec: 12,
      lang: 'zh',
      sourceText: '今天我们快速对齐 Q1 海外发布会的节奏，先请大家确认字幕延迟和演示脚本的时间点。',
      translatedText:
        'Let us quickly align on the Q1 global launch timeline today, starting with caption latency and the demo script deadline.',
      translations: {
        en: 'Let us quickly align on the Q1 global launch timeline today, starting with caption latency and the demo script deadline.',
      },
    },
    {
      id: 'demo-seg-2',
      speaker: 'Kevin',
      speakerSource: 'system-audio',
      speakerConfirmed: true,
      timeLabel: '00:38',
      timestampSec: 38,
      lang: 'en',
      sourceText: 'The English caption latency is now down to 680ms in our latest staging build, ready for the dress rehearsal.',
      translatedText: '最新测试环境中英文字幕延迟已降至 680ms，已满足彩排要求。',
      translations: {
        zh: '最新测试环境中英文字幕延迟已降至 680ms，已满足彩排要求。',
      },
    },
    {
      id: 'demo-seg-3',
      speaker: userName,
      speakerSource: 'my-mic',
      speakerConfirmed: true,
      timeLabel: '01:05',
      timestampSec: 65,
      lang: 'zh',
      sourceText: '很好。那我们确定周三下午 3 点做全流程彩排，周四中午前定稿中英双语讲稿并同步给海外市场组。',
      translatedText:
        'Great. We confirm a full dress rehearsal on Wednesday at 3 PM, and will finalize the bilingual script by Thursday noon for the global marketing team.',
      translations: {
        en: 'Great. We confirm a full dress rehearsal on Wednesday at 3 PM, and will finalize the bilingual script by Thursday noon for the global marketing team.',
      },
    },
    {
      id: 'demo-seg-4',
      speaker: 'Sarah',
      speakerSource: 'system-audio',
      speakerConfirmed: true,
      timeLabel: '01:28',
      timestampSec: 88,
      lang: 'zh',
      sourceText: '我这边负责跟进二维码海报和听众端语言清单，会后把物料链接共享到「客户与商务」文件夹。',
      translatedText:
        'I will follow up on the QR poster and audience language checklist, and share the asset links in the Client & Business folder after the meeting.',
      translations: {
        en: 'I will follow up on the QR poster and audience language checklist, and share the asset links in the Client & Business folder after the meeting.',
      },
    },
  ];
}

function buildDemoMindMap(): MindMapNode {
  return {
    id: 'mm-root',
    label: 'Q1 海外发布会筹备同步会',
    tag: '会议总览',
    children: [
      {
        id: 'mm-1',
        label: '技术与字幕准备',
        children: [
          { id: 'mm-1-1', label: '英文字幕延迟已降至 680ms' },
          { id: 'mm-1-2', label: '测试环境已就绪可彩排' },
        ],
      },
      {
        id: 'mm-2',
        label: '关键时间节点',
        children: [
          { id: 'mm-2-1', label: '周三 15:00 全流程彩排' },
          { id: 'mm-2-2', label: '周四 12:00 前定稿双语讲稿' },
        ],
      },
      {
        id: 'mm-3',
        label: '协作与物料',
        children: [
          { id: 'mm-3-1', label: 'Sarah 跟进二维码海报' },
          { id: 'mm-3-2', label: '物料归档至「客户与商务」' },
        ],
      },
    ],
  };
}

function buildDemoVersion(templateId = 'tpl-general', templateName = '通用会议模板'): GeneratedNoteVersion {
  const actions: MeetingActionItem[] = [
    {
      id: 'demo-act-1',
      task: '组织 Q1 海外发布会全流程彩排',
      owner: 'Min / Kevin',
      deadline: '本周三 15:00',
      status: '待处理',
      sourceTimestamp: '01:05',
      sourceQuote: '确定周三下午 3 点做全流程彩排',
      sourceMeetingId: DEMO_NOTE_ID,
      sourceMeetingTitle: 'Q1 海外发布会筹备同步会',
    },
    {
      id: 'demo-act-2',
      task: '定稿中英双语讲稿并同步海外市场组',
      owner: 'Min',
      deadline: '本周四 12:00',
      status: '待处理',
      sourceTimestamp: '01:05',
      sourceQuote: '周四中午前定稿中英双语讲稿',
      sourceMeetingId: DEMO_NOTE_ID,
      sourceMeetingTitle: 'Q1 海外发布会筹备同步会',
    },
    {
      id: 'demo-act-3',
      task: '输出二维码海报及听众端语言清单并归档',
      owner: 'Sarah',
      deadline: '本周三前',
      status: '待处理',
      sourceTimestamp: '01:28',
      sourceQuote: '会后把物料链接共享到「客户与商务」文件夹',
      sourceMeetingId: DEMO_NOTE_ID,
      sourceMeetingTitle: 'Q1 海外发布会筹备同步会',
    },
  ];
  return {
    id: `demo-ver-${Date.now()}`,
    templateId,
    templateName,
    createdAt: '今天 14:35',
    kind: templateId === 'tpl-enhanced-granola' ? 'enhanced' : 'minutes',
    summary:
      '本次会议已确认 Q1 海外发布会核心筹备节奏：测试环境英文字幕延迟降至 680ms，满足彩排要求；明确周三 15:00 进行全流程彩排，周四 12:00 前完成双语讲稿定稿，并由 Sarah 同步二维码海报与听众端语言清单。',
    goal: '对齐 Q1 海外发布会技术指标、彩排时间与物料分工',
    topics: ['实时字幕延迟评估', '彩排与双语讲稿排期', '扫码物料与文件夹归档'],
    keyConclusions: [
      {
        text: '测试环境英文字幕延迟已稳定在 680ms，可进入全流程彩排。',
        timestamp: '00:38',
        quote: 'caption latency is now down to 680ms',
      },
      {
        text: '已锁定周三 15:00 彩排与周四 12:00 双语讲稿定稿节点。',
        timestamp: '01:05',
        quote: '确定周三下午 3 点做全流程彩排',
      },
    ],
    confirmedDecisions: [
      '本周三 15:00 开展全流程彩排',
      '本周四 12:00 前定稿中英双语讲稿并同步海外市场组',
      '会后物料统一共享至「客户与商务」文件夹',
    ],
    pendingQuestions: ['是否需要为日韩听众追加预设语言选项'],
    actionItems: actions,
    mindMap: buildDemoMindMap(),
    contentMarkdown: `### 会议摘要\n英文字幕延迟已降至 680ms，已确认周三 15:00 彩排与周四 12:00 双语讲稿定稿。\n\n### 核心决议\n- 本周三 15:00 开展全流程彩排\n- 本周四 12:00 前定稿中英双语讲稿\n- 二维码海报与语言清单归档至「客户与商务」`,
  };
}

function createInitialDemoNote(userName: string): MeetingNoteRecord {
  return {
    id: DEMO_NOTE_ID,
    title: 'Q1 海外发布会筹备同步会',
    createdAt: '2026-12-29 14:30',
    updatedAt: Date.now(),
    dateLabel: '今天',
    timeLabel: '14:30',
    durationSec: 0,
    billedMinutes: 0,
    source: 'pc-meeting',
    sourceLang: 'zh',
    targetLang: 'en',
    enableLiveTranslation: false,
    translationMode: 'transcribe-only',
    bilingualPair: ['zh', 'en'],
    multiInputLangs: ['zh', 'en'],
    targetLangs: ['en'],
    audioSourceMode: 'mic+system',
    micDeviceName: 'MacBook Pro 麦克风',
    recordingState: 'idle',
    aiStatus: 'pending',
    collaborationEnabled: false,
    folderId: 'folder-product',
    tags: ['发布会', '双语'],
    starred: false,
    inTrash: false,
    manualNotes: '',
    rawTranscript: [],
    highlights: [],
    askHistory: [],
    generatedVersions: [],
    actionItems: [],
    sharedMembers: [],
  };
}

function createInitialDemoRoom(userName: string): InterpretationRoom {
  return {
    id: 'demo-room-q1',
    name: 'Q1 海外发布会筹备同步会',
    orgId: 'org-a',
    creatorName: userName,
    sourceLang: 'zh',
    targetLang: 'en',
    status: '直播中',
    inviteCode: 'VAMX-26Q1',
    shareShortCode: 'q1-demo',
    entryOpen: true,
    audienceCaptionsEnabled: true,
    aiEnabled: true,
    aiFaultSimulated: false,
    speechLineId: 'line-default',
    speechLineName: 'VAMX 低延迟双语通道',
    glossaryHints: ['Q1 Launch', '实时字幕'],
    notes: '教程模拟协作房间（不会发送真实邀请）',
    maxSeats: 100,
    activeAudienceCount: 2,
    createdAt: '2026-12-29 14:30',
    startedAt: '14:31',
    inTrash: false,
    recordingNoticeRequired: false,
    accessPolicy: '公开邀请',
    activeSpeakerId: 'demo-m-host',
    activeInterpreterId: '',
    humanInterpretationEnabled: false,
    aiVoiceBroadcastEnabled: false,
    subtitleLanguages: ['zh', 'en', 'ja'],
    activeSubtitleLang: 'en',
    inputLanguageMode: 'bilingual',
    bilingualPair: ['zh', 'en'],
    outputDecidedByAudience: true,
    members: [
      {
        id: 'demo-m-host',
        name: userName,
        role: '主持人',
        orgId: 'org-a',
        online: true,
        micReady: true,
        network: 'Wi-Fi',
        device: 'Desktop',
      },
      {
        id: 'demo-m-1',
        name: 'Kevin',
        role: '听众',
        orgId: 'org-a',
        online: true,
        micReady: false,
        network: 'Wi-Fi',
        device: 'iPhone',
      },
      {
        id: 'demo-m-2',
        name: 'Sarah',
        role: '听众',
        orgId: 'org-a',
        online: true,
        micReady: false,
        network: '5G',
        device: 'Web',
      },
    ],
    preflight: [],
    utterances: [
      {
        id: 'demo-u-1',
        timestampSec: 38,
        timeLabel: '00:38',
        speakerRole: 'Kevin',
        interpreterName: 'AI',
        sourceText: 'The English caption latency is now down to 680ms in our latest staging build.',
        detectedSourceLang: 'en',
        targetLang: 'zh',
        draftTranslation: '最新测试环境中英文字幕延迟已降至 680ms。',
        confirmedTranslation: '最新测试环境中英文字幕延迟已降至 680ms。',
        status: 'confirmed',
        terminologyMatched: [],
      },
    ],
    tracks: {
      original: {
        trackType: 'original',
        lang: 'zh',
        label: '原声轨',
        durationSec: 96,
        segments: [],
      },
      interpreted: {
        trackType: 'interpreted',
        lang: 'en',
        label: '译声轨',
        durationSec: 0,
        segments: [],
      },
    },
  };
}

const DEMO_SAMPLE_MEDIA: MediaTranscriptItem[] = [
  {
    id: 'demo-media-1',
    folderId: 'folder-product',
    fileName: '多语引擎延迟评审.mp3',
    title: '多语引擎延迟评审周会',
    fileExt: 'MP3',
    durationSec: 1840,
    billedMinutes: 31,
    sourceType: 'recording',
    status: '成功',
    createdAt: '昨天 16:20',
    transcriptExcerpt: '已确认把首屏字幕延迟目标压到 700ms 以内，周四提交压测报告。',
    fullTranscript: '已确认把首屏字幕延迟目标压到 700ms 以内，周四提交压测报告并同步给发布会筹备组。',
  },
  {
    id: 'demo-media-2',
    folderId: 'folder-business',
    fileName: '海外渠道合作沟通.mp4',
    title: '海外渠道合作沟通纪要',
    fileExt: 'MP4',
    durationSec: 1320,
    billedMinutes: 22,
    sourceType: 'local',
    status: '成功',
    createdAt: '2 天前 11:05',
    transcriptExcerpt: '日本与新加坡团队需要英文与日文双语宣传物料，周五前发出确认版。',
    fullTranscript: '日本与新加坡团队需要英文与日文双语宣传物料，周五前发出确认版。',
  },
  {
    id: 'demo-media-3',
    folderId: 'folder-product',
    fileName: 'https://example.com/demo-keynote',
    title: '产品发布会开场演示参考',
    fileExt: 'LINK',
    durationSec: 640,
    billedMinutes: 11,
    sourceType: 'link',
    sourceUrl: 'https://example.com/demo-keynote',
    status: '成功',
    createdAt: '3 天前 19:40',
    transcriptExcerpt: '前 90 秒重点展示扫码看字幕与会后一键生成思维导图。',
    fullTranscript: '前 90 秒重点展示扫码看字幕与会后一键生成思维导图。',
  },
];

const DEMO_SHARED_WITH_ME_NOTE: MeetingNoteRecord = {
  id: 'demo-shared-note-1',
  title: '欧洲区发布会场地与设备验收清单',
  createdAt: '2026-12-27 10:15',
  updatedAt: Date.now() - 86400000,
  dateLabel: '2 天前',
  timeLabel: '10:15',
  durationSec: 1450,
  billedMinutes: 24,
  source: 'pc-meeting',
  sourceLang: 'en',
  targetLang: 'zh',
  enableLiveTranslation: true,
  translationMode: 'bilingual',
  audioSourceMode: 'mic+system',
  micDeviceName: '会议室全向麦',
  recordingState: 'ended',
  aiStatus: 'minutes-ready',
  folderId: 'folder-business',
  tags: ['共享', '验收'],
  starred: false,
  inTrash: false,
  manualNotes: '主舞台已配置备用无线麦与千兆有线网络。',
  rawTranscript: [
    {
      id: 'sh-seg-1',
      speaker: 'Alice',
      speakerSource: 'system-audio',
      timeLabel: '00:18',
      timestampSec: 18,
      lang: 'en',
      sourceText: 'The main hall fiber line is verified at 950 Mbps symmetric.',
      translatedText: '主会场光纤线路已验证上下行对等 950 Mbps。',
    },
  ],
  highlights: [],
  askHistory: [],
  generatedVersions: [],
  actionItems: [],
  sharedWithMe: true,
  sharedOwner: 'Alice',
  sharedPermission: 'view',
  sharedMembers: [],
};

const DEMO_GLOBAL_CONVERSATIONS: GlobalAskConversation[] = [
  {
    id: 'demo-conv-1',
    title: '汇总最近一周的会议待办',
    scope: '全部文件',
    pinned: false,
    createdAt: '今天 14:40',
    updatedAt: '今天 14:40',
    messages: [
      {
        id: 'demo-gc-u1',
        role: 'user',
        content: '帮我汇总最近一周的会议待办',
        createdAt: '14:40',
        scopeLabel: '全部文件',
      },
      {
        id: 'demo-gc-a1',
        role: 'assistant',
        content:
          '已为你跨 4 份记录汇总最近一周待办：\n\n1. **Q1 海外发布会筹备同步会**：周三 15:00 全流程彩排（Min / Kevin）；周四 12:00 前定稿双语讲稿（Min）；输出二维码海报并归档（Sarah）。\n2. **多语引擎延迟评审周会**：周四前提交 700ms 以内的压测报告。\n3. **海外渠道合作沟通纪要**：周五前发出英文与日文双语宣传物料。',
        createdAt: '14:40',
        scopeLabel: '全部文件',
        citations: [
          {
            sourceType: 'history-meeting',
            sourceId: DEMO_NOTE_ID,
            sourceTitle: 'Q1 海外发布会筹备同步会',
            timestamp: '01:05',
            quote: '确定周三下午 3 点做全流程彩排，周四中午前定稿中英双语讲稿',
          },
          {
            sourceType: 'media-file',
            sourceId: 'demo-media-1',
            sourceTitle: '多语引擎延迟评审周会',
            quote: '周四提交压测报告并同步给发布会筹备组',
          },
        ],
        suggestedFollowUps: ['按负责人整理一份清单', '导出为本周跟进周报'],
      },
    ],
  },
];

const VoiceBars: React.FC<{ active: boolean }> = ({ active }) => (
  <div className="flex items-end gap-[3px] h-4" aria-hidden="true">
    {[0.45, 0.9, 0.65, 1, 0.55].map((h, i) => (
      <motion.span
        key={i}
        className={`w-[3px] rounded-full ${active ? 'bg-sky-300' : 'bg-white/35'}`}
        animate={
          active
            ? { height: [`${Math.round(h * 35)}%`, `${Math.round(h * 100)}%`, `${Math.round(h * 45)}%`] }
            : { height: '28%' }
        }
        transition={{
          duration: 0.72 + i * 0.11,
          repeat: active ? Infinity : 0,
          repeatType: 'mirror',
          ease: 'easeInOut',
        }}
      />
    ))}
  </div>
);

export const DemoMeetingTutorial: React.FC<DemoMeetingTutorialProps> = ({
  isOpen,
  currentUserName = 'Min',
  onClose,
  onComplete,
  onStartRealMeeting,
}) => {
  const userName = currentUserName.trim() || 'Min';
  const steps = useMemo(() => buildSteps(userName), [userName]);

  const [stepIndex, setStepIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechEnded, setSpeechEnded] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [reminderVisible, setReminderVisible] = useState(true);

  // Sandboxed VAMX product state
  const [demoNote, setDemoNote] = useState<MeetingNoteRecord>(() => createInitialDemoNote(userName));
  const [demoRoom, setDemoRoom] = useState<InterpretationRoom>(() => createInitialDemoRoom(userName));
  const [demoMediaItems, setDemoMediaItems] = useState<MediaTranscriptItem[]>(DEMO_SAMPLE_MEDIA);
  const [demoSharedNote, setDemoSharedNote] = useState<MeetingNoteRecord>(DEMO_SHARED_WITH_ME_NOTE);
  const [demoFolders, setDemoFolders] = useState<MediaFolder[]>(DEMO_FOLDERS);
  const [demoSelectedFolderId, setDemoSelectedFolderId] = useState<string>('folder-all');
  const [demoActiveSection, setDemoActiveSection] = useState<TopSection>('media-assistant');
  const [demoMeetingSub, setDemoMeetingSub] = useState<MeetingNoteSubSection>('home');
  const [demoConversations, setDemoConversations] =
    useState<GlobalAskConversation[]>(DEMO_GLOBAL_CONVERSATIONS);
  const [demoActiveConvId, setDemoActiveConvId] = useState<string | null>('demo-conv-1');
  const [demoSidebarCollapsed, setDemoSidebarCollapsed] = useState(false);
  const [dismissedSharedIds, setDismissedSharedIds] = useState<Record<string, boolean>>({});
  const [demoSubtitleFloat, setDemoSubtitleFloat] = useState(false);
  const [demoSubtitleOverlay, setDemoSubtitleOverlay] = useState<SubtitleViewMode | null>(null);

  const [stageEl, setStageEl] = useState<HTMLDivElement | null>(null);
  const [postSpeechElapsedMs, setPostSpeechElapsedMs] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speechTokenRef = useRef(0);
  const completedRef = useRef(false);

  const step = steps[stepIndex];
  const isDone = stepIndex >= steps.length;
  const activeStepId: DemoTutorialStepId = isDone ? 'done' : step.id;

  const stopNarration = useCallback(() => {
    speechTokenRef.current += 1;
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.src = '';
      } catch {
        // ignore audio stop errors
      }
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore synthesis cancel errors
      }
    }
    setIsSpeaking(false);
  }, []);

  const resetSandbox = useCallback(() => {
    setDemoNote(createInitialDemoNote(userName));
    setDemoRoom(createInitialDemoRoom(userName));
    setDemoMediaItems(DEMO_SAMPLE_MEDIA);
    setDemoSharedNote(DEMO_SHARED_WITH_ME_NOTE);
    setDemoFolders(DEMO_FOLDERS);
    setDemoSelectedFolderId('folder-all');
    setDemoActiveSection('media-assistant');
    setDemoMeetingSub('home');
    setDemoConversations(DEMO_GLOBAL_CONVERSATIONS);
    setDemoActiveConvId('demo-conv-1');
    setDismissedSharedIds({});
    setDemoSubtitleFloat(false);
    setDemoSubtitleOverlay(null);
    setReminderVisible(true);
    setStepIndex(0);
    setElapsedMs(0);
    setPaused(false);
    setSpeechEnded(false);
    completedRef.current = false;
  }, [userName]);

  useEffect(() => {
    if (isOpen) {
      resetSandbox();
    } else {
      stopNarration();
    }
    return () => {
      stopNarration();
    };
  }, [isOpen, resetSandbox, stopNarration]);

  // Ensure meeting note & real product view match the selected step (supports clicking any top node freely!)
  const syncSandboxToStep = useCallback(
    (targetStep: DemoTutorialStepId) => {
      const fullSegs = buildBaseSegments(userName);
      setDemoSubtitleOverlay(null);
      setDemoSubtitleFloat(false);

      if (targetStep === 'create') {
        setDemoActiveSection('media-assistant');
        setDemoMeetingSub('home');
        setDemoSelectedFolderId('folder-all');
        setReminderVisible(true);
        return;
      }

      if (targetStep === 'files') {
        setDemoActiveSection('media-assistant');
        setDemoMeetingSub('home');
        setDemoSelectedFolderId('folder-all');
        setDemoMediaItems((prev) =>
          prev.some((i) => i.id === 'demo-media-saved')
            ? prev
            : [
                {
                  id: 'demo-media-saved',
                  folderId: 'folder-product',
                  fileName: 'Q1_海外发布会筹备同步会.m4a',
                  title: 'Q1 海外发布会筹备同步会',
                  fileExt: 'M4A',
                  durationSec: 96,
                  billedMinutes: 0,
                  sourceType: 'recording',
                  status: '成功',
                  createdAt: '刚刚',
                  transcriptExcerpt: '已确认周三 15:00 全流程彩排，周四 12:00 前定稿中英双语讲稿。',
                  fullTranscript: fullSegs.map((s) => `${s.speaker}: ${s.sourceText}`).join('\n'),
                  linkedNoteId: DEMO_NOTE_ID,
                },
                ...prev,
              ]
        );
        return;
      }

      if (targetStep === 'done') {
        if (!completedRef.current) {
          completedRef.current = true;
          onComplete();
        }
        return;
      }

      setDemoActiveSection('ai-notes');
      setDemoMeetingSub('detail');

      if (targetStep === 'start') {
        setDemoNote((prev) => ({
          ...createInitialDemoNote(userName),
          id: prev.id,
        }));
        return;
      }

      if (targetStep === 'transcript') {
        setDemoNote((prev) => ({
          ...prev,
          recordingState: 'recording',
          aiStatus: 'transcribing',
          durationSec: 46,
          enableLiveTranslation: false,
          translationMode: 'transcribe-only',
          collaborationEnabled: false,
          rawTranscript: fullSegs.slice(0, 2),
          highlights: [],
          askHistory: [],
        }));
        return;
      }

      if (targetStep === 'translate') {
        setDemoNote((prev) => ({
          ...prev,
          recordingState: 'recording',
          aiStatus: 'transcribing',
          durationSec: 72,
          enableLiveTranslation: true,
          translationMode: 'bilingual',
          bilingualPair: ['zh', 'en'],
          collaborationEnabled: false,
          rawTranscript: fullSegs.slice(0, 3),
        }));
        return;
      }

      if (targetStep === 'collab') {
        setDemoNote((prev) => ({
          ...prev,
          recordingState: 'recording',
          aiStatus: 'transcribing',
          durationSec: 84,
          enableLiveTranslation: true,
          translationMode: 'bilingual',
          collaborationEnabled: true,
          linkedRoomId: demoRoom.id,
          rawTranscript: fullSegs.slice(0, 3),
        }));
        setDemoRoom((prev) => ({ ...prev, status: '直播中' }));
        return;
      }

      if (targetStep === 'mark-ask') {
        setDemoNote((prev) => ({
          ...prev,
          recordingState: 'recording',
          aiStatus: 'transcribing',
          durationSec: 94,
          enableLiveTranslation: true,
          translationMode: 'bilingual',
          collaborationEnabled: true,
          linkedRoomId: demoRoom.id,
          rawTranscript: fullSegs.map((s) => (s.id === 'demo-seg-3' ? { ...s, isHighlight: true } : s)),
          highlights: [
            {
              id: 'demo-hl-1',
              timestampSec: 65,
              timeLabel: '01:05',
              segmentId: 'demo-seg-3',
              quote: fullSegs[2].sourceText,
              note: '周三 15:00 彩排 · 周四中午前定稿双语讲稿',
              createdAt: '14:32',
            },
          ],
          manualNotes: '- 英文字幕延迟已降至 680ms\n- 周三 15:00 全流程彩排\n- 周四 12:00 前定稿双语讲稿',
          askHistory: [
            {
              id: 'demo-ask-u1',
              role: 'user',
              content: '刚才确定了哪些事项？',
              createdAt: '14:32',
              scopeLabel: '当前会议',
            },
            {
              id: 'demo-ask-a1',
              role: 'assistant',
              content:
                '刚才已明确 3 项核心事项：\n1. **周三 15:00** 进行 Q1 海外发布会全流程彩排（Min / Kevin）。\n2. **周四 12:00 前** 定稿中英双语讲稿并同步海外市场组（Min）。\n3. **Sarah** 跟进二维码海报与语言清单，会后归档至「客户与商务」文件夹。',
              createdAt: '14:32',
              scopeLabel: '当前会议',
              citations: [
                {
                  sourceType: 'current-meeting',
                  sourceId: DEMO_NOTE_ID,
                  sourceTitle: 'Q1 海外发布会筹备同步会',
                  timestamp: '01:05',
                  quote: '周三下午 3 点做全流程彩排，周四中午前定稿中英双语讲稿',
                },
              ],
            },
          ],
        }));
        return;
      }

      if (targetStep === 'end') {
        setDemoNote((prev) => ({
          ...prev,
          recordingState: 'recording',
          aiStatus: 'transcribing',
          durationSec: 96,
          enableLiveTranslation: true,
          translationMode: 'bilingual',
          collaborationEnabled: true,
          linkedRoomId: demoRoom.id,
          rawTranscript: fullSegs.map((s) => (s.id === 'demo-seg-3' ? { ...s, isHighlight: true } : s)),
          highlights:
            prev.highlights.length > 0
              ? prev.highlights
              : [
                  {
                    id: 'demo-hl-1',
                    timestampSec: 65,
                    timeLabel: '01:05',
                    segmentId: 'demo-seg-3',
                    quote: fullSegs[2].sourceText,
                    note: '周三 15:00 彩排 · 周四中午前定稿双语讲稿',
                    createdAt: '14:32',
                  },
                ],
          manualNotes:
            prev.manualNotes ||
            '- 英文字幕延迟已降至 680ms\n- 周三 15:00 全流程彩排\n- 周四 12:00 前定稿双语讲稿',
        }));
        return;
      }

      if (targetStep === 'minutes') {
        const ver = buildDemoVersion();
        setDemoNote((prev) => ({
          ...prev,
          recordingState: 'ended',
          aiStatus: 'minutes-ready',
          durationSec: 96,
          enableLiveTranslation: true,
          translationMode: 'bilingual',
          collaborationEnabled: false,
          linkedRoomId: demoRoom.id,
          rawTranscript: fullSegs.map((s) => (s.id === 'demo-seg-3' ? { ...s, isHighlight: true } : s)),
          highlights:
            prev.highlights.length > 0
              ? prev.highlights
              : [
                  {
                    id: 'demo-hl-1',
                    timestampSec: 65,
                    timeLabel: '01:05',
                    segmentId: 'demo-seg-3',
                    quote: fullSegs[2].sourceText,
                    note: '周三 15:00 彩排 · 周四中午前定稿双语讲稿',
                    createdAt: '14:32',
                  },
                ],
          manualNotes:
            prev.manualNotes ||
            '- 英文字幕延迟已降至 680ms\n- 周三 15:00 全流程彩排\n- 周四 12:00 前定稿双语讲稿',
          generatedVersions: prev.generatedVersions.length > 0 ? prev.generatedVersions : [ver],
          activeVersionId: prev.activeVersionId || ver.id,
          actionItems: prev.actionItems.length > 0 ? prev.actionItems : ver.actionItems || [],
          mindMap: prev.mindMap || ver.mindMap,
        }));
        setDemoRoom((prev) => ({ ...prev, status: '已结束' }));
      }
    },
    [demoRoom.id, onComplete, userName]
  );

  useEffect(() => {
    if (!isOpen) return;
    syncSandboxToStep(activeStepId);
    setElapsedMs(0);
    setSpeechEnded(false);
  }, [isOpen, activeStepId, syncSandboxToStep]);

  // Voice narration: /api/tts first, smooth fallback to browser speechSynthesis, captions always shown
  useEffect(() => {
    if (!isOpen || isDone || !step) return;
    stopNarration();
    if (!voiceEnabled || paused) {
      setSpeechEnded(true);
      return;
    }

    const token = speechTokenRef.current + 1;
    speechTokenRef.current = token;
    setIsSpeaking(true);
    setSpeechEnded(false);

    const speakWithBrowserFallback = () => {
      if (speechTokenRef.current !== token) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setIsSpeaking(false);
        setSpeechEnded(true);
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(step.narration);
        utter.lang = 'zh-CN';
        utter.rate = 1.06;
        utter.pitch = 1.04;
        const voices = window.speechSynthesis.getVoices();
        const zhFemale =
          voices.find((v) => /zh/i.test(v.lang) && /(ting|mei|hui|xiaoxiao|sinji|female|女)/i.test(v.name)) ||
          voices.find((v) => /zh/i.test(v.lang));
        if (zhFemale) utter.voice = zhFemale;
        utter.onend = () => {
          if (speechTokenRef.current !== token) return;
          setIsSpeaking(false);
          setSpeechEnded(true);
        };
        utter.onerror = () => {
          if (speechTokenRef.current !== token) return;
          setIsSpeaking(false);
          setSpeechEnded(true);
        };
        window.speechSynthesis.speak(utter);
      } catch {
        setIsSpeaking(false);
        setSpeechEnded(true);
      }
    };

    const run = async () => {
      try {
        const resp = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: step.narration, voiceName: 'Kore' }),
        });
        if (speechTokenRef.current !== token) return;
        if (!resp.ok) {
          speakWithBrowserFallback();
          return;
        }
        const contentType = resp.headers.get('content-type') || '';
        if (!contentType.includes('audio')) {
          speakWithBrowserFallback();
          return;
        }
        const blob = await resp.blob();
        if (speechTokenRef.current !== token || blob.size < 200) {
          speakWithBrowserFallback();
          return;
        }
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          if (speechTokenRef.current !== token) return;
          setIsSpeaking(false);
          setSpeechEnded(true);
        };
        audio.onerror = () => {
          URL.revokeObjectURL(url);
          speakWithBrowserFallback();
        };
        await audio.play();
      } catch {
        speakWithBrowserFallback();
      }
    };
    void run();

    return () => {
      stopNarration();
    };
  }, [isOpen, isDone, stepIndex, step, voiceEnabled, paused, stopNarration]);

  // Reset post-speech buffer when step or speech state changes
  useEffect(() => {
    setPostSpeechElapsedMs(0);
  }, [stepIndex, speechEnded, voiceEnabled]);

  // Voice-first pacing: when voice is ON, ALWAYS wait until narration finishes before advancing
  useEffect(() => {
    if (!isOpen || isDone || paused || !step) return;
    const readDurationMs = Math.max(step.durationSec, Math.ceil(step.narration.length / 4)) * 1000;
    const postSpeechPauseMs = 1200;

    const tick = window.setInterval(() => {
      if (voiceEnabled) {
        setElapsedMs((prev) => prev + 100);
        if (speechEnded) {
          setPostSpeechElapsedMs((prev) => {
            const next = prev + 100;
            if (next >= postSpeechPauseMs) {
              window.clearInterval(tick);
              setStepIndex((i) => Math.min(i + 1, steps.length));
              return 0;
            }
            return next;
          });
        }
      } else {
        setElapsedMs((prev) => {
          const next = prev + 100;
          if (next >= readDurationMs) {
            window.clearInterval(tick);
            setStepIndex((i) => Math.min(i + 1, steps.length));
            return 0;
          }
          return next;
        });
      }
    }, 100);
    return () => window.clearInterval(tick);
  }, [isOpen, isDone, paused, step, voiceEnabled, speechEnded, steps.length]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (e.key === 'Escape') {
        stopNarration();
        onClose();
      } else if (e.key === 'ArrowRight') {
        setStepIndex((i) => Math.min(i + 1, steps.length));
      } else if (e.key === 'ArrowLeft') {
        setStepIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, steps.length, stopNarration]);

  const goToStep = useCallback((idx: number) => {
    setStepIndex(Math.max(0, Math.min(idx, steps.length)));
    setElapsedMs(0);
  }, [steps.length]);

  const handleSandboxAsk = useCallback(async (question: string, scopeLabel: string): Promise<AskVamxMessage> => {
    await new Promise((r) => window.setTimeout(r, 320));
    const lower = question.trim();
    const isGlobal = scopeLabel.includes('全部') || lower.includes('一周') || lower.includes('汇总');
    return {
      id: `demo-ask-a-${Date.now()}`,
      role: 'assistant',
      content: isGlobal
        ? `（演示回复）基于你的「全部文件」记录，已为你汇总待办：\n1. **周三 15:00** Q1 海外发布会全流程彩排（Min / Kevin）。\n2. **周四 12:00 前** 定稿中英双语讲稿（Min）。\n3. **周四前** 提交 700ms 以内字幕延迟压测报告。`
        : `（演示回复）针对「${lower}」，当前会议记录显示：测试环境英文字幕延迟已降至 680ms，已确认周三 15:00 开展全流程彩排，周四中午前定稿中英双语讲稿，物料由 Sarah 归档至「客户与商务」。`,
      createdAt: '刚刚',
      scopeLabel,
      citations: [
        {
          sourceType: 'current-meeting',
          sourceId: DEMO_NOTE_ID,
          sourceTitle: 'Q1 海外发布会筹备同步会',
          timestamp: '01:05',
          quote: '确定周三下午 3 点做全流程彩排，周四中午前定稿中英双语讲稿',
        },
      ],
      suggestedFollowUps: ['提炼风险与待确认问题', '起草一封同步邮件'],
    };
  }, []);

  const handleSandboxGenerate = useCallback(
    async (_mode: 'enhanced' | 'minutes' | 'mindmap', templateName?: string) => {
      await new Promise((r) => window.setTimeout(r, 450));
      const tpl = INITIAL_MEETING_TEMPLATES.find((t) => t.name === templateName);
      const ver = buildDemoVersion(tpl?.id || 'tpl-general', templateName || '通用会议模板');
      return {
        version: ver,
        actions: ver.actionItems || [],
        mindMap: ver.mindMap,
      };
    },
    []
  );

  const handleSandboxTranslate = useCallback((text: string, targetLang: string) => {
    const seg = buildBaseSegments(userName).find((s) => s.sourceText === text);
    if (seg?.translations?.[targetLang]) return seg.translations[targetLang];
    if (seg?.translatedText) return seg.translatedText;
    return targetLang === 'en' ? `[Demo EN] ${text}` : `[演示译文] ${text}`;
  }, [userName]);

  const demoNotesList = useMemo(() => [demoNote, demoSharedNote], [demoNote, demoSharedNote]);

  const unreadSharedInvites = useMemo(
    () =>
      demoNotesList
        .filter((n) => n.sharedWithMe && !dismissedSharedIds[n.id])
        .map((n) => ({ id: n.id, title: n.title, sharedOwner: n.sharedOwner })),
    [demoNotesList, dismissedSharedIds]
  );

  const mediaFolderCounts = useMemo(() => {
    const counts: Record<string, number> = { 'folder-all': demoMediaItems.length };
    for (const item of demoMediaItems) {
      counts[item.folderId] = (counts[item.folderId] || 0) + 1;
    }
    return counts;
  }, [demoMediaItems]);

  const sidebarTutorialFocus = useMemo(():
    | 'new-record'
    | 'quick-bar'
    | 'ask'
    | 'files'
    | 'shared'
    | null => {
    if (activeStepId === 'create') return 'new-record';
    if (activeStepId === 'files') {
      if (demoActiveSection === 'ai-notes' && demoMeetingSub === 'ask') return 'ask';
      if (demoActiveSection === 'ai-notes' && demoMeetingSub === 'shared') return 'shared';
      return 'files';
    }
    return null;
  }, [activeStepId, demoActiveSection, demoMeetingSub]);

  const meetingTutorialControl = useMemo(() => {
    if (activeStepId === 'start') {
      return {
        stepKey: 'start',
        forceTab: 'transcript' as const,
        highlight: 'start' as const,
      };
    }
    if (activeStepId === 'transcript') {
      return {
        stepKey: 'transcript',
        forceTab: 'transcript' as const,
        highlight: 'transcript' as const,
      };
    }
    if (activeStepId === 'translate') {
      return {
        stepKey: 'translate',
        forceTab: 'transcript' as const,
        openLangMenu: true,
        highlight: 'lang' as const,
      };
    }
    if (activeStepId === 'collab') {
      return {
        stepKey: 'collab',
        forceTab: 'transcript' as const,
        openCollabDrawer: true,
        highlight: 'collab' as const,
      };
    }
    if (activeStepId === 'mark-ask') {
      return {
        stepKey: 'mark-ask',
        forceTab: 'transcript' as const,
        openAskCard: true,
        selectSegIds: ['demo-seg-3'],
        highlight: 'ask' as const,
      };
    }
    if (activeStepId === 'end') {
      return {
        stepKey: 'end',
        forceTab: 'transcript' as const,
        highlight: 'end' as const,
      };
    }
    if (activeStepId === 'minutes') {
      return {
        stepKey: 'minutes',
        forceTab: 'ai-minutes' as const,
        highlight: 'minutes' as const,
      };
    }
    return undefined;
  }, [activeStepId]);

  const estDurationMs = step
    ? Math.max(step.durationSec, Math.ceil(step.narration.length / 4)) * 1000
    : 1000;
  const stepProgressPct = !step
    ? 100
    : voiceEnabled
    ? speechEnded
      ? Math.min(100, 94 + (postSpeechElapsedMs / 1200) * 6)
      : Math.min(94, (elapsedMs / estDurationMs) * 94)
    : Math.min(100, (elapsedMs / estDurationMs) * 100);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/75 backdrop-blur-sm flex items-stretch justify-center p-0 sm:p-3 lg:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="VAMX 两分钟互动教程"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.985 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.985 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="w-full h-full max-w-[1680px] sm:rounded-2xl overflow-hidden bg-white shadow-2xl border border-slate-200/80 flex flex-col lg:flex-row"
      >
        {/* LEFT: Original Character Video Narration Stage (Mina) */}
        <aside className="lg:w-[316px] xl:w-[352px] shrink-0 bg-slate-950 text-white flex flex-col justify-between relative overflow-hidden border-b lg:border-b-0 lg:border-r border-slate-800">
          {/* Animated Presenter Video Portrait */}
          <div className="relative h-[196px] sm:h-[224px] lg:h-[310px] xl:h-[348px] shrink-0 overflow-hidden">
            <motion.img
              src={minaHostImg}
              alt="Mina 教程讲解员"
              className="w-full h-full object-cover object-top"
              animate={
                paused || isDone
                  ? { scale: 1.01, x: 0 }
                  : { scale: [1.02, 1.06, 1.02], x: [0, -4, 0] }
              }
              transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/25 to-slate-950/35" />

            {/* Top Presenter Tag */}
            <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-slate-950/65 backdrop-blur-md border border-white/15">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-xs font-semibold tracking-wide">Mina</span>
                <span className="text-[10.5px] text-white/65">互动讲解</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setVoiceEnabled((v) => !v);
                  if (voiceEnabled) stopNarration();
                }}
                title={voiceEnabled ? '切换为仅字幕' : '开启语音讲解'}
                className="h-7 px-2.5 rounded-full bg-slate-950/65 backdrop-blur-md border border-white/15 hover:bg-slate-900 text-[11px] font-medium inline-flex items-center gap-1 transition-colors"
              >
                {voiceEnabled ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-sky-300" />
                    <span>语音开</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-white/65" />
                    <span>仅字幕</span>
                  </>
                )}
              </button>
            </div>

            {/* Bottom Presenter Voice Meter + Step Counter */}
            <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3">
              <div>
                <div className="text-[11px] font-medium text-sky-300/95 tracking-wide">
                  {isDone ? '已完成全部步骤' : `步骤 ${String(stepIndex + 1).padStart(2, '0')} / ${String(steps.length).padStart(2, '0')}`}
                </div>
                <div className="text-[15px] font-bold text-white leading-snug mt-0.5">
                  {isDone ? '你已掌握 VAMX 核心流程' : step.title}
                </div>
              </div>
              <div className="shrink-0 mb-1">
                <VoiceBars active={isSpeaking && voiceEnabled && !paused && !isDone} />
              </div>
            </div>
          </div>

          {/* Captions & Controls */}
          <div className="flex-1 min-h-0 flex flex-col justify-between px-4 py-3.5 lg:px-5 lg:py-4 gap-3 bg-gradient-to-b from-slate-950 to-[#0B1220]">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeStepId}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
                className="rounded-xl bg-white/[0.06] border border-white/10 p-3.5 overflow-y-auto max-h-[160px] lg:max-h-none"
              >
                <p className="text-[13px] leading-relaxed text-slate-100/95">
                  {isDone
                    ? `太棒了 ${userName}！你已经完整走过真实 VAMX 界面中的新建、转写、实时翻译、协作、提问、AI 纪要与文件管理流程。随时可以开始你的第一条真实记录，或重新观看教程。`
                    : step.narration}
                </p>
              </motion.div>
            </AnimatePresence>

            <div className="space-y-3 shrink-0">
              {/* Compact Hint Box */}
              {!isDone && step && (
                <div className="rounded-lg bg-sky-500/12 border border-sky-400/25 px-3 py-2">
                  <div className="text-[11px] font-semibold text-sky-300">{step.tipTitle}</div>
                  <div className="text-[11.5px] text-slate-300 mt-0.5 leading-snug">{step.tipBody}</div>
                </div>
              )}

              {/* Bottom Playback Controls */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => goToStep(stepIndex - 1)}
                    disabled={stepIndex === 0}
                    className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-35 text-xs font-medium inline-flex items-center gap-1 transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>上一步</span>
                  </button>
                  {!isDone && (
                    <button
                      type="button"
                      onClick={() => setPaused((p) => !p)}
                      className="h-8 w-8 rounded-lg bg-white/10 hover:bg-white/15 flex items-center justify-center transition-colors"
                      title={paused ? '继续播放' : '暂停'}
                    >
                      {paused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>

                {!isDone ? (
                  <button
                    type="button"
                    onClick={() => goToStep(stepIndex + 1)}
                    className="h-8 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                  >
                    <span>{stepIndex === steps.length - 1 ? '完成教程' : '下一步'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={resetSandbox}
                    className="h-8 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium inline-flex items-center gap-1 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>重看</span>
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between text-[10.5px] text-white/45 pt-0.5 border-t border-white/10">
                <span>模拟演示数据 · 不扣减分钟</span>
                <button
                  type="button"
                  onClick={() => {
                    stopNarration();
                    onClose();
                  }}
                  className="hover:text-white/80 transition-colors"
                >
                  退出教程
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* RIGHT: Clickable Top Stepper + REAL Reused VAMX Application */}
        <section className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#F6F8FC] relative">
          {/* Top Clickable Stepper Bar */}
          <header className="h-12 shrink-0 bg-white border-b border-slate-200/80 px-3 sm:px-4 flex items-center justify-between gap-2 z-20">
            <div className="flex items-center gap-1 overflow-x-auto min-w-0 py-1">
              {steps.map((s, idx) => {
                const isCurrent = idx === stepIndex && !isDone;
                const isPassed = idx < stepIndex || isDone;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => goToStep(idx)}
                    className={`relative h-7 px-2.5 rounded-full text-[11.5px] font-medium whitespace-nowrap transition-all overflow-hidden shrink-0 ${
                      isCurrent
                        ? 'bg-[#EEF4FF] text-[#2563EB] ring-1 ring-blue-300/80 font-semibold'
                        : isPassed
                        ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100/80'
                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <span className="relative z-10 inline-flex items-center gap-1">
                      <span className="text-[10px] opacity-75">{idx + 1}</span>
                      <span>{s.shortLabel}</span>
                    </span>
                    {isCurrent && (
                      <span
                        className="absolute bottom-0 left-0 h-[2px] bg-[#2563EB] transition-[width] duration-100"
                        style={{ width: `${stepProgressPct}%` }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!isDone && (
                <button
                  type="button"
                  onClick={() => goToStep(steps.length)}
                  className="h-7 px-2.5 rounded-lg text-[11.5px] font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
                >
                  跳过教程
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  stopNarration();
                  onClose();
                }}
                title="关闭教程"
                className="h-7 w-7 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Real VAMX Product Stage (CSS containing block + portal target keeps fixed drawers/modals strictly inside right pane and above sticky headers!) */}
          <div ref={setStageEl} className="flex-1 min-h-0 flex overflow-hidden relative [transform:translate3d(0,0,0)]">
            {isDone ? (
              <div className="w-full h-full flex items-center justify-center p-6 bg-gradient-to-br from-[#F6F8FC] via-white to-[#EEF4FF]">
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="max-w-lg w-full rounded-2xl bg-white border border-slate-200/80 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.18)] px-8 py-9 text-center space-y-6"
                >
                  <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div className="space-y-2">
                    <h2 className="text-xl font-bold text-slate-900">互动教程已完成</h2>
                    <p className="text-sm text-slate-500 leading-relaxed">
                      你已体验过真实 VAMX 的新建、转写、实时翻译、会议协作、会中提问、AI 纪要与文件管理。本次未创建正式文件，也未启动录音或消耗分钟。
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        stopNarration();
                        onStartRealMeeting();
                      }}
                      className="h-10 px-6 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Plus className="w-4 h-4 shrink-0" />
                      <span>新建一条记录</span>
                    </button>
                    <button
                      type="button"
                      onClick={resetSandbox}
                      className="h-10 px-6 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <RotateCcw className="w-4 h-4 shrink-0" />
                      <span>重新观看教程</span>
                    </button>
                  </div>
                </motion.div>
              </div>
            ) : (
              <>
                {/* REAL VAMX Sidebar */}
                <VamxSidebar
                  embedded
                  tutorialFocus={sidebarTutorialFocus}
                  activeSection={demoActiveSection}
                  meetingSubSection={demoMeetingSub}
                  onSelectSection={(sec) => {
                    setDemoActiveSection(sec);
                  }}
                  onSelectMeetingSub={(sub) => {
                    setDemoActiveSection('ai-notes');
                    setDemoMeetingSub(sub);
                  }}
                  onOpenCreateRoom={() => {
                    setDemoActiveSection('ai-notes');
                    setDemoMeetingSub('detail');
                    goToStep(4);
                  }}
                  onQuickNewRecording={() => {
                    if (activeStepId === 'create') {
                      goToStep(1);
                    } else {
                      setDemoActiveSection('ai-notes');
                      setDemoMeetingSub('detail');
                    }
                  }}
                  onCreateTextNote={() => {
                    setDemoActiveSection('media-assistant');
                  }}
                  onOpenImportModal={() => {
                    setDemoActiveSection('media-assistant');
                  }}
                  onOpenQuickSearch={() => {
                    setDemoActiveSection('media-assistant');
                  }}
                  onSelectConversation={(convId) => {
                    setDemoActiveSection('ai-notes');
                    setDemoMeetingSub('ask');
                    setDemoActiveConvId(convId);
                  }}
                  recentConversations={demoConversations}
                  activeConversationId={demoActiveConvId}
                  mediaCount={demoMediaItems.length}
                  mediaFolders={demoFolders}
                  mediaFolderCounts={mediaFolderCounts}
                  selectedMediaFolderId={demoSelectedFolderId}
                  onSelectMediaFolder={(fid) => {
                    setDemoSelectedFolderId(fid);
                    setDemoActiveSection('media-assistant');
                  }}
                  onAddMediaFolder={(name, meta) => {
                    setDemoFolders((prev) => [
                      ...prev,
                      { id: `demo-f-${Date.now()}`, name, description: meta?.description, icon: meta?.icon },
                    ]);
                  }}
                  activeActorContext="org-a-host"
                  onChangeActorContext={() => {}}
                  currentOrgId="org-a"
                  quota={INITIAL_QUOTA_STATE}
                  billingConfig={DEFAULT_BILLING_CONFIG}
                  collapsed={demoSidebarCollapsed}
                  onToggleCollapse={() => setDemoSidebarCollapsed((c) => !c)}
                  hasActiveRecording={demoNote.recordingState === 'recording'}
                  unreadSharedInvites={unreadSharedInvites}
                  onOpenSharedNote={() => {
                    setDemoActiveSection('ai-notes');
                    setDemoMeetingSub('shared');
                  }}
                  onDismissAllSharedInvites={(ids) => {
                    const next = { ...dismissedSharedIds };
                    ids.forEach((id) => {
                      next[id] = true;
                    });
                    setDismissedSharedIds(next);
                  }}
                />

                {/* REAL Main Content Area */}
                <div className="flex-1 min-w-0 min-h-0 h-full overflow-hidden relative bg-[#F6F8FC]">
                  {/* Supplemental Desktop Meeting-Detection Reminder on Step 1 */}
                  {activeStepId === 'create' && reminderVisible && (
                    <motion.div
                      initial={{ opacity: 0, y: -12 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="absolute top-3 right-3 z-40 w-[300px] rounded-xl bg-white border border-blue-200/90 shadow-[0_12px_32px_rgba(15,23,42,0.12)] p-3 flex items-start gap-2.5"
                    >
                      <span className="w-8 h-8 rounded-lg bg-[#EEF4FF] text-[#2563EB] flex items-center justify-center shrink-0">
                        <Bell className="w-4 h-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900">检测到会议活动（桌面提醒）</div>
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                          点击后进入统一记录页，不会自动开始录音。
                        </p>
                        <div className="flex items-center gap-2 mt-2">
                          <button
                            type="button"
                            onClick={() => goToStep(1)}
                            className="h-6 px-2.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-medium"
                          >
                            打开记录页
                          </button>
                          <button
                            type="button"
                            onClick={() => setReminderVisible(false)}
                            className="text-[11px] text-slate-400 hover:text-slate-600"
                          >
                            忽略
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  {demoActiveSection === 'ai-notes' && demoMeetingSub === 'detail' ? (
                    <MeetingDetailView
                      embedded
                      portalContainer={stageEl}
                      note={demoNote}
                      currentUserName={userName}
                      allNotes={demoNotesList}
                      customers={[]}
                      templates={INITIAL_MEETING_TEMPLATES}
                      mediaFolders={demoFolders}
                      availableMinutes={1500}
                      audioBars={
                        demoNote.recordingState === 'recording'
                          ? [35, 72, 48, 92, 60, 44, 78, 52]
                          : [22, 22, 22, 22, 22, 22, 22, 22]
                      }
                      audioLevel={demoNote.recordingState === 'recording' ? 62 : 0}
                      micPermission="granted"
                      systemAudioActive={demoNote.recordingState === 'recording'}
                      interimText={
                        demoNote.recordingState === 'recording'
                          ? '正在实时识别双语发言内容…（教程模拟流）'
                          : ''
                      }
                      isCurrentRecordingSession={demoNote.recordingState === 'recording'}
                      floatingMode={demoSubtitleFloat ? 'controls' : 'hidden'}
                      showSubtitleFloat={demoSubtitleFloat}
                      linkedRoom={demoRoom}
                      tutorialControl={meetingTutorialControl}
                      sandboxAskHandler={handleSandboxAsk}
                      sandboxGenerateHandler={handleSandboxGenerate}
                      sandboxTranslateHandler={handleSandboxTranslate}
                      onBack={() => {
                        setDemoActiveSection('media-assistant');
                        setDemoMeetingSub('home');
                      }}
                      onUpdateNote={(noteId, updater) => {
                        if (noteId === demoNote.id) setDemoNote(updater);
                        else if (noteId === demoSharedNote.id) setDemoSharedNote(updater);
                      }}
                      onStartRecording={async () => {
                        const segs = buildBaseSegments(userName);
                        setDemoNote((prev) => ({
                          ...prev,
                          recordingState: 'recording',
                          aiStatus: 'transcribing',
                          durationSec: 46,
                          rawTranscript: prev.rawTranscript.length > 0 ? prev.rawTranscript : segs.slice(0, 2),
                        }));
                        if (activeStepId === 'start') {
                          goToStep(2);
                        }
                      }}
                      onPauseRecording={() => {
                        setDemoNote((prev) => ({ ...prev, recordingState: 'paused' }));
                      }}
                      onResumeRecording={() => {
                        setDemoNote((prev) => ({ ...prev, recordingState: 'recording' }));
                      }}
                      onEndRecording={() => {
                        const segs = buildBaseSegments(userName);
                        const ver = buildDemoVersion();
                        setDemoNote((prev) => ({
                          ...prev,
                          recordingState: 'ended',
                          aiStatus: 'minutes-ready',
                          durationSec: Math.max(prev.durationSec, 96),
                          collaborationEnabled: false,
                          rawTranscript: prev.rawTranscript.length > 0 ? prev.rawTranscript : segs,
                          generatedVersions: prev.generatedVersions.length > 0 ? prev.generatedVersions : [ver],
                          activeVersionId: prev.activeVersionId || ver.id,
                          actionItems: prev.actionItems.length > 0 ? prev.actionItems : ver.actionItems || [],
                          mindMap: prev.mindMap || ver.mindMap,
                        }));
                        setDemoRoom((prev) => ({ ...prev, status: '已结束' }));
                        if (activeStepId === 'end' || activeStepId === 'mark-ask') {
                          goToStep(7);
                        }
                      }}
                      onOpenFloating={(mode) => setDemoSubtitleFloat(mode !== 'hidden')}
                      onToggleSubtitleFloat={(open) => setDemoSubtitleFloat(open)}
                      onEnableCollaboration={() => {
                        setDemoNote((prev) => ({
                          ...prev,
                          collaborationEnabled: true,
                          linkedRoomId: demoRoom.id,
                        }));
                        setDemoRoom((prev) => ({ ...prev, status: '直播中' }));
                      }}
                      onUpdateRoom={(_roomId, updater) => setDemoRoom(updater)}
                      onEndCollaboration={() => {
                        setDemoNote((prev) => ({ ...prev, collaborationEnabled: false }));
                        setDemoRoom((prev) => ({ ...prev, status: '已结束' }));
                      }}
                      onCreateCustomTemplate={() => {}}
                      onSyncCrmDraft={() => {}}
                      onDeductMinutes={() => true}
                      onPopoutToGlobalAsk={() => {
                        setDemoActiveSection('ai-notes');
                        setDemoMeetingSub('ask');
                        goToStep(8);
                      }}
                    />
                  ) : demoActiveSection === 'ai-notes' && demoMeetingSub === 'ask' ? (
                    <div className="h-full overflow-y-auto bg-[#F6F8FC]">
                      <GlobalAskVamxView
                        notes={demoNotesList}
                        rooms={[demoRoom]}
                        mediaItems={demoMediaItems}
                        mediaFolders={demoFolders}
                        templates={INITIAL_MEETING_TEMPLATES}
                        customers={[]}
                        conversations={demoConversations}
                        activeConversationId={demoActiveConvId}
                        onSelectConversation={(id) => setDemoActiveConvId(id)}
                        onSaveConversations={(updater) => setDemoConversations(updater)}
                        onOpenNote={() => {
                          setDemoActiveSection('ai-notes');
                          setDemoMeetingSub('detail');
                        }}
                        sandboxAskHandler={handleSandboxAsk}
                      />
                    </div>
                  ) : demoActiveSection === 'ai-notes' && demoMeetingSub === 'shared' ? (
                    <div className="h-full overflow-y-auto bg-[#F6F8FC]">
                      <SharedNotesView
                        notes={demoNotesList}
                        onOpenNote={() => {
                          setDemoActiveSection('ai-notes');
                          setDemoMeetingSub('detail');
                        }}
                        onUpdateNote={(noteId, updater) => {
                          if (noteId === demoNote.id) setDemoNote(updater);
                          else if (noteId === demoSharedNote.id) setDemoSharedNote(updater);
                        }}
                        dismissedInviteNoticeIds={dismissedSharedIds}
                        onDismissInviteNotice={(id) =>
                          setDismissedSharedIds((prev) => ({ ...prev, [id]: true }))
                        }
                        onDismissAllInviteNotices={(ids) => {
                          const next = { ...dismissedSharedIds };
                          ids.forEach((id) => {
                            next[id] = true;
                          });
                          setDismissedSharedIds(next);
                        }}
                      />
                    </div>
                  ) : (
                    <MediaAssistantView
                      embedded
                      folders={demoFolders}
                      items={demoMediaItems}
                      meetingNotes={[demoNote]}
                      templates={INITIAL_MEETING_TEMPLATES}
                      availableMinutes={1500}
                      selectedFolderId={demoSelectedFolderId}
                      onSelectFolderId={(fid) => setDemoSelectedFolderId(fid)}
                      onAddFolder={(name, meta) => {
                        setDemoFolders((prev) => [
                          ...prev,
                          { id: `demo-f-${Date.now()}`, name, description: meta?.description, icon: meta?.icon },
                        ]);
                      }}
                      onUpdateMediaItem={(itemId, patch) => {
                        setDemoMediaItems((prev) =>
                          prev.map((it) => (it.id === itemId ? { ...it, ...patch } : it))
                        );
                      }}
                      onOpenMeetingNote={() => {
                        setDemoActiveSection('ai-notes');
                        setDemoMeetingSub('detail');
                        if (activeStepId === 'create') goToStep(1);
                      }}
                      onAskInVamx={() => {
                        setDemoActiveSection('ai-notes');
                        setDemoMeetingSub('ask');
                        goToStep(8);
                      }}
                      onStartAiRecordingInFolder={() => {
                        setDemoActiveSection('ai-notes');
                        setDemoMeetingSub('detail');
                        goToStep(1);
                      }}
                      onTranscribeImport={(params) => {
                        setDemoMediaItems((prev) => [
                          {
                            id: `demo-imp-${Date.now()}`,
                            folderId: params.folderId === 'folder-all' ? 'folder-product' : params.folderId,
                            fileName: params.fileName,
                            title: params.fileName.replace(/\.[^.]+$/, ''),
                            fileExt: params.sourceType === 'link' ? 'LINK' : 'MP3',
                            durationSec: params.durationSec || 600,
                            billedMinutes: 0,
                            sourceType: params.sourceType,
                            sourceUrl: params.sourceUrl,
                            status: '成功',
                            createdAt: '刚刚',
                            transcriptExcerpt: '（教程模拟导入，未产生真实转录或分钟扣减）',
                            fullTranscript: '（教程模拟导入内容）',
                          },
                          ...prev,
                        ]);
                        return { ok: true };
                      }}
                      onGoToPricing={() => {}}
                    />
                  )}

                  {/* Quick floating view switch on the final Files step to help explore Ask VAMX & Shared */}
                  {activeStepId === 'files' && (
                    <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 p-1 rounded-full bg-white/95 backdrop-blur-md border border-slate-200 shadow-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setDemoActiveSection('media-assistant');
                          setDemoMeetingSub('home');
                        }}
                        className={`h-7 px-3 rounded-full text-xs font-medium transition-colors ${
                          demoActiveSection === 'media-assistant'
                            ? 'bg-[#2563EB] text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        全部文件
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDemoActiveSection('ai-notes');
                          setDemoMeetingSub('ask');
                        }}
                        className={`h-7 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1 transition-colors ${
                          demoActiveSection === 'ai-notes' && demoMeetingSub === 'ask'
                            ? 'bg-[#2563EB] text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        跨文件 Ask VAMX
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDemoActiveSection('ai-notes');
                          setDemoMeetingSub('shared');
                        }}
                        className={`h-7 px-3 rounded-full text-xs font-medium transition-colors ${
                          demoActiveSection === 'ai-notes' && demoMeetingSub === 'shared'
                            ? 'bg-[#2563EB] text-white'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        与我共享
                      </button>
                    </div>
                  )}

                  {/* Suppress unused state warning when overlay toggled via tutorial */}
                  {demoSubtitleOverlay ? null : null}
                </div>
              </>
            )}
          </div>
        </section>
      </motion.div>
    </div>
  );
};
