import {
  AuditLogEntry,
  InterpretationRoom,
  LangCode,
  RehearsalStep,
  SpecTask,
  SpeechLine,
} from '../types/vamx';

export const LANG_NAMES: Record<LangCode, string> = {
  zh: '中文',
  vi: '越南语',
  en: '英语',
};

export interface SubtitleLanguageItem {
  code: string;
  zh: string;
  en: string;
  vi: string;
  speechLocale: string;
  common?: boolean;
}

export const SUBTITLE_LANGUAGE_CATALOG: SubtitleLanguageItem[] = [
  { code: 'zh', zh: '中文', en: 'Chinese', vi: 'Tiếng Trung', speechLocale: 'zh-CN', common: true },
  { code: 'en', zh: '英语', en: 'English', vi: 'Tiếng Anh', speechLocale: 'en-US', common: true },
  { code: 'vi', zh: '越南语', en: 'Vietnamese', vi: 'Tiếng Việt', speechLocale: 'vi-VN', common: true },
  { code: 'ja', zh: '日语', en: 'Japanese', vi: 'Tiếng Nhật', speechLocale: 'ja-JP', common: true },
  { code: 'ko', zh: '韩语', en: 'Korean', vi: 'Tiếng Hàn', speechLocale: 'ko-KR', common: true },
  { code: 'th', zh: '泰语', en: 'Thai', vi: 'Tiếng Thái', speechLocale: 'th-TH' },
  { code: 'id', zh: '印度尼西亚语', en: 'Indonesian', vi: 'Tiếng Indonesia', speechLocale: 'id-ID' },
  { code: 'ms', zh: '马来语', en: 'Malay', vi: 'Tiếng Mã Lai', speechLocale: 'ms-MY' },
  { code: 'fr', zh: '法语', en: 'French', vi: 'Tiếng Pháp', speechLocale: 'fr-FR' },
  { code: 'de', zh: '德语', en: 'German', vi: 'Tiếng Đức', speechLocale: 'de-DE' },
  { code: 'es', zh: '西班牙语', en: 'Spanish', vi: 'Tiếng Tây Ban Nha', speechLocale: 'es-ES' },
  { code: 'pt', zh: '葡萄牙语', en: 'Portuguese', vi: 'Tiếng Bồ Đào Nha', speechLocale: 'pt-PT' },
  { code: 'it', zh: '意大利语', en: 'Italian', vi: 'Tiếng Ý', speechLocale: 'it-IT' },
  { code: 'ru', zh: '俄语', en: 'Russian', vi: 'Tiếng Nga', speechLocale: 'ru-RU' },
  { code: 'ar', zh: '阿拉伯语', en: 'Arabic', vi: 'Tiếng Ả Rập', speechLocale: 'ar-SA' },
  { code: 'tr', zh: '土耳其语', en: 'Turkish', vi: 'Tiếng Thổ Nhĩ Kỳ', speechLocale: 'tr-TR' },
  { code: 'hi', zh: '印地语', en: 'Hindi', vi: 'Tiếng Hindi', speechLocale: 'hi-IN' },
  { code: 'nl', zh: '荷兰语', en: 'Dutch', vi: 'Tiếng Hà Lan', speechLocale: 'nl-NL' },
  { code: 'ur', zh: '乌尔都语', en: 'Urdu', vi: 'Tiếng Urdu', speechLocale: 'ur-PK' },
  { code: 'nb', zh: '书面挪威语', en: 'Norwegian Bokmål', vi: 'Tiếng Na Uy', speechLocale: 'nb-NO' },
  { code: 'sv', zh: '瑞典语', en: 'Swedish', vi: 'Tiếng Thụy Điển', speechLocale: 'sv-SE' },
  { code: 'yue', zh: '粤语', en: 'Cantonese', vi: 'Tiếng Quảng Đông', speechLocale: 'zh-HK' },
];

export function getCatalogLangLabel(code: string, uiLocale: 'zh' | 'en' | 'vi' = 'zh'): string {
  const item = SUBTITLE_LANGUAGE_CATALOG.find((l) => l.code === code);
  if (!item) return code;
  return item[uiLocale] || item.zh;
}

export function getSpeechLocaleForLang(code: string): string {
  return SUBTITLE_LANGUAGE_CATALOG.find((l) => l.code === code)?.speechLocale || 'zh-CN';
}

export type NormalizedRoomLangMode = 'transcribe-only' | 'fixed' | 'multilingual' | 'bilingual';

export function normalizeRoomLanguageMode(room: InterpretationRoom): NormalizedRoomLangMode {
  if (room.humanInterpretationEnabled) return 'fixed';
  if (room.inputLanguageMode === 'transcribe-only') return 'transcribe-only';
  if (room.inputLanguageMode === 'bilingual') return 'bilingual';
  if (room.inputLanguageMode === 'multilingual' || room.inputLanguageMode === 'auto') {
    return 'multilingual';
  }
  if (room.inputLanguageMode === 'fixed') return 'fixed';
  const supported = (room.supportedSpeakerLanguages || []).filter((c) => c !== 'auto');
  return supported.length > 1 || (room.supportedSpeakerLanguages || []).includes('auto')
    ? 'multilingual'
    : 'fixed';
}

export function getRoomFixedInputLang(room: InterpretationRoom): string {
  const first = (room.supportedSpeakerLanguages || []).find((c) => c && c !== 'auto');
  return first || room.sourceLang || 'zh';
}

export function getRoomMultiLangs(room: InterpretationRoom): string[] {
  const list = (room.supportedSpeakerLanguages || []).filter((c) => c && c !== 'auto');
  return list.length > 0 ? list : ['zh', 'en', 'vi'];
}

export function getRoomBilingualPair(room: InterpretationRoom): [string, string] {
  if (room.bilingualPair && room.bilingualPair.length === 2 && room.bilingualPair[0] !== room.bilingualPair[1]) {
    return [room.bilingualPair[0], room.bilingualPair[1]];
  }
  const list = (room.supportedSpeakerLanguages || []).filter((c) => c && c !== 'auto');
  if (list.length >= 2 && list[0] !== list[1]) {
    return [list[0], list[1]];
  }
  return [room.sourceLang || 'zh', room.targetLang === room.sourceLang ? 'en' : room.targetLang || 'en'];
}

export function detectTextLangCode(text: string, fallback: string): string {
  const clean = text.trim();
  if (!clean) return fallback;
  if (/[\u3040-\u30ff]/.test(clean)) return 'ja';
  if (/[\uac00-\ud7af]/.test(clean)) return 'ko';
  if (/[\u0e00-\u0e7f]/.test(clean)) return 'th';
  if (/[\u0600-\u06ff]/.test(clean)) return 'ar';
  if (/[\u0400-\u04ff]/.test(clean)) return 'ru';
  if (/[\u4e00-\u9fff]/.test(clean)) return 'zh';
  if (/[ăâđêôơưĂÂĐÊÔƠƯáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/.test(clean)) {
    return 'vi';
  }
  if (/^[a-zA-Z0-9\s.,?!'"’—-]+$/.test(clean)) return 'en';
  return fallback;
}

export function formatRoomLanguageSummary(
  room: InterpretationRoom,
  uiLocale: 'zh' | 'en' | 'vi' = 'zh'
): string {
  const mode = normalizeRoomLanguageMode(room);
  if (mode === 'transcribe-only') {
    const src = getRoomFixedInputLang(room);
    return `仅转写(${getCatalogLangLabel(src, uiLocale)})`;
  }
  if (mode === 'bilingual') {
    const [a, b] = getRoomBilingualPair(room);
    return `${getCatalogLangLabel(a, uiLocale)} ↔ ${getCatalogLangLabel(b, uiLocale)}`;
  }
  if (mode === 'multilingual') {
    const langs = getRoomMultiLangs(room);
    return `多语(${langs.map((c) => getCatalogLangLabel(c, uiLocale)).join('/')}) · 听众自选`;
  }
  const src = getRoomFixedInputLang(room);
  const tgt = room.activeSubtitleLang || room.targetLang || 'en';
  return `${getCatalogLangLabel(src, uiLocale)} → ${getCatalogLangLabel(tgt, uiLocale)}`;
}

export const SPEECH_LINES: SpeechLine[] = [
  {
    id: 'line-asean-pro',
    name: '线路 A · 东盟中越低延迟专线',
    provider: 'VAMX 实时转译集群 (Singapore/Hanoi)',
    supportedPairs: ['zh→vi', 'vi→zh', 'en→vi', 'vi→en', 'zh→en', 'en→zh'],
    avgLatencyMs: 680,
    status: '可用',
  },
  {
    id: 'line-global-std',
    name: '线路 B · 全球多语通用线路',
    provider: 'VAMX 通用路由节点',
    supportedPairs: ['zh→vi', 'zh→en', 'en→zh', 'en→vi'],
    avgLatencyMs: 1120,
    status: '可用',
  },
];

export const REHEARSAL_SAMPLE_SENTENCES = [
  {
    id: 'sample-1',
    sourceText: '海防仓的验收改到 2026 年 12 月 4 日下午 3 点。',
    viTranslation: 'Việc nghiệm thu kho Hải Phòng được dời sang 3 giờ chiều ngày 4 tháng 12 năm 2026.',
    enTranslation: 'The inspection for the Haiphong warehouse has been rescheduled to 3:00 PM on December 4, 2026.',
    terms: ['海防仓 / kho Hải Phòng', '2026年12月4日下午3点'],
  },
  {
    id: 'sample-2',
    sourceText: '林岚负责在 12 月 3 日下班前发出双语清单。',
    viTranslation: 'Lâm Lam chịu trách nhiệm gửi danh sách song ngữ trước khi tan làm ngày 3 tháng 12.',
    enTranslation: 'Lin Lan is responsible for sending out the bilingual checklist before end of work on December 3.',
    terms: ['林岚 / Lâm Lam', '12月3日下班前', '双语清单'],
  },
  {
    id: 'sample-3',
    sourceText: '首批共 25 箱。',
    viTranslation: 'Lô đầu tiên gồm tổng cộng 25 thùng.',
    enTranslation: 'The first batch totals 25 boxes.',
    terms: ['25箱 / 25 thùng'],
  },
];

export const INITIAL_ROOMS: InterpretationRoom[] = [
  {
    id: 'room-v2-apac-launch',
    name: '2027 亚太产品发布会彩排（AI 多语字幕）',
    orgId: 'org-a',
    creatorName: '张明（主持人）',
    sourceLang: 'zh',
    targetLang: 'en',
    status: '直播中',
    inviteCode: '802711',
    shareShortCode: 'vx.io/apac27',
    entryOpen: true,
    audienceCaptionsEnabled: true,
    aiEnabled: true,
    aiFaultSimulated: false,
    humanInterpretationEnabled: false,
    subtitleLanguages: ['en', 'ja', 'vi', 'zh'],
    supportedSpeakerLanguages: ['zh', 'en', 'ja', 'vi'],
    activeSubtitleLang: 'en',
    speakerSeatLimit: 2,
    viewerPassword: '',
    speechLineId: 'line-asean-pro',
    speechLineName: '线路 A · 东盟中越低延迟专线',
    glossaryHints: ['VAMX', '亚太发布会', '多语字幕', '880ms'],
    notes: '默认 AI 多语字幕房间：主讲中文，开启英 / 日 / 越三路 AI 字幕，支持听众扫码免下载加入。',
    maxSeats: 60,
    activeAudienceCount: 18,
    createdAt: '2026-12-28 00:30',
    startedAt: '2026-12-28 00:45',
    inTrash: false,
    recordingNoticeRequired: true,
    accessPolicy: '公开邀请',
    activeSpeakerId: 'm-apac-aud-sp',
    activeInterpreterId: '',
    speakerRequests: [
      {
        id: 'sr-v2-pend-1',
        memberId: 'm-apac-aud-vn',
        requesterName: '阮氏明 · 胡志明市听众',
        requestedAt: '01:12',
        network: '5G',
        status: 'pending',
      },
      {
        id: 'sr-v2-pend-2',
        memberId: 'm-apac-aud-sg',
        requesterName: 'David Tan · 新加坡客户',
        requestedAt: '01:13',
        network: 'Wi-Fi',
        status: 'pending',
      },
      {
        id: 'sr-v2-active-1',
        memberId: 'm-apac-aud-sp',
        requesterName: '佐藤美咲 · 东京听众',
        requestedAt: '01:09',
        network: 'Wi-Fi',
        status: 'approved',
      },
      {
        id: 'sr-v2-ended-1',
        memberId: 'm-apac-aud-sz',
        requesterName: '王磊 · 深圳工厂主管',
        requestedAt: '01:05',
        network: '5G',
        status: 'ended',
      },
    ],
    members: [
      { id: 'm-apac-host', name: '张明（主持人）', role: '主持人', orgId: 'org-a', online: true, micReady: true, network: '有线', device: 'PC Chrome · 会议工作台' },
      { id: 'm-apac-sp', name: '林岚（产品主讲）', role: '发言人', orgId: 'org-a', online: true, micReady: true, network: 'Wi-Fi', device: 'MacBook Chrome · 近讲麦' },
      { id: 'm-apac-aud-sp', name: '佐藤美咲 · 东京听众', role: '发言人', orgId: 'org-a', online: true, micReady: true, network: 'Wi-Fi', device: 'iPhone Safari · 扫码连麦发言' },
      { id: 'm-apac-aud-vn', name: '阮氏明 · 胡志明市听众', role: '听众', orgId: 'org-a', online: true, micReady: false, network: '5G', device: 'Android Chrome · 申请发言中' },
      { id: 'm-apac-aud-sg', name: 'David Tan · 新加坡客户', role: '听众', orgId: 'org-a', online: true, micReady: false, network: 'Wi-Fi', device: 'iPad Safari · 申请发言中' },
      { id: 'm-apac-aud-sz', name: '王磊 · 深圳工厂主管', role: '听众', orgId: 'org-a', online: true, micReady: false, network: '5G', device: 'iPhone Safari · 扫码免下载入场' },
    ],
    preflight: [],
    utterances: [
      {
        id: 'utt-apac-1',
        timestampSec: 18,
        timeLabel: '00:18',
        speakerRole: '林岚（产品主讲）',
        interpreterName: 'AI 字幕引擎',
        sourceText: '欢迎各位参加 2027 亚太产品发布会彩排，全新工作台已收敛为四个核心入口。',
        detectedSourceLang: 'zh',
        draftTranslation: 'Welcome to the 2027 APAC Product Launch rehearsal. The new workspace is now streamlined to four core entries.',
        confirmedTranslation: 'Welcome to the 2027 APAC Product Launch rehearsal. The new workspace is now streamlined to four core entries.',
        translationsByLang: {
          en: 'Welcome to the 2027 APAC Product Launch rehearsal. The new workspace is now streamlined to four core entries.',
          ja: '2027年APAC製品発表会のリハーサルへようこそ。新しいワークスペースは4つの主要入口に集約されました。',
          vi: 'Chào mừng quý vị đến với buổi tổng duyệt Ra mắt Sản phẩm APAC 2027. Không gian làm việc mới đã tinh gọn còn 4 mục chính.',
          zh: '欢迎各位参加 2027 亚太产品发布会彩排，全新工作台已收敛为四个核心入口。',
        },
        status: 'confirmed',
        terminologyMatched: ['APAC'],
      },
      {
        id: 'utt-apac-2',
        timestampSec: 64,
        timeLabel: '01:04',
        speakerRole: '林岚（产品主讲）',
        interpreterName: 'AI 字幕引擎',
        sourceText: '会中与会后体验全面解耦，中英日越四语流式字幕 P95 延迟已压至 880 毫秒以内。',
        detectedSourceLang: 'zh',
        draftTranslation: 'Live and post-meeting workflows are now fully decoupled, with P95 streaming caption latency under 880ms across ZH, EN, JA, and VI.',
        confirmedTranslation: 'Live and post-meeting workflows are now fully decoupled, with P95 streaming caption latency under 880ms across ZH, EN, JA, and VI.',
        translationsByLang: {
          en: 'Live and post-meeting workflows are now fully decoupled, with P95 streaming caption latency under 880ms across ZH, EN, JA, and VI.',
          ja: '会議中と会議後のワークフローは完全に分離され、日中英越4言語のP95字幕遅延は880ms未満に抑えられました。',
          vi: 'Quy trình trong và sau cuộc họp đã được tách biệt hoàn toàn, độ trễ phụ đề P95 cho 4 ngôn ngữ dưới 880ms.',
          zh: '会中与会后体验全面解耦，中英日越四语流式字幕 P95 延迟已压至 880 毫秒以内。',
        },
        status: 'confirmed',
        terminologyMatched: ['880ms'],
      },
      {
        id: 'utt-apac-3',
        timestampSec: 102,
        timeLabel: '01:07',
        speakerRole: '王磊 · 深圳工厂主管（听众上麦）',
        interpreterName: 'AI 字幕引擎',
        sourceText: '我是现场听众，刚申请上麦想问一下：会议结束后听众还能在手机端查看双语纪要和思维导图吗？',
        detectedSourceLang: 'zh',
        draftTranslation: 'Speaking from the audience: after the meeting ends, can attendees still view the bilingual summary and mind map on mobile?',
        confirmedTranslation: 'Speaking from the audience: after the meeting ends, can attendees still view the bilingual summary and mind map on mobile?',
        translationsByLang: {
          en: 'Speaking from the audience: after the meeting ends, can attendees still view the bilingual summary and mind map on mobile?',
          ja: '聴衆から質問です。会議終了後、モバイルからバイリンガル議事録とマインドマップを閲覧できますか？',
          vi: 'Tôi là khán giả xin hỏi: sau khi họp kết thúc, người nghe có xem lại biên bản song ngữ và sơ đồ tư duy trên điện thoại được không?',
          zh: '我是现场听众，刚申请上麦想问一下：会议结束后听众还能在手机端查看双语纪要和思维导图吗？',
        },
        status: 'confirmed',
        terminologyMatched: ['思维导图'],
      },
      {
        id: 'utt-apac-4',
        timestampSec: 138,
        timeLabel: '01:10',
        speakerRole: '佐藤美咲 · 东京听众（听众上麦）',
        interpreterName: 'AI 字幕引擎',
        sourceText: '東京から質問です。会議後の詳細ページで「原文のみ」と「日本語訳のみ」をワンクリックで切り替えられますか？',
        detectedSourceLang: 'ja',
        draftTranslation: 'Question from Tokyo: on the post-meeting detail page, can we switch between Original Only and Japanese Only with one click?',
        confirmedTranslation: 'Question from Tokyo: on the post-meeting detail page, can we switch between Original Only and Japanese Only with one click?',
        translationsByLang: {
          zh: '东京听众提问：在会后详情页里，可以一键切换「仅原文」和「仅日文译文」吗？',
          en: 'Question from Tokyo: on the post-meeting detail page, can we switch between Original Only and Japanese Only with one click?',
          ja: '東京から質問です。会議後の詳細ページで「原文のみ」と「日本語訳のみ」をワンクリックで切り替えられますか？',
          vi: 'Câu hỏi từ Tokyo: ở trang chi tiết sau họp, có thể chuyển một chạm giữa Chỉ bản gốc và Chỉ tiếng Nhật không?',
        },
        status: 'confirmed',
        terminologyMatched: ['原文のみ'],
      },
    ],
    tracks: {
      original: { trackType: 'original', lang: 'zh', label: '原声轨 · 中文', durationSec: 180, segments: [{ id: 'tr-apac-o1', startSec: 0, endSec: 180, status: '可用', label: '发布会主讲原声' }] },
      interpreted: { trackType: 'interpreted', lang: 'en', label: '译音轨 · 英语 AI 播报', durationSec: 180, segments: [{ id: 'tr-apac-i1', startSec: 0, endSec: 180, status: '可用', label: 'AI 同步播报轨' }] },
    },
  },
  {
    id: 'room-v2-asean-ops',
    name: '东盟跨境运营月度大会（中越人工同传）',
    orgId: 'org-a',
    creatorName: '李哲（主持人）',
    sourceLang: 'zh',
    targetLang: 'vi',
    status: '待开始',
    inviteCode: '519420',
    shareShortCode: 'vx.io/asean27',
    entryOpen: true,
    audienceCaptionsEnabled: true,
    aiEnabled: true,
    aiFaultSimulated: false,
    humanInterpretationEnabled: true,
    subtitleLanguages: ['vi', 'zh', 'en'],
    supportedSpeakerLanguages: ['zh', 'vi'],
    activeSubtitleLang: 'vi',
    speakerSeatLimit: 3,
    viewerPassword: '',
    speechLineId: 'line-asean-pro',
    speechLineName: '线路 A · 东盟中越低延迟专线',
    glossaryHints: ['海防仓', '自动化设备', '72小时温升', '阮文雄'],
    notes: '彩排准备中：配置主持人、发言人、主译员、替补译员 4 类协作角色及测试听众。',
    maxSeats: 40,
    activeAudienceCount: 6,
    createdAt: '2026-12-27 19:20',
    inTrash: false,
    recordingNoticeRequired: true,
    accessPolicy: '公开邀请',
    activeSpeakerId: 'm-as-sp',
    activeInterpreterId: 'm-as-int1',
    members: [
      { id: 'm-as-host', name: '李哲（主持人）', role: '主持人', orgId: 'org-a', online: true, micReady: true, network: '有线', device: 'PC Chrome · 会议工作台' },
      { id: 'm-as-sp', name: '陈思（发言人）', role: '发言人', orgId: 'org-a', online: true, micReady: true, network: 'Wi-Fi', device: 'MacBook Chrome 浏览器' },
      { id: 'm-as-int1', name: '范清恒（主译员）', role: '主译员', orgId: 'org-a', online: true, micReady: true, network: '有线', device: 'PC 译员席 · 降噪耳麦' },
      { id: 'm-as-int2', name: '阮氏明（替补译员）', role: '替补译员', orgId: 'org-a', online: true, micReady: true, network: 'Wi-Fi', device: 'PC 浏览器 · 待命接棒' },
      { id: 'm-as-aud', name: '海防仓运营学员', role: '听众', orgId: 'org-a', online: true, micReady: false, network: '5G', device: 'iPhone Safari · 扫码免下载入场' },
    ],
    preflight: [],
    utterances: [
      {
        id: 'utt-as-1',
        timestampSec: 12,
        timeLabel: '00:12',
        speakerRole: '陈思（发言人）',
        interpreterName: '范清恒（主译员）',
        sourceText: '彩排测试：今天重点过一遍海防仓二期剩余 2 台设备的视觉传感器复检计划。',
        detectedSourceLang: 'zh',
        draftTranslation: 'Kiểm thử diễn tập: hôm nay chúng ta rà soát kế hoạch kiểm tra lại cảm biến hình ảnh của 2 thiết bị còn lại giai đoạn 2 tại kho Hải Phòng.',
        confirmedTranslation: 'Kiểm thử diễn tập: hôm nay rà soát kế hoạch hiệu chỉnh cảm biến hình ảnh cho 2 thiết bị còn lại tại kho Hải Phòng.',
        status: 'confirmed',
        terminologyMatched: ['海防仓'],
      },
    ],
    tracks: {
      original: { trackType: 'original', lang: 'zh', label: '原声轨 · 中文', durationSec: 60, segments: [{ id: 'tr-as-o1', startSec: 0, endSec: 60, status: '可用', label: '彩排原声测试' }] },
      interpreted: { trackType: 'interpreted', lang: 'vi', label: '译音轨 · 越南语（人工）', durationSec: 60, segments: [{ id: 'tr-as-i1', startSec: 0, endSec: 60, status: '可用', label: '主译员接管轨' }] },
    },
  },
  {
    id: 'room-v2-sg-compliance',
    name: '新加坡数据合规培训会（已结束归档）',
    orgId: 'org-a',
    creatorName: '周敏（法务合规）',
    sourceLang: 'zh',
    targetLang: 'en',
    status: '已发布',
    inviteCode: '330841',
    shareShortCode: 'vx.io/sg-comp',
    entryOpen: false,
    audienceCaptionsEnabled: true,
    aiEnabled: true,
    aiFaultSimulated: false,
    humanInterpretationEnabled: true,
    subtitleLanguages: ['en', 'zh'],
    supportedSpeakerLanguages: ['zh', 'en'],
    activeSubtitleLang: 'en',
    sharedWithMe: true,
    sharedCollaborators: ['周敏（法务合规）', 'Elena Tan（同传译员）'],
    speechLineId: 'line-global-general',
    speechLineName: '线路 B · 全球多语通用线路',
    glossaryHints: ['PDPA', 'ap-southeast-1', '99.95% SLA'],
    notes: '已结束归档房间：保留历史参会成员、审阅译文与 AI 纪要，只读查看不可再开麦。',
    maxSeats: 30,
    activeAudienceCount: 0,
    createdAt: '2026-12-23 10:00',
    startedAt: '2026-12-23 10:05',
    endedAt: '2026-12-23 10:52',
    archivedAt: '2026-12-23 11:10',
    transcriptReviewed: true,
    minutesReviewed: true,
    inTrash: false,
    recordingNoticeRequired: true,
    accessPolicy: '仅组织成员',
    activeSpeakerId: '',
    activeInterpreterId: '',
    members: [
      { id: 'm-sg-host', name: '周敏（法务合规）', role: '主持人', orgId: 'org-a', online: false, micReady: false, network: '有线', device: 'PC Chrome · 会议工作台' },
      { id: 'm-sg-int', name: 'Elena Tan（同传译员）', role: '主译员', orgId: 'org-a', online: false, micReady: false, network: 'Wi-Fi', device: 'MacBook Chrome 浏览器' },
    ],
    preflight: [],
    utterances: [
      {
        id: 'utt-sg-1',
        timestampSec: 45,
        timeLabel: '00:45',
        speakerRole: '周敏（法务合规）',
        interpreterName: 'Elena Tan（同传译员）',
        sourceText: '面向新加坡企业客户时，必须明确音频数据驻留在 ap-southeast-1 区域，且支持组织级一键撤销分享。',
        detectedSourceLang: 'zh',
        draftTranslation: 'For Singapore enterprise clients, audio data must reside in ap-southeast-1 with org-level instant share revocation.',
        confirmedTranslation: 'For Singapore enterprise clients, we must confirm audio data residency in ap-southeast-1 with instant share revocation.',
        status: 'confirmed',
        terminologyMatched: ['ap-southeast-1'],
      },
    ],
    tracks: {
      original: { trackType: 'original', lang: 'zh', label: '原声轨 · 中文', durationSec: 2820, segments: [{ id: 'tr-sg-o1', startSec: 0, endSec: 2820, status: '可用', label: '完整培训原声' }] },
      interpreted: { trackType: 'interpreted', lang: 'en', label: '译音轨 · 英语（归档）', durationSec: 2820, segments: [{ id: 'tr-sg-i1', startSec: 0, endSec: 2820, status: '可用', label: '完整同传译音' }] },
    },
    minutes: {
      version: 1,
      status: '已发布',
      generatedAt: '2026-12-23 11:05',
      publishedAt: '2026-12-23 11:10',
      textVersionUsed: 'v1.0 审阅定稿',
      summary: '完成新加坡 PDPA 与金融客户数据驻留培训，确认 ap-southeast-1 区域部署、99.95% SLA 说明口径及分享链接即时撤销流程。',
      topics: ['PDPA 与数据驻留', 'SLA 口径对齐', '分享撤销规范'],
      keyConclusions: [
        { conclusion: '新加坡企业客户音频默认驻留 ap-southeast-1 节点', sourceTimestamp: '00:45', sourceSegmentId: 'utt-sg-1' },
      ],
      actionItems: [
        { task: '更新新加坡金融客户合规 FAQ 与确认函模板', owner: '周敏', deadline: '2027-01-01', quantityOrDetail: '含数据驻留与分享撤销说明', sourceTimestamp: '00:45', sourceSegmentId: 'utt-sg-1', sourceQuote: '必须明确音频数据驻留在 ap-southeast-1 区域' },
      ],
    },
  },
];

export const INITIAL_SPEC_TASKS: SpecTask[] = [
  // 后端 B01-B08
  {
    id: 'B01',
    terminal: '后端',
    priority: 'P0',
    title: '环境与语向',
    existing: '房间能力探测、账号翻译线路和语言对校验。',
    todo: '在联调环境核对房间、双轨录音、翻译任务、账号线路及听众字幕迁移。记录版本和中译越可用线路。',
    dependencies: '数据库、member、gateway、LiveKit、AI 账号额度。',
    acceptance: '登录建房可选 zh → vi，目标环境能分辨 RTC、AI、字幕能力开关。有两条可选线路时，改偏好后新房切换，原房线路保持。',
    done: true,
  },
  {
    id: 'B02',
    terminal: '后端',
    priority: 'P0',
    title: '入场与换人',
    existing: '六位码、录制告知、限流与验证码，角色指派、暂停、移除。',
    todo: '回归入口关闭、轮换邀请码、成员移除及暂停换译员。供两端映射错误原因。',
    dependencies: 'B01，测试组织、访客与第二个组织账号。',
    acceptance: '关闭入口时拒绝新访客，重置后旧码失效。换人后新译员可发译音，原译员原有发布权限撤回。',
    done: true,
  },
  {
    id: 'B03',
    terminal: '后端',
    priority: 'P0',
    title: '双轨与诊断',
    existing: '原声和译音独立 RTC，会话续期及媒体诊断。',
    todo: '验证跨网 TURN、长连接和断线恢复。汇总房间、音轨、客户端连接状态与错误码。',
    dependencies: 'B01、B02，异网设备、联调网关和 TURN。',
    acceptance: '听众双轨可订阅、无发布权限。发言人和译员各发对应轨。暂停与恢复后无残留旧声。',
    done: false,
  },
  {
    id: 'B04',
    terminal: '后端',
    priority: 'P0',
    title: '字幕与重译',
    existing: 'AI 草稿、确认稿、翻译任务重试及听众授权。',
    todo: '核对中译越术语试句、任务状态与字幕撤权回归。检查临时 AI 故障时正文和音频状态。',
    dependencies: 'B01、B03，可用中译越线路、听众字幕迁移。',
    acceptance: '开启 AI 时能看到草稿与确认译文状态。撤权清除听众字幕且音频持续。AI 失败时真人双轨照常。',
    done: false,
  },
  {
    id: 'B05',
    terminal: '后端',
    priority: 'P0',
    title: '录音与归档',
    existing: '双轨分段录音、房间记录、短期回放凭证和回收站。',
    todo: '核对录音收尾及续接，补齐分轨状态、缺段与失败重试反馈。',
    dependencies: 'B02、B03、B04，私有录音存储。',
    acceptance: '结束后创建人可回放两轨并分页看确认文本。异常分轨可定位缺段，访客和其他组织账号访问被拒绝。',
    done: false,
  },
  {
    id: 'B06',
    terminal: '后端',
    priority: 'P1',
    title: '检索与产物',
    existing: '房间名检索。独立录音模块已有导出和 AI 总结。',
    todo: '接入房间全文索引、按时间点定位、异步导出和纪要版本。将删除与文件、共享和索引联动。',
    dependencies: 'B05，录音产物服务、受控存储、纪要模型。',
    acceptance: '正文命中能跳到时间点。相同生成请求合并。DOCX／TXT／SRT 正确，纪要逐项可回溯，删除后旧链接失效。',
    done: false,
  },
  {
    id: 'B07',
    terminal: '后端',
    priority: 'P1',
    title: '组织治理',
    existing: '公司和创建人隔离，已有员工与角色基础。',
    todo: '新增房间授权、保留策略、审计及分组织用量统计。定义听众分钟去重和模型用量口径。',
    dependencies: 'B02、B05、B06，组织权限和留存策略。',
    acceptance: '内容授权与用量看板分权。可查访问策略变更、导出及删除记录，数据跨公司隔离。',
    done: false,
  },
  {
    id: 'B08',
    terminal: '后端',
    priority: 'P2',
    title: '多目标语',
    existing: '单房间一组语言、一个译员席位。',
    todo: '加目标语频道，每频道独立授权、音轨、字幕、归档与用量。',
    dependencies: 'B03、B04、B05，P0／P1 数据。',
    acceptance: '一轨原声供两个译员频道使用。单频道停启仅影响本频道，容量另行验收。',
    done: false,
  },
  // PC W01-W07
  {
    id: 'W01',
    terminal: 'PC 端',
    priority: 'P0',
    title: '建房与邀请',
    existing: '同声传译室、房间列表、建房、邀请码和公开加入链接。',
    todo: '复测中译越创建及列表。补齐能力未就绪、目标语无效、入口关闭和邀请码失效反馈。',
    dependencies: 'B01、B02，PC 工作台和公开加入地址。',
    acceptance: '主持人能建中译越房并复制邀请。无登录浏览器打开后到达对应房间，确认录制告知后可加入。',
    done: true,
  },
  {
    id: 'W02',
    terminal: 'PC 端',
    priority: 'P0',
    title: '会前检查',
    existing: '设备检测、试录回放、测试音、服务和信令检查。',
    todo: '把角色在线、设备、连通性和跨网试收纳入自检清单。区分信令可达与实测有声。',
    dependencies: 'W01、B03，实际麦克风、耳机和异网听众。',
    acceptance: '能定位麦克风拒绝、测试音不可闻和服务不可达。演练结果明确记录原声及译音可听。',
    done: false,
  },
  {
    id: 'W03',
    terminal: 'PC 端',
    priority: 'P0',
    title: '会中控场',
    existing: '指派人员、应急暂停、开关入场、移除与广播诊断。',
    todo: '回归指定发言人与译员的控制权限。补清楚静音、等待开麦、重连、切换设备和换人提示。',
    dependencies: 'B02、B03、W02，第二位译员。',
    acceptance: '主持人可应急暂停并指派替补。发言人恢复广播后，新译音恢复，主动暂停的听众仍暂停。',
    done: false,
  },
  {
    id: 'W04',
    terminal: 'PC 端',
    priority: 'P0',
    title: '字幕与展示',
    existing: '译员 AI 面板、原译文、单句重译。听众字幕有全屏、独立窗和浮窗。',
    todo: '校验越南语变音符号、确认稿替换及听众授权。统一字幕撤权和 AI 异常提示。',
    dependencies: 'B04、W03，PC 支持的浏览器。',
    acceptance: '确认稿更新时单句无重复。撤权后听众正文和浮窗字幕清除，原声、译音保持播放。',
    done: false,
  },
  {
    id: 'W05',
    terminal: 'PC 端',
    priority: 'P0',
    title: '历史回放',
    existing: '房间名称／状态检索，历史详情、双轨播放和回收站。',
    todo: '把各轨收尾、缺段及补译失败状态映射到历史详情。补刷新与重试反馈。',
    dependencies: 'B05、W03、W04。',
    acceptance: '已结束房间能按标题找到。两轨可分别播放，文本分页追加无重复，缺段有明确提示。',
    done: false,
  },
  {
    id: 'W06',
    terminal: 'PC 端',
    priority: 'P1',
    title: '成果与管理',
    existing: '录音资产有总结导出，现有组织与角色管理。',
    todo: '新增会议全文检索、录音定位、纪要审核与导出。接入组织策略、审计和用量看板。',
    dependencies: 'B06、B07、W05，权限矩阵。',
    acceptance: '检索可跳文本和录音。审核后可导出授权版本。无导出权限的成员无法下载，审计可查。',
    done: false,
  },
  {
    id: 'W07',
    terminal: 'PC 端',
    priority: 'P2',
    title: '频道操作',
    existing: '现有双轨监听及字幕展示。',
    todo: '加入频道管理、译员分配、选语和按频道查看质量。',
    dependencies: 'B08、W03、W04。',
    acceptance: '开启或暂停一个目标语，其他频道的音频及字幕持续，切换后显示对应语种。',
    done: false,
  },
  // 手机端 M01-M07
  {
    id: 'M01',
    terminal: '手机端',
    priority: 'P0',
    title: '邀请入场',
    existing: 'App 同传室、邀请链接或邀请码加入、最近房间。',
    todo: '回归微信内置页、系统浏览器、App 分别加入。补齐邀请码失效、入口关闭、房间结束和升级提示。',
    dependencies: 'B01、B02、W01，发布入口与当前 App 包。',
    acceptance: '访客无登录可入场，无需麦克风权限。相同链接命中同一房间。失败时提供对应原因和可用下一步。',
    done: true,
  },
  {
    id: 'M02',
    terminal: '手机端',
    priority: 'P0',
    title: '默认收听',
    existing: '默认译音，可选原声与混音，有主动暂停及播放解锁。',
    todo: '覆盖 LiveKit 接收、自动播放失败、切轨、蓝牙耳机路由和暂停恢复。按端说明音量能力。',
    dependencies: 'B03、M01、W03，iOS／Android 和实物耳机。',
    acceptance: '默认只听越南语译音。选择原声听中文，混音可验证两轨。主动暂停后切轨、重连或返回前台均保持暂停。',
    done: false,
  },
  {
    id: 'M03',
    terminal: '手机端',
    priority: 'P0',
    title: '弱网与后台',
    existing: 'App 原生音频组件，H5 前台重连与单轨系统播放能力。',
    todo: '按机型验证切网、锁屏、来电、音频抢占和回前台。旧包及 H5 播放受限时提示恢复步骤。',
    dependencies: 'B03、M02，手机、移动网络、具备原生组件的包。',
    acceptance: '可恢复场景在网络恢复后接续直播。需手动恢复时入口可见。逐个记录 App、Safari、Chrome、微信结果。',
    done: false,
  },
  {
    id: 'M04',
    terminal: '手机端',
    priority: 'P0',
    title: '听众字幕',
    existing: '授权后原文／译文／双语、草稿开关、字体和前台大字幕。',
    todo: '验证中越文字、授权撤回、退出大字幕、连接恢复及返回最新。',
    dependencies: 'B04、M02、W04。',
    acceptance: '撤权后字幕和大字幕展示清除，译音不中断。再次授权后正常订阅，语种和显示设置正确。',
    done: false,
  },
  {
    id: 'M05',
    terminal: '手机端',
    priority: 'P0',
    title: '移动角色与历史',
    existing: '移动角色工作区、设备预检、私有历史和双轨播放。',
    todo: '在支持的原生包检查开麦、静音、录制与回放。历史显示收尾和缺段，验证旧包引导。',
    dependencies: 'B03、B05、M03，原生组件和测试账号。',
    acceptance: '移动发言或译音可在异网收到。创建人可查两轨和文本，访客无会后访问权限。',
    done: false,
  },
  {
    id: 'M06',
    terminal: '手机端',
    priority: 'P1',
    title: '会后成果',
    existing: '独立录音模块有总结与文件分享导出。',
    todo: '接入同传会议检索、回听定位、纪要审阅与授权链接。',
    dependencies: 'B06、B07、M05、W06。',
    acceptance: '手机可查看与 PC 相同的已发布纪要。登录与权限变化后重新校验，失效链接有明确反馈。',
    done: false,
  },
  {
    id: 'M07',
    terminal: '手机端',
    priority: 'P2',
    title: '听众选语',
    existing: '已有原声、译音和混音切换。',
    todo: '将单译音选择扩展为目标语频道，保存选择并处理频道停播。',
    dependencies: 'B08、M02、M04。',
    acceptance: '选越南语仅收到对应目标语轨及字幕，切换频道和断线恢复后选择正确。',
    done: false,
  },
];

export const INITIAL_REHEARSAL_STEPS: RehearsalStep[] = [
  {
    id: 'S01',
    phase: '会前与会中',
    title: '环境就绪',
    actors: '后端与测试',
    action: '核对 B01 房间与线路能力、V19 双轨迁移、V20 翻译任务、V25 账号线路和 V26 听众字幕。确认 RTC 跨网连通。',
    expectedEvidence: '记录能力结果，源语 zh、目标语 vi。确认实际安装包包含原生音频组件。',
    status: '通过',
    measuredValue: 'zh→vi 线路 A 就绪 · V26 已迁移',
    evidenceNote: '联调环境探测正常，双轨 TURN 可达。',
    owner: '后端负责人',
  },
  {
    id: 'S02',
    phase: '会前与会中',
    title: '创建与入场',
    actors: '主持人及听众',
    action: '建房命名「中译越培训彩排」，选中文 → 越南语。复制邀请，无登录听众确认录制告知后入场，核查字幕默认关闭。',
    expectedEvidence: '进入同一待开始房间。听众无麦克风权限弹窗。',
    status: '通过',
    measuredValue: '入场耗时 1.1s · 字幕默认关闭',
    evidenceNote: '6位码 842916 验证入场，无录音权限弹窗。',
    owner: 'PC / 手机端',
  },
  {
    id: 'S03',
    phase: '会前与会中',
    title: '指派与试音',
    actors: '主持人与发声者',
    action: '主持人指派发言人、主译员。各自测麦克风和输出，听众确认测试音。发言人开播，双方开麦。',
    expectedEvidence: '译员听中文原声，听众默认听越南语译音。验原声与混音，留两轨有声时间点。',
    status: '待测',
    measuredValue: '待实测首帧 P95 ≤ 3s',
    evidenceNote: '可在「会议工作台」点击开始广播并试音验证',
    owner: '主持人 / 测试',
  },
  {
    id: 'S04',
    phase: '会前与会中',
    title: 'AI 与字幕',
    actors: '译员与主持人',
    action: '译员开启 AI，主持人开启听众字幕。发言人试讲样例三句，记录终句至确认译文可见耗时，随后撤权再开启。',
    expectedEvidence: '文本含「kho Hải Phòng」和「25 thùng」。撤权 2s 内清除字幕、音频持续。',
    status: '待测',
    measuredValue: '待测终句延迟 P95 ≤ 5s',
    evidenceNote: '可在工作台触发试讲并切换听众字幕授权',
    owner: '译员 / PC',
  },
  {
    id: 'S05',
    phase: '会前与会中',
    title: '移动端中断',
    actors: '听众与记录人',
    action: '原生 App 锁屏回前台、Wi-Fi 切 5G、来电抢占；H5 测单轨/混音与主动暂停后切网。',
    expectedEvidence: '恢复出声 P95 ≤ 8s，主动暂停在重连后保持。',
    status: '待测',
    measuredValue: '待测恢复耗时',
    evidenceNote: '可在「听众端体验」移动端模拟器验证切网与主动暂停',
    owner: '手机端 / 测试',
  },
  {
    id: 'S06',
    phase: '会前与会中',
    title: '换译员与恢复',
    actors: '主持人与发言人',
    action: '主持人应急暂停，指派替补并确认监听。发言人恢复，替补译出标记句「首批共 25 箱」，再复测手机端开麦。',
    expectedEvidence: '听众收新译员译音，原译员发布权撤回；主动暂停听众保持暂停。',
    status: '待测',
    measuredValue: '待记录换人接管时间点',
    evidenceNote: '可在工作台触发「应急暂停并换译员」',
    owner: '主持人 / 替补',
  },
  {
    id: 'S07',
    phase: '会前与会中',
    title: 'AI 降级',
    actors: '译员与测试',
    action: '关闭 AI 验证音频独立，随后恢复；在联调环境模拟临时 AI 故障及整句重试。',
    expectedEvidence: '真人两轨持续有声，已有确认文本保留，AI 状态明确。',
    status: '待测',
    measuredValue: '待验证 AI 故障隔离',
    evidenceNote: '可在工作台触发「模拟 AI 故障」',
    owner: '译员 / 后端',
  },
  {
    id: 'S08',
    phase: '会前与会中',
    title: '入口与撤权',
    actors: '主持人与测试',
    action: '关闭入口后新访客试加；重开并轮换邀请码验证旧/新码；移除测试听众核查媒体及字幕访问。',
    expectedEvidence: '关闭时拒绝加入，旧码失效、新码可入；移除后媒体与字幕停止。',
    status: '待测',
    measuredValue: '待验证撤权链路',
    evidenceNote: '可在工作台操作入口开关与轮换邀请码',
    owner: '主持人 / 后端',
  },
  {
    id: 'S09',
    phase: '会后与放行',
    title: '结束与归档',
    actors: '主持人与后端',
    action: '结束会议，用创建账号按房间名检索，刷新收尾项，回放原声与译音，核对换译员前后片段。',
    expectedEvidence: '状态为已结束，双轨可播放，文本分页无重复，缺段明确提示。',
    status: '待测',
    measuredValue: '待执行结束与双轨回放',
    evidenceNote: '可在「会后归档」查看双轨播放器',
    owner: 'PC / 后端',
  },
  {
    id: 'S10',
    phase: '会后与放行',
    title: '归档权限',
    actors: '后端与测试',
    action: '用访客、原译员及组织 B 账号尝试查看房间档案；用独立演练房测回收站恢复。',
    expectedEvidence: '仅创建人可访问 P0 档案；演练房可恢复且权限校验准确。',
    status: '待测',
    measuredValue: '待验证跨公司隔离',
    evidenceNote: '可切换顶部账号视角至「组织 B」或「访客」核验',
    owner: '后端 / 测试',
  },
  {
    id: 'S11',
    phase: '会后与放行',
    title: '检索与纪要 (P1)',
    actors: '主持人与测试',
    action: '全文搜「海防仓」定位正文与录音；生成、编辑并发布纪要，导出 DOCX/TXT/SRT。',
    expectedEvidence: '导出分段与时标正确，待办负责人/期限回溯原文，失效链接被拒。',
    status: '待测',
    measuredValue: 'P1 验收项',
    evidenceNote: '可在「会后归档」搜海防仓并生成导出',
    owner: 'PC / 手机 / 后端',
  },
  {
    id: 'S12',
    phase: '会后与放行',
    title: '组织审核 (P1)',
    actors: '管理员与测试',
    action: '查房间用量、角色变更与导出审计；验证组织 B 隔离及删除后链接/索引同步失效。',
    expectedEvidence: '看板关联该测试房用量，删除后索引无命中，审计留痕完整。',
    status: '待测',
    measuredValue: 'P1 验收项',
    evidenceNote: '可在「组织与线路」查看审计日志与用量看板',
    owner: '管理员 / 后端',
  },
];

export const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'aud-v2-1',
    timestamp: '2026-12-28 00:45:10',
    orgId: 'org-a',
    actor: '张明（主持人）',
    actionType: '建房与配置',
    roomName: '2027 亚太产品发布会彩排（AI 多语字幕）',
    detail: '开启英 / 日 / 越 3 路 AI 字幕，允许听众扫码免下载加入。',
  },
  {
    id: 'aud-v2-2',
    timestamp: '2026-12-27 19:22:04',
    orgId: 'org-a',
    actor: '李哲（主持人）',
    actionType: '角色指派与换人',
    roomName: '东盟跨境运营月度大会（中越人工同传）',
    detail: '指派范清恒为主译员、阮氏明为替补译员。',
  },
  {
    id: 'aud-v2-3',
    timestamp: '2026-12-23 11:10:00',
    orgId: 'org-a',
    actor: '周敏（法务合规）',
    actionType: '导出与分享',
    roomName: '新加坡数据合规培训会（已结束归档）',
    detail: '发布归档纪要 v1.0 并共享给相关协作者（只读）。',
  },
];

export const APPENDIX_MATERIALS = [
  {
    code: 'A',
    side: '后端',
    branch: 'master · 219cbe0ac7',
    files: 'docs/interpretation-rooms.zh-CN.md · InterpretationController.java / InterpretationService.java / InterpretationTrashService.java',
    scope: '房间生命周期、角色、媒体权限、房间分页、历史记录和回收站。',
  },
  {
    code: 'B',
    side: 'PC',
    branch: 'website/vamx · c95f653f95',
    files: 'src/views/interpretation/index.vue · RoomRecords.vue · AudioPreflightView.vue',
    scope: '工作台、听众页、设备预检和房间历史。',
  },
  {
    code: 'C',
    side: '手机',
    branch: 'main · 72c1f9cd55',
    files: 'apps/recorder/src/interpretation/InterpretationRoom.tsx · RoomRecords.tsx · listener.ts · native-room.ts',
    scope: '移动邀请、双轨收听、原生音频、恢复逻辑和历史。',
  },
  {
    code: 'D',
    side: '后端',
    branch: 'master · 219cbe0ac7',
    files: 'docs/interpretation-translation-tasks.zh-CN.md · docs/translation/account-speech-lines.zh-CN.txt',
    scope: '整句任务、失败重试、会后补译及线路按房间绑定。',
  },
  {
    code: 'E',
    side: '后端',
    branch: 'master · 219cbe0ac7',
    files: 'docs/translation/interpretation-audience-captions.zh-CN.txt · docs/translation/share-background-speech.zh-CN.md',
    scope: '听众实时字幕及 V26 迁移、独立分享 H5 后台朗读与短地址/访问密码。',
  },
  {
    code: 'F',
    side: '全端复用',
    branch: 'master / website/vamx / main',
    files: 'MemberCommonController.java · summary-generation.ts · export.ts · admin/employeeDep/ & roleAuth/',
    scope: '录音资产纪要和文件导出、现有员工及角色管理可复用。',
  },
  {
    code: 'G',
    side: '压测基线',
    branch: 'master · 219cbe0ac7',
    files: 'docs/testing/live-share-load-200-2026-11-08/README.zh-CN.md',
    scope: '200 连接压测环境（198 协议客户端 + 2 真实浏览器）、传输与页面可见延迟基线。',
  },
];
