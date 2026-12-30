import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Headphones,
  Link2,
  Mic,
  Plus,
  QrCode,
  Radio,
  Search,
  Send,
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

type DrawerTab = 'invite' | 'members' | 'settings';

const SwitchRow: React.FC<{
  label: string;
  description?: string;
  checked: boolean;
  onToggle: () => void;
  disabled?: boolean;
}> = ({ label, description, checked, onToggle, disabled = false }) => (
  <div className="py-3 flex items-center justify-between gap-4">
    <div className="min-w-0 space-y-0.5">
      <div className="text-[13px] font-medium text-slate-800">{label}</div>
      {description && <div className="text-[11px] text-slate-400 leading-snug">{description}</div>}
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={onToggle}
      className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        checked ? 'bg-[#2563EB] justify-end' : 'bg-slate-200 justify-start'
      }`}
    >
      <span className="w-4 h-4 rounded-full bg-white shadow-2xs" />
    </button>
  </div>
);

export const RecordCollaborationDrawer: React.FC<RecordCollaborationDrawerProps> = ({
  isOpen,
  note,
  linkedRoom,
  onClose,
  onEnableCollaboration,
  onUpdateRoom,
  onEndCollaboration,
  readOnly = false,
}) => {
  const [activeTab, setActiveTab] = useState<DrawerTab>('invite');
  const [collabMode, setCollabMode] = useState<'ai-caption' | 'human-interpretation'>('ai-caption');
  const [enableAiVoiceBroadcast, setEnableAiVoiceBroadcast] = useState(false);
  const [textSpeechDraft, setTextSpeechDraft] = useState('');
  const [textSpeechSending, setTextSpeechSending] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<'发言人' | '主译员' | '替补译员' | '听众'>('发言人');
  const [showAddMemberForm, setShowAddMemberForm] = useState(false);
  const [memberQuery, setMemberQuery] = useState('');
  const [memberRoleFilter, setMemberRoleFilter] = useState<'all' | 'staff' | 'speaker' | 'listener'>('all');
  const [visibleMemberLimit, setVisibleMemberLimit] = useState(20);
  const [editingPassword, setEditingPassword] = useState('');

  const languageRuleSummary = useMemo(() => {
    const mode = note.translationMode || (note.enableLiveTranslation ? 'fixed' : 'transcribe-only');
    if (mode === 'bilingual') {
      const a = getRecordLangLabel(note.bilingualPair?.[0] || 'zh');
      const b = getRecordLangLabel(note.bilingualPair?.[1] || 'en');
      return `${a} ↔ ${b}`;
    }
    if (mode === 'multilingual') {
      const inputs = (note.multiInputLangs && note.multiInputLangs.length > 0
        ? note.multiInputLangs
        : ['zh', 'en']
      ).map(getRecordLangLabel);
      return `多语言 · ${inputs.join(' / ')}`;
    }
    if (mode === 'transcribe-only') {
      return `仅转写 · ${getRecordLangLabel(note.sourceLang || 'zh')}`;
    }
    return `${getRecordLangLabel(note.sourceLang || 'en')} → ${getRecordLangLabel(note.targetLang || 'zh')}`;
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

  const joinUrl = linkedRoom ? buildRoomJoinUrl(linkedRoom.inviteCode, linkedRoom.id) : '';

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

  const modeLabel = linkedRoom?.humanInterpretationEnabled
    ? '人工同传'
    : linkedRoom?.aiVoiceBroadcastEnabled
    ? 'AI 字幕 + 译音'
    : 'AI 实时字幕';

  const statusText =
    linkedRoom?.status === '已结束'
      ? '已结束'
      : isClosedEntry
      ? '已停止入场'
      : '进行中';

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
        body: JSON.stringify({ text: clean, sourceLang, targetLang }),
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
      className="fixed inset-0 z-50 bg-slate-900/20 backdrop-blur-[1px] flex justify-end"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[400px] bg-white h-full shadow-2xl border-l border-slate-200/80 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clean Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-slate-900 flex items-center gap-2 truncate">
              {readOnly ? (
                <Users className="w-4 h-4 text-[#2563EB] shrink-0" />
              ) : (
                <Radio className="w-4 h-4 text-[#2563EB] shrink-0" />
              )}
              <span>{readOnly ? '参与成员' : '会议协作'}</span>
            </h2>
            {linkedRoom && !readOnly && (
              <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                <span
                  className={
                    linkedRoom.status === '已结束'
                      ? 'text-slate-400'
                      : isClosedEntry
                      ? 'text-amber-600 font-medium'
                      : 'text-emerald-600 font-medium'
                  }
                >
                  {statusText}
                </span>
                <span aria-hidden="true">·</span>
                <span>{modeLabel}</span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={readOnly ? '关闭成员面板' : '关闭协作面板'}
            className="w-7 h-7 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Remote Speaker Strip (always visible when live so host never misses it) */}
        {!readOnly && linkedRoom && activeRemoteSpeaker && (
          <div className="px-6 py-2.5 bg-emerald-50/80 border-b border-emerald-100 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0 flex items-center gap-2">
              <Mic className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <div className="min-w-0 text-xs">
                <span className="font-medium text-emerald-950 truncate block">
                  正在发言：{activeRemoteSpeaker.name}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onUpdateRoom(linkedRoom.id, endRemoteSpeakerInRoom)}
              className="h-7 px-2.5 rounded-lg bg-white border border-emerald-200 hover:bg-emerald-50 text-emerald-700 text-[11px] font-medium shrink-0 transition-colors cursor-pointer"
            >
              结束发言
            </button>
          </div>
        )}

        {/* Segmented Tabs (only when room is active) */}
        {!readOnly && linkedRoom && (
          <div className="px-6 pt-3.5 pb-1 shrink-0">
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100/90 rounded-xl text-xs">
              {(
                [
                  { id: 'invite', label: '邀请' },
                  {
                    id: 'members',
                    label: `成员 ${members.length}`,
                    badge: pendingRequests.length,
                  },
                  { id: 'settings', label: '设置' },
                ] as const
              ).map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`h-8 rounded-lg font-medium transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {'badge' in tab && tab.badge > 0 && (
                      <span className="min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[10px] font-semibold inline-flex items-center justify-center tabular-nums">
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Main Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 text-xs">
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
                <div className="space-y-5">
                  <div className="space-y-1">
                    <div className="text-[11px] text-slate-400">语言配置</div>
                    <div className="text-sm font-medium text-slate-900">{languageRuleSummary}</div>
                    <p className="text-[11px] text-slate-400 leading-relaxed pt-0.5">
                      会议已结束，邀请入口与角色管理已关闭。
                    </p>
                  </div>

                  <div className="border-t border-slate-100 pt-4 space-y-2">
                    <div className="text-[11px] font-medium text-slate-400">
                      历史成员 · {historicalList.length}
                    </div>
                    <div className="divide-y divide-slate-100">
                      {historicalList.length === 0 ? (
                        <div className="py-8 text-center text-slate-400">暂无历史参会记录</div>
                      ) : (
                        historicalList.map((p) => (
                          <div
                            key={p.id}
                            className="py-2.5 flex items-center justify-between gap-2"
                          >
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
            <div className="space-y-5">
              <div className="space-y-1">
                <div className="text-[11px] text-slate-400">当前语言规则</div>
                <div className="text-sm font-medium text-slate-900">{languageRuleSummary}</div>
              </div>

              <div className="space-y-2.5">
                <div className="text-[11px] font-medium text-slate-400">选择协作模式</div>
                <button
                  type="button"
                  onClick={() => setCollabMode('ai-caption')}
                  className={`w-full p-3.5 rounded-xl border text-left transition-colors space-y-1 cursor-pointer ${
                    collabMode === 'ai-caption'
                      ? 'bg-[#EEF4FF]/70 border-[#2563EB] text-slate-900'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="font-semibold text-[13px] flex items-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5 text-[#2563EB]" />
                    AI 实时字幕翻译
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    实时转写并推送多语种字幕，听众免下载扫码观看。
                  </p>
                </button>

                {collabMode === 'ai-caption' && (
                  <label className="px-3.5 py-2.5 rounded-xl bg-slate-50 flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableAiVoiceBroadcast}
                      onChange={(e) => setEnableAiVoiceBroadcast(e.target.checked)}
                      className="rounded border-slate-300 text-[#2563EB] accent-[#2563EB]"
                    />
                    <Volume2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="text-xs text-slate-700">同时开启 AI 译音广播</span>
                  </label>
                )}

                <button
                  type="button"
                  onClick={() => setCollabMode('human-interpretation')}
                  className={`w-full p-3.5 rounded-xl border text-left transition-colors space-y-1 cursor-pointer ${
                    collabMode === 'human-interpretation'
                      ? 'bg-[#EEF4FF]/70 border-[#2563EB] text-slate-900'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="font-semibold text-[13px] flex items-center gap-1.5">
                    <Headphones className="w-3.5 h-3.5 text-[#2563EB]" />
                    人工同声传译
                  </div>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    由主译员独立广播人工译音，听众可切换原声、译音或混听。
                  </p>
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  onEnableCollaboration(collabMode, {
                    aiVoiceBroadcastEnabled:
                      collabMode === 'ai-caption' ? enableAiVoiceBroadcast : false,
                  })
                }
                className="w-full h-10 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium transition-colors cursor-pointer"
              >
                开启协作并生成二维码
              </button>
            </div>
          ) : activeTab === 'invite' ? (
            /* Tab 1: Invite — Calm, Focused, Zero Clutter */
            <div className="space-y-6">
              {linkedRoom.status !== '已结束' && joinUrl ? (
                <div className="flex flex-col items-center text-center space-y-4 pt-1">
                  <div className="p-3 rounded-2xl bg-white border border-slate-200/80 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.08)]">
                    <QrCodeDisplay
                      value={joinUrl}
                      size={140}
                      downloadFilename={`${(note.title || 'VAMX_协作会议').replace(/\s+/g, '_')}_二维码.png`}
                      downloadLabel="保存二维码"
                    />
                  </div>

                  {/* Clean Invite Code Display */}
                  <div className="space-y-1">
                    <div className="text-[11px] text-slate-400">6 位入场码</div>
                    <button
                      type="button"
                      onClick={() => handleCopy('code', linkedRoom.inviteCode)}
                      title="点击复制入场码"
                      className="inline-flex items-center gap-2 font-mono tabular-nums text-2xl font-semibold tracking-[0.22em] text-slate-900 hover:text-[#2563EB] transition-colors cursor-pointer pl-2"
                    >
                      <span>{linkedRoom.inviteCode}</span>
                      {copiedKey === 'code' ? (
                        <Check className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Copy className="w-4 h-4 text-slate-300" />
                      )}
                    </button>
                  </div>

                  <div className="w-full space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleCopy('link', joinUrl)}
                      className="w-full h-10 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      {copiedKey === 'link' ? (
                        <>
                          <Check className="w-4 h-4" />
                          <span>已复制邀请链接</span>
                        </>
                      ) : (
                        <>
                          <Link2 className="w-4 h-4" />
                          <span>复制邀请链接</span>
                        </>
                      )}
                    </button>

                    <div className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5 flex-wrap pt-0.5">
                      <span>{languageRuleSummary}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {linkedRoom.viewerPassword ? `密码 ${linkedRoom.viewerPassword}` : '免密进入'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('settings')}
                        className="text-[#2563EB] hover:underline cursor-pointer"
                      >
                        修改设置
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-10 text-center space-y-1.5">
                  <div className="text-sm font-medium text-slate-700">协作已结束</div>
                  <p className="text-xs text-slate-400">二维码与邀请链接已停止使用</p>
                </div>
              )}

              {/* Active Subtitle Languages Summary */}
              {activeLangs.length > 0 && linkedRoom.status !== '已结束' && (
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3 text-[11px]">
                  <span className="text-slate-400 shrink-0">开放字幕语言</span>
                  <span className="text-slate-700 font-medium text-right truncate">
                    {activeLangs.map(getRecordLangLabel).join(' · ')}
                  </span>
                </div>
              )}

              {/* Compact Quick Text Broadcast */}
              {linkedRoom.status !== '已结束' && (
                <div className="pt-4 border-t border-slate-100 space-y-2">
                  <div className="text-[11px] text-slate-400">文字广播（免开麦推送字幕）</div>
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
                      placeholder="输入文字并回车发送..."
                      className="flex-1 h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-600/10"
                    />
                    <button
                      type="button"
                      disabled={!textSpeechDraft.trim() || textSpeechSending}
                      onClick={() => void handleBroadcastTextSpeech()}
                      className="h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-medium inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Send className="w-3 h-3" />
                      <span>{textSpeechSending ? '发送中' : '发送'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : activeTab === 'members' ? (
            /* Tab 2: Members & Requests — Scalable for 100+ Members */
            (() => {
              const rolePriority: Record<string, number> = {
                主持人: 0,
                主译员: 1,
                替补译员: 2,
                发言人: 3,
                听众: 4,
              };
              const staffCount = members.filter(
                (m) => m.role === '主持人' || m.role === '主译员' || m.role === '替补译员'
              ).length;
              const speakerCount = members.filter((m) => m.role === '发言人').length;
              const listenerCount = members.filter((m) => m.role === '听众').length;

              const q = memberQuery.trim().toLowerCase();
              const filteredMembers = members
                .filter((m) => {
                  if (memberRoleFilter === 'staff') {
                    if (m.role !== '主持人' && m.role !== '主译员' && m.role !== '替补译员') return false;
                  } else if (memberRoleFilter === 'speaker') {
                    if (m.role !== '发言人') return false;
                  } else if (memberRoleFilter === 'listener') {
                    if (m.role !== '听众') return false;
                  }
                  if (q && !m.name.toLowerCase().includes(q) && !m.role.toLowerCase().includes(q)) {
                    return false;
                  }
                  return true;
                })
                .sort((a, b) => (rolePriority[a.role] ?? 9) - (rolePriority[b.role] ?? 9));

              const visibleMembers = filteredMembers.slice(0, visibleMemberLimit);
              const remainingCount = filteredMembers.length - visibleMembers.length;

              const handleAddMember = () => {
                const clean = newMemberName.trim();
                if (!clean) return;
                onUpdateRoom(linkedRoom.id, (prev) => {
                  const existing = prev.members || [];
                  const newMemberId = `p-${Date.now()}`;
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
                setShowAddMemberForm(false);
              };

              return (
                <div className="space-y-4">
                  {pendingRequests.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-medium text-amber-700 flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                        <span>发言申请 ({pendingRequests.length})</span>
                      </div>
                      <div className="divide-y divide-slate-100 border-y border-slate-100">
                        {pendingRequests.map((req) => (
                          <div key={req.id} className="py-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 truncate">
                                {req.requesterName}
                              </div>
                              <div className="text-[11px] text-slate-400">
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
                                className="h-7 px-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-medium transition-colors cursor-pointer"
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
                                className="h-7 px-2.5 rounded-lg text-slate-500 hover:bg-slate-100 text-[11px] transition-colors cursor-pointer"
                              >
                                忽略
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Search Bar + Add Member Toggle */}
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 min-w-0">
                      <Search className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={memberQuery}
                        onChange={(e) => {
                          setMemberQuery(e.target.value);
                          setVisibleMemberLimit(20);
                        }}
                        placeholder={`搜索 ${members.length} 位成员...`}
                        className="w-full h-9 pl-8 pr-7 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#2563EB]"
                      />
                      {memberQuery && (
                        <button
                          type="button"
                          onClick={() => setMemberQuery('')}
                          aria-label="清除搜索"
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-300 hover:text-slate-600 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowAddMemberForm((v) => !v)}
                      title="添加成员"
                      className={`h-9 px-2.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer ${
                        showAddMemberForm
                          ? 'bg-[#EEF4FF] border-[#2563EB]/40 text-[#2563EB]'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>添加</span>
                    </button>
                  </div>

                  {/* Collapsible Add Member Form */}
                  {showAddMemberForm && (
                    <div className="p-2.5 rounded-xl bg-slate-50 flex items-center gap-1.5">
                      <input
                        type="text"
                        autoFocus
                        value={newMemberName}
                        onChange={(e) => setNewMemberName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newMemberName.trim()) {
                            e.preventDefault();
                            handleAddMember();
                          }
                        }}
                        placeholder="输入成员姓名..."
                        className="flex-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#2563EB]"
                      />
                      <select
                        value={newMemberRole}
                        onChange={(e) => setNewMemberRole(e.target.value as typeof newMemberRole)}
                        className="h-8 px-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-700"
                      >
                        <option value="发言人">发言人</option>
                        <option value="主译员">主译员</option>
                        <option value="替补译员">替补译员</option>
                        <option value="听众">听众</option>
                      </select>
                      <button
                        type="button"
                        disabled={!newMemberName.trim()}
                        onClick={handleAddMember}
                        className="h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 text-white text-xs font-medium shrink-0 cursor-pointer disabled:cursor-not-allowed"
                      >
                        确定
                      </button>
                    </div>
                  )}

                  {/* Clean Role Filter Tabs (keeps 90+ listeners out of the way of speakers & interpreters) */}
                  <div className="flex items-center gap-4 border-b border-slate-100 text-[11px] overflow-x-auto">
                    {(
                      [
                        { id: 'all', label: `全部 ${members.length}` },
                        { id: 'staff', label: `主持/译员 ${staffCount}` },
                        { id: 'speaker', label: `发言人 ${speakerCount}` },
                        { id: 'listener', label: `听众 ${listenerCount}` },
                      ] as const
                    ).map((f) => {
                      const active = memberRoleFilter === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            setMemberRoleFilter(f.id);
                            setVisibleMemberLimit(20);
                          }}
                          className={`pb-2 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'border-[#2563EB] text-[#2563EB] font-medium'
                              : 'border-transparent text-slate-400 hover:text-slate-700'
                          }`}
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Clean Flat Sorted & Windowed Member List */}
                  <div className="divide-y divide-slate-100">
                    {visibleMembers.length === 0 ? (
                      <div className="py-8 text-center text-slate-400">
                        {memberQuery ? '没有匹配的成员' : '当前分类暂无成员'}
                      </div>
                    ) : (
                      visibleMembers.map((p) => (
                        <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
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
                        <div className="flex items-center gap-1.5 shrink-0">
                          {p.role === '听众' && (
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateRoom(linkedRoom.id, (prev) => ({
                                  ...prev,
                                  activeSpeakerId: p.id,
                                  members: (prev.members || []).map((x) =>
                                    x.id === p.id
                                      ? { ...x, role: '发言人' as const, micReady: true }
                                      : x
                                  ),
                                  updatedAt: Date.now(),
                                }))
                              }
                              className="h-7 px-2 rounded-lg text-[#2563EB] hover:bg-[#EEF4FF] text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer"
                            >
                              发言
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
                                    x.id === p.id
                                      ? { ...x, role: '听众' as const, micReady: false }
                                      : x
                                  ),
                                  speakerRequests: (prev.speakerRequests || []).map((r) =>
                                    r.memberId === p.id && r.status === 'approved'
                                      ? { ...r, status: 'ended' as const }
                                      : r
                                  ),
                                  updatedAt: Date.now(),
                                }))
                              }
                              className="h-7 px-2 rounded-lg text-rose-600 hover:bg-rose-50 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer"
                            >
                              收回
                            </button>
                          )}
                          <select
                            value={p.role}
                            onChange={(e) => {
                              const nextRole = e.target.value as
                                | '发言人'
                                | '主译员'
                                | '替补译员'
                                | '听众';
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
                            className="h-7 px-1.5 rounded-lg border border-slate-200 bg-white text-[11px] text-slate-700"
                          >
                            <option value="发言人">发言人</option>
                            <option value="主译员">主译员</option>
                            <option value="替补译员">替补译员</option>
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
                            className="text-slate-300 hover:text-rose-500 p-1 transition-colors cursor-pointer"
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

              {remainingCount > 0 && (
                <button
                  type="button"
                  onClick={() => setVisibleMemberLimit((n) => n + 30)}
                  className="w-full h-8 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs text-slate-600 font-medium transition-colors cursor-pointer"
                >
                  显示更多（还有 {remainingCount} 人）
                </button>
              )}

              {hasPrimaryInterpreter && (
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  同一频道仅一名主译员播音，指定新主译员时原主译员将自动转为替补。
                </p>
              )}
                </div>
              );
            })()
          ) : (
            /* Tab 3: Settings — Clean Uniform Switch List */
            <div className="space-y-5">
              <div className="divide-y divide-slate-100 border-b border-slate-100">
                <SwitchRow
                  label="允许新成员扫码加入"
                  checked={linkedRoom.entryOpen !== false}
                  onToggle={() =>
                    onUpdateRoom(linkedRoom.id, (prev) => ({
                      ...prev,
                      entryOpen: prev.entryOpen === false ? true : false,
                      updatedAt: Date.now(),
                    }))
                  }
                />
                <SwitchRow
                  label="推送实时字幕"
                  description="决定听众在会议进行期间能否看字幕"
                  checked={linkedRoom.audienceCaptionsEnabled !== false}
                  onToggle={() =>
                    onUpdateRoom(linkedRoom.id, (prev) => ({
                      ...prev,
                      audienceCaptionsEnabled: !prev.audienceCaptionsEnabled,
                      updatedAt: Date.now(),
                    }))
                  }
                />
                <SwitchRow
                  label="会后允许回看字幕"
                  description="默认关闭，与实时字幕权限相互独立"
                  checked={Boolean(linkedRoom.postMeetingCaptionsAllowed)}
                  onToggle={() =>
                    onUpdateRoom(linkedRoom.id, (prev) => ({
                      ...prev,
                      postMeetingCaptionsAllowed: !prev.postMeetingCaptionsAllowed,
                      updatedAt: Date.now(),
                    }))
                  }
                />
                {!linkedRoom.humanInterpretationEnabled && (
                  <SwitchRow
                    label="AI 译音广播"
                    description="开启后听众可收听 AI 译音或双轨混听"
                    checked={Boolean(linkedRoom.aiVoiceBroadcastEnabled)}
                    onToggle={() =>
                      onUpdateRoom(linkedRoom.id, (prev) => ({
                        ...prev,
                        aiVoiceBroadcastEnabled: !prev.aiVoiceBroadcastEnabled,
                        updatedAt: Date.now(),
                      }))
                    }
                  />
                )}
                {linkedRoom.humanInterpretationEnabled && linkedRoom.status !== '已结束' && (
                  <SwitchRow
                    label="人工译音广播"
                    description="关闭仅暂停人工译音，不影响原声与 AI 字幕"
                    checked={!linkedRoom.interpreterBroadcastPaused}
                    onToggle={() =>
                      onUpdateRoom(linkedRoom.id, (prev) => ({
                        ...prev,
                        interpreterBroadcastPaused: !prev.interpreterBroadcastPaused,
                        updatedAt: Date.now(),
                      }))
                    }
                  />
                )}
              </div>

              {/* Password Field */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-medium text-slate-800">入场密码</span>
                  {linkedRoom.viewerPassword && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateRoom(linkedRoom.id, (prev) => ({
                          ...prev,
                          viewerPassword: undefined,
                          updatedAt: Date.now(),
                        }))
                      }
                      className="text-[11px] text-rose-500 hover:underline cursor-pointer"
                    >
                      清除密码
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={editingPassword}
                    onChange={(e) => setEditingPassword(e.target.value)}
                    placeholder={
                      linkedRoom.viewerPassword
                        ? `当前：${linkedRoom.viewerPassword}`
                        : '留空为免密进入'
                    }
                    className="flex-1 h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs focus:outline-none focus:border-[#2563EB]"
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
                    className="h-9 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium shrink-0 cursor-pointer"
                  >
                    保存
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 leading-relaxed pt-1">
                外部听众仅可访问本场允许的字幕或音频，不会进入管理后台。
              </p>
            </div>
          )}
        </div>

        {/* Calm Sticky Footer */}
        {!readOnly && linkedRoom && linkedRoom.status !== '已结束' && (
          <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-between gap-3 shrink-0 bg-white">
            <span className="text-[11px] text-slate-400 leading-snug">
              仅关闭共享，不影响会议与录音
            </span>
            <button
              type="button"
              onClick={onEndCollaboration}
              className="h-8 px-3 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
            >
              <StopCircle className="w-3.5 h-3.5" />
              <span>结束协作</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
