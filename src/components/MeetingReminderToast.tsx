import React from 'react';
import { Bell, Mic, Languages, X } from 'lucide-react';

export interface MeetingReminderPayload {
  id: string;
  title: string;
  subtitle: string;
  sourceApp?: string;
  isPreview?: boolean;
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  try {
    if (typeof window === 'undefined' || !('Notification' in window) || !window.Notification) {
      return 'unsupported';
    }
    return window.Notification.permission;
  } catch {
    return 'unsupported';
  }
}

export function sendBrowserMeetingNotification(
  title: string,
  body: string,
  onClick?: () => void
): boolean {
  try {
    if (typeof window === 'undefined' || !('Notification' in window) || !window.Notification) {
      return false;
    }
    if (window.Notification.permission !== 'granted') return false;
    const n = new window.Notification(title, {
      body,
      tag: 'vamx-meeting-reminder',
    });
    if (onClick) {
      n.onclick = () => {
        try {
          window.focus();
        } catch {
          // ignore focus restrictions in iframes
        }
        onClick();
        n.close();
      };
    }
    return true;
  } catch {
    return false;
  }
}

interface MeetingReminderToastProps {
  reminder: MeetingReminderPayload | null;
  onStartRecording: (reminder: MeetingReminderPayload) => void;
  onOpenRealtimeTranslate: (reminder: MeetingReminderPayload) => void;
  onDismiss: (id: string) => void;
}

export const MeetingReminderToast: React.FC<MeetingReminderToastProps> = ({
  reminder,
  onStartRecording,
  onOpenRealtimeTranslate,
  onDismiss,
}) => {
  if (!reminder) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 right-4 z-[90] w-[364px] max-w-[calc(100vw-2rem)] rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-[0_18px_48px_rgba(15,23,42,0.16)] p-3.5 animate-in fade-in slide-in-from-top-2 duration-200"
    >
      <div className="flex items-start gap-3">
        <div className="relative w-9 h-9 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0 shadow-xs">
          <Bell className="w-4 h-4" />
          <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-white animate-pulse" />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[13px] font-semibold text-slate-900 truncate">
                  {reminder.title}
                </span>
                {reminder.isPreview && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-medium shrink-0">
                    预览
                  </span>
                )}
              </div>
              <div className="text-[11.5px] text-slate-500 mt-0.5 truncate">
                {reminder.subtitle}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onDismiss(reminder.id)}
              aria-label="关闭提醒"
              className="w-6 h-6 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center shrink-0 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onStartRecording(reminder)}
              className="h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Mic className="w-3.5 h-3.5" />
              启用VAMX记录
            </button>
            <button
              type="button"
              onClick={() => onOpenRealtimeTranslate(reminder)}
              className="h-8 px-3 rounded-lg bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Languages className="w-3.5 h-3.5" />
              记录并翻译
            </button>
            <button
              type="button"
              onClick={() => onDismiss(reminder.id)}
              className="h-8 px-2.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 text-xs font-medium transition-colors whitespace-nowrap"
            >
              暂不处理
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
