import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Captions,
  Check,
  CheckCircle2,
  ClipboardList,
  Home,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Play,
  Quote,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import demoHostImg from '../../assets/images/demo_host_lin_1798170858971.jpg';

export const DEMO_HOST_THUMB_URL = demoHostImg;

export type DemoTutorialStepId =
  | 'join'
  | 'intro-split'
  | 'open-transcript'
  | 'back-to-notes'
  | 'type-notes'
  | 'try-ask'
  | 'open-minutes'
  | 'done';

interface DemoTranscriptLine {
  id: string;
  time: string;
  speaker: string;
  text: string;
  revealAtStep: number;
}

interface DemoAskMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  quote?: string;
}

interface DemoStepConfig {
  id: DemoTutorialStepId;
  index: number;
  label: string;
  captionLead: string;
  captionRest: string;
  speechText: string;
  hintAction?: string;
  autoAdvanceMs?: number;
}

const DEMO_STEPS: DemoStepConfig[] = [
  {
    id: 'join',
    index: 0,
    label: '会议提醒',
    captionLead: '嗨，我是林岚，',
    captionRest: '今天用 2 分钟带你快速上手 VAMX。先点右上角的「进入会议并开启 VAMX」。',
    speechText: '嗨，我是林岚，今天用两分钟带你快速上手 VAMX。先点右上角的进入会议并开启 VAMX。',
    hintAction: '点击「进入会议并开启 VAMX」',
  },
  {
    id: 'intro-split',
    index: 1,
    label: '自动收音',
    captionLead: 'VAMX 会直接录制电脑声音',
    captionRest: '和你的麦克风，不用拉机器人进会，左边开会、右边同步记笔记。',
    speechText: '太好了！VAMX 会直接录制电脑声音和你的麦克风，不用拉机器人进会。',
    autoAdvanceMs: 6500,
  },
  {
    id: 'open-transcript',
    index: 2,
    label: '实时转写',
    captionLead: '点一下右上角的「转写」',
    captionRest: '标签，就能实时看到我说的话变成文字，并自动标注说话人和时间。',
    speechText: '点一下右上角带引号的转写标签，就能看到实时转写。',
    hintAction: '点击右侧「转写」标签',
  },
  {
    id: 'back-to-notes',
    index: 3,
    label: '随手记',
    captionLead: '文字正在实时流式进来。',
    captionRest: '现在点回「我的笔记」，开会时只需要随手记下几个关键词就行。',
    speechText: '看到文字实时进来了吧！现在点回我的笔记，试着写几个关键词。',
    hintAction: '点击右侧「我的笔记」标签',
  },
  {
    id: 'type-notes',
    index: 4,
    label: '输入要点',
    captionLead: '试着打几个字，',
    captionRest: '比如「下周三交付 500 件」或「报价待确认」。不用写完整，AI 会帮你补全。',
    speechText: '试着在笔记本里随便打几个字，不用写完整，AI 会帮你结合对话整理。',
    hintAction: '输入文字或点「填入示例笔记」',
  },
  {
    id: 'try-ask',
    index: 5,
    label: '会中提问',
    captionLead: '走神也没关系，点一下',
    captionRest: '「我错过了什么？」，Ask VAMX 会立刻结合刚才的对话回答你。',
    speechText: '走神也没关系，点一下我错过了什么，Ask VAMX 会马上告诉你重点。',
    hintAction: '点击「我错过了什么？」',
  },
  {
    id: 'open-minutes',
    index: 6,
    label: '一键纪要',
    captionLead: '最后一步，点「AI 纪要」',
    captionRest: '把你的随手笔记和完整对话一键合并成结构化总结与待办清单。',
    speechText: '最后一步，点击 AI 纪要，一键生成结构化总结和待办清单。',
    hintAction: '点击右侧「AI 纪要」标签',
  },
  {
    id: 'done',
    index: 7,
    label: '上手完成',
    captionLead: '恭喜，你已经学会啦！',
    captionRest: '随时点击右侧「开始我的真实会议」就能直接开一场新记录。',
    speechText: '恭喜你已经学会 VAMX 的核心用法啦！随时可以开始真实会议。',
  },
];

const DEMO_TRANSCRIPT_SCRIPT: DemoTranscriptLine[] = [
  {
    id: 'dt-1',
    time: '11:43',
    speaker: '林岚',
    text: '欢迎来到 VAMX 示例会议。右侧就是你的实时会议笔记本。',
    revealAtStep: 1,
  },
  {
    id: 'dt-2',
    time: '11:44',
    speaker: '林岚',
    text: 'VAMX 会直接捕捉电脑里的会议音频，不需要邀请机器人进会议室。',
    revealAtStep: 1,
  },
  {
    id: 'dt-3',
    time: '11:44',
    speaker: '林岚',
    text: '今天模拟一个跨境采购讨论：越南海防仓计划下周三前先发 500 件样品。',
    revealAtStep: 2,
  },
  {
    id: 'dt-4',
    time: '11:44',
    speaker: '林岚',
    text: '单价初步按 128 元核算，含空运加急费用；最终税点由财务在周五前确认。',
    revealAtStep: 2,
  },
  {
    id: 'dt-5',
    time: '11:45',
    speaker: '林岚',
    text: '在实时转写里你可以随时核对数字、时间和人名，也能回溯每一句原话。',
    revealAtStep: 3,
  },
  {
    id: 'dt-6',
    time: '11:45',
    speaker: '林岚',
    text: '接下来你只需要在「我的笔记」里随手记重点，剩下的交给 Ask VAMX 和 AI 纪要。',
    revealAtStep: 4,
  },
  {
    id: 'dt-7',
    time: '11:46',
    speaker: '林岚',
    text: '别忘了会后可以一键同步待办，并在首页随时用跨会议搜索回查历史承诺。',
    revealAtStep: 6,
  },
];

const QUICK_ASK_CHIPS = [
  { id: 'missed', label: '我错过了什么？' },
  { id: 'summary', label: '总结当前要点' },
  { id: 'questions', label: '建议我接下来问什么' },
];

/** Hand-drawn VAMX-blue oval ring around a button. */
const HandDrawnOval: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 180 68"
    fill="none"
    preserveAspectRatio="none"
    className={`pointer-events-none ${className}`}
    aria-hidden="true"
  >
    <motion.path
      d="M16 36 C 12 14, 52 5, 96 6 C 148 7, 174 19, 170 37 C 166 56, 128 63, 82 61 C 34 59, 13 48, 22 25"
      stroke="#3B82F6"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      initial={{ pathLength: 0, opacity: 0.2 }}
      animate={{ pathLength: 1, opacity: 1 }}
      transition={{ duration: 0.55, ease: 'easeOut' }}
    />
  </svg>
);

/** Hand-drawn curved arrow pointing up-left or up or down-left. */
const HandDrawnArrow: React.FC<{ className?: string; d?: string; head?: string }> = ({
  className = '',
  d = 'M36 42 C 28 28, 22 18, 16 8',
  head = 'M10 18 L 15 6 L 26 14',
}) => (
  <svg
    viewBox="0 0 48 48"
    fill="none"
    className={`pointer-events-none ${className}`}
    aria-hidden="true"
  >
    <motion.path
      d={d}
      stroke="#3B82F6"
      strokeWidth="3"
      strokeLinecap="round"
      initial={{ pathLength: 0, opacity: 0 }}
      animate={{ pathLength: 1, opacity: 1 }}
      transition={{ duration: 0.4, delay: 0.25, ease: 'easeOut' }}
    />
    <motion.path
      d={head}
      stroke="#3B82F6"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      initial={{ pathLength: 0, opacity: 0 }}
      animate={{ pathLength: 1, opacity: 1 }}
      transition={{ duration: 0.25, delay: 0.55, ease: 'easeOut' }}
    />
  </svg>
);

/** Animated mini waveform bars mimicking live speech activity. */
const VoiceBars: React.FC<{ active?: boolean; colorClass?: string }> = ({
  active = true,
  colorClass = 'bg-emerald-400',
}) => (
  <span className="inline-flex items-center gap-[2px] h-3.5" aria-hidden="true">
    {[0.45, 0.9, 0.65, 1, 0.5].map((h, i) => (
      <motion.span
        key={i}
        className={`w-[2.5px] rounded-full ${colorClass}`}
        animate={
          active
            ? { height: [`${Math.round(h * 5)}px`, `${Math.round(h * 13)}px`, `${Math.round(h * 4)}px`] }
            : { height: '4px' }
        }
        transition={
          active
            ? {
                duration: 0.55 + i * 0.08,
                repeat: Infinity,
                repeatType: 'reverse',
                ease: 'easeInOut',
              }
            : { duration: 0.2 }
        }
      />
    ))}
  </span>
);

function buildDemoAskReply(question: string, manualNotes: string): { text: string; quote?: string } {
  const userNoteSnippet = manualNotes.trim()
    ? `\n\n另外已结合你刚才记录的笔记：「${manualNotes.trim().slice(0, 60)}${manualNotes.trim().length > 60 ? '…' : ''}」`
    : '';

  if (/错过|重点|没听/.test(question)) {
    return {
      text: `刚才模拟会议讨论了 3 个核心数字与节点：\n1. 越南海防仓计划下周三前先发 500 件样品；\n2. 单价初步按 128 元核算（含空运加急费用）；\n3. 最终税点由财务在周五前确认。${userNoteSnippet}`,
      quote: '11:44 · 林岚：单价初步按 128 元核算，含空运加急费用；最终税点由财务在周五前确认。',
    };
  }
  if (/问题|建议|问什么/.test(question)) {
    return {
      text: `建议你接下来可以继续确认：\n1. 500 件样品如果分批发货，头程空运时效和费用怎么分摊？\n2. 128 元报价的有效期到什么时候？税点确定后是否影响单价？\n3. 海防仓接收样品的联系人与验货标准由谁跟进？${userNoteSnippet}`,
      quote: '11:44 · 林岚：越南海防仓计划下周三前先发 500 件样品。',
    };
  }
  return {
    text: `当前会议围绕「跨境采购沟通」展开：已明确下周三前向海防仓发运 500 件样品、初步单价 128 元（含加急空运），以及财务周五前确认税点。${userNoteSnippet}`,
    quote: '11:44 · 林岚：今天模拟一个跨境采购讨论…',
  };
}

interface DemoMeetingTutorialProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete: () => void;
  onStartRealMeeting: () => void;
}

export const DemoMeetingTutorial: React.FC<DemoMeetingTutorialProps> = ({
  isOpen,
  onClose,
  onComplete,
  onStartRealMeeting,
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [rightTab, setRightTab] = useState<'notes' | 'transcript' | 'minutes'>('notes');
  const [manualNotes, setManualNotes] = useState('');
  const [askInput, setAskInput] = useState('');
  const [askMessages, setAskMessages] = useState<DemoAskMessage[]>([]);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [voiceUnavailable, setVoiceUnavailable] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [visibleTranscriptCount, setVisibleTranscriptCount] = useState(0);
  const [minutesReady, setMinutesReady] = useState(false);
  const [generatingMinutes, setGeneratingMinutes] = useState(false);
  const notesTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const typingAdvanceTimerRef = useRef<number | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const audioInflightRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const activeStepIdRef = useRef<string>('');

  const currentStep = DEMO_STEPS[Math.min(stepIndex, DEMO_STEPS.length - 1)];
  activeStepIdRef.current = currentStep.id;

  const stopSpeech = useCallback(() => {
    if (audioElRef.current) {
      try {
        audioElRef.current.pause();
        audioElRef.current.currentTime = 0;
      } catch {
        // ignore audio pause errors
      }
      audioElRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore speech errors
      }
    }
  }, []);

  const fetchNaturalAudioUrl = useCallback(async (text: string): Promise<{ url: string | null; code?: string; error?: string }> => {
    const cached = audioCacheRef.current.get(text);
    if (cached) return { url: cached };

    const pending = audioInflightRef.current.get(text);
    if (pending) {
      const url = await pending;
      return { url };
    }

    const promise = (async (): Promise<string | null> => {
      try {
        const resp = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            voice: 'Zephyr',
            language: 'zh-CN',
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          audioBase64?: string;
          mimeType?: string;
          code?: string;
          error?: string;
        };
        if (!resp.ok || !data.audioBase64) {
          if (data.code === 'NO_API_KEY' || resp.status === 503) {
            setVoiceUnavailable(true);
            setVoiceNotice('自然语音需配置 GEMINI_API_KEY，已切换为纯字幕模式');
            setVoiceEnabled(false);
          } else if (data.error) {
            setVoiceNotice(data.error);
          }
          return null;
        }
        const byteChars = window.atob(data.audioBase64);
        const bytes = new Uint8Array(byteChars.length);
        for (let i = 0; i < byteChars.length; i += 1) {
          bytes[i] = byteChars.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
        const url = URL.createObjectURL(blob);
        audioCacheRef.current.set(text, url);
        return url;
      } catch {
        setVoiceNotice('自然语音请求失败，已切换为字幕模式');
        return null;
      } finally {
        audioInflightRef.current.delete(text);
      }
    })();

    audioInflightRef.current.set(text, promise);
    const url = await promise;
    return { url };
  }, []);

  const resetTutorial = useCallback(() => {
    stopSpeech();
    if (typingAdvanceTimerRef.current) {
      window.clearTimeout(typingAdvanceTimerRef.current);
      typingAdvanceTimerRef.current = null;
    }
    setStepIndex(0);
    setRightTab('notes');
    setManualNotes('');
    setAskInput('');
    setAskMessages([]);
    setVisibleTranscriptCount(0);
    setMinutesReady(false);
    setGeneratingMinutes(false);
    setVoiceNotice(null);
  }, [stopSpeech]);

  useEffect(() => {
    if (isOpen) {
      resetTutorial();
    } else {
      stopSpeech();
    }
  }, [isOpen, resetTutorial, stopSpeech]);

  useEffect(() => {
    return () => {
      stopSpeech();
      if (typingAdvanceTimerRef.current) {
        window.clearTimeout(typingAdvanceTimerRef.current);
      }
      audioCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
      audioCacheRef.current.clear();
    };
  }, [stopSpeech]);

  // Play natural Gemini TTS narration for the current step (never robotic OS speechSynthesis)
  useEffect(() => {
    if (!isOpen || !voiceEnabled || voiceUnavailable) {
      stopSpeech();
      setVoiceLoading(false);
      return;
    }

    let cancelled = false;
    const stepIdAtStart = currentStep.id;
    stopSpeech();
    setVoiceLoading(true);
    setVoiceNotice(null);

    fetchNaturalAudioUrl(currentStep.speechText).then(({ url }) => {
      if (cancelled || activeStepIdRef.current !== stepIdAtStart) return;
      setVoiceLoading(false);
      if (!url) return;

      const audio = new Audio(url);
      audioElRef.current = audio;
      audio.play().catch(() => {
        // Browser may block autoplay before direct click; user can click speaker button
        setVoiceNotice('点击右上角语音图标即可播放解说');
      });

      // Quietly prefetch next step audio for seamless transition
      const nextStep = DEMO_STEPS[stepIndex + 1];
      if (nextStep && !audioCacheRef.current.has(nextStep.speechText)) {
        void fetchNaturalAudioUrl(nextStep.speechText);
      }
    });

    return () => {
      cancelled = true;
      stopSpeech();
    };
  }, [
    isOpen,
    voiceEnabled,
    voiceUnavailable,
    stepIndex,
    currentStep.id,
    currentStep.speechText,
    fetchNaturalAudioUrl,
    stopSpeech,
  ]);

  // Auto-advance for passive explanation steps (step 1: intro-split)
  useEffect(() => {
    if (!isOpen || !currentStep.autoAdvanceMs) return;
    const timer = window.setTimeout(() => {
      setStepIndex((prev) => (prev === currentStep.index ? prev + 1 : prev));
    }, currentStep.autoAdvanceMs);
    return () => window.clearTimeout(timer);
  }, [isOpen, currentStep.id, currentStep.index, currentStep.autoAdvanceMs]);

  // Progressive live transcript reveal synced to step
  const eligibleLines = useMemo(
    () => DEMO_TRANSCRIPT_SCRIPT.filter((l) => l.revealAtStep <= stepIndex),
    [stepIndex]
  );

  useEffect(() => {
    if (!isOpen || stepIndex === 0) {
      setVisibleTranscriptCount(0);
      return;
    }
    if (visibleTranscriptCount >= eligibleLines.length) return;
    const t = window.setTimeout(() => {
      setVisibleTranscriptCount((c) => Math.min(c + 1, eligibleLines.length));
    }, visibleTranscriptCount === 0 ? 400 : 1100);
    return () => window.clearTimeout(t);
  }, [isOpen, stepIndex, visibleTranscriptCount, eligibleLines.length]);

  useEffect(() => {
    if (rightTab === 'transcript') {
      transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [visibleTranscriptCount, rightTab]);

  // Auto-focus notepad when entering typing step
  useEffect(() => {
    if (isOpen && currentStep.id === 'type-notes') {
      setRightTab('notes');
      const t = window.setTimeout(() => notesTextareaRef.current?.focus(), 200);
      return () => window.clearTimeout(t);
    }
  }, [isOpen, currentStep.id]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const displayedLines = eligibleLines.slice(0, visibleTranscriptCount);
  const isHostIntro = currentStep.id === 'join';
  const progressPct = Math.round(((stepIndex + 1) / DEMO_STEPS.length) * 100);

  const goStep = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(DEMO_STEPS.length - 1, nextIdx));
    setStepIndex(clamped);
    if (DEMO_STEPS[clamped].id === 'open-transcript') {
      // stay on notes until user clicks Transcript tab
    }
    if (DEMO_STEPS[clamped].id === 'back-to-notes') {
      setRightTab('transcript');
    }
    if (DEMO_STEPS[clamped].id === 'type-notes' || DEMO_STEPS[clamped].id === 'try-ask') {
      setRightTab('notes');
    }
    if (DEMO_STEPS[clamped].id === 'done') {
      setRightTab('minutes');
      setMinutesReady(true);
      onComplete();
    }
  };

  const handleJoinDemo = () => {
    setStepIndex(1);
    setRightTab('notes');
  };

  const handleClickTab = (tab: 'notes' | 'transcript' | 'minutes') => {
    setRightTab(tab);
    if (tab === 'transcript' && currentStep.id === 'open-transcript') {
      setStepIndex(3);
    } else if (tab === 'notes' && currentStep.id === 'back-to-notes') {
      setStepIndex(4);
    } else if (tab === 'minutes') {
      if (!minutesReady) {
        setGeneratingMinutes(true);
        window.setTimeout(() => {
          setGeneratingMinutes(false);
          setMinutesReady(true);
        }, 650);
      }
      if (currentStep.id === 'open-minutes') {
        setStepIndex(7);
        onComplete();
      }
    }
  };

  const handleNotesChange = (val: string) => {
    setManualNotes(val);
    if (currentStep.id === 'type-notes' && val.trim().length >= 3) {
      if (typingAdvanceTimerRef.current) window.clearTimeout(typingAdvanceTimerRef.current);
      typingAdvanceTimerRef.current = window.setTimeout(() => {
        setStepIndex((prev) => (prev === 4 ? 5 : prev));
      }, 900);
    }
  };

  const handleInsertSampleNote = () => {
    const sample = '下周三交付 500 件样品；单价 128 元，税点待财务周五确认';
    setManualNotes(sample);
    if (currentStep.id === 'type-notes') {
      if (typingAdvanceTimerRef.current) window.clearTimeout(typingAdvanceTimerRef.current);
      typingAdvanceTimerRef.current = window.setTimeout(() => {
        setStepIndex((prev) => (prev === 4 ? 5 : prev));
      }, 700);
    }
  };

  const handleAsk = (question: string) => {
    const clean = question.trim();
    if (!clean) return;
    setAskInput('');
    const reply = buildDemoAskReply(clean, manualNotes);
    setAskMessages((prev) => [
      ...prev,
      { id: `du-${Date.now()}`, role: 'user', text: clean },
      { id: `da-${Date.now() + 1}`, role: 'assistant', text: reply.text, quote: reply.quote },
    ]);
    if (currentStep.id === 'try-ask') {
      window.setTimeout(() => {
        setStepIndex((prev) => (prev === 5 ? 6 : prev));
      }, 1500);
    }
  };

  const renderHostControls = (compact = false) => (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => {
          setVoiceUnavailable(false);
          setVoiceNotice(null);
          setVoiceEnabled((v) => !v);
        }}
        title={voiceEnabled ? '关闭自然语音解说' : '开启自然语音解说'}
        className={`${
          compact ? 'w-7 h-7' : 'h-7 px-2 gap-1'
        } rounded-full bg-black/55 hover:bg-black/75 text-white/90 text-[11px] font-medium flex items-center justify-center backdrop-blur-sm transition-colors`}
      >
        {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
        {!compact && <span>{voiceLoading ? '合成中…' : voiceEnabled ? '自然语音' : '字幕模式'}</span>}
      </button>
      <button
        type="button"
        onClick={resetTutorial}
        title="重新开始"
        className="w-7 h-7 rounded-full bg-black/55 hover:bg-black/75 text-white/90 flex items-center justify-center backdrop-blur-sm transition-colors"
      >
        <RotateCcw className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onClose}
        title="退出教程"
        className="w-7 h-7 rounded-full bg-black/55 hover:bg-black/75 text-white/90 flex items-center justify-center backdrop-blur-sm transition-colors"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  // =========================================================================
  // PHASE 0: Floating Presenter Card + Meeting Toast (mirrors Screenshots 2-4)
  // =========================================================================
  if (isHostIntro) {
    return (
      <div className="fixed inset-0 z-[70] pointer-events-none">
        {/* Subtle dim so focus naturally draws to top-right */}
        <div className="absolute inset-0 bg-slate-900/12 pointer-events-auto" onClick={onClose} />

        <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-[71] flex flex-col items-end gap-3 pointer-events-auto w-[312px] sm:w-[340px]">
          {/* Realistic Meeting Reminder Toast */}
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            className="w-full rounded-2xl bg-white border border-slate-200/90 shadow-[0_14px_40px_rgba(15,23,42,0.16)] px-3.5 py-2.5 flex items-center justify-between gap-2.5"
          >
            <div className="min-w-0">
              <div className="text-[12.5px] font-semibold text-slate-900 truncate">
                示例会议 · 跨境采购
              </div>
              <div className="text-[11px] font-mono text-slate-400 tabular-nums mt-0.5">
                11:43–12:13
              </div>
            </div>

            <div className="relative shrink-0">
              <button
                type="button"
                onClick={handleJoinDemo}
                className="relative z-10 px-2.5 py-1.5 rounded-xl bg-amber-50/90 hover:bg-amber-100 border border-amber-200/80 flex items-center gap-2 text-left transition-colors"
              >
                <span className="w-6 h-6 rounded-md bg-emerald-500 text-white flex items-center justify-center shrink-0">
                  <Video className="w-3.5 h-3.5" />
                </span>
                <span className="leading-tight">
                  <span className="block text-[11px] font-semibold text-slate-900 whitespace-nowrap">
                    进入会议
                  </span>
                  <span className="block text-[10px] text-slate-500 whitespace-nowrap">
                    并开启 VAMX
                  </span>
                </span>
              </button>

              {/* Hand-drawn VAMX blue oval ring around the Join button */}
              <HandDrawnOval className="absolute -inset-2 w-[calc(100%+16px)] h-[calc(100%+16px)] z-20" />
              {/* Hand-drawn curved arrow pointing up from presenter card */}
              <HandDrawnArrow
                className="absolute -bottom-8 right-6 w-11 h-11 z-20"
                d="M28 42 C 26 26, 22 18, 18 8"
                head="M10 18 L 18 6 L 27 16"
              />
            </div>
          </motion.div>

          {/* Dark Floating Host Video Card */}
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.4, delay: 0.1, ease: 'easeOut' }}
            className="w-full rounded-2xl overflow-hidden bg-[#0F172A] text-white shadow-[0_24px_60px_rgba(15,23,42,0.45)] border border-white/10"
          >
            <div className="relative aspect-[16/10] overflow-hidden bg-slate-900">
              <motion.img
                src={demoHostImg}
                alt="林岚 · VAMX 向导"
                className="w-full h-full object-cover object-center"
                animate={{ scale: [1, 1.035, 1] }}
                transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />

              <div className="absolute top-2.5 right-2.5">{renderHostControls(true)}</div>

              <div className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-sm text-[11px] font-medium flex items-center gap-2">
                <VoiceBars active />
                <span>林岚 · 向导</span>
              </div>
            </div>

            <div className="p-4 space-y-3">
              <p className="text-[14px] leading-relaxed font-medium text-white">
                {currentStep.captionLead}
                <span className="text-slate-400 font-normal">{currentStep.captionRest}</span>
              </p>

              {voiceNotice && (
                <div className="text-[11px] text-amber-300/90 leading-snug">
                  {voiceNotice}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  步骤 1 / {DEMO_STEPS.length}
                </span>
                <button
                  type="button"
                  onClick={handleJoinDemo}
                  className="h-8 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-sm shadow-blue-600/25"
                >
                  进入示例会议
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PHASE 1–7: Split-Screen Demo Meeting + Real Working Notepad
  // =========================================================================
  return (
    <div className="fixed inset-0 z-[70] bg-[#0B1120] flex flex-col lg:flex-row overflow-hidden">
      {/* LEFT STAGE: Simulated Video Meeting Room */}
      <div className="relative flex-1 min-h-[42vh] lg:min-h-0 flex flex-col p-3 sm:p-5 bg-[#0F172A]">
        {/* Top Bar on Video Stage */}
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="px-2.5 py-1 rounded-full bg-white/10 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0">
              <Play className="w-3 h-3 text-[#60A5FA] fill-[#60A5FA]" />
              2 分钟互动教程
            </span>
            <span className="text-xs text-slate-400 truncate hidden sm:inline">
              步骤 {stepIndex + 1}/{DEMO_STEPS.length} · {currentStep.label}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">{renderHostControls(false)}</div>
        </div>

        {/* Main Video Frame */}
        <div className="relative flex-1 rounded-2xl overflow-hidden bg-slate-900 border border-white/10 shadow-2xl min-h-[220px]">
          <motion.img
            src={demoHostImg}
            alt="林岚 · VAMX 向导"
            className={`w-full h-full object-cover object-center transition-opacity duration-300 ${
              camOff ? 'opacity-15 blur-sm' : 'opacity-100'
            }`}
            animate={{ scale: camOff ? 1 : [1, 1.028, 1] }}
            transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
          />
          {camOff && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-white/80 gap-2">
              <div className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center text-xl font-semibold">
                林
              </div>
              <span className="text-xs text-white/60">已模拟关闭画面，讲解继续中</span>
            </div>
          )}

          {/* Subtle gradient for crisp captions */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/15 pointer-events-none" />

          {/* Speaker Name Pill */}
          <div className="absolute bottom-3.5 left-3.5 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-sm text-white text-xs font-medium inline-flex items-center gap-2">
            <VoiceBars active={currentStep.id !== 'done'} />
            <span>林岚</span>
          </div>

          {/* Live Host Caption Pill */}
          <AnimatePresence mode="wait">
            {showCaptions && (
              <motion.div
                key={currentStep.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.28 }}
                className="absolute bottom-14 sm:bottom-5 left-1/2 -translate-x-1/2 max-w-[88%] px-4 sm:px-5 py-2.5 rounded-2xl bg-black/78 backdrop-blur-md text-white text-center shadow-2xl border border-white/10"
              >
                <p className="text-[13.5px] sm:text-[15.5px] leading-snug font-medium">
                  <span className="text-white">{currentStep.captionLead}</span>
                  <span className="text-slate-300 font-normal">{currentStep.captionRest}</span>
                </p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Subtle Step Action Hint Pill at Top-Left */}
          {currentStep.hintAction && (
            <motion.div
              key={`hint-${currentStep.id}`}
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              className="absolute top-3.5 left-3.5 px-3 py-1.5 rounded-full bg-[#2563EB]/95 backdrop-blur-xs text-white text-[11.5px] font-semibold inline-flex items-center gap-1.5 shadow-lg shadow-blue-900/30"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              {currentStep.hintAction}
            </motion.div>
          )}

          {voiceNotice && (
            <div className="absolute top-3.5 right-3.5 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-sm text-amber-200 text-[11px] border border-white/10">
              {voiceNotice}
            </div>
          )}
        </div>

        {/* Bottom Simulated Video Call Controls + Step Navigation */}
        <div className="pt-3 flex items-center justify-between gap-3 flex-wrap">
          <button
            type="button"
            onClick={() => goStep(stepIndex - 1)}
            disabled={stepIndex <= 0}
            className="h-9 px-3 rounded-lg bg-white/8 hover:bg-white/14 disabled:opacity-30 text-white/90 text-xs font-medium inline-flex items-center gap-1 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            上一步
          </button>

          {/* Simulated Meeting Controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMicMuted((m) => !m)}
              title={micMuted ? '取消静音' : '静音（示例）'}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                micMuted ? 'bg-rose-500/20 text-rose-400' : 'bg-white/12 hover:bg-white/20 text-white'
              }`}
            >
              {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setCamOff((c) => !c)}
              title={camOff ? '开启画面' : '关闭画面（示例）'}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                camOff ? 'bg-rose-500/20 text-rose-400' : 'bg-white/12 hover:bg-white/20 text-white'
              }`}
            >
              {camOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setShowCaptions((c) => !c)}
              title={showCaptions ? '隐藏字幕' : '显示字幕'}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                showCaptions ? 'bg-blue-500/25 text-[#93C5FD]' : 'bg-white/10 text-white/60 hover:bg-white/16'
              }`}
            >
              <Captions className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleClickTab('transcript')}
              title="查看实时转写"
              className="w-10 h-10 rounded-full bg-white/12 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
            >
              <MonitorUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              title="退出示例会议"
              className="h-10 px-4 rounded-full bg-[#EA5833] hover:bg-[#D44A27] text-white flex items-center justify-center transition-colors"
            >
              <PhoneOff className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (currentStep.id === 'done') {
                onComplete();
                onStartRealMeeting();
              } else {
                goStep(stepIndex + 1);
              }
            }}
            className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors shadow-sm shadow-blue-600/25"
          >
            {currentStep.id === 'done' ? '开始真实会议' : '下一步'}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* RIGHT PANEL: Real Interactive VAMX Demo Notepad */}
      <aside className="w-full lg:w-[440px] xl:w-[470px] h-[54vh] lg:h-full bg-[#F7F9FC] border-t lg:border-t-0 lg:border-l border-slate-200 flex flex-col shrink-0">
        {/* Progress hairline */}
        <div className="h-[3px] w-full bg-slate-200/70">
          <div
            className="h-full bg-[#2563EB] transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Notepad Header */}
        <div className="px-5 pt-3.5 pb-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-7 px-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 inline-flex items-center gap-1 text-xs transition-colors"
            title="返回首页"
          >
            <Home className="w-3.5 h-3.5" />
            <span>返回</span>
          </button>

          <div className="h-7 px-2.5 rounded-full bg-white border border-slate-200/80 shadow-2xs inline-flex items-center gap-2">
            <VoiceBars active={currentStep.id !== 'done'} colorClass="bg-emerald-500" />
            <span className="text-[11px] font-medium text-slate-600">
              {currentStep.id === 'done' ? '已结束' : '记录中'}
            </span>
            <button
              type="button"
              onClick={() => goStep(7)}
              className="w-4 h-4 rounded bg-slate-800 hover:bg-slate-700 flex items-center justify-center"
              title="结束并查看纪要"
            >
              <Square className="w-2 h-2 text-white fill-white" />
            </button>
          </div>
        </div>

        {/* Title & Tab Strip */}
        <div className="px-5 pt-1 pb-3 border-b border-slate-200/70 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[20px] font-bold text-slate-900 tracking-tight truncate">
              示例会议 · 跨境采购沟通
            </h2>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Tab: My Notes */}
            <div className="relative">
              <button
                type="button"
                onClick={() => handleClickTab('notes')}
                className={`relative z-10 h-8 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors border ${
                  rightTab === 'notes'
                    ? 'bg-white border-slate-300/90 text-slate-900 shadow-2xs'
                    : 'bg-transparent border-transparent text-slate-500 hover:bg-slate-200/50 hover:text-slate-900'
                }`}
              >
                <ClipboardList className="w-3.5 h-3.5" />
                我的笔记
              </button>
              {currentStep.id === 'back-to-notes' && (
                <>
                  <HandDrawnOval className="absolute -inset-1.5 w-[calc(100%+12px)] h-[calc(100%+12px)] z-20" />
                  <HandDrawnArrow
                    className="absolute -bottom-9 left-8 w-10 h-10 z-20"
                    d="M28 40 C 22 28, 18 18, 16 8"
                    head="M9 17 L 16 6 L 25 15"
                  />
                </>
              )}
            </div>

            {/* Tab: Transcript */}
            <div className="relative">
              <button
                type="button"
                onClick={() => handleClickTab('transcript')}
                className={`relative z-10 h-8 px-2.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors border ${
                  rightTab === 'transcript'
                    ? 'bg-white border-slate-300/90 text-slate-900 shadow-2xs'
                    : 'bg-transparent border-transparent text-slate-500 hover:bg-slate-200/50 hover:text-slate-900'
                }`}
              >
                <Quote className="w-3.5 h-3.5" />
                转写
                {displayedLines.length > 0 && (
                  <span className="text-[10px] font-mono text-emerald-600 tabular-nums">
                    {displayedLines.length}
                  </span>
                )}
              </button>
              {currentStep.id === 'open-transcript' && (
                <>
                  <HandDrawnOval className="absolute -inset-1.5 w-[calc(100%+12px)] h-[calc(100%+12px)] z-20" />
                  <HandDrawnArrow
                    className="absolute -bottom-9 left-6 w-10 h-10 z-20"
                    d="M26 40 C 22 28, 18 18, 15 8"
                    head="M8 17 L 15 6 L 24 15"
                  />
                </>
              )}
            </div>

            {/* Tab: AI Minutes */}
            <div className="relative">
              <button
                type="button"
                onClick={() => handleClickTab('minutes')}
                className={`relative z-10 h-8 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors border ${
                  rightTab === 'minutes'
                    ? 'bg-[#EEF4FF] border-blue-200 text-[#2563EB] shadow-2xs'
                    : 'bg-transparent border-transparent text-slate-500 hover:bg-slate-200/50 hover:text-slate-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                AI 纪要
              </button>
              {currentStep.id === 'open-minutes' && (
                <>
                  <HandDrawnOval className="absolute -inset-1.5 w-[calc(100%+12px)] h-[calc(100%+12px)] z-20" />
                  <HandDrawnArrow
                    className="absolute -bottom-9 left-6 w-10 h-10 z-20"
                    d="M26 40 C 22 28, 18 18, 16 8"
                    head="M9 17 L 16 6 L 25 15"
                  />
                </>
              )}
            </div>

            <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-slate-400">
              <Users className="w-3.5 h-3.5" />
              2
            </span>
          </div>
        </div>

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {rightTab === 'notes' && (
            <div className="space-y-3 h-full flex flex-col">
              {currentStep.id === 'type-notes' && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#EEF4FF] border border-blue-200/80 text-xs text-slate-700">
                  <span>在下方随手写两句关键词试试 👇</span>
                  <button
                    type="button"
                    onClick={handleInsertSampleNote}
                    className="px-2.5 py-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold whitespace-nowrap shrink-0 transition-colors"
                  >
                    填入示例笔记
                  </button>
                </div>
              )}

              <textarea
                ref={notesTextareaRef}
                value={manualNotes}
                onChange={(e) => handleNotesChange(e.target.value)}
                placeholder="在这里随手记几个关键词…&#10;例如：下周三发 500 件 / 单价 128 元 / 税点周五确认"
                className={`flex-1 min-h-[150px] w-full resize-none bg-transparent text-[14px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none rounded-xl transition-all ${
                  currentStep.id === 'type-notes'
                    ? 'p-3 bg-white border-2 border-[#2563EB] shadow-xs'
                    : 'p-1'
                }`}
              />

              {/* Show Ask VAMX conversation right inside notepad */}
              {askMessages.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-slate-200/70">
                  {askMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-slate-900 text-white ml-8'
                          : 'bg-white border border-slate-200 text-slate-800 mr-2 shadow-2xs'
                      }`}
                    >
                      {m.role === 'assistant' && (
                        <div className="text-[11px] font-semibold text-[#2563EB] inline-flex items-center gap-1 mb-1">
                          <Sparkles className="w-3 h-3" />
                          Ask VAMX
                        </div>
                      )}
                      <div className="whitespace-pre-wrap">{m.text}</div>
                      {m.quote && (
                        <div className="mt-2 pt-1.5 border-t border-slate-100 text-[11px] text-slate-400">
                          引用：{m.quote}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {rightTab === 'transcript' && (
            <div className="space-y-3">
              <div className="text-[11px] text-slate-400 flex items-center justify-between">
                <span>实时语音转写 · 中文</span>
                <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  正在识别
                </span>
              </div>

              {displayedLines.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  正在等待发言声音流入…
                </div>
              ) : (
                displayedLines.map((line) => (
                  <motion.div
                    key={line.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-start gap-2.5"
                  >
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums pt-1 w-10 shrink-0">
                      {line.time}
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-[11px] font-semibold text-[#2563EB]">
                        {line.speaker}
                      </div>
                      <div className="inline-block rounded-2xl rounded-tl-sm bg-[#EBF2FF] text-slate-800 px-3 py-2 text-[13px] leading-relaxed">
                        {line.text}
                      </div>
                    </div>
                  </motion.div>
                ))
              )}

              {visibleTranscriptCount < DEMO_TRANSCRIPT_SCRIPT.length && (
                <div className="pl-12 text-xs text-slate-400 inline-flex items-center gap-1">
                  <span>正在继续收音</span>
                  <span className="animate-pulse">•••</span>
                </div>
              )}
              <div ref={transcriptEndRef} />
            </div>
          )}

          {rightTab === 'minutes' && (
            <div className="space-y-4">
              {generatingMinutes ? (
                <div className="py-14 flex flex-col items-center justify-center gap-2.5 text-slate-500 text-xs">
                  <Sparkles className="w-5 h-5 text-[#2563EB] animate-pulse" />
                  <span>正在结合你的笔记与实时转写生成 AI 纪要…</span>
                </div>
              ) : (
                <>
                  <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 shadow-2xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#2563EB] inline-flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        AI 智能纪要（示例）
                      </span>
                      <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                        已关联原文
                      </span>
                    </div>

                    <div className="space-y-2 text-[12.5px] leading-relaxed text-slate-700">
                      <div className="font-semibold text-slate-900">核心结论</div>
                      <ul className="space-y-1.5 pl-4 list-disc">
                        <li>越南海防仓计划下周三前发运 <strong>500 件样品</strong></li>
                        <li>单价初步按 <strong>128 元</strong>核算（含加急空运费用）</li>
                        <li>最终税点由财务团队在 <strong>周五前</strong>确认</li>
                      </ul>
                    </div>

                    {manualNotes.trim() && (
                      <div className="pt-2 border-t border-slate-100 space-y-1 text-xs">
                        <div className="font-semibold text-slate-900">已融合你的随手笔记</div>
                        <p className="text-slate-600 bg-amber-50/70 border border-amber-100 rounded-lg px-2.5 py-2 whitespace-pre-wrap">
                          {manualNotes.trim()}
                        </p>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
                      <div className="font-semibold text-slate-900">待办清单</div>
                      <div className="flex items-center gap-2 text-slate-700">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>跟进海防仓 500 件样品发运</span>
                        <span className="ml-auto text-[11px] font-mono text-slate-400">下周三</span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-700">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>财务确认最终税点及含税单价</span>
                        <span className="ml-auto text-[11px] font-mono text-slate-400">本周五</span>
                      </div>
                    </div>
                  </div>

                  {/* Completion CTA Card */}
                  <div className="rounded-2xl bg-[#EEF4FF] border border-blue-200/80 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
                      <CheckCircle2 className="w-4 h-4 text-[#2563EB]" />
                      上手完成！核心 4 步已掌握
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      以后开会只需要：<strong>新建记录 → 随手记关键词 → 会中问 Ask VAMX → 会后一键出纪要</strong>。
                    </p>
                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          onComplete();
                          onStartRealMeeting();
                        }}
                        className="flex-1 h-9 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shadow-xs shadow-blue-600/20"
                      >
                        <Mic className="w-3.5 h-3.5" />
                        开始我的真实会议
                      </button>
                      <button
                        type="button"
                        onClick={resetTutorial}
                        className="h-9 px-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium inline-flex items-center gap-1 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        再看一遍
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Bottom Ask VAMX Bar with Quick Chips (mirrors Screenshot #8) */}
        <div className="p-3 pt-2 bg-white border-t border-slate-200/80 space-y-2">
          <div className="flex flex-col items-start gap-1">
            {QUICK_ASK_CHIPS.map((chip, idx) => {
              const highlightThis = currentStep.id === 'try-ask' && idx === 0;
              return (
                <div key={chip.id} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setRightTab('notes');
                      handleAsk(chip.label);
                    }}
                    className={`relative z-10 px-2.5 py-1 rounded-lg text-[12px] flex items-center gap-1.5 transition-colors ${
                      highlightThis
                        ? 'text-[#1D4ED8] font-semibold bg-[#EEF4FF]'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <Sparkles className="w-3 h-3 text-[#2563EB] shrink-0" />
                    {chip.label}
                  </button>
                  {highlightThis && (
                    <>
                      <HandDrawnOval className="absolute -inset-1.5 w-[calc(100%+12px)] h-[calc(100%+12px)] z-20" />
                      <HandDrawnArrow
                        className="absolute -top-9 left-16 w-9 h-9 z-20"
                        d="M30 6 C 24 16, 18 24, 14 36"
                        head="M6 27 L 13 38 L 23 30"
                      />
                    </>
                  )}
                </div>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setRightTab('notes');
              handleAsk(askInput);
            }}
            className={`h-10 pl-3.5 pr-1.5 rounded-full bg-white flex items-center gap-2 transition-all ${
              currentStep.id === 'try-ask'
                ? 'border-2 border-[#2563EB] shadow-xs'
                : 'border border-slate-200 focus-within:border-[#2563EB]'
            }`}
          >
            <input
              type="text"
              value={askInput}
              onChange={(e) => setAskInput(e.target.value)}
              placeholder="向 Ask VAMX 提问任何内容…"
              className="flex-1 bg-transparent text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none min-w-0"
            />
            <button
              type="submit"
              disabled={!askInput.trim()}
              className="h-7 w-7 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center disabled:opacity-30 shrink-0 transition-colors"
              aria-label="提问"
            >
              <Send className="w-3 h-3" />
            </button>
          </form>
        </div>
      </aside>
    </div>
  );
};
