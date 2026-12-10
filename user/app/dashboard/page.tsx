'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
    Edit3,
    UploadCloud,
    CheckCircle2,
    CreditCard,
    FileText,
    ArrowRight,
    Award,
    AlertCircle,
    Loader2,
    Clock,
    Building2,
    Sparkles,
    ShieldCheck,
    ChevronRight,
    Check,
    FileCheck,
    Lock,
} from 'lucide-react';
import { API_ENDPOINTS } from '@/lib/api';
import { CBT_API_ENDPOINTS, CbtAssessmentData } from '@/lib/cbt-api';
import { getDashboardStageGates, type BiodataFields } from '@/lib/registration-steps';
import DashboardHeroLottie from '@/components/DashboardHeroLottie';
import CbtResultCard from '@/components/CbtResultCard';

interface DokumenItem {
    id: string;
    jenisDokumen: string;
    fileUrl: string;
    status: 'PENDING' | 'VALID' | 'INVALID';
    createdAt: string;
    hasiltEkstraksi?: string;
}

interface PendaftaranData extends BiodataFields {
    id: string;
    userId: string;
    nomorPendaftaran?: string;
    namaLengkap?: string;
    nisn: string;
    nik: string;
    jurusan: string;
    sekolahAsal?: string;
    status: 'PENDING' | 'VALID' | 'INVALID';
    catatanVerifikasi?: string;
    jadwalUjian?: string;
    ruangUjian?: string;
    createdAt: string;
    dokumen?: DokumenItem[];
    user?: {
        id: string;
        nama: string;
        email: string;
        role: string;
    };
}

export default function DashboardBeranda() {
    const [pendaftaran, setPendaftaran] = useState<PendaftaranData | null>(null);
    const [cbtAssessment, setCbtAssessment] = useState<CbtAssessmentData | null>(null);
    const [tahunAjaran, setTahunAjaran] = useState<string>('2026/2027');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Fetch active tahunAjaran from public system setting
        fetch(API_ENDPOINTS.PENDAFTARAN.PENGUMUMAN)
            .then(res => res.json())
            .then(data => {
                if (data && data.tahunAjaran) {
                    setTahunAjaran(data.tahunAjaran);
                }
            })
            .catch(() => {});

        const token = localStorage.getItem('access_token');
        if (!token) return;

        fetch(CBT_API_ENDPOINTS.STUDENT.SAYA, {
            headers: { Authorization: `Bearer ${token}` },
        })
            .then(res => (res.ok ? res.json() : null))
            .then(data => {
                if (data && data.cbtAssessment) {
                    setCbtAssessment(data.cbtAssessment);
                }
            })
            .catch(() => {});

        fetch(API_ENDPOINTS.PENDAFTARAN.SAYA, {
            headers: { Authorization: `Bearer ${token}` },
        })
            .then(res => res.json())
            .then(data => {
                if (data && data.id) {
                    setPendaftaran(data);
                }
            })
            .catch(err => console.error(err))
            .finally(() => setLoading(false));
    }, []);

    const getJurusanName = (code?: string) => {
        const map: Record<string, string> = {
            'TKJ': 'Teknik Jaringan Komputer dan Telekomunikasi',
            'TSM': 'Teknik Otomotif (Teknik Sepeda Motor)',
            'TBSM': 'Teknik Otomotif (Teknik Sepeda Motor)',
            'TKR': 'Teknik Otomotif (Teknik Sepeda Motor)',
            'DKV': 'Desain Komunikasi Visual',
            'BDK': 'Bisnis Digital dan Kreatif',
            'BOGA': 'Kulineri (Tata Boga)',
            'TATA_RIAS': 'Kecantikan dan Tata Rias',
            'CNC': 'Teknik Pemesinan (CNC)',
            'LAS': 'Teknik Pengelasan (Welding)',
        };
        return (code && map[code]) || code || '-';
    };

    // Calculate sequential Registration Progress & Locking Gates
    const {
        isBiodataComplete,
        completedBiodataSteps,
        hasUploadedDocs,
        uploadedRequiredDocCount,
        totalRequiredDocCount,
        missingRequiredDocLabels,
        isVerified,
        isExamReady,
        isUploadUnlocked,
        isStatusUnlocked,
        isKartuUjianUnlocked,
    } = getDashboardStageGates(pendaftaran);

    let progressPercentage = 20; // Step 1 is always completed upon account creation
    if (isBiodataComplete) progressPercentage += 20;
    if (hasUploadedDocs) progressPercentage += 20;
    if (isStatusUnlocked && isVerified) progressPercentage += 20;
    if (isStatusUnlocked && isExamReady) progressPercentage += 20;

    // SKELETON LOADING
    if (loading) {
        return (
            <div className="space-y-6 font-sans animate-pulse">
                <div className="h-52 bg-slate-200 dark:bg-slate-800 rounded-3xl"></div>
                <div className="h-44 bg-slate-200 dark:bg-slate-800 rounded-2xl"></div>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2 h-72 bg-slate-200 dark:bg-slate-800 rounded-2xl"></div>
                    <div className="h-72 bg-slate-200 dark:bg-slate-800 rounded-2xl"></div>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 font-sans pb-12 animate-in fade-in duration-300">
            {/* Banner Utama */}
            {/* Banner Utama (Solid Color, No Gradient, Hero Lottie Illustration) */}
            <div className="bg-emerald-700 dark:bg-emerald-800 border border-emerald-600/30 dark:border-emerald-700/50 rounded-3xl p-6 sm:p-8 text-white shadow-md relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-6 transition-colors duration-200">
                <div className="relative z-10 max-w-xl space-y-3">
                    <span className="inline-block px-3 py-1 bg-emerald-800/80 dark:bg-emerald-900/80 border border-emerald-500/30 rounded-full text-xs font-semibold tracking-wide text-amber-200">
                        Tahun Ajaran {tahunAjaran}
                    </span>
                    <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                        Selamat Datang, {pendaftaran?.namaLengkap || pendaftaran?.user?.nama || 'Calon Siswa'}!
                    </h1>
                    <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed">
                        Pantau seluruh proses penerimaan siswa baru SMK Muhammadiyah Sekampung melalui panduan alur terpadu di bawah ini.
                    </p>
                    <div className="pt-2 flex flex-wrap gap-3">
                        <Link
                            href="/dashboard/lengkapi-data"
                            className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 active:bg-amber-500 text-slate-950 font-bold text-xs sm:text-sm rounded-xl shadow-xs transition inline-flex items-center gap-2 cursor-pointer"
                        >
                            <Edit3 className="w-4 h-4 text-slate-950" />
                            <span>{isBiodataComplete ? 'Lihat / Ubah Data' : 'Lengkapi Formulir Biodata'}</span>
                        </Link>
                        {isUploadUnlocked ? (
                            <Link
                                href="/dashboard/upload"
                                className="px-4 py-2.5 bg-white/10 hover:bg-white/20 active:bg-white/30 text-white font-semibold text-xs sm:text-sm rounded-xl backdrop-blur-xs border border-white/20 transition inline-flex items-center gap-2 cursor-pointer"
                            >
                                <UploadCloud className="w-4 h-4" />
                                <span>Upload Dokumen Persyaratan</span>
                            </Link>
                        ) : (
                            <button
                                type="button"
                                disabled
                                title="Selesaikan seluruh 5 step formulir biodata terlebih dahulu"
                                className="px-4 py-2.5 bg-white/10 text-white/60 font-semibold text-xs sm:text-sm rounded-xl border border-white/15 inline-flex items-center gap-2 cursor-not-allowed opacity-70"
                            >
                                <Lock className="w-4 h-4" />
                                <span>Upload Dokumen (Terkunci)</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Responsive Hero Lottie Animation (Pengganti Watermark Logo SMK - Animasi herosection.json) */}
                <div className="hidden sm:flex shrink-0 items-center justify-center w-52 h-40 md:w-64 md:h-48 lg:w-72 lg:h-52 relative z-10 select-none">
                    <DashboardHeroLottie className="w-full h-full" />
                </div>
            </div>

            {/* ALUR PENDAFTARAN SISWA (INFORMATIVE 5-STEP TRACKER) */}
            <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div>
                        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <span>Alur & Progres Pendaftaran Calon Siswa</span>
                            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                                {progressPercentage}% Selesai
                            </span>
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Ikuti seluruh tahapan berikut hingga penerbitan Kartu Ujian dan Pengumuman Kelulusan
                        </p>
                    </div>

                    <div className="w-full sm:w-48 bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                        <div
                            className="bg-emerald-500 h-full rounded-full transition-all duration-500 ease-out"
                            style={{ width: `${progressPercentage}%` }}
                        />
                    </div>
                </div>

                {/* 5-Step Cards Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                    {/* Step 1: Registrasi Akun */}
                    <div className="p-4 rounded-xl border bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/80 flex flex-col justify-between space-y-3">
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-emerald-600 text-white uppercase tracking-wide">
                                    Tahap 01
                                </span>
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                            </div>
                            <div className="text-xs font-bold text-slate-900 dark:text-white">
                                Akun Terdaftar
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                                Akun calon siswa aktif dan terdaftar di server SPMB MUSKA.
                            </p>
                        </div>
                        <div className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                            <Check className="w-3 h-3" />
                            <span>Selesai</span>
                        </div>
                    </div>

                    {/* Step 2: Formulir Biodata */}
                    <Link
                        href="/dashboard/lengkapi-data"
                        className={`p-4 rounded-xl border flex flex-col justify-between space-y-3 transition group cursor-pointer ${
                            isBiodataComplete
                                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/80 hover:border-emerald-400'
                                : 'bg-amber-50/80 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700/80 hover:border-amber-400'
                        }`}
                    >
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md uppercase tracking-wide ${
                                    isBiodataComplete ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'
                                }`}>
                                    Tahap 02
                                </span>
                                {isBiodataComplete ? (
                                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                    <Edit3 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                                )}
                            </div>
                            <div className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-emerald-600 transition-colors">
                                Kelengkapan Biodata
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                                {isBiodataComplete
                                    ? 'Seluruh 5 step biodata diri, orang tua, dan jurusan telah lengkap.'
                                    : completedBiodataSteps > 0
                                    ? `Progres biodata: ${completedBiodataSteps}/5 step terisi. Selesaikan semua step secara berurutan.`
                                    : 'Isi biodata lengkap (Step 1-5) untuk membuka tahap unggah berkas.'}
                            </p>
                        </div>
                        <div className={`text-[10px] font-bold inline-flex items-center gap-1 ${
                            isBiodataComplete ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                        }`}>
                            <span>{isBiodataComplete ? 'Lengkap (Klik Edit)' : 'Lengkapi Sekarang →'}</span>
                        </div>
                    </Link>

                    {/* Step 3: Unggah Berkas & OCR */}
                    {isUploadUnlocked ? (
                        <Link
                            href="/dashboard/upload"
                            className={`p-4 rounded-xl border flex flex-col justify-between space-y-3 transition group cursor-pointer ${
                                hasUploadedDocs
                                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/80 hover:border-emerald-400'
                                    : 'bg-amber-50/80 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700/80 hover:border-amber-400'
                            }`}
                        >
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md uppercase tracking-wide ${
                                        hasUploadedDocs ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'
                                    }`}>
                                        Tahap 03
                                    </span>
                                    {hasUploadedDocs ? (
                                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                    ) : (
                                        <UploadCloud className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                                    )}
                                </div>
                                <div className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-emerald-600 transition-colors">
                                    Unggah Berkas & OCR
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                                    {hasUploadedDocs
                                        ? `Seluruh ${totalRequiredDocCount} berkas wajib telah diunggah.`
                                        : `Wajib unggah semua berkas dropdown (${uploadedRequiredDocCount}/${totalRequiredDocCount}): ${missingRequiredDocLabels.slice(0, 2).join(', ')}${missingRequiredDocLabels.length > 2 ? ', dll.' : ''}`}
                                </p>
                            </div>
                            <div className={`text-[10px] font-bold inline-flex items-center gap-1 ${
                                hasUploadedDocs ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                            }`}>
                                <span>{hasUploadedDocs ? 'Lengkap (Lihat Dokumen) →' : `Unggah (${uploadedRequiredDocCount}/${totalRequiredDocCount}) →`}</span>
                            </div>
                        </Link>
                    ) : (
                        <div
                            aria-disabled="true"
                            title="Terkunci: Selesaikan Tahap 02 (Kelengkapan Biodata 1-5) terlebih dahulu"
                            className="p-4 rounded-xl border bg-slate-100/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800/80 opacity-65 cursor-not-allowed select-none flex flex-col justify-between space-y-3"
                        >
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md uppercase tracking-wide bg-slate-300 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                        Tahap 03
                                    </span>
                                    <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                                </div>
                                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                                    Unggah Berkas & OCR
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-500 leading-relaxed">
                                    Terbuka setelah seluruh 5 step formulir biodata pada Tahap 02 lengkap.
                                </p>
                            </div>
                            <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 inline-flex items-center gap-1">
                                <Lock className="w-3 h-3" />
                                <span>Terkunci • Selesaikan Tahap 02</span>
                            </div>
                        </div>
                    )}

                    {/* Step 4: Validasi Berkas Panitia */}
                    {isStatusUnlocked ? (
                        <Link
                            href="/dashboard/status"
                            className={`p-4 rounded-xl border flex flex-col justify-between space-y-3 transition group cursor-pointer ${
                                pendaftaran?.status === 'VALID'
                                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/80 hover:border-emerald-400'
                                    : pendaftaran?.status === 'INVALID'
                                    ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/80 hover:border-rose-400'
                                    : 'bg-amber-50/80 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700/80 hover:border-amber-400'
                            }`}
                        >
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md uppercase tracking-wide ${
                                        pendaftaran?.status === 'VALID'
                                            ? 'bg-emerald-600 text-white'
                                            : pendaftaran?.status === 'INVALID'
                                            ? 'bg-rose-600 text-white'
                                            : 'bg-amber-500 text-white'
                                    }`}>
                                        Tahap 04
                                    </span>
                                    {pendaftaran?.status === 'VALID' ? (
                                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                    ) : (
                                        <Clock className="w-4 h-4 text-amber-500" />
                                    )}
                                </div>
                                <div className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-emerald-600 transition-colors">
                                    Verifikasi Panitia
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                                    {pendaftaran?.status === 'VALID'
                                        ? 'Seluruh berkas terverifikasi valid oleh panitia.'
                                        : pendaftaran?.status === 'INVALID'
                                        ? 'Perlu perbaikan berkas pendaftaran.'
                                        : 'Sedang diperiksa oleh tim panitia SPMB.'}
                                </p>
                            </div>
                            <div className={`text-[10px] font-bold inline-flex items-center gap-1 ${
                                pendaftaran?.status === 'VALID'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : pendaftaran?.status === 'INVALID'
                                    ? 'text-rose-700 dark:text-rose-400'
                                    : 'text-amber-700 dark:text-amber-400'
                            }`}>
                                <span>Cek Status →</span>
                            </div>
                        </Link>
                    ) : (
                        <div
                            aria-disabled="true"
                            title="Terkunci: Unggah minimal 1 dokumen di Tahap 03 terlebih dahulu"
                            className="p-4 rounded-xl border bg-slate-100/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800/80 opacity-65 cursor-not-allowed select-none flex flex-col justify-between space-y-3"
                        >
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md uppercase tracking-wide bg-slate-300 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                        Tahap 04
                                    </span>
                                    <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                                </div>
                                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                                    Verifikasi Panitia
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-500 leading-relaxed">
                                    Terbuka setelah seluruh {totalRequiredDocCount} jenis berkas pada Tahap 03 selesai diunggah.
                                </p>
                            </div>
                            <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 inline-flex items-center gap-1">
                                <Lock className="w-3 h-3" />
                                <span>Terkunci • Selesaikan Tahap 03</span>
                            </div>
                        </div>
                    )}

                    {/* Step 5: Kartu Ujian & Kelulusan */}
                    {isKartuUjianUnlocked ? (
                        <Link
                            href="/dashboard/kartu-ujian"
                            className="p-4 rounded-xl border flex flex-col justify-between space-y-3 transition group cursor-pointer bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/80 hover:border-emerald-400"
                        >
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md uppercase tracking-wide bg-emerald-600 text-white">
                                        Tahap 05
                                    </span>
                                    <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                </div>
                                <div className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-emerald-600 transition-colors">
                                    Kartu Ujian CBT
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                                    Kartu peserta siap diunduh & dicetak.
                                </p>
                            </div>
                            <div className="text-[10px] font-bold inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                                <span>Unduh Kartu →</span>
                            </div>
                        </Link>
                    ) : (
                        <div
                            aria-disabled="true"
                            title="Terkunci: Berkas harus berstatus Terverifikasi (Valid) oleh panitia"
                            className="p-4 rounded-xl border bg-slate-100/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800/80 opacity-65 cursor-not-allowed select-none flex flex-col justify-between space-y-3"
                        >
                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md uppercase tracking-wide bg-slate-300 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                                        Tahap 05
                                    </span>
                                    <Lock className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                                </div>
                                <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                                    Kartu Ujian CBT
                                </div>
                                <p className="text-[11px] text-slate-500 dark:text-slate-500 leading-relaxed">
                                    Terbuka otomatis setelah Tahap 04 dinyatakan VALID oleh panitia.
                                </p>
                            </div>
                            <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 inline-flex items-center gap-1">
                                <Lock className="w-3 h-3" />
                                <span>Terkunci • Selesaikan Tahap 04</span>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Transparansi Progres & Hasil Penilaian CBT */}
            {pendaftaran && (
                <CbtResultCard
                    assessment={cbtAssessment}
                    studentInfo={{
                        namaLengkap: pendaftaran.namaLengkap || pendaftaran.user?.nama,
                        nomorPendaftaran:
                            pendaftaran.nomorPendaftaran ||
                            (pendaftaran.nisn ? `MUSKA-${pendaftaran.nisn.slice(-4)}` : '-'),
                        nisn: pendaftaran.nisn,
                        sekolahAsal: pendaftaran.sekolahAsal,
                        jurusanPilihan: pendaftaran.jurusan,
                    }}
                    tahunAjaran={tahunAjaran}
                    title="Transparansi Hasil & Progres Seleksi CBT"
                />
            )}

            {/* Grid 2 Kolom: Detail Biodata & Status Verifikasi */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* 2 Kolom Kiri: Ringkasan Biodata & Dokumen */}
                <div className="lg:col-span-2 space-y-6">
                    {/* Ringkasan Biodata */}
                    <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
                        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-5">
                            <div>
                                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                    Ringkasan Biodata Calon Siswa
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Data resmi yang tercatat di pangkalan data SPMB MUSKA
                                </p>
                            </div>
                            <Link
                                href="/dashboard/lengkapi-data"
                                className="px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-lg transition"
                            >
                                Ubah / Lengkapi Data
                            </Link>
                        </div>

                        {pendaftaran ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 text-sm">
                                <div>
                                    <span className="block text-xs font-semibold text-slate-400 dark:text-slate-500">
                                        Nomor Registrasi
                                    </span>
                                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                        {pendaftaran.nomorPendaftaran || 'Sedang Diproses Panitia'}
                                    </span>
                                </div>
                                <div>
                                    <span className="block text-xs font-semibold text-slate-400 dark:text-slate-500">
                                        Nama Lengkap
                                    </span>
                                    <span className="font-medium text-slate-900 dark:text-slate-100">
                                        {pendaftaran.namaLengkap || pendaftaran.user?.nama || '-'}
                                    </span>
                                </div>
                                <div>
                                    <span className="block text-xs font-semibold text-slate-400 dark:text-slate-500">
                                        NISN (Nomor Induk Siswa Nasional)
                                    </span>
                                    <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                                        {pendaftaran.nisn}
                                    </span>
                                </div>
                                <div>
                                    <span className="block text-xs font-semibold text-slate-400 dark:text-slate-500">
                                        NIK (KK / KIA)
                                    </span>
                                    <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
                                        {pendaftaran.nik}
                                    </span>
                                </div>
                                <div>
                                    <span className="block text-xs font-semibold text-slate-400 dark:text-slate-500">
                                        Sekolah Asal (SMP/MTs)
                                    </span>
                                    <span className="font-medium text-slate-900 dark:text-slate-100">
                                        {pendaftaran.sekolahAsal || 'Belum diisi'}
                                    </span>
                                </div>
                                <div>
                                    <span className="block text-xs font-semibold text-slate-400 dark:text-slate-500 ">
                                        Pilihan Program Keahlian
                                    </span>
                                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                        {getJurusanName(pendaftaran.jurusan)}
                                    </span>
                                </div>
                            </div>
                        ) : (
                            <div className="text-center py-6 text-sm text-slate-500 dark:text-slate-400">
                                Biodata Anda belum lengkap. Silakan klik tombol di bawah ini untuk mengisi formulir secara menyeluruh.
                                <div className="mt-3">
                                    <Link
                                        href="/dashboard/lengkapi-data"
                                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl inline-block transition"
                                    >
                                        Isi Formulir Kelengkapan Data
                                    </Link>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Ringkasan Dokumen */}
                    <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
                        <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-4">
                            <div>
                                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                                    Dokumen Persyaratan & Verifikasi AI OCR
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Berkas digital yang telah diunggah untuk verifikasi
                                </p>
                            </div>
                            {isUploadUnlocked ? (
                                <Link
                                    href="/dashboard/upload"
                                    className="px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-lg transition"
                                >
                                    + Unggah Berkas
                                </Link>
                            ) : (
                                <button
                                    type="button"
                                    disabled
                                    title="Lengkapi seluruh 5 step formulir biodata terlebih dahulu"
                                    className="px-3 py-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg inline-flex items-center gap-1.5 cursor-not-allowed"
                                >
                                    <Lock className="w-3 h-3" />
                                    <span>Terkunci</span>
                                </button>
                            )}
                        </div>

                        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                            {pendaftaran?.dokumen && pendaftaran.dokumen.length > 0 ? (
                                pendaftaran.dokumen.map(doc => (
                                    <div key={doc.id} className="py-3 flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 flex items-center justify-center font-bold text-xs">
                                                <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                            </div>
                                            <div>
                                                <div className="font-semibold text-slate-900 dark:text-white">{doc.jenisDokumen}</div>
                                                <div className="text-[11px] text-slate-400 dark:text-slate-500">
                                                    Diunggah pada {new Date(doc.createdAt).toLocaleDateString('id-ID')}
                                                </div>
                                            </div>
                                        </div>
                                        <div>
                                            {doc.status === 'VALID' ? (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                                    <span>Terverifikasi (Valid)</span>
                                                </span>
                                            ) : doc.status === 'INVALID' ? (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                                    <AlertCircle className="w-3 h-3 text-rose-600" />
                                                    <span>Perlu Perbaikan</span>
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                                    <Loader2 className="w-3 h-3 text-amber-600 animate-spin" />
                                                    <span>Menunggu Verifikasi</span>
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="text-center py-6 text-xs text-slate-400 dark:text-slate-500">
                                    Belum ada berkas yang diunggah. Unggah foto Kartu Keluarga (KK) atau SKL untuk verifikasi otomatis AI.
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* 1 Kolom Kanan: Status & Kartu Ujian & Pengumuman */}
                <div className="space-y-6">
                    {/* Status Card */}
                    <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Status Pendaftaran</h3>
                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
                            <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Status Saat Ini:</div>
                            <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                                {pendaftaran?.status === 'VALID'
                                    ? 'TERVERIFIKASI'
                                    : pendaftaran?.status === 'INVALID'
                                    ? 'DITOLAK / REVISI'
                                    : 'MENUNGGU VERIFIKASI'}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                                {pendaftaran?.catatanVerifikasi ||
                                    'Berkas Anda sedang dalam proses pemeriksaan oleh tim panitia SPMB.'}
                            </p>
                        </div>
                        <div className="mt-4">
                            {isStatusUnlocked ? (
                                <Link
                                    href="/dashboard/status"
                                    className="w-full block text-center py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 border border-emerald-300 dark:border-emerald-700 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition"
                                >
                                    Lihat Rincian Status Lengkap
                                </Link>
                            ) : (
                                <button
                                    type="button"
                                    disabled
                                    title="Lengkapi semua berkas wajib di menu Upload Dokumen terlebih dahulu"
                                    className="w-full py-2 text-xs font-semibold text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-not-allowed"
                                >
                                    <Lock className="w-3.5 h-3.5" />
                                    <span>Terkunci — Lengkapi {totalRequiredDocCount} Berkas Dahulu</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Pengumuman Kelulusan Banner Card */}
                    <div className="bg-emerald-900 text-white rounded-2xl p-6 shadow-xs border border-emerald-800">
                        <div className="flex items-center gap-2 text-amber-300 font-bold text-sm mb-2">
                            <Award className="w-4 h-4 text-amber-300" />
                            <span>Pengumuman Kelulusan</span>
                        </div>
                        <p className="text-xs text-emerald-100/90 leading-relaxed mb-4">
                            Cek status hasil kelulusan ujian seleksi PPDB SMK Muhammadiyah Sekampung secara online.
                        </p>
                        <Link
                            href="/dashboard/kelulusan"
                            className="w-full block text-center py-2.5 px-4 rounded-xl font-bold text-xs bg-amber-400 hover:bg-amber-300 text-emerald-950 transition shadow-sm"
                        >
                            Buka Pengumuman Hasil Seleksi
                        </Link>
                    </div>

                    {/* Kartu Ujian Box */}
                    <div className="bg-amber-50 dark:bg-amber-950/30 rounded-2xl border border-amber-200/80 dark:border-amber-800/60 p-6 shadow-xs">
                        <div className="flex items-center gap-2 text-amber-900 dark:text-amber-300 font-bold text-sm mb-2">
                            <CreditCard className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                            <span>Kartu Peserta Ujian</span>
                        </div>
                        <p className="text-xs text-amber-800/80 dark:text-amber-300/80 leading-relaxed mb-4">
                            {pendaftaran?.status === 'VALID'
                                ? 'Selamat! Berkas Anda telah terverifikasi. Unduh Kartu Tanda Peserta Ujian Offline sekarang.'
                                : 'Kartu Ujian dapat diunduh setelah seluruh dokumen persyaratan dinyatakan Terverifikasi (Valid).'}
                        </p>
                        {isKartuUjianUnlocked ? (
                            <Link
                                href="/dashboard/kartu-ujian"
                                className="w-full block text-center py-2.5 px-4 rounded-xl font-bold text-xs transition shadow-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                            >
                                Buka &amp; Unduh Kartu Ujian
                            </Link>
                        ) : (
                            <button
                                type="button"
                                disabled
                                title="Kartu Ujian terbuka setelah berkas Terverifikasi (Valid)"
                                className="w-full py-2.5 px-4 rounded-xl font-bold text-xs bg-amber-100/70 dark:bg-amber-950/30 text-amber-800/70 dark:text-amber-300/60 border border-amber-200/80 dark:border-amber-800/50 inline-flex items-center justify-center gap-1.5 cursor-not-allowed"
                            >
                                <Lock className="w-3.5 h-3.5" />
                                <span>Terkunci — Menunggu Validasi</span>
                            </button>
                        )}
                    </div>

                    {/* Kontak Bantuan */}
                    <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs text-xs space-y-2">
                        <div className="font-bold text-slate-900 dark:text-white text-sm mb-1 flex items-center gap-1.5">
                            <Building2 className="w-10 h-10 text-emerald-600" />
                            <span>Admin SPMB SMK Muhammadiyah Sekampung</span>
                        </div>
                        <div className="text-slate-600 dark:text-slate-400">SMK Muhammadiyah Sekampung, Kab. Lampung Timur, Prov. Lampung</div>
                        <div className="text-slate-700 dark:text-slate-300 font-semibold">WA: 0812-3456-7890</div>
                        <div className="text-slate-400 dark:text-slate-500 text-[11px]">Senin - Sabtu: 08.00 - 15.00 WIB</div>
                    </div>
                </div>
            </div>
        </div>
    );
}

