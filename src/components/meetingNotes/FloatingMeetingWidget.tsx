import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  Bookmark,
  Check,
  Copy,
  Maximize2,
  Mic,
  Minimize2,
  Monitor,
  Pause,
  Pin,
  Play,
  Sparkles,
  Square,
  Subtitles,
  X,
} from 'lucide-react';
import {
  FloatingWidgetMode,
  MeetingNoteRecord,
} from '../../types/meetingNotes';
import { formatClockMMSS } from '../../utils/meetingAudioCapture';

/**
 * Granola-style top-center active recording pill shown across Home / Library / Chat / Connect
 * whenever a recording session is live or paused outside the note detail editor.
 */
export const TopActiveRecordingPill: React.FC<{
  meeting: MeetingNoteRecord;
  audioBars: number[];
  onReturn: () => void;
  onPause: () => void;
  onResume: () => void;
  onEnd: () => void;
}> = ({ meeting, audioBars, onReturn, onPause, onResume, onEnd }) => {
  const isRecording = meeting.recordingState === 'recording';
  return (
    <div className="fixed top-3.5 left-1/2 -translate-x-1/2 z-40">
      <div className="h-9 px-3 rounded-full bg-slate-900/95 backdrop-blur-md text-white shadow-xl border border-white/10 flex items-center gap-2.5 text-xs">
        <button
          type="button"
          onClick={onReturn}
          className="flex items-center gap-2 min-w-0 hover:opacity-90 transition-opacity"
          title="返回当前会议记录"
        >
          <span className="flex items-center gap-[2px] h-3.5 shrink-0">
            {audioBars.slice(0, 4).map((h, i) => (
              <span
                key={i}
                className={`w-[2.5px] rounded-full transition-all duration-75 ${
                  isRecording ? 'bg-emerald-400' : 'bg-slate-500'
                }`}
                style={{ height: `${isRecording ? Math.max(25, Math.min(100, h)) : 28}%` }}
              />
            ))}
          </span>
          <span className="font-medium truncate max-w-[160px]">{meeting.title}</span>
          <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
            {formatClockMMSS(meeting.durationSec)}
          </span>
        </button>

        <div className="h-3.5 w-[1px] bg-white/15" />

        <button
          type="button"
          onClick={isRecording ? onPause : onResume}
          title={isRecording ? '暂停录音' : '继续录音'}
          className="p-1 rounded-full hover:bg-white/10 text-slate-200 transition-colors"
        >
          {isRecording ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
        </button>
        <button
          type="button"
          onClick={onEnd}
          title="结束录音"
          className="w-5 h-5 rounded-md bg-slate-200/90 hover:bg-white text-slate-900 flex items-center justify-center transition-colors"
        >
          <Square className="w-2.5 h-2.5 fill-current" />
        </button>
      </div>
    </div>
  );
};

interface FloatingMeetingWidgetProps {
  meeting: MeetingNoteRecord | null;
  mode: FloatingWidgetMode;
  audioBars: number[];
  micPermission: 'granted' | 'denied' | 'prompt' | 'unknown';
  systemAudioActive: boolean;
  audioWarning?: string;
  interimText?: string;
  showRecorderFloat?: boolean;
  showSubtitleFloat?: boolean;
  onChangeMode: (mode: FloatingWidgetMode) => void;
  onToggleRecorderFloat?: (open: boolean) => void;
  onToggleSubtitleFloat?: (open: boolean) => void;
  onPause: () => void;
  onResume: () => void;
  onEnd: () => void;
  onMarkHighlight: () => void;
  onQuickAsk?: (query: string) => void;
  onReturnToWorkspace: () => void;
  onCloseWidget: () => void;
}

export const FloatingMeetingWidget: React.FC<FloatingMeetingWidgetProps> = ({
  meeting,
  mode,
  audioBars,
  micPermission,
  systemAudioActive,
  audioWarning,
  interimText,
  showRecorderFloat,
  showSubtitleFloat,
  onChangeMode,
  onToggleRecorderFloat,
  onToggleSubtitleFloat,
  onPause,
  onResume,
  onEnd,
  onMarkHighlight,
  onQuickAsk,
  onReturnToWorkspace,
  onCloseWidget,
}) => {
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 24, y: 360 };
    return { x: Math.max(16, window.innerWidth - 56), y: Math.max(120, window.innerHeight - 190) };
  });
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 320, h: 380 });
  const [pinned, setPinned] = useState(true);
  const [displayMode, setDisplayMode] = useState<'bilingual' | 'source' | 'target'>('source');
  const [autoScroll, setAutoScroll] = useState(true);
  const [copied, setCopied] = useState(false);

  const draggingRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const resizingRef = useRef<{ startX: number; startY: number; origW: number; origH: number } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const didDragRef = useRef(false);

  useEffect(() => {
    if (autoScroll && mode === 'transcript' && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, [meeting?.rawTranscript.length, interimText, autoScroll, mode]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (draggingRef.current) {
        const dx = e.clientX - draggingRef.current.startX;
        const dy = e.clientY - draggingRef.current.startY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
          didDragRef.current = true;
        }
        const maxX = Math.max(12, window.innerWidth - (mode === 'collapsed' ? 50 : 340));
        const maxY = Math.max(68, window.innerHeight - 80);
        setPos({
          x: Math.min(maxX, Math.max(8, draggingRef.current.origX + dx)),
          y: Math.min(maxY, Math.max(68, draggingRef.current.origY + dy)),
        });
      } else if (resizingRef.current) {
        const dx = e.clientX - resizingRef.current.startX;
        const dy = e.clientY - resizingRef.current.startY;
        setSize({
          w: Math.min(520, Math.max(270, resizingRef.current.origW - dx)),
          h: Math.min(560, Math.max(240, resizingRef.current.origH + dy)),
        });
      }
    };
    const onUp = () => {
      if (draggingRef.current) {
        if (mode === 'collapsed') {
          setPos((prev) => {
            const snapLeft = prev.x < window.innerWidth / 2;
            return {
              x: snapLeft ? 8 : Math.max(8, window.innerWidth - 52),
              y: prev.y,
            };
          });
        }
        draggingRef.current = null;
      }
      resizingRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [mode]);

  const useIndependentFlags = showRecorderFloat !== undefined || showSubtitleFloat !== undefined;
  const effectiveRecorderOpen = useIndependentFlags ? Boolean(showRecorderFloat) : mode === 'controls' || mode === 'collapsed';
  const effectiveSubtitleOpen = useIndependentFlags ? Boolean(showSubtitleFloat) : mode === 'transcript';

  if (!meeting || (!effectiveRecorderOpen && !effectiveSubtitleOpen)) return null;

  const isRecording = meeting.recordingState === 'recording';
  const isPaused = meeting.recordingState === 'paused';
  const isTranscribeOnly =
    (meeting.translationMode || (meeting.enableLiveTranslation ? 'fixed' : 'transcribe-only')) ===
    'transcribe-only';

  const closeRecorder = () => {
    if (onToggleRecorderFloat) onToggleRecorderFloat(false);
    else onCloseWidget();
  };
  const closeSubtitle = () => {
    if (onToggleSubtitleFloat) onToggleSubtitleFloat(false);
    else onCloseWidget();
  };

  const startDrag = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    didDragRef.current = false;
    draggingRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const handleCopyTranscript = () => {
    const text = meeting.rawTranscript
      .map((s) => {
        if (displayMode === 'target' && s.translatedText) return `[${s.timeLabel}] ${s.translatedText}`;
        if (displayMode === 'source') return `[${s.timeLabel}] ${s.sourceText}`;
        return `[${s.timeLabel}] ${s.sourceText}${s.translatedText ? `\n  ${s.translatedText}` : ''}`;
      })
      .join('\n');
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 36;
    setAutoScroll(nearBottom);
  };

  const zClass = pinned ? 'z-50' : 'z-30';

  // When using independent floating flags, allow rendering Recorder Assistant + Subtitle Window separately OR together
  if (useIndependentFlags) {
    const recLeft = Math.min(Math.max(12, pos.x - 280), (typeof window !== 'undefined' ? window.innerWidth : 1280) - 332);
    const recTop = Math.min(Math.max(70, pos.y - 60), (typeof window !== 'undefined' ? window.innerHeight : 720) - 190);
    return (
      <>
        {effectiveRecorderOpen && (
          <div
            onPointerDown={startDrag}
            style={{ left: `${recLeft}px`, top: `${recTop}px` }}
            className={`fixed ${zClass} w-[312px] rounded-2xl bg-slate-900/95 backdrop-blur-md text-white shadow-2xl border border-white/12 select-none overflow-hidden`}
          >
            <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between cursor-grab active:cursor-grabbing">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isRecording ? 'bg-emerald-400 animate-pulse' : isPaused ? 'bg-amber-400' : 'bg-slate-400'
                  }`}
                />
                <span className="text-xs font-semibold truncate">录音助手 · {meeting.title}</span>
              </div>
              <button
                type="button"
                onClick={closeRecorder}
                title="关闭录音悬浮助手（不中断录音）"
                className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-white/10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="text-lg font-mono font-semibold tabular-nums tracking-tight">
                    {formatClockMMSS(meeting.durationSec)}
                  </span>
                  <div className="flex items-end gap-[2px] h-5" title="音频电平">
                    {audioBars.slice(0, 7).map((h, i) => (
                      <span
                        key={i}
                        className={`w-[3px] rounded-full transition-all duration-75 ${
                          isRecording ? 'bg-emerald-400' : 'bg-slate-600'
                        }`}
                        style={{ height: `${isRecording ? Math.max(15, Math.min(100, h)) : 18}%` }}
                      />
                    ))}
                  </div>
                </div>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded inline-flex items-center gap-1 ${
                    isRecording ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  <Mic className="w-2.5 h-2.5" />
                  {isRecording ? '录音中' : isPaused ? '已暂停' : '待机'}
                </span>
              </div>

              {audioWarning && (
                <div className="text-[11px] bg-amber-500/15 border border-amber-500/30 text-amber-200 rounded-lg px-2.5 py-1.5 flex items-start gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{audioWarning}</span>
                </div>
              )}

              <div className="grid grid-cols-4 gap-1.5">
                {isRecording ? (
                  <button
                    type="button"
                    onClick={onPause}
                    className="h-9 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium flex flex-col items-center justify-center gap-0.5"
                  >
                    <Pause className="w-3.5 h-3.5 text-amber-300" />
                    <span className="text-[10px]">暂停</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onResume}
                    className="h-9 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium flex flex-col items-center justify-center gap-0.5"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span className="text-[10px]">{isPaused ? '继续' : '开始'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onMarkHighlight}
                  className="h-9 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium flex flex-col items-center justify-center gap-0.5"
                >
                  <Bookmark className="w-3.5 h-3.5 text-sky-300" />
                  <span className="text-[10px]">标记</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleSubtitleFloat?.(!effectiveSubtitleOpen)}
                  className={`h-9 rounded-lg text-xs font-medium flex flex-col items-center justify-center gap-0.5 ${
                    effectiveSubtitleOpen ? 'bg-blue-500/35 text-blue-200' : 'bg-white/10 hover:bg-white/15'
                  }`}
                >
                  <Subtitles className="w-3.5 h-3.5" />
                  <span className="text-[10px]">字幕窗</span>
                </button>
                <button
                  type="button"
                  onClick={onEnd}
                  className="h-9 rounded-lg bg-rose-500/85 hover:bg-rose-500 text-xs font-medium flex flex-col items-center justify-center gap-0.5"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span className="text-[10px]">结束</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onReturnToWorkspace}
                className="w-full h-8 rounded-lg bg-white/8 hover:bg-white/12 text-[11px] font-medium text-slate-200 transition-colors"
              >
                返回记录页面
              </button>
            </div>
          </div>
        )}

        {effectiveSubtitleOpen && (
          <div
            style={{ right: '20px', bottom: '28px', width: `${Math.max(360, size.w)}px`, height: '210px' }}
            className={`fixed ${zClass} rounded-2xl bg-slate-900/92 backdrop-blur-xl text-slate-100 shadow-2xl border border-white/12 flex flex-col overflow-hidden`}
          >
            <div className="px-3.5 py-2 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Subtitles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="text-xs font-semibold truncate">字幕浮窗</span>
                {!isTranscribeOnly && (
                  <button
                    type="button"
                    onClick={() =>
                      setDisplayMode((m) => (m === 'source' ? 'bilingual' : m === 'bilingual' ? 'target' : 'source'))
                    }
                    className="px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/15 text-[10px] font-medium text-slate-200 whitespace-nowrap"
                  >
                    {displayMode === 'bilingual' ? '双语' : displayMode === 'target' ? '译文' : '原文'}
                  </button>
                )}
              </div>
              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setPinned((p) => !p)}
                  title={pinned ? '取消置顶' : '置顶显示'}
                  className={`p-1 rounded-md hover:bg-white/10 ${pinned ? 'text-emerald-400' : 'text-slate-400'}`}
                >
                  <Pin className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={handleCopyTranscript}
                  title="复制当前字幕"
                  className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-white/10"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  onClick={closeSubtitle}
                  title="关闭字幕浮窗（不中断录音）"
                  className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-white/10"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto px-4 py-3 text-[13.5px] leading-relaxed space-y-2 projection-scroll"
            >
              {meeting.rawTranscript.length === 0 && !interimText ? (
                <div className="text-slate-400 text-xs py-8 text-center">
                  {isRecording ? '正在实时监听声音...' : '暂无实时字幕'}
                </div>
              ) : (
                meeting.rawTranscript.slice(-12).map((seg) => (
                  <div key={seg.id}>
                    {(isTranscribeOnly || displayMode === 'source' || displayMode === 'bilingual') && (
                      <p className="text-slate-100">
                        <span className="text-[10px] font-mono text-slate-400 mr-1.5">{seg.timeLabel}</span>
                        {seg.sourceText}
                      </p>
                    )}
                    {!isTranscribeOnly && (displayMode === 'target' || displayMode === 'bilingual') && seg.translatedText && (
                      <p className="text-sky-300 text-xs mt-0.5">{seg.translatedText}</p>
                    )}
                  </div>
                ))
              )}
              {interimText && <p className="text-slate-400 italic text-xs">{interimText}</p>}
            </div>
          </div>
        )}
      </>
    );
  }

  // STATE 1: Granola-signature slim vertical dark edge pill with live equalizer dots (Screenshot 1)
  if (mode === 'collapsed') {
    return (
      <div
        onPointerDown={startDrag}
        style={{ left: `${Math.min(pos.x, window.innerWidth - 52)}px`, top: `${Math.min(pos.y, window.innerHeight - 96)}px` }}
        className={`fixed ${zClass} select-none touch-none`}
      >
        <button
          type="button"
          onClick={() => {
            if (!didDragRef.current) onChangeMode('transcript');
          }}
          title="展开实时转写悬浮窗（拖动吸附边缘）"
          className="w-10 py-3 rounded-full bg-slate-900/95 backdrop-blur-md text-white shadow-2xl border border-white/15 flex flex-col items-center justify-center gap-2 hover:bg-slate-800 transition-colors cursor-grab active:cursor-grabbing"
        >
          <span className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center">
            <span className="text-[10px] font-black tracking-tighter text-white">V</span>
          </span>
          <div className="flex items-end justify-center gap-[3px] h-3.5" title="真实音频波形">
            {audioBars.slice(0, 3).map((h, i) => (
              <span
                key={i}
                className={`w-[3px] rounded-full transition-all duration-75 ${
                  audioWarning
                    ? 'bg-amber-400'
                    : isRecording
                    ? 'bg-emerald-400'
                    : isPaused
                    ? 'bg-amber-400/80'
                    : 'bg-slate-500'
                }`}
                style={{
                  height: `${isRecording ? Math.max(25, Math.min(100, h)) : 28}%`,
                }}
              />
            ))}
          </div>
          {audioWarning && <AlertTriangle className="w-3 h-3 text-amber-400" />}
        </button>
      </div>
    );
  }

  // STATE 2: Compact Quick Controls Popover
  if (mode === 'controls') {
    const ctrlLeft = Math.min(Math.max(12, pos.x - 270), window.innerWidth - 332);
    const ctrlTop = Math.min(Math.max(70, pos.y - 60), window.innerHeight - 190);
    return (
      <div
        onPointerDown={startDrag}
        style={{ left: `${ctrlLeft}px`, top: `${ctrlTop}px` }}
        className={`fixed ${zClass} w-[316px] rounded-2xl bg-slate-900/95 backdrop-blur-md text-white shadow-2xl border border-white/12 select-none overflow-hidden`}
      >
        <div className="px-3.5 py-2.5 border-b border-white/10 flex items-center justify-between cursor-grab active:cursor-grabbing">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isRecording ? 'bg-emerald-400 animate-pulse' : isPaused ? 'bg-amber-400' : 'bg-slate-400'
              }`}
            />
            <span className="text-xs font-semibold truncate">{meeting.title}</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onChangeMode('collapsed')}
              title="收起为边缘悬浮球"
              className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-white/10"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onCloseWidget}
              title="隐藏悬浮窗（不中断录音）"
              className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-white/10"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-lg font-mono font-semibold tabular-nums tracking-tight">
                {formatClockMMSS(meeting.durationSec)}
              </span>
              <div className="flex items-end gap-[2px] h-5" title="真实麦克风/系统音频电平">
                {audioBars.slice(0, 7).map((h, i) => (
                  <span
                    key={i}
                    className={`w-[3px] rounded-full transition-all duration-75 ${
                      isRecording ? 'bg-emerald-400' : 'bg-slate-600'
                    }`}
                    style={{ height: `${isRecording ? Math.max(15, Math.min(100, h)) : 18}%` }}
                  />
                ))}
              </div>
            </div>
            <div className="flex items-center gap-1.5 text-[10px]">
              <span
                className={`px-1.5 py-0.5 rounded inline-flex items-center gap-1 ${
                  micPermission === 'granted' ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-slate-300'
                }`}
              >
                <Mic className="w-2.5 h-2.5" />
                {micPermission === 'granted' ? '麦正常' : '未连麦'}
              </span>
              {systemAudioActive && (
                <span className="px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 inline-flex items-center gap-1">
                  <Monitor className="w-2.5 h-2.5" />
                  系统音
                </span>
              )}
            </div>
          </div>

          {audioWarning && (
            <div className="text-[11px] bg-amber-500/15 border border-amber-500/30 text-amber-200 rounded-lg px-2.5 py-1.5 flex items-start gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{audioWarning}</span>
            </div>
          )}

          <div className="grid grid-cols-4 gap-1.5">
            {isRecording ? (
              <button
                type="button"
                onClick={onPause}
                className="h-9 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium flex flex-col items-center justify-center gap-0.5"
              >
                <Pause className="w-3.5 h-3.5 text-amber-300" />
                <span className="text-[10px]">暂停</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onResume}
                className="h-9 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium flex flex-col items-center justify-center gap-0.5"
              >
                <Play className="w-3.5 h-3.5" />
                <span className="text-[10px]">{isPaused ? '继续' : '录音'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onMarkHighlight}
              className="h-9 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium flex flex-col items-center justify-center gap-0.5"
            >
              <Bookmark className="w-3.5 h-3.5 text-sky-300" />
              <span className="text-[10px]">标记</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('transcript')}
              className="h-9 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium flex flex-col items-center justify-center gap-0.5"
            >
              <Subtitles className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-[10px]">转写</span>
            </button>
            <button
              type="button"
              onClick={onEnd}
              className="h-9 rounded-lg bg-rose-500/85 hover:bg-rose-500 text-xs font-medium flex flex-col items-center justify-center gap-0.5"
            >
              <Square className="w-3 h-3 fill-current" />
              <span className="text-[10px]">结束</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onReturnToWorkspace}
            className="w-full h-8 rounded-lg bg-white/8 hover:bg-white/12 text-[11px] font-medium text-slate-200 transition-colors"
          >
            回到主笔记界面（关浮窗不中断录音）
          </button>
        </div>
      </div>
    );
  }

  // STATE 3: Live Transcript Popover docked beside the current dragged edge pill (no teleport!)
  const isLeftDock = typeof window !== 'undefined' && pos.x < window.innerWidth / 2;
  const maxWinW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const maxWinH = typeof window !== 'undefined' ? window.innerHeight : 720;
  const pillTop = Math.min(Math.max(68, pos.y), maxWinH - 96);
  const popTop = Math.min(Math.max(68, pillTop - size.h + 84), maxWinH - size.h - 20);
  const popSideStyle: React.CSSProperties = isLeftDock
    ? { left: '58px', top: `${popTop}px`, width: `${size.w}px`, height: `${size.h}px` }
    : { right: '58px', top: `${popTop}px`, width: `${size.w}px`, height: `${size.h}px` };
  const pillSideStyle: React.CSSProperties = isLeftDock
    ? { left: '8px', top: `${pillTop}px` }
    : { right: '8px', top: `${pillTop}px` };
  void maxWinW;
  return (
    <>
      {/* Companion edge pill right next to the popover */}
      <div
        onPointerDown={startDrag}
        style={pillSideStyle}
        className={`fixed ${zClass} select-none touch-none`}
      >
        <button
          type="button"
          onClick={() => {
            if (!didDragRef.current) onChangeMode('collapsed');
          }}
          title="收起实时转写（拖动吸附边缘）"
          className="w-10 py-3 rounded-full bg-slate-900/95 backdrop-blur-md text-white shadow-2xl border border-white/15 flex flex-col items-center justify-center gap-2 hover:bg-slate-800 transition-colors cursor-grab active:cursor-grabbing"
        >
          <span className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center">
            <span className="text-[10px] font-black tracking-tighter text-white">V</span>
          </span>
          <div className="flex items-end justify-center gap-[3px] h-3.5">
            {audioBars.slice(0, 3).map((h, i) => (
              <span
                key={i}
                className={`w-[3px] rounded-full transition-all duration-75 ${
                  isRecording ? 'bg-emerald-400' : isPaused ? 'bg-amber-400/80' : 'bg-slate-500'
                }`}
                style={{ height: `${isRecording ? Math.max(25, Math.min(100, h)) : 28}%` }}
              />
            ))}
          </div>
        </button>
      </div>

      {/* Dark translucent continuous transcript card */}
      <div
        style={popSideStyle}
        className={`fixed ${zClass} rounded-2xl bg-slate-900/92 backdrop-blur-xl text-slate-100 shadow-2xl border border-white/12 flex flex-col overflow-hidden`}
      >
        {/* Minimal header */}
        <div className="px-3.5 py-2 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={() => setDisplayMode((m) => (m === 'source' ? 'bilingual' : m === 'bilingual' ? 'target' : 'source'))}
              className="px-2 py-0.5 rounded-md bg-white/10 hover:bg-white/15 text-[10px] font-medium text-slate-200 whitespace-nowrap"
            >
              {displayMode === 'bilingual' ? '双语' : displayMode === 'target' ? '译文' : '原文'}
            </button>
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
              {formatClockMMSS(meeting.durationSec)}
            </span>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setPinned((p) => !p)}
              title={pinned ? '已置顶' : '点击置顶'}
              className={`p-1 rounded-md hover:bg-white/10 ${pinned ? 'text-emerald-400' : 'text-slate-400'}`}
            >
              <Pin className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={handleCopyTranscript}
              title="复制转写"
              className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-white/10"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
            </button>
            <button
              type="button"
              onClick={() => onChangeMode('controls')}
              title="快捷控制"
              className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-white/10"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={onCloseWidget}
              title="隐藏悬浮窗（不中断录音）"
              className="p-1 text-slate-400 hover:text-white rounded-md hover:bg-white/10"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Flowing live transcript text */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto px-4 py-3 text-[13px] leading-[1.7] text-slate-100/95 space-y-2.5 projection-scroll relative"
        >
          {meeting.rawTranscript.length === 0 && !interimText && (
            <div className="text-slate-400 text-xs py-12 text-center">
              {isRecording ? '正在实时监听会议声音...' : '暂无转写文本'}
            </div>
          )}
          {meeting.rawTranscript.map((seg) => (
            <div key={seg.id} className={seg.isHighlight ? 'pl-2 border-l-2 border-blue-400' : ''}>
              {(displayMode === 'source' || displayMode === 'bilingual') && (
                <p className="text-slate-100">
                  <span className="text-[10px] font-mono text-slate-400 mr-1.5">{seg.timeLabel}</span>
                  {seg.sourceText}
                </p>
              )}
              {(displayMode === 'target' || displayMode === 'bilingual') && seg.translatedText && (
                <p className="text-blue-200 text-xs mt-0.5">{seg.translatedText}</p>
              )}
            </div>
          ))}
          {(interimText || isRecording) && (
            <div className="flex items-center gap-1.5 text-slate-400 text-xs pt-1">
              {interimText ? (
                <span className="italic">{interimText}</span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-pulse" />
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400/70 animate-pulse delay-75" />
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400/40 animate-pulse delay-150" />
                </span>
              )}
            </div>
          )}
        </div>

        {!autoScroll && (
          <button
            type="button"
            onClick={() => {
              setAutoScroll(true);
              if (scrollContainerRef.current) {
                scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
              }
            }}
            className="absolute bottom-12 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-slate-100 text-slate-900 text-[11px] font-medium shadow-lg inline-flex items-center gap-1"
          >
            <ArrowDown className="w-3 h-3" />
            返回最新
          </button>
        )}

        {/* Slim footer bar */}
        <div className="px-3 py-2 border-t border-white/10 flex items-center justify-between gap-2 shrink-0 bg-black/20">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={isRecording ? onPause : onResume}
              className="h-7 px-2.5 rounded-md bg-white/10 hover:bg-white/15 text-[11px] inline-flex items-center gap-1"
            >
              {isRecording ? <Pause className="w-3 h-3 text-amber-300" /> : <Play className="w-3 h-3 text-emerald-400" />}
              {isRecording ? '暂停' : '继续'}
            </button>
            <button
              type="button"
              onClick={onMarkHighlight}
              className="h-7 px-2 rounded-md bg-white/10 hover:bg-white/15 text-[11px] inline-flex items-center gap-1"
            >
              <Bookmark className="w-3 h-3 text-sky-300" />
              标记
            </button>
            <button
              type="button"
              onClick={onEnd}
              className="h-7 px-2 rounded-md bg-rose-500/80 hover:bg-rose-500 text-[11px] inline-flex items-center gap-1"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
            </button>
          </div>
          <div className="flex items-center gap-1">
            {onQuickAsk && (
              <button
                type="button"
                onClick={() => onQuickAsk('请简要总结最近几分钟会议讨论的重点与待办。')}
                title="快速总结刚才讲了什么"
                className="h-7 px-2 rounded-md bg-blue-500/25 hover:bg-blue-500/35 text-blue-200 text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Sparkles className="w-3 h-3" />
                问 AI
              </button>
            )}
            <button
              type="button"
              onClick={onReturnToWorkspace}
              className="text-[11px] text-slate-300 hover:text-white font-medium whitespace-nowrap px-1.5"
            >
              主界面
            </button>
          </div>
        </div>

        {/* Top-left resize handle */}
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            resizingRef.current = {
              startX: e.clientX,
              startY: e.clientY,
              origW: size.w,
              origH: size.h,
            };
          }}
          title="拖动调整大小"
          className="absolute top-0.5 left-0.5 w-3.5 h-3.5 cursor-nwse-resize opacity-40 hover:opacity-100"
        />
      </div>
    </>
  );
};
