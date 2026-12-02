'use client';

import { useRef } from 'react';
import {
    Award,
    BookOpen,
    CheckCircle2,
    Clock,
    Compass,
    FileCheck2,
    GraduationCap,
    MessageSquareText,
    Printer,
    ShieldCheck,
    UserCheck,
    XCircle,
} from 'lucide-react';
import type { CbtAssessmentData, CbtKelulusanStatus, CbtProgressStatus } from '@/lib/cbt-api';

export interface CbtStudentInfo {
    namaLengkap?: string | null;
    nomorPendaftaran?: string | null;
    nisn?: string | null;
    sekolahAsal?: string | null;
    jurusanPilihan?: string | null;
}

interface CbtResultCardProps {
    assessment?: CbtAssessmentData | null;
    studentInfo?: CbtStudentInfo;
    tahunAjaran?: string;
    title?: string;
    enablePrintButton?: boolean;
}

const PROGRESS_STEPS: Array<{
    key: CbtProgressStatus;
    label: string;
    sublabel: string;
}> = [
    {
        key: 'BELUM_TES',
        label: 'Belum Tes CBT',
        sublabel: 'Menunggu pelaksanaan tes',
    },
    {
        key: 'MENUNGGU_PENILAIAN',
        label: 'Menunggu Penilaian Guru',
        sublabel: 'Koreksi oleh tim penguji',
    },
    {
        key: 'SELESAI',
        label: 'Hasil Keluar',
        sublabel: 'Nilai resmi dipublikasikan',
    },
];

const STATUS_INDEX: Record<CbtProgressStatus, number> = {
    BELUM_TES: 0,
    MENUNGGU_PENILAIAN: 1,
    SELESAI: 2,
};

function getKelulusanMeta(status?: CbtKelulusanStatus) {
    switch (status) {
        case 'LULUS_PILIHAN_1':
            return {
                label: 'LULUS PILIHAN 1',
                desc: 'Diterima pada Kompetensi Keahlian Pilihan Pertama',
                badgeClass:
                    'bg-emerald-600 text-white border-emerald-700',
                boxClass:
                    'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100',
                isPassed: true,
            };
        case 'LULUS_PILIHAN_2':
            return {
                label: 'LULUS PILIHAN 2 / REKOMENDASI',
                desc: 'Diterima pada Kompetensi Keahlian Pilihan 2 / Rekomendasi Tim Penguji',
                badgeClass:
                    'bg-teal-600 text-white border-teal-700',
                boxClass:
                    'bg-teal-50/80 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-100',
                isPassed: true,
            };
        case 'TIDAK_LULUS':
            return {
                label: 'TIDAK LULUS',
                desc: 'Belum memenuhi standar kelulusan kompetensi keahlian pada seleksi ini',
                badgeClass:
                    'bg-rose-600 text-white border-rose-700',
                boxClass:
                    'bg-rose-50/80 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-100',
                isPassed: false,
            };
        default:
            return {
                label: 'BELUM DINILAI',
                desc: 'Keputusan akhir menunggu finalisasi Tim Penguji CBT',
                badgeClass:
                    'bg-slate-600 text-white border-slate-700',
                boxClass:
                    'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100',
                isPassed: false,
            };
    }
}

export default function CbtResultCard({
    assessment,
    studentInfo,
    tahunAjaran = '2026/2027',
    title = 'Transparansi Hasil & Progres Seleksi CBT',
    enablePrintButton = true,
}: CbtResultCardProps) {
    const printRef = useRef<HTMLDivElement>(null);

    const activeStatus: CbtProgressStatus = assessment?.statusProgres ?? 'BELUM_TES';
    const activeIndex = STATUS_INDEX[activeStatus] ?? 0;
    const kkm = assessment?.kkm ?? 75;
    const nilaiAkhir = assessment?.nilaiAkhir ?? 0;
    const meetsKkm = nilaiAkhir >= kkm;
    const kelulusanMeta = getKelulusanMeta(assessment?.statusKelulusan);

    const formattedDinilaiPada = assessment?.dinilaiPada
        ? new Date(assessment.dinilaiPada).toLocaleDateString('id-ID', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
          })
        : new Date().toLocaleDateString('id-ID', {
              day: 'numeric',
              month: 'long',
              year: 'numeric',
          });

    const handlePrintProof = () => {
        const el = printRef.current;
        if (el) {
            el.setAttribute('data-active-cbt-print', 'true');
        }
        document.body.classList.add('printing-cbt-proof');

        let cleaned = false;
        const cleanup = () => {
            if (cleaned) return;
            cleaned = true;
            document.body.classList.remove('printing-cbt-proof');
            if (el) {
                el.removeAttribute('data-active-cbt-print');
            }
            window.removeEventListener('afterprint', cleanup);
        };

        window.addEventListener('afterprint', cleanup);
        setTimeout(() => {
            window.print();
            setTimeout(cleanup, 1200);
        }, 60);
    };

    const acceptedJurusan =
        assessment?.jurusanDiterima?.trim() || studentInfo?.jurusanPilihan || '-';

    return (
        <div
            ref={printRef}
            id="cbt-print-area"
            className="bg-white dark:bg-slate-950 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-7 shadow-sm space-y-6"
        >
            {/* KOP CETAK KHUSUS SAAT PRINT */}
            <div className="hidden print:flex items-center gap-4 pb-4 border-b-2 border-slate-900">
                <img
                    src="/logo.png"
                    alt="Logo SMK Muska"
                    className="w-16 h-16 object-contain"
                    onError={(e) => {
                        e.currentTarget.src = '/logo.svg';
                    }}
                />
                <div className="flex-1 text-center space-y-0.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                        Majelis Pendidikan Dasar dan Menengah Muhammadiyah
                    </div>
                    <div className="text-lg font-black tracking-wide text-slate-950">
                        SMK MUHAMMADIYAH SEKAMPUNG
                    </div>
                    <div className="text-[10px] text-slate-600">
                        Bukti Resmi Hasil Penilaian Seleksi CBT &amp; Kelulusan SPMB TA {tahunAjaran}
                    </div>
                </div>
            </div>

            {/* HEADER CARD */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800 print:border-slate-300">
                <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 print:hidden">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Sistem Penilaian CBT Transparan</span>
                    </div>
                    <h3 className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                        <GraduationCap className="w-5 h-5 text-emerald-600 shrink-0 print:hidden" />
                        <span>{title}</span>
                    </h3>
                </div>

                {/* REALTIME STATUS BADGE */}
                <div className="flex items-center gap-2">
                    <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-extrabold border ${
                            activeStatus === 'SELESAI'
                                ? 'bg-emerald-600 text-white border-emerald-700'
                                : activeStatus === 'MENUNGGU_PENILAIAN'
                                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                        }`}
                    >
                        {activeStatus === 'SELESAI' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                            <Clock className="w-3.5 h-3.5" />
                        )}
                        <span>{PROGRESS_STEPS[activeIndex].label}</span>
                    </span>
                </div>
            </div>

            {/* RINGKASAN BIODATA KHUSUS CETAK */}
            {studentInfo && (
                <div className="hidden print:grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-300 text-xs">
                    <div>
                        <span className="text-[10px] uppercase font-bold text-slate-500 block">Nama Calon Siswa</span>
                        <span className="font-bold text-slate-950">{studentInfo.namaLengkap || '-'}</span>
                    </div>
                    <div>
                        <span className="text-[10px] uppercase font-bold text-slate-500 block">No. Pendaftaran / NISN</span>
                        <span className="font-mono font-bold text-slate-950">
                            {studentInfo.nomorPendaftaran || '-'} / {studentInfo.nisn || '-'}
                        </span>
                    </div>
                    <div>
                        <span className="text-[10px] uppercase font-bold text-slate-500 block">Asal Sekolah</span>
                        <span className="font-semibold text-slate-900">{studentInfo.sekolahAsal || '-'}</span>
                    </div>
                    <div>
                        <span className="text-[10px] uppercase font-bold text-slate-500 block">Pilihan Jurusan Awal</span>
                        <span className="font-semibold text-slate-900">{studentInfo.jurusanPilihan || '-'}</span>
                    </div>
                </div>
            )}

            {/* 3-STEP REALTIME PROGRESS STEPPER */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 print:hidden">
                {PROGRESS_STEPS.map((step, idx) => {
                    const isCompleted = idx < activeIndex || (idx === activeIndex && activeStatus === 'SELESAI');
                    const isCurrent = idx === activeIndex && activeStatus !== 'SELESAI';
                    return (
                        <div
                            key={step.key}
                            className={`p-3.5 rounded-2xl border transition flex items-start gap-3 ${
                                isCompleted
                                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/80'
                                    : isCurrent
                                    ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800/80'
                                    : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 opacity-75'
                            }`}
                        >
                            <div
                                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold shrink-0 mt-0.5 ${
                                    isCompleted
                                        ? 'bg-emerald-600 text-white'
                                        : isCurrent
                                        ? 'bg-amber-500 text-white'
                                        : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                                }`}
                            >
                                {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                            </div>
                            <div className="min-w-0">
                                <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                                    {step.label}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {step.sublabel}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* JIKA BELUM SELESAI */}
            {activeStatus !== 'SELESAI' ? (
                <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-600 dark:text-slate-300 flex items-start gap-3">
                    <Clock className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                        <div className="font-bold text-slate-900 dark:text-white">
                            {activeStatus === 'MENUNGGU_PENILAIAN'
                                ? 'Tes CBT Anda Sedang Dinilai oleh Guru Penguji'
                                : 'Hasil Penilaian CBT Belum Tersedia'}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                            {activeStatus === 'MENUNGGU_PENILAIAN'
                                ? 'Nilai tes Akademik, Minat Kejuruan, dan Wawancara/BTQ sedang dalam tahap evaluasi dan finalisasi. Rincian nilai resmi akan otomatis tampil di sini setelah berstatus Hasil Keluar.'
                                : 'Silakan selesaikan tahapan verifikasi berkas serta ikuti Tes CBT dan Wawancara/BTQ sesuai jadwal pada Kartu Peserta Ujian Anda.'}
                        </p>
                    </div>
                </div>
            ) : (
                /* JIKA STATUS == SELESAI: TAMPILKAN RINCIAN TRANSPARANSI LENGKAP */
                <div className="space-y-5">
                    {/* 3 KOMPONEN NILAI */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                <span>Nilai Akademik</span>
                                <BookOpen className="w-4 h-4 text-emerald-600 print:hidden" />
                            </div>
                            <div className="flex items-baseline gap-1.5">
                                <span className="text-2xl font-black font-mono text-slate-900 dark:text-white">
                                    {assessment?.nilaiAkademik ?? 0}
                                </span>
                                <span className="text-xs text-slate-400">/ 100</span>
                            </div>
                        </div>

                        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                <span>Minat Kejuruan</span>
                                <Compass className="w-4 h-4 text-emerald-600 print:hidden" />
                            </div>
                            <div className="flex items-baseline gap-1.5">
                                <span className="text-2xl font-black font-mono text-slate-900 dark:text-white">
                                    {assessment?.nilaiMinatKejuruan ?? 0}
                                </span>
                                <span className="text-xs text-slate-400">/ 100</span>
                            </div>
                        </div>

                        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                <span>Wawancara &amp; BTQ</span>
                                <UserCheck className="w-4 h-4 text-emerald-600 print:hidden" />
                            </div>
                            <div className="flex items-baseline gap-1.5">
                                <span className="text-2xl font-black font-mono text-slate-900 dark:text-white">
                                    {assessment?.nilaiWawancaraBtq ?? 0}
                                </span>
                                <span className="text-xs text-slate-400">/ 100</span>
                            </div>
                        </div>
                    </div>

                    {/* NILAI AKHIR VS KKM & STATUS KELULUSAN */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* NILAI AKHIR VS KKM */}
                        <div
                            className={`p-5 rounded-2xl border space-y-3 ${
                                meetsKkm
                                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                                    : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800'
                            }`}
                        >
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                                    Nilai Akhir vs KKM ({kkm})
                                </span>
                                <span
                                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                                        meetsKkm
                                            ? 'bg-emerald-600 text-white'
                                            : 'bg-rose-600 text-white'
                                    }`}
                                >
                                    {meetsKkm ? 'Memenuhi Batas Lulus' : 'Di Bawah Batas KKM'}
                                </span>
                            </div>

                            <div className="flex items-end justify-between">
                                <div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Nilai Akhir Rata-rata
                                    </div>
                                    <div
                                        className={`text-3xl font-black font-mono ${
                                            meetsKkm
                                                ? 'text-emerald-700 dark:text-emerald-400'
                                                : 'text-rose-700 dark:text-rose-400'
                                        }`}
                                    >
                                        {nilaiAkhir}
                                    </div>
                                </div>
                                <div className="text-right">
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Batas Minimal Lulus (KKM)
                                    </div>
                                    <div className="text-xl font-extrabold font-mono text-slate-800 dark:text-slate-200">
                                        {kkm}
                                    </div>
                                </div>
                            </div>

                            <div className="w-full h-2.5 rounded-full bg-white dark:bg-slate-800 overflow-hidden border border-slate-200/60 dark:border-slate-700">
                                <div
                                    className={`h-full rounded-full ${
                                        meetsKkm ? 'bg-emerald-600' : 'bg-rose-600'
                                    }`}
                                    style={{ width: `${Math.min(100, Math.max(0, nilaiAkhir))}%` }}
                                />
                            </div>
                        </div>

                        {/* STATUS KELULUSAN & JURUSAN DITERIMA */}
                        <div className={`p-5 rounded-2xl border space-y-3 ${kelulusanMeta.boxClass}`}>
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-extrabold uppercase tracking-wider opacity-80">
                                    Status Kelulusan &amp; Jurusan
                                </span>
                                <span
                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${kelulusanMeta.badgeClass}`}
                                >
                                    {kelulusanMeta.isPassed ? (
                                        <Award className="w-3 h-3" />
                                    ) : (
                                        <XCircle className="w-3 h-3" />
                                    )}
                                    <span>{kelulusanMeta.label}</span>
                                </span>
                            </div>

                            <div className="space-y-1">
                                <div className="text-[11px] opacity-75">
                                    {kelulusanMeta.isPassed
                                        ? 'Jurusan Diterima Resmi:'
                                        : 'Jurusan / Rekomendasi Tim Penguji:'}
                                </div>
                                <div className="text-base sm:text-lg font-black leading-snug">
                                    {acceptedJurusan}
                                </div>
                                {studentInfo?.jurusanPilihan &&
                                    assessment?.jurusanDiterima &&
                                    studentInfo.jurusanPilihan !== assessment.jurusanDiterima && (
                                        <div className="text-[11px] opacity-80">
                                            Pilihan Awal: {studentInfo.jurusanPilihan}
                                        </div>
                                    )}
                            </div>

                            <p className="text-[11px] opacity-85">{kelulusanMeta.desc}</p>
                        </div>
                    </div>

                    {/* CATATAN EVALUASI GURU */}
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
                        <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                            <MessageSquareText className="w-4 h-4 text-emerald-600 print:hidden" />
                            <span>Catatan Evaluasi dari Guru Penguji:</span>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed italic">
                            {assessment?.catatanGuru
                                ? `"${assessment.catatanGuru}"`
                                : 'Calon siswa telah menyelesaikan rangkaian tes seleksi CBT dan wawancara/BTQ sesuai standar penilaian SPMB.'}
                        </p>
                    </div>

                    {/* FOOTER AKUNTABILITAS & TOMBOL CETAK */}
                    <div className="pt-4 border-t border-slate-200 dark:border-slate-800 print:border-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                            <FileCheck2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>
                                Dinilai pada <strong className="text-slate-900 dark:text-white">{formattedDinilaiPada}</strong> oleh{' '}
                                <strong className="text-slate-900 dark:text-white">Tim Penguji CBT</strong>
                                {assessment?.dinilaiOleh?.nama ? ` (${assessment.dinilaiOleh.nama})` : ''}
                            </span>
                        </div>

                        {enablePrintButton && (
                            <button
                                type="button"
                                onClick={handlePrintProof}
                                className="print:hidden inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer shrink-0"
                            >
                                <Printer className="w-4 h-4" />
                                <span>Cetak Bukti Hasil Seleksi</span>
                            </button>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
