import {
  AppIntegrationItem,
  CalendarEventItem,
  CustomerKnowledgeRecord,
  GlobalAskConversation,
  HardwareDeviceRecord,
  MeetingConflictRecord,
  MeetingNoteRecord,
  MeetingTemplateItem,
} from '../types/meetingNotes';

export const IN_MEETING_QUICK_COMMANDS: Array<{
  id: string;
  label: string;
  prompt: string;
  short?: boolean;
}> = [
  { id: 'just-said', label: '刚才讲了什么', prompt: '请总结最近 3 到 5 分钟会议里刚讨论的核心内容。', short: true },
  { id: 'missed', label: '我错过了什么', prompt: '我刚离开一会儿，请汇总我错过的关键讨论重点和最新结论。' },
  { id: 'current-focus', label: '当前讨论重点', prompt: '目前会议正在聚焦哪些主要议题？' },
  { id: 'suggest-question', label: '建议我提问', prompt: '结合当前讨论内容，建议我接下来提出 3 个最有价值的问题。', short: true },
  { id: 'help-answer', label: '帮我回答', prompt: '结合当前会议上下文和历史资料，帮我组织一段专业得体的回答建议。', short: true },
  { id: 'extract-actions', label: '提取待办', prompt: '提取当前会议里所有明确的待办事项、负责人和截止时间；未明确请填「待确认」。', short: true },
  { id: 'customer-needs', label: '提取客户需求', prompt: '整理客户明确提出的产品、硬件、安全或定制化需求。' },
  { id: 'key-numbers', label: '提取关键数字', prompt: '提取会议中提到的所有报价、数量、时间节点、占比或技术指标。' },
  { id: 'translate-last', label: '翻译刚才内容', prompt: '将最近几段会议发言精准翻译为目标语言并保持术语准确。' },
  { id: 'search-history', label: '查找历史会议', prompt: '检索历史会议中与当前讨论最相关的结论、承诺或背景资料。' },
  { id: 'summary-conflicts', label: '总结分歧', prompt: '梳理当前尚未达成一致的观点分歧和待确认问题。' },
  { id: 'mini-summary', label: '生成会议小结', prompt: '汇总截至目前已经取得的会议阶段性成果与结论。' },
];

export const GLOBAL_ASK_QUICK_COMMANDS: Array<{ id: string; label: string; prompt: string }> = [
  { id: 'recent-todos', label: '汇总待跟进事项', prompt: '请跨全部文件汇总所有未完成的待跟进事项，并标注来源会议、负责人和截止时间。' },
  { id: 'risk-compare', label: '对比交付风险', prompt: '请对比东京/新加坡渠道合作与东南亚二期自动化设备项目的交付风险与关键差异。' },
  { id: 'comment-insights', label: '总结评论诉求', prompt: '整理 YouTube 用户评论中最常提到的 5 个功能诉求与产品优先级建议。' },
  { id: 'weekly-summary', label: '生成本周工作总结', prompt: '基于近期全部会议记录，生成结构清晰的本周工作总结与下周重点。' },
  { id: 'generate-prd', label: '生成产品需求清单', prompt: '根据 2027 Q1 AI 产品路线图评审会，整理一份简洁的 PRD 核心需求清单。' },
  { id: 'follow-up-email', label: '撰写客户跟进邮件', prompt: '根据东京与新加坡渠道合作条款复盘会，起草一封专业得体的客户跟进邮件。' },
];

export const TEMPLATE_CATEGORIES: Array<MeetingTemplateItem['category']> = [
  '通用会议',
  '销售拜访',
  '客户需求',
  '产品评审',
  '商务谈判',
  '项目进度',
  '技术会议',
  '培训学习',
  '自定义',
];

export const INITIAL_MEETING_TEMPLATES: MeetingTemplateItem[] = [
  {
    id: 'tpl-general',
    name: '通用纪要',
    category: '通用会议',
    description: '自动提炼会议目标、核心结论、关键决策与待办事项。',
    promptInstruction: '提炼会议目标、讨论要点、关键结论、决策项、风险及行动事项，严格保留数字、日期及原文引用，未明确负责人标记待确认。',
    isRecommended: true,
  },
  {
    id: 'tpl-enhanced-granola',
    name: 'AI 增强笔记',
    category: '通用会议',
    description: '以你的笔记和重点标记为主线，自动结合转写补全细节。',
    promptInstruction: '优先围绕用户手写笔记和主动标记的重点展开补全，结合转写补充关键上下文、数字与引用时间戳，不覆盖人工笔记。',
    isRecommended: true,
  },
  {
    id: 'tpl-product-review',
    name: '产品评审',
    category: '产品评审',
    description: '整理需求范围、优先级、技术可行性与验收节点。',
    promptInstruction: '重点提取产品目标、P0/P1/P2优先级、待验证技术项、验收指标和阻塞风险。',
    isRecommended: true,
  },
  {
    id: 'tpl-customer-needs',
    name: '客户需求跟进',
    category: '客户需求',
    description: '梳理客户痛点、核心诉求、合作意向与下一步动作。',
    promptInstruction: '区分已确认需求、客户意向与潜在风险，整理结构化客户需求与跟进计划。',
    isRecommended: true,
  },
  {
    id: 'tpl-sales-visit',
    name: '销售拜访复盘',
    category: '销售拜访',
    description: '提炼客户顾虑、预算线索、决策人与推进计划。',
    promptInstruction: '梳理客户关键异议、采购预算线索、决策人与推进节点，区分意向与正式承诺。',
  },
  {
    id: 'tpl-negotiation',
    name: '商务谈判与报价',
    category: '商务谈判',
    description: '对比报价条款、折扣条件、交付周期与分歧点。',
    promptInstruction: '提取所有报价金额、数量、条款变更及双方边界，突出待定分歧与时间节点。',
  },
  {
    id: 'tpl-project-sync',
    name: '项目周会',
    category: '项目进度',
    description: '按进展、风险依赖与下周计划整理例会内容。',
    promptInstruction: '结构化梳理已完成事项、延期风险、跨团队依赖和下阶段可执行待办。',
  },
  {
    id: 'tpl-tech-review',
    name: '技术方案评审',
    category: '技术会议',
    description: '记录架构选型、性能指标、安全要求与验证任务。',
    promptInstruction: '提取技术选型结论、性能SLA指标、安全合规要求与待开展的技术验证任务。',
  },
  {
    id: 'tpl-training',
    name: '培训与学习笔记',
    category: '培训学习',
    description: '整理核心知识点、操作步骤、答疑与术语解释。',
    promptInstruction: '按章节整理知识要点、操作步骤、高频问题与术语解释，便于查阅复用。',
  },
];

export const INITIAL_MEETING_NOTES: MeetingNoteRecord[] = [
  // === 1. Active / In-Meeting Record (pinned at top of 全部文件) ===
  {
    id: 'note-live-cs-weekly',
    title: '2027 华南区客户成功周会',
    titleManuallyEdited: true,
    createdAt: '2026-12-28 01:02',
    updatedAt: new Date('2026-12-28T01:12:00').getTime(),
    dateLabel: '2026年12月28日',
    timeLabel: '01:02',
    durationSec: 754,
    billedMinutes: 13,
    source: 'pc-meeting',
    sourceLang: 'zh',
    targetLang: 'en',
    enableLiveTranslation: true,
    translationMode: 'fixed',
    targetLangs: ['en'],
    audioSourceMode: 'mic+system',
    micDeviceName: 'MacBook Pro 内置麦克风',
    saveAudioEnabled: true,
    recordingState: 'recording',
    aiStatus: 'transcribing',
    collaborationEnabled: true,
    linkedRoomId: 'room-v2-apac-launch',
    folderId: 'folder-business',
    tags: ['进行中', '客户成功', '中译英'],
    starred: false,
    inTrash: false,
    manualNotes: `# 本周续费与实施跟进
- 广州三家重点制造客户已进入上线第 2 周，现场操作员更偏好扫码直连看英文字幕
- 深圳试点客户反馈希望会后默认直达「AI 纪要」并支持一键导出 Markdown`,
    rawTranscript: [
      {
        id: 'seg-live-1',
        speaker: '陈思（客户成功负责人）',
        speakerSource: 'my-mic',
        speakerConfirmed: true,
        timeLabel: '01:02',
        timestampSec: 18,
        lang: 'zh',
        sourceText: '大家先同步一下华南区本周重点客户的上线进展和续费风险。',
        translatedText: 'Let us first sync on the rollout progress and renewal risks for key South China accounts this week.',
        translations: {
          en: 'Let us first sync on the rollout progress and renewal risks for key South China accounts this week.',
        },
      },
      {
        id: 'seg-live-2',
        speaker: '周杰（实施顾问）',
        speakerSource: 'system-audio',
        speakerConfirmed: true,
        timeLabel: '01:06',
        timestampSec: 265,
        lang: 'zh',
        sourceText: '广州两家工厂现场反馈浏览器扫码即看英文字幕非常方便，但希望会后详情页能把思维导图放到一级标签。',
        translatedText: 'Two Guangzhou factories reported that scanning a QR code to view live English captions is very convenient, and asked to surface the mind map as a top-level tab post-meeting.',
        translations: {
          en: 'Two Guangzhou factories reported that scanning a QR code to view live English captions is very convenient, and asked to surface the mind map as a top-level tab post-meeting.',
        },
        isHighlight: true,
      },
      {
        id: 'seg-live-3',
        speaker: '陈思（客户成功负责人）',
        speakerSource: 'my-mic',
        speakerConfirmed: true,
        timeLabel: '01:11',
        timestampSec: 540,
        lang: 'zh',
        sourceText: '这个需求已经上线了，会后你直接发一份最新使用指南给客户对接人确认。',
        translatedText: 'That feature is already live. Please send the updated user guide to the customer contact right after this call.',
        translations: {
          en: 'That feature is already live. Please send the updated user guide to the customer contact right after this call.',
        },
      },
      {
        id: 'seg-live-4',
        speaker: '王磊 · 深圳工厂主管（听众发言）',
        speakerSource: 'system-audio',
        speakerConfirmed: true,
        timeLabel: '01:12',
        timestampSec: 615,
        lang: 'zh',
        sourceText: '我是现场听众，刚申请上麦想确认一下：会议结束后我们还能在手机浏览器里查看双语纪要和思维导图吗？',
        translatedText: 'Speaking as an attendee: after the meeting ends, can we still view the bilingual summary and mind map in our mobile browser?',
        translations: {
          en: 'Speaking as an attendee: after the meeting ends, can we still view the bilingual summary and mind map in our mobile browser?',
        },
      },
      {
        id: 'seg-live-5',
        speaker: '佐藤美咲 · 东京听众（听众发言）',
        speakerSource: 'system-audio',
        speakerConfirmed: true,
        timeLabel: '01:14',
        timestampSec: 702,
        lang: 'ja',
        sourceText: '東京から質問です。会議後の詳細ページで「原文のみ」と「日本語訳のみ」をワンクリックで切り替えられますか？',
        translatedText: 'Question from Tokyo: on the post-meeting detail page, can we switch between Original Only and Japanese Only in one click?',
        translations: {
          zh: '东京听众提问：在会后详情页里，可以一键切换「仅原文」和「仅日文译文」吗？',
          en: 'Question from Tokyo: on the post-meeting detail page, can we switch between Original Only and Japanese Only in one click?',
          ja: '東京から質問です。会議後の詳細ページで「原文のみ」と「日本語訳のみ」をワンクリックで切り替えられますか？',
        },
        isHighlight: true,
      },
    ],
    highlights: [
      {
        id: 'hl-live-1',
        timestampSec: 265,
        timeLabel: '01:06',
        segmentId: 'seg-live-2',
        quote: '希望会后详情页能把思维导图放到一级标签',
        note: '客户强烈正向需求，会后同步最新版使用指南。',
        createdAt: '01:07',
      },
    ],
    askHistory: [],
    generatedVersions: [],
    actionItems: [
      {
        id: 'act-live-1',
        task: '会后向广州客户发送新版会后详情页与思维导图操作指南',
        owner: '周杰',
        deadline: '2026-12-29',
        status: '待处理',
        sourceTimestamp: '01:11',
      },
    ],
    sharedMembers: [],
  },

  // === 2. Ended & Shared Meeting Note (Product Roadmap Review) ===
  {
    id: 'note-v2-roadmap',
    title: '2027 Q1 AI 产品路线图与多语引擎评审会',
    titleManuallyEdited: true,
    createdAt: '2026-12-27 16:40',
    updatedAt: new Date('2026-12-27T17:32:00').getTime(),
    dateLabel: '2026年12月27日',
    timeLabel: '16:40',
    durationSec: 3138,
    billedMinutes: 53,
    source: 'pc-meeting',
    sourceLang: 'zh',
    targetLang: 'en',
    enableLiveTranslation: true,
    translationMode: 'bilingual',
    bilingualPair: ['zh', 'en'],
    targetLangs: ['en'],
    audioSourceMode: 'mic+system',
    micDeviceName: 'MacBook Pro 内置麦克风',
    saveAudioEnabled: true,
    recordingState: 'ended',
    aiStatus: 'minutes-ready',
    isDraft: false,
    folderId: 'folder-product',
    tags: ['产品评审', 'Q1路线图', '已共享'],
    starred: true,
    inTrash: false,
    sharedWithMe: true,
    sharedOwner: '张明（产品负责人）',
    manualNotes: `# 核心共识
- 取消独立首页，默认进入「全部文件」，仅保留 4 个核心导航入口
- 会中与会后状态彻底解耦：已结束记录不可续录，直达 AI 纪要与思维导图
- 亚秒级中英日越流式字幕延迟目标压至 900ms 以内

## 风险关注
- Android 弱网重连偶发重复拉取字幕，需在 1 月 10 日前通过游标方案修复`,
    rawTranscript: [
      {
        id: 'seg-rm-1',
        speaker: '张明（产品负责人）',
        speakerConfirmed: true,
        timeLabel: '16:42',
        timestampSec: 120,
        lang: 'zh',
        sourceText: '2027 年一季度的核心目标是把工作台信息架构收束到四个入口：新建记录、Ask VAMX、全部文件和与我共享，取消重复的独立首页。',
        translatedText: 'Our Q1 2027 goal is to streamline the workspace to four core entries: New Record, Ask VAMX, All Files, and Shared with Me—removing the redundant standalone home page.',
        translations: {
          en: 'Our Q1 2027 goal is to streamline the workspace to four core entries: New Record, Ask VAMX, All Files, and Shared with Me—removing the redundant standalone home page.',
        },
        isHighlight: true,
      },
      {
        id: 'seg-rm-2',
        speaker: '林岚（设计总监）',
        speakerConfirmed: true,
        timeLabel: '16:54',
        timestampSec: 840,
        lang: 'zh',
        sourceText: '会后详情页一定要去掉录音、暂停、麦克风和实时字幕按钮，默认打开「AI 纪要」，并把「思维导图」和「重点标记」都放到顶层标签。',
        translatedText: 'Post-meeting detail pages must remove recording, pause, mic, and live caption controls, open directly on AI Summary, and promote Mind Map and Highlights to top-level tabs.',
        translations: {
          en: 'Post-meeting detail pages must remove recording, pause, mic, and live caption controls, open directly on AI Summary, and promote Mind Map and Highlights to top-level tabs.',
        },
        isHighlight: true,
      },
      {
        id: 'seg-rm-3',
        speaker: '陈远（音视频架构师）',
        speakerConfirmed: true,
        timeLabel: '17:08',
        timestampSec: 1680,
        lang: 'zh',
        sourceText: '流式字幕引擎采用动态 VAD 加锁定前缀渲染后，中英日越四语 P95 延迟预计可以从 1.4 秒降到 880 毫秒；Android 弱网重连改用游标增量拉取，1 月 10 日前上线。',
        translatedText: 'With dynamic VAD and locked-prefix rendering, P95 latency across ZH/EN/JA/VI drops from 1.4s to 880ms; Android weak-network cursor sync will ship by January 10.',
        translations: {
          en: 'With dynamic VAD and locked-prefix rendering, P95 latency across ZH/EN/JA/VI drops from 1.4s to 880ms; Android weak-network cursor sync will ship by January 10.',
        },
        isHighlight: true,
      },
      {
        id: 'seg-rm-4',
        speaker: '王琳（测试负责人）',
        speakerConfirmed: true,
        timeLabel: '17:24',
        timestampSec: 2640,
        lang: 'zh',
        sourceText: '我这边会把 10,000+ 行业模板切换、仅原文/仅译文/双语对照切换以及重新翻译全量回归一遍，确保 1 月 18 日灰度发布。',
        translatedText: 'QA will run full regression across the 10,000+ industry templates, Original/Translated/Bilingual view switches, and batch re-translation ahead of the Jan 18 canary rollout.',
        translations: {
          en: 'QA will run full regression across the 10,000+ industry templates, Original/Translated/Bilingual view switches, and batch re-translation ahead of the Jan 18 canary rollout.',
        },
      },
    ],
    highlights: [
      {
        id: 'hl-rm-1',
        timestampSec: 120,
        timeLabel: '16:42',
        segmentId: 'seg-rm-1',
        quote: '工作台信息架构收束到四个入口：新建记录、Ask VAMX、全部文件和与我共享',
        note: 'P0 信息架构拍板',
        createdAt: '16:43',
      },
      {
        id: 'hl-rm-2',
        timestampSec: 840,
        timeLabel: '16:54',
        segmentId: 'seg-rm-2',
        quote: '会后详情页默认打开 AI 纪要，思维导图与重点标记提升为顶层标签',
        note: '会后体验改版核心验收项',
        createdAt: '16:55',
      },
      {
        id: 'hl-rm-3',
        timestampSec: 1680,
        timeLabel: '17:08',
        segmentId: 'seg-rm-3',
        quote: '四语 P95 延迟从 1.4 秒降到 880 毫秒',
        note: '关键性能 KPI',
        createdAt: '17:09',
      },
    ],
    askHistory: [],
    activeVersionId: 'ver-rm-1',
    generatedVersions: [
      {
        id: 'ver-rm-1',
        templateId: 'tpl-product-review',
        templateName: '产品需求评审模板',
        createdAt: '2026-12-27 17:35',
        kind: 'minutes',
        summary:
          '本次评审敲定了 2027 Q1 四大核心产品方向：导航精简为 4 个核心入口、会中/会后详情页彻底分离、四语流式字幕 P95 延迟降至 880ms、Android 弱网游标重连修复，并明确 1 月 18 日灰度发布。',
        goal: '对齐 2027 Q1 信息架构精简、多语引擎性能目标与发版时间表。',
        topics: ['四入口导航收敛', '会中与会后状态分离', '流式多语延迟优化', '1月18日灰度回归计划'],
        viewpoints: [
          '张明：取消独立首页可降低新用户理解成本，进行中记录置顶即可实现快速返回。',
          '林岚：会后页面应围绕「阅读与复盘」组织，一级标签直达纪要、转写与导图。',
          '陈远：动态 VAD 与游标增量拉取可同时解决延迟与弱网重复字幕问题。',
        ],
        keyConclusions: [
          { text: '左侧导航仅保留新建记录、Ask VAMX、全部文件、与我共享', timestamp: '16:42' },
          { text: '四语流式字幕 P95 延迟目标 ≤ 880ms', timestamp: '17:08' },
          { text: '灰度发布窗口锁定为 2027 年 1 月 18 日', timestamp: '17:24' },
        ],
        confirmedDecisions: [
          '已结束记录严禁继续录音，需新录必须新建记录',
          '保留 10,000+ 行业模板、自定义模板与多语言切换全部能力',
          '重新生成纪要 / 导图 / 翻译 / 转写按钮各自归位到对应栏目',
        ],
        pendingQuestions: ['日语敬语模式是否作为默认预设向企业版全量开放'],
        risks: ['Android 弱网切换时字幕重复拉取需在 1 月 10 日前完成压测验收'],
        contentMarkdown: `## 一、核心目标
对齐 2027 Q1 VAMX 工作台信息架构精简、会中/会后详情页解耦及多语流式引擎性能优化方案。

## 二、P0 / P1 需求范围
- **P0｜四入口导航收敛**：取消独立首页，默认进入「全部文件」，进行中记录置顶一键返回。
- **P0｜会中/会后分离**：已结束记录移除录音、麦克风、实时字幕与协作控制，仅保留历史成员查看、分享与导出。
- **P0｜五标签平铺结构**：AI 纪要（默认）、转写与翻译、我的笔记、重点标记、思维导图。
- **P1｜多语性能升级**：中/英/日/越 P95 字幕延迟由 1.4s 压至 880ms，Android 改用游标增量拉取。

## 三、关键里程碑
- **2027-01-05**：完成前端五标签改版与空状态细实线规范验收
- **2027-01-10**：Android 弱网游标重连方案提测
- **2027-01-18**：全量回归通过后启动灰度发布`,
      },
    ],
    actionItems: [
      { id: 'act-rm-1', task: '完成工作台四入口导航与全部文件置顶逻辑上线', owner: '张明', deadline: '2027-01-03', status: '已完成', sourceTimestamp: '16:42' },
      { id: 'act-rm-2', task: '交付会后五标签与细实线空状态设计验收', owner: '林岚', deadline: '2027-01-05', status: '进行中', sourceTimestamp: '16:54' },
      { id: 'act-rm-3', task: '上线动态 VAD + 锁定前缀渲染优化（目标 ≤880ms）', owner: '陈远', deadline: '2027-01-08', status: '进行中', sourceTimestamp: '17:08' },
      { id: 'act-rm-4', task: '修复 Android 弱网重连重复拉取字幕问题', owner: '陈远', deadline: '2027-01-10', status: '待处理', sourceTimestamp: '17:08' },
      { id: 'act-rm-5', task: '完成行业模板与多语视图切换全量回归测试', owner: '王琳', deadline: '2027-01-15', status: '待处理', sourceTimestamp: '17:24' },
      { id: 'act-rm-6', task: '输出 1 月 18 日灰度发布公告与迁移说明', owner: '张明', deadline: '2027-01-17', status: '待处理', sourceTimestamp: '17:24' },
    ],
    mindMap: {
      id: 'mm-rm-root',
      label: '2027 Q1 AI 产品路线图',
      children: [
        {
          id: 'mm-rm-1',
          label: '导航精简',
          children: [
            { id: 'mm-rm-1a', label: '取消独立首页，默认全部文件' },
            { id: 'mm-rm-1b', label: '保留 4 大核心入口' },
            { id: 'mm-rm-1c', label: '进行中记录置顶快速返回' },
          ],
        },
        {
          id: 'mm-rm-2',
          label: '会后详情页重构',
          children: [
            { id: 'mm-rm-2a', label: '移除录音/字幕/协作操作' },
            { id: 'mm-rm-2b', label: '五标签平铺：纪要/转写/笔记/重点/导图' },
            { id: 'mm-rm-2c', label: '重新生成操作归位对应栏目' },
          ],
        },
        {
          id: 'mm-rm-3',
          label: '多语引擎性能',
          children: [
            { id: 'mm-rm-3a', label: '中英日越 P95 延迟 ≤ 880ms' },
            { id: 'mm-rm-3b', label: '锁定前缀防字幕跳动' },
            { id: 'mm-rm-3c', label: 'Android 游标重连修复' },
          ],
        },
        {
          id: 'mm-rm-4',
          label: '发布里程碑',
          children: [
            { id: 'mm-rm-4a', label: '1/10 弱网重连提测' },
            { id: 'mm-rm-4b', label: '1/15 全量回归完成' },
            { id: 'mm-rm-4c', label: '1/18 启动灰度发布' },
          ],
        },
      ],
    },
    sharedMembers: [
      { id: 'sm-1', name: '林岚', email: 'linlan@vamx.ai', permission: 'edit', addedAt: '2026-12-27 17:40' },
      { id: 'sm-2', name: '陈远', email: 'chenyuan@vamx.ai', permission: 'view', addedAt: '2026-12-27 17:40' },
    ],
  },

  // === 3. Ended Multilingual Negotiation (ZH/JA/EN) ===
  {
    id: 'note-v2-tokyo-sg',
    title: '东京 & 新加坡渠道合作条款复盘会',
    titleManuallyEdited: true,
    createdAt: '2026-12-26 15:00',
    updatedAt: new Date('2026-12-26T16:08:00').getTime(),
    dateLabel: '2026年12月26日',
    timeLabel: '15:00',
    durationSec: 4080,
    billedMinutes: 68,
    source: 'pc-meeting',
    sourceLang: 'auto',
    targetLang: 'zh',
    enableLiveTranslation: true,
    translationMode: 'multilingual',
    multiInputLangs: ['zh', 'ja', 'en'],
    targetLangs: ['zh', 'en', 'ja'],
    audioSourceMode: 'mic+system',
    micDeviceName: 'USB 桌面会议麦',
    saveAudioEnabled: true,
    recordingState: 'ended',
    aiStatus: 'minutes-ready',
    isDraft: false,
    folderId: 'folder-business',
    tags: ['商务谈判', '中日英混说', '渠道条款'],
    starred: true,
    inTrash: false,
    manualNotes: `# 报价与条款要点
- 东京代理商首年保底 200 席位，阶梯折扣 18%，需支持日语敬语纪要模板
- 新加坡渠道提出本地数据驻留（ap-southeast-1）与 99.95% SLA
- 双方待确认：年度续费返点是按 8% 还是 10% 执行`,
    rawTranscript: [
      {
        id: 'seg-ts-1',
        speaker: '佐藤健司（东京渠道代表）',
        speakerConfirmed: true,
        timeLabel: '15:04',
        timestampSec: 240,
        lang: 'ja',
        sourceText: '初年度の最低コミットは200シートを想定しております。敬語モードの議事録テンプレートを標準搭載できるかご確認ください。',
        translatedText: '首年我们预计保底采购 200 个席位，请确认能否标配日语敬语模式的会议纪要模板。',
        translations: {
          zh: '首年我们预计保底采购 200 个席位，请确认能否标配日语敬语模式的会议纪要模板。',
          en: 'We expect a first-year minimum commitment of 200 seats. Please confirm whether honorific Japanese meeting templates can be bundled as standard.',
          ja: '初年度の最低コミットは200シートを想定しております。敬語モードの議事録テンプレートを標準搭載できるかご確認ください。',
        },
        isHighlight: true,
      },
      {
        id: 'seg-ts-2',
        speaker: 'Elena Tan（新加坡总监）',
        speakerConfirmed: true,
        timeLabel: '15:22',
        timestampSec: 1320,
        lang: 'en',
        sourceText: 'For enterprise banking clients in Singapore, ap-southeast-1 data residency and a 99.95% uptime SLA are mandatory before signing.',
        translatedText: '针对新加坡银行类企业客户，签约前必须满足新加坡节点（ap-southeast-1）数据驻留与 99.95% 可用性 SLA。',
        translations: {
          zh: '针对新加坡银行类企业客户，签约前必须满足新加坡节点（ap-southeast-1）数据驻留与 99.95% 可用性 SLA。',
          en: 'For enterprise banking clients in Singapore, ap-southeast-1 data residency and a 99.95% uptime SLA are mandatory before signing.',
          ja: 'シンガポールの銀行向けエンタープライズ顧客では、契約前にシンガポールリージョン（ap-southeast-1）のデータレジデンシーと99.95%のSLAが必須となります。',
        },
        isHighlight: true,
      },
      {
        id: 'seg-ts-3',
        speaker: '周敏（商务副总裁）',
        speakerConfirmed: true,
        timeLabel: '15:46',
        timestampSec: 2760,
        lang: 'zh',
        sourceText: '首年 200 席位我们可以给到 18% 阶梯折扣，新加坡数据驻留方案下周三由法务和架构联合输出确认函；年度续费返点目前内部区间在 8% 到 10%，需周五终审。',
        translatedText: 'We can offer an 18% tiered discount for 200 seats in Year 1. Legal and Architecture will deliver the Singapore residency confirmation next Wednesday; annual renewal rebate (8%–10%) awaits final sign-off Friday.',
        translations: {
          zh: '首年 200 席位我们可以给到 18% 阶梯折扣，新加坡数据驻留方案下周三由法务和架构联合输出确认函；年度续费返点目前内部区间在 8% 到 10%，需周五终审。',
          en: 'We can offer an 18% tiered discount for 200 seats in Year 1. Legal and Architecture will deliver the Singapore residency confirmation next Wednesday; annual renewal rebate (8%–10%) awaits final sign-off Friday.',
          ja: '初年度200シートに対して18%の段階割引を提示可能です。シンガポールのデータレジデンシー確認書は来週水曜日に法務とアーキテクチャから共同提出し、年間更新リベート（8%〜10%）は金曜日に最終承認となります。',
        },
        isHighlight: true,
      },
    ],
    highlights: [
      { id: 'hl-ts-1', timestampSec: 240, timeLabel: '15:04', quote: '东京首年保底 200 席位，要求标配日语敬语模板', note: '商业承诺前提', createdAt: '15:05' },
      { id: 'hl-ts-2', timestampSec: 1320, timeLabel: '15:22', quote: '新加坡要求 ap-southeast-1 数据驻留 + 99.95% SLA', note: '签约红线条款', createdAt: '15:23' },
      { id: 'hl-ts-3', timestampSec: 2760, timeLabel: '15:46', quote: '给出 18% 阶梯折扣；续费返点 8%~10% 待周五终审', note: '报价边界', createdAt: '15:47' },
    ],
    askHistory: [],
    activeVersionId: 'ver-ts-1',
    generatedVersions: [
      {
        id: 'ver-ts-1',
        templateId: 'tpl-negotiation',
        templateName: '商务谈判与报价对比模板',
        createdAt: '2026-12-26 16:12',
        kind: 'minutes',
        summary:
          '本次中日英三语复盘明确了东京首年 200 席位（18% 阶梯折扣）与新加坡金融合规红线（ap-southeast-1 数据驻留 + 99.95% SLA），年度续费返点（8% vs 10%）待本周五终审。',
        goal: '对齐东京与新加坡两地代理商首年商务条款、合规要求与返点边界。',
        topics: ['东京 200 席位与敬语模板', '新加坡数据驻留与 SLA', '阶梯折扣与续费返点'],
        confirmedDecisions: ['首年 200 席位执行 18% 阶梯折扣', '下周三输出新加坡节点合规确认函'],
        pendingQuestions: ['年度续费返点最终按 8% 还是 10% 执行'],
        risks: ['若无法按时出具 ap-southeast-1 合规证明，新加坡银行客户签约将顺延至少 3 周'],
        contentMarkdown: `## 一、报价与条款对照
| 区域 | 首年保底规模 | 折扣 / 返点 | 核心合规或产品前提 | 当前状态 |
|---|---|---|---|---|
| 东京代理 | 200 席位 | 阶梯折扣 18% | 标配日语敬语纪要模板 | 双方已口头对齐 |
| 新加坡渠道 | 待定（银行客群） | 续费返点 8%–10% | ap-southeast-1 数据驻留 + 99.95% SLA | 待合规函与终审 |

## 二、分歧与风险项
- 年度续费返点区间（8% vs 10%）尚未最终拍板，需周敏协调财务周五前定案。
- 新加坡金融合规证明文件是签约前置阻断项。`,
      },
    ],
    actionItems: [
      { id: 'act-ts-1', task: '联合法务与架构出具新加坡节点数据驻留与 99.95% SLA 确认函', owner: '周敏', deadline: '2027-01-01', status: '进行中', sourceTimestamp: '15:46' },
      { id: 'act-ts-2', task: '敲定年度续费返点最终比例（8% 或 10%）', owner: '周敏', deadline: '2027-01-02', status: '待处理', sourceTimestamp: '15:46' },
      { id: 'act-ts-3', task: '确认日语敬语纪要模板纳入东京代理标准交付包', owner: '张明', deadline: '2027-01-04', status: '待处理', sourceTimestamp: '15:04' },
    ],
    mindMap: {
      id: 'mm-ts-root',
      label: '东京 & 新加坡渠道合作复盘',
      children: [
        { id: 'mm-ts-1', label: '东京代理', children: [{ id: 'mm-ts-1a', label: '首年保底 200 席位' }, { id: 'mm-ts-1b', label: '18% 阶梯折扣' }, { id: 'mm-ts-1c', label: '标配日语敬语模板' }] },
        { id: 'mm-ts-2', label: '新加坡渠道', children: [{ id: 'mm-ts-2a', label: 'ap-southeast-1 数据驻留' }, { id: 'mm-ts-2b', label: '99.95% 可用性 SLA' }] },
        { id: 'mm-ts-3', label: '待决事项', children: [{ id: 'mm-ts-3a', label: '续费返点 8% vs 10%' }, { id: 'mm-ts-3b', label: '1/1 出具合规确认函' }] },
      ],
    },
    sharedMembers: [],
  },

  // === 4. Ended Hardware Recording (Southeast Asia Factory Phase 2) ===
  {
    id: 'note-v2-sea-factory',
    title: '东南亚工厂二期自动化设备验收会议',
    titleManuallyEdited: true,
    createdAt: '2026-12-25 10:30',
    updatedAt: new Date('2026-12-25T11:11:00').getTime(),
    dateLabel: '2026年12月25日',
    timeLabel: '10:30',
    durationSec: 2465,
    billedMinutes: 42,
    source: 'hardware-card',
    sourceLang: 'auto',
    targetLang: 'zh',
    enableLiveTranslation: true,
    translationMode: 'bilingual',
    bilingualPair: ['zh', 'vi'],
    targetLangs: ['zh', 'vi'],
    audioSourceMode: 'hardware',
    micDeviceName: 'VAMX 录音卡 S1',
    saveAudioEnabled: true,
    recordingState: 'ended',
    aiStatus: 'minutes-ready',
    isDraft: false,
    folderId: 'folder-business',
    tags: ['硬件录音', '中越双语', '设备验收'],
    starred: false,
    inTrash: false,
    manualNotes: `# 海防仓二期验收结论
- 首批 18 台机械臂中 16 台一次通过，2 台视觉定位传感器待重新校准
- 要求越方周五 17:00 前补齐通电 72 小时温升记录`,
    rawTranscript: [
      {
        id: 'seg-sea-1',
        speaker: '林岚（项目经理）',
        speakerConfirmed: true,
        timeLabel: '10:34',
        timestampSec: 240,
        lang: 'zh',
        sourceText: '首批 18 台自动化设备已经到仓，目前 16 台通过空载和满载联调，剩余 2 台在视觉定位环节出现轻微偏差。',
        translatedText: 'Lô đầu gồm 18 thiết bị tự động hóa đã về kho; hiện 16 máy đạt kiểm thử không tải và đầy tải, 2 máy còn lại có sai lệch nhẹ ở khâu định vị hình ảnh.',
        translations: {
          zh: '首批 18 台自动化设备已经到仓，目前 16 台通过空载和满载联调，剩余 2 台在视觉定位环节出现轻微偏差。',
          vi: 'Lô đầu gồm 18 thiết bị tự động hóa đã về kho; hiện 16 máy đạt kiểm thử không tải và đầy tải, 2 máy còn lại có sai lệch nhẹ ở khâu định vị hình ảnh.',
        },
        isHighlight: true,
      },
      {
        id: 'seg-sea-2',
        speaker: '阮文雄（海防仓主管）',
        speakerConfirmed: true,
        timeLabel: '10:50',
        timestampSec: 1200,
        lang: 'vi',
        sourceText: 'Chúng tôi sẽ hiệu chỉnh lại cảm biến quang học trước thứ Tư và gửi biên bản chạy thử 72 giờ vào chiều thứ Sáu.',
        translatedText: '我们会在周三前完成光学传感器重新校准，并在周五下午补交 72 小时连续运行记录。',
        translations: {
          zh: '我们会在周三前完成光学传感器重新校准，并在周五下午补交 72 小时连续运行记录。',
          vi: 'Chúng tôi sẽ hiệu chỉnh lại cảm biến quang học trước thứ Tư và gửi biên bản chạy thử 72 giờ vào chiều thứ Sáu.',
        },
      },
    ],
    highlights: [
      { id: 'hl-sea-1', timestampSec: 240, timeLabel: '10:34', quote: '18 台设备中 16 台通过，2 台视觉定位需校准', note: '关键质检异常项', createdAt: '10:35' },
    ],
    askHistory: [],
    activeVersionId: 'ver-sea-1',
    generatedVersions: [
      {
        id: 'ver-sea-1',
        templateId: 'tpl-customer-needs',
        templateName: '客户需求调研与跟进模板',
        createdAt: '2026-12-25 11:15',
        kind: 'minutes',
        summary: '海防仓二期首批 18 台自动化设备已完成 16 台验收，剩余 2 台因视觉定位偏差需周三前校准，并在周五前补齐 72 小时温升运行记录。',
        risks: ['2 台视觉传感器校准若延迟，可能影响元旦后产线正式切换'],
        contentMarkdown: `## 一、验收概况
- 到仓总数：18 台
- 一次通过：16 台（空载与满载联调合格）
- 待复检：2 台（视觉定位传感器偏差）

## 二、整改与交付节点
- 光学传感器重新校准：林岚 / 阮文雄，2026-12-30 前完成
- 72 小时连续运行温升记录：阮文雄，2027-01-01 17:00 前回传`,
      },
    ],
    actionItems: [
      { id: 'act-sea-1', task: '完成 2 台视觉定位传感器重新校准与二次复检', owner: '阮文雄', deadline: '2026-12-30', status: '进行中', sourceTimestamp: '10:50' },
      { id: 'act-sea-2', task: '提交 72 小时连续通电运行与温升验收报告', owner: '阮文雄', deadline: '2027-01-01', status: '待处理', sourceTimestamp: '10:50' },
    ],
    sharedMembers: [],
  },

  // === 5. Ended Tech Architecture Review ===
  {
    id: 'note-v2-cloud-arch',
    title: '云端架构降本与多活容灾技术评审',
    titleManuallyEdited: true,
    createdAt: '2026-12-24 14:15',
    updatedAt: new Date('2026-12-24T14:52:00').getTime(),
    dateLabel: '2026年12月24日',
    timeLabel: '14:15',
    durationSec: 2202,
    billedMinutes: 37,
    source: 'media-import',
    sourceLang: 'zh',
    targetLang: '',
    enableLiveTranslation: false,
    translationMode: 'transcribe-only',
    audioSourceMode: 'mic',
    micDeviceName: '会议室全向麦',
    saveAudioEnabled: true,
    recordingState: 'ended',
    aiStatus: 'minutes-ready',
    isDraft: false,
    folderId: 'folder-product',
    tags: ['技术评审', '成本优化', '多活容灾'],
    starred: false,
    inTrash: false,
    manualNotes: `# 降本目标
- 端云协同 VAD 过滤静音段，GPU 推理时长预计下降 34%
- 新加坡与东京双活切换演练目标 RTO ≤ 45 秒`,
    rawTranscript: [
      {
        id: 'seg-ca-1',
        speaker: '陈远（架构师）',
        speakerConfirmed: true,
        timeLabel: '14:18',
        timestampSec: 180,
        lang: 'zh',
        sourceText: '在客户端先做轻量静音过滤再推流，可以把无效 GPU 推理时长压掉 34%，同时带宽费用也能节省约 22%。',
        isHighlight: true,
      },
      {
        id: 'seg-ca-2',
        speaker: '吴迪（SRE 负责人）',
        speakerConfirmed: true,
        timeLabel: '14:35',
        timestampSec: 1200,
        lang: 'zh',
        sourceText: '新加坡与东京两个区域的多活切换脚本已经就绪，本月底做一次带真实字幕流的故障演练，目标 RTO 控制在 45 秒以内。',
      },
    ],
    highlights: [
      { id: 'hl-ca-1', timestampSec: 180, timeLabel: '14:18', quote: '客户端静音过滤可降低 34% GPU 推理时长与 22% 带宽费用', note: '核心降本指标', createdAt: '14:19' },
    ],
    askHistory: [],
    activeVersionId: 'ver-ca-1',
    generatedVersions: [
      {
        id: 'ver-ca-1',
        templateId: 'tpl-tech-review',
        templateName: '技术架构与硬件评审模板',
        createdAt: '2026-12-24 14:55',
        kind: 'minutes',
        summary: '确定采用端云协同静音过滤方案（预计降低 34% GPU 成本、22% 带宽成本），并在月底执行新加坡/东京双活容灾切换演练（目标 RTO ≤ 45s）。',
        contentMarkdown: `## 一、成本优化指标
- **GPU 推理成本**：客户端前置静音过滤预计下降 **34%**
- **网络带宽成本**：减少无效推流预计节省 **22%**

## 二、高可用与回滚预案
- 新加坡（ap-southeast-1）与东京（ap-northeast-1）双活切换目标 **RTO ≤ 45 秒**
- 若静音阈值误杀低音量发言，支持按组织维度秒级热回滚至服务端全量 VAD`,
      },
    ],
    actionItems: [
      { id: 'act-ca-1', task: '完成新加坡 / 东京双活故障切换演练并输出 RTO 报告', owner: '吴迪', deadline: '2027-01-06', status: '待处理', sourceTimestamp: '14:35' },
    ],
    mindMap: {
      id: 'mm-ca-root',
      label: '云端降本与多活容灾',
      children: [
        { id: 'mm-ca-1', label: '端云静音过滤', children: [{ id: 'mm-ca-1a', label: 'GPU 推理降本 34%' }, { id: 'mm-ca-1b', label: '带宽费用节省 22%' }] },
        { id: 'mm-ca-2', label: '双活容灾', children: [{ id: 'mm-ca-2a', label: '新加坡 / 东京双区域' }, { id: 'mm-ca-2b', label: 'RTO ≤ 45 秒演练' }] },
      ],
    },
    sharedMembers: [],
  },
];

export const INITIAL_CUSTOMERS: CustomerKnowledgeRecord[] = [
  {
    id: 'cust-tokyo-partner',
    name: '东京渠道代理',
    company: 'Kanto AI Solutions KK',
    contact: '佐藤健司',
    region: '日本 / 东京',
    productNeeds: ['首年 200 席位授权', '日语敬语纪要模板'],
    commercialInfo: '阶梯折扣 18%，待正式签约。',
    technicalIssues: ['敬语措辞一致性'],
    latestProgress: '双方已口头对齐首年折扣，等待标准交付包确认。',
    linkedMeetingIds: ['note-v2-tokyo-sg'],
    nextAction: '1 月 4 日前确认日语敬语模板随标准版交付。',
  },
  {
    id: 'cust-sg-channel',
    name: '新加坡金融渠道',
    company: 'Meridian Cloud SG',
    contact: 'Elena Tan',
    region: '新加坡',
    productNeeds: ['ap-southeast-1 数据驻留', '99.95% SLA'],
    commercialInfo: '年度续费返点 8%–10% 待内部终审。',
    technicalIssues: ['金融合规驻留证明函'],
    latestProgress: '待法务与架构联合出具确认函。',
    linkedMeetingIds: ['note-v2-tokyo-sg'],
    nextAction: '1 月 1 日前发送合规确认函。',
  },
];

export const INITIAL_CALENDAR_EVENTS: CalendarEventItem[] = [
  {
    id: 'cal-v2-1',
    day: '28',
    monthLabel: '12月',
    title: '2027 华南区客户成功周会',
    timeRange: '01:00 – 01:45',
    attendees: ['陈思', '周杰'],
    relatedMeetingIds: ['note-live-cs-weekly'],
    platform: '腾讯会议',
  },
  {
    id: 'cal-v2-2',
    day: '30',
    monthLabel: '12月',
    title: '海防仓二期视觉定位复检会',
    timeRange: '14:00 – 14:40',
    attendees: ['林岚', '阮文雄'],
    relatedMeetingIds: ['note-v2-sea-factory'],
    platform: 'Zoom',
  },
];

export const INITIAL_HARDWARE_DEVICES: HardwareDeviceRecord[] = [
  {
    id: 'dev-card-s1',
    name: 'VAMX 录音卡 S1',
    model: 'Card-S1 Pro · 64GB',
    type: 'card',
    connectionStatus: 'connected',
    batteryPct: 92,
    storageUsedPct: 18,
    pendingFiles: 0,
    lastSyncedAt: '2026-12-28 00:50',
    autoSync: true,
  },
  {
    id: 'dev-pod-m1',
    name: 'VAMX 会议麦 Pod',
    model: 'Pod-M1 Array',
    type: 'pod',
    connectionStatus: 'standby',
    batteryPct: 88,
    storageUsedPct: 9,
    pendingFiles: 0,
    lastSyncedAt: '2026-12-27 17:30',
    autoSync: true,
  },
  {
    id: 'dev-mobile-app',
    name: 'VAMX 移动端 App',
    model: 'iPhone 16 Pro · v4.2',
    type: 'app',
    connectionStatus: 'connected',
    pendingFiles: 0,
    lastSyncedAt: '2026-12-28 01:00',
    autoSync: true,
  },
  {
    id: 'dev-pc-web',
    name: 'VAMX PC 工作台',
    model: 'Web 桌面版 · 当前设备',
    type: 'pc',
    connectionStatus: 'connected',
    pendingFiles: 0,
    lastSyncedAt: '实时同步中',
    autoSync: true,
  },
];

export const INITIAL_INTEGRATIONS: AppIntegrationItem[] = [
  {
    id: 'int-aicrm',
    name: 'AICRM 智能客户协同',
    category: 'CRM',
    description: '将会议提取的客户需求、报价与跟进计划整理为待确认草稿，用户审核后同步至 AICRM。',
    connected: true,
    lastSyncLabel: '2026-12-27 18:00',
    permissions: ['写入待确认跟进记录', '读取客户基础档案', '禁止未经确认写入订单'],
  },
  {
    id: 'int-mcp',
    name: 'VAMX MCP 开放服务',
    category: 'MCP',
    description: '允许外部授权 AI 助手调用会议检索、转写读取、纪要查询、跨会议问答与翻译能力。',
    connected: true,
    lastSyncLabel: '运行中 v1.0.0',
    permissions: ['遵循组织数据隔离', '只读检索授权会议', '支持一键撤销授权'],
  },
  {
    id: 'int-cal',
    name: '日程日历连接',
    category: '日历',
    description: '同步即将开始的会议并自动关联历史资料生成会前简报（绝不未经授权自动启动录音）。',
    connected: true,
    lastSyncLabel: '今天 00:30',
    permissions: ['读取会议标题与参会者', '绝不自动开启录音'],
  },
  {
    id: 'int-feishu',
    name: '飞书 / 企微文档推送',
    category: '知识协作',
    description: '一键将已审核的会议纪要、行动事项和思维导图推送至指定团队群或知识空间。',
    connected: false,
    permissions: ['按需手动触发推送'],
  },
];

export const INITIAL_CONFLICTS: MeetingConflictRecord[] = [];

export const INITIAL_GLOBAL_ASK_CONVERSATIONS: GlobalAskConversation[] = [
  {
    id: 'conv-v2-todos',
    title: '汇总全部未完成的待跟进事项',
    scope: '全部文件',
    createdAt: '2026-12-28 00:55',
    updatedAt: '2026-12-28 00:55',
    messages: [
      {
        id: 'gc-v2-u1',
        role: 'user',
        content: '请跨全部文件汇总所有未完成的待跟进事项、负责人和截止时间。',
        createdAt: '00:55',
        scopeLabel: '全部文件',
      },
      {
        id: 'gc-v2-a1',
        role: 'assistant',
        content:
          '基于最新会议记录，共汇总 **9 项** 未完成待跟进事项：\n\n**客户与商务**\n1. 2 台视觉定位传感器校准与二次复检 — **阮文雄**（2026-12-30）\n2. 提交 72 小时通电温升验收报告 — **阮文雄**（2027-01-01）\n3. 出具新加坡节点数据驻留与 99.95% SLA 确认函 — **周敏**（2027-01-01）\n4. 敲定年度续费返点最终比例（8% / 10%）— **周敏**（2027-01-02）\n5. 发送新版会后详情页与思维导图指南 — **周杰**（2026-12-29）\n\n**产品与研发**\n6. 交付会后五标签与细实线空状态验收 — **林岚**（2027-01-05）\n7. 上线动态 VAD 与锁定前缀优化（≤880ms）— **陈远**（2027-01-08）\n8. 修复 Android 弱网重连重复拉取字幕 — **陈远**（2027-01-10）\n9. 完成新加坡/东京双活故障切换演练 — **吴迪**（2027-01-06）',
        createdAt: '00:55',
        scopeLabel: '全部文件',
        dataCutoffLabel: '截止 2026-12-28 00:55',
        infoSufficient: true,
        statusFlags: ['跨会议汇总', '含负责人与截止日'],
        citations: [
          {
            sourceType: 'history-meeting',
            sourceId: 'note-v2-roadmap',
            sourceTitle: '2027 Q1 AI 产品路线图与多语引擎评审会',
            timestamp: '17:08',
            quote: 'Android 弱网重连改用游标增量拉取，1 月 10 日前上线。',
          },
          {
            sourceType: 'history-meeting',
            sourceId: 'note-v2-tokyo-sg',
            sourceTitle: '东京 & 新加坡渠道合作条款复盘会',
            timestamp: '15:46',
            quote: '新加坡数据驻留方案下周三由法务和架构联合输出确认函。',
          },
        ],
        suggestedFollowUps: ['按本周紧急程度排序', '起草周报发送给管理层'],
      },
    ],
  },
  {
    id: 'conv-v2-risks',
    title: '对比东京、新加坡与东南亚二期交付风险',
    scope: '客户与商务',
    createdAt: '2026-12-27 18:10',
    updatedAt: '2026-12-27 18:10',
    messages: [
      {
        id: 'gc-v2-u2',
        role: 'user',
        content: '对比一下东京、新加坡渠道合作与东南亚工厂二期项目的交付风险。',
        createdAt: '18:10',
        scopeLabel: '客户与商务',
      },
      {
        id: 'gc-v2-a2',
        role: 'assistant',
        content:
          '- **新加坡渠道（高风险）**：`ap-southeast-1` 数据驻留与 99.95% SLA 合规确认函是金融客户签约红线，若延迟将顺延 3 周以上。\n- **东南亚工厂二期（中风险）**：18 台设备中 2 台视觉定位传感器待校准，需在元旦前补齐 72 小时温升记录，否则影响节后切换。\n- **东京代理（低风险）**：首年 200 席位与 18% 阶梯折扣已口头对齐，仅需确认标配日语敬语纪要模板。',
        createdAt: '18:10',
        scopeLabel: '客户与商务',
        dataCutoffLabel: '截止 2026-12-27 18:10',
        infoSufficient: true,
        statusFlags: ['风险对比'],
        citations: [
          {
            sourceType: 'history-meeting',
            sourceId: 'note-v2-tokyo-sg',
            sourceTitle: '东京 & 新加坡渠道合作条款复盘会',
            timestamp: '15:22',
            quote: 'ap-southeast-1 data residency and a 99.95% uptime SLA are mandatory before signing.',
          },
          {
            sourceType: 'history-meeting',
            sourceId: 'note-v2-sea-factory',
            sourceTitle: '东南亚工厂二期自动化设备验收会议',
            timestamp: '10:34',
            quote: '剩余 2 台在视觉定位环节出现轻微偏差。',
          },
        ],
        suggestedFollowUps: ['列出缓解新加坡合规延期的行动项'],
      },
    ],
  },
  {
    id: 'conv-v2-comments',
    title: '整理用户评论中 Top 5 功能诉求',
    scope: '产品与研发',
    createdAt: '2026-12-26 20:40',
    updatedAt: '2026-12-26 20:40',
    messages: [
      {
        id: 'gc-v2-u3',
        role: 'user',
        content: '根据 YouTube 评论分析，用户最常提到的 5 个功能诉求是什么？',
        createdAt: '20:40',
        scopeLabel: '产品与研发',
      },
      {
        id: 'gc-v2-a3',
        role: 'assistant',
        content:
          '从 328 条评论样本中提取的 Top 5 高频诉求：\n1. **免机器人低干扰记录**（84 次提及）\n2. **多语混说一键切换双语 / 仅原文 / 仅译文**（71 次提及）\n3. **会后页面移除录音和麦克风控件，直达纪要与导图**（58 次提及）\n4. **跨会议汇总未完成行动项**（49 次提及）\n5. **一键导出干净的 Markdown / 思维导图**（37 次提及）',
        createdAt: '20:40',
        scopeLabel: '产品与研发',
        dataCutoffLabel: '截止 2026-12-26 20:40',
        infoSufficient: true,
        statusFlags: ['评论洞察'],
        citations: [
          {
            sourceType: 'media-file',
            sourceId: 'media-yt-comments',
            sourceTitle: 'YouTube 评论分析：全球用户对 AI 会议工具的痛点反馈',
            quote: '免机器人低干扰记录（84 次提及）为最强烈购买决策因素。',
          },
        ],
        suggestedFollowUps: ['对比这些诉求在 Q1 路线图中的覆盖情况'],
      },
    ],
  },
];

export const SOURCE_META: Record<
  MeetingNoteRecord['source'],
  { label: string; colorClass: string }
> = {
  'pc-meeting': { label: 'PC会议记录', colorClass: 'bg-blue-50 text-blue-700 border-blue-200/70' },
  'app-recording': { label: 'APP录音', colorClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/70' },
  'hardware-card': { label: 'VAMX录音硬件', colorClass: 'bg-indigo-50 text-indigo-700 border-indigo-200/70' },
  'interpretation-archive': { label: '同传归档', colorClass: 'bg-violet-50 text-violet-700 border-violet-200/70' },
  'media-import': { label: '音视频导入', colorClass: 'bg-amber-50 text-amber-700 border-amber-200/70' },
  'text-note': { label: '纯文字笔记', colorClass: 'bg-slate-100 text-slate-700 border-slate-200' },
};
