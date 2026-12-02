'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    ArrowRight,
    ChevronLeft,
    ChevronRight,
    RefreshCw,
    Search,
    X,
} from 'lucide-react';
import {
    CBT_API_ENDPOINTS,
    CbtAssessmentData,
    CbtKelulusanStatus,
    CbtProgressStatus,
} from '@/lib/cbt-api';

interface CbtStudentRow {
    id: string;
    userId: string;
    nomorPendaftaran: string;
    namaLengkap: string;
    email: string;
    nisn: string;
    sekolahAsal: string;
    jurusan: string;
    statusVerifikasi: string;
    jadwalUjian: string;
    ruangUjian: string;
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

const KELULUSAN_BADGES: Record<CbtKelulusanStatus, { label: string; cls: string }> = {
    BELUM_DINILAI: {
        label: 'Belum Dinilai',
        cls: 'text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700',
    },
    LULUS_PILIHAN_1: {
        label: 'Lulus Pilihan 1',
        cls: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
    },
    LULUS_PILIHAN_2: {
        label: 'Lulus Pilihan 2',
        cls: 'text-teal-700 dark:text-teal-300 bg-teal-500/15 border-teal-500/30',
    },
    TIDAK_LULUS: {
        label: 'Tidak Lulus',
        cls: 'text-rose-700 dark:text-rose-300 bg-rose-500/15 border-rose-500/30',
    },
};

export default function CmsGuruPenilaianCbtPage() {
    const router = useRouter();
    const [students, setStudents] = useState<CbtStudentRow[]>([]);
    const [summary, setSummary] = useState<CbtSummary>({
        totalSiswa: 0,
        belumTes: 0,
        menungguPenilaian: 0,
        selesai: 0,
    });

    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<'ALL' | CbtProgressStatus>('ALL');
    const [currentPage, setCurrentPage] = useState(1);
    const pageSize = 12;

    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    useEffect(() => {
        const t = setTimeout(() => {
            setDebouncedSearch(searchQuery);
            setCurrentPage(1);
        }, 280);
        return () => clearTimeout(t);
    }, [searchQuery]);

    const getAuthHeaders = () => {
        const token =
            localStorage.getItem('cms_access_token') || localStorage.getItem('access_token');
        return {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token || ''}`,
        };
    };

    const fetchStudents = useCallback(async () => {
        setLoading(true);
        setErrorMsg(null);
        try {
            const url = CBT_API_ENDPOINTS.GURU.LIST(debouncedSearch, statusFilter);
            const res = await fetch(url, { headers: getAuthHeaders() });
            if (res.status === 401 || res.status === 403) {
                router.replace('/login');
                return;
            }
            const json = await res.json();
            if (!res.ok) {
                throw new Error(json.message || 'Gagal memuat daftar peserta CBT');
            }
            setStudents(Array.isArray(json.data) ? json.data : []);
            if (json.summary) {
                setSummary(json.summary);
            }
        } catch (err: unknown) {
            setErrorMsg(err instanceof Error ? err.message : 'Gagal terhubung ke server');
        } finally {
            setLoading(false);
        }
    }, [debouncedSearch, statusFilter, router]);

    useEffect(() => {
        const t = setTimeout(() => {
            void fetchStudents();
        }, 0);
        return () => clearTimeout(t);
    }, [fetchStudents]);

    const totalPages = Math.max(1, Math.ceil(students.length / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const paginatedStudents = students.slice((safePage - 1) * pageSize, safePage * pageSize);

    const tabs: Array<{ key: 'ALL' | CbtProgressStatus; label: string; count: number }> = [
        { key: 'ALL', label: 'Semua Peserta', count: summary.totalSiswa },
        { key: 'BELUM_TES', label: 'Belum Tes', count: summary.belumTes },
        { key: 'MENUNGGU_PENILAIAN', label: 'Menunggu Nilai', count: summary.menungguPenilaian },
        { key: 'SELESAI', label: 'Selesai', count: summary.selesai },
    ];

    return (
        <div className="space-y-5">
            {/* Editorial Workbench Header */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div>
                    <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                        Daftar Peserta Seleksi Masuk
                    </p>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight mt-0.5">
                        Lembar Penilaian CBT Calon Siswa
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Pilih salah satu peserta di bawah untuk membuka halaman input skor Akademik, Kejuruan, dan Wawancara/BTQ.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={fetchStudents}
                    disabled={loading}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-emerald-500 transition cursor-pointer self-start sm:self-auto"
                >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-emerald-500' : ''}`} />
                    <span>Perbarui</span>
                </button>
            </div>

            {errorMsg && (
                <div className="p-3.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-xs font-semibold text-rose-700 dark:text-rose-200 flex items-center justify-between">
                    <span>{errorMsg}</span>
                    <button
                        type="button"
                        onClick={() => setErrorMsg(null)}
                        className="p-1 hover:opacity-75 cursor-pointer"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* Compact Filter Tabs + Search on One Workbench Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    {tabs.map((tab) => {
                        const active = statusFilter === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => {
                                    setStatusFilter(tab.key);
                                    setCurrentPage(1);
                                }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                                    active
                                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                }`}
                            >
                                <span>{tab.label}</span>
                                <span
                                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                                        active
                                            ? 'bg-emerald-600 text-white'
                                            : 'bg-slate-300/60 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                    }`}
                                >
                                    {tab.count}
                                </span>
                            </button>
                        );
                    })}
                </div>

                <div className="relative w-full lg:w-80">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nama, NISN, atau no. daftar..."
                        className="w-full pl-9 pr-8 py-2 rounded-xl bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-emerald-500"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            </div>

            {/* Clean Academic Roster Table */}
            <div className="bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs sm:text-sm">
                        <thead className="bg-slate-50/90 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <tr>
                                <th className="py-3.5 px-4">Peserta Seleksi</th>
                                <th className="py-3.5 px-4">Asal &amp; Jurusan Pilihan</th>
                                <th className="py-3.5 px-4">Status Progres</th>
                                <th className="py-3.5 px-4 text-center">Akd · Kej · BTQ</th>
                                <th className="py-3.5 px-4">Nilai Akhir</th>
                                <th className="py-3.5 px-4">Keputusan</th>
                                <th className="py-3.5 px-4 text-right">Lembar Nilai</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                            {loading ? (
                                Array.from({ length: 6 }).map((_, idx) => (
                                    <tr key={idx} className="animate-pulse">
                                        <td colSpan={7} className="py-4 px-4">
                                            <div className="h-5 bg-slate-100 dark:bg-slate-800 rounded w-full" />
                                        </td>
                                    </tr>
                                ))
                            ) : paginatedStudents.length > 0 ? (
                                paginatedStudents.map((student) => {
                                    const cbt = student.cbtAssessment;
                                    const kkm = cbt?.kkm ?? 75;
                                    const isDone = student.effectiveStatusProgres === 'SELESAI';
                                    const badge = KELULUSAN_BADGES[student.effectiveStatusKelulusan];

                                    return (
                                        <tr
                                            key={student.id}
                                            className="hover:bg-slate-50/80 dark:hover:bg-slate-900/40 transition group"
                                        >
                                            <td className="py-3.5 px-4">
                                                <Link
                                                    href={`/guru/penilaian-cbt/${student.id}`}
                                                    className="font-bold text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition block"
                                                >
                                                    {student.namaLengkap}
                                                </Link>
                                                <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                                                    {student.nomorPendaftaran} · NISN {student.nisn}
                                                </div>
                                            </td>

                                            <td className="py-3.5 px-4">
                                                <div className="font-semibold text-slate-800 dark:text-slate-200">
                                                    {student.jurusan}
                                                </div>
                                                <div className="text-[11px] text-slate-400 truncate max-w-[190px]">
                                                    {student.sekolahAsal}
                                                </div>
                                            </td>

                                            <td className="py-3.5 px-4">
                                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                                                    <span
                                                        className={`w-2 h-2 rounded-full ${
                                                            student.effectiveStatusProgres === 'SELESAI'
                                                                ? 'bg-emerald-500'
                                                                : student.effectiveStatusProgres ===
                                                                  'MENUNGGU_PENILAIAN'
                                                                ? 'bg-amber-500'
                                                                : 'bg-slate-400'
                                                        }`}
                                                    />
                                                    <span className="text-slate-700 dark:text-slate-300">
                                                        {student.effectiveStatusProgres === 'SELESAI'
                                                            ? 'Selesai'
                                                            : student.effectiveStatusProgres ===
                                                              'MENUNGGU_PENILAIAN'
                                                            ? 'Menunggu'
                                                            : 'Belum Tes'}
                                                    </span>
                                                </span>
                                            </td>

                                            <td className="py-3.5 px-4 text-center font-mono tabular-nums text-xs">
                                                {cbt ? (
                                                    <span className="text-slate-700 dark:text-slate-300">
                                                        {cbt.nilaiAkademik} · {cbt.nilaiMinatKejuruan} ·{' '}
                                                        {cbt.nilaiWawancaraBtq}
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-400">—</span>
                                                )}
                                            </td>

                                            <td className="py-3.5 px-4">
                                                {cbt ? (
                                                    <div className="w-28 space-y-1">
                                                        <div className="flex items-baseline justify-between font-mono tabular-nums">
                                                            <span
                                                                className={`font-black text-sm ${
                                                                    cbt.nilaiAkhir >= kkm
                                                                        ? 'text-emerald-600 dark:text-emerald-400'
                                                                        : 'text-rose-600 dark:text-rose-400'
                                                                }`}
                                                            >
                                                                {cbt.nilaiAkhir}
                                                            </span>
                                                            <span className="text-[10px] text-slate-400">
                                                                KKM {kkm}
                                                            </span>
                                                        </div>
                                                        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                                            <div
                                                                className={`h-full rounded-full ${
                                                                    cbt.nilaiAkhir >= kkm
                                                                        ? 'bg-emerald-500'
                                                                        : 'bg-rose-500'
                                                                }`}
                                                                style={{
                                                                    width: `${Math.min(
                                                                        100,
                                                                        cbt.nilaiAkhir,
                                                                    )}%`,
                                                                }}
                                                            />
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-slate-400">
                                                        Belum ada skor
                                                    </span>
                                                )}
                                            </td>

                                            <td className="py-3.5 px-4 space-y-1">
                                                <span
                                                    className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-bold border ${badge.cls}`}
                                                >
                                                    {badge.label}
                                                </span>
                                                {cbt?.jurusanDiterima && (
                                                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                                                        {cbt.jurusanDiterima}
                                                    </div>
                                                )}
                                            </td>

                                            <td className="py-3.5 px-4 text-right">
                                                <Link
                                                    href={`/guru/penilaian-cbt/${student.id}`}
                                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                                                        isDone
                                                            ? 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                                                            : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                                                    }`}
                                                >
                                                    <span>{isDone ? 'Edit Nilai' : 'Beri Nilai'}</span>
                                                    <ArrowRight className="w-3.5 h-3.5" />
                                                </Link>
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td
                                        colSpan={7}
                                        className="py-12 text-center text-xs sm:text-sm text-slate-400"
                                    >
                                        Tidak ada calon siswa yang sesuai dengan filter atau pencarian.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {students.length > pageSize && (
                    <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                        <span className="tabular-nums">
                            Menampilkan {(safePage - 1) * pageSize + 1}–
                            {Math.min(safePage * pageSize, students.length)} dari {students.length}{' '}
                            peserta
                        </span>
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                disabled={safePage <= 1}
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </button>
                            <span className="px-2 font-mono font-bold tabular-nums">
                                {safePage} / {totalPages}
                            </span>
                            <button
                                type="button"
                                disabled={safePage >= totalPages}
                                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
                            >
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
