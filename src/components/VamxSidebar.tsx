import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronRight,
  Clock,
  Crown,
  Database,
  FileAudio,
  FileText,
  Gift,
  Home,
  Keyboard,
  KeyRound,
  Languages,
  Link2,
  Menu,
  MessageSquare,
  Mic,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  PlayCircle,
  Plus,
  Radio,
  Search,
  Sparkles,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { UI_LOCALE_OPTIONS, UiLocale } from '../i18n/translations';
import {
  GlobalAskConversation,
  MeetingNoteSubSection,
} from '../types/meetingNotes';
import { BillingConfig, MediaFolder, OrgId, QuotaState, TopSection } from '../types/vamx';
import { DEFAULT_BILLING_CONFIG, computeBucketSummary, computeEquivalentDurations } from '../utils/billingEngine';
import { AccountSubTab } from './AccountPlanView';
import { FOLDER_ICON_OPTIONS, FolderIcon } from './FolderIcon';

interface VamxSidebarProps {
  legacyMode?: boolean;
  onToggleLegacy?: () => void;
  activeSection: TopSection;
  meetingSubSection: MeetingNoteSubSection;
  onSelectSection: (section: TopSection) => void;
  onSelectMeetingSub: (sub: MeetingNoteSubSection) => void;
  onOpenAccountTab?: (tab: AccountSubTab) => void;
  onResetWorkbenchTab?: () => void;
  onOpenCreateRoom: () => void;
  onQuickNewRecording: () => void;
  onCreateTextNote?: () => void;
  onOpenImportModal?: (type: 'local' | 'link') => void;
  onOpenQuickSearch: () => void;
  onSelectConversation: (convId: string | null) => void;
  recentConversations: GlobalAskConversation[];
  activeConversationId: string | null;
  onTogglePinConversation?: (convId: string) => void;
  onRenameConversation?: (convId: string, newTitle: string) => void;
  onDeleteConversation?: (convId: string) => void;
  mediaCount: number;
  mediaFolders?: MediaFolder[];
  mediaFolderCounts?: Record<string, number>;
  selectedMediaFolderId?: string;
  onSelectMediaFolder?: (folderId: string) => void;
  onAddMediaFolder?: (name: string, meta?: { description?: string; icon?: string }) => void;
  activeActorContext: 'org-a-host' | 'org-b-admin' | 'guest';
  onChangeActorContext: (ctx: 'org-a-host' | 'org-b-admin' | 'guest') => void;
  currentOrgId: OrgId;
  quota: QuotaState;
  billingConfig?: BillingConfig;
  collapsed: boolean;
  onToggleCollapse: () => void;
  hasActiveRecording?: boolean;
  onStartDemoTutorial?: () => void;
  meetingReminderEnabled?: boolean;
  onToggleMeetingReminder?: () => void;
  notificationPerm?: NotificationPermission | 'unsupported';
  onRequestNotificationPerm?: () => void;
  onPreviewMeetingReminder?: () => void;
}

export const VamxSidebar: React.FC<VamxSidebarProps> = ({
  legacyMode = false,
  onToggleLegacy,
  activeSection,
  meetingSubSection,
  onSelectSection,
  onSelectMeetingSub,
  onOpenAccountTab,
  onResetWorkbenchTab,
  onOpenCreateRoom,
  onQuickNewRecording,
  onCreateTextNote,
  onOpenImportModal,
  onOpenQuickSearch,
  onSelectConversation,
  recentConversations,
  activeConversationId,
  onTogglePinConversation,
  onRenameConversation,
  onDeleteConversation,
  mediaCount,
  mediaFolders = [],
  mediaFolderCounts = {},
  selectedMediaFolderId = 'folder-all',
  onSelectMediaFolder,
  onAddMediaFolder,
  activeActorContext,
  onChangeActorContext,
  quota,
  billingConfig = DEFAULT_BILLING_CONFIG,
  collapsed,
  onToggleCollapse,
  hasActiveRecording,
  onStartDemoTutorial,
  meetingReminderEnabled = true,
  onToggleMeetingReminder,
  notificationPerm = 'default',
  onRequestNotificationPerm,
  onPreviewMeetingReminder,
}) => {
  const { locale, setLocale, t } = useI18n();
  const [showQuotaPopover, setShowQuotaPopover] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showCreateMenu, setShowCreateMenu] = useState(false);
  const [showShortcutsPopover, setShowShortcutsPopover] = useState(false);
  const [showReminderPopover, setShowReminderPopover] = useState(false);
  const [foldersExpanded, setFoldersExpanded] = useState(false);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');
  const [newFolderIcon, setNewFolderIcon] = useState('folder');
  const [openConvMenuId, setOpenConvMenuId] = useState<string | null>(null);
  const [renamingConvId, setRenamingConvId] = useState<string | null>(null);
  const [renamingConvValue, setRenamingConvValue] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const quotaRef = useRef<HTMLDivElement | null>(null);
  const userRef = useRef<HTMLDivElement | null>(null);
  const createMenuRef = useRef<HTMLDivElement | null>(null);
  const shortcutsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (quotaRef.current && !quotaRef.current.contains(target)) {
        setShowQuotaPopover(false);
      }
      if (userRef.current && !userRef.current.contains(target)) {
        setShowUserMenu(false);
      }
      if (createMenuRef.current && !createMenuRef.current.contains(target)) {
        setShowCreateMenu(false);
      }
      if (shortcutsRef.current && !shortcutsRef.current.contains(target)) {
        setShowShortcutsPopover(false);
        setShowReminderPopover(false);
      }
      if (!target.closest?.('[data-conv-menu]')) {
        setOpenConvMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const quotaSummary = computeBucketSummary(quota, billingConfig);
  const monthlyRemaining = quotaSummary.monthlyRemainingMin;
  const totalAvailableMin = quotaSummary.totalAvailableMin;
  const equiv = computeEquivalentDurations(totalAvailableMin, billingConfig);

  const handleOpenAccount = (tab: AccountSubTab) => {
    setShowQuotaPopover(false);
    setShowUserMenu(false);
    setMobileOpen(false);
    onSelectSection('account');
    onOpenAccountTab?.(tab);
  };

  const navItemClass = (active: boolean, isCollapsed: boolean) =>
    `w-full h-8 rounded-lg text-[13px] font-medium flex items-center transition-colors ${
      isCollapsed ? 'justify-center px-0' : 'px-2.5 gap-2.5'
    } ${
      active
        ? 'bg-[#EEF4FF] text-[#2563EB]'
        : 'text-slate-600 hover:bg-slate-200/55 hover:text-slate-900'
    }`;

  const goMeetingSub = (sub: MeetingNoteSubSection) => {
    onSelectSection('ai-notes');
    onSelectMeetingSub(sub);
    setMobileOpen(false);
  };

  const goSection = (sec: TopSection) => {
    onSelectSection(sec);
    if (sec === 'workbench') onResetWorkbenchTab?.();
    setMobileOpen(false);
  };

  // Guest minimal bar
  if (activeActorContext === 'guest') {
    return (
      <header className="sticky top-0 z-30 h-12 bg-white/95 backdrop-blur-xs border-b border-slate-200/80 px-5 flex items-center justify-between">
        <img
          src="/assets/aistudio/image_2b016d2a.png"
          alt="VAMX"
          className="h-6 w-auto object-contain select-none"
        />
        <button
          type="button"
          onClick={() => onChangeActorContext('org-a-host')}
          className="h-8 px-3 text-xs font-medium text-[#2563EB] bg-[#EEF4FF] hover:bg-blue-100/80 rounded-lg transition-colors"
        >
          返回主持人工作台
        </button>
      </header>
    );
  }

  const renderSidebarContent = (isCollapsed: boolean, isMobileDrawer = false) => (
    <div className="flex flex-col h-full select-none">
      {/* Top Row: Brand Logo + Collapse / Close + Quick Search */}
      <div
        className={`px-3 pt-3 pb-2.5 flex items-center ${
          isCollapsed ? 'flex-col gap-2' : 'justify-between gap-2'
        }`}
      >
        <button
          type="button"
          onClick={() => goMeetingSub('home')}
          className={`flex items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
            isCollapsed ? 'justify-center' : 'px-1'
          }`}
          aria-label="VAMX"
        >
          {isCollapsed ? (
            <span className="w-7 h-7 rounded-lg bg-[#2563EB] text-white text-xs font-black flex items-center justify-center">
              V
            </span>
          ) : (
            <img
              src="/assets/aistudio/image_2b016d2a.png"
              alt="VAMX"
              className="h-6 w-auto object-contain select-none"
            />
          )}
        </button>

        <div className={`flex items-center ${isCollapsed ? 'flex-col gap-1' : 'gap-0.5'}`}>
          <button
            type="button"
            onClick={() => {
              onOpenQuickSearch();
              if (isMobileDrawer) setMobileOpen(false);
            }}
            title="搜索会议与音视频 (⌘K)"
            className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 flex items-center justify-center transition-colors"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 flex items-center justify-center"
              aria-label="关闭菜单"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={isCollapsed ? '展开侧栏' : '收起侧栏'}
              className="h-7 w-7 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 flex items-center justify-center transition-colors"
            >
              {isCollapsed ? (
                <PanelLeftOpen className="w-3.5 h-3.5" />
              ) : (
                <PanelLeftClose className="w-3.5 h-3.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Unified Global Create Record Entry */}
      <div className="px-2.5 pb-3 relative" ref={isMobileDrawer ? undefined : createMenuRef}>
        <div className="flex h-9 w-full rounded-lg bg-[#2563EB] text-white shadow-2xs overflow-hidden">
        <button
          type="button"
          onClick={() => {
            if (legacyMode) setShowCreateMenu((v) => !v);
            else onQuickNewRecording();
            setShowQuotaPopover(false);
            setShowUserMenu(false);
          }}
          title="新建记录"
          className={`min-w-0 flex-1 h-9 hover:bg-[#1D4ED8] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
            isCollapsed ? 'px-0' : 'px-3'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Mic className={`w-3.5 h-3.5 shrink-0 ${hasActiveRecording ? 'animate-pulse' : ''}`} />
            {!isCollapsed && <span>新建记录</span>}
          </span>
        </button>
          {!isCollapsed && (
            <button type="button" aria-label="更多新建方式" aria-expanded={showCreateMenu} onClick={() => setShowCreateMenu(v => !v)} className="w-9 h-9 shrink-0 flex items-center justify-center border-l border-white/20 hover:bg-[#1D4ED8]">
            <ChevronDown
              className={`w-3.5 h-3.5 opacity-80 transition-transform ${
                showCreateMenu ? 'rotate-180' : ''
              }`}
            /></button>
          )}
        </div>

        {showCreateMenu && (
          <div
            className={`absolute z-50 bg-white rounded-xl border border-slate-200 shadow-2xl p-1.5 text-xs ${
              isCollapsed ? 'left-full top-0 ml-2 w-64' : 'left-2.5 right-2.5 top-10 min-w-[244px]'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setShowCreateMenu(false);
                onQuickNewRecording();
                if (isMobileDrawer) setMobileOpen(false);
              }}
              className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-[#EEF4FF] transition-colors flex items-start gap-2.5"
            >
              <Mic className="w-4 h-4 text-[#2563EB] mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="font-semibold text-slate-900">会议记录</div>
                <div className="text-[11px] text-slate-400 leading-snug mt-0.5">
                  录音、实时转写、实时翻译、AI 会议纪要
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowCreateMenu(false);
                if (onOpenImportModal) onOpenImportModal('local');
                else goSection('media-assistant');
                if (isMobileDrawer) setMobileOpen(false);
              }}
              className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-50 transition-colors flex items-start gap-2.5"
            >
              <Upload className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="font-semibold text-slate-900">导入本地文件</div>
                <div className="text-[11px] text-slate-400 leading-snug mt-0.5">
                  上传音频或视频进行 AI 处理
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowCreateMenu(false);
                if (onOpenImportModal) onOpenImportModal('link');
                else goSection('media-assistant');
                if (isMobileDrawer) setMobileOpen(false);
              }}
              className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-50 transition-colors flex items-start gap-2.5"
            >
              <Link2 className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="font-semibold text-slate-900">链接导入</div>
                <div className="text-[11px] text-slate-400 leading-snug mt-0.5">
                  使用现有音视频链接导入能力
                </div>
              </div>
            </button>

            <div className="my-1 border-t border-slate-100" />

            <button
              type="button"
              onClick={() => {
                setShowCreateMenu(false);
                if (onCreateTextNote) onCreateTextNote();
                else onQuickNewRecording();
                if (isMobileDrawer) setMobileOpen(false);
              }}
              className="w-full px-2.5 py-2 rounded-lg text-left hover:bg-slate-50 transition-colors flex items-start gap-2.5"
            >
              <FileText className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <div className="font-semibold text-slate-900">文字笔记</div>
                <div className="text-[11px] text-slate-400 leading-snug mt-0.5">
                  创建不需要录音的文字记录
                </div>
              </div>
            </button>
          </div>
        )}
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 overflow-y-auto px-2.5 space-y-0.5">
        <button
          type="button"
          onClick={() => goMeetingSub('home')}
          title="首页"
          className={navItemClass(
            activeSection === 'ai-notes' &&
              (meetingSubSection === 'home' || meetingSubSection === 'detail'),
            isCollapsed
          )}
        >
          <Home className="w-4 h-4 shrink-0 opacity-85" />
          {!isCollapsed && <span className="truncate">首页</span>}
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectConversation(null);
            goMeetingSub('ask');
          }}
          title="Ask VAMX"
          className={navItemClass(
            activeSection === 'ai-notes' && meetingSubSection === 'ask' && !activeConversationId,
            isCollapsed
          )}
        >
          <MessageSquare className="w-4 h-4 shrink-0 opacity-85" />
          {!isCollapsed && <span className="truncate">Ask VAMX</span>}
        </button>

        {/* Subtle Nested Recent Conversations (Granola Desktop Feel with Pin / Rename / Delete) */}
        {!isCollapsed && recentConversations.length > 0 && (
          <div className="pl-6 pr-1 py-0.5 space-y-0.5">
            {[...recentConversations]
              .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
              .slice(0, 6)
              .map((conv) => {
                const active =
                  activeSection === 'ai-notes' &&
                  meetingSubSection === 'ask' &&
                  activeConversationId === conv.id;
                const isMenuOpen = openConvMenuId === conv.id;
                const isRenaming = renamingConvId === conv.id;

                if (isRenaming) {
                  return (
                    <form
                      key={conv.id}
                      onSubmit={(e) => {
                        e.preventDefault();
                        const clean = renamingConvValue.trim();
                        if (clean) onRenameConversation?.(conv.id, clean);
                        setRenamingConvId(null);
                      }}
                      className="px-1 py-0.5"
                    >
                      <input
                        type="text"
                        value={renamingConvValue}
                        onChange={(e) => setRenamingConvValue(e.target.value)}
                        autoFocus
                        onBlur={() => {
                          const clean = renamingConvValue.trim();
                          if (clean) onRenameConversation?.(conv.id, clean);
                          setRenamingConvId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setRenamingConvId(null);
                        }}
                        className="w-full h-7 px-2 text-xs bg-white border border-[#2563EB] rounded-md focus:outline-none"
                      />
                    </form>
                  );
                }

                return (
                  <div
                    key={conv.id}
                    data-conv-menu
                    className={`group relative flex items-center rounded-md transition-colors ${
                      active
                        ? 'bg-[#EEF4FF] text-[#2563EB] font-medium'
                        : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onSelectConversation(conv.id);
                        goMeetingSub('ask');
                      }}
                      className="flex-1 min-w-0 text-left px-2 py-1 text-xs flex items-center gap-1.5 truncate"
                    >
                      {conv.pinned && (
                        <Pin className="w-2.5 h-2.5 text-[#2563EB] shrink-0 fill-[#2563EB]/20" />
                      )}
                      <span className="truncate">{conv.title}</span>
                    </button>

                    {(onTogglePinConversation || onRenameConversation || onDeleteConversation) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenConvMenuId(isMenuOpen ? null : conv.id);
                        }}
                        aria-label="对话操作"
                        className={`w-6 h-6 mr-0.5 rounded flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-200/70 shrink-0 transition-opacity ${
                          isMenuOpen ? 'opacity-100 bg-slate-200/70 text-slate-800' : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        <MoreHorizontal className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {isMenuOpen && (
                      <div
                        className="absolute right-0 top-7 w-32 rounded-xl bg-white border border-slate-200 shadow-xl py-1 z-50 text-xs"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {onTogglePinConversation && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenConvMenuId(null);
                              onTogglePinConversation(conv.id);
                            }}
                            className="w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                          >
                            <Pin className="w-3.5 h-3.5 text-slate-400" />
                            {conv.pinned ? '取消置顶' : '置顶'}
                          </button>
                        )}
                        {onRenameConversation && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenConvMenuId(null);
                              setRenamingConvId(conv.id);
                              setRenamingConvValue(conv.title);
                            }}
                            className="w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                          >
                            <Pencil className="w-3.5 h-3.5 text-slate-400" />
                            重命名
                          </button>
                        )}
                        {onDeleteConversation && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenConvMenuId(null);
                              onDeleteConversation(conv.id);
                            }}
                            className="w-full px-3 py-1.5 text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                            删除
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        )}

        {isCollapsed ? (
          <button
            type="button"
            onClick={() => {
              onSelectMediaFolder?.('folder-all');
              goSection('media-assistant');
            }}
            title="全部文件（统一汇总会议记录、导入音视频、APP与硬件录音）"
            className={navItemClass(
              activeSection === 'media-assistant' ||
                (activeSection === 'ai-notes' && meetingSubSection === 'library'),
              isCollapsed
            )}
          >
            <Database className="w-4 h-4 shrink-0 opacity-85" />
          </button>
        ) : (
          <div className="space-y-0.5">
            <div
              className={`group flex items-center gap-0.5 px-1 py-1 rounded-lg text-[13px] transition-colors ${
                (activeSection === 'media-assistant' ||
                  (activeSection === 'ai-notes' && meetingSubSection === 'library')) &&
                selectedMediaFolderId === 'folder-all'
                  ? 'bg-[#EEF4FF] text-[#2563EB] font-semibold'
                  : activeSection === 'media-assistant'
                  ? 'bg-slate-200/45 text-slate-900 font-medium'
                  : 'text-slate-600 hover:bg-slate-200/45 hover:text-slate-900 font-medium'
              }`}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setFoldersExpanded((v) => !v);
                }}
                aria-label={foldersExpanded ? '收起文件夹' : '展开文件夹'}
                className="w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 shrink-0 transition-colors"
              >
                {foldersExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectMediaFolder?.('folder-all');
                  goSection('media-assistant');
                }}
                title="全部文件（统一汇总会议记录、导入音视频、APP与硬件录音）"
                className="flex-1 min-w-0 text-left truncate py-0.5"
              >
                全部文件
              </button>
              <span className="text-[10px] font-mono tabular-nums text-slate-400 shrink-0 pr-0.5">
                {mediaCount}
              </span>
              {onAddMediaFolder && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFoldersExpanded(true);
                    setCreatingFolder(true);
                  }}
                  title="新建文件夹"
                  aria-label="新建文件夹"
                  className="w-6 h-6 rounded-md flex items-center justify-center text-slate-400 hover:text-[#2563EB] hover:bg-blue-50 shrink-0 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {foldersExpanded && (
              <div className="pl-5 pr-1 py-0.5 space-y-0.5">
                {mediaFolders
                  .filter((f) => f.id !== 'folder-all')
                  .map((folder) => {
                    const active =
                      activeSection === 'media-assistant' && selectedMediaFolderId === folder.id;
                    return (
                      <button
                        key={folder.id}
                        type="button"
                        onClick={() => {
                          onSelectMediaFolder?.(folder.id);
                          goSection('media-assistant');
                        }}
                        className={`w-full px-2 py-1.5 rounded-md text-xs flex items-center justify-between gap-2 transition-colors ${
                          active
                            ? 'bg-[#EEF4FF] text-[#2563EB] font-semibold'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/45 font-medium'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <FolderIcon
                            icon={folder.icon}
                            className={`w-3.5 h-3.5 shrink-0 ${
                              active ? 'text-[#2563EB]' : 'text-slate-400'
                            }`}
                          />
                          <span className="truncate">{folder.name}</span>
                        </span>
                        <span className="text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
                          {mediaFolderCounts[folder.id] || 0}
                        </span>
                      </button>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => goMeetingSub('shared')}
          title="与我共享"
          className={navItemClass(
            activeSection === 'ai-notes' && meetingSubSection === 'shared',
            isCollapsed
          )}
        >
          <Users className="w-4 h-4 shrink-0 opacity-85" />
          {!isCollapsed && <span className="truncate">与我共享</span>}
        </button>

        {/* Legacy tools remain accessible without duplicating the new navigation. */}
        {legacyMode && <>
        {!isCollapsed ? (
          <div className="pt-5 pb-1 px-2.5 text-[11px] font-medium text-slate-400">
            实时工具
          </div>
        ) : (
          <div className="my-2.5 mx-1.5 border-t border-slate-200/80" />
        )}

        <button
          type="button"
          onClick={() => goSection('realtime-translate')}
          title={t.header.navRealtimeTranslate}
          className={navItemClass(activeSection === 'realtime-translate', isCollapsed)}
        >
          <Languages className="w-4 h-4 shrink-0 opacity-85" />
          {!isCollapsed && <span className="truncate">{t.header.navRealtimeTranslate}</span>}
        </button>

        <div className="group relative flex items-center">
          <button
            type="button"
            onClick={() => goSection('workbench')}
            title={t.header.navWorkbench}
            className={`${navItemClass(activeSection === 'workbench', isCollapsed)} ${
              !isCollapsed ? 'pr-8' : ''
            }`}
          >
            <Radio className="w-4 h-4 shrink-0 opacity-85" />
            {!isCollapsed && <span className="truncate">{t.header.navWorkbench}</span>}
          </button>
          {!isCollapsed && activeActorContext === 'org-a-host' && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenCreateRoom();
                if (isMobileDrawer) setMobileOpen(false);
              }}
              title={t.header.createRoom}
              className="absolute right-1.5 h-6 w-6 rounded-md text-slate-400 hover:text-[#2563EB] hover:bg-white/90 flex items-center justify-center opacity-60 group-hover:opacity-100 transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        </>}
      </nav>

      {/* Bottom Compact Utility Footer: Quick Utility Icon Strip + Quota Bar + User Profile */}
      <div className="px-2.5 pt-2 pb-2.5 border-t border-slate-200/80 space-y-1.5">
        {!isCollapsed && activeActorContext === 'org-a-host' && (
          <div
            className="flex items-center gap-1 px-1 pb-0.5 relative"
            ref={isMobileDrawer ? undefined : shortcutsRef}
          >
            <button
              type="button"
              onClick={() => {
                setShowShortcutsPopover(false);
                onOpenQuickSearch();
                if (isMobileDrawer) setMobileOpen(false);
              }}
              aria-label="全局搜索"
              className="group/tip relative w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition-colors"
            >
              <Search className="w-4 h-4" />
              <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-lg z-50">
                搜索
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowShortcutsPopover(false);
                onSelectConversation(null);
                goMeetingSub('ask');
              }}
              aria-label="Ask VAMX"
              className="group/tip relative w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-lg z-50">
                快捷提问
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowShortcutsPopover(false);
                goSection('referral');
              }}
              aria-label="邀请好友"
              className={`group/tip relative w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                activeSection === 'referral'
                  ? 'bg-slate-200/75 text-slate-900'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Gift className="w-4 h-4" />
              <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-lg z-50">
                邀请好友
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowShortcutsPopover((v) => !v);
                setShowQuotaPopover(false);
                setShowUserMenu(false);
              }}
              aria-label="快捷键说明"
              className={`group/tip relative w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                showShortcutsPopover
                  ? 'bg-slate-200/75 text-slate-900'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Keyboard className="w-4 h-4" />
              <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-lg z-50">
                快捷键
              </span>
            </button>

            {onStartDemoTutorial && (
              <button
                type="button"
                onClick={() => {
                  setShowShortcutsPopover(false);
                  setShowReminderPopover(false);
                  onStartDemoTutorial();
                  if (isMobileDrawer) setMobileOpen(false);
                }}
                aria-label="2 分钟教程"
                className="group/tip relative w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-[#5A711B] hover:bg-[#F3F6E9] transition-colors"
              >
                <PlayCircle className="w-4 h-4" />
                <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-lg z-50">
                  2 分钟教程
                </span>
              </button>
            )}

            {onPreviewMeetingReminder && (
              <button
                type="button"
                onClick={() => {
                  setShowReminderPopover((v) => !v);
                  setShowShortcutsPopover(false);
                  setShowQuotaPopover(false);
                  setShowUserMenu(false);
                }}
                aria-label="会议提醒"
                className={`group/tip relative w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                  showReminderPopover
                    ? 'bg-[#EEF4FF] text-[#2563EB]'
                    : 'text-slate-500 hover:text-[#2563EB] hover:bg-[#EEF4FF]'
                }`}
              >
                <Bell className="w-4 h-4" />
                {meetingReminderEnabled && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500" />
                )}
                <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-lg z-50">
                  会议提醒
                </span>
              </button>
            )}

            {showReminderPopover && (
              <div className="absolute left-0 bottom-full mb-2 w-64 bg-white rounded-xl border border-slate-200 shadow-2xl p-3.5 space-y-3 z-50 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">会议提醒</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      会前 15 分钟自动右上角提示
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={meetingReminderEnabled}
                    onClick={() => onToggleMeetingReminder?.()}
                    className={`w-10 h-5 rounded-full transition-colors p-0.5 flex items-center shrink-0 ${
                      meetingReminderEnabled
                        ? 'bg-[#2563EB] justify-end'
                        : 'bg-slate-300 justify-start'
                    }`}
                  >
                    <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <span className="text-[11px] text-slate-600">系统桌面通知</span>
                  {notificationPerm === 'granted' ? (
                    <span className="text-[11px] font-medium text-emerald-600">已开启</span>
                  ) : notificationPerm === 'denied' ? (
                    <span className="text-[11px] text-amber-600">浏览器已拦截</span>
                  ) : notificationPerm === 'unsupported' ? (
                    <span className="text-[11px] text-slate-400">当前不支持</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onRequestNotificationPerm?.()}
                      className="h-6 px-2 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium transition-colors"
                    >
                      开启授权
                    </button>
                  )}
                </div>

                {legacyMode && <button
                  type="button"
                  onClick={() => {
                    setShowReminderPopover(false);
                    onPreviewMeetingReminder?.();
                    if (isMobileDrawer) setMobileOpen(false);
                  }}
                  className="w-full h-8 rounded-lg bg-[#EEF4FF] hover:bg-blue-100 text-[#2563EB] text-[11.5px] font-semibold transition-colors"
                >
                  预览右上角提醒
                </button>}

                <p className="text-[10.5px] text-slate-400 leading-relaxed">
                  网页版支持会前提醒与浏览器通知；桌面客户端可进一步检测其他软件的麦克风占用。
                </p>
              </div>
            )}

            {showShortcutsPopover && (
              <div className="absolute left-0 bottom-full mb-2 w-60 bg-white rounded-xl border border-slate-200 shadow-2xl p-3 space-y-2 z-50 text-xs">
                <div className="text-[11px] font-semibold text-slate-900">键盘快捷键</div>
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2 text-slate-600">
                    <span>全局搜索</span>
                    <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] text-slate-700">
                      ⌘K / Ctrl+K
                    </kbd>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-slate-600">
                    <span>聚焦提问框</span>
                    <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] text-slate-700">
                      ⌘J / Ctrl+J
                    </kbd>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-slate-600">
                    <span>关闭弹窗/菜单</span>
                    <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] text-slate-700">
                      Esc
                    </kbd>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {isCollapsed && activeActorContext === 'org-a-host' && onStartDemoTutorial && (
          <button
            type="button"
            onClick={() => {
              onStartDemoTutorial();
              if (isMobileDrawer) setMobileOpen(false);
            }}
            title="2 分钟教程"
            aria-label="2 分钟教程"
            className="w-full h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-[#5A711B] hover:bg-[#F3F6E9] transition-colors"
          >
            <PlayCircle className="w-4 h-4 shrink-0" />
          </button>
        )}

        {/* Quota Balance Row with Subtle Progress Bar + Popover */}
        {activeActorContext === 'org-a-host' && (
          <div className="relative" ref={isMobileDrawer ? undefined : quotaRef}>
            {(() => {
              const monthlyPct = quotaSummary.monthlyTotalMin > 0
                ? Math.min(100, Math.max(0, Math.round((monthlyRemaining / quotaSummary.monthlyTotalMin) * 100)))
                : 0;
              const isLow = totalAvailableMin <= 30;
              return (
                <button
                  type="button"
                  onClick={() => {
                    setShowQuotaPopover((v) => !v);
                    setShowUserMenu(false);
                  }}
                  title={`${t.header.minutesRemainingPrefix} ${totalAvailableMin.toLocaleString()} ${t.header.minutesUnit}`}
                  className={`w-full rounded-lg hover:bg-slate-200/55 transition-colors ${
                    isCollapsed ? 'h-8 flex items-center justify-center px-0' : 'px-2.5 py-2 text-left space-y-1.5'
                  }`}
                >
                  {isCollapsed ? (
                    <Clock className={`w-3.5 h-3.5 shrink-0 ${isLow ? 'text-amber-600' : 'text-slate-500'}`} />
                  ) : (
                    <>
                      <div className="flex items-center justify-between text-[11px] tabular-nums gap-1">
                        <span className="text-slate-500 font-medium truncate">剩余 AI 服务分钟</span>
                        <span className={`font-mono font-semibold shrink-0 ${isLow ? 'text-amber-600' : 'text-slate-800'}`}>
                          {totalAvailableMin.toLocaleString()} 分钟
                        </span>
                      </div>
                      <div className="h-1 w-full rounded-full bg-slate-200/80 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-opacity ${
                            isLow ? 'bg-amber-500' : 'bg-[#2563EB]'
                          }`}
                          style={{ width: `${Math.max(monthlyPct, totalAvailableMin > 0 ? 4 : 0)}%` }}
                        />
                      </div>
                    </>
                  )}
                </button>
              );
            })()}

            {showQuotaPopover && (
              <div className="fixed md:absolute left-3 md:left-full bottom-20 md:bottom-0 md:ml-2 w-80 bg-white rounded-xl border border-slate-200 shadow-2xl p-4 space-y-3 z-50">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">
                    剩余 AI 服务额度
                    <span className="ml-1.5 text-[10px] font-normal text-slate-400">
                      {quota.planTier === 'pro'
                        ? quota.billingCycle === 'yearly'
                          ? '专业年度版'
                          : '专业月度版'
                        : '免费版'}
                    </span>
                  </span>
                  <span className="font-mono font-bold text-[#2563EB] tabular-nums">
                    {totalAvailableMin.toLocaleString()} 分钟
                  </span>
                </div>

                {/* Clear Estimated Usable Durations */}
                <div className="space-y-1.5 text-[11px] bg-[#F8FAFC] rounded-lg p-2.5 border border-slate-200/70">
                  <div className="flex items-center justify-between tabular-nums">
                    <span className="text-slate-600">
                      音视频转写 <span className="text-slate-400 font-mono">{billingConfig.multipliers.transcription}x</span>
                    </span>
                    <span className="text-slate-800">
                      预计可使用 <strong className="font-mono">{equiv.transcriptionMin.toLocaleString()}</strong> 分钟
                    </span>
                  </div>
                  <div className="flex items-center justify-between tabular-nums">
                    <span className="text-slate-600">
                      实时文字翻译 <span className="text-slate-400 font-mono">{billingConfig.multipliers.realtimeText}x</span>
                    </span>
                    <span className="text-slate-800">
                      预计可使用 <strong className="font-mono">{equiv.realtimeTextMin.toLocaleString()}</strong> 分钟
                    </span>
                  </div>
                  <div className="flex items-center justify-between tabular-nums">
                    <span className="text-slate-600">
                      会议同传 <span className="text-slate-400 font-mono">{billingConfig.multipliers.interpretation}x</span>
                    </span>
                    <span className="text-[#2563EB]">
                      预计可使用 <strong className="font-mono">{equiv.interpretationMin.toLocaleString()}</strong> 分钟
                    </span>
                  </div>
                </div>

                <div className="space-y-2 text-xs bg-slate-50 rounded-lg p-3 border border-slate-200/70">
                  <div>
                    <div className="flex items-center justify-between tabular-nums">
                      <span className="text-slate-600">本月套餐额度</span>
                      <span className="font-mono font-semibold text-slate-900">
                        {monthlyRemaining.toLocaleString()} / {quotaSummary.monthlyTotalMin.toLocaleString()} 分钟
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                      刷新日: {quota.monthlyResetDate}（未用不结转）
                    </div>
                  </div>
                  <div className="pt-2 border-t border-slate-200/70 space-y-1">
                    <div className="flex items-center justify-between tabular-nums">
                      <span className="text-slate-600">额外分钟（最早到期优先）</span>
                      <span className="font-mono font-semibold text-emerald-700">
                        {quotaSummary.extraRemainingMin.toLocaleString()} 分钟
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-0.5 tabular-nums">
                      <span>充值 <strong className="text-slate-700 font-medium">{quotaSummary.topupRemainingMin}分</strong></span>
                      <span>奖励 <strong className="text-slate-700 font-medium">{quotaSummary.referralRemainingMin}分</strong></span>
                      <span>迁移 <strong className="text-slate-700 font-medium">{quotaSummary.legacyRemainingMin}分</strong></span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenAccount('plan')}
                    className="h-8 px-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                  >
                    我的套餐
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowQuotaPopover(false);
                      goSection('pricing');
                    }}
                    className="h-8 px-2.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
                  >
                    购买时长包
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* User Profile Row + Account Menu */}
        <div className="relative" ref={isMobileDrawer ? undefined : userRef}>
          <button
            type="button"
            onClick={() => {
              setShowUserMenu((v) => !v);
              setShowQuotaPopover(false);
            }}
            className={`w-full h-9 rounded-lg hover:bg-slate-200/55 flex items-center transition-colors ${
              isCollapsed ? 'justify-center px-0' : 'px-2 gap-2.5'
            }`}
          >
            <div className="w-6 h-6 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
              {activeActorContext === 'org-b-admin' ? '管' : '张'}
            </div>
            {!isCollapsed && (
              <div className="min-w-0 text-left flex-1">
                <div className="text-xs font-medium text-slate-800 truncate">
                  {activeActorContext === 'org-b-admin' ? '管理员视角' : 'VAMX 工作空间'}
                </div>
              </div>
            )}
          </button>

          {showUserMenu && (
            <div className="fixed md:absolute left-3 md:left-full bottom-14 md:bottom-0 md:ml-2 w-56 bg-white rounded-xl border border-slate-200 shadow-2xl py-1.5 z-50 text-xs">
              <button
                type="button"
                onClick={() => handleOpenAccount('profile')}
                className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
              >
                <User className="w-3.5 h-3.5 text-slate-400" />
                {t.header.profileMenu}
              </button>
              <button
                type="button"
                onClick={() => handleOpenAccount('password')}
                className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
              >
                <KeyRound className="w-3.5 h-3.5 text-slate-400" />
                {t.header.passwordMenu}
              </button>
              <button
                type="button"
                onClick={() => handleOpenAccount('plan')}
                className="w-full px-3.5 py-2 text-left text-[#2563EB] font-medium hover:bg-[#EEF4FF]/60 flex items-center gap-2"
              >
                <Crown className="w-3.5 h-3.5" />
                {t.header.myPlanMenu}
              </button>
              <button
                type="button"
                onClick={() => handleOpenAccount('speechline')}
                className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
              >
                <Radio className="w-3.5 h-3.5 text-slate-400" />
                {t.header.speechLineMenu}
              </button>

              <button type="button" className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50" onClick={() => { onToggleLegacy?.(); setShowUserMenu(false); }}>{legacyMode ? '切换新版' : '切换旧版'}</button>
              <div className="my-1.5 border-t border-slate-100" />
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  goSection('pricing');
                }}
                className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
              >
                <Sparkles className="w-3.5 h-3.5 text-slate-400" />
                {t.header.navPricing}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowUserMenu(false);
                  goSection('referral');
                }}
                className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2"
              >
                <Gift className="w-3.5 h-3.5 text-slate-400" />
                {t.header.navReferral}
              </button>

              <div className="my-1.5 border-t border-slate-100" />
              <div className="px-3.5 py-1 text-[11px] font-medium text-slate-400">
                {t.header.uiLangLabel}
              </div>
              <div className="px-3 pb-1">
                <select
                  aria-label={t.header.uiLangLabel}
                  value={locale}
                  onChange={(e) => setLocale(e.target.value as UiLocale)}
                  className="w-full h-8 px-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB]"
                >
                  {UI_LOCALE_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {legacyMode && <><div className="my-1.5 border-t border-slate-100" />
              <div className="px-3.5 py-1 text-[10px] font-medium text-slate-400">
                视角切换
              </div>
              {(
                [
                  { id: 'org-a-host', label: t.header.actorOrgA },
                  { id: 'org-b-admin', label: t.header.actorOrgB },
                  { id: 'guest', label: t.header.actorGuest },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setShowUserMenu(false);
                    setMobileOpen(false);
                    onChangeActorContext(opt.id);
                  }}
                  className={`w-full px-3.5 py-1.5 text-left flex items-center justify-between hover:bg-slate-50 text-[11px] ${
                    activeActorContext === opt.id
                      ? 'text-[#2563EB] font-semibold'
                      : 'text-slate-500'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {activeActorContext === opt.id && <span className="text-[10px]">当前</span>}
                </button>
              ))}</>}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Unified Left App Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 bg-[#F8FAFC] border-r border-slate-200/80 transition-all duration-200 sticky top-0 h-screen z-30 ${
          collapsed ? 'w-[60px]' : 'w-[224px]'
        }`}
      >
        {renderSidebarContent(collapsed, false)}
      </aside>

      {/* Mobile Compact App Header */}
      <header className="md:hidden sticky top-0 z-30 h-12 bg-white/95 backdrop-blur-xs border-b border-slate-200/80 px-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="h-8 w-8 rounded-lg hover:bg-slate-100 text-slate-600 flex items-center justify-center"
            aria-label="打开菜单"
          >
            <Menu className="w-4 h-4" />
          </button>
          <img
            src="/assets/aistudio/image_2b016d2a.png"
            alt="VAMX"
            className="h-5 w-auto object-contain select-none"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenQuickSearch}
            className="h-8 w-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center"
            aria-label="搜索"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onQuickNewRecording}
            className="h-8 px-2.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold inline-flex items-center gap-1"
          >
            <Mic className="w-3.5 h-3.5" />
            记录
          </button>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px] flex"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="w-[248px] max-w-[82vw] h-full bg-[#F8FAFC] shadow-2xl border-r border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent(false, true)}
          </div>
        </div>
      )}

      {/* Create Folder Modal (Granola-inspired: icon, name, description, visibility hint) */}
      {creatingFolder && onAddMediaFolder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 backdrop-blur-[1px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setCreatingFolder(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">新建文件夹</h2>
              <button
                type="button"
                onClick={() => setCreatingFolder(false)}
                className="text-slate-400 hover:text-slate-700"
                aria-label="关闭"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = newFolderName.trim();
                if (!clean) return;
                onAddMediaFolder(clean, {
                  description: newFolderDesc.trim() || undefined,
                  icon: newFolderIcon,
                });
                setNewFolderName('');
                setNewFolderDesc('');
                setNewFolderIcon('folder');
                setCreatingFolder(false);
                setFoldersExpanded(true);
              }}
              className="p-5 space-y-4"
            >
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">名称与图标</label>
                <div className="flex items-center gap-2">
                  <div className="h-9 w-9 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-[#2563EB] shrink-0">
                    <FolderIcon icon={newFolderIcon} className="w-4 h-4" />
                  </div>
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="输入文件夹名称..."
                    autoFocus
                    className="flex-1 min-w-0 h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                  />
                </div>
                <div className="flex items-center gap-1 pt-1 flex-wrap">
                  {FOLDER_ICON_OPTIONS.map((opt) => {
                    const selected = newFolderIcon === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setNewFolderIcon(opt.key)}
                        title={opt.label}
                        className={`w-7 h-7 rounded-md flex items-center justify-center border transition-colors ${
                          selected
                            ? 'bg-[#EEF4FF] border-[#2563EB] text-[#2563EB]'
                            : 'bg-white border-slate-200/80 text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                        }`}
                      >
                        <FolderIcon icon={opt.key} className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  用途描述 <span className="text-slate-400 font-normal">（可选）</span>
                </label>
                <textarea
                  value={newFolderDesc}
                  onChange={(e) => setNewFolderDesc(e.target.value)}
                  rows={3}
                  placeholder="简要说明文件夹用途（如客户名称、项目背景），Ask VAMX 问答时会将其作为上下文参考..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 resize-none"
                />
              </div>

              <p className="text-[11px] text-slate-400">
                默认仅自己可见，共享后受邀成员可查看该文件夹内容。
              </p>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreatingFolder(false)}
                  className="h-8 px-3.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={!newFolderName.trim()}
                  className="h-8 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 text-white text-xs font-semibold transition-colors"
                >
                  创建
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
