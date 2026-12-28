import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download } from 'lucide-react';

export function buildRoomJoinUrl(inviteCode: string, roomId?: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://vamx.example';
  const params = new URLSearchParams();
  params.set('join', inviteCode);
  if (roomId) params.set('room', roomId);
  return `${origin}/?${params.toString()}`;
}

export function extractInviteCodeFromQrPayload(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Direct 6-digit code
  if (/^\d{6}$/.test(trimmed)) {
    return trimmed;
  }

  // URL query param (?join=XXXXXX or ?code=XXXXXX)
  try {
    const url = new URL(trimmed);
    const join = url.searchParams.get('join') || url.searchParams.get('code');
    if (join && /^\d{6}$/.test(join.trim())) {
      return join.trim();
    }
  } catch {
    // Not a full URL; check JSON or regex fallback
  }

  // JSON payload fallback {"inviteCode":"842916"}
  try {
    const parsed = JSON.parse(trimmed) as { inviteCode?: string; code?: string; join?: string };
    const candidate = parsed.inviteCode || parsed.code || parsed.join;
    if (candidate && /^\d{6}$/.test(String(candidate).trim())) {
      return String(candidate).trim();
    }
  } catch {
    // ignore
  }

  // Extract first 6-digit token
  const match = trimmed.match(/\b(\d{6})\b/);
  return match ? match[1] : null;
}

interface QrCodeDisplayProps {
  value: string;
  size?: number;
  downloadFilename?: string;
  downloadLabel?: string;
}

export const QrCodeDisplay: React.FC<QrCodeDisplayProps> = ({
  value,
  size = 180,
  downloadFilename,
  downloadLabel,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 2,
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [value, size]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = downloadFilename || 'vamx-room-qr.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="inline-flex flex-col items-center gap-2">
      <div
        style={{ width: size, height: size }}
        className="rounded-xl bg-white border border-slate-200 p-2 flex items-center justify-center overflow-hidden"
      >
        {dataUrl ? (
          <img
            src={dataUrl}
            alt="VAMX Room QR Code"
            className="w-full h-full object-contain"
          />
        ) : (
          <div className="w-full h-full bg-slate-50 rounded-lg" />
        )}
      </div>
      {downloadLabel && dataUrl && (
        <button
          type="button"
          onClick={handleDownload}
          className="h-8 px-3 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg inline-flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" />
          {downloadLabel}
        </button>
      )}
    </div>
  );
};
