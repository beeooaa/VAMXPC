import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Headphones,
  Lock,
  Maximize2,
  Pause,
  PhoneIncoming,
  Play,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import {
  CaptionMode,
  InterpretationRoom,
  ListenMode,
} from '../types/vamx';
import { audioEngine } from '../utils/audioEngine';
import { QrScannerPanel } from './QrScannerPanel';

interface AudienceExperienceViewProps {
  rooms: InterpretationRoom[];
  selectedRoomId: string;
  onSelectRoom: (id: string) => void;
  onUpdateRoom: (roomId: string, updater: (prev: InterpretationRoom) => InterpretationRoom) => void;
  onRecordAudit: (
    actionType: '建房与配置' | '录制告知确认' | '入场策略变更' | '角色指派与换人' | '导出与分享' | '回收站与删除',
    roomName: string,
    detail: string
  ) => void;
  isDirectGuest?: boolean;
  isStandaloneJoin?: boolean;
  embeddedPreview?: boolean;
  requestedJoinCode?: string | null;
}

type ClientTerminal = 'pc-public' | 'app-native' | 'h5-mobile' | 'share-h5';
type EntrySimState = 'ok' | 'closed' | 'expired' | 'full' | 'ended' | 'removed' | 'captcha';

const AudioEqualizerBars: React.FC<{ active: boolean }> = ({ active }) => (
  <span className="inline-flex items-end gap-0.5 h-3.5" aria-hidden="true">
    {[0, 1, 2, 3].map((bar) => (
      <span
        key={bar}
        className={`w-[2.5px] rounded-full transition-all duration-200 ${
          active
            ? 'bg-current animate-pulse'
            : 'bg-current opacity-40 h-1.5'
        }`}
        style={
          active
            ? {
                height: bar === 1 ? '14px' : bar === 2 ? '10px' : bar === 0 ? '8px' : '12px',
                animationDelay: `${bar * 120}ms`,
              }
            : undefined
        }
      />
    ))}
  </span>
);

export const AudienceExperienceView: React.FC<AudienceExperienceViewProps> = ({
  rooms,
  selectedRoomId,
  onSelectRoom,
  onRecordAudit,
  isDirectGuest = false,
  isStandaloneJoin = false,
  embeddedPreview = false,
  requestedJoinCode = null,
}) => {
  const { t, langName, statusName } = useI18n();
  const activeRooms = rooms.filter((r) => !r.inTrash);
  const room = activeRooms.find((r) => r.id === selectedRoomId) || activeRooms[0];

  const [terminal, setTerminal] = useState<ClientTerminal>('app-native');
  const [entryMode, setEntryMode] = useState<'code' | 'qr'>('code');
  const [inviteInput, setInviteInput] = useState(room?.inviteCode || '842916');
  const [nickname, setNickname] = useState('海防仓培训学员');
  const [agreedRecordingNotice, setAgreedRecordingNotice] = useState(true);
  const [joinedRoomId, setJoinedRoomId] = useState<string | null>(room?.id || null);
  const [entrySim, setEntrySim] = useState<EntrySimState>('ok');
  const [captchaInput, setCaptchaInput] = useState('');
  const [showQaTools, setShowQaTools] = useState(false);
  const [forceFullPreview, setForceFullPreview] = useState(false);

  useEffect(() => {
    if (room?.inviteCode) {
      setInviteInput(room.inviteCode);
    }
    if (embeddedPreview && room?.id) {
      setJoinedRoomId(room.id);
    }
  }, [room?.id, room?.inviteCode, embeddedPreview]);

  const [listenMode, setListenMode] = useState<ListenMode>('interpreted');
  const [originalVolume, setOriginalVolume] = useState(35);
  const [interpretedVolume, setInterpretedVolume] = useState(90);
  const [isPlaying, setIsPlaying] = useState(false);
  const [userIntentPaused, setUserIntentPaused] = useState(false);
  const [playbackState, setPlaybackState] = useState<
    'ready' | 'playing' | 'reconnecting' | 'blocked' | 'paused'
  >('ready');
  const [outputRoute, setOutputRoute] = useState<'bt' | 'speaker'>('bt');
  const [recoveryLog, setRecoveryLog] = useState<string>(t.audience.startListeningDefault);

  const [captionMode, setCaptionMode] = useState<CaptionMode>('bilingual');
  const [captionFontSize, setCaptionFontSize] = useState<'sm' | 'md' | 'lg'>('md');
  const [showDrafts, setShowDrafts] = useState(true);
  const [largeCaptionOverlay, setLargeCaptionOverlay] = useState(false);

  const [sharePassword, setSharePassword] = useState('2026');
  const [shareUnlocked, setShareUnlocked] = useState(true);
  const [shareAutoTts, setShareAutoTts] = useState(false);

  if (!room) return null;

  const isJoined = joinedRoomId === room.id && entrySim === 'ok';
  const latestUtterance = room.utterances[room.utterances.length - 1];
  const singleScreenGuestMode =
    embeddedPreview || isStandaloneJoin || (isDirectGuest && !forceFullPreview);

  const processJoinWithCode = (rawCode: string, sourceLabel?: string): boolean => {
    const cleanCode = rawCode.trim();
    if (!agreedRecordingNotice) {
      setRecoveryLog(t.audience.recordingNotice);
      return false;
    }

    const matchedRoom = activeRooms.find((r) => r.inviteCode === cleanCode);
    const targetRoom = matchedRoom || room;
    if (matchedRoom && matchedRoom.id !== room.id) {
      onSelectRoom(matchedRoom.id);
    }

    setInviteInput(cleanCode);

    if (!targetRoom.entryOpen) {
      setEntrySim('closed');
      return false;
    }
    if (cleanCode !== targetRoom.inviteCode) {
      setEntrySim('expired');
      return false;
    }
    if (
      targetRoom.status === '已结束' ||
      targetRoom.status === '可审阅' ||
      targetRoom.status === '已发布'
    ) {
      setEntrySim('ended');
      return false;
    }
    if (entrySim === 'captcha' && captchaInput.trim().toUpperCase() !== 'VAMX') {
      return false;
    }

    setEntrySim('ok');
    setJoinedRoomId(targetRoom.id);
    const viaSuffix = sourceLabel ? ` (${sourceLabel})` : '';
    onRecordAudit(
      '录制告知确认',
      targetRoom.name,
      `${nickname} confirmed recording notice & joined${viaSuffix}.`
    );
    setRecoveryLog(
      sourceLabel
        ? `${sourceLabel} · ${cleanCode}`
        : t.audience.playingAudioLive
    );
    return true;
  };

  const handleAttemptJoin = (e: React.FormEvent) => {
    e.preventDefault();
    processJoinWithCode(inviteInput);
  };

  const handlePlayToggle = () => {
    if (playbackState === 'playing') {
      audioEngine.stopAllTones();
      setIsPlaying(false);
      setUserIntentPaused(true);
      setPlaybackState('paused');
      setRecoveryLog(t.audience.pausedAudio);
    } else {
      const sampleText =
        latestUtterance?.sourceText || '海防仓的验收改到 2026 年 12 月 4 日下午 3 点。';
      const targetText =
        latestUtterance?.confirmedTranslation ||
        latestUtterance?.draftTranslation ||
        'Việc nghiệm thu kho Hải Phòng được dời sang 3 giờ chiều ngày 4 tháng 12 năm 2026.';

      audioEngine.playDualTrackSample(
        listenMode,
        originalVolume,
        interpretedVolume,
        sampleText,
        targetText,
        room.targetLang
      );
      setIsPlaying(true);
      setUserIntentPaused(false);
      setPlaybackState('playing');
      setRecoveryLog(
        `${t.audience.playingAudioLive} · ${
          listenMode === 'interpreted'
            ? t.audience.modeInterpreted
            : listenMode === 'original'
            ? t.audience.modeOriginal
            : t.audience.modeMixed
        }`
      );
    }
  };

  const handleModeSwitch = (mode: ListenMode) => {
    setListenMode(mode);
    if (userIntentPaused) {
      setRecoveryLog(`${t.audience.pausedAudio}`);
      return;
    }
    if (isPlaying) {
      const sampleText = latestUtterance?.sourceText || '海防仓的验收改到 2026 年 12 月 4 日下午 3 点。';
      const targetText =
        latestUtterance?.confirmedTranslation ||
        'Việc nghiệm thu kho Hải Phòng được dời sang 3 giờ chiều ngày 4 tháng 12 năm 2026.';
      audioEngine.playDualTrackSample(
        mode,
        originalVolume,
        interpretedVolume,
        sampleText,
        targetText,
        room.targetLang
      );
      setRecoveryLog(
        `${t.audience.playingAudioLive} · ${
          mode === 'interpreted'
            ? t.audience.modeInterpreted
            : mode === 'original'
            ? t.audience.modeOriginal
            : t.audience.modeMixed
        }`
      );
    }
  };

  const simulateInterrupt = (kind: 'network' | 'lockscreen' | 'call' | 'autoplay-blocked') => {
    audioEngine.stopAllTones();
    setIsPlaying(false);

    if (kind === 'autoplay-blocked') {
      setPlaybackState('blocked');
      setRecoveryLog(t.audience.clickResume);
      return;
    }

    setPlaybackState('reconnecting');
    const desc =
      kind === 'network'
        ? t.audience.btnWifi5g
        : kind === 'lockscreen'
        ? t.audience.btnLockscreen
        : t.audience.btnCall;
    setRecoveryLog(`${t.audience.reconnectingAudio} (${desc})`);

    setTimeout(() => {
      if (userIntentPaused) {
        setPlaybackState('paused');
        setRecoveryLog(`${desc} · ${t.audience.pausedAudio}`);
      } else {
        setPlaybackState('playing');
        setIsPlaying(true);
        audioEngine.playTestTone('interpreter', 0.2);
        setRecoveryLog(`${desc} · ${t.audience.playingAudioLive} (1.8s)`);
      }
    }, 900);
  };

  const entryErrorBanner = () => {
    if (isStandaloneJoin && requestedJoinCode && requestedJoinCode !== room.inviteCode) {
      return { title: t.audience.simStates.expired, desc: `Code: ${requestedJoinCode}` };
    }
    if (
      isStandaloneJoin &&
      (room.status === '已结束' || room.status === '可审阅' || room.status === '已发布')
    ) {
      return { title: statusName('已结束'), desc: t.archive.deniedGuestDesc };
    }
    if ((!embeddedPreview && !room.entryOpen) || entrySim === 'closed') {
      return { title: t.audience.simStates.closed, desc: room.inviteCode };
    }
    if (entrySim === 'expired') {
      return { title: t.audience.simStates.expired, desc: `Code: ${room.inviteCode}` };
    }
    if (entrySim === 'full') {
      return { title: t.audience.simStates.full, desc: '30/30' };
    }
    if (entrySim === 'ended') {
      return { title: statusName('已结束'), desc: t.archive.deniedGuestDesc };
    }
    if (entrySim === 'removed') {
      return { title: t.audience.simStates.removed, desc: t.audience.captionsDisabledDesc };
    }
    return null;
  };

  const errInfo = entryErrorBanner();

  const renderListenerPlayerCard = () => (
    <div
      className={`bg-white rounded-xl border border-slate-200/90 overflow-hidden ${
        singleScreenGuestMode || terminal === 'app-native' || terminal === 'h5-mobile'
          ? 'max-w-[460px] w-full mx-auto'
          : 'w-full'
      }`}
    >
      {/* Player Header */}
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-slate-900 truncate">{room.name}</div>
          <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-1.5">
            <span>
              {langName(room.sourceLang)} → {langName(room.targetLang)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{statusName(room.status)}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            const next = outputRoute === 'bt' ? 'speaker' : 'bt';
            setOutputRoute(next);
            setRecoveryLog(next === 'bt' ? t.audience.routeBt : t.audience.routeSpeaker);
          }}
          className="h-8 px-2.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 rounded-lg inline-flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <Wifi className="w-3.5 h-3.5 text-emerald-600" />
          <span>{outputRoute === 'bt' ? t.audience.routeBt : t.audience.routeSpeaker}</span>
        </button>
      </div>

      {errInfo ? (
        <div className="p-10 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" />
          <h3 className="text-base font-semibold text-slate-900">{errInfo.title}</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
            {errInfo.desc}
          </p>
          <button
            type="button"
            onClick={() => setEntrySim('ok')}
            className="h-9 px-4 text-xs font-medium bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50"
          >
            {t.audience.retryJoin}
          </button>
        </div>
      ) : !isJoined ? (
        <div className="p-6 space-y-4">
          {singleScreenGuestMode ? (
            <>
              <div className="text-xs font-medium text-slate-500">
                {t.audience.directGuestTitle}
              </div>
              <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreedRecordingNotice}
                  onChange={(e) => setAgreedRecordingNotice(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600"
                />
                <span className="leading-relaxed">{t.audience.recordingNotice}</span>
              </label>
              <button
                type="button"
                disabled={!agreedRecordingNotice}
                onClick={() => {
                  if (processJoinWithCode(room.inviteCode)) {
                    handlePlayToggle();
                  }
                }}
                className="w-full h-11 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors"
              >
                {t.audience.confirmAndListen}
              </button>
            </>
          ) : (
            <div className="py-4 text-center">
              <p className="text-sm text-slate-500">{t.audience.pleaseJoinFirst}</p>
            </div>
          )}
        </div>
      ) : (
        <div className="p-5 space-y-6">
          {room.status === '暂停' && (
            <div className="px-3.5 py-2.5 rounded-lg bg-amber-50 text-xs text-amber-900">
              {t.audience.hostPausedBanner}
            </div>
          )}

          {/* Audio Track Player Controls with Equalizer Micro-Feedback */}
          <div className="space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handlePlayToggle}
                className={`flex-1 h-11 px-5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2.5 transition-colors ${
                  playbackState === 'playing'
                    ? 'bg-slate-900 text-white hover:bg-slate-800'
                    : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                }`}
              >
                {playbackState === 'playing' ? (
                  <>
                    <Pause className="w-4 h-4" />
                    <span>{t.audience.activePause}</span>
                    <AudioEqualizerBars active />
                  </>
                ) : playbackState === 'blocked' ? (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>{t.audience.clickResume}</span>
                  </>
                ) : playbackState === 'reconnecting' ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>{t.audience.reconnectingAudio}</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    <span>{t.audience.startListeningDefault}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = outputRoute === 'bt' ? 'speaker' : 'bt';
                  setOutputRoute(next);
                  setRecoveryLog(next === 'bt' ? t.audience.routeBt : t.audience.routeSpeaker);
                }}
                title={outputRoute === 'bt' ? t.audience.routeBt : t.audience.routeSpeaker}
                className="h-11 px-3.5 text-xs font-medium bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-lg inline-flex items-center gap-1.5 shrink-0"
              >
                <Headphones className="w-4 h-4" />
              </button>
            </div>

            {/* Crisp Inline Playback State Strip */}
            <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
              <span className="inline-flex items-center gap-1.5">
                <AudioEqualizerBars active={playbackState === 'playing'} />
                <span>{recoveryLog}</span>
              </span>
              <span className="text-slate-400">
                {outputRoute === 'bt' ? t.audience.routeBt : t.audience.routeSpeaker}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100/80 rounded-lg">
              {[
                { id: 'interpreted', label: `${t.audience.modeInterpreted} (${room.targetLang})` },
                { id: 'original', label: `${t.audience.modeOriginal} (${room.sourceLang})` },
                { id: 'mixed', label: t.audience.modeMixed },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleModeSwitch(m.id as ListenMode)}
                  className={`h-8 text-xs font-medium rounded-md transition-colors truncate px-1.5 ${
                    listenMode === m.id
                      ? 'bg-white text-[#2563EB] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {listenMode === 'mixed' && (
              <div className="grid grid-cols-2 gap-4 pt-1">
                <div>
                  <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                    <span>{t.audience.origVol}</span>
                    <span className="font-mono">{originalVolume}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={originalVolume}
                    onChange={(e) => setOriginalVolume(Number(e.target.value))}
                    className="w-full accent-[#2563EB]"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                    <span>{t.audience.interpVol}</span>
                    <span className="font-mono">{interpretedVolume}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={interpretedVolume}
                    onChange={(e) => setInterpretedVolume(Number(e.target.value))}
                    className="w-full accent-[#2563EB]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Clean Live Captions Stream */}
          <div className="pt-5 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                <span>{t.audience.audienceCaptionsTitle}</span>
              </div>

              {room.audienceCaptionsEnabled && (
                <div className="flex items-center gap-1.5">
                  <select
                    value={captionMode}
                    onChange={(e) => setCaptionMode(e.target.value as CaptionMode)}
                    className="h-7 px-2 text-[11px] bg-slate-50 border border-slate-200/80 rounded-md"
                  >
                    <option value="bilingual">{t.audience.captionModeBilingual}</option>
                    <option value="target">{t.audience.captionModeTarget}</option>
                    <option value="source">{t.audience.captionModeSource}</option>
                  </select>
                  <select
                    value={captionFontSize}
                    onChange={(e) => setCaptionFontSize(e.target.value as 'sm' | 'md' | 'lg')}
                    className="h-7 px-2 text-[11px] bg-slate-50 border border-slate-200/80 rounded-md"
                  >
                    <option value="sm">{t.audience.fontSm}</option>
                    <option value="md">{t.audience.fontMd}</option>
                    <option value="lg">{t.audience.fontLg}</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setLargeCaptionOverlay(true)}
                    className="h-7 px-2 text-[11px] bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-md inline-flex items-center gap-1 text-slate-700"
                  >
                    <Maximize2 className="w-3 h-3" />
                    {t.audience.largeCaptionsBtn}
                  </button>
                </div>
              )}
            </div>

            {!room.audienceCaptionsEnabled ? (
              <div className="py-8 text-center space-y-1">
                <p className="text-xs font-medium text-slate-600">
                  {t.audience.captionsDisabledTitle}
                </p>
                <p className="text-[11px] text-slate-400">
                  {t.audience.captionsAuthOff}
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer hover:text-slate-600">
                    <input
                      type="checkbox"
                      checked={showDrafts}
                      onChange={(e) => setShowDrafts(e.target.checked)}
                      className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600"
                    />
                    <span>{t.audience.showDrafts}</span>
                  </label>
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <CheckCircle2 className="w-3 h-3" /> {t.audience.subscribedLatest}
                  </span>
                </div>

                <div className="divide-y divide-slate-100 max-h-[280px] overflow-y-auto pr-1">
                  {room.utterances
                    .filter((u) => showDrafts || u.status === 'confirmed')
                    .map((u) => (
                      <div key={u.id} className="py-3 space-y-1">
                        <div className="text-[11px] font-mono text-slate-400">
                          {u.timeLabel} ·{' '}
                          {u.status === 'confirmed'
                            ? t.audience.confirmedCaption
                            : t.audience.draftCaption}
                        </div>
                        {(captionMode === 'bilingual' || captionMode === 'source') && (
                          <p
                            className={`text-slate-500 ${
                              captionFontSize === 'lg'
                                ? 'text-base'
                                : captionFontSize === 'sm'
                                ? 'text-xs'
                                : 'text-sm'
                            }`}
                          >
                            {u.sourceText}
                          </p>
                        )}
                        {(captionMode === 'bilingual' || captionMode === 'target') && (
                          <p
                            className={`font-medium text-slate-900 ${
                              captionFontSize === 'lg'
                                ? 'text-lg'
                                : captionFontSize === 'sm'
                                ? 'text-xs'
                                : 'text-sm'
                            }`}
                          >
                            {u.confirmedTranslation || u.draftTranslation}
                          </p>
                        )}
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );

  // Single-Screen Direct Scan/Guest Listener Layout
  if (singleScreenGuestMode) {
    return (
      <div className={embeddedPreview ? 'w-full' : 'max-w-[520px] mx-auto px-4 py-8 space-y-4'}>
        {!embeddedPreview && (
          <div className="flex items-center justify-between text-xs text-slate-500 px-1">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-5 h-5 rounded-md bg-[#2563EB] inline-flex items-center justify-center text-white shrink-0">
                <Headphones className="w-3 h-3" />
              </span>
              <span className="truncate font-medium text-slate-600">
                {isStandaloneJoin ? t.audience.standaloneBrand : t.audience.directGuestTitle}
              </span>
            </div>
            {!isStandaloneJoin && (
              <button
                type="button"
                onClick={() => setForceFullPreview(true)}
                className="text-[#2563EB] hover:underline font-medium shrink-0"
              >
                {t.audience.showFullPreview}
              </button>
            )}
          </div>
        )}
        {renderListenerPlayerCard()}

        {largeCaptionOverlay && room.audienceCaptionsEnabled && (
          <div className="fixed inset-0 z-50 bg-slate-950 text-white p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>
                {t.audience.largeCaptionHeader} · {room.name}（{langName(room.sourceLang)} →{' '}
                {langName(room.targetLang)}）
              </span>
              <button
                type="button"
                onClick={() => setLargeCaptionOverlay(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 text-white hover:bg-slate-700"
              >
                {t.audience.exitLargeCaption}
              </button>
            </div>

            <div className="max-w-4xl mx-auto space-y-6">
              {room.utterances.slice(-2).map((u) => (
                <div key={u.id} className="space-y-2">
                  <p className="text-lg text-slate-300">{u.sourceText}</p>
                  <p className="text-3xl sm:text-4xl font-semibold leading-snug text-white">
                    {u.confirmedTranslation || u.draftTranslation}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Volume2 className="w-4 h-4" />
                {t.audience.listenModeLabel}:{' '}
                {listenMode === 'interpreted'
                  ? t.audience.modeInterpreted
                  : listenMode === 'original'
                  ? t.audience.modeOriginal
                  : t.audience.modeMixed}
              </span>
              <span>{t.audience.largeCaptionFooterRule}</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-7 space-y-6">
      {/* Clean Page Header + Terminal Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">{t.audience.title}</h1>
            {isDirectGuest && (
              <button
                type="button"
                onClick={() => setForceFullPreview(false)}
                className="text-xs font-medium text-[#2563EB] hover:underline"
              >
                {t.audience.backToSimplePlayer}
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-1">{t.audience.noAppBannerTitle}</p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-white border border-slate-200/90 rounded-lg self-start flex-wrap">
          {[
            { id: 'app-native', label: t.audience.tabApp },
            { id: 'h5-mobile', label: t.audience.tabH5 },
            { id: 'pc-public', label: t.audience.tabPc },
            { id: 'share-h5', label: t.audience.tabShareH5 },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTerminal(tab.id as ClientTerminal)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                terminal === tab.id
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main 2-Column Split: Clean Join Form on Left, Live Listener Player on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-4">
          <section className="bg-white rounded-xl border border-slate-200/90 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">{t.audience.joinGateTitle}</h2>
              <select
                value={room.id}
                onChange={(e) => {
                  const target = activeRooms.find((r) => r.id === e.target.value);
                  onSelectRoom(e.target.value);
                  if (target) setInviteInput(target.inviteCode);
                }}
                className="h-8 px-2.5 max-w-[180px] text-xs bg-slate-50 border border-slate-200/80 rounded-lg"
              >
                {activeRooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100/80 rounded-lg">
              <button
                type="button"
                onClick={() => setEntryMode('code')}
                className={`h-8 px-2.5 text-xs font-medium rounded-md transition-colors ${
                  entryMode === 'code'
                    ? 'bg-white text-[#2563EB] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.audience.entryModeCode}
              </button>
              <button
                type="button"
                onClick={() => setEntryMode('qr')}
                className={`h-8 px-2.5 text-xs font-medium rounded-md transition-colors inline-flex items-center justify-center gap-1.5 ${
                  entryMode === 'qr'
                    ? 'bg-white text-[#2563EB] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <QrCode className="w-3.5 h-3.5" />
                {t.audience.entryModeQr}
              </button>
            </div>

            {entryMode === 'code' ? (
              <form onSubmit={handleAttemptJoin} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">{t.audience.codeLabel}</label>
                    <input
                      type="text"
                      value={inviteInput}
                      onChange={(e) => setInviteInput(e.target.value)}
                      className="w-full h-9 px-3 font-mono text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 mb-1">
                      {t.audience.nicknameLabel}
                    </label>
                    <input
                      type="text"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                {entrySim === 'captcha' && (
                  <div>
                    <label className="block text-xs text-amber-700 mb-1">
                      {t.audience.captchaLabel}
                    </label>
                    <input
                      type="text"
                      value={captchaInput}
                      onChange={(e) => setCaptchaInput(e.target.value)}
                      placeholder={t.audience.captchaPlaceholder}
                      className="w-full h-9 px-3 font-mono text-sm border border-amber-300 rounded-lg"
                    />
                  </div>
                )}

                <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreedRecordingNotice}
                    onChange={(e) => setAgreedRecordingNotice(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600"
                  />
                  <span className="leading-relaxed">{t.audience.recordingNotice}</span>
                </label>

                <button
                  type="submit"
                  className="w-full h-10 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors"
                >
                  {t.audience.joinButton}
                </button>
              </form>
            ) : (
              <div className="space-y-3.5">
                <div>
                  <label className="block text-xs text-slate-500 mb-1">
                    {t.audience.nicknameLabel}
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>

                <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreedRecordingNotice}
                    onChange={(e) => setAgreedRecordingNotice(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600"
                  />
                  <span className="leading-relaxed">{t.audience.recordingNotice}</span>
                </label>

                <QrScannerPanel
                  roomName={room.name}
                  roomId={room.id}
                  inviteCode={room.inviteCode}
                  onDecodedCode={(code, sourceLabel) => processJoinWithCode(code, sourceLabel)}
                />
              </div>
            )}
          </section>

          {/* Collapsible Edge-Case & Network Simulation Drawer */}
          <section className="bg-white rounded-xl border border-slate-200/80 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowQaTools((v) => !v)}
              className="w-full px-5 py-3.5 flex items-center justify-between text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-50/60 transition-colors"
            >
              <span>{t.audience.qaSimPanelTitle}</span>
              <ChevronDown
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  showQaTools ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showQaTools && (
              <div className="px-5 pb-5 pt-2 border-t border-slate-100 space-y-5">
                <div className="space-y-2">
                  <div className="text-[11px] font-medium text-slate-500">
                    {t.audience.edgeTesterTitle}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['ok', 'closed', 'expired', 'full', 'captcha', 'removed'] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setEntrySim(s)}
                        className={`px-2.5 py-1 text-[11px] rounded-md border transition-colors ${
                          entrySim === s
                            ? 'bg-[#EEF4FF] border-blue-200 text-[#2563EB] font-medium'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {t.audience.simStates[s]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5 pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-medium text-slate-500">
                      {t.audience.interruptTitle}
                    </span>
                    <span className="text-[11px] text-slate-400">{t.audience.interruptTarget}</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => simulateInterrupt('network')}
                      className="h-8 px-2.5 text-xs font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-lg inline-flex items-center justify-center gap-1.5 text-slate-700"
                    >
                      <WifiOff className="w-3.5 h-3.5" />
                      {t.audience.btnWifi5g}
                    </button>
                    <button
                      type="button"
                      onClick={() => simulateInterrupt('lockscreen')}
                      className="h-8 px-2.5 text-xs font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-lg inline-flex items-center justify-center gap-1.5 text-slate-700"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      {t.audience.btnLockscreen}
                    </button>
                    <button
                      type="button"
                      onClick={() => simulateInterrupt('call')}
                      className="h-8 px-2.5 text-xs font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-lg inline-flex items-center justify-center gap-1.5 text-slate-700"
                    >
                      <PhoneIncoming className="w-3.5 h-3.5" />
                      {t.audience.btnCall}
                    </button>
                    <button
                      type="button"
                      onClick={() => simulateInterrupt('autoplay-blocked')}
                      className="h-8 px-2.5 text-xs font-medium bg-slate-50 hover:bg-slate-100 border border-slate-200/80 rounded-lg inline-flex items-center justify-center gap-1.5 text-slate-700"
                    >
                      <AlertCircle className="w-3.5 h-3.5" />
                      {t.audience.btnAutoplay}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Clean Listener Experience */}
        <div className="lg:col-span-7">
          {terminal === 'share-h5' ? (
            <div className="bg-white rounded-xl border border-slate-200/90 p-6 space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <div className="text-xs text-slate-400">{t.audience.shareH5Kicker}</div>
                  <h3 className="text-base font-bold text-slate-900 mt-0.5">
                    {room.name} · {t.audience.shareH5TitleSuffix}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {t.audience.shareH5SourceNote}
                    <span className="font-mono text-slate-700">{room.shareShortCode}</span>
                  </p>
                </div>
                <span className="text-xs text-slate-500 shrink-0">{t.audience.shareH5Mp3}</span>
              </div>

              {!shareUnlocked ? (
                <div className="py-8 max-w-xs mx-auto space-y-3 text-center">
                  <Lock className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="text-xs text-slate-600">{t.audience.shareH5PwdPrompt}</p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={sharePassword}
                      onChange={(e) => setSharePassword(e.target.value)}
                      className="flex-1 h-9 px-3 text-sm font-mono border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => setShareUnlocked(true)}
                      className="h-9 px-4 text-xs font-semibold bg-[#2563EB] text-white rounded-lg"
                    >
                      {t.audience.unlock}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-slate-100">
                    <div className="text-xs text-slate-600">
                      {t.audience.shareH5AuthorizedLang}: {langName(room.targetLang)} ·{' '}
                      {t.audience.shareH5AutoRead}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const next = !shareAutoTts;
                          setShareAutoTts(next);
                          if (next && latestUtterance) {
                            audioEngine.speakUtterance(
                              latestUtterance.confirmedTranslation || latestUtterance.draftTranslation,
                              room.targetLang,
                              0.85
                            );
                          } else {
                            audioEngine.stopAllTones();
                          }
                        }}
                        className={`h-8 px-3 text-xs font-medium rounded-lg ${
                          shareAutoTts
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-white border border-slate-200 text-slate-700'
                        }`}
                      >
                        {shareAutoTts ? t.audience.stopTts : t.audience.startTts}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShareUnlocked(false)}
                        className="h-8 px-2.5 text-xs text-slate-500 hover:text-slate-900"
                      >
                        {t.audience.lockPwd}
                      </button>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {room.utterances.map((u) => (
                      <div key={u.id} className="py-3.5 space-y-1">
                        <div className="text-[11px] font-mono text-slate-400">{u.timeLabel}</div>
                        <div className="text-sm font-medium text-slate-900">
                          {u.confirmedTranslation || u.draftTranslation}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            renderListenerPlayerCard()
          )}

          {largeCaptionOverlay && room.audienceCaptionsEnabled && (
            <div className="fixed inset-0 z-50 bg-slate-950 text-white p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  {t.audience.largeCaptionHeader} · {room.name}（{langName(room.sourceLang)} →{' '}
                  {langName(room.targetLang)}）
                </span>
                <button
                  type="button"
                  onClick={() => setLargeCaptionOverlay(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-white hover:bg-slate-700"
                >
                  {t.audience.exitLargeCaption}
                </button>
              </div>

              <div className="max-w-4xl mx-auto space-y-6">
                {room.utterances.slice(-2).map((u) => (
                  <div key={u.id} className="space-y-2">
                    <p className="text-lg text-slate-300">{u.sourceText}</p>
                    <p className="text-3xl sm:text-4xl font-semibold leading-snug text-white">
                      {u.confirmedTranslation || u.draftTranslation}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between text-xs text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4" />
                  {t.audience.listenModeLabel}:{' '}
                  {listenMode === 'interpreted'
                    ? t.audience.modeInterpreted
                    : listenMode === 'original'
                    ? t.audience.modeOriginal
                    : t.audience.modeMixed}
                </span>
                <span>{t.audience.largeCaptionFooterRule}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
