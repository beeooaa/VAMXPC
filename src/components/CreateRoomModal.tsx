import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  ChevronDown,
  Headphones,
  Lock,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import {
  SPEECH_LINES,
  SUBTITLE_LANGUAGE_CATALOG,
  getCatalogLangLabel,
} from '../data/vamxSpec';
import { useI18n } from '../i18n/I18nContext';
import { InterpretationRoom, LangCode } from '../types/vamx';

interface CreateRoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultSpeechLineId: string;
  onCreateRoom: (room: InterpretationRoom) => void;
}

const VALID_PAIRS: Array<{ src: LangCode; tgt: LangCode }> = [
  { src: 'zh', tgt: 'vi' },
  { src: 'vi', tgt: 'zh' },
  { src: 'zh', tgt: 'en' },
  { src: 'en', tgt: 'zh' },
  { src: 'en', tgt: 'vi' },
  { src: 'vi', tgt: 'en' },
];

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({
  isOpen,
  onClose,
  defaultSpeechLineId,
  onCreateRoom,
}) => {
  const { locale, t, langName } = useI18n();
  const [name, setName] = useState<string>(
    locale === 'en' ? 'Cross-Border Sync Meeting' : '跨境团队多语沟通会'
  );
  const [humanInterpEnabled, setHumanInterpEnabled] = useState(false);
  const [inputMode, setInputMode] = useState<
    'transcribe-only' | 'fixed' | 'multilingual' | 'bilingual'
  >('fixed');
  const [fixedInputLang, setFixedInputLang] = useState<string>('en');
  const [defaultSubtitleLang, setDefaultSubtitleLang] = useState<string>('zh');
  const [selectedMultiLangs, setSelectedMultiLangs] = useState<string[]>(['zh', 'en', 'vi']);
  const [multiPreviewTarget, setMultiPreviewTarget] = useState<string>('zh');
  const [bilingualLangA, setBilingualLangA] = useState<string>('zh');
  const [bilingualLangB, setBilingualLangB] = useState<string>('en');
  const [pairIdx, setPairIdx] = useState(0);
  const [lineId, setLineId] = useState(defaultSpeechLineId);
  const [defaultInterpRole, setDefaultInterpRole] = useState<'host' | 'chen' | 'none'>('host');
  const [defaultSpeakerRole, setDefaultSpeakerRole] = useState<'host' | 'none'>('none');
  const [allowAudienceCaptions, setAllowAudienceCaptions] = useState(true);
  const [glossaryInput, setGlossaryInput] = useState('VAMX, 实时字幕, 交付清单');
  const [viewerPassword, setViewerPassword] = useState('');
  const [notes, setNotes] = useState<string>('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [activePreset, setActivePreset] = useState<'en-zh' | 'bilingual-zh-en' | 'multi-zh-en-vi' | 'custom'>('en-zh');

  useEffect(() => {
    if (isOpen) {
      setName(locale === 'en' ? 'Cross-Border Sync Meeting' : '跨境团队多语沟通会');
      setFormError(null);
    }
  }, [isOpen, locale]);

  if (!isOpen) return null;

  const selectedPair = VALID_PAIRS[pairIdx] || VALID_PAIRS[0];
  const selectedLine = SPEECH_LINES.find((l) => l.id === lineId) || SPEECH_LINES[0];

  const hasSameLangConflict =
    !humanInterpEnabled &&
    ((inputMode === 'fixed' && fixedInputLang === defaultSubtitleLang) ||
      (inputMode === 'bilingual' && bilingualLangA === bilingualLangB));

  const hasEmptyMultiLangs =
    !humanInterpEnabled && inputMode === 'multilingual' && selectedMultiLangs.length === 0;

  const creatorServesBoth =
    humanInterpEnabled && defaultInterpRole === 'host' && defaultSpeakerRole === 'host';

  const handleToggleHumanInterp = () => {
    const next = !humanInterpEnabled;
    setHumanInterpEnabled(next);
    setAllowAudienceCaptions(!next);
    setFormError(null);
  };

  const handleToggleMultiLang = (code: string) => {
    setFormError(null);
    setSelectedMultiLangs((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const toLangCode = (code: string, fallback: LangCode): LangCode =>
    code === 'zh' || code === 'vi' || code === 'en' ? code : fallback;

  const primaryTarget: LangCode = humanInterpEnabled
    ? selectedPair.tgt
    : inputMode === 'transcribe-only'
    ? toLangCode(fixedInputLang, 'zh')
    : inputMode === 'fixed'
    ? toLangCode(defaultSubtitleLang, 'zh')
    : inputMode === 'bilingual'
    ? toLangCode(bilingualLangB, 'en')
    : toLangCode(multiPreviewTarget, 'zh');

  const primarySource: LangCode = humanInterpEnabled
    ? selectedPair.src
    : inputMode === 'transcribe-only' || inputMode === 'fixed'
    ? toLangCode(fixedInputLang, primaryTarget === 'zh' ? 'en' : 'zh')
    : inputMode === 'bilingual'
    ? toLangCode(bilingualLangA, 'zh')
    : toLangCode(selectedMultiLangs[0] || 'zh', 'zh');

  const handleGenerateRandomPassword = () => {
    setViewerPassword(String(Math.floor(1000 + Math.random() * 9000)));
  };

  const applyScenePreset = (preset: 'en-zh' | 'bilingual-zh-en' | 'multi-zh-en-vi') => {
    setHumanInterpEnabled(false);
    setAllowAudienceCaptions(true);
    setFormError(null);
    setActivePreset(preset);
    if (preset === 'en-zh') {
      setInputMode('fixed');
      setFixedInputLang('en');
      setDefaultSubtitleLang('zh');
    } else if (preset === 'bilingual-zh-en') {
      setInputMode('bilingual');
      setBilingualLangA('zh');
      setBilingualLangB('en');
    } else {
      setInputMode('multilingual');
      setSelectedMultiLangs(['zh', 'en', 'vi']);
      setMultiPreviewTarget('zh');
    }
  };

  const createRoomNow = (startImmediately: boolean) => {
    if (hasSameLangConflict) {
      setFormError(
        inputMode === 'bilingual'
          ? '双语言互转需要选择两种不同的语言。'
          : '会议语言与输出语言不能相同，请重新选择或改用「多语言」。'
      );
      return;
    }
    if (hasEmptyMultiLangs) {
      setFormError('多语言模式下请至少勾选一种会议输入语言。');
      return;
    }

    const trimmedName = name.trim() || '未命名会议';
    const inviteCode = String(Math.floor(100000 + Math.random() * 900000));
    const roomId = `room-${Date.now()}`;
    const hostId = `host-${roomId}`;
    const mem1Id = `mem-${roomId}-1`;
    const mem2Id = `mem-${roomId}-2`;

    const glossaryHints = glossaryInput
      .split(/[,，、\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const allCatalogCodes = SUBTITLE_LANGUAGE_CATALOG.map((l) => l.code);
    const activeTarget = humanInterpEnabled
      ? selectedPair.tgt
      : inputMode === 'transcribe-only'
      ? fixedInputLang
      : inputMode === 'fixed'
      ? defaultSubtitleLang
      : inputMode === 'bilingual'
      ? bilingualLangB
      : multiPreviewTarget;
    const cleanPwd = viewerPassword.replace(/\D/g, '').slice(0, 4);

    // PRD 4.2 & 18:
    // - 字幕会议: 默认主持人=创建人，默认发言人=创建人（无需额外点击「我要发言」）
    // - 人工同传: 默认预填创建人为主译员候选（可改选他人或待指派）
    const activeSpeakerId = humanInterpEnabled
      ? defaultSpeakerRole === 'host'
        ? hostId
        : ''
      : hostId;

    const activeInterpreterId = humanInterpEnabled
      ? defaultInterpRole === 'host'
        ? hostId
        : defaultInterpRole === 'chen'
        ? mem1Id
        : ''
      : '';

    const members: InterpretationRoom['members'] = humanInterpEnabled
      ? [
          {
            id: hostId,
            name: '张明（主持人）',
            role: defaultInterpRole === 'host' ? '主译员' : '主持人',
            orgId: 'org-a',
            online: true,
            micReady: true,
            network: '有线',
            device: 'PC Chrome · 本机音频输入',
          },
          {
            id: mem1Id,
            name: '陈远',
            role: defaultInterpRole === 'chen' ? '主译员' : '听众',
            orgId: 'org-a',
            online: true,
            micReady: true,
            network: 'Wi-Fi',
            device: 'PC 浏览器',
          },
          {
            id: mem2Id,
            name: '阮氏明',
            role: '听众',
            orgId: 'org-a',
            online: true,
            micReady: true,
            network: 'Wi-Fi',
            device: 'PC 头戴耳麦',
          },
        ]
      : [
          {
            id: hostId,
            name: '张明（主持人）',
            role: '主持人',
            orgId: 'org-a',
            online: true,
            micReady: true,
            network: '有线',
            device: 'PC Chrome · 本机麦克风',
          },
          {
            id: mem1Id,
            name: '陈远',
            role: '听众',
            orgId: 'org-a',
            online: true,
            micReady: true,
            network: '有线',
            device: 'PC 浏览器',
          },
        ];

    const newRoom: InterpretationRoom = {
      id: roomId,
      name: trimmedName,
      orgId: 'org-a',
      creatorName: '张明（主持人）',
      sourceLang: primarySource,
      targetLang: primaryTarget,
      inputLanguageMode: humanInterpEnabled ? 'fixed' : inputMode,
      bilingualPair:
        !humanInterpEnabled && inputMode === 'bilingual'
          ? [bilingualLangA, bilingualLangB]
          : undefined,
      outputDecidedByAudience: !humanInterpEnabled && inputMode === 'multilingual',
      status: startImmediately ? '直播中' : '待开始',
      startedAt: startImmediately
        ? (() => {
            const now = new Date();
            return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
              now.getDate()
            ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
              now.getMinutes()
            ).padStart(2, '0')}`;
          })()
        : undefined,
      inviteCode,
      shareShortCode: `vx.io/${inviteCode.slice(0, 4)}`,
      entryOpen: true,
      audienceCaptionsEnabled: humanInterpEnabled ? allowAudienceCaptions : true,
      aiEnabled: true,
      aiVoiceBroadcastEnabled: inputMode === 'transcribe-only' ? false : undefined,
      aiFaultSimulated: false,
      humanInterpretationEnabled: humanInterpEnabled,
      subtitleLanguages: allCatalogCodes,
      supportedSpeakerLanguages: humanInterpEnabled
        ? [selectedPair.src]
        : inputMode === 'transcribe-only' || inputMode === 'fixed'
        ? [fixedInputLang]
        : inputMode === 'bilingual'
        ? [bilingualLangA, bilingualLangB]
        : selectedMultiLangs,
      activeSubtitleLang: activeTarget,
      speakerSeatLimit: 2,
      speakerInvites: [],
      speakerRequests: [],
      viewerPassword: cleanPwd,
      speechLineId: selectedLine.id,
      speechLineName: selectedLine.name,
      glossaryHints,
      notes: notes.trim(),
      maxSeats: 30,
      activeAudienceCount: 0,
      createdAt: (() => {
        const now = new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
          now.getDate()
        ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
          now.getMinutes()
        ).padStart(2, '0')}`;
      })(),
      inTrash: false,
      recordingNoticeRequired: true,
      recordingEnabled: false,
      accessPolicy: cleanPwd ? '受控访问' : '公开邀请',
      activeSpeakerId,
      activeInterpreterId,
      members,
      preflight: humanInterpEnabled
        ? [
            {
              id: 'pf-new-1',
              category: '角色与设备',
              label: '发言人、主译员在线与麦克风电平检查',
              status: 'pending',
              capability: '已有',
              continueCondition: '主译员在线且完成近讲麦检测',
              detail: '开播广播前请点击「检测本机麦克风」确认设备就绪。',
            },
            {
              id: 'pf-new-2',
              category: '设备试音',
              label: '原声与译音输入设备分离及试音验证',
              status: 'pending',
              capability: '需验收',
              continueCondition: '原声与译音输入设备可区分且测试帧可听',
              detail: '请依次播放原声/译音测试音并确认输出。',
            },
            {
              id: 'pf-new-3',
              category: '信令与跨网 RTC',
              label: '双轨 RTC 与异网 TURN 连通验证',
              status: 'passed',
              capability: '已有',
              continueCondition: '信令及 TURN 可达',
              detail: `已绑定 ${selectedLine.name}。`,
            },
          ]
        : [],
      utterances: [],
      tracks: {
        original: {
          trackType: 'original',
          lang: primarySource,
          label: `${langName(primarySource)} (${primarySource})`,
          durationSec: 0,
          segments: [],
        },
        interpreted: {
          trackType: 'interpreted',
          lang: primaryTarget,
          label: `${langName(primaryTarget)} (${primaryTarget})`,
          durationSec: 0,
          segments: [],
        },
      },
    };

    onCreateRoom(newRoom);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-room-title"
    >
      <div className="w-full max-w-xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <div>
            <h2 id="create-room-title" className="text-base font-semibold text-slate-900">
              {locale === 'en' ? 'New Meeting' : '新建会议'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {locale === 'en'
                ? 'Create once, start immediately with default speaker audio, or enable human booth.'
                : '统一建房入口：默认字幕会议一键开播即讲话，可按需开启人工同声传译。'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label={t.createModal.cancel}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            createRoomNow(true);
          }}
          className="flex-1 overflow-y-auto flex flex-col"
        >
          <div className="p-6 space-y-5 flex-1">
            {formError && (
              <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* 区域一：会议基本信息 & 模式 */}
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {locale === 'en' ? 'Meeting Name' : '会议名称'}
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={locale === 'en' ? 'Enter meeting name' : '例如：亚太客户沟通会'}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              {/* 常用场景快捷预设（一点配好） */}
              {!humanInterpEnabled && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-700">快速选择场景</span>
                    <span className="text-[11px] text-slate-400">点一下自动配置语言</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => applyScenePreset('en-zh')}
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        activePreset === 'en-zh' && inputMode === 'fixed'
                          ? 'bg-[#EEF4FF] border-[#2563EB] text-[#1D4ED8]'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-semibold">常规单向字幕</div>
                      <div className="text-[11px] opacity-80 mt-0.5">如 英语 → 中文</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => applyScenePreset('bilingual-zh-en')}
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        activePreset === 'bilingual-zh-en' && inputMode === 'bilingual'
                          ? 'bg-[#EEF4FF] border-[#2563EB] text-[#1D4ED8]'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-semibold">面对面双语互转</div>
                      <div className="text-[11px] opacity-80 mt-0.5">中 ↔ 英自动互译</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => applyScenePreset('multi-zh-en-vi')}
                      className={`p-2.5 rounded-lg border text-left transition-colors ${
                        activePreset === 'multi-zh-en-vi' && inputMode === 'multilingual'
                          ? 'bg-[#EEF4FF] border-[#2563EB] text-[#1D4ED8]'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-xs font-semibold">多语言会议</div>
                      <div className="text-[11px] opacity-80 mt-0.5">中/英/越 · 听众自选</div>
                    </button>
                  </div>
                </div>
              )}

              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                      <Headphones className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>
                        {locale === 'en'
                          ? 'Enable Human Simultaneous Interpretation'
                          : '开启人工同声传译'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      {humanInterpEnabled
                        ? '当前：人工同传会议（AI 字幕辅助 + 真人译员广播 + 原声/译音双轨）'
                        : '当前：字幕会议（无需真人译员，建好即开麦讲话）'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={humanInterpEnabled}
                    onClick={handleToggleHumanInterp}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      humanInterpEnabled ? 'bg-[#2563EB]' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                        humanInterpEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {humanInterpEnabled && (
                  <div className="pt-3 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        {t.createModal.langPairLabel}
                      </label>
                      <select
                        value={pairIdx}
                        onChange={(e) => setPairIdx(Number(e.target.value))}
                        className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                      >
                        {VALID_PAIRS.map((p, idx) => (
                          <option key={`${p.src}-${p.tgt}`} value={idx}>
                            {t.createModal.pairLabels[idx]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        {t.createModal.speechLineLabel}
                      </label>
                      <select
                        value={lineId}
                        onChange={(e) => setLineId(e.target.value)}
                        className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                      >
                        {SPEECH_LINES.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 区域二：翻译语言 */}
            {!humanInterpEnabled && (
              <div className="p-4 rounded-xl border border-slate-200/90 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">翻译语言配置</span>
                  <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg text-[11px] flex-wrap">
                    {(
                      [
                        { id: 'transcribe-only', label: '仅转写' },
                        { id: 'fixed', label: '固定语言翻译' },
                        { id: 'bilingual', label: '双语言互转' },
                        { id: 'multilingual', label: '多语言翻译' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          setInputMode(tab.id);
                          setFormError(null);
                        }}
                        className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                          inputMode === tab.id
                            ? 'bg-white text-[#2563EB] shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {inputMode === 'transcribe-only' && (
                  <div className="space-y-2">
                    <div className="max-w-xs">
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        发言识别语言
                      </label>
                      <select
                        value={fixedInputLang}
                        onChange={(e) => {
                          setFixedInputLang(e.target.value);
                          setFormError(null);
                        }}
                        className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer"
                      >
                        {SUBTITLE_LANGUAGE_CATALOG.map((lang) => (
                          <option key={lang.code} value={lang.code}>
                            {getCatalogLangLabel(lang.code, locale)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      仅实时识别并展示「{getCatalogLangLabel(fixedInputLang, locale)}」原文转写，不生成译文字幕或 AI 语音播报。
                    </p>
                  </div>
                )}

                {inputMode === 'fixed' && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          会议语言（发言输入）
                        </label>
                        <select
                          value={fixedInputLang}
                          onChange={(e) => {
                            setFixedInputLang(e.target.value);
                            setFormError(null);
                          }}
                          className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer"
                        >
                          {SUBTITLE_LANGUAGE_CATALOG.map((lang) => (
                            <option key={lang.code} value={lang.code}>
                              {getCatalogLangLabel(lang.code, locale)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          输出语言（译文字幕）
                        </label>
                        <select
                          value={defaultSubtitleLang}
                          onChange={(e) => {
                            setDefaultSubtitleLang(e.target.value);
                            setFormError(null);
                          }}
                          className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer"
                        >
                          {SUBTITLE_LANGUAGE_CATALOG.map((lang) => (
                            <option key={lang.code} value={lang.code}>
                              {getCatalogLangLabel(lang.code, locale)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {hasSameLangConflict ? (
                      <p className="text-[11px] text-rose-600 font-medium">
                        会议语言与输出语言不能相同，请切换不同语种或改用「多语言 / 双语言互转」。
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-500">
                        固定单向翻译：会议中说「{getCatalogLangLabel(fixedInputLang, locale)}」，实时输出「{getCatalogLangLabel(defaultSubtitleLang, locale)}」字幕。
                      </p>
                    )}
                  </div>
                )}

                {inputMode === 'multilingual' && (
                  <div className="space-y-3">
                    <div>
                      <div className="flex items-center justify-between mb-1.5 gap-2 flex-wrap">
                        <label className="text-[11px] font-medium text-slate-700">
                          会议语言（多选，实际支持数量以当前服务能力为准）
                        </label>
                        <span className="text-[11px] text-[#2563EB] font-medium">
                          已选 {selectedMultiLangs.length} 种
                        </span>
                      </div>

                      {selectedMultiLangs.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {selectedMultiLangs.map((code) => (
                            <span
                              key={code}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-[#EEF4FF] text-[#2563EB] border border-blue-200/80 rounded-md"
                            >
                              <span>{getCatalogLangLabel(code, locale)}</span>
                              <button
                                type="button"
                                onClick={() => handleToggleMultiLang(code)}
                                className="hover:text-blue-900"
                                aria-label={`移除 ${getCatalogLangLabel(code, locale)}`}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 max-h-36 overflow-y-auto p-2 rounded-lg border border-slate-200 bg-slate-50/60">
                        {SUBTITLE_LANGUAGE_CATALOG.map((lang) => {
                          const checked = selectedMultiLangs.includes(lang.code);
                          return (
                            <label
                              key={lang.code}
                              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md text-[11px] cursor-pointer border transition-colors ${
                                checked
                                  ? 'bg-white border-blue-300 text-[#2563EB] font-medium'
                                  : 'bg-white/60 border-transparent text-slate-600 hover:bg-white'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => handleToggleMultiLang(lang.code)}
                                className="w-3.5 h-3.5 rounded border-slate-300 text-[#2563EB]"
                              />
                              <span className="truncate">{getCatalogLangLabel(lang.code, locale)}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-1">
                      <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/80 space-y-0.5">
                        <div className="text-[11px] font-semibold text-slate-800">
                          输出语言：由听众端决定
                        </div>
                        <p className="text-[11px] text-slate-500">
                          听众进入后可按个人需求自由选择输出字幕语种。
                        </p>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          工作台默认预览语言
                        </label>
                        <select
                          value={multiPreviewTarget}
                          onChange={(e) => setMultiPreviewTarget(e.target.value)}
                          className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer"
                        >
                          {SUBTITLE_LANGUAGE_CATALOG.map((lang) => (
                            <option key={lang.code} value={lang.code}>
                              {getCatalogLangLabel(lang.code, locale)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {inputMode === 'bilingual' && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          互转语种 A
                        </label>
                        <select
                          value={bilingualLangA}
                          onChange={(e) => {
                            setBilingualLangA(e.target.value);
                            setFormError(null);
                          }}
                          className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer"
                        >
                          {SUBTITLE_LANGUAGE_CATALOG.map((lang) => (
                            <option key={lang.code} value={lang.code}>
                              {getCatalogLangLabel(lang.code, locale)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setBilingualLangA(bilingualLangB);
                          setBilingualLangB(bilingualLangA);
                        }}
                        className="h-9 w-9 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 inline-flex items-center justify-center text-slate-600"
                        title="对调互转语种"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                      </button>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          互转语种 B
                        </label>
                        <select
                          value={bilingualLangB}
                          onChange={(e) => {
                            setBilingualLangB(e.target.value);
                            setFormError(null);
                          }}
                          className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 cursor-pointer"
                        >
                          {SUBTITLE_LANGUAGE_CATALOG.map((lang) => (
                            <option key={lang.code} value={lang.code}>
                              {getCatalogLangLabel(lang.code, locale)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {hasSameLangConflict ? (
                      <p className="text-[11px] text-rose-600 font-medium">
                        双语言互转需要选择两种不同的语言。
                      </p>
                    ) : (
                      <p className="text-[11px] text-slate-500">
                        双向自动互转：说「{getCatalogLangLabel(bilingualLangA, locale)}」实时字幕「{getCatalogLangLabel(bilingualLangB, locale)}」；说「{getCatalogLangLabel(bilingualLangB, locale)}」实时字幕「{getCatalogLangLabel(bilingualLangA, locale)}」。
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 区域三：仅在人工同传时显示译员配置 */}
            {humanInterpEnabled && (
              <div className="p-3.5 rounded-xl border border-slate-200/80 bg-white space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <UserCheck className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>译员与原声席位</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      主译员（默认预填创建人）
                    </label>
                    <select
                      value={defaultInterpRole}
                      onChange={(e) =>
                        setDefaultInterpRole(e.target.value as 'host' | 'chen' | 'none')
                      }
                      className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      <option value="host">张明（创建人 · 预填主译员）</option>
                      <option value="chen">陈远（译员）</option>
                      <option value="none">暂不指定（入场后再指派）</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-1">
                      默认现场发言人
                    </label>
                    <select
                      value={defaultSpeakerRole}
                      onChange={(e) => setDefaultSpeakerRole(e.target.value as 'host' | 'none')}
                      className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    >
                      <option value="none">会场独立原声输入（不指定个人）</option>
                      <option value="host">张明（创建人兼发言）</option>
                    </select>
                  </div>
                </div>
                {creatorServesBoth && (
                  <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200/80 rounded-lg px-2.5 py-1.5">
                    提示：创建人同时兼任发言人与主译员，开启广播前系统将要求确认原声与译音输入设备已独立分离。
                  </p>
                )}
              </div>
            )}

            {/* 区域四：听众字幕与折叠更多设置 */}
            <div className="space-y-3">
              <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200/80 bg-slate-50/50 cursor-pointer">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-900">
                    允许参会者查看实时字幕
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {humanInterpEnabled
                      ? '开启后听众收听译音时可同步看字幕'
                      : '听众扫码进入即可查看实时翻译字幕'}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={allowAudienceCaptions}
                  onChange={(e) => setAllowAudienceCaptions(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-[#2563EB] shrink-0"
                />
              </label>

              <div>
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors"
                >
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
                  />
                  <span>{showAdvanced ? '收起高级设置' : '高级设置（观看密码、专业术语、备注）'}</span>
                </button>
              </div>

              {showAdvanced && (
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div className="min-w-0">
                      <label className="flex items-center gap-1 text-xs font-medium text-slate-700 mb-1.5 whitespace-nowrap">
                        <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{locale === 'en' ? 'Viewer Password (Optional)' : '观看密码（选填 4 位数字）'}</span>
                      </label>
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          value={viewerPassword}
                          onChange={(e) =>
                            setViewerPassword(e.target.value.replace(/\D/g, '').slice(0, 4))
                          }
                          placeholder="留空则免密观看"
                          className="flex-1 min-w-0 w-full h-9 px-3 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                        />
                        <button
                          type="button"
                          onClick={handleGenerateRandomPassword}
                          className="h-9 px-2.5 shrink-0 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg whitespace-nowrap"
                        >
                          随机生成
                        </button>
                      </div>
                    </div>
                    <div className="min-w-0">
                      <label className="block text-xs font-medium text-slate-700 mb-1.5 truncate" title={t.createModal.glossaryLabel}>
                        {locale === 'en' ? 'Glossary Terms (comma-separated)' : '识别热词（逗号分隔）'}
                      </label>
                      <input
                        type="text"
                        value={glossaryInput}
                        onChange={(e) => setGlossaryInput(e.target.value)}
                        placeholder={t.createModal.glossaryPlaceholder}
                        className="w-full min-w-0 h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      {t.createModal.notesLabel}
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="备注（选填）"
                      className="w-full p-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="px-6 py-3.5 bg-slate-50/90 border-t border-slate-200/80 flex items-center justify-between gap-3 shrink-0 flex-wrap">
            <span className="text-[11px] text-slate-500 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
              {humanInterpEnabled ? 'AI 字幕 + 人工同传双轨' : '默认本机麦克风发言 · 即开即用'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-3.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg transition-colors"
              >
                {t.createModal.cancel}
              </button>
              <button
                type="button"
                disabled={hasSameLangConflict || hasEmptyMultiLangs}
                onClick={() => createRoomNow(false)}
                className="h-9 px-3.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-lg transition-colors"
              >
                仅创建
              </button>
              <button
                type="submit"
                disabled={hasSameLangConflict || hasEmptyMultiLangs}
                className="h-9 px-4 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 rounded-lg transition-colors"
              >
                {locale === 'en' ? 'Create & Start' : '创建并开始会议'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

