import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  MessageSquare,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { GLOBAL_ASK_QUICK_COMMANDS } from '../../data/meetingNotesSpec';
import {
  AskVamxMessage,
  CustomerKnowledgeRecord,
  GlobalAskConversation,
  MeetingNoteRecord,
} from '../../types/meetingNotes';
import { InterpretationRoom, MediaTranscriptItem } from '../../types/vamx';
import { formatNowFull, formatNowHHMM } from '../../utils/meetingAudioCapture';

interface GlobalAskVamxViewProps {
  notes: MeetingNoteRecord[];
  rooms: InterpretationRoom[];
  mediaItems: MediaTranscriptItem[];
  customers: CustomerKnowledgeRecord[];
  conversations: GlobalAskConversation[];
  activeConversationId: string | null;
  pendingInitialQuery?: string | null;
  onConsumeInitialQuery?: () => void;
  onSelectConversation: (convId: string | null) => void;
  onSaveConversations: (updater: (prev: GlobalAskConversation[]) => GlobalAskConversation[]) => void;
  onOpenNote: (noteId: string) => void;
  onOpenIntegrations?: () => void;
}

export const GlobalAskVamxView: React.FC<GlobalAskVamxViewProps> = ({
  notes,
  rooms,
  mediaItems,
  customers,
  conversations,
  activeConversationId,
  pendingInitialQuery,
  onConsumeInitialQuery,
  onSelectConversation,
  onSaveConversations,
  onOpenNote,
}) => {
  const [input, setInput] = useState('');
  const [scope, setScope] = useState<string>('全部会议');
  const [showScopeMenu, setShowScopeMenu] = useState(false);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showAllRecipes, setShowAllRecipes] = useState(false);

  const activeConv = conversations.find((c) => c.id === activeConversationId) || null;

  const buildGlobalKnowledgeContext = (queryText?: string): string => {
    const activeNotes = notes.filter((n) => !n.inTrash);
    const filteredNotes =
      scope === '全部会议'
        ? activeNotes
        : activeNotes.filter(
            (n) =>
              n.entityLink?.customerName?.includes(scope) ||
              n.entityLink?.company?.includes(scope) ||
              n.title.includes(scope) ||
              n.tags.some((t) => t.includes(scope))
          );

    const noteBlocks = filteredNotes.slice(0, 10).map((n) => {
      const actions = n.actionItems.map((a) => `${a.task}(${a.owner}/${a.deadline}/${a.status})`).join('；');
      const trans = n.rawTranscript
        .map((s) => `[${s.timeLabel}] ${s.speaker}: ${s.sourceText}`)
        .join('\n');
      return `[来源ID:${n.id} | 类型:meeting-note | 日期:${n.dateLabel} ${n.timeLabel}]\n标题：${n.title}\n来源：${n.source}\n人工笔记：${n.manualNotes}\n待办：${actions || '无'}\n转写：\n${trans}`;
    });

    const roomBlocks =
      scope === '全部会议'
        ? rooms
            .filter((r) => !r.inTrash)
            .slice(0, 4)
            .map(
              (r) =>
                `[来源ID:${r.id} | 类型:interpretation | 日期:${r.createdAt}]\n同传会议：${r.name}\n语种：${r.sourceLang}→${r.targetLang}\n发言摘录：${r.utterances
                  .slice(0, 6)
                  .map((u) => `[${u.timeLabel}] ${u.sourceText}`)
                  .join(' | ')}`
            )
        : [];

    const qLower = (queryText || '').toLowerCase();
    const sortedMedia =
      scope === '全部会议'
        ? [...mediaItems].sort((a, b) => {
            const aMatch =
              qLower &&
              ((a.title || '').toLowerCase().includes(qLower) ||
                a.fileName.toLowerCase().includes(qLower) ||
                qLower.includes((a.title || a.fileName).toLowerCase()));
            const bMatch =
              qLower &&
              ((b.title || '').toLowerCase().includes(qLower) ||
                b.fileName.toLowerCase().includes(qLower) ||
                qLower.includes((b.title || b.fileName).toLowerCase()));
            return Number(Boolean(bMatch)) - Number(Boolean(aMatch));
          })
        : [];

    const mediaBlocks = sortedMedia.slice(0, 8).map(
      (m) =>
        `[来源ID:${m.id} | 类型:media-file | 日期:${m.createdAt}]\n音视频文件：${m.title || m.fileName}\n摘要：${m.transcriptExcerpt}\n转写内容：${(m.fullTranscript || '').slice(0, 800)}`
    );

    return [...noteBlocks, ...roomBlocks, ...mediaBlocks].join('\n\n===\n\n');
  };

  const sendQuestion = async (rawQ: string) => {
    const q = rawQ.trim();
    if (!q || loading) return;
    setInput('');

    const targetConvId = activeConv?.id || `conv-${Date.now()}`;
    const userMsg: AskVamxMessage = {
      id: `gu-${Date.now()}`,
      role: 'user',
      content: q,
      createdAt: formatNowHHMM(),
      scopeLabel: scope,
    };

    const existingMsgs = activeConv?.messages || [];

    if (!activeConv) {
      const newConv: GlobalAskConversation = {
        id: targetConvId,
        title: q.slice(0, 18),
        scope,
        createdAt: formatNowFull(),
        updatedAt: formatNowFull(),
        messages: [userMsg],
      };
      onSaveConversations((prev) => [newConv, ...prev]);
      onSelectConversation(targetConvId);
    } else {
      onSaveConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? { ...c, messages: [...c.messages, userMsg], updatedAt: formatNowFull() }
            : c
        )
      );
    }

    setLoading(true);
    try {
      const resp = await fetch('/api/ask-vamx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          scopeLabel: scope,
          knowledgeBaseContext: buildGlobalKnowledgeContext(q),
          history: existingMsgs.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      const data = (await resp.json()) as {
        answer?: string;
        dataCutoffLabel?: string;
        infoSufficient?: boolean;
        statusFlags?: string[];
        citations?: AskVamxMessage['citations'];
        suggestedFollowUps?: string[];
        error?: string;
      };

      const botMsg: AskVamxMessage =
        !resp.ok || data.error
          ? {
              id: `ge-${Date.now()}`,
              role: 'assistant',
              content: data.error || 'Ask VAMX 暂时不可用，请稍后重试。',
              createdAt: formatNowHHMM(),
              error: data.error || '失败',
            }
          : {
              id: `ga-${Date.now()}`,
              role: 'assistant',
              content: data.answer || '',
              createdAt: formatNowHHMM(),
              scopeLabel: scope,
              dataCutoffLabel: data.dataCutoffLabel,
              infoSufficient: data.infoSufficient,
              statusFlags: data.statusFlags,
              citations: data.citations || [],
              suggestedFollowUps: data.suggestedFollowUps || [],
            };

      onSaveConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? { ...c, messages: [...c.messages, botMsg], updatedAt: formatNowFull() }
            : c
        )
      );
    } catch {
      onSaveConversations((prev) =>
        prev.map((c) =>
          c.id === targetConvId
            ? {
                ...c,
                messages: [
                  ...c.messages,
                  {
                    id: `ge-${Date.now()}`,
                    role: 'assistant',
                    content: '网络异常，请检查连接后重试。',
                    createdAt: formatNowHHMM(),
                    error: '网络异常',
                  },
                ],
                updatedAt: formatNowFull(),
              }
            : c
        )
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (pendingInitialQuery && pendingInitialQuery.trim()) {
      const q = pendingInitialQuery;
      onConsumeInitialQuery?.();
      void sendQuestion(q);
    }
  }, [pendingInitialQuery]);

  return (
    <div className="flex flex-col min-h-screen bg-white">
      {!activeConv ? (
        /* Calm Granola-style centered Ask workspace in crisp VAMX blue/slate */
        <div className="flex-1 flex flex-col items-center px-6 pt-20 sm:pt-28 pb-16">
          <div className="w-full max-w-[660px] space-y-8">
            <div className="space-y-2 text-center">
              <h1 className="text-[28px] sm:text-[32px] font-bold text-slate-900 tracking-tight">
                嗨，想了解哪场会议？
              </h1>
              <p className="text-xs text-slate-400">
                跨会议记录、同传归档与 {mediaItems.length} 个音视频文件统一检索问答，附来源引用与核对。
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendQuestion(input);
              }}
              className="rounded-3xl bg-white border-[1.5px] border-slate-200 focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-blue-600/15 shadow-[0_8px_30px_rgba(15,23,42,0.06)] p-4 space-y-3 transition-all"
            >
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendQuestion(input);
                  }
                }}
                placeholder="帮我整理最近一周客户提出的产品需求与未完成待办..."
                className="w-full text-sm text-slate-900 placeholder:text-slate-400 resize-none focus:outline-none bg-transparent"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowScopeMenu((v) => !v)}
                    className="h-7 px-2.5 rounded-full bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-[11px] font-medium text-slate-600 inline-flex items-center gap-1"
                  >
                    <span>{scope === '全部会议' ? '全部会议与音视频' : `客户：${scope}`}</span>
                    <ChevronDown className="w-3 h-3 text-slate-400" />
                  </button>
                  {showScopeMenu && (
                    <div className="absolute left-0 top-9 w-48 rounded-2xl bg-white border border-slate-200 shadow-xl py-1 z-40 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setScope('全部会议');
                          setShowScopeMenu(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 ${
                          scope === '全部会议' ? 'font-semibold text-[#2563EB]' : 'text-slate-700'
                        }`}
                      >
                        全部会议与音视频
                      </button>
                      {customers.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setScope(c.name);
                            setShowScopeMenu(false);
                          }}
                          className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 ${
                            scope === c.name ? 'font-semibold text-[#2563EB]' : 'text-slate-700'
                          }`}
                        >
                          客户：{c.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!input.trim() || loading}
                  className="h-8 px-4 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-35 transition-colors"
                >
                  <Send className="w-3 h-3" />
                  提问
                </button>
              </div>
            </form>

            {conversations.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-medium text-slate-400 px-1">最近对话</div>
                <div className="space-y-0.5">
                  {conversations.slice(0, 5).map((conv) => (
                    <div
                      key={conv.id}
                      onClick={() => onSelectConversation(conv.id)}
                      className="group px-3 py-2 rounded-xl hover:bg-slate-100/80 cursor-pointer flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MessageSquare className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="text-sm text-slate-800 truncate">{conv.title}</span>
                        <span className="text-[11px] text-slate-400 shrink-0">{conv.scope}</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSaveConversations((prev) => prev.filter((c) => c.id !== conv.id));
                        }}
                        className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-600"
                        title="删除对话"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              <div className="text-[11px] font-medium text-slate-400 px-1">常用指令</div>
              <div className="flex flex-wrap gap-2">
                {(showAllRecipes
                  ? GLOBAL_ASK_QUICK_COMMANDS
                  : GLOBAL_ASK_QUICK_COMMANDS.slice(0, 4)
                ).map((cmd) => (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={() => void sendQuestion(cmd.prompt)}
                    className="h-9 px-4 rounded-full bg-white border border-slate-200 hover:border-blue-300 hover:bg-[#EEF4FF] text-xs font-medium text-slate-700 hover:text-[#2563EB] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Sparkles className="w-3 h-3 text-[#2563EB]" />
                    {cmd.label}
                  </button>
                ))}
                {GLOBAL_ASK_QUICK_COMMANDS.length > 4 && (
                  <button
                    type="button"
                    onClick={() => setShowAllRecipes((v) => !v)}
                    className="h-9 px-3 rounded-full text-xs font-medium text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
                  >
                    {showAllRecipes ? '收起' : '查看全部'}
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-screen">
          <div className="sticky top-0 z-10 px-6 h-12 bg-white/95 backdrop-blur-md border-b border-slate-200/70 flex items-center justify-between gap-4">
            <div className="min-w-0 flex items-center gap-3">
              <button
                type="button"
                onClick={() => onSelectConversation(null)}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap"
              >
                ← 新对话
              </button>
              <span className="text-slate-200">|</span>
              <h2 className="text-sm font-semibold text-slate-900 truncate">{activeConv.title}</h2>
            </div>

            <select
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              className="h-7 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-full text-slate-700"
            >
              <option value="全部会议">全部会议与音视频</option>
              {customers.map((c) => (
                <option key={c.id} value={c.name}>
                  客户：{c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-8 max-w-[740px] w-full mx-auto space-y-6">
            {activeConv.messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                {msg.role === 'user' ? (
                  <div className="px-4 py-2.5 rounded-2xl bg-[#EEF4FF] border border-blue-200/70 text-sm text-slate-900 max-w-[85%]">
                    {msg.content}
                  </div>
                ) : (
                  <div
                    className={`w-full space-y-3 text-[14px] leading-7 ${
                      msg.error
                        ? 'p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-xs'
                        : 'text-slate-800'
                    }`}
                  >
                    <div className="whitespace-pre-wrap">{msg.content}</div>

                    {!msg.error && (
                      <div className="space-y-2.5 text-xs pt-1">
                        {msg.statusFlags && msg.statusFlags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {msg.statusFlags.map((flag, fi) => (
                              <span
                                key={fi}
                                className="px-2.5 py-0.5 rounded-full bg-[#EEF4FF] text-[#2563EB] text-[10px] font-medium"
                              >
                                {flag}
                              </span>
                            ))}
                          </div>
                        )}
                        {msg.dataCutoffLabel && (
                          <div className="text-[11px] text-slate-400">
                            信息截止：{msg.dataCutoffLabel}
                          </div>
                        )}
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="space-y-1.5">
                            {msg.citations.map((cit, ci) => {
                              const matchedNote = notes.find((n) => n.id === cit.sourceId);
                              return (
                                <button
                                  key={ci}
                                  type="button"
                                  disabled={!matchedNote}
                                  onClick={() => matchedNote && onOpenNote(matchedNote.id)}
                                  className="w-full text-left px-3 py-2 rounded-xl bg-slate-50 hover:bg-[#EEF4FF] border border-slate-200/80 text-[11px] text-slate-600 flex items-start gap-2 disabled:cursor-default transition-colors"
                                >
                                  <ExternalLink className="w-3 h-3 mt-0.5 shrink-0 text-[#2563EB]" />
                                  <span>
                                    <span className="font-semibold text-slate-900">
                                      {cit.sourceTitle}
                                    </span>
                                    {cit.timestamp ? ` (${cit.timestamp})` : ''}：{cit.quote}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {msg.suggestedFollowUps && msg.suggestedFollowUps.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {msg.suggestedFollowUps.map((f, fi) => (
                              <button
                                key={fi}
                                type="button"
                                onClick={() => void sendQuestion(f)}
                                className="px-3 py-1 rounded-full bg-[#EEF4FF] hover:bg-blue-100/80 text-[#2563EB] text-[11px] font-medium"
                              >
                                {f}
                              </button>
                            ))}
                          </div>
                        )}
                        <div className="flex items-center gap-2 pt-1 text-slate-400">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(msg.content).catch(() => {});
                              setCopiedId(msg.id);
                              setTimeout(() => setCopiedId(null), 1500);
                            }}
                            className="h-7 px-2.5 rounded-full border border-slate-200 bg-white hover:bg-slate-50 hover:text-slate-800 inline-flex items-center gap-1 text-[11px]"
                          >
                            {copiedId === msg.id ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            复制回答
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="inline-flex items-center gap-2 text-xs text-slate-500">
                <span className="w-3.5 h-3.5 rounded-full border-2 border-[#2563EB] border-t-transparent animate-spin" />
                正在跨会议知识库检索并核对时间冲突...
              </div>
            )}
          </div>

          <div className="sticky bottom-5 px-6 pb-5 pt-2 pointer-events-none">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendQuestion(input);
              }}
              className="pointer-events-auto max-w-[700px] mx-auto h-12 pl-5 pr-2 rounded-full bg-white/95 backdrop-blur-md border border-slate-200 focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-blue-600/15 shadow-[0_8px_28px_rgba(15,23,42,0.08)] flex items-center gap-2 transition-all"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="继续追问..."
                className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="h-8 px-4 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-35"
              >
                <Send className="w-3 h-3" />
                发送
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
