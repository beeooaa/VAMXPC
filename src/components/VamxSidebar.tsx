import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronRight,
  Clock,
  Crown,
  FileText,
  Gem,
  Gift,
  Globe,
  Home,
  KeyRound,
  Link2,
  LogOut,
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
import { DEFAULT_BILLING_CONFIG, computeBucketSummary } from '../utils/billingEngine';
import { AccountSubTab } from './AccountPlanView';
import { FOLDER_ICON_OPTIONS, FolderIcon } from './FolderIcon';

const SIDEBAR_I18N: Record<
  UiLocale,
  {
    newRecord: string;
    importShort: string;
    linkShort: string;
    noteShort: string;
    allFiles: string;
    sharedWithMe: string;
    referral: string;
    pricing: string;
    tutorial: string;
    signOut: string;
    switchPerspective: string;
    newFolder: string;
  }
> = {
  zh: {
    newRecord: '新建记录',
    importShort: '导入',
    linkShort: '链接',
    noteShort: '笔记',
    allFiles: '全部文件',
    sharedWithMe: '与我共享',
    referral: '邀请好友',
    pricing: '定价',
    tutorial: '两分钟互动教程',
    signOut: '退出登录',
    switchPerspective: '视角切换',
    newFolder: '新建文件夹',
  },
  en: {
    newRecord: 'New Recording',
    importShort: 'Import',
    linkShort: 'Link',
    noteShort: 'Note',
    allFiles: 'All Files',
    sharedWithMe: 'Shared with me',
    referral: 'Refer friends',
    pricing: 'Pricing',
    tutorial: '2-min tour',
    signOut: 'Sign out',
    switchPerspective: 'Switch view',
    newFolder: 'New folder',
  },
  vi: {
    newRecord: 'Ghi âm mới',
    importShort: 'Nhập',
    linkShort: 'Liên kết',
    noteShort: 'Ghi chú',
    allFiles: 'Tất cả tệp',
    sharedWithMe: 'Được chia sẻ',
    referral: 'Mời bạn bè',
    pricing: 'Bảng giá',
    tutorial: 'Hướng dẫn 2 phút',
    signOut: 'Đăng xuất',
    switchPerspective: 'Chuyển góc nhìn',
    newFolder: 'Thư mục mới',
  },
};

interface VamxSidebarProps {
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
  activeActorContext: 'org-a-host' | 'interpreter' | 'guest';
  onChangeActorContext: (ctx: 'org-a-host' | 'interpreter' | 'guest') => void;
  currentOrgId: OrgId;
  quota: QuotaState;
  billingConfig?: BillingConfig;
  collapsed: boolean;
  onToggleCollapse: () => void;
  hasActiveRecording?: boolean;
  onStartDemoTutorial?: () => void;
  demoTutorialDone?: boolean;
  meetingReminderEnabled?: boolean;
  onToggleMeetingReminder?: () => void;
  notificationPerm?: NotificationPermission | 'unsupported';
  onRequestNotificationPerm?: () => void;
  onPreviewMeetingReminder?: () => void;
  onOpenAuthPreview?: () => void;
  unreadSharedInvites?: { id: string; title: string; sharedOwner?: string }[];
  onOpenSharedNote?: (noteId: string) => void;
  onDismissAllSharedInvites?: (noteIds: string[]) => void;
  embedded?: boolean;
  tutorialFocus?: 'new-record' | 'quick-bar' | 'ask' | 'files' | 'shared' | null;
}

export const VamxSidebar: React.FC<VamxSidebarProps> = ({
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
  demoTutorialDone = true,
  meetingReminderEnabled = true,
  onToggleMeetingReminder,
  notificationPerm = 'default',
  onRequestNotificationPerm,
  onPreviewMeetingReminder,
  onOpenAuthPreview,
  unreadSharedInvites = [],
  onOpenSharedNote,
  onDismissAllSharedInvites,
  embedded = false,
  tutorialFocus = null,
}) => {
  const unreadSharedInviteCount = unreadSharedInvites.length;
  const { locale, setLocale, t } = useI18n();
  const sCopy = SIDEBAR_I18N[locale] || SIDEBAR_I18N.zh;
  const [showQuotaPopover, setShowQuotaPopover] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showPerspectiveSub, setShowPerspectiveSub] = useState(false);
  const [showShortcutsPopover, setShowShortcutsPopover] = useState(false);
  const [showReminderPopover, setShowReminderPopover] = useState(false);
  const [foldersExpanded, setFoldersExpanded] = useState(false);
  const [askHistoryExpanded, setAskHistoryExpanded] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('vamx_ask_history_expanded_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');
  const [newFolderIcon, setNewFolderIcon] = useState('folder');
  const [openConvMenuId, setOpenConvMenuId] = useState<string | null>(null);
  const [renamingConvId, setRenamingConvId] = useState<string | null>(null);
  const [renamingConvValue, setRenamingConvValue] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userProfile, setUserProfile] = useState<{ name: string; avatarUrl: string }>(() => {
    try {
      const raw = window.localStorage.getItem('vamx_account_profile_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as { name?: string; avatarUrl?: string };
        return {
          name: parsed.name?.trim() || 'Min',
          avatarUrl: parsed.avatarUrl || '',
        };
      }
    } catch {
      // Ignore storage read errors
    }
    return { name: 'Min', avatarUrl: '' };
  });
  const quotaRef = useRef<HTMLDivElement | null>(null);
  const quotaCloseTimerRef = useRef<number | null>(null);
  const userRef = useRef<HTMLDivElement | null>(null);
  const shortcutsRef = useRef<HTMLDivElement | null>(null);

  const openQuotaPopover = () => {
    if (quotaCloseTimerRef.current) {
      window.clearTimeout(quotaCloseTimerRef.current);
      quotaCloseTimerRef.current = null;
    }
    setShowUserMenu(false);
    setShowQuotaPopover(true);
  };

  const scheduleCloseQuotaPopover = () => {
    if (quotaCloseTimerRef.current) {
      window.clearTimeout(quotaCloseTimerRef.current);
    }
    quotaCloseTimerRef.current = window.setTimeout(() => {
      setShowQuotaPopover(false);
      quotaCloseTimerRef.current = null;
    }, 140);
  };

  useEffect(() => {
    return () => {
      if (quotaCloseTimerRef.current) {
        window.clearTimeout(quotaCloseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const syncProfile = () => {
      try {
        const raw = window.localStorage.getItem('vamx_account_profile_v1');
        if (raw) {
          const parsed = JSON.parse(raw) as { name?: string; avatarUrl?: string };
          setUserProfile({
            name: parsed.name?.trim() || 'Min',
            avatarUrl: parsed.avatarUrl || '',
          });
        }
      } catch {
        // Ignore storage read errors
      }
    };
    window.addEventListener('vamx-profile-updated', syncProfile);
    window.addEventListener('storage', syncProfile);
    return () => {
      window.removeEventListener('vamx-profile-updated', syncProfile);
      window.removeEventListener('storage', syncProfile);
    };
  }, []);

  const displayUserName = userProfile.name || 'Min';
  const displayUserInitial = (displayUserName.trim()[0] || 'V').toUpperCase();

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest?.('[data-vamx-select-menu]')) {
        return;
      }
      if (
        quotaRef.current &&
        !quotaRef.current.contains(target) &&
        !target.closest?.('[data-quota-popover]')
      ) {
        setShowQuotaPopover(false);
      }
      if (
        userRef.current &&
        !userRef.current.contains(target) &&
        !target.closest?.('[data-user-menu]')
      ) {
        setShowUserMenu(false);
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

  useEffect(() => {
    try {
      localStorage.setItem('vamx_ask_history_expanded_v1', String(askHistoryExpanded));
    } catch {
      // ignore storage errors
    }
  }, [askHistoryExpanded]);

  const quotaSummary = computeBucketSummary(quota, billingConfig);
  const monthlyRemaining = quotaSummary.monthlyRemainingMin;
  const totalAvailableMin = quotaSummary.totalAvailableMin;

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

  // Guest / Interpreter minimal bar
  if (activeActorContext === 'guest' || activeActorContext === 'interpreter') {
    const isInterpreterView = activeActorContext === 'interpreter';
    return (
      <header className="sticky top-0 z-30 h-12 bg-white/95 backdrop-blur-xs border-b border-slate-200/80 px-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src="/assets/aistudio/image_2b016d2a.png"
            alt="VAMX"
            className="h-6 w-auto object-contain select-none"
          />
          <span
            className={`text-[11px] font-medium px-2 py-0.5 rounded-full border shrink-0 ${
              isInterpreterView
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
                : 'bg-slate-100 text-slate-600 border-slate-200/80'
            }`}
          >
            {isInterpreterView ? '翻译员视角' : '听众视角'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onChangeActorContext('org-a-host')}
          className="h-8 px-3 text-xs font-medium text-[#2563EB] bg-[#EEF4FF] hover:bg-blue-100/80 rounded-lg transition-colors shrink-0"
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
          onClick={() => {
            onSelectMediaFolder?.('folder-all');
            goSection('media-assistant');
          }}
          className={`flex items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
            isCollapsed ? 'justify-center' : 'px-1'
          }`}
          aria-label="VAMX"
        >
          {isCollapsed ? (
            <svg
              viewBox="0 0 36 36"
              className="w-7 h-7 shrink-0 drop-shadow-[0_1px_2px_rgba(37,99,235,0.2)]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="vamxCollapsedMarkGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#0052F5" />
                  <stop offset="100%" stopColor="#2684FF" />
                </linearGradient>
              </defs>
              <path
                d="M6.5 4h23a4 4 0 0 1 4 4v15a4 4 0 0 1-4 4h-4.6l1.3 5.4-6.7-5.4H6.5a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4Z"
                fill="url(#vamxCollapsedMarkGrad)"
              />
              <path d="M7.8 9.8 17.4 15.5 7.8 21.2Z" fill="#FFFFFF" />
              <path
                d="M19.3 12.8a4 4 0 0 1 0 5.4"
                stroke="#FFFFFF"
                strokeWidth="1.9"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M22.2 10.7a7.2 7.2 0 0 1 0 9.6"
                stroke="#FFFFFF"
                strokeWidth="1.9"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M25.2 8.7a10.4 10.4 0 0 1 0 13.6"
                stroke="#FFFFFF"
                strokeWidth="1.9"
                strokeLinecap="round"
                fill="none"
              />
            </svg>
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

      {/* Unified Global Create Entries: Primary Record Button + Clean Segmented Quick Bar */}
      <div className="px-2.5 pb-3">
        <button
          type="button"
          onClick={() => {
            onQuickNewRecording();
            if (isMobileDrawer) setMobileOpen(false);
          }}
          title={sCopy.newRecord}
          className={`w-full h-9 rounded-[10px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium flex items-center justify-center gap-1.5 shadow-[0_1px_2px_rgba(37,99,235,0.24)] transition-all ${
            tutorialFocus === 'new-record'
              ? 'ring-2 ring-[#2563EB] ring-offset-2 ring-offset-[#F8FAFC] shadow-[0_0_0_5px_rgba(37,99,235,0.22),0_8px_20px_-4px_rgba(37,99,235,0.42)] opacity-100 relative z-20 scale-[1.01]'
              : tutorialFocus
              ? 'opacity-35 hover:opacity-85'
              : ''
          }`}
        >
          <Mic className={`w-3.5 h-3.5 shrink-0 ${hasActiveRecording ? 'animate-pulse' : ''}`} />
          {!isCollapsed && <span className="truncate">{sCopy.newRecord}</span>}
        </button>

        {isCollapsed ? (
          <div className="mt-1.5 flex flex-col gap-1">
            <button
              type="button"
              onClick={() => {
                if (onOpenImportModal) onOpenImportModal('local');
                else goSection('media-assistant');
                if (isMobileDrawer) setMobileOpen(false);
              }}
              title="本地音视频导入"
              aria-label="本地音视频导入"
              className="w-full h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-[#2563EB] hover:bg-[#EEF4FF] transition-colors"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (onOpenImportModal) onOpenImportModal('link');
                else goSection('media-assistant');
                if (isMobileDrawer) setMobileOpen(false);
              }}
              title="YouTube / 链接导入"
              aria-label="YouTube / 链接导入"
              className="w-full h-8 rounded-lg flex items-center justify-center text-slate-600 hover:text-[#2563EB] hover:bg-[#EEF4FF] transition-colors"
            >
              <Link2 className="w-3.5 h-3.5 shrink-0" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (onCreateTextNote) onCreateTextNote();
                else onQuickNewRecording();
                if (isMobileDrawer) setMobileOpen(false);
              }}
              title="文字笔记"
              aria-label="文字笔记"
              className="w-full h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-[#2563EB] hover:bg-[#EEF4FF] transition-colors"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        ) : (
          <div
            className={`mt-2 grid grid-cols-3 rounded-[10px] bg-white border border-slate-200/80 divide-x divide-slate-100 overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all ${
              tutorialFocus === 'quick-bar'
                ? 'border-[#2563EB] ring-2 ring-[#2563EB] ring-offset-2 ring-offset-[#F8FAFC] shadow-[0_0_0_5px_rgba(37,99,235,0.18),0_8px_20px_-4px_rgba(37,99,235,0.32)] opacity-100 relative z-20 scale-[1.01]'
                : tutorialFocus
                ? 'opacity-35 hover:opacity-85'
                : ''
            }`}
          >
            <button
              type="button"
              onClick={() => {
                if (onOpenImportModal) onOpenImportModal('local');
                else goSection('media-assistant');
                if (isMobileDrawer) setMobileOpen(false);
              }}
              title="本地音视频导入：上传音频或视频进行转写与纪要整理"
              className="h-8 text-slate-600 hover:bg-[#EEF4FF]/65 hover:text-[#2563EB] transition-colors flex items-center justify-center gap-1 text-[11.5px] font-medium"
            >
              <Upload className="w-3 h-3 shrink-0 opacity-75" />
              <span>{sCopy.importShort}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (onOpenImportModal) onOpenImportModal('link');
                else goSection('media-assistant');
                if (isMobileDrawer) setMobileOpen(false);
              }}
              title="YouTube / 在线链接导入：支持 YouTube、B站、抖音、X 等公开链接转写与评论分析"
              aria-label="YouTube / 在线链接导入"
              className="h-8 text-slate-700 hover:bg-[#EEF4FF] hover:text-[#2563EB] transition-colors flex items-center justify-center gap-1 text-[11.5px] font-medium"
            >
              <Link2 className="w-3 h-3 shrink-0 text-[#2563EB]/85" />
              <span>{sCopy.linkShort}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (onCreateTextNote) onCreateTextNote();
                else onQuickNewRecording();
                if (isMobileDrawer) setMobileOpen(false);
              }}
              title="文字笔记：创建不需要录音的纯文字记录"
              className="h-8 text-slate-600 hover:bg-[#EEF4FF]/65 hover:text-[#2563EB] transition-colors flex items-center justify-center gap-1 text-[11.5px] font-medium"
            >
              <FileText className="w-3 h-3 shrink-0 opacity-75" />
              <span>{sCopy.noteShort}</span>
            </button>
          </div>
        )}
      </div>
      {!isCollapsed && <div className="mx-3 mb-2 h-px bg-slate-200/60" />}

      {/* Navigation Sections (3 Nav Items + Primary 新建记录 = 4 Core Entries) */}
      <nav className="flex-1 overflow-y-auto px-2.5 space-y-0.5">
        {isCollapsed ? (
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
          </button>
        ) : (
          <div
            className={`group flex items-center gap-0.5 h-8 rounded-lg text-[13px] font-medium transition-all pr-1 ${
              activeSection === 'ai-notes' && meetingSubSection === 'ask' && !activeConversationId
                ? 'bg-[#EEF4FF] text-[#2563EB]'
                : 'text-slate-600 hover:bg-slate-200/55 hover:text-slate-900'
            } ${
              tutorialFocus === 'ask'
                ? 'bg-[#DBEAFE] text-[#1D4ED8] font-semibold ring-2 ring-[#2563EB] ring-offset-2 ring-offset-[#F8FAFC] shadow-[0_0_0_5px_rgba(37,99,235,0.18),0_8px_20px_-4px_rgba(37,99,235,0.30)] opacity-100 relative z-20 scale-[1.01]'
                : tutorialFocus
                ? 'opacity-35 hover:opacity-85'
                : ''
            }`}
          >
            <button
              type="button"
              onClick={() => {
                onSelectConversation(null);
                goMeetingSub('ask');
              }}
              title="Ask VAMX"
              className="flex-1 min-w-0 h-full pl-2.5 pr-1 flex items-center gap-2.5 text-left"
            >
              <MessageSquare className="w-4 h-4 shrink-0 opacity-85" />
              <span className="truncate">Ask VAMX</span>
            </button>
            {recentConversations.length > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setAskHistoryExpanded((v) => !v);
                  setOpenConvMenuId(null);
                }}
                aria-expanded={askHistoryExpanded}
                aria-label={askHistoryExpanded ? '收起历史记录' : '展开历史记录'}
                title={askHistoryExpanded ? '收起历史记录' : '展开历史记录'}
                className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 transition-all opacity-0 group-hover:opacity-100 focus-visible:opacity-100 ${
                  activeSection === 'ai-notes' && meetingSubSection === 'ask' && !activeConversationId
                    ? 'text-[#2563EB]/70 hover:text-[#2563EB] hover:bg-blue-100/70'
                    : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                {askHistoryExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectConversation(null);
                goMeetingSub('ask');
              }}
              aria-label="开启新对话"
              title="开启新对话"
              className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                activeSection === 'ai-notes' && meetingSubSection === 'ask' && !activeConversationId
                  ? 'text-[#2563EB]/70 hover:text-[#2563EB] hover:bg-blue-100/70'
                  : 'text-slate-400 hover:text-[#2563EB] hover:bg-blue-50'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Subtle Nested Recent Conversations (Collapsible, with Pin / Rename / Delete) */}
        {!isCollapsed && askHistoryExpanded && recentConversations.length > 0 && (
          <div className="ml-[28px] pr-1 py-0.5 space-y-0.5">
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
                        className="absolute right-0 top-7 w-36 rounded-xl bg-white border border-slate-200/90 shadow-[0_12px_36px_rgba(15,23,42,0.12)] p-1.5 z-50 text-[12.5px] space-y-0.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {onTogglePinConversation && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenConvMenuId(null);
                              onTogglePinConversation(conv.id);
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg text-left text-slate-700 hover:bg-slate-100/80 flex items-center gap-2 transition-colors"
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
                            className="w-full px-2.5 py-1.5 rounded-lg text-left text-slate-700 hover:bg-slate-100/80 flex items-center gap-2 transition-colors"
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
                            className="w-full px-2.5 py-1.5 rounded-lg text-left text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors"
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
            <FolderIcon
              open={
                activeSection === 'media-assistant' ||
                (activeSection === 'ai-notes' && meetingSubSection === 'library')
              }
              className="w-4 h-4 shrink-0 opacity-85"
            />
          </button>
        ) : (
          (() => {
            const isAllFilesActive =
              (activeSection === 'media-assistant' ||
                (activeSection === 'ai-notes' && meetingSubSection === 'library')) &&
              selectedMediaFolderId === 'folder-all';
            return (
              <div className="space-y-0.5">
                <div
                  className={`group flex items-center gap-0.5 pr-1 h-8 rounded-lg text-[13px] transition-all ${
                    isAllFilesActive
                      ? 'bg-[#EEF4FF] text-[#2563EB] font-semibold'
                      : activeSection === 'media-assistant'
                      ? 'bg-slate-200/45 text-slate-900 font-medium'
                      : 'text-slate-600 hover:bg-slate-200/45 hover:text-slate-900 font-medium'
                  } ${
                    tutorialFocus === 'files'
                      ? 'bg-[#DBEAFE] text-[#1D4ED8] font-semibold ring-2 ring-[#2563EB] ring-offset-2 ring-offset-[#F8FAFC] shadow-[0_0_0_5px_rgba(37,99,235,0.18),0_8px_20px_-4px_rgba(37,99,235,0.30)] opacity-100 relative z-20 scale-[1.01]'
                      : tutorialFocus
                      ? 'opacity-35 hover:opacity-85'
                      : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (isAllFilesActive) {
                        setFoldersExpanded((v) => !v);
                      } else {
                        onSelectMediaFolder?.('folder-all');
                        goSection('media-assistant');
                        setFoldersExpanded(true);
                      }
                    }}
                    aria-expanded={foldersExpanded}
                    title="全部文件（点击展开或收起文件夹）"
                    className="flex-1 min-w-0 h-full flex items-center gap-2.5 pl-2.5 pr-1 rounded-md text-left"
                  >
                    <FolderIcon
                      open={foldersExpanded}
                      className="w-4 h-4 shrink-0 opacity-85"
                    />
                    <span className="flex-1 min-w-0 truncate">{sCopy.allFiles}</span>
                    <span
                      className={`text-[10px] font-mono tabular-nums shrink-0 ${
                        isAllFilesActive ? 'text-[#2563EB]/65' : 'text-slate-400'
                      }`}
                    >
                      {mediaCount}
                    </span>
                  </button>
                  {onAddMediaFolder && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFoldersExpanded(true);
                        setCreatingFolder(true);
                      }}
                      title={sCopy.newFolder}
                      aria-label={sCopy.newFolder}
                      className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                        isAllFilesActive
                          ? 'text-[#2563EB]/70 hover:text-[#2563EB] hover:bg-blue-100/70'
                          : 'text-slate-400 hover:text-[#2563EB] hover:bg-blue-50'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {foldersExpanded && (
                  <div className="ml-[28px] pr-1 py-0.5 space-y-0.5">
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
                                open={active}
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
            );
          })()
        )}

        <button
          type="button"
          onClick={() => goMeetingSub('shared')}
          title={
            unreadSharedInviteCount > 0
              ? `与我共享（${unreadSharedInviteCount} 条新邀请）`
              : '与我共享'
          }
          className={`${navItemClass(
            activeSection === 'ai-notes' && meetingSubSection === 'shared',
            isCollapsed
          )} ${
            tutorialFocus === 'shared'
              ? 'bg-[#DBEAFE] text-[#1D4ED8] font-semibold ring-2 ring-[#2563EB] ring-offset-2 ring-offset-[#F8FAFC] shadow-[0_0_0_5px_rgba(37,99,235,0.18),0_8px_20px_-4px_rgba(37,99,235,0.30)] opacity-100 relative z-20 scale-[1.01]'
              : tutorialFocus
              ? 'opacity-35 hover:opacity-85'
              : ''
          }`}
        >
          <span className="relative shrink-0 flex items-center justify-center">
            <Users className="w-4 h-4 opacity-85" />
            {isCollapsed && unreadSharedInviteCount > 0 && (
              <span
                aria-label={`${unreadSharedInviteCount} 条新共享邀请`}
                className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-[#F8FAFC]"
              />
            )}
          </span>
          {!isCollapsed && (
            <>
              <span className="flex-1 min-w-0 truncate text-left">{sCopy.sharedWithMe}</span>
              {unreadSharedInviteCount > 0 && (
                <span
                  aria-label={`${unreadSharedInviteCount} 条新共享邀请`}
                  className="px-1.5 min-w-[18px] h-[18px] rounded-full bg-rose-500 text-white text-[10px] font-semibold leading-none inline-flex items-center justify-center shrink-0 tabular-nums"
                >
                  {unreadSharedInviteCount > 99 ? '99+' : unreadSharedInviteCount}
                </span>
              )}
            </>
          )}
        </button>
      </nav>

      {/* Bottom Compact Utility Footer: Quick Utility Icon Strip + Quota Bar + User Profile */}
      <div className="px-2.5 pt-2 pb-2.5 border-t border-slate-200/80 space-y-1.5">
        {!isCollapsed && activeActorContext === 'org-a-host' && (
          <div
            className="flex items-center justify-around px-1 pb-0.5 relative"
            ref={isMobileDrawer ? undefined : shortcutsRef}
          >

            <button
              type="button"
              onClick={() => {
                setShowShortcutsPopover(false);
                goSection('referral');
              }}
              aria-label={sCopy.referral}
              className={`group/tip relative w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                activeSection === 'referral'
                  ? 'bg-slate-200/75 text-slate-900'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Gift className="w-4 h-4" />
              <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-lg z-50">
                {sCopy.referral}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowShortcutsPopover(false);
                setShowQuotaPopover(false);
                setShowUserMenu(false);
                goSection('pricing');
              }}
              aria-label={sCopy.pricing}
              className={`group/tip relative w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                activeSection === 'pricing'
                  ? 'bg-slate-200/75 text-slate-900'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200/60'
              }`}
            >
              <Gem className="w-4 h-4" />
              <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-lg z-50">
                {sCopy.pricing}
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
                aria-label={sCopy.tutorial}
                className="group/tip relative w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-[#2563EB] hover:bg-[#EEF4FF] transition-colors"
              >
                <PlayCircle className="w-4 h-4" />
                {!demoTutorialDone && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#2563EB] ring-2 ring-[#F8FAFC]" />
                )}
                <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-lg z-50">
                  {sCopy.tutorial}
                </span>
              </button>
            )}

            {(onPreviewMeetingReminder || unreadSharedInviteCount > 0) && (
              <button
                type="button"
                onClick={() => {
                  setShowReminderPopover((v) => !v);
                  setShowShortcutsPopover(false);
                  setShowQuotaPopover(false);
                  setShowUserMenu(false);
                }}
                aria-label={
                  unreadSharedInviteCount > 0
                    ? `通知与会议提醒（${unreadSharedInviteCount} 条新共享邀请）`
                    : '会议提醒'
                }
                className={`group/tip relative w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
                  showReminderPopover
                    ? 'bg-[#EEF4FF] text-[#2563EB]'
                    : 'text-slate-500 hover:text-[#2563EB] hover:bg-[#EEF4FF]'
                }`}
              >
                <Bell className="w-4 h-4" />
                {unreadSharedInviteCount > 0 ? (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-rose-500 ring-2 ring-[#F8FAFC]" />
                ) : (
                  meetingReminderEnabled && (
                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  )
                )}
                <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-medium whitespace-nowrap shadow-lg z-50">
                  {unreadSharedInviteCount > 0
                    ? `${unreadSharedInviteCount} 条新共享邀请`
                    : '会议提醒'}
                </span>
              </button>
            )}

            {showReminderPopover && (
              <div className="absolute left-0 bottom-full mb-2 w-64 bg-white rounded-xl border border-slate-200 shadow-2xl p-3.5 space-y-3 z-50 text-xs">
                {unreadSharedInviteCount > 0 && (
                  <div className="pb-3 border-b border-slate-100 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                        新共享邀请 ({unreadSharedInviteCount})
                      </span>
                      {onDismissAllSharedInvites && (
                        <button
                          type="button"
                          onClick={() =>
                            onDismissAllSharedInvites(unreadSharedInvites.map((n) => n.id))
                          }
                          className="text-[11px] font-medium text-[#2563EB] hover:underline shrink-0"
                        >
                          全部已读
                        </button>
                      )}
                    </div>
                    <div className="space-y-1 max-h-36 overflow-y-auto">
                      {unreadSharedInvites.slice(0, 4).map((inv) => (
                        <button
                          key={inv.id}
                          type="button"
                          onClick={() => {
                            setShowReminderPopover(false);
                            if (onOpenSharedNote) onOpenSharedNote(inv.id);
                            else goMeetingSub('shared');
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-[#EEF4FF] text-left transition-colors"
                        >
                          <div className="text-[11.5px] font-medium text-slate-900 truncate">
                            {inv.title}
                          </div>
                          <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
                            来自 {inv.sharedOwner || '组织成员'}
                          </div>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShowReminderPopover(false);
                        goMeetingSub('shared');
                      }}
                      className="w-full h-7 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-[11px] font-medium transition-colors"
                    >
                      前往「与我共享」
                    </button>
                  </div>
                )}

                {onPreviewMeetingReminder && (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900">开会检测提醒</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          识别到正在开会时提示是否启用记录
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

                    <button
                      type="button"
                      onClick={() => {
                        setShowReminderPopover(false);
                        onPreviewMeetingReminder?.();
                        if (isMobileDrawer) setMobileOpen(false);
                      }}
                      className="w-full h-8 rounded-lg bg-[#EEF4FF] hover:bg-blue-100 text-[#2563EB] text-[11.5px] font-semibold transition-colors"
                    >
                      预览开会检测提醒
                    </button>

                    <p className="text-[10.5px] text-slate-400 leading-relaxed">
                      桌面客户端检测到腾讯会议、Zoom、Teams、飞书等会议活动时自动弹出提醒（正在录音时不重复提醒，点击后进入统一记录页且不自动启动录音）。网页端暂不强制检测其他软件。
                    </p>
                  </>
                )}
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
            title="两分钟互动教程"
            aria-label="两分钟互动教程"
            className="relative w-full h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-[#2563EB] hover:bg-[#EEF4FF] transition-colors"
          >
            <PlayCircle className="w-4 h-4 shrink-0" />
            {!demoTutorialDone && (
              <span className="absolute top-1.5 right-2 w-1.5 h-1.5 rounded-full bg-[#2563EB] ring-2 ring-[#F8FAFC]" />
            )}
          </button>
        )}

        {/* Unified Account & Compact VAMX Minute Meter Footer */}
        {(() => {
          const monthlyPct =
            quotaSummary.monthlyTotalMin > 0
              ? Math.min(
                  100,
                  Math.max(0, Math.round((monthlyRemaining / quotaSummary.monthlyTotalMin) * 100))
                )
              : 0;
          const isLow = totalAvailableMin <= 30;
          const meterPct = monthlyPct > 0 ? monthlyPct : totalAvailableMin > 0 ? 100 : 0;
          const tierLabel =
            quota.planTier === 'pro'
              ? quota.billingCycle === 'yearly'
                ? '专业年度版'
                : '专业月度版'
              : '免费版';
          const barColorClass = isLow
            ? 'bg-amber-500'
            : monthlyPct > 0
            ? 'bg-[#2563EB]'
            : totalAvailableMin > 0
            ? 'bg-emerald-500'
            : 'bg-slate-300';
          const pillToneClass = isLow
            ? 'border-amber-200 bg-amber-50/80 text-amber-700 hover:bg-amber-50'
            : showQuotaPopover
            ? 'border-blue-200 bg-[#EEF4FF] text-[#1D4ED8]'
            : 'border-slate-200/85 bg-white text-slate-700 hover:border-blue-200 hover:bg-[#EEF4FF]/60 hover:text-[#1D4ED8]';
          const compactNumber =
            totalAvailableMin >= 10000
              ? `${(totalAvailableMin / 1000).toFixed(0)}k`
              : totalAvailableMin >= 1000
              ? `${(totalAvailableMin / 1000).toFixed(1)}k`
              : String(totalAvailableMin);

          const renderQuotaBadge = (compact: boolean) => (
            <button
              type="button"
              onMouseEnter={openQuotaPopover}
              onMouseLeave={scheduleCloseQuotaPopover}
              onFocus={openQuotaPopover}
              onBlur={scheduleCloseQuotaPopover}
              onClick={() => {
                setShowQuotaPopover((v) => !v);
                setShowUserMenu(false);
              }}
              aria-label={`剩余 ${totalAvailableMin.toLocaleString()} 分钟`}
              className={`relative rounded-lg transition-colors inline-flex items-center justify-center shrink-0 ${
                compact ? 'w-8 h-8' : 'w-7 h-7'
              } ${
                showQuotaPopover
                  ? isLow
                    ? 'bg-amber-50 text-amber-600'
                    : 'bg-[#EEF4FF] text-[#2563EB]'
                  : isLow
                  ? 'text-amber-500 hover:bg-amber-50'
                  : 'text-slate-400 hover:text-[#2563EB] hover:bg-slate-200/60'
              }`}
            >
              <Clock className="w-4 h-4 shrink-0" />
            </button>
          );

          return (
            <div className="relative pt-1">
              {isCollapsed ? (
                <div className="flex flex-col items-center gap-1.5">
                  {activeActorContext === 'org-a-host' && (
                    <div ref={isMobileDrawer ? undefined : quotaRef}>
                      {renderQuotaBadge(true)}
                    </div>
                  )}
                  <div ref={isMobileDrawer ? undefined : userRef}>
                    <button
                      type="button"
                      onClick={() => {
                        setShowUserMenu((v) => !v);
                        setShowQuotaPopover(false);
                      }}
                      title={`${displayUserName} · 账号与设置`}
                      className="w-8 h-8 rounded-full hover:bg-slate-200/55 flex items-center justify-center transition-colors"
                    >
                      {userProfile.avatarUrl ? (
                        <img
                          src={userProfile.avatarUrl}
                          alt={displayUserName}
                          className="w-7 h-7 rounded-full object-cover ring-1 ring-slate-200/80 shrink-0"
                        />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                          {displayUserInitial}
                        </div>
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-1.5 px-1 py-1 rounded-xl hover:bg-slate-100/80 transition-colors">
                  <div className="min-w-0 flex-1" ref={isMobileDrawer ? undefined : userRef}>
                    <button
                      type="button"
                      onClick={() => {
                        setShowUserMenu((v) => !v);
                        setShowQuotaPopover(false);
                      }}
                      className="w-full flex items-center gap-2 px-1 py-0.5 rounded-lg text-left"
                    >
                      {userProfile.avatarUrl ? (
                        <img
                          src={userProfile.avatarUrl}
                          alt={displayUserName}
                          className="w-7 h-7 rounded-full object-cover ring-1 ring-slate-200/80 shrink-0"
                        />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                          {displayUserInitial}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[12.5px] font-semibold text-slate-800 truncate leading-tight">
                          {displayUserName}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate leading-tight mt-0.5 tabular-nums">
                          {tierLabel}
                        </div>
                      </div>
                    </button>
                  </div>
                  {activeActorContext === 'org-a-host' && (
                    <div ref={isMobileDrawer ? undefined : quotaRef} className="shrink-0 pr-0.5">
                      {renderQuotaBadge(false)}
                    </div>
                  )}
                </div>
              )}

              {activeActorContext === 'org-a-host' && showQuotaPopover && (() => {
                const monthlySharePct =
                  totalAvailableMin > 0
                    ? Math.round((monthlyRemaining / totalAvailableMin) * 100)
                    : 0;
                const extraSharePct =
                  totalAvailableMin > 0 ? Math.max(0, 100 - monthlySharePct) : 0;

                return (
                <div
                  data-quota-popover
                  onMouseEnter={openQuotaPopover}
                  onMouseLeave={scheduleCloseQuotaPopover}
                  className="fixed md:absolute left-3 md:left-full bottom-16 md:bottom-0 md:ml-2.5 w-[248px] bg-white rounded-2xl border border-slate-200/90 shadow-[0_18px_40px_-12px_rgba(15,23,42,0.16),0_2px_8px_rgba(15,23,42,0.05)] p-3.5 space-y-3 z-50"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-medium text-slate-500">
                        剩余额度
                      </span>
                      <span className="text-[11px] font-medium text-slate-400 shrink-0">
                        {quota.planTier === 'pro'
                          ? quota.billingCycle === 'yearly'
                            ? '专业年度版'
                            : '专业月度版'
                          : '免费版'}
                      </span>
                    </div>

                    <div className="flex items-baseline gap-1 tabular-nums">
                      <span
                        className={`text-[24px] font-semibold tracking-tight leading-none ${
                          isLow ? 'text-amber-600' : 'text-slate-900'
                        }`}
                      >
                        {totalAvailableMin.toLocaleString()}
                      </span>
                      <span className="text-[11.5px] text-slate-400">分钟</span>
                    </div>

                    <div className="space-y-1.5 pt-0.5">
                      <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden flex gap-0.5">
                        {monthlySharePct > 0 && (
                          <span
                            className="h-full bg-[#2563EB] rounded-l-full transition-all duration-300"
                            style={{ width: `${monthlySharePct}%` }}
                          />
                        )}
                        {extraSharePct > 0 && (
                          <span
                            className="h-full bg-emerald-500 rounded-r-full transition-all duration-300"
                            style={{ width: `${extraSharePct}%` }}
                          />
                        )}
                      </div>
                      <div className="flex items-center justify-between text-[10.5px] text-slate-500 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
                          本月 {monthlyRemaining.toLocaleString()} 分
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          额外 {quotaSummary.extraRemainingMin.toLocaleString()} 分
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleOpenAccount('plan')}
                      className="h-8 px-2.5 text-[11.5px] font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                    >
                      我的套餐
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowQuotaPopover(false);
                        goSection('pricing');
                      }}
                      className="h-8 px-2.5 text-[11.5px] font-medium text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap"
                    >
                      购买时长包
                    </button>
                  </div>
                </div>
                );
              })()}

              {showUserMenu && (
            <div
              data-user-menu
              className={`bg-white rounded-xl border border-slate-200/90 shadow-[0_14px_36px_-10px_rgba(15,23,42,0.16),0_2px_8px_rgba(15,23,42,0.05)] py-1.5 z-50 text-xs ${
                isCollapsed
                  ? 'fixed md:absolute left-3 md:left-full bottom-14 md:bottom-0 md:ml-2 w-56'
                  : 'absolute left-0 right-0 bottom-full mb-2 w-full'
              }`}
            >
              <button
                type="button"
                onClick={() => handleOpenAccount('profile')}
                className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
              >
                <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{t.header.profileMenu}</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenAccount('password')}
                className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
              >
                <KeyRound className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{t.header.passwordMenu}</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenAccount('plan')}
                className="w-full px-3.5 py-2 text-left text-[#2563EB] font-medium hover:bg-[#EEF4FF]/60 flex items-center gap-2.5 transition-colors"
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{t.header.myPlanMenu}</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenAccount('speechline')}
                className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
              >
                <Radio className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{t.header.speechLineMenu}</span>
              </button>

              <div className="my-1.5 border-t border-slate-100" />

              <div className="w-full px-3.5 py-1.5 flex items-center justify-between gap-2 text-slate-700">
                <span className="inline-flex items-center gap-2.5 shrink-0">
                  <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{locale === 'en' ? 'Language' : locale === 'vi' ? 'Ngôn ngữ' : '语言'}</span>
                </span>
                <div className="relative shrink-0">
                  <select
                    aria-label={t.header.uiLangLabel}
                    value={locale}
                    onChange={(e) => setLocale(e.target.value as UiLocale)}
                    className="appearance-none bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-md h-6 pl-2 pr-5 text-[11px] font-medium text-slate-700 focus:outline-none focus:border-[#2563EB] cursor-pointer transition-colors"
                  >
                    {UI_LOCALE_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowPerspectiveSub((v) => !v)}
                className="w-full px-3.5 py-2 text-left text-slate-700 hover:bg-slate-50 flex items-center justify-between gap-2 transition-colors"
                aria-expanded={showPerspectiveSub}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{sCopy.switchPerspective}</span>
                </span>
                <ChevronRight
                  className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                    showPerspectiveSub ? 'rotate-90' : ''
                  }`}
                />
              </button>

              {showPerspectiveSub && (
                <div className="mx-2 mb-1 p-1 rounded-lg bg-slate-50 border border-slate-100 space-y-0.5">
                  {(
                    [
                      { id: 'org-a-host', label: t.header.actorOrgA },
                      { id: 'interpreter', label: t.header.actorInterpreter },
                      { id: 'guest', label: t.header.actorGuest },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setShowPerspectiveSub(false);
                        setShowUserMenu(false);
                        setMobileOpen(false);
                        onChangeActorContext(opt.id);
                      }}
                      className={`w-full px-2.5 py-1.5 rounded-md text-left flex items-center justify-between gap-2 hover:bg-white text-[11px] transition-colors ${
                        activeActorContext === opt.id
                          ? 'text-[#2563EB] font-semibold bg-white shadow-2xs'
                          : 'text-slate-600'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {activeActorContext === opt.id && (
                        <span className="text-[10px] shrink-0">•</span>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {onOpenAuthPreview && (
                <>
                  <div className="my-1.5 border-t border-slate-100" />
                  <button
                    type="button"
                    onClick={() => {
                      setShowPerspectiveSub(false);
                      setShowUserMenu(false);
                      setMobileOpen(false);
                      onOpenAuthPreview();
                    }}
                    className="w-full px-3.5 py-2 text-left text-slate-600 hover:text-rose-600 hover:bg-rose-50/70 flex items-center gap-2.5 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{sCopy.signOut}</span>
                  </button>
                </>
              )}
            </div>
          )}
            </div>
          );
        })()}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Unified Left App Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 bg-[#F8FAFC] border-r border-slate-200/80 transition-all duration-200 z-30 ${
          embedded ? 'relative h-full' : 'sticky top-0 h-screen'
        } ${collapsed ? 'w-[60px]' : embedded ? 'w-[208px] xl:w-[224px]' : 'w-[224px]'}`}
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
