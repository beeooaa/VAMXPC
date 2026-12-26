import { MeetingNoteRecord } from '../types/meetingNotes';
import { InterpretationRoom } from '../types/vamx';

// Frontend preview: organize only the user's supplied content; no inferred decisions or services.
export function prepareRecordMinutes(note: MeetingNoteRecord) {
  const entries = note.rawTranscript.filter(s => s.sourceText.trim());
  if (!entries.length && !note.manualNotes.trim()) throw new Error('empty');
  const summary = note.manualNotes.trim() || entries.slice(0, 3).map(s => s.sourceText).join('\n');
  return { contentMarkdown: `# ${note.title}\n\n## 笔记\n${note.manualNotes || '暂无人工笔记'}\n\n## 发言记录\n${entries.map(s=>`- [${s.timeLabel}] ${s.speaker}：${s.sourceText}`).join('\n') || '暂无转写'}\n\n## 重点\n${note.highlights.map(h=>`- ${h.note || h.quote}`).join('\n') || '暂无标记'}`,
    summary, actionItems: note.actionItems, topics: [], keyConclusions: [], confirmedDecisions: [], pendingQuestions: [], risks: [],
    mindMap: { id: 'root', label: note.title, children: entries.slice(0, 8).map(s=>({id:s.id,label:s.sourceText})) },
  };
}

// Non-destructive compatibility: preserve identifiers, content and unknown legacy fields.
export function normalizeRecord(value: Partial<MeetingNoteRecord>): MeetingNoteRecord {
  const n = value as MeetingNoteRecord;
  return { ...n, title: n.title || '未命名记录', createdAt: n.createdAt || '',
    updatedAt: n.updatedAt || 0, dateLabel: n.dateLabel || n.createdAt || '', timeLabel: n.timeLabel || '',
    source: n.id?.startsWith('rt-record-') ? 'realtime-translation' : n.source || 'pc-meeting', sourceLang: n.sourceLang || 'auto', targetLang: n.targetLang || 'en',
    audioSourceMode: n.audioSourceMode || 'mic+system', micDeviceName: n.micDeviceName || '默认设备',
    recordingState: n.recordingState || 'ended', folderId: n.folderId || 'folder-meeting',
    durationSec: n.durationSec || 0, billedMinutes: n.billedMinutes || 0,
    enableLiveTranslation: !!n.enableLiveTranslation, starred: !!n.starred, inTrash: !!n.inTrash,
    manualNotes: n.manualNotes || '', rawTranscript: Array.isArray(n.rawTranscript) ? n.rawTranscript : [],
    actionItems: Array.isArray(n.actionItems) ? n.actionItems : [], generatedVersions: Array.isArray(n.generatedVersions) ? n.generatedVersions : [],
    tags: Array.isArray(n.tags) ? n.tags : [], highlights: Array.isArray(n.highlights) ? n.highlights : [],
    askHistory: Array.isArray(n.askHistory) ? n.askHistory : [], sharedMembers: Array.isArray(n.sharedMembers) ? n.sharedMembers : [],
  };
}

export function recordFromRoom(room: InterpretationRoom): MeetingNoteRecord {
  return normalizeRecord({id: `room-record-${room.id}`, linkedRoomId: room.id, title: room.name,
    createdAt: room.createdAt, updatedAt: room.updatedAt || 0, source: 'interpretation-archive',
    sourceLang: room.sourceLang, targetLang: room.targetLang, enableLiveTranslation: room.aiEnabled,
    recordingState: ['直播中', '暂停'].includes(room.status) ? 'idle' : 'ended',
    durationSec: room.tracks?.original?.durationSec || 0, inTrash: room.inTrash, sharedWithMe: room.sharedWithMe,
    manualNotes: room.notes || '', saveRecording: !!room.recordingEnabled,
    rawTranscript: (room.utterances || []).map((u) => ({id: u.id, speaker: '发言人', timeLabel: u.timeLabel, timestampSec: u.timestampSec,
      lang: u.detectedSourceLang || room.sourceLang, sourceText: u.sourceText, translatedText: u.status === 'failed' ? undefined : u.confirmedTranslation || u.draftTranslation, translations:u.translationsByLang})),
    generatedVersions: room.minutes ? [{ id: `minutes-${room.id}`, templateId: 'tpl-general', templateName: '会议纪要',
      createdAt: room.endedAt || room.createdAt, kind: 'minutes', summary: room.minutes.summary,
      contentMarkdown: room.minutes.summary }] : [],
  });
}

export function createRecordRoom(note: MeetingNoteRecord): InterpretationRoom {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  return { id: `room-${note.id}`, name: note.title, orgId: 'org-a', creatorName: '主持人',
    sourceLang: note.sourceLang as InterpretationRoom['sourceLang'], targetLang: note.targetLang as InterpretationRoom['targetLang'],
    status: note.recordingState === 'recording' ? '直播中' : '待开始', inviteCode: code, shareShortCode: code, entryOpen: true, audienceCaptionsEnabled: true,
    aiEnabled: note.enableLiveTranslation, aiFaultSimulated: false, speechLineId: 'default', speechLineName: '默认线路',
    glossaryHints: [], notes: '', maxSeats: 30, activeAudienceCount: 0, createdAt: note.createdAt,
    inTrash: false, recordingNoticeRequired: true, recordingEnabled: note.saveRecording !== false,
    accessPolicy: '公开邀请', activeSpeakerId: 'host', activeInterpreterId: '', humanInterpretationEnabled: false,
    subtitleLanguages: note.enableLiveTranslation ? note.targetLanguages || [note.targetLang] : [note.sourceLang],
    supportedSpeakerLanguages: note.inputLanguages || [note.sourceLang], speakerRequests: [],
    members: [{id: 'host', name: '我（主持人）', role: '主持人', orgId: 'org-a', online: true, micReady: false, network: 'Wi-Fi', device: 'PC'}],
    preflight: [], utterances: [], tracks: {
      original: {trackType: 'original', lang: note.sourceLang as InterpretationRoom['sourceLang'], label: '原声', durationSec: 0, segments: []},
      interpreted: {trackType: 'interpreted', lang: note.targetLang as InterpretationRoom['targetLang'], label: '译音', durationSec: 0, segments: []},
    }, updatedAt: Date.now() };
}
