
'use client';

import { useEffect, useId } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import {
  Lock,
  ArrowLeft,
  Phone,
  Mail,
  X,
} from 'lucide-react';

interface RegistrationClosedModalProps {
  isOpen: boolean;
  onClose?: () => void;
  tahunAjaran?: string;
  forceRedirectHome?: boolean;
  customTitle?: string;
  customDescription?: string;
}

export default function RegistrationClosedModal({
  isOpen,
  onClose,
  tahunAjaran = '2026/2027',
  forceRedirectHome = false,
  customTitle,
  customDescription,
}: RegistrationClosedModalProps) {
  const router = useRouter();
  const titleId = useId();
  const descriptionId = useId();

  const canClose = !forceRedirectHome && !!onClose;

  const handleReturnHome = () => {
    onClose?.();
    router.push('/');
  };

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && canClose) {
        onClose?.();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, canClose, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6">

          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={canClose ? onClose : undefined}
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
          />

          {/* Modal */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descriptionId}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="relative z-10 w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="p-5 sm:p-7">

              {/* Header */}
              <div className="mb-5 flex items-start justify-between">
                <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400">
                  <Lock className="h-6 w-6" strokeWidth={1.8} />
                </div>

                {canClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Tutup pemberitahuan"
                    className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                )}
              </div>

              {/* Title */}
              <div className="mb-4">
                <h3
                  id={titleId}
                  className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-2xl"
                >
                  {customTitle || 'Pendaftaran Ditutup'}
                </h3>

                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  SPMB Tahun Ajaran {tahunAjaran}
                </p>
              </div>

              {/* Description */}
              <div
                id={descriptionId}
                className="space-y-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300"
              >
                <p>
                  {customDescription ||
                    'Mohon maaf, pendaftaran siswa baru SMK Muhammadiyah Sekampung saat ini belum dibuka atau telah berakhir.'}
                </p>

                <p>
                  Silakan kunjungi halaman beranda secara berkala untuk
                  mendapatkan informasi pendaftaran terbaru.
                </p>
              </div>

              {/* Contact Information */}
              <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-800">
                <h4 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Kontak Panitia SPMB
                </h4>

                <div className="space-y-2.5">
                  <a
                    href="tel:+6281377653555"
                    className="flex items-center gap-2.5 text-sm text-slate-600 transition-colors hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-400"
                  >
                    <Phone className="h-4 w-4 shrink-0" />
                    <span>0813-7765-3555</span>
                  </a>

                  <a
                    href="mailto:smkmuhsekampung@gmail.com"
                    className="flex items-center gap-2.5 text-sm text-slate-600 transition-colors hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-400"
                  >
                    <Mail className="h-4 w-4 shrink-0" />
                    <span className="break-all">
                      smkmuhsekampung@gmail.com
                    </span>
                  </a>
                </div>
              </div>

              {/* Action */}
              <div className="mt-6">
                <button
                  type="button"
                  onClick={canClose ? onClose : handleReturnHome}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 dark:bg-emerald-600 dark:hover:bg-emerald-700 cursor-pointer"
                >
                  {!canClose && <ArrowLeft className="h-4 w-4" />}

                  {canClose
                    ? 'Tutup Pemberitahuan'
                    : 'Kembali ke Beranda'}
                </button>
              </div>

            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
