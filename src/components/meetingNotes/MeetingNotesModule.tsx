import React, { useEffect, useMemo, useState } from 'react';
import {
  FileAudio,
  FileText,
  Radio,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { SOURCE_META } from '../../data/meetingNotesSpec';
import {
  AppIntegrationItem,
  AudioSourceMode,
  CalendarEventItem,
  CustomerKnowledgeRecord,
  FloatingWidgetMode,
  GlobalAskConversation,
  HardwareDeviceRecord,
  MeetingConflictRecord,
  MeetingNoteRecord,
  MeetingNoteSubSection,
  MeetingTemplateItem,
} from '../../types/meetingNotes';
import { InterpretationRoom, MediaFolder, MediaTranscriptItem } from '../../types/vamx';
import { isBlankMeetingRecord } from '../../utils/meetingDraft';
import { GlobalAskVamxView } from './GlobalAskVamxView';
import { KnowledgeLibraryView } from './KnowledgeLibraryView';
import { MeetingDetailView } from './MeetingDetailView';
import { MeetingHomeView } from './MeetingHomeView';
import { SharedNotesView } from './SharedNotesView';

interface MeetingNotesModuleProps {
  subSection: MeetingNoteSubSection;
  onSelectSubSection: (sub: MeetingNoteSubSection) => void;
  currentUserName?: string;
  notes: MeetingNoteRecord[];
  activeNoteId: string | null;
  activeRecordingNoteId: string | null;
  rooms: InterpretationRoom[];
  mediaItems: MediaTranscriptItem[];
  mediaFolders: MediaFolder[];
  customers: CustomerKnowledgeRecord[];
  templates: MeetingTemplateItem[];
  calendarEvents: CalendarEventItem[];
  devices: HardwareDeviceRecord[];
  integrations: AppIntegrationItem[];
  conflicts: MeetingConflictRecord[];
  conversations: GlobalAskConversation[];
  activeConversationId: string | null;
  pendingGlobalQuery: string | null;
  pendingGlobalScopeFolder?: { id: string; name: string } | null;
  onConsumeGlobalScopeFolder?: () => void;
  availableMinutes: number;
  audioBars: number[];
  audioLevel: number;
  micPermission: 'granted' | 'denied' | 'prompt' | 'unknown';
  systemAudioActive: boolean;
  audioWarning?: string;
  interimText: string;
  floatingMode: FloatingWidgetMode;
  showRecorderFloat?: boolean;
  showSubtitleFloat?: boolean;
  prepLoadingId: string | null;
  prepError: string | null;
  quickSearchOpen?: boolean;
  onCloseQuickSearch?: () => void;
  onCreateNewNote: (opts?: { pureText?: boolean; autoFocusStart?: boolean; title?: string; folderId?: string }) => void;
  onOpenNote: (noteId: string) => void;
  onUpdateNote: (noteId: string, updater: (prev: MeetingNoteRecord) => MeetingNoteRecord) => void;
  onDeleteNotePermanent: (noteId: string) => void;
  onStartRecording: (noteId: string, mode: AudioSourceMode) => Promise<void>;
  onPauseRecording: () => void;
  onResumeRecording: () => void;
  onEndRecording: () => void;
  onOpenFloating: (mode: FloatingWidgetMode) => void;
  onToggleRecorderFloat?: (open: boolean) => void;
  onToggleSubtitleFloat?: (open: boolean) => void;
  onEnableCollaboration?: (
    noteId: string,
    mode: 'ai-caption' | 'human-interpretation',
    options?: { aiVoiceBroadcastEnabled?: boolean }
  ) => void;
  onUpdateRoom?: (roomId: string, updater: (prev: InterpretationRoom) => InterpretationRoom) => void;
  onEndCollaboration?: (noteId: string) => void;
  onOpenFullBooth?: (roomId: string) => void;
  onExitDetail?: (noteId: string) => void;
  onCreateCustomTemplate: (tpl: MeetingTemplateItem) => void;
  onUpdateCustomTemplate?: (tpl: MeetingTemplateItem) => void;
  onDeleteCustomTemplate?: (templateId: string) => void;
  onSyncCrmDraft: (noteId: string) => void;
  onSyncDevice: (deviceId: string) => void;
  onToggleIntegration: (integrationId: string) => void;
  onResolveConflict: (conflictId: string, choice: 'local' | 'remote' | 'keep-both') => void;
  onGeneratePrepBrief: (event: CalendarEventItem) => Promise<void>;
  onSelectConversation: (convId: string | null) => void;
  onSaveConversations: (updater: (prev: GlobalAskConversation[]) => GlobalAskConversation[]) => void;
  onAskGlobal: (query: string) => void;
  onConsumeGlobalQuery: () => void;
  onOpenMediaAssistant: () => void;
  onOpenMediaItem?: (mediaId: string) => void;
  onOpenInMediaAssistant?: (noteId: string) => void;
  onOpenMediaInAiNotes?: (item: MediaTranscriptItem) => void;
  linkedNoteIds?: Record<string, string>;
  onOpenWorkbenchArchive: (roomId: string) => void;
  onDeductMinutes: (noteId: string, minutes: number, sessionKey: string, label: string) => boolean;
  onStartDemoTutorial?: () => void;
  demoTutorialDone?: boolean;
  dismissedInviteNoticeIds?: Record<string, boolean>;
  onDismissInviteNotice?: (noteId: string) => void;
  onDismissAllInviteNotices?: (noteIds: string[]) => void;
}

export const MeetingNotesModule: React.FC<MeetingNotesModuleProps> = (props) => {
  const {
    subSection,
    onSelectSubSection,
    notes,
    rooms,
    mediaItems,
    activeNoteId,
    activeRecordingNoteId,
    quickSearchOpen: externalSearchOpen,
    onCloseQuickSearch,
  } = props;

  const [localSearchOpen, setLocalSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const quickSearchOpen = externalSearchOpen ?? localSearchOpen;
  const closeSearch = () => {
    setLocalSearchOpen(false);
    onCloseQuickSearch?.();
  };

  const activeNote = notes.find((n) => n.id === activeNoteId) || null;
  const isDetail = subSection === 'detail' && Boolean(activeNote);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && quickSearchOpen) {
        closeSearch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quickSearchOpen]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchedNotes = notes
      .filter((n) => !n.inTrash && !isBlankMeetingRecord(n))
      .filter((n) => {
        if (!q) return true;
        return (
          n.title.toLowerCase().includes(q) ||
          n.manualNotes.toLowerCase().includes(q) ||
          n.rawTranscript.some((s) => s.sourceText.toLowerCase().includes(q)) ||
          (n.entityLink?.customerName || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 6);

    const matchedRooms = rooms
      .filter((r) => !r.inTrash)
      .filter((r) => {
        if (!q) return false;
        return (
          r.name.toLowerCase().includes(q) ||
          r.utterances.some((u) => u.sourceText.toLowerCase().includes(q))
        );
      })
      .slice(0, 4);

    const matchedMedia = mediaItems
      .filter((m) => {
        if (!q) return false;
        return (
          (m.title || '').toLowerCase().includes(q) ||
          m.fileName.toLowerCase().includes(q) ||
          (m.transcriptExcerpt || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 4);

    return { matchedNotes, matchedRooms, matchedMedia };
  }, [notes, rooms, mediaItems, searchQuery]);

  return (
    <div className="flex flex-col min-h-screen bg-white">
      {isDetail && activeNote ? (
        <MeetingDetailView
          note={activeNote}
          currentUserName={props.currentUserName}
          allNotes={notes}
          customers={props.customers}
          templates={props.templates}
          mediaFolders={props.mediaFolders}
          availableMinutes={props.availableMinutes}
          audioBars={props.audioBars}
          audioLevel={props.audioLevel}
          micPermission={props.micPermission}
          systemAudioActive={props.systemAudioActive}
          audioWarning={props.audioWarning}
          interimText={props.interimText}
          isCurrentRecordingSession={activeRecordingNoteId === activeNote.id}
          floatingMode={props.floatingMode}
          showRecorderFloat={props.showRecorderFloat}
          showSubtitleFloat={props.showSubtitleFloat}
          linkedRoom={
            activeNote.linkedRoomId
              ? props.rooms.find((r) => r.id === activeNote.linkedRoomId) || null
              : null
          }
          onBack={() => {
            if (props.onExitDetail) props.onExitDetail(activeNote.id);
            else onSelectSubSection('home');
          }}
          onUpdateNote={props.onUpdateNote}
          onStartRecording={props.onStartRecording}
          onPauseRecording={props.onPauseRecording}
          onResumeRecording={props.onResumeRecording}
          onEndRecording={props.onEndRecording}
          onOpenFloating={props.onOpenFloating}
          onToggleRecorderFloat={props.onToggleRecorderFloat}
          onToggleSubtitleFloat={props.onToggleSubtitleFloat}
          onEnableCollaboration={props.onEnableCollaboration}
          onUpdateRoom={props.onUpdateRoom}
          onEndCollaboration={props.onEndCollaboration}
          onOpenFullBooth={props.onOpenFullBooth}
          onCreateCustomTemplate={props.onCreateCustomTemplate}
          onUpdateCustomTemplate={props.onUpdateCustomTemplate}
          onDeleteCustomTemplate={props.onDeleteCustomTemplate}
          onSyncCrmDraft={props.onSyncCrmDraft}
          onDeductMinutes={props.onDeductMinutes}
          onOpenInMediaAssistant={props.onOpenInMediaAssistant}
          onPopoutToGlobalAsk={(query) => {
            if (query) {
              props.onAskGlobal(query);
            } else {
              props.onSelectConversation(null);
              onSelectSubSection('ask');
            }
          }}
        />
      ) : subSection === 'library' ? (
        <div className="flex-1 bg-[#F6F8FC] min-h-screen">
          <KnowledgeLibraryView
            notes={notes}
            rooms={props.rooms}
            mediaItems={props.mediaItems}
            mediaFolders={props.mediaFolders}
            customers={props.customers}
            linkedNoteIds={props.linkedNoteIds}
            onOpenNote={props.onOpenNote}
            onUpdateNote={props.onUpdateNote}
            onDeleteNotePermanent={props.onDeleteNotePermanent}
            onOpenWorkbenchArchive={props.onOpenWorkbenchArchive}
            onOpenMediaAssistant={props.onOpenMediaAssistant}
            onOpenMediaItem={props.onOpenMediaItem}
            onOpenMediaInAiNotes={props.onOpenMediaInAiNotes}
          />
        </div>
      ) : subSection === 'ask' ? (
        <GlobalAskVamxView
          notes={notes}
          rooms={props.rooms}
          mediaItems={props.mediaItems}
          mediaFolders={props.mediaFolders}
          templates={props.templates}
          customers={props.customers}
          conversations={props.conversations}
          activeConversationId={props.activeConversationId}
          pendingInitialQuery={props.pendingGlobalQuery}
          pendingInitialScopeFolder={props.pendingGlobalScopeFolder}
          onConsumeInitialQuery={props.onConsumeGlobalQuery}
          onConsumeInitialScopeFolder={props.onConsumeGlobalScopeFolder}
          onSelectConversation={props.onSelectConversation}
          onSaveConversations={props.onSaveConversations}
          onOpenNote={props.onOpenNote}
          onOpenMediaItem={props.onOpenMediaItem}
        />
      ) : subSection === 'shared' ? (
        <div className="flex-1 bg-[#F6F8FC] min-h-screen">
          <SharedNotesView
            notes={notes}
            onOpenNote={props.onOpenNote}
            onUpdateNote={props.onUpdateNote}
            dismissedInviteNoticeIds={props.dismissedInviteNoticeIds}
            onDismissInviteNotice={props.onDismissInviteNotice}
            onDismissAllInviteNotices={props.onDismissAllInviteNotices}
          />
        </div>
      ) : (
        <MeetingHomeView
          notes={notes}
          mediaItems={props.mediaItems}
          mediaFolders={props.mediaFolders}
          activeRecordingNoteId={activeRecordingNoteId}
          calendarEvents={props.calendarEvents}
          recentConversations={props.conversations}
          availableMinutes={props.availableMinutes}
          onCreateNewNote={props.onCreateNewNote}
          onOpenNote={props.onOpenNote}
          onOpenMediaImport={props.onOpenMediaAssistant}
          onOpenMediaItem={props.onOpenMediaItem}
          onAskGlobal={props.onAskGlobal}
          onOpenConversation={(cid) => {
            props.onSelectConversation(cid);
            onSelectSubSection('ask');
          }}
          onOpenLibrary={props.onOpenMediaAssistant}
          onGeneratePrepBrief={props.onGeneratePrepBrief}
          prepLoadingId={props.prepLoadingId}
          prepError={props.prepError}
          onStartDemoTutorial={props.onStartDemoTutorial}
          demoTutorialDone={props.demoTutorialDone}
        />
      )}

      {/* Optional inline search modal fallback */}
      {quickSearchOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[2px] flex items-start justify-center pt-[12vh] px-4"
          onClick={closeSearch}
        >
          <div
            className="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 h-12 border-b border-slate-100 flex items-center gap-2.5">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索会议笔记、同传归档、音视频转录..."
                className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={closeSearch}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[55vh] overflow-y-auto p-2 space-y-3 text-xs">
              {searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    const q = searchQuery.trim();
                    closeSearch();
                    setSearchQuery('');
                    props.onAskGlobal(q);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#EEF4FF] hover:bg-blue-100/80 text-[#2563EB] flex items-center gap-2 font-medium"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  向 Ask VAMX 提问：「{searchQuery.trim()}」
                </button>
              )}

              {searchResults.matchedNotes.length > 0 && (
                <div className="space-y-0.5">
                  <div className="px-2.5 py-1 text-[11px] font-medium text-slate-400">会议笔记</div>
                  {searchResults.matchedNotes.map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        closeSearch();
                        setSearchQuery('');
                        props.onOpenNote(n.id);
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 flex items-center justify-between gap-3 text-left"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">{n.title}</div>
                          <div className="text-[11px] text-slate-400">
                            {n.dateLabel} · {SOURCE_META[n.source].label}
                          </div>
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">{n.timeLabel}</span>
                    </button>
                  ))}
                </div>
              )}

              {searchResults.matchedRooms.length > 0 && (
                <div className="space-y-0.5">
                  <div className="px-2.5 py-1 text-[11px] font-medium text-slate-400">同传会议归档</div>
                  {searchResults.matchedRooms.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        closeSearch();
                        setSearchQuery('');
                        props.onOpenWorkbenchArchive(r.id);
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 flex items-center gap-2.5 text-left"
                    >
                      <Radio className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">{r.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {r.sourceLang} → {r.targetLang}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {searchResults.matchedMedia.length > 0 && (
                <div className="space-y-0.5">
                  <div className="px-2.5 py-1 text-[11px] font-medium text-slate-400">音视频转录</div>
                  {searchResults.matchedMedia.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        closeSearch();
                        setSearchQuery('');
                        if (props.onOpenMediaItem) props.onOpenMediaItem(m.id);
                        else props.onOpenMediaAssistant();
                      }}
                      className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 flex items-center gap-2.5 text-left"
                    >
                      <FileAudio className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">{m.title || m.fileName}</div>
                        <div className="text-[11px] text-slate-400 truncate">{m.transcriptExcerpt}</div>
                      </div>
                    </button>
                  ))}
                </div>
              )}

              {searchResults.matchedNotes.length === 0 &&
                searchResults.matchedRooms.length === 0 &&
                searchResults.matchedMedia.length === 0 && (
                  <div className="py-8 text-center text-slate-400">未找到匹配的会议或文件</div>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
