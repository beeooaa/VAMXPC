import React, { useState } from 'react';
import { Check, Copy, Link2, Shield, Users } from 'lucide-react';
import { MeetingNoteRecord } from '../../types/meetingNotes';

interface SharedNotesViewProps {
  notes: MeetingNoteRecord[];
  onOpenNote: (noteId: string) => void;
  onUpdateNote: (noteId: string, updater: (prev: MeetingNoteRecord) => MeetingNoteRecord) => void;
}

export const SharedNotesView: React.FC<SharedNotesViewProps> = ({
  notes,
  onOpenNote,
  onUpdateNote,
}) => {
  const [tab, setTab] = useState<'with-me' | 'by-me'>('with-me');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const sharedWithMe = notes.filter((n) => !n.inTrash && n.sharedWithMe);
  const sharedByMe = notes.filter((n) => !n.inTrash && (n.sharedMembers.length > 0 || n.shareUrl));

  return (
    <div className="max-w-5xl mx-auto px-5 sm:px-8 py-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Users className="w-5 h-5 text-[#2563EB]" />
            与我共享
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            统一管理共享的会议记录、音视频文件与纪要成果，支持精细权限控制与随时撤销授权。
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

      {tab === 'with-me' ? (
        <div className="bg-white rounded-2xl border border-slate-200/90 divide-y divide-slate-100">
          {sharedWithMe.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">暂无他人共享的会议笔记</div>
          ) : (
            sharedWithMe.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onOpenNote(n.id)}
                className="w-full px-5 py-4 text-left hover:bg-slate-50 flex items-center justify-between gap-4"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900">{n.title}</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    共享者：{n.sharedOwner || '组织成员'} · {n.dateLabel}
                  </div>
                </div>
                <span className="text-xs font-medium text-[#2563EB] bg-[#EEF4FF] px-2.5 py-1 rounded-md">
                  查看记录
                </span>
              </button>
            ))
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {sharedByMe.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/90 py-12 text-center text-xs text-slate-400">
              尚未对外共享任何会议笔记，可在笔记详情页右上角点击「共享」配置。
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
                  <div className="flex flex-wrap gap-2 text-xs">
                    {n.sharedMembers.map((m) => (
                      <span
                        key={m.id}
                        className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-600"
                      >
                        {m.name}（{m.permission === 'edit' ? '可编辑' : m.permission === 'comment' ? '可评论' : '仅查看'}）
                      </span>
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
