import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  QrCode,
  X,
} from 'lucide-react';
import { MeetingNoteRecord, SubtitleViewMode } from '../../types/meetingNotes';
import { getRecordLangLabel, resolveTranslationMode } from '../../utils/meetingDraft';

interface SubtitleOverlayModalProps {
  isOpen: boolean;
  note: MeetingNoteRecord;
  mode: SubtitleViewMode;
  interimText: string;
  joinUrl?: string;
  onChangeMode: (mode: SubtitleViewMode) => void;
  onClose: () => void;
}

export const SubtitleOverlayModal: React.FC<SubtitleOverlayModalProps> = ({
  isOpen,
  note,
  mode,
  interimText,
  joinUrl,
  onChangeMode,
  onClose,
}) => {
  const [fontSize, setFontSize] = useState(mode === 'projection' ? 30 : 22);
  const [followLatest, setFollowLatest] = useState(true);
  const [showQr, setShowQr] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (followLatest && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [note.rawTranscript.length, interimText, followLatest, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const translationMode = resolveTranslationMode(note);
  const isTranscribeOnly = translationMode === 'transcribe-only';
  const effectiveMode: SubtitleViewMode = isTranscribeOnly && mode === 'target' ? 'source' : mode;
  const isDark = effectiveMode === 'projection';

  const qrImgUrl =
    note.collaborationEnabled && joinUrl
      ? `https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=8&data=${encodeURIComponent(
          joinUrl
        )}`
      : '';

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col ${
        isDark ? 'bg-slate-950 text-white' : 'bg-[#F8FAFC] text-slate-900'
      }`}
    >
      {/* Top minimal subtitle controls */}
      <div
        className={`h-14 px-6 flex items-center justify-between gap-4 border-b shrink-0 ${
          isDark ? 'border-white/10 bg-slate-950/90' : 'border-slate-200 bg-white/95'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-sm font-semibold truncate">{note.title}</span>
          <span
            className={`text-xs shrink-0 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}
          >
            {getRecordLangLabel(note.sourceLang)}
            {!isTranscribeOnly && note.targetLang
              ? ` · ${getRecordLangLabel(note.targetLang)}`
              : ''}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div
            className={`inline-flex items-center p-0.5 rounded-lg text-xs ${
              isDark ? 'bg-white/10' : 'bg-slate-100'
            }`}
          >
            {(
              [
                { id: 'source' as const, label: '原文' },
                ...(!isTranscribeOnly
                  ? [
                      { id: 'target' as const, label: '译文' },
                      { id: 'bilingual' as const, label: '双语对照' },
                    ]
                  : []),
                { id: 'focus' as const, label: '专注阅读' },
                { id: 'projection' as const, label: '全屏投屏' },
              ]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeMode(opt.id)}
                className={`h-7 px-2.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                  effectiveMode === opt.id
                    ? isDark
                      ? 'bg-white text-slate-900'
                      : 'bg-white text-[#2563EB] shadow-2xs'
                    : isDark
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div
            className={`inline-flex items-center rounded-lg border text-xs ${
              isDark ? 'border-white/15 bg-white/5' : 'border-slate-200 bg-white'
            }`}
          >
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.max(14, s - 2))}
              title="缩小字号"
              className="w-7 h-7 flex items-center justify-center hover:opacity-75"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 font-mono text-[11px] tabular-nums">{fontSize}</span>
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.min(48, s + 2))}
              title="放大字号"
              className="w-7 h-7 flex items-center justify-center hover:opacity-75"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Projection QR only shown when Meeting Collaboration is enabled */}
          {qrImgUrl && (
            <button
              type="button"
              onClick={() => setShowQr((v) => !v)}
              title="参会二维码"
              className={`h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 ${
                isDark
                  ? 'border-white/20 bg-white/10 text-white hover:bg-white/15'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>二维码</span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              onChangeMode(effectiveMode === 'projection' ? 'focus' : 'projection')
            }
            title={effectiveMode === 'projection' ? '切换浅色专注阅读' : '切换深色全屏投屏'}
            className={`h-8 w-8 rounded-lg flex items-center justify-center ${
              isDark ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-200 text-slate-600'
            }`}
          >
            {effectiveMode === 'projection' ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            title="退出字幕展示（不中断录音）"
            className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 ${
              isDark
                ? 'bg-white/15 hover:bg-white/20 text-white'
                : 'bg-slate-200/80 hover:bg-slate-300 text-slate-800'
            }`}
          >
            <X className="w-3.5 h-3.5" />
            退出
          </button>
        </div>
      </div>

      {/* Subtitle Content Stream */}
      <div
        ref={scrollRef}
        onScroll={() => {
          const el = scrollRef.current;
          if (!el) return;
          setFollowLatest(el.scrollHeight - el.scrollTop - el.clientHeight < 60);
        }}
        className="flex-1 overflow-y-auto px-8 sm:px-16 py-10 space-y-6 relative"
      >
        <div className="max-w-5xl mx-auto space-y-6">
          {note.rawTranscript.length === 0 && !interimText ? (
            <div
              className={`py-24 text-center text-sm ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              {note.recordingState === 'recording'
                ? '正在实时监听会议声音，字幕将在这里同步显示...'
                : '暂无字幕内容，开始记录后将实时显示'}
            </div>
          ) : (
            note.rawTranscript.map((seg) => {
              const showSrc =
                effectiveMode === 'source' ||
                effectiveMode === 'bilingual' ||
                effectiveMode === 'focus' ||
                effectiveMode === 'projection';
              const showTrg =
                !isTranscribeOnly &&
                Boolean(seg.translatedText) &&
                (effectiveMode === 'target' ||
                  effectiveMode === 'bilingual' ||
                  effectiveMode === 'focus' ||
                  effectiveMode === 'projection');
              return (
                <div key={seg.id} className="space-y-1.5">
                  <div
                    className={`text-xs font-mono ${
                      isDark ? 'text-slate-400' : 'text-slate-400'
                    }`}
                  >
                    {seg.timeLabel} · {seg.speaker}
                  </div>
                  {showSrc && (
                    <p
                      className={`leading-relaxed font-medium ${
                        isDark ? 'text-white' : 'text-slate-900'
                      }`}
                      style={{ fontSize: `${fontSize}px` }}
                    >
                      {seg.sourceText}
                    </p>
                  )}
                  {showTrg && (
                    <p
                      className={`leading-relaxed ${
                        effectiveMode === 'target'
                          ? isDark
                            ? 'text-white font-medium'
                            : 'text-slate-900 font-medium'
                          : isDark
                          ? 'text-sky-300'
                          : 'text-[#2563EB]'
                      }`}
                      style={{
                        fontSize: `${
                          effectiveMode === 'target' ? fontSize : Math.max(15, fontSize - 4)
                        }px`,
                      }}
                    >
                      {seg.translatedText}
                    </p>
                  )}
                </div>
              );
            })
          )}

          {interimText && (
            <p
              className={`italic opacity-75 leading-relaxed ${
                isDark ? 'text-slate-300' : 'text-slate-600'
              }`}
              style={{ fontSize: `${fontSize}px` }}
            >
              {interimText}
            </p>
          )}
        </div>

        {/* Optional QR overlay in corner (only when collaboration enabled) */}
        {showQr && qrImgUrl && (
          <div className="fixed bottom-8 right-8 p-4 rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-200 flex flex-col items-center gap-2 z-50">
            <img src={qrImgUrl} alt="扫码查看实时字幕" className="w-40 h-40 rounded-lg" />
            <div className="text-xs font-medium">扫码手机查看实时字幕</div>
            <button
              type="button"
              onClick={() => setShowQr(false)}
              className="text-[11px] text-slate-500 hover:text-slate-900"
            >
              收起
            </button>
          </div>
        )}
      </div>

      {!followLatest && (
        <button
          type="button"
          onClick={() => {
            setFollowLatest(true);
            if (scrollRef.current) {
              scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
            }
          }}
          className="fixed bottom-6 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-[#2563EB] text-white text-xs font-medium shadow-lg inline-flex items-center gap-1.5"
        >
          <ArrowDown className="w-3.5 h-3.5" />
          跟随最新字幕
        </button>
      )}
    </div>
  );
};
