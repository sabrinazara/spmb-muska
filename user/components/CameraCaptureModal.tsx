'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import {
  Camera,
  X,
  RefreshCw,
  Check,
  SwitchCamera,
  AlertCircle,
  Loader2,
  Smartphone,
} from 'lucide-react';

interface CameraCaptureModalProps {
  isOpen: boolean;
  jenisDokumen: string;
  onClose: () => void;
  onCaptureComplete: (file: File) => void;
  onFallbackNativeCamera: () => void;
}

export default function CameraCaptureModal({
  isOpen,
  jenisDokumen,
  onClose,
  onCaptureComplete,
  onFallbackNativeCamera,
}: CameraCaptureModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<'environment' | 'user'>(
    jenisDokumen === 'PAS_FOTO' ? 'user' : 'environment',
  );
  const [startingCamera, setStartingCamera] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const clearCapturedPreview = useCallback(() => {
    setCapturedPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    setCapturedBlob(null);
  }, []);

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCameraStream();
      setCameraError(null);
      setStartingCamera(true);

      if (typeof navigator === 'undefined' || typeof navigator.mediaDevices?.getUserMedia !== 'function') {
        setStartingCamera(false);
        setCameraError(
          'Live camera browser tidak tersedia pada koneksi/perangkat ini. Gunakan tombol "Kamera Bawaan HP" di bawah.',
        );
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: mode },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            },
            audio: false,
          });
        } catch {
          // Fallback constraint yang lebih longgar untuk perangkat lama
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: mode },
            audio: false,
          });
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch (err: unknown) {
        const errName = (err as { name?: string })?.name || '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          setCameraError(
            'Izin akses kamera ditolak. Izinkan kamera di pengaturan browser atau gunakan "Kamera Bawaan HP".',
          );
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          setCameraError(
            'Kamera tidak ditemukan pada perangkat ini. Silakan gunakan upload file atau kamera bawaan HP.',
          );
        } else {
          setCameraError(
            'Gagal mengaktifkan kamera browser. Anda tetap bisa memakai tombol "Kamera Bawaan HP".',
          );
        }
      } finally {
        setStartingCamera(false);
      }
    },
    [stopCameraStream],
  );

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    const preferred = jenisDokumen === 'PAS_FOTO' ? 'user' : 'environment';

    const init = async () => {
      if (cancelled) return;
      await startCamera(preferred);
    };
    void init();

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [isOpen, jenisDokumen, startCamera, stopCameraStream]);

  const handleToggleCamera = () => {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextMode);
    clearCapturedPreview();
    startCamera(nextMode);
  };

  const handleTakeSnapshot = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Video kamera belum siap. Tunggu sebentar lalu coba lagi.');
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Jika pakai kamera depan, hasil foto tidak di-mirror untuk teks agar OCR tetap terbaca normal
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        stopCameraStream();
        clearCapturedPreview();
        const url = URL.createObjectURL(blob);
        setCapturedBlob(blob);
        setCapturedPreviewUrl(url);
      },
      'image/jpeg',
      0.92,
    );
  };

  const handleRetake = () => {
    clearCapturedPreview();
    startCamera(facingMode);
  };

  const handleConfirmPhoto = () => {
    if (!capturedBlob) return;
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const capturedFile = new File([capturedBlob], `kamera-${jenisDokumen.toLowerCase()}-${timestamp}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
    stopCameraStream();
    onCaptureComplete(capturedFile);
    onClose();
  };

  const handleClose = () => {
    stopCameraStream();
    clearCapturedPreview();
    onClose();
  };

  if (!isOpen) return null;

  const isPasFoto = jenisDokumen === 'PAS_FOTO';

  return (
    <div
      onClick={handleClose}
      className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-200"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-white dark:bg-slate-950 rounded-2xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-y-auto flex flex-col max-h-[92dvh]"
      >
        {/* Header Modal */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                Ambil Foto Dokumen ({jenisDokumen.replace(/_/g, ' ')})
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Pastikan pencahayaan terang dan tulisan dokumen terlihat jelas
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 transition cursor-pointer shrink-0"
            aria-label="Tutup Kamera"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Viewport Kamera / Hasil Jepretan */}
        <div className="relative bg-slate-950 w-full aspect-[4/3] sm:aspect-video flex items-center justify-center overflow-hidden">
          {capturedPreviewUrl ? (
            <img
              src={capturedPreviewUrl}
              alt="Hasil Tangkapan Kamera"
              className="w-full h-full object-contain"
            />
          ) : cameraError ? (
            <div className="p-6 text-center max-w-sm space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">{cameraError}</p>
              <button
                type="button"
                onClick={() => {
                  handleClose();
                  onFallbackNativeCamera();
                }}
                className="w-full px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>Buka Kamera Bawaan HP</span>
              </button>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
              />

              {/* Overlay Panduan Framing */}
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-5 sm:p-8">
                <div
                  className={`relative border-2 border-dashed border-emerald-400/80 rounded-xl shadow-[0_0_0_9999px_rgba(2,6,23,0.38)] ${
                    isPasFoto ? 'w-40 h-52 sm:w-48 sm:h-60' : 'w-full max-w-md h-full max-h-56 sm:max-h-64'
                  }`}
                >
                  <div className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap bg-slate-900/80 text-emerald-300 text-[10px] sm:text-[11px] font-semibold px-2.5 py-0.5 rounded-full">
                    {isPasFoto ? 'Posisikan Wajah di Tengah Bingkai' : 'Posisikan Dokumen di Dalam Bingkai'}
                  </div>
                </div>
              </div>

              {startingCamera && (
                <div className="absolute inset-0 bg-slate-950/75 flex flex-col items-center justify-center gap-2 text-white">
                  <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
                  <span className="text-xs font-medium">Menyalakan kamera...</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Kontrol Kamera / Konfirmasi Foto */}
        <div className="p-4 sm:p-5 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-100 dark:border-slate-800">
          {capturedPreviewUrl ? (
            <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={handleRetake}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Foto Ulang</span>
              </button>

              <button
                type="button"
                onClick={handleConfirmPhoto}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-md inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>Gunakan Foto & Scan AI OCR</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={handleToggleCamera}
                  disabled={startingCamera || Boolean(cameraError)}
                  className="px-3 py-2.5 sm:py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  title="Ganti Kamera Depan / Belakang"
                >
                  <SwitchCamera className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="truncate">
                    {facingMode === 'environment' ? 'Kamera Belakang' : 'Kamera Depan'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    onFallbackNativeCamera();
                  }}
                  className="px-3 py-2.5 sm:py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  title="Buka Aplikasi Kamera Bawaan HP"
                >
                  <Smartphone className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Kamera HP</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleTakeSnapshot}
                disabled={startingCamera || Boolean(cameraError)}
                className="w-full sm:w-auto px-5 py-3 sm:py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-sm font-bold shadow-md inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-4 h-4" />
                <span>Ambil Foto</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
