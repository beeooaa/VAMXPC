import React, { useEffect, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';
import { SPEECH_LINES } from '../data/vamxSpec';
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
  const { t, langName } = useI18n();
  const [name, setName] = useState<string>(t.createModal.roomNameDefault);
  const [pairIdx, setPairIdx] = useState(0);
  const [lineId, setLineId] = useState(defaultSpeechLineId);
  const [glossaryInput, setGlossaryInput] = useState('海防仓, 林岚, 双语清单, 25箱');
  const [notes, setNotes] = useState<string>(t.createModal.notesDefault);
  const [audienceCaptionsEnabled, setAudienceCaptionsEnabled] = useState(false);
  const [accessPolicy, setAccessPolicy] = useState<InterpretationRoom['accessPolicy']>('公开邀请');
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    setName(t.createModal.roomNameDefault);
    setNotes(t.createModal.notesDefault);
  }, [t.createModal.roomNameDefault, t.createModal.notesDefault]);

  if (!isOpen) return null;

  const selectedPair = VALID_PAIRS[pairIdx] || VALID_PAIRS[0];
  const selectedLine = SPEECH_LINES.find((l) => l.id === lineId) || SPEECH_LINES[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim() || t.createModal.roomNameDefault;
    const inviteCode = String(Math.floor(100000 + Math.random() * 900000));
    const roomId = `room-${Date.now()}`;
    const glossaryHints = glossaryInput
      .split(/[,，、\n]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const newRoom: InterpretationRoom = {
      id: roomId,
      name: trimmedName,
      orgId: 'org-a',
      creatorName: '张明（测试组织 A）',
      sourceLang: selectedPair.src,
      targetLang: selectedPair.tgt,
      status: '待开始',
      inviteCode,
      shareShortCode: `vx.io/${inviteCode.slice(0, 4)}`,
      entryOpen: true,
      audienceCaptionsEnabled,
      aiEnabled: true,
      aiFaultSimulated: false,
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
      accessPolicy,
      activeSpeakerId: `sp-${roomId}`,
      activeInterpreterId: `in-${roomId}`,
      members: [
        {
          id: `host-${roomId}`,
          name: '张明（主持人）',
          role: '主持人',
          orgId: 'org-a',
          online: true,
          micReady: true,
          network: '有线',
          device: 'PC Chrome',
        },
        {
          id: `sp-${roomId}`,
          name: '陈远（发言人）',
          role: '发言人',
          orgId: 'org-a',
          online: true,
          micReady: true,
          network: 'Wi-Fi',
          device: 'PC 浏览器',
        },
        {
          id: `in-${roomId}`,
          name: '阮氏明（主译员）',
          role: '主译员',
          orgId: 'org-a',
          online: true,
          micReady: true,
          network: 'Wi-Fi',
          device: 'PC 头戴耳麦',
        },
        {
          id: `in2-${roomId}`,
          name: '黎文雄（替补译员）',
          role: '替补译员',
          orgId: 'org-a',
          online: true,
          micReady: true,
          network: '5G',
          device: 'iPhone Safari 浏览器（免下载）',
        },
      ],
      preflight: [
        {
          id: 'pf-new-1',
          category: '角色与设备',
          label: '发言人、主译员在线与麦克风电平检查',
          status: 'pending',
          capability: '已有',
          continueCondition: '三角色均在线且完成近讲麦检测',
          detail: '等待开播前点击「检测本机麦克风」。',
        },
        {
          id: 'pf-new-2',
          category: '设备试音',
          label: '三角色测试音与试录回放验证',
          status: 'pending',
          capability: '需验收',
          continueCondition: '原声与译音测试帧均可听',
          detail: '请依次播放原声/译音测试音并确认输出。',
        },
        {
          id: 'pf-new-3',
          category: '信令与跨网 RTC',
          label: '双轨 RTC 与异网 TURN 连通验证',
          status: 'passed',
          capability: '已有',
          continueCondition: '信令及 TURN 可达',
          detail: `房间已绑定 ${selectedLine.name}，建房后线路锁定不随账号全局更改而变。`,
        },
      ],
      utterances: [],
      tracks: {
        original: {
          trackType: 'original',
          lang: selectedPair.src,
          label: `${langName(selectedPair.src)} (${selectedPair.src})`,
          durationSec: 0,
          segments: [],
        },
        interpreted: {
          trackType: 'interpreted',
          lang: selectedPair.tgt,
          label: `${langName(selectedPair.tgt)} (${selectedPair.tgt})`,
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-room-title"
    >
      <div className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-lg overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
          <h2 id="create-room-title" className="text-base font-semibold text-slate-900">
            {t.createModal.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label={t.createModal.cancel}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {t.createModal.roomNameLabel}
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.createModal.roomNamePlaceholder}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              {t.createModal.langPairLabel}
            </label>
            <select
              value={pairIdx}
              onChange={(e) => setPairIdx(Number(e.target.value))}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              {VALID_PAIRS.map((p, idx) => (
                <option key={`${p.src}-${p.tgt}`} value={idx}>
                  {t.createModal.pairLabels[idx]}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors"
            >
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
              />
              <span>{showAdvanced ? t.createModal.advancedHide : t.createModal.advancedToggle}</span>
            </button>
          </div>

          {showAdvanced && (
            <div className="pt-3 border-t border-slate-100 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    {t.createModal.speechLineLabel}
                  </label>
                  <select
                    value={lineId}
                    onChange={(e) => setLineId(e.target.value)}
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    {SPEECH_LINES.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    {t.createModal.policyLabel}
                  </label>
                  <select
                    value={accessPolicy}
                    onChange={(e) =>
                      setAccessPolicy(e.target.value as InterpretationRoom['accessPolicy'])
                    }
                    className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    <option value="公开邀请">{t.createModal.policyPublic}</option>
                    <option value="仅组织成员">{t.createModal.policyOrg}</option>
                    <option value="实名名单">{t.createModal.policyNamed}</option>
                    <option value="受控访问">{t.createModal.policyControlled}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t.createModal.glossaryLabel}
                </label>
                <input
                  type="text"
                  value={glossaryInput}
                  onChange={(e) => setGlossaryInput(e.target.value)}
                  placeholder={t.createModal.glossaryPlaceholder}
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={audienceCaptionsEnabled}
                  onChange={(e) => setAudienceCaptionsEnabled(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                />
                <span>{t.createModal.captionsDefaultOn}</span>
              </label>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  {t.createModal.notesLabel}
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 resize-none"
                />
              </div>
            </div>
          )}

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg transition-colors"
            >
              {t.createModal.cancel}
            </button>
            <button
              type="submit"
              className="h-9 px-5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors"
            >
              {t.createModal.submit}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
