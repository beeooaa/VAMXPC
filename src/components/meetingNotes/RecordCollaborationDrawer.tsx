import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Headphones,
  Link2,
  Lock,
  Mic,
  QrCode,
  Radio,
  Send,
  ShieldCheck,
  StopCircle,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { MeetingNoteRecord } from '../../types/meetingNotes';
import { InterpretationRoom, UtteranceSegment } from '../../types/vamx';
import { getRecordLangLabel } from '../../utils/meetingDraft';
import { buildRoomJoinUrl, QrCodeDisplay } from '../QrCodeDisplay';
import {
  approveSpeakerRequestInRoom,
  endRemoteSpeakerInRoom,
  getActiveRemoteSpeaker,
  getPendingSpeakerRequests,
  rejectSpeakerRequestInRoom,
} from '../../utils/speakerRequests';

interface RecordCollaborationDrawerProps {
  isOpen: boolean;
  note: MeetingNoteRecord;
  linkedRoom: InterpretationRoom | null;
  onClose: () => void;
  onEnableCollaboration: (
    mode: 'ai-caption' | 'human-interpretation',
    options?: { aiVoiceBroadcastEnabled?: boolean }
  ) => void;
  onUpdateRoom: (roomId: string, updater: (prev: InterpretationRoom) => InterpretationRoom) => void;
  onEndCollaboration: () => void;
  onOpenFullBooth?: (roomId: string) => void;
  readOnly?: boolean;
}

export const RecordCollaborationDrawer: React.FC<RecordCollaborationDrawerProps> = ({
  isOpen,
  note,
  linkedRoom,
  onClose,
  onEnableCollaboration,
  onUpdateRoom,
  onEndCollaboration,
  onOpenFullBooth,
  readOnly = false,
}) => {
  const [collabMode, setCollabMode] = useState<'ai-caption' | 'human-interpretation'>('ai-caption');
  const [enableAiVoiceBroadcast, setEnableAiVoiceBroadcast] = useState(false);
  const [textSpeechDraft, setTextSpeechDraft] = useState('');
  const [textSpeechSending, setTextSpeechSending] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<'发言人' | '主译员' | '替补译员' | '听众'>('发言人');
  const [editingPassword, setEditingPassword] = useState('');

  const languageRuleSummary = useMemo(() => {
    const mode = note.translationMode || (note.enableLiveTranslation ? 'fixed' : 'transcribe-only');
    if (mode === 'bilingual') {
      const a = getRecordLangLabel(note.bilingualPair?.[0] || 'zh');
      const b = getRecordLangLabel(note.bilingualPair?.[1] || 'en');
      return `双语互转 · ${a} ↔ ${b}`;
    }
    if (mode === 'multilingual') {
      const inputs = (note.multiInputLangs && note.multiInputLangs.length > 0
        ? note.multiInputLangs
        : ['zh', 'en']
      ).map(getRecordLangLabel);
      return `多语言 · ${inputs.join(' / ')}（听众自选接收语言）`;
    }
    if (mode === 'transcribe-only') {
      return `仅转写 · ${getRecordLangLabel(note.sourceLang || 'zh')}`;
    }
    return `固定语言 · ${getRecordLangLabel(note.sourceLang || 'en')} → ${getRecordLangLabel(note.targetLang || 'zh')}`;
  }, [note]);

  const activeLangs = useMemo(() => {
    const set = new Set<string>();
    const mode = note.translationMode || (note.enableLiveTranslation ? 'fixed' : 'transcribe-only');
    if (note.sourceLang && note.sourceLang !== 'auto') set.add(note.sourceLang);
    if (mode === 'fixed' && note.targetLang) set.add(note.targetLang);
    if (mode === 'bilingual' && note.bilingualPair) {
      note.bilingualPair.forEach((l) => set.add(l));
    }
    if (mode === 'multilingual' && note.targetLangs) {
      note.targetLangs.forEach((l) => set.add(l));
    }
    if (linkedRoom) {
      if (linkedRoom.sourceLang) set.add(linkedRoom.sourceLang);
      if (linkedRoom.targetLang) set.add(linkedRoom.targetLang);
      linkedRoom.subtitleLanguages?.forEach((l) => set.add(l));
    }
    return Array.from(set);
  }, [note, linkedRoom]);

  if (!isOpen) return null;

  const joinUrl = linkedRoom
    ? buildRoomJoinUrl(linkedRoom.inviteCode, linkedRoom.id)
    : '';

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const isClosedEntry = Boolean(linkedRoom?.status === '已结束' || linkedRoom?.entryOpen === false);
  const members = linkedRoom?.members || [];
  const hasPrimaryInterpreter = members.some((p) => p.role === '主译员');
  const pendingRequests = getPendingSpeakerRequests(linkedRoom);
  const activeRemoteSpeaker = getActiveRemoteSpeaker(linkedRoom);

  const handleBroadcastTextSpeech = async () => {
    const clean = textSpeechDraft.trim();
    if (!clean || !linkedRoom || textSpeechSending) return;
    setTextSpeechDraft('');
    setTextSpeechSending(true);
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const timeLabel = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    let translated = '';
    const targetLang = linkedRoom.targetLang || 'en';
    const sourceLang = linkedRoom.sourceLang || 'zh';
    try {
      const resp = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: clean,
          sourceLang,
          targetLang,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as { translation?: string };
        if (data.translation) translated = data.translation;
      }
    } catch {
      // Keep original text broadcast even if translation temporarily fails
    }
    const seg: UtteranceSegment = {
      id: `txt-${Date.now()}`,
      timestampSec: note.durationSec || 0,
      timeLabel,
      speakerRole: '主持人',
      interpreterName: linkedRoom.humanInterpretationEnabled ? '人工译员参考' : 'AI 字幕引擎',
      sourceText: clean,
      detectedSourceLang: sourceLang,
      targetLang,
      draftTranslation: translated || clean,
      confirmedTranslation: translated || clean,
      status: 'confirmed',
      terminologyMatched: [],
    };
    onUpdateRoom(linkedRoom.id, (prev) => ({
      ...prev,
      utterances: [...(prev.utterances || []), seg],
      updatedAt: Date.now(),
    }));
    setTextSpeechSending(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/25 backdrop-blur-[1px] flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {readOnly ? (
              <Users className="w-4 h-4 text-[#2563EB] shrink-0" />
            ) : (
              <Radio className="w-4 h-4 text-[#2563EB] shrink-0" />
            )}
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">
                {readOnly ? '参与成员' : '会议协作'}
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                {readOnly
                  ? '历史参会与发言记录（仅查看）'
                  : '与当前记录共用同一条主记录，不重复生成文件'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={readOnly ? '关闭成员面板' : '关闭协作面板'}
            className="w-7 h-7 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {readOnly ? (
            (() => {
              const speakerMap = new Map<string, number>();
              note.rawTranscript.forEach((seg) => {
                speakerMap.set(seg.speaker, (speakerMap.get(seg.speaker) || 0) + 1);
              });
              const historicalList =
                members.length > 0
                  ? members.map((m) => ({
                      id: m.id,
                      name: m.name,
                      role: m.role,
                      meta: speakerMap.has(m.name)
                        ? `${speakerMap.get(m.name)} 段发言`
                        : m.device || '历史参会',
                    }))
                  : Array.from(speakerMap.entries()).map(([name, count], idx) => ({
                      id: `spk-${idx}`,
                      name,
                      role: idx === 0 ? '主持人 / 发言人' : '发言人',
                      meta: `${count} 段发言`,
                    }));

              return (
                <div className="space-y-4">
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                    <div className="text-[11px] font-medium text-slate-500">本场语言配置</div>
                    <div className="text-xs font-semibold text-slate-900">{languageRuleSummary}</div>
                    <p className="text-[11px] text-slate-400 leading-relaxed pt-0.5">
                      会议已结束，邀请链接、二维码及角色管理已关闭，仅保留历史成员信息查看。
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" />
                      历史参与成员 ({historicalList.length})
                    </div>
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-white overflow-hidden">
                      {historicalList.length === 0 ? (
                        <div className="py-8 text-center text-slate-400">
                          暂无历史参会成员或发言记录
                        </div>
                      ) : (
                        historicalList.map((p) => (
                          <div key={p.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-medium text-slate-800 truncate">{p.name}</div>
                              <div className="text-[11px] text-slate-400">{p.role}</div>
                            </div>
                            <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                              {p.meta}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              );
            })()
          ) : !linkedRoom ? (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1.5">
                <div className="text-[11px] font-medium text-slate-500">已同步当前记录语言规则</div>
                <div className="text-xs font-semibold text-slate-900">{languageRuleSummary}</div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  无需重复创建房间；开启后自动生成邀请链接与二维码，听众扫码即可按自身语言收看或收听。
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-slate-500">选择会议能力（三者独立区分）</div>
                <button
                  type="button"
                  onClick={() => setCollabMode('ai-caption')}
                  className={`w-full p-3.5 rounded-xl border text-left transition-colors space-y-1 ${
                    collabMode === 'ai-caption'
                      ? 'bg-[#EEF4FF] border-[#2563EB] text-slate-900'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="font-semibold flex items-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5 text-[#2563EB]" />
                    AI 实时字幕翻译
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    实时转写并推送多语种文字字幕，听众可切换双语、仅原文或仅译文；默认不开启合成译音广播。
                  </p>
                </button>

                {collabMode === 'ai-caption' && (
                  <label className="ml-1 p-3 rounded-xl border border-slate-200/80 bg-[#FAFBFD] flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableAiVoiceBroadcast}
                      onChange={(e) => setEnableAiVoiceBroadcast(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300 text-[#2563EB]"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                        <Volume2 className="w-3.5 h-3.5 text-[#2563EB]" />
                        同时开启 AI 翻译语音广播
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        与文字字幕分离控制，开启后听众可切换收听「AI 译音广播」或「会议原声」。
                      </p>
                    </div>
                  </label>
                )}

                <button
                  type="button"
                  onClick={() => setCollabMode('human-interpretation')}
                  className={`w-full p-3.5 rounded-xl border text-left transition-colors space-y-1 ${
                    collabMode === 'human-interpretation'
                      ? 'bg-[#EEF4FF] border-[#2563EB] text-slate-900'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="font-semibold flex items-center gap-1.5">
                    <Headphones className="w-3.5 h-3.5 text-[#2563EB]" />
                    人工同声传译协作
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    真人主译员查看 AI 参考译文并朗读广播译音（同一频道仅允许一名主译员播音），听众可听原声、译音或双轨混听。
                  </p>
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  onEnableCollaboration(collabMode, {
                    aiVoiceBroadcastEnabled: collabMode === 'ai-caption' ? enableAiVoiceBroadcast : false,
                  })
                }
                className="w-full h-10 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold transition-colors"
              >
                开启会议协作并生成二维码
              </button>
            </div>
          ) : (
            <>
              {/* Speaker Requests Approval Queue & Active Remote Speaker */}
              {(pendingRequests.length > 0 || activeRemoteSpeaker) && (
                <div className="space-y-2.5">
                  {activeRemoteSpeaker && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold text-emerald-900 truncate">
                            正在发言：{activeRemoteSpeaker.name}
                          </div>
                          <div className="text-[11px] text-emerald-700">
                            {activeRemoteSpeaker.online
                              ? '单主音源生效中 · 主持人麦克风已自动让位'
                              : '当前离线，建议结束并切回主持人'}
                          </div>
                        </div>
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

                  {pendingRequests.length > 0 && (
                    <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-amber-900 inline-flex items-center gap-1.5">
                          <Mic className="w-3.5 h-3.5 text-amber-600" />
                          发言申请队列（{pendingRequests.length}）
                        </span>
                        <span className="text-[11px] text-amber-700">批准后切换为当前发言人</span>
                      </div>
                      <div className="space-y-2">
                        {pendingRequests.map((req) => (
                          <div
                            key={req.id}
                            className="p-2.5 rounded-xl bg-white border border-amber-200/80 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">
                                {req.requesterName}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {req.requestedAt} · {req.network}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateRoom(linkedRoom.id, (prev) =>
                                    approveSpeakerRequestInRoom(prev, req)
                                  )
                                }
                                className="h-7 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors"
                              >
                                批准
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateRoom(linkedRoom.id, (prev) =>
                                    rejectSpeakerRequestInRoom(prev, req.id)
                                  )
                                }
                                className="h-7 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium transition-colors"
                              >
                                拒绝
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Live status + invite card */}
              <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        linkedRoom.status === '已结束'
                          ? 'bg-slate-400'
                          : isClosedEntry
                          ? 'bg-amber-500'
                          : 'bg-emerald-500 animate-pulse'
                      }`}
                    />
                    {linkedRoom.status === '已结束'
                      ? '协作已结束'
                      : isClosedEntry
                      ? '已停止新成员入场'
                      : '协作进行中'}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {linkedRoom.humanInterpretationEnabled
                      ? '人工同声传译'
                      : linkedRoom.aiVoiceBroadcastEnabled
                      ? 'AI 字幕 + 译音广播'
                      : 'AI 字幕翻译'}
                  </span>
                </div>

                {/* Active language rule + distinct capability switches */}
                <div className="text-[11px] text-slate-600 bg-white border border-slate-200/70 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-400">语言规则：</span>
                  <span className="font-medium text-slate-800">{languageRuleSummary}</span>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-700">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={linkedRoom.audienceCaptionsEnabled !== false}
                      onChange={(e) =>
                        onUpdateRoom(linkedRoom.id, (prev) => ({
                          ...prev,
                          audienceCaptionsEnabled: e.target.checked,
                          updatedAt: Date.now(),
                        }))
                      }
                      className="rounded border-slate-300 text-[#2563EB]"
                    />
                    <span>推送实时字幕</span>
                  </label>
                  {!linkedRoom.humanInterpretationEnabled && (
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(linkedRoom.aiVoiceBroadcastEnabled)}
                        onChange={(e) =>
                          onUpdateRoom(linkedRoom.id, (prev) => ({
                            ...prev,
                            aiVoiceBroadcastEnabled: e.target.checked,
                            updatedAt: Date.now(),
                          }))
                        }
                        className="rounded border-slate-300 text-[#2563EB]"
                      />
                      <span>AI 译音广播</span>
                    </label>
                  )}
                </div>

                {/* Only active languages shown */}
                {activeLangs.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                    <span className="text-slate-400">开放字幕语言：</span>
                    {activeLangs.map((code) => (
                      <span key={code} className="font-medium text-slate-800">
                        {getRecordLangLabel(code)}
                      </span>
                    ))}
                  </div>
                )}

                {linkedRoom.status !== '已结束' && joinUrl && (
                  <div className="flex items-start gap-3 pt-1">
                    <div className="shrink-0">
                      <QrCodeDisplay
                        value={joinUrl}
                        size={104}
                        downloadFilename={`${(note.title || 'VAMX_协作会议').replace(/\s+/g, '_')}_二维码.png`}
                        downloadLabel="保存二维码"
                      />
                    </div>
                    <div className="flex-1 min-w-0 space-y-2 pt-0.5">
                      <div className="space-y-1 text-[11px] text-slate-600">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">入场码</span>
                          <span className="font-mono font-semibold text-slate-900">
                            {linkedRoom.inviteCode}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-500">访问密码</span>
                          <span className="font-mono font-semibold text-slate-900">
                            {linkedRoom.viewerPassword || '未设置（免密）'}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopy('link', joinUrl)}
                          className="h-7 px-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1 font-medium"
                        >
                          {copiedKey === 'link' ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Link2 className="w-3 h-3" />
                          )}
                          复制链接
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy('code', linkedRoom.inviteCode)}
                          className="h-7 px-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1 font-medium"
                        >
                          {copiedKey === 'code' ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          复制入场码
                        </button>
                        {linkedRoom.viewerPassword && (
                          <button
                            type="button"
                            onClick={() => handleCopy('pwd', linkedRoom.viewerPassword || '')}
                            className="h-7 px-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1 font-medium"
                          >
                            {copiedKey === 'pwd' ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Lock className="w-3 h-3" />
                            )}
                            复制密码
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-slate-500 flex items-start gap-1.5 pt-1 border-t border-slate-200/70">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    外部听众扫码仅可观看实时字幕或收听当前频道，不会进入管理后台，也不自动获得会后录音与纪要权限。
                  </span>
                </p>
              </div>

              {/* Live Text Speech Broadcast (No-Mic Input Synced to Listeners) */}
              {linkedRoom.status !== '已结束' && (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-slate-500 flex items-center justify-between">
                    <span>文字发言广播</span>
                    <span className="font-normal text-slate-400">自动翻译并推送给所有听众</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={textSpeechDraft}
                      onChange={(e) => setTextSpeechDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          void handleBroadcastTextSpeech();
                        }
                      }}
                      placeholder="不使用麦克风时，在此输入文字并回车发送..."
                      className="flex-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#2563EB]"
                    />
                    <button
                      type="button"
                      disabled={!textSpeechDraft.trim() || textSpeechSending}
                      onClick={() => void handleBroadcastTextSpeech()}
                      className="h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 text-white text-xs font-medium inline-flex items-center gap-1 shrink-0 transition-colors"
                    >
                      <Send className="w-3 h-3" />
                      <span>{textSpeechSending ? '发送中' : '发送'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Entry Password & Access Control */}
              <div className="space-y-2.5">
                <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  入场密码与权限
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={editingPassword}
                    onChange={(e) => setEditingPassword(e.target.value)}
                    placeholder={
                      linkedRoom.viewerPassword
                        ? `当前已设密码（${linkedRoom.viewerPassword}）`
                        : '设置听众入场密码（可选）'
                    }
                    className="flex-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#2563EB]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateRoom(linkedRoom.id, (prev) => ({
                        ...prev,
                        viewerPassword: editingPassword.trim() || undefined,
                        updatedAt: Date.now(),
                      }));
                      setEditingPassword('');
                    }}
                    className="h-8 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium shrink-0"
                  >
                    保存
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-slate-600">允许新成员扫码加入</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={linkedRoom.entryOpen !== false}
                    onClick={() =>
                      onUpdateRoom(linkedRoom.id, (prev) => ({
                        ...prev,
                        entryOpen: prev.entryOpen === false ? true : false,
                        updatedAt: Date.now(),
                      }))
                    }
                    className={`w-10 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                      linkedRoom.entryOpen !== false
                        ? 'bg-[#2563EB] justify-end'
                        : 'bg-slate-300 justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-2xs" />
                  </button>
                </div>
              </div>

              {/* Members & Interpretation Roles */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    成员与译员角色 ({members.length})
                  </div>
                  <span className="text-[11px] text-slate-400">增减成员不中断录音</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                    placeholder="添加成员姓名..."
                    className="flex-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#2563EB]"
                  />
                  <select
                    value={newMemberRole}
                    onChange={(e) => setNewMemberRole(e.target.value as typeof newMemberRole)}
                    className="h-8 px-2 rounded-lg border border-slate-200 bg-slate-50 text-xs"
                  >
                    <option value="发言人">发言人</option>
                    <option value="主译员">主译员</option>
                    <option value="替补译员">替补译员</option>
                    <option value="听众">听众</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newMemberName.trim();
                      if (!clean) return;
                      onUpdateRoom(linkedRoom.id, (prev) => {
                        const existing = prev.members || [];
                        const newMemberId = `p-${Date.now()}`;
                        // Single active primary interpreter rule
                        const nextList =
                          newMemberRole === '主译员'
                            ? existing.map((p) =>
                                p.role === '主译员' ? { ...p, role: '替补译员' as const } : p
                              )
                            : existing;
                        return {
                          ...prev,
                          humanInterpretationEnabled:
                            prev.humanInterpretationEnabled ||
                            newMemberRole === '主译员' ||
                            newMemberRole === '替补译员',
                          activeInterpreterId:
                            newMemberRole === '主译员' ? newMemberId : prev.activeInterpreterId,
                          members: [
                            ...nextList,
                            {
                              id: newMemberId,
                              name: clean,
                              role: newMemberRole,
                              orgId: prev.orgId,
                              online: true,
                              micReady: newMemberRole === '发言人' || newMemberRole === '主译员',
                              network: 'Wi-Fi',
                              device: '网页端',
                            },
                          ],
                          updatedAt: Date.now(),
                        };
                      });
                      setNewMemberName('');
                    }}
                    className="h-8 px-3 rounded-lg bg-[#2563EB] text-white font-medium shrink-0"
                  >
                    添加
                  </button>
                </div>

                {hasPrimaryInterpreter && (
                  <p className="text-[11px] text-slate-500">
                    当前已指定唯一主译员播音，添加新主译员时原主译员将自动切换为替补译员。
                  </p>
                )}

                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-white overflow-hidden">
                  {members.length === 0 ? (
                    <div className="py-5 text-center text-slate-400">暂无其他协作成员</div>
                  ) : (
                    members.map((p) => (
                      <div key={p.id} className="px-3 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 truncate flex items-center gap-1.5">
                            <span>{p.name}</span>
                            {p.role === '主译员' && (
                              <Mic className="w-3 h-3 text-emerald-600 shrink-0" />
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">{p.role}</div>
                        </div>
                        {p.role !== '主持人' && (
                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                            {p.role === '听众' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateRoom(linkedRoom.id, (prev) => ({
                                    ...prev,
                                    activeSpeakerId: p.id,
                                    members: (prev.members || []).map((x) =>
                                      x.id === p.id ? { ...x, role: '发言人' as const, micReady: true } : x
                                    ),
                                    updatedAt: Date.now(),
                                  }))
                                }
                                className="h-6 px-2 rounded bg-[#EEF4FF] hover:bg-blue-100 text-[#2563EB] text-[10.5px] font-medium whitespace-nowrap"
                              >
                                分配发言权
                              </button>
                            )}
                            {p.role === '发言人' && (
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateRoom(linkedRoom.id, (prev) => ({
                                    ...prev,
                                    activeSpeakerId:
                                      prev.activeSpeakerId === p.id
                                        ? prev.members.find((x) => x.role === '主持人')?.id || ''
                                        : prev.activeSpeakerId,
                                    members: (prev.members || []).map((x) =>
                                      x.id === p.id ? { ...x, role: '听众' as const, micReady: false } : x
                                    ),
                                    speakerRequests: (prev.speakerRequests || []).map((r) =>
                                      r.memberId === p.id && r.status === 'approved'
                                        ? { ...r, status: 'ended' as const }
                                        : r
                                    ),
                                    updatedAt: Date.now(),
                                  }))
                                }
                                className="h-6 px-2 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/80 text-[10.5px] font-medium whitespace-nowrap"
                              >
                                收回发言权
                              </button>
                            )}
                            <select
                              value={p.role}
                              onChange={(e) => {
                                const nextRole = e.target.value as '发言人' | '主译员' | '替补译员' | '听众';
                                onUpdateRoom(linkedRoom.id, (prev) => ({
                                  ...prev,
                                  humanInterpretationEnabled:
                                    prev.humanInterpretationEnabled ||
                                    nextRole === '主译员' ||
                                    nextRole === '替补译员',
                                  activeInterpreterId:
                                    nextRole === '主译员'
                                      ? p.id
                                      : prev.activeInterpreterId === p.id
                                      ? ''
                                      : prev.activeInterpreterId,
                                  members: (prev.members || []).map((x) => {
                                    if (x.id === p.id) return { ...x, role: nextRole };
                                    if (nextRole === '主译员' && x.role === '主译员') {
                                      return { ...x, role: '替补译员' as const };
                                    }
                                    return x;
                                  }),
                                  updatedAt: Date.now(),
                                }));
                              }}
                              className="h-6 px-1.5 rounded border border-slate-200 bg-slate-50 text-[11px]"
                            >
                              <option value="发言人">发言人</option>
                              <option value="主译员">人工译员（主）</option>
                              <option value="替补译员">人工译员（替补）</option>
                              <option value="听众">听众</option>
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateRoom(linkedRoom.id, (prev) => ({
                                  ...prev,
                                  activeInterpreterId:
                                    prev.activeInterpreterId === p.id ? '' : prev.activeInterpreterId,
                                  members: (prev.members || []).filter((x) => x.id !== p.id),
                                  updatedAt: Date.now(),
                                }))
                              }
                              className="text-slate-400 hover:text-rose-600 p-1"
                              title="移除成员"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {!readOnly && linkedRoom && linkedRoom.status !== '已结束' && (
          <div className="p-4 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0 bg-slate-50/70">
            <span className="text-[11px] text-slate-500">结束协作不影响本地录音与笔记</span>
            <button
              type="button"
              onClick={onEndCollaboration}
              className="h-8 px-3 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold inline-flex items-center gap-1"
            >
              <StopCircle className="w-3.5 h-3.5" />
              结束协作
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
