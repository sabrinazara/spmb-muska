'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    ArrowRight,
    Award,
    BookOpen,
    CheckCircle2,
    ClipboardCheck,
    Clock,
    Printer,
    RefreshCw,
    TrendingUp,
    UserCircle,
    Users,
    XCircle,
} from 'lucide-react';
import { API_ENDPOINTS } from '@/lib/api';
import {
    CBT_API_ENDPOINTS,
    CbtAssessmentData,
    CbtKelulusanStatus,
    CbtProgressStatus,
} from '@/lib/cbt-api';

interface CbtStudentRow {
    id: string;
    nomorPendaftaran: string;
    namaLengkap: string;
    nisn: string;
    sekolahAsal: string;
    jurusan: string;
    cbtAssessment: CbtAssessmentData | null;
    effectiveStatusProgres: CbtProgressStatus;
    effectiveStatusKelulusan: CbtKelulusanStatus;
}

interface CbtSummary {
    totalSiswa: number;
    belumTes: number;
    menungguPenilaian: number;
    selesai: number;
}

interface ProfileInfo {
    id?: string;
    nama?: string;
    email?: string;
    role?: string;
}

export default function GuruDashboardPage() {
    const router = useRouter();
    const [students, setStudents] = useState<CbtStudentRow[]>([]);
    const [summary, setSummary] = useState<CbtSummary>({
        totalSiswa: 0,
        belumTes: 0,
        menungguPenilaian: 0,
        selesai: 0,
    });
    const [profile, setProfile] = useState<ProfileInfo | null>(null);
    const [loading, setLoading] = useState(true);

    const getAuthHeaders = () => {
        const token =
            localStorage.getItem('cms_access_token') || localStorage.getItem('access_token');
        return {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token || ''}`,
        };
    };

    const loadDashboard = useCallback(async () => {
        setLoading(true);
        try {
            const [resCbt, resMe] = await Promise.all([
                fetch(CBT_API_ENDPOINTS.GURU.LIST(), { headers: getAuthHeaders() }),
                fetch(API_ENDPOINTS.AUTH.ME, { headers: getAuthHeaders() }),
            ]);

            if (resCbt.status === 401 || resCbt.status === 403) {
                router.replace('/login');
                return;
            }

            if (resCbt.ok) {
                const json = await resCbt.json();
                setStudents(Array.isArray(json.data) ? json.data : []);
                if (json.summary) {
                    setSummary(json.summary);
                }
            }

            if (resMe.ok) {
                const me = (await resMe.json()) as ProfileInfo;
                setProfile(me);
            }
        } catch {
            // Keep existing empty state cleanly
        } finally {
            setLoading(false);
        }
    }, [router]);

    useEffect(() => {
        const t = setTimeout(() => {
            void loadDashboard();
        }, 0);
        return () => clearTimeout(t);
    }, [loadDashboard]);

    const analytics = useMemo(() => {
        let lulus1 = 0;
        let lulus2 = 0;
        let tidakLulus = 0;
        let sumScore = 0;
        let gradedCount = 0;

        for (const s of students) {
            if (s.effectiveStatusKelulusan === 'LULUS_PILIHAN_1') lulus1 += 1;
            else if (s.effectiveStatusKelulusan === 'LULUS_PILIHAN_2') lulus2 += 1;
            else if (s.effectiveStatusKelulusan === 'TIDAK_LULUS') tidakLulus += 1;

            if (s.cbtAssessment && s.effectiveStatusProgres === 'SELESAI') {
                sumScore += s.cbtAssessment.nilaiAkhir;
                gradedCount += 1;
            }
        }

        const averageScore = gradedCount > 0 ? Number((sumScore / gradedCount).toFixed(2)) : 0;
        const pendingQueue = students
            .filter((s) => s.effectiveStatusProgres !== 'SELESAI')
            .slice(0, 6);

        return {
            lulus1,
            lulus2,
            tidakLulus,
            averageScore,
            gradedCount,
            pendingQueue,
        };
    }, [students]);

    return (
        <div className="space-y-6">
            {/* Welcome Banner */}
            <div className="rounded-3xl bg-emerald-700 dark:bg-emerald-900/90 border border-emerald-600/40 dark:border-emerald-700/60 p-6 sm:p-8 text-white shadow-md flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-900/70 border border-emerald-400/30 text-amber-300">
                        Portal Penguji CBT • SPMB SMK Muhammadiyah Sekampung
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                        Selamat Datang, {profile?.nama || 'Tim Penguji CBT'}!
                    </h2>
                    <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed">
                        Pantau progres tes seleksi calon siswa baru, input rincian nilai CBT (Akademik, Minat Kejuruan, Wawancara &amp; BTQ), serta cetak laporan rekap kelulusan resmi.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <Link
                        href="/guru/penilaian-cbt"
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm shadow-sm transition"
                    >
                        <ClipboardCheck className="w-4 h-4" />
                        <span>Mulai Penilaian CBT</span>
                    </Link>
                    <button
                        type="button"
                        onClick={loadDashboard}
                        disabled={loading}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-xs sm:text-sm border border-white/20 transition cursor-pointer"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        <span>Refresh</span>
                    </button>
                </div>
            </div>

            {/* KPI Status Progres */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 shadow-xs space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                        <span>Total Calon Siswa</span>
                        <Users className="w-4 h-4 text-emerald-500" />
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                        {summary.totalSiswa}
                    </div>
                    <p className="text-[11px] text-slate-400">Terdaftar di pangkalan SPMB</p>
                </div>

                <div className="bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 shadow-xs space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                        <span>Belum Tes CBT</span>
                        <Clock className="w-4 h-4 text-slate-400" />
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                        {summary.belumTes}
                    </div>
                    <p className="text-[11px] text-slate-400">Menunggu pelaksanaan ujian</p>
                </div>

                <div className="bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 shadow-xs space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                        <span>Menunggu Penilaian</span>
                        <BookOpen className="w-4 h-4 text-amber-500" />
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-amber-500">
                        {summary.menungguPenilaian}
                    </div>
                    <p className="text-[11px] text-slate-400">Perlu finalisasi nilai guru</p>
                </div>

                <div className="bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 shadow-xs space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                        <span>Selesai Dinilai</span>
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    </div>
                    <div className="text-2xl sm:text-3xl font-black text-emerald-500">
                        {summary.selesai}
                    </div>
                    <p className="text-[11px] text-slate-400">Tersinkron ke pengumuman siswa</p>
                </div>
            </div>

            {/* Statistik Kelulusan & Akses Cepat */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Breakdown Hasil Seleksi */}
                <div className="lg:col-span-2 bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-6 shadow-xs space-y-5">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                        <div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <TrendingUp className="w-4 h-4 text-emerald-500" />
                                <span>Statistik Keputusan Kelulusan CBT</span>
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Rekapitulasi real-time siswa yang sudah berstatus selesai dinilai
                            </p>
                        </div>
                        <div className="text-right">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block">
                                Rata-rata Nilai Akhir
                            </span>
                            <span className="text-lg font-black font-mono text-emerald-500">
                                {analytics.averageScore} <span className="text-xs text-slate-400">/ KKM 75</span>
                            </span>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                                <Award className="w-4 h-4" />
                                <span>Lulus Pilihan 1</span>
                            </div>
                            <div className="text-2xl font-black text-emerald-800 dark:text-white">
                                {analytics.lulus1}
                            </div>
                        </div>

                        <div className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/70 space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-teal-700 dark:text-teal-400">
                                <Award className="w-4 h-4" />
                                <span>Lulus Pilihan 2</span>
                            </div>
                            <div className="text-2xl font-black text-teal-800 dark:text-white">
                                {analytics.lulus2}
                            </div>
                        </div>

                        <div className="p-4 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-400">
                                <XCircle className="w-4 h-4" />
                                <span>Tidak Lulus</span>
                            </div>
                            <div className="text-2xl font-black text-rose-800 dark:text-white">
                                {analytics.tidakLulus}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Shortcut Menu Cards */}
                <div className="bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-6 shadow-xs space-y-3">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
                        Akses Cepat Menu Guru
                    </h3>

                    <Link
                        href="/guru/penilaian-cbt"
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 flex items-center justify-between gap-3 transition group"
                    >
                        <div className="flex items-center gap-3">
                            <ClipboardCheck className="w-5 h-5 text-emerald-500" />
                            <div>
                                <div className="text-xs font-bold text-slate-900 dark:text-white">
                                    Input &amp; Edit Penilaian CBT
                                </div>
                                <div className="text-[11px] text-slate-400">
                                    Nilai Akademik, Minat &amp; BTQ
                                </div>
                            </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-500 transition" />
                    </Link>

                    <Link
                        href="/guru/rekap-nilai"
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 flex items-center justify-between gap-3 transition group"
                    >
                        <div className="flex items-center gap-3">
                            <Printer className="w-5 h-5 text-indigo-500" />
                            <div>
                                <div className="text-xs font-bold text-slate-900 dark:text-white">
                                    Rekap &amp; Cetak Nilai Resmi
                                </div>
                                <div className="text-[11px] text-slate-400">
                                    Cetak laporan PDF &amp; Export CSV
                                </div>
                            </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-500 transition" />
                    </Link>

                    <Link
                        href="/guru/profil"
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500 flex items-center justify-between gap-3 transition group"
                    >
                        <div className="flex items-center gap-3">
                            <UserCircle className="w-5 h-5 text-amber-500" />
                            <div>
                                <div className="text-xs font-bold text-slate-900 dark:text-white">
                                    Profil Akun Penguji
                                </div>
                                <div className="text-[11px] text-slate-400">
                                    Informasi akun &amp; kontribusi
                                </div>
                            </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-500 transition" />
                    </Link>
                </div>
            </div>

            {/* Antrean Peserta Belum Selesai Dinilai */}
            <div className="bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-xs overflow-hidden">
                <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                            Calon Siswa Menunggu Penilaian CBT
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                            Daftar peserta yang belum selesai dinilai oleh Tim Penguji CBT
                        </p>
                    </div>
                    <Link
                        href="/guru/penilaian-cbt"
                        className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                    >
                        <span>Buka Semua di Penilaian CBT</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm">
                        <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <tr>
                                <th className="py-3 px-4">Nama Lengkap &amp; NISN</th>
                                <th className="py-3 px-4">Pilihan Jurusan</th>
                                <th className="py-3 px-4">Asal Sekolah</th>
                                <th className="py-3 px-4">Status Progres</th>
                                <th className="py-3 px-4 text-right">Aksi</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                            {loading ? (
                                Array.from({ length: 3 }).map((_, i) => (
                                    <tr key={i} className="animate-pulse">
                                        <td colSpan={5} className="py-4 px-4">
                                            <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded w-full" />
                                        </td>
                                    </tr>
                                ))
                            ) : analytics.pendingQueue.length > 0 ? (
                                analytics.pendingQueue.map((item) => (
                                    <tr
                                        key={item.id}
                                        className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition"
                                    >
                                        <td className="py-3.5 px-4">
                                            <div className="font-bold text-slate-900 dark:text-white">
                                                {item.namaLengkap}
                                            </div>
                                            <div className="text-[11px] font-mono text-slate-400">
                                                NISN: {item.nisn} • {item.nomorPendaftaran}
                                            </div>
                                        </td>
                                        <td className="py-3.5 px-4 font-semibold text-slate-700 dark:text-slate-200">
                                            {item.jurusan}
                                        </td>
                                        <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400">
                                            {item.sekolahAsal}
                                        </td>
                                        <td className="py-3.5 px-4">
                                            <span
                                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                                                    item.effectiveStatusProgres === 'MENUNGGU_PENILAIAN'
                                                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                                        : 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30'
                                                }`}
                                            >
                                                <Clock className="w-3 h-3" />
                                                <span>
                                                    {item.effectiveStatusProgres === 'MENUNGGU_PENILAIAN'
                                                        ? 'Menunggu Penilaian'
                                                        : 'Belum Tes CBT'}
                                                </span>
                                            </span>
                                        </td>
                                        <td className="py-3.5 px-4 text-right">
                                            <Link
                                                href="/guru/penilaian-cbt"
                                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                                            >
                                                <span>Input Nilai</span>
                                                <ArrowRight className="w-3 h-3" />
                                            </Link>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td
                                        colSpan={5}
                                        className="py-10 text-center text-xs text-slate-400"
                                    >
                                        Seluruh calon siswa saat ini telah selesai dinilai CBT!
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
