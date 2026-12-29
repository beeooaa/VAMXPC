import React, { useState } from 'react';
import { Bell, Check, Copy, Edit3, Eye, Link2, Shield, Trash2, Users } from 'lucide-react';
import { MeetingNoteRecord } from '../../types/meetingNotes';

interface SharedNotesViewProps {
  notes: MeetingNoteRecord[];
  onOpenNote: (noteId: string) => void;
  onUpdateNote: (noteId: string, updater: (prev: MeetingNoteRecord) => MeetingNoteRecord) => void;
  dismissedInviteNoticeIds?: Record<string, boolean>;
  onDismissInviteNotice?: (noteId: string) => void;
  onDismissAllInviteNotices?: (noteIds: string[]) => void;
}

const ACCOUNT_TYPE_LABELS: Record<'email' | 'phone' | 'vamx', string> = {
  email: '邮箱',
  phone: '手机号',
  vamx: 'VAMX 账号',
};

export const SharedNotesView: React.FC<SharedNotesViewProps> = ({
  notes,
  onOpenNote,
  onUpdateNote,
  dismissedInviteNoticeIds: externalDismissedIds,
  onDismissInviteNotice,
  onDismissAllInviteNotices,
}) => {
  const [tab, setTab] = useState<'with-me' | 'by-me'>('with-me');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [localDismissedIds, setLocalDismissedIds] = useState<Record<string, boolean>>({});
  const dismissedInviteNoticeIds = externalDismissedIds ?? localDismissedIds;

  const sharedWithMe = notes.filter((n) => !n.inTrash && n.sharedWithMe);
  const sharedByMe = notes.filter((n) => !n.inTrash && (n.sharedMembers.length > 0 || n.shareUrl));
  const unreadInvites = sharedWithMe.filter((n) => !dismissedInviteNoticeIds[n.id]);

  const markRead = (noteId: string) => {
    if (onDismissInviteNotice) onDismissInviteNotice(noteId);
    else setLocalDismissedIds((prev) => ({ ...prev, [noteId]: true }));
  };

  const markAllRead = (noteIds: string[]) => {
    if (onDismissAllInviteNotices) {
      onDismissAllInviteNotices(noteIds);
    } else {
      const next: Record<string, boolean> = { ...localDismissedIds };
      noteIds.forEach((id) => {
        next[id] = true;
      });
      setLocalDismissedIds(next);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-5 sm:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-[#2563EB]" />
            与我共享
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            支持通过邮箱、手机号或 VAMX 账号邀请共享，权限仅区分「仅查看」和「可编辑」。
          </p>
        </div>
        <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200/90 text-xs">
          <button
            type="button"
            onClick={() => setTab('with-me')}
            className={`px-3 py-1.5 rounded-lg font-medium ${
              tab === 'with-me' ? 'bg-[#EEF4FF] text-[#2563EB]' : 'text-slate-600'
            }`}
          >
            共享给我的 ({sharedWithMe.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('by-me')}
            className={`px-3 py-1.5 rounded-lg font-medium ${
              tab === 'by-me' ? 'bg-[#EEF4FF] text-[#2563EB]' : 'text-slate-600'
            }`}
          >
            我共享出去的 ({sharedByMe.length})
          </button>
        </div>
      </div>

      {/* Incoming Share Invitation Notification Banner */}
      {tab === 'with-me' && unreadInvites.length > 0 && (
        <div className="rounded-2xl bg-[#EEF4FF] border border-blue-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-slate-800 min-w-0">
            <Bell className="w-4 h-4 text-[#2563EB] shrink-0" />
            <span className="truncate">
              您收到 <strong>{unreadInvites.length}</strong> 条新的文件共享邀请，已自动加入「与我共享」。
            </span>
          </div>
          <button
            type="button"
            onClick={() => markAllRead(unreadInvites.map((n) => n.id))}
            className="text-[#2563EB] hover:underline font-medium shrink-0"
          >
            全部标记已读
          </button>
        </div>
      )}

      {tab === 'with-me' ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 divide-y divide-slate-100">
          {sharedWithMe.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">暂无他人共享的文件</div>
          ) : (
            sharedWithMe.map((n) => {
              const perm = n.sharedPermission || 'view';
              const isNew = !dismissedInviteNoticeIds[n.id];
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    markRead(n.id);
                    onOpenNote(n.id);
                  }}
                  className="w-full px-5 py-4 text-left hover:bg-slate-50 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900 truncate">{n.title}</span>
                      {isNew && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[10px] font-medium shrink-0">
                          新邀请
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span>共享者：{n.sharedOwner || '组织成员'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{n.dateLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className={perm === 'edit' ? 'text-emerald-700 font-medium' : 'text-slate-500'}>
                        {perm === 'edit' ? '可编辑内容（不可删文件或改共享权限）' : '仅查看（只读）'}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`text-xs font-medium px-2.5 py-1 rounded-md inline-flex items-center gap-1 shrink-0 ${
                      perm === 'edit'
                        ? 'text-emerald-700 bg-emerald-50 border border-emerald-200/80'
                        : 'text-[#2563EB] bg-[#EEF4FF]'
                    }`}
                  >
                    {perm === 'edit' ? <Edit3 className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    {perm === 'edit' ? '可编辑' : '仅查看'}
                  </span>
                </button>
              );
            })
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {sharedByMe.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 py-12 text-center text-xs text-slate-400">
              尚未对外共享任何文件，可在详情页右上角点击「分享」通过邮箱、手机号或 VAMX 账号邀请。
            </div>
          ) : (
            sharedByMe.map((n) => (
              <div key={n.id} className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenNote(n.id)}
                    className="text-sm font-bold text-slate-900 hover:text-[#2563EB]"
                  >
                    {n.title}
                  </button>
                  <div className="flex items-center gap-2 text-xs">
                    <span
                      className={`px-2 py-0.5 rounded font-medium inline-flex items-center gap-1 ${
                        n.shareRevoked
                          ? 'bg-slate-100 text-slate-500'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}
                    >
                      <Shield className="w-3 h-3" />
                      {n.shareRevoked ? '外链已撤销' : '链接有效'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateNote(n.id, (prev) => ({
                          ...prev,
                          shareRevoked: !prev.shareRevoked,
                          updatedAt: Date.now(),
                        }))
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700"
                    >
                      {n.shareRevoked ? '恢复分享' : '撤销链接'}
                    </button>
                  </div>
                </div>

                {n.shareUrl && !n.shareRevoked && (
                  <div className="flex items-center justify-between gap-2 bg-slate-50 rounded-lg px-3 py-2 text-xs border border-slate-200/70">
                    <span className="font-mono text-slate-600 truncate inline-flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                      {n.shareUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(n.shareUrl || '').catch(() => {});
                        setCopiedId(n.id);
                        setTimeout(() => setCopiedId(null), 1500);
                      }}
                      className="text-[#2563EB] font-medium shrink-0 inline-flex items-center gap-1"
                    >
                      {copiedId === n.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      复制
                    </button>
                  </div>
                )}

                {n.sharedMembers.length > 0 && (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/70 overflow-hidden text-xs">
                    {n.sharedMembers.map((m) => (
                      <div key={m.id} className="px-3.5 py-2 bg-slate-50/70 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-medium text-slate-800">{m.name}</span>
                          <span className="text-slate-400 ml-2">
                            {m.email}
                            {m.accountType ? ` · ${ACCOUNT_TYPE_LABELS[m.accountType]}` : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            aria-label={`${m.name}的共享权限`}
                            value={m.permission === 'edit' ? 'edit' : 'view'}
                            onChange={(e) => {
                              const nextPerm = e.target.value as 'view' | 'edit';
                              onUpdateNote(n.id, (prev) => ({
                                ...prev,
                                sharedMembers: prev.sharedMembers.map((x) =>
                                  x.id === m.id ? { ...x, permission: nextPerm } : x
                                ),
                                updatedAt: Date.now(),
                              }));
                            }}
                            className="h-7 px-2 rounded-md border border-slate-200 bg-white text-[11px] text-slate-700"
                          >
                            <option value="view">仅查看</option>
                            <option value="edit">可编辑</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateNote(n.id, (prev) => ({
                                ...prev,
                                sharedMembers: prev.sharedMembers.filter((x) => x.id !== m.id),
                                updatedAt: Date.now(),
                              }))
                            }
                            aria-label={`移除${m.name}`}
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
