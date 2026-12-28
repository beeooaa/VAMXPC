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
  ShieldCheck,
  StopCircle,
  Users,
  X,
} from 'lucide-react';
import { MeetingNoteRecord } from '../../types/meetingNotes';
import { InterpretationRoom } from '../../types/vamx';
import { getRecordLangLabel } from '../../utils/meetingDraft';

interface RecordCollaborationDrawerProps {
  isOpen: boolean;
  note: MeetingNoteRecord;
  linkedRoom: InterpretationRoom | null;
  onClose: () => void;
  onEnableCollaboration: (mode: 'ai-caption' | 'human-interpretation') => void;
  onUpdateRoom: (roomId: string, updater: (prev: InterpretationRoom) => InterpretationRoom) => void;
  onEndCollaboration: () => void;
  onOpenFullBooth?: (roomId: string) => void;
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
}) => {
  const [collabMode, setCollabMode] = useState<'ai-caption' | 'human-interpretation'>('ai-caption');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<'发言人' | '主译员' | '替补译员' | '听众'>('发言人');
  const [editingPassword, setEditingPassword] = useState('');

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
    ? `${typeof window !== 'undefined' ? window.location.origin : ''}/?join=${encodeURIComponent(
        linkedRoom.inviteCode
      )}&room=${encodeURIComponent(linkedRoom.id)}`
    : '';

  const qrImgUrl = joinUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=10&data=${encodeURIComponent(
        joinUrl
      )}`
    : '';

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleDownloadQr = () => {
    if (!qrImgUrl) return;
    const a = document.createElement('a');
    a.href = qrImgUrl;
    a.download = `${(note.title || 'VAMX_协作会议').replace(/\s+/g, '_')}_二维码.png`;
    a.target = '_blank';
    a.rel = 'noreferrer';
    a.click();
  };

  const isClosedEntry = Boolean(linkedRoom?.status === '已结束' || linkedRoom?.entryOpen === false);
  const members = linkedRoom?.members || [];
  const hasPrimaryInterpreter = members.some((p) => p.role === '主译员');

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
            <Radio className="w-4 h-4 text-[#2563EB] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 truncate">会议协作</h2>
              <p className="text-[11px] text-slate-500 truncate">
                与当前记录共用同一条主记录，不重复生成文件
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭协作面板"
            className="w-7 h-7 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {!linkedRoom ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2">
                <div className="font-semibold text-slate-900">按需开启多人协作</div>
                <p className="text-slate-600 leading-relaxed">
                  普通录音与转写无需创建房间。需要让参会人扫码看实时字幕，或启用人工同声传译时，再在此开启协作。
                </p>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-slate-500">选择协作方式</div>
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
                    AI 实时字幕共享
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    生成二维码与入会链接，参会人手机免下载查看多语言实时字幕，不会自动获得会后录音与纪要权限。
                  </p>
                </button>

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
                    支持主持人、发言人、主译员、替补译员与听众角色；同一频道仅允许一名主译员播音，原声与译声可按授权分开留存。
                  </p>
                </button>
              </div>

              <button
                type="button"
                onClick={() => onEnableCollaboration(collabMode)}
                className="w-full h-10 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold transition-colors"
              >
                开启会议协作
              </button>
            </div>
          ) : (
            <>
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
                    {linkedRoom.humanInterpretationEnabled ? '人工同传' : 'AI 字幕协作'}
                  </span>
                </div>

                {/* Only active languages shown */}
                {activeLangs.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                    <span className="text-slate-400">当前开放语言：</span>
                    {activeLangs.map((code) => (
                      <span key={code} className="font-medium text-slate-800">
                        {getRecordLangLabel(code)}
                      </span>
                    ))}
                  </div>
                )}

                {linkedRoom.status !== '已结束' && qrImgUrl && (
                  <div className="flex items-center gap-3 pt-1">
                    <img
                      src={qrImgUrl}
                      alt="参会二维码"
                      className="w-24 h-24 rounded-xl border border-slate-200 bg-white p-1 shrink-0"
                    />
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="text-[11px] text-slate-500">
                        入会码：
                        <span className="font-mono font-semibold text-slate-900 ml-1">
                          {linkedRoom.inviteCode}
                        </span>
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
                          复制入会码
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadQr}
                          className="h-7 px-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1 font-medium"
                        >
                          <Download className="w-3 h-3" />
                          保存二维码
                        </button>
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
                          <div className="flex items-center gap-1.5 shrink-0">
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

              {onOpenFullBooth && (
                <button
                  type="button"
                  onClick={() => onOpenFullBooth(linkedRoom.id)}
                  className="w-full h-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium inline-flex items-center justify-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  打开专业同传译员台
                </button>
              )}
            </>
          )}
        </div>

        {linkedRoom && linkedRoom.status !== '已结束' && (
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
