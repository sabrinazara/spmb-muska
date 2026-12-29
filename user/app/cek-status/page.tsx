'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
    Search,
    CheckCircle2,
    Clock,
    AlertCircle,
    XCircle,
    FileText,
    ArrowRight,
    Printer,
    RefreshCw,
    ShieldCheck,
    GraduationCap,
    School,
    Building2,
    Calendar,
    MapPin,
    Lock,
    LogIn,
    Sparkles,
    Info,
} from 'lucide-react';
import LandingHeader from '@/components/LandingHeader';
import LandingFooter from '@/components/LandingFooter';
import ChatbotRAG from '@/components/ChatbotRAG';
import { API_ENDPOINTS } from '@/lib/api';

interface DokumenStatusItem {
    id: string;
    jenisDokumen: string;
    documentType?: string;
    status: 'VALID' | 'PENDING' | 'INVALID';
    catatanVerifikasi?: string | null;
    createdAt: string;
}

interface RingkasanBerkas {
    totalDiunggah: number;
    jumlahValid: number;
    jumlahPending: number;
    jumlahInvalid: number;
    isLengkap: boolean;
    missingTypes: string[];
}

interface StatusPendaftaranResult {
    ditemukan: boolean;
    message?: string;
    nomorPendaftaran?: string;
    namaLengkap?: string;
    nisn?: string;
    sekolahAsal?: string;
    jurusan?: string;
    createdAt?: string;
    statusPendaftaran?: 'VALID' | 'PENDING' | 'INVALID';
    catatanVerifikasi?: string | null;
    ruangUjian?: string | null;
    jadwalUjian?: string | null;
    nilaiUjian?: number | null;
    statusKelulusan?: 'LULUS' | 'TIDAK_LULUS' | 'MENUNGGU' | null;
    ringkasanBerkas?: RingkasanBerkas;
    dokumenList?: DokumenStatusItem[];
}

const REQUIRED_DOCS = [
    { key: 'KK', label: 'Kartu Keluarga (KK)', short: 'KK' },
    { key: 'KIA_KARTU_PELAJAR', label: 'Kartu Pelajar / KIA', short: 'Kartu Pelajar' },
    { key: 'SKL_IJAZAH', label: 'SKL / Ijazah SMP', short: 'SKL/Ijazah' },
    { key: 'PAS_FOTO', label: 'Pas Foto 3x4 Resmi', short: 'Pas Foto' },
    { key: 'AKTA', label: 'Akta Kelahiran', short: 'Akta Kelahiran' },
];

export default function CekStatusPublikPage() {
    const [profil, setProfil] = useState<Record<string, unknown> | null>(null);
    const [keyword, setKeyword] = useState('');
    const [searching, setSearching] = useState(false);
    const [result, setResult] = useState<StatusPendaftaranResult | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [hasSearched, setHasSearched] = useState(false);

    useEffect(() => {
        fetch(API_ENDPOINTS.LANDING_PAGE)
            .then((res) => res.json())
            .then((data) => {
                if (data?.profil) setProfil(data.profil);
            })
            .catch(() => null);
    }, []);

    const handleSearch = async (e?: React.FormEvent) => {
        e?.preventDefault();
        const cleanKeyword = keyword.trim();
        if (!cleanKeyword) {
            setErrorMessage('Silakan masukkan NISN / NIS atau Nomor Registrasi pendaftaran Anda.');
            return;
        }

        setSearching(true);
        setErrorMessage(null);
        setHasSearched(true);
        setResult(null);

        try {
            const res = await fetch(API_ENDPOINTS.PENDAFTARAN.CEK_STATUS_PUBLIC(cleanKeyword));
            const data: StatusPendaftaranResult = await res.json();

            if (!res.ok || !data.ditemukan) {
                setErrorMessage(
                    data.message ||
                    `Data pendaftaran untuk "${cleanKeyword}" tidak ditemukan. Pastikan NISN atau Nomor Registrasi sudah benar.`
                );
            } else {
                setResult(data);
            }
        } catch {
            setErrorMessage('Gagal menghubungi server. Periksa koneksi internet Anda lalu coba lagi.');
        } finally {
            setSearching(false);
        }
    };

    const handleReset = () => {
        setKeyword('');
        setResult(null);
        setErrorMessage(null);
        setHasSearched(false);
    };

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans flex flex-col justify-between selection:bg-emerald-500 selection:text-white transition-colors">
            {/* Header / Navbar */}
            <LandingHeader activeMenu="informasi" profil={profil} />

            <main className="flex-1 pt-28 sm:pt-36 pb-20 sm:pb-24 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto w-full">
                {/* Hero / Header Section */}
                <div className="text-center space-y-3 mb-8 sm:mb-12">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold tracking-wide">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Layanan Publik Online SPMB SMK Muska</span>
                    </div>
                    <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                        Cek Status Pendaftaran &amp; Pemberkasan
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl mx-auto leading-relaxed">
                        Pantau progres verifikasi berkas persyaratan dan status pendaftaran Anda secara langsung tanpa perlu login ke sistem.
                    </p>
                </div>

                {/* Form Pencarian */}
                <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-8 shadow-xl shadow-slate-900/5 mb-8">
                    <form onSubmit={handleSearch} className="space-y-4">
                        <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                                Masukkan NISN / NIS atau Nomor Registrasi *
                            </label>
                            <div className="relative flex items-center">
                                <div className="absolute left-4 text-slate-400 pointer-events-none">
                                    <Search className="w-5 h-5" />
                                </div>
                                <input
                                    type="text"
                                    value={keyword}
                                    onChange={(e) => setKeyword(e.target.value)}
                                    placeholder="Contoh: 0081234567 atau REG-2026-001"
                                    className="w-full pl-12 pr-4 sm:pr-36 py-3.5 sm:py-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white text-sm sm:text-base font-semibold focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition"
                                />
                                <button
                                    type="submit"
                                    disabled={searching}
                                    className="hidden sm:inline-flex absolute right-2.5 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-sm font-bold shadow-md transition items-center gap-2 cursor-pointer disabled:opacity-60"
                                >
                                    {searching ? (
                                        <>
                                            <RefreshCw className="w-4 h-4 animate-spin" />
                                            <span>Mencari...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Search className="w-4 h-4" />
                                            <span>Cek Status</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>

                        {/* Mobile Submit Button */}
                        <button
                            type="submit"
                            disabled={searching}
                            className="w-full sm:hidden py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-md transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                        >
                            {searching ? (
                                <>
                                    <RefreshCw className="w-4 h-4 animate-spin" />
                                    <span>Mencari Data...</span>
                                </>
                            ) : (
                                <>
                                    <Search className="w-4 h-4" />
                                    <span>Cek Status Pendaftaran</span>
                                </>
                            )}
                        </button>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="flex items-center gap-1.5">
                                <Info className="w-3.5 h-3.5 text-blue-500" />
                                Nomor dapat ditemukan di formulir pendaftaran awal atau akun sekolah.
                            </span>
                            {hasSearched && (
                                <button
                                    type="button"
                                    onClick={handleReset}
                                    className="text-emerald-600 dark:text-emerald-400 hover:underline font-semibold cursor-pointer"
                                >
                                    Reset Pencarian
                                </button>
                            )}
                        </div>
                    </form>
                </div>

                {/* Error Notifikasi */}
                {errorMessage && (
                    <div className="p-4 sm:p-5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-300 flex items-start gap-3 animate-in fade-in duration-200 mb-8">
                        <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                        <div className="text-xs sm:text-sm">
                            <strong className="block font-bold mb-0.5">Pencarian Tidak Ditemukan</strong>
                            <span>{errorMessage}</span>
                        </div>
                    </div>
                )}

                {/* Hasil Pengecekan Status */}
                {result && result.ditemukan && (
                    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-300">
                        {/* 1. KARTU IDENTITAS PENDAFTARAN */}
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-lg space-y-5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                                <div>
                                    <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                                        Data Calon Siswa Terdaftar
                                    </div>
                                    <h2 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                                        {result.namaLengkap}
                                    </h2>
                                </div>
                                <div>
                                    {result.statusPendaftaran === 'VALID' ? (
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                            <span>Berkas Valid / Diterima</span>
                                        </span>
                                    ) : result.statusPendaftaran === 'INVALID' ? (
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                                            <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                                            <span>Perlu Perbaikan Berkas</span>
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                                            <span>Menunggu Pemeriksaan Panitia</span>
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Grid Detail Siswa */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 text-xs">
                                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                                    <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                                        No. Registrasi
                                    </span>
                                    <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                                        {result.nomorPendaftaran}
                                    </span>
                                </div>

                                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                                    <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                                        NISN Siswa
                                    </span>
                                    <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                                        {result.nisn}
                                    </span>
                                </div>

                                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                                    <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                                        Jurusan Pilihan
                                    </span>
                                    <span className="font-bold text-sm text-emerald-700 dark:text-emerald-400">
                                        {result.jurusan}
                                    </span>
                                </div>

                                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                                    <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                                        Asal Sekolah
                                    </span>
                                    <span className="font-semibold text-sm text-slate-800 dark:text-slate-200 truncate block">
                                        {result.sekolahAsal}
                                    </span>
                                </div>
                            </div>

                            {/* Catatan Verifikasi Panitia jika ada */}
                            {result.catatanVerifikasi && (
                                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                                    <div className="font-bold flex items-center gap-1.5 text-amber-800 dark:text-amber-300">
                                        <AlertCircle className="w-4 h-4 shrink-0" />
                                        <span>Catatan dari Panitia Verifikasi:</span>
                                    </div>
                                    <p className="leading-relaxed pl-5">{result.catatanVerifikasi}</p>
                                </div>
                            )}
                        </div>

                        {/* 2. STATUS PEMBERKASAN 5 DOKUMEN WAJIB */}
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-lg space-y-5">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                                <div>
                                    <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                        <FileText className="w-5 h-5 text-emerald-600" />
                                        <span>Status Kelengkapan Berkas Persyaratan (5 Berkas)</span>
                                    </h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        Pemeriksaan fisik dan ekstraksi data AI OCR pada berkas yang telah diunggah
                                    </p>
                                </div>
                                <span className={`px-3 py-1 rounded-full text-xs font-bold border self-start sm:self-auto ${result.ringkasanBerkas?.isLengkap
                                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                        : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                    }`}>
                                    {result.ringkasanBerkas?.totalDiunggah || 0} / {REQUIRED_DOCS.length} Berkas Diunggah
                                </span>
                            </div>

                            {/* Daftar Dokumen Grid */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {REQUIRED_DOCS.map((docReq) => {
                                    const uploaded = (result.dokumenList || []).find(
                                        (d) =>
                                            d.jenisDokumen === docReq.key ||
                                            (docReq.key === 'KIA_KARTU_PELAJAR' && d.jenisDokumen === 'KARTU_PELAJAR') ||
                                            (docReq.key === 'AKTA' && d.jenisDokumen === 'AKTA_KELAHIRAN')
                                    );

                                    return (
                                        <div
                                            key={docReq.key}
                                            className={`p-4 rounded-2xl border transition flex flex-col justify-between gap-3 ${uploaded
                                                    ? uploaded.status === 'VALID'
                                                        ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/80'
                                                        : uploaded.status === 'INVALID'
                                                            ? 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/80'
                                                            : 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/80'
                                                    : 'bg-slate-50 dark:bg-slate-950/50 border-slate-200 dark:border-slate-800'
                                                }`}
                                        >
                                            <div>
                                                <div className="flex items-center justify-between gap-2 mb-1.5">
                                                    <span className="text-[11px] font-bold text-slate-500 uppercase">
                                                        {docReq.short}
                                                    </span>
                                                    {uploaded ? (
                                                        uploaded.status === 'VALID' ? (
                                                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950 px-2 py-0.5 rounded-full">
                                                                <CheckCircle2 className="w-3 h-3" /> Valid
                                                            </span>
                                                        ) : uploaded.status === 'INVALID' ? (
                                                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 dark:text-rose-300 bg-rose-100 dark:bg-rose-950 px-2 py-0.5 rounded-full">
                                                                <XCircle className="w-3 h-3" /> Perlu Perbaikan
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-950 px-2 py-0.5 rounded-full">
                                                                <Clock className="w-3 h-3" /> Menunggu
                                                            </span>
                                                        )
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400 bg-slate-200 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                                                            Belum Diunggah
                                                        </span>
                                                    )}
                                                </div>
                                                <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                                                    {docReq.label}
                                                </h4>
                                            </div>

                                            {uploaded?.catatanVerifikasi && (
                                                <p className="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-100/60 dark:bg-rose-950/60 p-2 rounded-lg">
                                                    Catatan: {uploaded.catatanVerifikasi}
                                                </p>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Alert jika belum lengkap */}
                            {!result.ringkasanBerkas?.isLengkap && (
                                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex items-start gap-2.5">
                                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                        <div>
                                            <strong className="block font-bold">Berkas Belum Lengkap</strong>
                                            <span>
                                                Calon siswa wajib melengkapi seluruh 5 berkas di dashboard siswa agar dapat mengikuti tahapan tes seleksi.
                                            </span>
                                        </div>
                                    </div>
                                    <Link
                                        href="/login"
                                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition shrink-0"
                                    >
                                        <LogIn className="w-3.5 h-3.5" />
                                        <span>Login &amp; Lengkapi</span>
                                    </Link>
                                </div>
                            )}
                        </div>

                        {/* 3. INFORMASI UJIAN CBT & KELULUSAN (JIKA ADA JADWAL) */}
                        {(result.jadwalUjian || result.ruangUjian || result.statusKelulusan) && (
                            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-7 shadow-lg space-y-4">
                                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                                    <GraduationCap className="w-5 h-5 text-emerald-600" />
                                    <span>Jadwal Ujian Seleksi &amp; Status Seleksi</span>
                                </h3>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                                        <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                                            Jadwal Ujian Seleksi
                                        </span>
                                        <span className="font-semibold text-slate-900 dark:text-white">
                                            {result.jadwalUjian || 'Menunggu penetapan panitia'}
                                        </span>
                                    </div>
                                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                                        <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                                            Ruang / Lab Ujian
                                        </span>
                                        <span className="font-semibold text-slate-900 dark:text-white">
                                            {result.ruangUjian || 'Menunggu penetapan panitia'}
                                        </span>
                                    </div>
                                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                                        <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                                            Status Kelulusan Akhir
                                        </span>
                                        <span className={`font-bold ${result.statusKelulusan === 'LULUS'
                                                ? 'text-emerald-600'
                                                : result.statusKelulusan === 'TIDAK_LULUS'
                                                    ? 'text-rose-600'
                                                    : 'text-amber-600'
                                            }`}>
                                            {result.statusKelulusan === 'LULUS'
                                                ? 'LULUS (DITERIMA)'
                                                : result.statusKelulusan === 'TIDAK_LULUS'
                                                    ? 'TIDAK LULUS'
                                                    : 'MENUNGGU HASIL UJIAN'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Tombol Aksi Bawah */}
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer"
                            >
                                <Printer className="w-4 h-4 text-slate-500" />
                                <span>Cetak Status Pendaftaran</span>
                            </button>

                            <Link
                                href="/login"
                                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-md transition"
                            >
                                <span>Login ke Dashboard Siswa</span>
                                <ArrowRight className="w-4 h-4" />
                            </Link>
                        </div>
                    </div>
                )}
            </main>

            {/* Chatbot & Footer */}
            <ChatbotRAG />
            <LandingFooter profil={profil} />
        </div>
    );
}
