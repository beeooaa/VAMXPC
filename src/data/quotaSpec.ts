import {
  MediaFolder,
  MediaTranscriptItem,
  QuotaState,
  ReferralRecord,
} from '../types/vamx';

export const INITIAL_QUOTA_STATE: QuotaState = {
  planTier: 'pro',
  billingCycle: 'monthly',
  monthlyTotalMin: 3000,
  monthlyUsedMin: 120,
  monthlyResetDate: '2027-01-01',
  planExpiresAt: '2027-01-23',
  permanentBonusMin: 420,
  legacyPoints: 1200,
  legacyNote: '老用户历史积分与消费记录完整保留，待迁移方案确认后统一折算。',
  buckets: [
    {
      id: 'bkt-pro-monthly-init',
      source: 'membership',
      label: '专业月度版月度额度',
      totalMin: 3000,
      remainingMin: 2880,
      expiresAt: '2027-01-01',
      createdAt: '2026-12-01',
    },
    {
      id: 'bkt-topup-init',
      source: 'topup',
      label: '充值包（300分）',
      totalMin: 300,
      remainingMin: 240,
      expiresAt: '2028-11-18',
      createdAt: '2026-11-18',
    },
    {
      id: 'bkt-referral-init',
      source: 'referral',
      label: '邀请奖励额度',
      totalMin: 60,
      remainingMin: 60,
      expiresAt: null,
      createdAt: '2026-11-20',
    },
    {
      id: 'bkt-legacy-init',
      source: 'legacy',
      label: '历史积分迁移额度',
      totalMin: 120,
      remainingMin: 120,
      expiresAt: null,
      createdAt: '2026-06-01',
    },
  ],
  processedSessionKeys: [],
  ledger: [
    {
      id: 'qt-1',
      timestamp: '2026-12-22 14:20',
      type: 'deduct',
      bucket: 'monthly',
      minutesDelta: -6,
      balanceAfterMin: 3300,
      title: 'AI 语音转写 · 2026_11_19 16_05_35.wav',
      detail: '音频时长 5 分 37 秒 · 1x 扣费（专业月度版月度额度 -6分）',
      serviceKey: 'transcription',
      multiplier: 1,
    },
    {
      id: 'qt-2',
      timestamp: '2026-12-21 17:18',
      type: 'deduct',
      bucket: 'monthly',
      minutesDelta: -8,
      balanceAfterMin: 3306,
      title: 'AI 语音转写 · 20261118171029.mp3',
      detail: '音频时长 7 分 21 秒 · 1x 扣费（专业月度版月度额度 -8分）',
      serviceKey: 'transcription',
      multiplier: 1,
    },
    {
      id: 'qt-3',
      timestamp: '2026-12-10 11:05',
      type: 'referral',
      bucket: 'permanent',
      minutesDelta: 60,
      balanceAfterMin: 3314,
      title: '邀请好友注册奖励',
      detail: '受邀用户 *******@qq.com 完成注册，获赠 60 分钟永久额度（最后扣减）',
    },
    {
      id: 'qt-4',
      timestamp: '2026-11-18 09:30',
      type: 'topup',
      bucket: 'topup',
      minutesDelta: 300,
      balanceAfterMin: 3254,
      title: '分钟充值包（¥6.9）',
      detail: '购买 300 分钟充值包，有效期 24 个月（至 2028-11-18），不受会员到期影响',
    },
    {
      id: 'qt-5',
      timestamp: '2026-12-01 00:00',
      type: 'monthly-grant',
      bucket: 'monthly',
      minutesDelta: 3000,
      balanceAfterMin: 3300,
      title: '专业月度版额度下发',
      detail: '每月刷新 3,000 AI 服务分钟（不叠加免费额度，未用部分不结转）',
    },
    {
      id: 'qt-0',
      timestamp: '2026-06-01 00:00',
      type: 'legacy-migrate',
      bucket: 'legacy',
      minutesDelta: 120,
      balanceAfterMin: 120,
      title: '历史积分保留记录（待统一迁移）',
      detail: '已保留原账户 1,200 历史积分及 120 分钟过渡额度，未清空任何历史记录',
    },
  ],
};

export const INITIAL_MEDIA_FOLDERS: MediaFolder[] = [
  { id: 'folder-all', name: '全部' },
  { id: 'folder-ai-assoc', name: '中新人工智能协会' },
  { id: 'folder-yiyun', name: '逸云电子CRM' },
  { id: 'folder-qidao', name: '祈道生命CRM' },
  { id: 'folder-shiyun', name: '世运CRM' },
  { id: 'folder-dongwei', name: '东微半导体' },
  { id: 'folder-shituo', name: '市拓CRM' },
  { id: 'folder-meeting', name: '会议记录' },
  { id: 'folder-study', name: '学习素材' },
];

export const INITIAL_MEDIA_ITEMS: MediaTranscriptItem[] = [
  {
    id: 'media-1',
    folderId: 'folder-ai-assoc',
    fileName: '2026_11_19 16_05_35.wav',
    title: '跨境人工智能产业转型与技术引进专题研讨',
    fileExt: 'wav',
    durationSec: 337,
    billedMinutes: 6,
    sourceType: 'local',
    status: '成功',
    createdAt: '2026-11-19 20:47:13',
    transcriptExcerpt:
      '对吧，比如你说比如您是跟AI相关的，假如说的是人的转型，这里边有一点，没有哪一条主线。将来就是他们做这个呢，不管是贸易还是技术引进...',
    fullTranscript: `对吧，比如你说比如您是跟AI相关的，假如说的是人的转型，这里边有一点，没有哪一条主线。将来做这个不管是贸易还是技术引进，或者这种合作的同时，其实对我们来说意味着要不是就是资金，要不是就是融合项目的资金，下一步要聚焦核心业务线的智能化转型落地。

我们再往深一层看，企业真正缺的往往不是单一的模型能力，而是能够把一线业务场景串起来的工程化交付团队。无论是东南亚制造基地的供应链协同，还是国内研发团队的跨语言培训与客户沟通，只要把会议与音视频知识资产沉淀下来，就能形成可持续复用的内部语料库。

接下来两个季度，建议协会牵头做两件事：第一，梳理三家试点企业的真实业务流，明确哪些环节需要实时同传，哪些环节适合会后音视频转录归档；第二，围绕专业术语建立共享热词表，把跨境沟通的误差降到最低。`,
    translatedSummary: 'Discussion on AI workforce transition, trade partnerships, and cross-border enterprise rollout.',
    highlights: [
      { time: '00:42', timeSec: 42, text: '企业数字化转型的核心痛点在于工程化交付团队与跨场景串联能力，而非单一模型能力。' },
      { time: '02:18', timeSec: 138, text: '通过实时同传与音视频转录，将跨境培训及会议沉淀为可复用的内部语料资产。' },
      { time: '04:05', timeSec: 245, text: '未来两季度重点推进三家试点企业链路梳理及共享行业术语热词表建设。' },
    ],
    notes: '会后需跟进协会秘书处确认下周试点企业调研名单，并同步整理供应链术语表初稿。',
    speakerSegments: [
      {
        id: 'seg-1-1',
        speaker: '发言人 A（张理事长）',
        time: '00:08',
        timeSec: 8,
        text: '比如您是跟AI相关的，假如说的是人的转型，这里边有一点，没有哪一条主线。不管是贸易还是技术引进，都要先看业务和资金的匹配度。',
      },
      {
        id: 'seg-1-2',
        speaker: '发言人 B（产业顾问）',
        time: '01:55',
        timeSec: 115,
        text: '我们再往深一层看，企业真正缺的往往不是单一的模型能力，而是能够把一线业务场景串起来的工程化交付团队。',
      },
      {
        id: 'seg-1-3',
        speaker: '发言人 A（张理事长）',
        time: '03:40',
        timeSec: 220,
        text: '接下来两个季度，建议协会牵头梳理三家试点企业的真实业务流，并建立共享热词表，把跨境沟通的误差降到最低。',
      },
    ],
    speakerSummaries: [
      {
        speaker: '发言人 A（张理事长）',
        role: '会议主讲',
        summary: '明确了技术引进与资金融合的方向，提出推进三家企业试点和建设共享术语热词表的落地节奏。',
      },
      {
        speaker: '发言人 B（产业顾问）',
        role: '技术顾问',
        summary: '指出企业落地的关键瓶颈在于工程化串联能力，建议把日常会议与音视频沉淀为结构化知识库。',
      },
    ],
    polishedArticle: `一、核心背景与转型痛点
在当前 AI 技术引进与产业升级过程中，企业在贸易合作与项目融资之外，最核心的挑战在于将分散的业务场景串联为可落地的工程化体系。

二、知识资产沉淀路径
针对东南亚制造基地与国内研发团队之间的跨语言协作需求，应将日常会议与音视频资料进行高精度转录和双语沉淀，逐步形成可复用的内部业务语料库。

三、下阶段行动建议
1. 联合三家试点企业梳理真实业务场景，区分实时同传与会后转录的适用环节；
2. 建立跨企业共享专业术语热词表，持续降低跨境沟通与理解偏差。`,
  },
  {
    id: 'media-2',
    folderId: 'folder-yiyun',
    fileName: '20261118171029.mp3',
    title: '逸云电子客户端浏览器直连与分钟计费评审录音',
    fileExt: 'mp3',
    durationSec: 441,
    billedMinutes: 8,
    sourceType: 'local',
    status: '成功',
    createdAt: '2026-11-18 17:18:17',
    transcriptExcerpt:
      '好，现在这个几个核心的问题我来说一下。就第一呢，这个客户的第三方APP的这直连，对吧？客户自有的这个iOS、安卓系统，能不能在不安装独立插件的情况下直接网页直连...',
    fullTranscript: `好，现在几个核心问题我来说一下。第一，客户自有 iOS/安卓或网页端能否通过免下载浏览器直连的方式接入；第二，硬件解码能力与音频流延时控制在 1.5 秒以内；第三，按实际使用转录分钟计费，让客户清晰看到剩余分钟额度。

从现场部署来看，海外工厂一线人员更换手机频繁，如果要求每位参会者提前安装客户端，会直接导致开会前 15 分钟全在调试软件。采用浏览器扫码即听后，只要手机有网就能一秒进房选声道。

关于额度方面，客户财务更认可直观的“可用分钟数”模型：录制或转录 8 分钟就扣减 8 分钟，月底对账单清清楚楚，不需要再去换算积分比例。`,
    translatedSummary: 'Customer technical review covering browser-direct connection, latency SLA, and minute-based quota.',
    highlights: [
      { time: '00:35', timeSec: 35, text: '明确支持免下载浏览器直连方案，适配客户自有 iOS/安卓环境与手机网页。' },
      { time: '03:10', timeSec: 190, text: '音频流端到端延时需稳定控制在 1.5 秒以内，确保现场对话节奏顺畅。' },
      { time: '05:45', timeSec: 345, text: '采用直观的分钟额度扣费模型，用多少转录分钟扣多少分钟，便于财务核对。' },
    ],
    notes: '客户最关注浏览器直连与分钟余额透明化，下周二提交正式报价方案。',
    speakerSegments: [
      {
        id: 'seg-2-1',
        speaker: '发言人 A（项目总监）',
        time: '00:10',
        timeSec: 10,
        text: '第一，客户自有 iOS/安卓或网页端能否免下载浏览器直连；第二，音频流延时控制在 1.5 秒以内；第三，按实际转录分钟计费。',
      },
      {
        id: 'seg-2-2',
        speaker: '发言人 B（交付架构师）',
        time: '02:40',
        timeSec: 160,
        text: '采用浏览器扫码即听后，只要手机有网就能一秒进房选声道，彻底省去会前装软件的调试时间。',
      },
    ],
    speakerSummaries: [
      {
        speaker: '发言人 A（项目总监）',
        role: '需求方代表',
        summary: '提出免下载直连、1.5 秒低延迟及分钟级透明计费三大核心验收要求。',
      },
      {
        speaker: '发言人 B（交付架构师）',
        role: '方案架构',
        summary: '确认 Web 扫码入场架构可满足现场高频换机场景，并同步分钟账单明细设计。',
      },
    ],
    polishedArticle: `本次评审围绕逸云电子跨境沟通系统接入方案展开，达成以下三项核心共识：
1. 免下载接入：全面采用浏览器直连与扫码入场机制，兼容客户自有移动端环境；
2. 性能指标：端到端同传音频延时控制在 1.5 秒以内；
3. 计费透明化：采用按分钟扣减的额度机制，消耗与余量直观可查。`,
  },
  {
    id: 'media-3',
    folderId: 'folder-meeting',
    fileName: '20261117213412.mp3',
    title: '网页端实时录音与中越双语同传测试记录',
    fileExt: 'mp3',
    durationSec: 145,
    billedMinutes: 3,
    sourceType: 'recording',
    status: '成功',
    createdAt: '2026-11-17 21:37:01',
    transcriptExcerpt:
      '然后的话，我自己也有在用，所以我我也没问题。嗯，然后的话就是录音的过程当中，就是如果使用网页端的话，就是也可以进行一些实时翻译之类的...',
    fullTranscript: `我自己也有在用，录音的过程当中如果使用网页端，就可以直接进行实时同传翻译。先我说中文，然后系统转译为越南语和英语，双方都能在各自浏览器上听到清晰的同步声道。

实测下来，网络切换时只短暂缓冲了一秒就自动恢复了，原声和译音双轨都可以单独回放，会后生成双语纪要非常省心。`,
    translatedSummary: 'Real-time multilingual web recording and live translation walkthrough.',
    highlights: [
      { time: '00:18', timeSec: 18, text: '网页端录音可直接联动实时中越英三语同传翻译。' },
      { time: '01:40', timeSec: 100, text: '弱网切换后 1 秒内自动重连恢复，会后保留原声与译音独立双轨。' },
    ],
    notes: '测试结果良好，可直接作为正式培训场次的标准操作流。',
  },
  {
    id: 'media-4',
    folderId: 'folder-dongwei',
    fileName: '20261117204122.mp3',
    title: '东微半导体跨境管理例会：资源投入与交付复盘',
    fileExt: 'mp3',
    durationSec: 1204,
    billedMinutes: 21,
    sourceType: 'local',
    status: '成功',
    createdAt: '2026-11-17 21:02:39',
    transcriptExcerpt:
      '그러니까요. 아 电流好吧，嗯，好，明白。就是管理一个东西，一个是资源的这个投入，还有就是产品的环境输出，还有一个是跟投资公司不一样的现金流评估...',
    fullTranscript: `明白，核心还是资源投入和产品化输出。跟纯财务投资不一样，工程团队要把这笔预算落到真正可复用的音频转写与双语纪要流水线上，月底直接核对消耗分钟数与产出效率。

同时，韩方研发与苏州产线每周固定两次同步会，所有技术评审录音统一归入「东微半导体」文件夹，便于后续随时溯源具体参数修改记录。`,
    translatedSummary: 'Cross-border semiconductor management sync on resource allocation and cashflow.',
  },
  {
    id: 'media-5',
    folderId: 'folder-study',
    fileName: '20261030073948.mp3',
    title: '日越合资仓储验收流程与质检标准说明（含原始视频链接）',
    fileExt: 'mp3',
    durationSec: 2397,
    billedMinutes: 40,
    sourceType: 'link',
    sourceUrl: 'https://v.vamx.ai/meeting/anphu-inspection-2026',
    status: '成功',
    createdAt: '2026-11-17 15:42:19',
    transcriptExcerpt:
      'Đầu tiên, cũng Công ty An Phú là một trong những công ty của mình. Trước đó thì rất là buồn, khu vực chính phủ bên Nhật và Việt Nam đã thống nhất quy trình nghiệm thu...',
    fullTranscript: `Đầu tiên, Công ty An Phú đã thống nhất quy trình nghiệm thu kho vận và kiểm tra chất lượng định kỳ với đối tác Nhật Bản và Việt Nam.

在联合验收阶段，现场质检团队需要同步核对三项核心指标：温湿度巡检记录、入库批号条码一致性以及异常批次隔离响应时效。所有跨国协调会议均保留越南语原声与中文同步译文，确保总控团队与海防现场信息完全对齐。

会后整理出的标准检查清单将作为 12 月正式扩仓验收的执行依据，如有条款修订请在「笔记」或「书面化整理」栏目直接补充批注。`,
    translatedSummary: 'Vietnam–Japan supply chain inspection briefing (39m 57s).',
    highlights: [
      { time: '03:15', timeSec: 195, text: '日越双方正式确认联合仓储定期质检与入库验收标准流程。' },
      { time: '14:20', timeSec: 860, text: '明确温湿度记录、条码一致性与异常批次隔离时效三项必查指标。' },
      { time: '28:50', timeSec: 1730, text: '12 月扩仓验收以本次双语标准清单作为唯一执行基准。' },
    ],
    notes: '重点关注 14:20 处条码一致性校验细节，会后同步发送给海防仓主管。',
  },
  {
    id: 'media-6',
    folderId: 'folder-meeting',
    fileName: '20261028160747.mp3',
    title: '深圳跨站点工程协作与双语归档工作坊',
    fileExt: 'mp3',
    durationSec: 886,
    billedMinutes: 15,
    sourceType: 'local',
    status: '成功',
    createdAt: '2026-11-17 15:22:35',
    transcriptExcerpt:
      'We invite the Shenzhen subway network to have a workshop or something. And with the organization of the company, also have that kind of ability to coordinate cross-site...',
    fullTranscript: `We invite the Shenzhen engineering team to join the workshop on cross-site bilingual collaboration and real-time audio archiving.

During the session, regional leads walked through how live interpretation rooms hand over to post-meeting dual-track archives, allowing overseas field engineers to review exact audio segments and confirmed terminology without waiting for manual minutes.`,
    translatedSummary: 'Workshop invitation and cross-site engineering coordination.',
  },
];

export const INITIAL_REFERRAL_RECORDS: ReferralRecord[] = [
  {
    id: 'ref-1',
    inviteeName: '林岚 · 海防仓运营',
    contactMasked: 'lin***@vamx.ai',
    clickedAt: '2026-11-20 10:12:40',
    registeredAt: '2026-11-20 11:05:19',
    status: '已注册',
    rewardMinutes: 60,
  },
  {
    id: 'ref-2',
    inviteeName: '陈远 · 供应链总监',
    contactMasked: 'chen***@qq.com',
    clickedAt: '2026-11-16 14:21:09',
    registeredAt: '2026-11-16 14:35:02',
    status: '已开通专业版',
    rewardMinutes: 360,
  },
  {
    id: 'ref-3',
    inviteeName: 'Nguyen Minh',
    contactMasked: '191****140',
    clickedAt: '2026-11-12 09:05:11',
    registeredAt: '2026-11-12 09:18:45',
    status: '已注册',
    rewardMinutes: 60,
  },
  {
    id: 'ref-4',
    inviteeName: 'Elena Tan',
    contactMasked: 'ele***@163.com',
    clickedAt: '2026-11-08 17:52:20',
    registeredAt: '2026-11-08 18:03:10',
    status: '已注册',
    rewardMinutes: 60,
  },
];
