import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUpRight,
  Bookmark,
  Check,
  Copy,
  GripHorizontal,
  Mic,
  Minimize2,
  Monitor,
  Pause,
  Pin,
  Play,
  Square,
  Subtitles,
  X,
} from 'lucide-react';
import {
  FloatingWidgetMode,
  MeetingNoteRecord,
} from '../../types/meetingNotes';
import {
  detectDesktopRuntime,
  formatClockMMSS,
} from '../../utils/meetingAudioCapture';

/**
 * Top-center active recording status bar shown automatically whenever the user
 * leaves the currently recording / paused note detail page.
 * Styled in frosted light glass to match VAMX's calm editorial design language.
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
    <div className="fixed top-3.5 left-1/2 z-40 max-w-[calc(100vw-2rem)] vamx-pill-down">
      <div className="h-10 pl-3.5 pr-1.5 rounded-full bg-white/95 backdrop-blur-xl text-slate-900 border border-slate-200/90 shadow-[0_12px_36px_rgba(15,23,42,0.11),0_2px_8px_rgba(15,23,42,0.04)] flex items-center gap-2.5 text-xs">
        <button
          type="button"
          onClick={onReturn}
          className="flex items-center gap-2.5 min-w-0 hover:opacity-80 transition-opacity"
          title="返回当前记录"
        >
          <span className="flex items-center gap-[2.5px] h-3.5 shrink-0">
            {audioBars.slice(0, 4).map((h, i) => (
              <span
                key={i}
                className={`w-[2.5px] rounded-full transition-all duration-100 ${
                  isRecording ? 'bg-emerald-500 vamx-wave-bar' : 'bg-amber-400'
                }`}
                style={{
                  height: `${isRecording ? Math.max(40, Math.min(100, h)) : 32}%`,
                  animationDelay: isRecording ? `${i * 0.14}s` : undefined,
                }}
              />
            ))}
          </span>
          <span className="font-semibold text-slate-900 truncate max-w-[140px] sm:max-w-[210px]">
            {meeting.title}
          </span>
          <span className="text-[11.5px] font-mono font-medium text-slate-500 tabular-nums shrink-0">
            {formatClockMMSS(meeting.durationSec)}
          </span>
          {!isRecording && (
            <span className="text-[10.5px] font-medium text-amber-600 shrink-0 hidden sm:inline">
              已暂停
            </span>
          )}
        </button>

        <div className="h-4 w-px bg-slate-200/90 shrink-0" />

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={isRecording ? onPause : onResume}
            title={isRecording ? '暂停录音' : '继续录音'}
            className={`h-7 px-2.5 rounded-full inline-flex items-center gap-1 font-medium transition-colors shrink-0 ${
              isRecording
                ? 'text-slate-700 hover:bg-slate-100'
                : 'bg-[#EEF4FF] text-[#2563EB] hover:bg-blue-100'
            }`}
          >
            {isRecording ? (
              <Pause className="w-3 h-3 text-slate-600" />
            ) : (
              <Play className="w-3 h-3 fill-current" />
            )}
            <span className="text-[11px] hidden sm:inline">
              {isRecording ? '暂停' : '继续'}
            </span>
          </button>

          <button
            type="button"
            onClick={onEnd}
            title="结束录音"
            className="h-7 px-2.5 rounded-full bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200/70 inline-flex items-center gap-1 font-medium transition-colors shrink-0"
          >
            <Square className="w-2.5 h-2.5 fill-current" />
            <span className="text-[11px] hidden sm:inline">结束</span>
          </button>

          <button
            type="button"
            onClick={onReturn}
            className="h-7 px-3 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors shadow-xs"
          >
            <span>返回记录</span>
          </button>
        </div>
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

/**
 * Single merged Floating Recorder & Optional Subtitle Window.
 * Frosted light-glass design matching VAMX's visual system.
 * Subtitles default HIDDEN and expand smoothly within the same window.
 */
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
  onReturnToWorkspace,
  onCloseWidget,
}) => {
  const isDesktop = detectDesktopRuntime() === 'desktop';
  const DEFAULT_FLOAT_WIDTH = 304;
  const DEFAULT_SUBTITLE_HEIGHT = 192;
  const MIN_FLOAT_WIDTH = 276;
  const MIN_SUBTITLE_HEIGHT = 120;

  const [panelSize, setPanelSize] = useState<{ width: number; subtitleHeight: number }>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem('vamx_float_size_v1');
        if (raw) {
          const parsed = JSON.parse(raw) as { width?: number; subtitleHeight?: number };
          const w = Number(parsed.width);
          const h = Number(parsed.subtitleHeight);
          if (Number.isFinite(w) && Number.isFinite(h)) {
            return {
              width: Math.max(MIN_FLOAT_WIDTH, Math.min(720, w)),
              subtitleHeight: Math.max(MIN_SUBTITLE_HEIGHT, Math.min(560, h)),
            };
          }
        }
      } catch {
        // ignore storage errors
      }
    }
    return { width: DEFAULT_FLOAT_WIDTH, subtitleHeight: DEFAULT_SUBTITLE_HEIGHT };
  });

  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 24, y: 200 };
    return {
      x: Math.max(16, window.innerWidth - 360),
      y: Math.max(84, window.innerHeight - 280),
    };
  });
  const [pinned, setPinned] = useState(true);
  // Merged floating window: subtitles are hidden by default until user manually toggles them on
  const [subtitleExpanded, setSubtitleExpanded] = useState(false);
  const [displayMode, setDisplayMode] = useState<'bilingual' | 'source' | 'target'>('source');
  const [autoScroll, setAutoScroll] = useState(true);
  const [copied, setCopied] = useState(false);
  const [justMarked, setJustMarked] = useState(false);

  const draggingRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const resizingRef = useRef<{
    edge: 'left' | 'right' | 'bottom' | 'bottom-left' | 'bottom-right';
    startX: number;
    startY: number;
    origX: number;
    origWidth: number;
    origSubH: number;
    expandedAtStart: boolean;
  } | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const didDragRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem('vamx_float_size_v1', JSON.stringify(panelSize));
    } catch {
      // ignore storage errors
    }
  }, [panelSize]);

  useEffect(() => {
    if (showSubtitleFloat) {
      setSubtitleExpanded(true);
    }
  }, [showSubtitleFloat]);

  useEffect(() => {
    if (autoScroll && subtitleExpanded && scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = scrollContainerRef.current.scrollHeight;
    }
  }, [meeting?.rawTranscript.length, interimText, autoScroll, subtitleExpanded]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const winW = typeof window !== 'undefined' ? window.innerWidth : 1280;
      const winH = typeof window !== 'undefined' ? window.innerHeight : 720;

      if (resizingRef.current) {
        const r = resizingRef.current;
        const dx = e.clientX - r.startX;
        const dy = e.clientY - r.startY;
        const maxWidth = Math.max(MIN_FLOAT_WIDTH, Math.min(760, winW - 24));
        const maxSubH = Math.max(MIN_SUBTITLE_HEIGHT, Math.min(600, winH - 220));

        let nextW = r.origWidth;
        let nextX = r.origX;
        let nextH = r.origSubH;

        if (r.edge === 'right' || r.edge === 'bottom-right') {
          nextW = Math.min(maxWidth, Math.max(MIN_FLOAT_WIDTH, r.origWidth + dx));
        } else if (r.edge === 'left' || r.edge === 'bottom-left') {
          const desiredW = r.origWidth - dx;
          nextW = Math.min(maxWidth, Math.max(MIN_FLOAT_WIDTH, desiredW));
          const appliedDelta = nextW - r.origWidth;
          nextX = Math.max(8, r.origX - appliedDelta);
        }

        if (r.edge === 'bottom' || r.edge === 'bottom-left' || r.edge === 'bottom-right') {
          if (!r.expandedAtStart && dy > 22) {
            setSubtitleExpanded(true);
            onToggleSubtitleFloat?.(true);
            r.expandedAtStart = true;
            nextH = Math.min(maxSubH, Math.max(MIN_SUBTITLE_HEIGHT, 120 + (dy - 22)));
          } else if (r.expandedAtStart) {
            nextH = Math.min(maxSubH, Math.max(MIN_SUBTITLE_HEIGHT, r.origSubH + dy));
          }
        }

        setPanelSize({ width: nextW, subtitleHeight: nextH });
        if (r.edge === 'left' || r.edge === 'bottom-left') {
          setPos((prev) => ({ x: nextX, y: prev.y }));
        }
        return;
      }

      if (!draggingRef.current) return;
      const dx = e.clientX - draggingRef.current.startX;
      const dy = e.clientY - draggingRef.current.startY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
        didDragRef.current = true;
      }
      const width = mode === 'collapsed' ? 124 : panelSize.width;
      const maxX = Math.max(12, winW - width);
      const maxY = Math.max(64, winH - 76);
      setPos({
        x: Math.min(maxX, Math.max(8, draggingRef.current.origX + dx)),
        y: Math.min(maxY, Math.max(64, draggingRef.current.origY + dy)),
      });
    };
    const onUp = () => {
      if (resizingRef.current) {
        resizingRef.current = null;
      }
      if (draggingRef.current && mode === 'collapsed' && typeof window !== 'undefined') {
        setPos((prev) => ({
          x: prev.x < window.innerWidth / 2 ? 12 : Math.max(12, window.innerWidth - 132),
          y: prev.y,
        }));
      }
      draggingRef.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [mode, panelSize.width, onToggleSubtitleFloat]);

  const isVisible =
    Boolean(showRecorderFloat) || Boolean(showSubtitleFloat) || mode !== 'hidden';
  if (!meeting || !isVisible) return null;

  const isRecording = meeting.recordingState === 'recording';
  const isPaused = meeting.recordingState === 'paused';
  const isEnded = meeting.recordingState === 'ended';
  const isTranscribeOnly =
    (meeting.translationMode || (meeting.enableLiveTranslation ? 'fixed' : 'transcribe-only')) ===
    'transcribe-only';

  const handleCloseAll = () => {
    setSubtitleExpanded(false);
    onToggleRecorderFloat?.(false);
    onToggleSubtitleFloat?.(false);
    onCloseWidget();
  };

  const handleToggleSubtitle = () => {
    const next = !subtitleExpanded;
    setSubtitleExpanded(next);
    onToggleSubtitleFloat?.(next);
  };

  const handleHighlightClick = () => {
    onMarkHighlight();
    setJustMarked(true);
    window.setTimeout(() => setJustMarked(false), 1200);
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
        if (!isTranscribeOnly && displayMode === 'target' && s.translatedText) {
          return `[${s.timeLabel}] ${s.translatedText}`;
        }
        if (isTranscribeOnly || displayMode === 'source') {
          return `[${s.timeLabel}] ${s.sourceText}`;
        }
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
  const winW = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const winH = typeof window !== 'undefined' ? window.innerHeight : 720;

  // Collapsed sleek Dynamic-Island style frosted micro-capsule with official VAMX mark
  if (mode === 'collapsed') {
    return (
      <div
        onPointerDown={startDrag}
        style={{
          left: `${Math.min(pos.x, Math.max(12, winW - 132))}px`,
          top: `${Math.min(pos.y, Math.max(68, winH - 64))}px`,
        }}
        className={`fixed ${zClass} select-none touch-none vamx-float-in transition-[left,top] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]`}
      >
        <button
          type="button"
          onClick={() => {
            if (!didDragRef.current) onChangeMode('controls');
          }}
          title="点击展开录音悬浮窗（拖动可吸附边缘，最小化不影响录音）"
          className="group relative h-10 pl-2 pr-3 rounded-full bg-white/92 backdrop-blur-2xl ring-1 ring-slate-900/[0.07] shadow-[0_10px_30px_-4px_rgba(15,23,42,0.16),0_2px_6px_-1px_rgba(15,23,42,0.06)] hover:shadow-[0_14px_34px_-4px_rgba(37,99,235,0.22),0_4px_10px_-2px_rgba(15,23,42,0.08)] hover:ring-blue-500/20 flex items-center gap-2 hover:scale-[1.03] active:scale-[0.98] transition-all duration-200 cursor-grab active:cursor-grabbing"
        >
          {/* Official VAMX Brand Mark + Live Radar Ring */}
          <span className="relative flex items-center justify-center w-6 h-6 shrink-0">
            {isRecording && (
              <span className="absolute -inset-0.5 rounded-lg bg-emerald-400/25 animate-pulse" />
            )}
            <svg
              viewBox="0 0 36 36"
              className="relative w-6 h-6 drop-shadow-[0_2px_6px_rgba(37,99,235,0.28)] group-hover:scale-105 transition-transform duration-200"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="vamxFloatPillGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#0052F5" />
                  <stop offset="100%" stopColor="#3B82F6" />
                </linearGradient>
              </defs>
              <path
                d="M6.5 4h23a4 4 0 0 1 4 4v15a4 4 0 0 1-4 4h-4.6l1.3 5.4-6.7-5.4H6.5a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4Z"
                fill="url(#vamxFloatPillGrad)"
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
            </svg>
            <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center w-2 h-2">
              {isRecording && !audioWarning && (
                <span className="absolute inset-0 rounded-full bg-emerald-500 vamx-status-ring" />
              )}
              <span
                className={`relative w-2 h-2 rounded-full ring-[1.5px] ring-white ${
                  audioWarning
                    ? 'bg-amber-500'
                    : isRecording
                    ? 'bg-emerald-500'
                    : isPaused
                    ? 'bg-amber-400'
                    : 'bg-slate-300'
                }`}
              />
            </span>
          </span>

          {/* Live Compact Equalizer (amplitude-reactive + gentle breathing wave) */}
          <span className="flex items-center gap-[2px] h-3.5 shrink-0">
            {audioBars.slice(0, 4).map((h, i) => (
              <span
                key={i}
                className={`w-[2px] rounded-full transition-all duration-100 ${
                  audioWarning
                    ? 'bg-amber-500'
                    : isRecording
                    ? 'bg-emerald-500 vamx-wave-bar'
                    : isPaused
                    ? 'bg-amber-400/90'
                    : 'bg-slate-300'
                }`}
                style={{
                  height: `${isRecording ? Math.max(46, Math.min(100, h)) : 32}%`,
                  animationDelay: isRecording ? `${i * 0.14}s` : undefined,
                }}
              />
            ))}
          </span>

          {/* Tabular Clock */}
          <span className="text-[11px] font-mono font-semibold text-slate-700 group-hover:text-slate-900 tabular-nums tracking-tight shrink-0 transition-colors">
            {formatClockMMSS(meeting.durationSec)}
          </span>

          {audioWarning && <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />}
        </button>
      </div>
    );
  }

  // Single Unified Frosted Glass Floating Window (resizable width & height)
  const cardWidth = Math.min(panelSize.width, Math.max(MIN_FLOAT_WIDTH, winW - 24));
  const estimatedPanelH = subtitleExpanded ? 190 + panelSize.subtitleHeight : 196;
  const panelLeft = Math.min(Math.max(12, pos.x), Math.max(12, winW - cardWidth - 12));
  const panelTop = Math.min(Math.max(64, pos.y), Math.max(64, winH - estimatedPanelH));

  const startResize = (
    edge: 'left' | 'right' | 'bottom' | 'bottom-left' | 'bottom-right',
    e: React.PointerEvent
  ) => {
    e.preventDefault();
    e.stopPropagation();
    resizingRef.current = {
      edge,
      startX: e.clientX,
      startY: e.clientY,
      origX: panelLeft,
      origWidth: cardWidth,
      origSubH: panelSize.subtitleHeight,
      expandedAtStart: subtitleExpanded,
    };
  };

  const resetPanelSize = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPanelSize({ width: DEFAULT_FLOAT_WIDTH, subtitleHeight: DEFAULT_SUBTITLE_HEIGHT });
  };

  return (
    <div
      style={{ left: `${panelLeft}px`, top: `${panelTop}px`, width: `${cardWidth}px` }}
      className={`fixed ${zClass} rounded-2xl bg-white/95 backdrop-blur-2xl text-slate-900 border border-slate-200/85 shadow-[0_20px_52px_rgba(15,23,42,0.13),0_4px_16px_rgba(15,23,42,0.05)] select-none overflow-hidden flex flex-col vamx-float-in`}
    >
      {/* Invisible Left & Right Edge Resize Handles */}
      <div
        onPointerDown={(e) => startResize('left', e)}
        onDoubleClick={resetPanelSize}
        title="拖动调整宽度（双击还原默认尺寸）"
        className="absolute inset-y-3 left-0 w-1.5 cursor-ew-resize z-20 hover:bg-blue-400/20 transition-colors"
      />
      <div
        onPointerDown={(e) => startResize('right', e)}
        onDoubleClick={resetPanelSize}
        title="拖动调整宽度（双击还原默认尺寸）"
        className="absolute inset-y-3 right-0 w-1.5 cursor-ew-resize z-20 hover:bg-blue-400/20 transition-colors"
      />
      {/* Bottom Edge Resize Handle */}
      <div
        onPointerDown={(e) => startResize('bottom', e)}
        onDoubleClick={resetPanelSize}
        title="拖动调整高度（双击还原默认尺寸）"
        className="absolute inset-x-3 bottom-0 h-1.5 cursor-ns-resize z-20 hover:bg-blue-400/20 transition-colors"
      />
      {/* Bottom-Left Corner Resize Handle */}
      <div
        onPointerDown={(e) => startResize('bottom-left', e)}
        onDoubleClick={resetPanelSize}
        title="拖动调整宽高（双击还原默认尺寸）"
        className="absolute bottom-0 left-0 w-3.5 h-3.5 cursor-nesw-resize z-30"
      />
      {/* Top Drag Accent & Header */}
      <div
        onPointerDown={startDrag}
        className="px-3.5 pt-2.5 pb-2 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing shrink-0"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-slate-300 shrink-0" />
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              isRecording
                ? 'bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.18)] animate-pulse'
                : isPaused
                ? 'bg-amber-400 shadow-[0_0_0_3px_rgba(251,191,36,0.2)]'
                : 'bg-slate-300'
            }`}
          />
          <span className="text-[12px] font-semibold text-slate-900 truncate">
            {meeting.title}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => setPinned((p) => !p)}
            title={pinned ? '取消置顶' : '置顶显示'}
            className={`w-5 h-5 rounded-md flex items-center justify-center transition-colors ${
              pinned
                ? 'bg-[#EEF4FF] text-[#2563EB]'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Pin className="w-2.5 h-2.5" />
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('collapsed')}
            title="最小化为边缘悬浮球（不影响录音）"
            className="w-5 h-5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors"
          >
            <Minimize2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={handleCloseAll}
            title="隐藏悬浮窗（不中断录音）"
            className="w-5 h-5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Timer + Live Waveform + Audio Source Status */}
      <div className="px-3.5 pb-2.5 space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2.5 px-3 py-1.5 rounded-xl bg-slate-50/90 border border-slate-100">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-[19px] leading-none font-mono font-semibold tracking-tight text-slate-900 tabular-nums">
              {formatClockMMSS(meeting.durationSec)}
            </span>
            <div className="flex items-center gap-[2.5px] h-4" title="实时音频电平">
              {audioBars.slice(0, 6).map((h, i) => (
                <span
                  key={i}
                  className={`w-[2.5px] rounded-full transition-all duration-100 ${
                    isRecording
                      ? 'bg-emerald-500 vamx-wave-bar'
                      : isPaused
                      ? 'bg-amber-400/80'
                      : 'bg-slate-300'
                  }`}
                  style={{
                    height: `${isRecording ? Math.max(40, Math.min(100, h)) : 22}%`,
                    animationDelay: isRecording ? `${i * 0.12}s` : undefined,
                  }}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1 text-[10px] shrink-0">
            <span
              className={`inline-flex items-center gap-0.5 font-medium ${
                micPermission === 'granted' ? 'text-emerald-700' : 'text-slate-400'
              }`}
              title={micPermission === 'granted' ? '麦克风已连接' : '麦克风未连接'}
            >
              <Mic className="w-2.5 h-2.5" />
              <span>{micPermission === 'granted' ? '麦' : '未连'}</span>
            </span>
            {systemAudioActive && (
              <>
                <span className="text-slate-300">·</span>
                <span
                  className="inline-flex items-center gap-0.5 font-medium text-[#2563EB]"
                  title="已接入电脑系统声音"
                >
                  <Monitor className="w-2.5 h-2.5" />
                  <span>系统音</span>
                </span>
              </>
            )}
          </div>
        </div>

        {audioWarning && (
          <div className="text-[10.5px] bg-amber-50 border border-amber-200/80 text-amber-800 rounded-lg px-2.5 py-1.5 flex items-start gap-1.5">
            <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-amber-600" />
            <span className="leading-snug">{audioWarning}</span>
          </div>
        )}

        {/* Compact Single-Row 4-Action Bar */}
        <div className="grid grid-cols-4 gap-1.5">
          {isRecording ? (
            <button
              type="button"
              onClick={onPause}
              title="暂停录音"
              className="h-8 px-1.5 rounded-lg bg-slate-100/85 hover:bg-slate-200/75 text-slate-700 border border-slate-200/60 inline-flex items-center justify-center gap-1 text-[11px] font-medium whitespace-nowrap transition-all active:scale-[0.97]"
            >
              <Pause className="w-3 h-3 text-slate-600 shrink-0" />
              <span>暂停</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onResume}
              disabled={isEnded}
              title={isPaused ? '继续录音' : '开始录音'}
              className="h-8 px-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-white shadow-xs inline-flex items-center justify-center gap-1 text-[11px] font-semibold whitespace-nowrap transition-all active:scale-[0.97]"
            >
              <Play className="w-3 h-3 fill-current shrink-0" />
              <span>{isPaused ? '继续' : '开始'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleHighlightClick}
            title={justMarked ? '已标记重点' : '标记重点'}
            className={`h-8 px-1.5 rounded-lg border inline-flex items-center justify-center gap-1 text-[11px] font-medium whitespace-nowrap transition-all active:scale-[0.97] ${
              justMarked
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-slate-100/85 hover:bg-slate-200/75 border-slate-200/60 text-slate-700'
            }`}
          >
            {justMarked ? (
              <Check className="w-3 h-3 text-emerald-600 shrink-0" />
            ) : (
              <Bookmark className="w-3 h-3 text-amber-500 shrink-0" />
            )}
            <span>{justMarked ? '已标' : '重点'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleSubtitle}
            title={subtitleExpanded ? '隐藏实时字幕' : '显示实时字幕'}
            className={`h-8 px-1.5 rounded-lg border inline-flex items-center justify-center gap-1 text-[11px] font-medium whitespace-nowrap transition-all active:scale-[0.97] ${
              subtitleExpanded
                ? 'bg-[#EEF4FF] border-blue-200 text-[#2563EB]'
                : 'bg-slate-100/85 hover:bg-slate-200/75 border-slate-200/60 text-slate-700'
            }`}
          >
            <Subtitles className="w-3 h-3 shrink-0" />
            <span>字幕</span>
          </button>

          <button
            type="button"
            onClick={onEnd}
            disabled={isEnded}
            title="结束录音"
            className="h-8 px-1.5 rounded-lg bg-rose-50/90 hover:bg-rose-100 disabled:opacity-40 text-rose-600 border border-rose-200/70 inline-flex items-center justify-center gap-1 text-[11px] font-medium whitespace-nowrap transition-all active:scale-[0.97]"
          >
            <Square className="w-2.5 h-2.5 fill-current shrink-0" />
            <span>结束</span>
          </button>
        </div>
      </div>

      {/* Optional Expandable Live Subtitle Drawer (hidden by default) */}
      {subtitleExpanded && (
        <div
          style={{ height: `${panelSize.subtitleHeight}px` }}
          className="border-t border-slate-200/75 bg-slate-50/70 flex flex-col relative shrink-0"
        >
          <div className="px-3.5 py-1.5 border-b border-slate-200/60 flex items-center justify-between gap-2 shrink-0 bg-white/60">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10.5px] font-semibold text-slate-700">实时字幕</span>
              {!isTranscribeOnly && (
                <div className="inline-flex items-center p-0.5 rounded-md bg-slate-100 border border-slate-200/70">
                  {(
                    [
                      { id: 'source', label: '原文' },
                      { id: 'bilingual', label: '双语' },
                      { id: 'target', label: '译文' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setDisplayMode(opt.id)}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${
                        displayMode === opt.id
                          ? 'bg-white text-[#2563EB] shadow-2xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={handleCopyTranscript}
              title="复制当前字幕"
              className="w-5 h-5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 flex items-center justify-center transition-colors"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
            </button>
          </div>

          <div
            ref={scrollContainerRef}
            onScroll={handleScroll}
            className="flex-1 overflow-y-auto px-3.5 py-2.5 text-[11.5px] leading-relaxed space-y-2 projection-scroll"
          >
            {meeting.rawTranscript.length === 0 && !interimText ? (
              <div className="text-slate-400 text-[11px] py-8 text-center">
                {isRecording ? '正在实时监听声音...' : '暂无实时字幕'}
              </div>
            ) : (
              meeting.rawTranscript.slice(-15).map((seg) => (
                <div
                  key={seg.id}
                  className={seg.isHighlight ? 'pl-2 border-l-2 border-amber-400' : ''}
                >
                  {(isTranscribeOnly || displayMode === 'source' || displayMode === 'bilingual') && (
                    <p className="text-slate-800">
                      <span className="text-[9.5px] font-mono text-slate-400 mr-1.5 tabular-nums">
                        {seg.timeLabel}
                      </span>
                      {seg.sourceText}
                    </p>
                  )}
                  {!isTranscribeOnly &&
                    (displayMode === 'target' || displayMode === 'bilingual') &&
                    seg.translatedText && (
                      <p className="text-[#2563EB] text-[11px] mt-0.5 leading-snug">
                        {seg.translatedText}
                      </p>
                    )}
                </div>
              ))
            )}
            {interimText && (
              <p className="text-slate-400 italic text-[11px]">{interimText}</p>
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
              className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 text-[10px] font-medium shadow-md inline-flex items-center gap-1 hover:bg-slate-50"
            >
              <ArrowDown className="w-2.5 h-2.5" />
              返回最新
            </button>
          )}
        </div>
      )}

      {/* Subtle Footer */}
      <div className="relative px-3.5 pr-5 py-2 border-t border-slate-100 bg-white/80 flex items-center justify-between gap-2 shrink-0">
        <span className="text-[10px] text-slate-400 truncate">
          {isDesktop ? '桌面端置顶 · 可拖拽边缘调整宽高' : '网页端浮窗 · 可拖拽边缘调整宽高'}
        </span>
        <button
          type="button"
          onClick={onReturnToWorkspace}
          className="text-[10.5px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] inline-flex items-center gap-0.5 whitespace-nowrap shrink-0 transition-colors"
        >
          <span>返回记录</span>
          <ArrowUpRight className="w-2.5 h-2.5" />
        </button>

        {/* Bottom-Right Visual Corner Resize Grip */}
        <div
          onPointerDown={(e) => startResize('bottom-right', e)}
          onDoubleClick={resetPanelSize}
          title="拖动调整宽高（双击还原默认尺寸）"
          className="group absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize z-30 flex items-end justify-end p-1"
          aria-label="调整悬浮窗大小"
        >
          <svg
            viewBox="0 0 8 8"
            className="w-2.5 h-2.5 text-slate-300 group-hover:text-[#2563EB] transition-colors"
            aria-hidden="true"
          >
            <path d="M7 1L1 7M7 4.2L4.2 7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        </div>
      </div>
    </div>
  );
};
