import React, { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ImageUp,
  QrCode,
  ScanLine,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import {
  QrCodeDisplay,
  buildRoomJoinUrl,
  extractInviteCodeFromQrPayload,
} from './QrCodeDisplay';

interface QrScannerPanelProps {
  roomName: string;
  roomId: string;
  inviteCode: string;
  onDecodedCode: (code: string, sourceLabel: string) => void;
}

export const QrScannerPanel: React.FC<QrScannerPanelProps> = ({
  roomName,
  roomId,
  inviteCode,
  onDecodedCode,
}) => {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastScannedResult, setLastScannedResult] = useState<string | null>(null);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const handleQrText = (rawText: string, sourceType: 'camera' | 'image' | 'sample') => {
    const code = extractInviteCodeFromQrPayload(rawText);
    if (!code) {
      setScanError(t.audience.qrInvalidPayload);
      return;
    }
    setScanError(null);
    setLastScannedResult(code);
    stopCamera();
    const label =
      sourceType === 'camera'
        ? t.audience.qrSourceCamera
        : sourceType === 'image'
        ? t.audience.qrSourceImage
        : t.audience.qrSourceSample;
    onDecodedCode(code, label);
  };

  const scanVideoFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const result = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'dontInvert',
        });
        if (result && result.data) {
          handleQrText(result.data, 'camera');
          return;
        }
      }
    }
    rafRef.current = requestAnimationFrame(scanVideoFrame);
  };

  const startCamera = async () => {
    setScanError(null);
    setLastScannedResult(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setScanError(t.audience.qrCameraUnsupported);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current
            .play()
            .then(() => {
              rafRef.current = requestAnimationFrame(scanVideoFrame);
            })
            .catch(() => {
              setScanError(t.audience.qrCameraDenied);
              stopCamera();
            });
        }
      }, 60);
    } catch {
      setScanError(t.audience.qrCameraDenied);
      stopCamera();
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = canvasRef.current || document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          setScanError(t.audience.qrImageDecodeFailed);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (!decoded || !decoded.data) {
          setScanError(t.audience.qrImageDecodeFailed);
          return;
        }
        handleQrText(decoded.data, 'image');
      };
      img.onerror = () => setScanError(t.audience.qrImageDecodeFailed);
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  const roomJoinUrl = buildRoomJoinUrl(inviteCode, roomId);

  return (
    <div className="space-y-3">
      {/* Camera / Image Scan Controls */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={cameraActive ? stopCamera : startCamera}
          className={`h-9 px-3 text-xs font-medium rounded-lg border inline-flex items-center justify-center gap-1.5 transition-colors ${
            cameraActive
              ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
              : 'bg-[#2563EB] border-[#2563EB] text-white hover:bg-[#1D4ED8]'
          }`}
        >
          {cameraActive ? (
            <>
              <CameraOff className="w-3.5 h-3.5" />
              {t.audience.qrStopCamera}
            </>
          ) : (
            <>
              <Camera className="w-3.5 h-3.5" />
              {t.audience.qrStartCamera}
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="h-9 px-3 text-xs font-medium bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors"
        >
          <ImageUp className="w-3.5 h-3.5" />
          {t.audience.qrUploadImage}
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleImageUpload}
          className="hidden"
        />
      </div>

      {/* Live Camera Viewport */}
      {cameraActive && (
        <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-300 aspect-[4/3]">
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="w-44 h-44 border-2 border-blue-400 rounded-xl shadow-[0_0_0_9999px_rgba(15,23,42,0.45)] flex items-center justify-center">
              <ScanLine className="w-6 h-6 text-blue-300" />
            </div>
          </div>
          <div className="absolute bottom-2 inset-x-0 text-center text-[11px] text-white/90">
            {t.audience.qrScanningHint}
          </div>
        </div>
      )}

      <canvas ref={canvasRef} className="hidden" />

      {scanError && (
        <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
          {scanError}
        </div>
      )}

      {lastScannedResult && (
        <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            {t.audience.qrDecodedSuccess}: <span className="font-mono font-semibold">{lastScannedResult}</span>
          </span>
        </div>
      )}

      {/* Room QR Code Preview & 1-Click Test */}
      <div className="p-3.5 rounded-xl bg-[#F6F8FC] border border-slate-200/80 flex flex-col sm:flex-row items-center gap-4">
        <QrCodeDisplay
          value={roomJoinUrl}
          size={112}
          downloadFilename={`VAMX-${inviteCode}.png`}
          downloadLabel={t.audience.qrDownloadPng}
        />
        <div className="flex-1 space-y-2 text-center sm:text-left">
          <div className="text-xs font-semibold text-slate-900 flex items-center justify-center sm:justify-start gap-1.5">
            <QrCode className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>{roomName}</span>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            {t.audience.qrPreviewDesc}
          </p>
          <button
            type="button"
            onClick={() => handleQrText(roomJoinUrl, 'sample')}
            className="h-8 px-3 text-xs font-medium bg-white border border-slate-200 hover:border-blue-300 hover:text-[#2563EB] text-slate-700 rounded-lg transition-colors"
          >
            {t.audience.qrSimulateScanBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
