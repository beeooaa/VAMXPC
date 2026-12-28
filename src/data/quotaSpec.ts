import {
  MediaFolder,
  MediaTranscriptItem,
  QuotaState,
  ReferralRecord,
} from '../types/vamx';

export const INITIAL_QUOTA_STATE: QuotaState = {
  planTier: 'pro',
  billingCycle: 'monthly',
  monthlyTotalMin: 1580,
  monthlyUsedMin: 80,
  monthlyResetDate: '2027-01-28',
  planExpiresAt: '2027-02-28',
  permanentBonusMin: 0,
  legacyPoints: 0,
  legacyNote: '已启用全新分钟计费额度，当前无历史积分包袱。',
  buckets: [
    {
      id: 'bkt-pro-monthly-v2',
      source: 'membership',
      label: '专业月度版月度额度',
      totalMin: 1580,
      remainingMin: 1500,
      expiresAt: '2027-01-28',
      createdAt: '2026-12-28',
    },
  ],
  processedSessionKeys: [],
  ledger: [
    {
      id: 'qt-v2-1',
      timestamp: '2026-12-27 16:40',
      type: 'deduct',
      bucket: 'monthly',
      minutesDelta: -53,
      balanceAfterMin: 1500,
      title: '会议纪要与转写 · 2027 Q1 AI 产品路线图与多语引擎评审会',
      detail: '音频时长 52 分 18 秒 · 1x 扣费（专业月度版月度额度 -53分）',
      serviceKey: 'transcription',
      multiplier: 1,
    },
    {
      id: 'qt-v2-2',
      timestamp: '2026-12-27 11:20',
      type: 'deduct',
      bucket: 'monthly',
      minutesDelta: -20,
      balanceAfterMin: 1553,
      title: '链接转写 · 从 0 到 1 拆解多语言实时同传延迟优化',
      detail: '视频时长 19 分 40 秒 · 1x 扣费（专业月度版月度额度 -20分）',
      serviceKey: 'transcription',
      multiplier: 1,
    },
    {
      id: 'qt-v2-3',
      timestamp: '2026-12-26 20:15',
      type: 'deduct',
      bucket: 'monthly',
      minutesDelta: -7,
      balanceAfterMin: 1573,
      title: '录音导入 · 产品发布会开场串词与麦克风试音',
      detail: '音频时长 3 分 18 秒 + AI 精修 · 扣费（专业月度版月度额度 -7分）',
      serviceKey: 'transcription',
      multiplier: 1,
    },
    {
      id: 'qt-v2-0',
      timestamp: '2026-12-01 00:00',
      type: 'monthly-grant',
      bucket: 'monthly',
      minutesDelta: 1580,
      balanceAfterMin: 1580,
      title: '专业月度版额度下发',
      detail: '本期可用 1,580 AI 服务分钟，按实际使用分钟透明扣减',
    },
  ],
};

export const INITIAL_MEDIA_FOLDERS: MediaFolder[] = [
  { id: 'folder-all', name: '全部' },
  {
    id: 'folder-product',
    name: '产品与研发',
    description: '内部评审、技术架构方案、版本发版与用户反馈分析',
  },
  {
    id: 'folder-business',
    name: '客户与商务',
    description: '海外渠道合作、设备验收、报价谈判与客户周会',
  },
  {
    id: 'folder-interp',
    name: '跨国同传与翻译',
    description: '实时翻译会话、多语字幕彩排与人工同传归档记录',
  },
  {
    id: 'folder-media',
    name: '播客与行业素材',
    description: 'YouTube / B站 / 抖音 / X 链接导入与学习资料沉淀',
  },
];

export const INITIAL_MEDIA_ITEMS: MediaTranscriptItem[] = [
  {
    id: 'media-yt-ai-index',
    folderId: 'folder-media',
    fileName: 'stanford_ai_index_2027_keynote.mp4',
    title: 'Stanford AI Index 2027 核心解读（原声演讲）',
    fileExt: 'mp4',
    durationSec: 1695,
    billedMinutes: 29,
    sourceType: 'link',
    sourceUrl: 'https://www.youtube.com/watch?v=stanford-ai-index-2027',
    status: '成功',
    createdAt: '2026-12-27 21:15:00',
    transcriptExcerpt:
      'In 2027, enterprise adoption of multimodal voice agents crossed a tipping point, driven by sub-second translation latency and domain-specific terminology control...',
    fullTranscript: `[00:18] Dr. Elena Chen: In 2027, enterprise adoption of multimodal voice agents crossed a tipping point, driven by sub-second translation latency and domain-specific terminology control.
（2027 年，企业对多模态语音智能体的采用跨过了关键拐点，核心驱动力是亚秒级翻译延迟与行业专属术语控制能力。）

[06:42] Dr. Elena Chen: Rather than replacing human interpreters in high-stakes diplomacy or boardroom negotiations, teams now pair AI captions with human review booths to cut preparation time by 60%.
（在高风险外交或董事会谈判中，团队并非用 AI 取代人工译员，而是采用「AI 多语字幕 + 人工同传审校」模式，将准备时间缩短 60%。）

[15:10] Dr. Marcus Liu: Across APAC markets, bilingual meeting archives have become the highest-ROI knowledge asset for sales enablement and compliance audits.
（在亚太市场，双语会议归档已成为销售赋能与合规审计中投入产出比最高的知识资产。）

[22:35] Dr. Elena Chen: Organizations that separate live meeting controls from post-meeting review workflows report significantly higher completion rates on action items within 48 hours.
（将会中实时操控与会后复盘工作流分离的组织，其行动事项在 48 小时内的完成率显著更高。）`,
    translatedSummary:
      '解读 2027 年企业级多模态语音与实时翻译趋势：亚秒级延迟、行业术语库、AI+人工协同同传，以及会后双语知识资产沉淀。',
    highlights: [
      { time: '00:18', timeSec: 18, text: '亚秒级翻译延迟与行业专属术语控制推动企业级语音应用进入规模化阶段。' },
      { time: '06:42', timeSec: 422, text: '「AI 多语字幕 + 人工同传席位」混合模式可降低 60% 会前准备成本。' },
      { time: '15:10', timeSec: 910, text: '双语会议归档是亚太跨国团队 ROI 最高的知识沉淀资产。' },
    ],
    notes: '适合在 Q1 客户演示中引用「AI+人工协同」与「会中/会后分离」两大行业趋势论据。',
    speakerSegments: [
      {
        id: 'seg-yt-1',
        speaker: 'Dr. Elena Chen（主讲）',
        time: '00:18',
        timeSec: 18,
        text: 'In 2027, enterprise adoption of multimodal voice agents crossed a tipping point, driven by sub-second translation latency and domain-specific terminology control.',
      },
      {
        id: 'seg-yt-2',
        speaker: 'Dr. Elena Chen（主讲）',
        time: '06:42',
        timeSec: 402,
        text: 'Teams now pair AI captions with human review booths to cut preparation time by 60% while keeping legal and executive accuracy.',
      },
      {
        id: 'seg-yt-3',
        speaker: 'Dr. Marcus Liu（嘉宾）',
        time: '15:10',
        timeSec: 910,
        text: 'Across APAC markets, bilingual meeting archives have become the highest-ROI knowledge asset for sales enablement and compliance audits.',
      },
    ],
    speakerSummaries: [
      {
        speaker: 'Dr. Elena Chen（主讲）',
        role: '报告首席作者',
        summary: '重点阐述亚秒级翻译延迟、术语热词控制与「AI+人工」协同模式对企业效率的提升。',
      },
      {
        speaker: 'Dr. Marcus Liu（嘉宾）',
        role: '亚太区行业研究员',
        summary: '指出双语归档在亚太跨国销售与合规审计场景下已形成高复用知识库。',
      },
    ],
    polishedArticle: `## Stanford AI Index 2027 核心洞察

### 一、企业级语音翻译拐点已至
- 端到端翻译延迟突破 1 秒阈值，配合行业热词库，显著降低专业术语误译率。
- 跨国组织从「单纯转写工具」升级为「全流程双语知识库」。

### 二、AI + 人工协同成为主流
- 高价值商务谈判与发布会普遍采用「AI 多语字幕 + 人工同传审校」双轨方案。
- 相比纯人工筹备，术语与资料准备耗时降低约 60%。

### 三、会中记录与会后复盘解耦
- 将会中低干扰实时控制与会后结构化纪要/行动项跟踪分离，可显著提升 48 小时内待办闭环率。`,
    linkOptions: { diarize: true, downloadAudio: true, downloadComments: false, targetLang: 'zh' },
  },
  {
    id: 'media-bili-latency',
    folderId: 'folder-product',
    fileName: 'bilibili_realtime_interp_latency.mp4',
    title: '从 0 到 1 拆解多语言实时同传延迟优化',
    fileExt: 'mp4',
    durationSec: 1180,
    billedMinutes: 20,
    sourceType: 'link',
    sourceUrl: 'https://www.bilibili.com/video/BV1vamx2027Lat',
    status: '成功',
    createdAt: '2026-12-27 11:20:00',
    transcriptExcerpt:
      '很多团队做实时同传的时候，延迟动辄跑到 3 到 5 秒。今天我们把音频采集、VAD 断句、流式 ASR 和增量翻译四段链路逐一拆开来看...',
    fullTranscript: `[00:25] 讲者（架构师）：很多团队做实时同传时端到端延迟动辄 3 到 5 秒。我们把链路拆成采集缓冲、VAD 断句、流式 ASR 和增量翻译四段后，每一段都有明确优化空间。

[05:12] 讲者（架构师）：第一大坑是固定 500ms 分片等待。改为动态能量阈值 + 语义停顿预测后，首字上屏延迟能直接砍掉 420ms。

[11:40] 讲者（架构师）：第二大坑是翻译结果整句抖动重排。采用「锁定前缀 + 尾部灰度修正」渲染策略，听众眼睛不会一直跳字，主观流畅度提升非常明显。

[16:05] 讲者（架构师）：最后是弱网重连。把字幕序号和音频时间戳解耦，重连后按游标增量拉取，即使地铁切网 2 秒也不会漏句或重复拉取。`,
    translatedSummary: '系统拆解实时同传四段延迟优化方案：动态 VAD 断句、流式 ASR、锁定前缀字幕防抖与弱网游标重连。',
    highlights: [
      { time: '05:12', timeSec: 312, text: '动态 VAD + 语义停顿预测可将首字延迟降低 420ms。' },
      { time: '11:40', timeSec: 700, text: '「锁定前缀 + 尾部灰度修正」策略解决翻译整句跳动问题。' },
      { time: '16:05', timeSec: 965, text: '字幕序号与时间戳解耦，弱网重连按游标增量拉取避免重复。' },
    ],
    notes: '「游标增量拉取」正好对应我们 Android 弱网重连重复拉字幕的问题，同步给移动端研发。',
    speakerSegments: [
      {
        id: 'seg-bili-1',
        speaker: '林工（音视频架构师）',
        time: '00:25',
        timeSec: 25,
        text: '把链路拆成采集缓冲、VAD 断句、流式 ASR 和增量翻译四段，逐段做 P95 延迟监控。',
      },
      {
        id: 'seg-bili-2',
        speaker: '林工（音视频架构师）',
        time: '11:40',
        timeSec: 700,
        text: '采用锁定前缀加尾部灰度修正，听众阅读字幕不会出现整句跳动闪烁。',
      },
    ],
    linkOptions: { diarize: true, downloadAudio: true, downloadComments: false, targetLang: 'zh' },
  },
  {
    id: 'media-douyin-vn',
    folderId: 'folder-media',
    fileName: 'douyin_vn_localization_tips.mp4',
    title: '跨境电商直播：如何在越南市场做本地化话术',
    fileExt: 'mp4',
    durationSec: 686,
    billedMinutes: 12,
    sourceType: 'link',
    sourceUrl: 'https://www.douyin.com/video/7452027001928371',
    status: '成功',
    createdAt: '2026-12-26 15:40:00',
    transcriptExcerpt:
      '去越南做直播或者面对面谈代理，千万不要直接用国内的硬翻译腔。北部河内和南部胡志明市的用词习惯差很多，尤其是称呼和价格表达...',
    fullTranscript: `[00:12] 主播（东南亚运营）：去越南做直播或谈代理，千万别用生硬的机翻腔。北部河内和南部胡志明市在称呼、礼貌后缀和价格表达上差异很大。

[04:30] 主播（东南亚运营）：做促销话术时，先把「保修期、货到付款、发货仓库位置」这三句高频问答放进自定义术语表，实时翻译准确度能翻倍。

[08:15] 主播（东南亚运营）：每场直播结束立刻把评论区高频问题导出做总结，第二天复盘就能直接更新脚本。`,
    translatedSummary: '分享越南市场南北方用语差异、高频术语表配置技巧以及直播评论区复盘 SOP。',
    highlights: [
      { time: '00:12', timeSec: 12, text: '越南南北方称呼与用词习惯存在明显差异，需避免直译腔。' },
      { time: '04:30', timeSec: 270, text: '预先配置保修、货到付款与海外仓高频词表可大幅提升实时翻译准确度。' },
    ],
    notes: '整理成「越南语出海热词包」预设模板，供客户与商务团队复用。',
    linkOptions: { diarize: false, downloadAudio: true, downloadComments: false, targetLang: 'zh' },
  },
  {
    id: 'media-x-nvidia',
    folderId: 'folder-media',
    fileName: 'x_nvidia_dev_keynote_clip.mp4',
    title: 'NVIDIA 2027 开发者大会主题演讲精华片段',
    fileExt: 'mp4',
    durationSec: 292,
    billedMinutes: 5,
    sourceType: 'link',
    sourceUrl: 'https://x.com/nvidia/status/2027001928374651',
    status: '成功',
    createdAt: '2026-12-26 09:20:00',
    transcriptExcerpt:
      'Edge-cloud hybrid speech pipelines now deliver real-time multilingual transcription with 40% lower GPU inference cost...',
    fullTranscript: `[00:08] Keynote Speaker: Edge-cloud hybrid speech pipelines now deliver real-time multilingual transcription with 40% lower GPU inference cost.
（端云协同语音流水线现可在实时多语转写场景下降低 40% 的推理成本。）

[02:14] Keynote Speaker: Local voice activity detection paired with streaming cloud translation unlocks always-on enterprise meeting assistants without sacrificing battery life.
（本地语音端点检测与云端流式翻译结合，可在不牺牲续航的前提下实现全天候企业会议助手。）`,
    translatedSummary: 'NVIDIA 2027 主题演讲精华：端云协同语音流水线降低 40% 推理成本，兼顾低功耗与低延迟。',
    highlights: [
      { time: '00:08', timeSec: 8, text: '端云协同语音流水线使实时多语转写成本下降 40%。' },
    ],
    linkOptions: { diarize: false, downloadAudio: true, downloadComments: false, targetLang: 'zh' },
  },
  {
    id: 'media-yt-comments',
    folderId: 'folder-product',
    fileName: 'youtube_comments_ai_meeting_tools.json',
    title: 'YouTube 评论分析：全球用户对 AI 会议工具的痛点反馈',
    fileExt: 'json',
    durationSec: 0,
    billedMinutes: 0,
    sourceType: 'comment',
    sourceUrl: 'https://www.youtube.com/watch?v=ai-meeting-tools-review-2027',
    status: '成功',
    createdAt: '2026-12-25 19:30:00',
    transcriptExcerpt:
      '已聚合 328 条代表性评论样本：高频痛点集中在「多语混说识别误差」「会后按钮过多」「机器人入会尴尬」「思维导图导出不便」与「行动项难以跨会议汇总」。',
    fullTranscript: `评论洞察摘要（共抓取 328 条评论 · 情绪分布：正向 46% / 中性 28% / 吐槽 26%）

Top 5 高频功能诉求：
1. 免机器人低干扰记录（提及 84 次）：用户普遍反感第三方 bot 强行加入 Zoom/Teams 会议室。
2. 中英日韩混说双语对照（提及 71 次）：期望同时看到「仅原文 / 仅译文 / 双语对照」自由切换。
3. 会后详情页精简聚焦（提及 58 次）：结束后不要再显示录音和麦克风按钮，直接看纪要与导图。
4. 跨会议汇总待跟进事项（提及 49 次）：希望用一句话问出上周所有会议未完成的 Action Item。
5. 一键导出 Markdown / 思维导图（提及 37 次）：方便粘贴进飞书、Notion 与汇报 PPT。`,
    translatedSummary:
      '328 条全球用户评论情绪与诉求分析：集中关注免机器人记录、混说双语切换、会后页面去冗余、跨会议待办汇总与导图导出。',
    comments: [
      {
        id: 'cmt-1',
        author: 'Daniel Park',
        avatarColor: '#2563EB',
        publishedAt: '2026-12-25 18:10',
        dateGroup: '2026-12-25',
        text: 'Please stop forcing a bot to join client calls! Local audio capture + clean post-meeting notes is a total game changer.',
      },
      {
        id: 'cmt-2',
        author: 'Kenji Sato',
        avatarColor: '#059669',
        publishedAt: '2026-12-25 14:22',
        dateGroup: '2026-12-25',
        text: 'In Tokyo/Shanghai syncs we switch between Japanese, English and Mandarin constantly. We need a quick toggle for bilingual vs original-only view.',
      },
      {
        id: 'cmt-3',
        author: 'Minh Nguyen',
        avatarColor: '#7C3AED',
        publishedAt: '2026-12-24 21:05',
        dateGroup: '2026-12-24',
        text: 'Why do so many apps still show Start Recording and mic dropdowns on an already ended meeting page? Just show AI Summary, Transcript, and Mind Map!',
      },
      {
        id: 'cmt-4',
        author: 'Sophia Laurent',
        avatarColor: '#D97706',
        publishedAt: '2026-12-24 11:48',
        dateGroup: '2026-12-24',
        text: 'Cross-meeting action item tracking is the feature I would pay extra for. Asking "what did I promise clients this week?" saves me an hour every Friday.',
      },
      {
        id: 'cmt-5',
        author: 'Alex Rivera',
        avatarColor: '#DC2626',
        publishedAt: '2026-12-23 16:30',
        dateGroup: '2026-12-23',
        text: 'Love having mind maps as a top-level tab instead of hiding them under three submenus. Exporting clean Markdown to Notion is a must.',
      },
    ],
    highlights: [
      { time: 'Top 1', timeSec: 0, text: '免机器人低干扰记录（84 次提及）为最强烈购买决策因素。' },
      { time: 'Top 2', timeSec: 0, text: '多语混说场景急需「双语对照 / 仅原文 / 仅译文」一键切换（71 次提及）。' },
      { time: 'Top 3', timeSec: 0, text: '会后详情页应移除录音与麦克风控件，直达纪要与思维导图（58 次提及）。' },
    ],
    linkOptions: { diarize: false, downloadComments: true, downloadAudio: false, targetLang: 'zh' },
  },
  {
    id: 'media-local-rebate',
    folderId: 'folder-business',
    fileName: '华东代理商年度返点政策沟通录音.wav',
    title: '华东代理商年度返点政策沟通录音.wav',
    fileExt: 'wav',
    durationSec: 5040,
    billedMinutes: 84,
    sourceType: 'local',
    status: '转录中',
    createdAt: '2026-12-28 00:45:00',
    transcriptExcerpt: '正在云端转写与发言人分离（当前进度 62%）...',
    fullTranscript: '音频时长 1 小时 24 分钟，系统正在执行多发言人识别与 AI 纪要预处理，预计约 2 分钟完成。',
    translatedSummary: '正在转写中（62%），完成后将自动生成纪要与思维导图。',
  },
  {
    id: 'media-rec-rehearsal',
    folderId: 'folder-interp',
    fileName: 'release_opening_mic_check.mp3',
    title: '产品发布会开场串词与麦克风试音',
    fileExt: 'mp3',
    durationSec: 198,
    billedMinutes: 4,
    sourceType: 'recording',
    status: '成功',
    createdAt: '2026-12-26 20:15:00',
    transcriptExcerpt:
      '各位现场与线上的嘉宾大家好，现在是 2027 亚太产品发布会开场串词试音，请确认中、英、日、越四路字幕通道延迟均低于 1.2 秒...',
    fullTranscript: `[00:05] 主持人（张明）：各位现场与线上的嘉宾大家好，现在是 2027 亚太产品发布会开场串词试音。

[00:52] 主持人（张明）：请后台音控同事确认主讲近讲麦电平稳定在 -12dB 到 -6dB 区间，没有底噪或回声啸叫。

[01:48] 导播（陈思）：英、日、越三路 AI 字幕延迟分别在 0.9s、1.1s、1.0s，扫码入场的 2 台测试手机显示正常。

[02:40] 主持人（张明）：好，试音通过，开场 PPT 第 3 页数据确认无误，准备明天上午 9:30 正式彩排。`,
    translatedSummary: '发布会开场试音记录：主讲电平正常，英/日/越三路 AI 字幕延迟均控制在 1.1 秒以内。',
    highlights: [
      { time: '00:52', timeSec: 52, text: '主讲麦电平稳定在 -12dB ~ -6dB，无底噪或回声。' },
      { time: '01:48', timeSec: 108, text: '英/日/越三路字幕延迟分别为 0.9s / 1.1s / 1.0s。' },
    ],
    notes: '明早 9:00 提前开启大屏字幕投屏做二次压测。',
  },
];

export const INITIAL_REFERRAL_RECORDS: ReferralRecord[] = [
  {
    id: 'ref-v2-1',
    inviteeName: '林岚 · 东南亚运营',
    contactMasked: 'lin***@vamx.ai',
    clickedAt: '2026-12-20 10:12:40',
    registeredAt: '2026-12-20 11:05:19',
    status: '已注册',
    rewardMinutes: 60,
  },
  {
    id: 'ref-v2-2',
    inviteeName: '陈远 · 解决方案总监',
    contactMasked: 'chen***@qq.com',
    clickedAt: '2026-12-16 14:21:09',
    registeredAt: '2026-12-16 14:35:02',
    status: '已开通专业版',
    rewardMinutes: 360,
  },
];
