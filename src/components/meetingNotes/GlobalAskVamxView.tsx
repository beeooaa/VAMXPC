import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  FileAudio,
  FileText,
  Folder,
  Send,
  Sparkles,
} from 'lucide-react';
import { GLOBAL_ASK_QUICK_COMMANDS } from '../../data/meetingNotesSpec';
import {
  AskVamxMessage,
  CustomerKnowledgeRecord,
  GlobalAskConversation,
  MeetingNoteRecord,
  MeetingTemplateItem,
} from '../../types/meetingNotes';
import { InterpretationRoom, MediaFolder, MediaTranscriptItem } from '../../types/vamx';
import { formatNowFull, formatNowHHMM } from '../../utils/meetingAudioCapture';
import { isBlankMeetingRecord } from '../../utils/meetingDraft';

interface GlobalAskVamxViewProps {
  notes: MeetingNoteRecord[];
  rooms: InterpretationRoom[];
  mediaItems: MediaTranscriptItem[];
  mediaFolders?: MediaFolder[];
  templates?: MeetingTemplateItem[];
  customers: CustomerKnowledgeRecord[];
  conversations: GlobalAskConversation[];
  activeConversationId: string | null;
  pendingInitialQuery?: string | null;
  pendingInitialScopeFolder?: { id: string; name: string } | null;
  onConsumeInitialQuery?: () => void;
  onConsumeInitialScopeFolder?: () => void;
  onSelectConversation: (convId: string | null) => void;
  onSaveConversations: (updater: (prev: GlobalAskConversation[]) => GlobalAskConversation[]) => void;
  onOpenNote: (noteId: string) => void;
  onOpenMediaItem?: (mediaId: string) => void;
  onOpenIntegrations?: () => void;
  sandboxAskHandler?: (question: string, scopeLabel: string) => Promise<AskVamxMessage>;
}

type AskScopeSelection =
  | { kind: 'all'; label: string }
  | { kind: 'folder'; id: string; label: string }
  | { kind: 'note'; id: string; label: string }
  | { kind: 'media'; id: string; label: string };

export const GlobalAskVamxView: React.FC<GlobalAskVamxViewProps> = ({
  notes,
  rooms,
  mediaItems,
  mediaFolders = [],
  templates = [],
  conversations,
  activeConversationId,
  pendingInitialQuery,
  pendingInitialScopeFolder,
  onConsumeInitialQuery,
  onConsumeInitialScopeFolder,
  onSelectConversation,
  onSaveConversations,
  onOpenNote,
  onOpenMediaItem,
  sandboxAskHandler,
}) => {
  const [input, setInput] = useState('');
  const [scopeSel, setScopeSel] = useState<AskScopeSelection>({ kind: 'all', label: '全部文件' });
  const [showScopeMenu, setShowScopeMenu] = useState(false);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showAllRecipes, setShowAllRecipes] = useState(false);
  const scopeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (scopeRef.current && !scopeRef.current.contains(e.target as Node)) {
        setShowScopeMenu(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const activeConv = conversations.find((c) => c.id === activeConversationId) || null;
  const activeNotes = useMemo(() => notes.filter((n) => !n.inTrash && !isBlankMeetingRecord(n)), [notes]);
  const nonAllFolders = useMemo(
    () => mediaFolders.filter((f) => f.id !== 'folder-all'),
    [mediaFolders]
  );

  // Merge standard quick commands with reusable existing templates
  const combinedRecipes = useMemo(() => {
    const fromTemplates = templates.slice(0, 6).map((tpl) => ({
      id: `tpl-${tpl.id}`,
      label: tpl.name.replace(/（.*?）|\(.*?\)/g, ''),
      prompt: `请按「${tpl.name}」结构整理当前范围内的核心内容：${tpl.description}。务必区分不同客户、项目以及历史版本与最新确认信息。`,
    }));
    return [...GLOBAL_ASK_QUICK_COMMANDS, ...fromTemplates];
  }, [templates]);

  const buildGlobalKnowledgeContext = (queryText?: string, overrideScope?: AskScopeSelection): string => {
    const activeScope = overrideScope || scopeSel;
    const folderDesc =
      activeScope.kind === 'folder'
        ? mediaFolders.find((f) => f.id === activeScope.id)?.description
        : undefined;
    const guardHeader = [
      '【严格检索与隔离指令】回答时必须明确区分不同客户、项目与时间版本，严禁将不同客户的报价、技术需求或历史草案混淆为同一结论；引用时标注来源标题与时间戳。',
      folderDesc ? `【当前文件夹说明】${folderDesc}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    let filteredNotes: MeetingNoteRecord[] = [];
    let filteredMedia: MediaTranscriptItem[] = [];
    let filteredRooms: InterpretationRoom[] = [];

    if (activeScope.kind === 'all') {
      filteredNotes = activeNotes.slice(0, 10);
      filteredRooms = rooms.filter((r) => !r.inTrash).slice(0, 4);
      const qLower = (queryText || '').toLowerCase();
      filteredMedia = [...mediaItems]
        .sort((a, b) => {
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
        .slice(0, 8);
    } else if (activeScope.kind === 'folder') {
      filteredNotes = activeNotes.filter((n) => n.folderId === activeScope.id).slice(0, 12);
      filteredMedia = mediaItems.filter((m) => m.folderId === activeScope.id).slice(0, 10);
    } else if (activeScope.kind === 'note') {
      filteredNotes = activeNotes.filter((n) => n.id === activeScope.id);
    } else if (activeScope.kind === 'media') {
      filteredMedia = mediaItems.filter((m) => m.id === activeScope.id);
    }

    const noteBlocks = filteredNotes.map((n) => {
      const actions = n.actionItems.map((a) => `${a.task}(${a.owner}/${a.deadline}/${a.status})`).join('；');
      const trans = n.rawTranscript
        .map((s) => `[${s.timeLabel}] ${s.speaker}: ${s.sourceText}`)
        .join('\n');
      return `[来源ID:${n.id} | 类型:meeting-note | 客户:${n.entityLink?.customerName || n.entityLink?.company || '未归属'} | 日期:${n.dateLabel} ${n.timeLabel}]\n标题：${n.title}\n来源：${n.source}\n人工笔记：${n.manualNotes}\n待办：${actions || '无'}\n转写：\n${trans}`;
    });

    const roomBlocks = filteredRooms.map(
      (r) =>
        `[来源ID:${r.id} | 类型:interpretation | 日期:${r.createdAt}]\n同传归档：${r.name}\n语种：${r.sourceLang}→${r.targetLang}\n发言摘录：${r.utterances
          .slice(0, 6)
          .map((u) => `[${u.timeLabel}] ${u.sourceText}`)
          .join(' | ')}`
    );

    const mediaBlocks = filteredMedia.map(
      (m) =>
        `[来源ID:${m.id} | 类型:media-file | 日期:${m.createdAt}]\n音视频文件：${m.title || m.fileName}\n摘要：${m.transcriptExcerpt}\n转写内容：${(m.fullTranscript || '').slice(0, 800)}`
    );

    return [guardHeader, ...noteBlocks, ...roomBlocks, ...mediaBlocks].join('\n\n===\n\n');
  };

  const sendQuestion = async (rawQ: string, overrideScope?: AskScopeSelection) => {
    const q = rawQ.trim();
    if (!q || loading) return;
    const effectiveScope = overrideScope || scopeSel;
    if (overrideScope) setScopeSel(overrideScope);
    setInput('');

    const targetConvId = activeConv?.id || `conv-${Date.now()}`;
    const userMsg: AskVamxMessage = {
      id: `gu-${Date.now()}`,
      role: 'user',
      content: q,
      createdAt: formatNowHHMM(),
      scopeLabel: effectiveScope.label,
    };

    const existingMsgs = activeConv?.messages || [];

    if (!activeConv) {
      const newConv: GlobalAskConversation = {
        id: targetConvId,
        title: q.slice(0, 18),
        scope: effectiveScope.label,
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
      if (sandboxAskHandler) {
        const botMsg = await sandboxAskHandler(q, effectiveScope.label);
        onSaveConversations((prev) =>
          prev.map((c) =>
            c.id === targetConvId
              ? { ...c, messages: [...c.messages, botMsg], updatedAt: formatNowFull() }
              : c
          )
        );
        return;
      }
      const resp = await fetch('/api/ask-vamx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q,
          scopeLabel: effectiveScope.label,
          knowledgeBaseContext: buildGlobalKnowledgeContext(q, effectiveScope),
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
              scopeLabel: effectiveScope.label,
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
      const folderOverride: AskScopeSelection | undefined = pendingInitialScopeFolder
        ? {
            kind: 'folder',
            id: pendingInitialScopeFolder.id,
            label: `文件夹：${pendingInitialScopeFolder.name}`,
          }
        : undefined;
      onConsumeInitialQuery?.();
      onConsumeInitialScopeFolder?.();
      void sendQuestion(q, folderOverride);
    }
  }, [pendingInitialQuery, pendingInitialScopeFolder]);

  const isSelectedScope = (k: AskScopeSelection['kind'], val?: string) => {
    if (scopeSel.kind !== k) return false;
    if (k === 'all') return true;
    if (k === 'folder') return scopeSel.kind === 'folder' && scopeSel.id === val;
    if (k === 'note') return scopeSel.kind === 'note' && scopeSel.id === val;
    if (k === 'media') return scopeSel.kind === 'media' && scopeSel.id === val;
    return false;
  };

  const renderScopeDropdown = () => (
    <div className="relative" ref={scopeRef}>
      <button
        type="button"
        onClick={() => setShowScopeMenu((v) => !v)}
        className="h-7 px-2.5 rounded-full bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-[11px] font-medium text-slate-600 inline-flex items-center gap-1 max-w-[200px]"
      >
        <span className="truncate">{scopeSel.label}</span>
        <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
      </button>

      {showScopeMenu && (
        <div className="absolute left-0 top-9 w-64 max-h-80 overflow-y-auto rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 z-40 text-xs">
          <button
            type="button"
            onClick={() => {
              setScopeSel({ kind: 'all', label: '全部文件' });
              setShowScopeMenu(false);
            }}
            className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between ${
              isSelectedScope('all') ? 'font-semibold text-[#2563EB]' : 'text-slate-700'
            }`}
          >
            <span>全部文件（授权范围内）</span>
            {isSelectedScope('all') && <Check className="w-3.5 h-3.5 shrink-0" />}
          </button>

          {nonAllFolders.length > 0 && (
            <>
              <div className="px-3 pt-2 pb-1 text-[10px] font-medium text-slate-400 flex items-center gap-1">
                <Folder className="w-3 h-3" />
                指定文件夹
              </div>
              {nonAllFolders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setScopeSel({ kind: 'folder', id: f.id, label: `文件夹：${f.name}` });
                    setShowScopeMenu(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between gap-2 ${
                    isSelectedScope('folder', f.id) ? 'font-semibold text-[#2563EB]' : 'text-slate-700'
                  }`}
                >
                  <span className="truncate">{f.name}</span>
                  {isSelectedScope('folder', f.id) && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              ))}
            </>
          )}

          {(activeNotes.length > 0 || mediaItems.length > 0) && (
            <>
              <div className="px-3 pt-2 pb-1 text-[10px] font-medium text-slate-400 flex items-center gap-1">
                <FileText className="w-3 h-3" />
                指定文件 / 记录
              </div>
              {activeNotes.slice(0, 6).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    setScopeSel({ kind: 'note', id: n.id, label: n.title });
                    setShowScopeMenu(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between gap-2 ${
                    isSelectedScope('note', n.id) ? 'font-semibold text-[#2563EB]' : 'text-slate-700'
                  }`}
                >
                  <span className="truncate inline-flex items-center gap-1.5">
                    <FileText className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">{n.title}</span>
                  </span>
                  {isSelectedScope('note', n.id) && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              ))}
              {mediaItems.slice(0, 4).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setScopeSel({ kind: 'media', id: m.id, label: m.title || m.fileName });
                    setShowScopeMenu(false);
                  }}
                  className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between gap-2 ${
                    isSelectedScope('media', m.id) ? 'font-semibold text-[#2563EB]' : 'text-slate-700'
                  }`}
                >
                  <span className="truncate inline-flex items-center gap-1.5">
                    <FileAudio className="w-3 h-3 text-slate-400 shrink-0" />
                    <span className="truncate">{m.title || m.fileName}</span>
                  </span>
                  {isSelectedScope('media', m.id) && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-col min-h-screen bg-white">
      {!activeConv ? (
        /* Clean centered Ask VAMX workspace — left sidebar already owns recent conversation history */
        <div className="flex-1 flex flex-col items-center px-6 pt-20 sm:pt-28 pb-16">
          <div className="w-full max-w-[680px] space-y-8">
            <div className="space-y-2 text-center">
              <h1 className="text-[28px] sm:text-[32px] font-bold text-slate-900 tracking-tight">
                今天想了解什么？
              </h1>
              <p className="text-xs text-slate-400">
                基于全部授权文件（{activeNotes.length + mediaItems.length} 条记录）与同传归档进行跨文件检索、分析与生成，区分客户与历史版本并附来源引用。
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendQuestion(input);
              }}
              className="rounded-2xl bg-white border border-slate-200 focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-blue-600/15 shadow-[0_8px_30px_rgba(15,23,42,0.06)] p-4 space-y-3 transition-all"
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
                placeholder="例如：汇总本周未完成待办、对比某客户的最新确认方案与历史报价..."
                className="w-full text-sm text-slate-900 placeholder:text-slate-400 resize-none focus:outline-none bg-transparent"
              />
              <div className="flex items-center justify-between gap-2">
                {renderScopeDropdown()}

                <button
                  type="submit"
                  disabled={!input.trim() || loading}
                  className="h-8 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-35 transition-colors"
                >
                  <Send className="w-3 h-3" />
                  提问
                </button>
              </div>
            </form>

            {/* Quick Commands + Reusable Templates */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-medium text-slate-400">常用指令与分析模板</span>
                {combinedRecipes.length > 4 && (
                  <button
                    type="button"
                    onClick={() => setShowAllRecipes((v) => !v)}
                    className="text-[11px] font-medium text-[#2563EB] hover:underline inline-flex items-center gap-0.5"
                  >
                    {showAllRecipes ? '收起' : `查看全部 (${combinedRecipes.length})`}
                    <ChevronRight
                      className={`w-3 h-3 transition-transform ${showAllRecipes ? 'rotate-90' : ''}`}
                    />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {(showAllRecipes ? combinedRecipes : combinedRecipes.slice(0, 5)).map((cmd) => (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={() => void sendQuestion(cmd.prompt)}
                    className="h-8 px-3.5 rounded-lg bg-white border border-slate-200 hover:border-blue-300 hover:bg-[#EEF4FF] text-xs font-medium text-slate-700 hover:text-[#2563EB] inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Sparkles className="w-3 h-3 text-[#2563EB]" />
                    {cmd.label}
                  </button>
                ))}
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

            {renderScopeDropdown()}
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-8 pb-28 max-w-[740px] w-full mx-auto space-y-6">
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
                        ? 'p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs'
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
                                className="px-2 py-0.5 rounded bg-[#EEF4FF] text-[#2563EB] text-[10px] font-medium"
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
                          <div className="space-y-1.5 pt-1">
                            <div className="text-[11px] font-medium text-slate-400">来源引用（点击定位原文）</div>
                            {msg.citations.map((cit, ci) => {
                              const matchedNote = notes.find((n) => n.id === cit.sourceId);
                              const matchedMedia = mediaItems.find((m) => m.id === cit.sourceId);
                              const canOpen = Boolean(matchedNote || (matchedMedia && onOpenMediaItem));
                              return (
                                <button
                                  key={ci}
                                  type="button"
                                  disabled={!canOpen}
                                  onClick={() => {
                                    if (matchedNote) onOpenNote(matchedNote.id);
                                    else if (matchedMedia && onOpenMediaItem) onOpenMediaItem(matchedMedia.id);
                                  }}
                                  className="w-full text-left px-3 py-2 rounded-xl bg-slate-50 hover:bg-[#EEF4FF] border border-slate-200/80 text-[11px] text-slate-600 flex items-start gap-2 disabled:cursor-default transition-colors"
                                >
                                  <ExternalLink className="w-3 h-3 mt-0.5 shrink-0 text-[#2563EB]" />
                                  <span>
                                    <span className="font-semibold text-slate-900">
                                      {cit.sourceTitle}
                                    </span>
                                    {cit.timestamp ? ` · ${cit.timestamp}` : ''}：{cit.quote}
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
                                className="px-3 py-1 rounded-lg bg-[#EEF4FF] hover:bg-blue-100/80 text-[#2563EB] text-[11px] font-medium"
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
                            className="h-7 px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 hover:text-slate-800 inline-flex items-center gap-1 text-[11px]"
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
                正在按当前范围检索并核对时间与客户归属...
              </div>
            )}
          </div>

          <div className="sticky bottom-0 z-20 px-6 pb-5 pt-6 bg-gradient-to-t from-white via-white/95 to-transparent pointer-events-none">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendQuestion(input);
              }}
              className="pointer-events-auto max-w-[700px] mx-auto h-12 pl-5 pr-2 rounded-full bg-white border border-slate-200 focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-blue-600/15 shadow-[0_6px_24px_rgba(15,23,42,0.07)] flex items-center gap-2 transition-all"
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
                className="h-8 px-4 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-35"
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
