'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
    Award,
    CheckCircle2,
    Download,
    FileSpreadsheet,
    Printer,
    RefreshCw,
    Search,
    X,
    XCircle,
} from 'lucide-react';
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

interface JurusanOption {
    id: string;
    namaJurusan: string;
}

const KELULUSAN_LABEL: Record<CbtKelulusanStatus, string> = {
    BELUM_DINILAI: 'Belum Dinilai',
    LULUS_PILIHAN_1: 'Lulus Pilihan 1',
    LULUS_PILIHAN_2: 'Lulus Pilihan 2',
    TIDAK_LULUS: 'Tidak Lulus',
};

const PROGRES_LABEL: Record<CbtProgressStatus, string> = {
    BELUM_TES: 'Belum Tes CBT',
    MENUNGGU_PENILAIAN: 'Menunggu Penilaian',
    SELESAI: 'Selesai',
};

export default function GuruRekapNilaiPage() {
    const router = useRouter();
    const [students, setStudents] = useState<CbtStudentRow[]>([]);
    const [jurusanList, setJurusanList] = useState<JurusanOption[]>([]);
    const [loading, setLoading] = useState(true);

    const [searchQuery, setSearchQuery] = useState('');
    const [progresFilter, setProgresFilter] = useState<'ALL' | CbtProgressStatus>('ALL');
    const [kelulusanFilter, setKelulusanFilter] = useState<'ALL' | CbtKelulusanStatus>('ALL');
    const [jurusanFilter, setJurusanFilter] = useState<string>('ALL');

    const getAuthHeaders = () => {
        const token =
            localStorage.getItem('cms_access_token') || localStorage.getItem('access_token');
        return {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token || ''}`,
        };
    };

    const fetchRekap = useCallback(async () => {
        setLoading(true);
        try {
            const [resStudents, resJurusan] = await Promise.all([
                fetch(CBT_API_ENDPOINTS.GURU.LIST(), { headers: getAuthHeaders() }),
                fetch(CBT_API_ENDPOINTS.GURU.JURUSAN_LIST, { headers: getAuthHeaders() }),
            ]);
            if (resStudents.status === 401 || resStudents.status === 403) {
                router.replace('/login');
                return;
            }
            if (resStudents.ok) {
                const json = await resStudents.json();
                setStudents(Array.isArray(json.data) ? json.data : []);
            }
            if (resJurusan.ok) {
                const jData = await resJurusan.json();
                if (Array.isArray(jData)) setJurusanList(jData);
            }
        } catch {
            // Keep graceful empty state
        } finally {
            setLoading(false);
        }
    }, [router]);

    useEffect(() => {
        const t = setTimeout(() => {
            void fetchRekap();
        }, 0);
        return () => clearTimeout(t);
    }, [fetchRekap]);

    const filteredRows = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return students.filter((s) => {
            if (q) {
                const matchText =
                    s.namaLengkap.toLowerCase().includes(q) ||
                    s.nisn.toLowerCase().includes(q) ||
                    s.nomorPendaftaran.toLowerCase().includes(q);
                if (!matchText) return false;
            }
            if (progresFilter !== 'ALL' && s.effectiveStatusProgres !== progresFilter) {
                return false;
            }
            if (kelulusanFilter !== 'ALL' && s.effectiveStatusKelulusan !== kelulusanFilter) {
                return false;
            }
            if (jurusanFilter !== 'ALL' && s.jurusan !== jurusanFilter) {
                return false;
            }
            return true;
        });
    }, [students, searchQuery, progresFilter, kelulusanFilter, jurusanFilter]);

    const summaryStats = useMemo(() => {
        let lulus = 0;
        let tidakLulus = 0;
        let sumNilai = 0;
        let scored = 0;
        for (const r of filteredRows) {
            if (
                r.effectiveStatusKelulusan === 'LULUS_PILIHAN_1' ||
                r.effectiveStatusKelulusan === 'LULUS_PILIHAN_2'
            ) {
                lulus += 1;
            } else if (r.effectiveStatusKelulusan === 'TIDAK_LULUS') {
                tidakLulus += 1;
            }
            if (r.cbtAssessment && r.effectiveStatusProgres === 'SELESAI') {
                sumNilai += r.cbtAssessment.nilaiAkhir;
                scored += 1;
            }
        }
        return {
            total: filteredRows.length,
            lulus,
            tidakLulus,
            rataRata: scored > 0 ? Number((sumNilai / scored).toFixed(2)) : 0,
        };
    }, [filteredRows]);

    const handleExportCsv = () => {
        const headers = [
            'No',
            'Nomor Pendaftaran',
            'NISN',
            'Nama Lengkap',
            'Asal Sekolah',
            'Jurusan Pilihan',
            'Status Progres',
            'Nilai Akademik',
            'Nilai Minat Kejuruan',
            'Nilai Wawancara BTQ',
            'Nilai Akhir',
            'KKM',
            'Status Kelulusan',
            'Jurusan Diterima',
            'Catatan Evaluasi Guru',
            'Dinilai Oleh',
        ];

        const escapeCell = (val: string | number | null | undefined) => {
            const str = String(val ?? '-').replace(/"/g, '""');
            return `"${str}"`;
        };

        const rows = filteredRows.map((row, idx) => {
            const cbt = row.cbtAssessment;
            return [
                idx + 1,
                row.nomorPendaftaran,
                row.nisn,
                row.namaLengkap,
                row.sekolahAsal,
                row.jurusan,
                PROGRES_LABEL[row.effectiveStatusProgres],
                cbt ? cbt.nilaiAkademik : '-',
                cbt ? cbt.nilaiMinatKejuruan : '-',
                cbt ? cbt.nilaiWawancaraBtq : '-',
                cbt ? cbt.nilaiAkhir : '-',
                cbt ? cbt.kkm : 75,
                KELULUSAN_LABEL[row.effectiveStatusKelulusan],
                cbt?.jurusanDiterima || '-',
                cbt?.catatanGuru || '-',
                cbt?.dinilaiOleh?.nama || '-',
            ]
                .map(escapeCell)
                .join(',');
        });

        const csvContent = `\uFEFF${headers.map(escapeCell).join(',')}\n${rows.join('\n')}`;
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `rekap-nilai-cbt-spmb-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    return (
        <div className="space-y-6">
            {/* KOP RESMI KHUSUS MODE CETAK */}
            <div className="hidden print:flex items-center gap-4 pb-4 border-b-2 border-slate-900">
                <img
                    src="/logo.png"
                    alt="Logo SMK Muhammadiyah Sekampung"
                    className="w-16 h-16 object-contain"
                    onError={(e) => {
                        e.currentTarget.src = '/logo.svg';
                    }}
                />
                <div className="flex-1 text-center space-y-0.5 text-slate-950">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                        Majelis Pendidikan Dasar dan Menengah Muhammadiyah
                    </div>
                    <div className="text-lg font-black tracking-wide">
                        SMK MUHAMMADIYAH SEKAMPUNG
                    </div>
                    <div className="text-xs font-bold uppercase tracking-wide">
                        Laporan Rekapitulasi Penilaian CBT &amp; Hasil Seleksi SPMB
                    </div>
                </div>
            </div>

            {/* Header Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
                <div>
                    <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
                        <FileSpreadsheet className="w-6 h-6 text-emerald-500" />
                        <span>Rekap &amp; Cetak Nilai Seleksi CBT</span>
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Filter daftar nilai peserta ujian CBT, cetak laporan resmi ke PDF/printer, atau unduh dalam format CSV.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={fetchRekap}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-900 transition cursor-pointer"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                        <span>Refresh</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleExportCsv}
                        disabled={filteredRows.length === 0}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-emerald-500 disabled:opacity-40 transition cursor-pointer"
                    >
                        <Download className="w-3.5 h-3.5 text-emerald-500" />
                        <span>Export CSV</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                    >
                        <Printer className="w-4 h-4" />
                        <span>Cetak Laporan Nilai</span>
                    </button>
                </div>
            </div>

            {/* Filter Toolbar */}
            <div className="bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4 shadow-xs grid grid-cols-1 md:grid-cols-4 gap-3 print:hidden">
                <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari Nama / NISN / No. Daftar..."
                        className="w-full pl-9 pr-8 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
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

                <select
                    value={progresFilter}
                    onChange={(e) => setProgresFilter(e.target.value as 'ALL' | CbtProgressStatus)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
                >
                    <option value="ALL">Semua Progres Tes</option>
                    <option value="SELESAI">Selesai Dinilai</option>
                    <option value="MENUNGGU_PENILAIAN">Menunggu Penilaian</option>
                    <option value="BELUM_TES">Belum Tes CBT</option>
                </select>

                <select
                    value={kelulusanFilter}
                    onChange={(e) =>
                        setKelulusanFilter(e.target.value as 'ALL' | CbtKelulusanStatus)
                    }
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
                >
                    <option value="ALL">Semua Status Kelulusan</option>
                    <option value="LULUS_PILIHAN_1">Lulus Pilihan 1</option>
                    <option value="LULUS_PILIHAN_2">Lulus Pilihan 2</option>
                    <option value="TIDAK_LULUS">Tidak Lulus</option>
                    <option value="BELUM_DINILAI">Belum Dinilai</option>
                </select>

                <select
                    value={jurusanFilter}
                    onChange={(e) => setJurusanFilter(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
                >
                    <option value="ALL">Semua Jurusan Pilihan</option>
                    {jurusanList.map((j) => (
                        <option key={j.id} value={j.namaJurusan}>
                            {j.namaJurusan}
                        </option>
                    ))}
                </select>
            </div>

            {/* Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 print:grid-cols-4">
                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 print:border-slate-300">
                    <div className="text-[11px] font-bold text-slate-400 uppercase">Total Peserta</div>
                    <div className="text-xl font-black text-slate-900 dark:text-white print:text-slate-950">
                        {summaryStats.total}
                    </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 print:border-slate-300">
                    <div className="text-[11px] font-bold text-slate-400 uppercase">Dinyatakan Lulus</div>
                    <div className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                        {summaryStats.lulus}
                    </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 print:border-slate-300">
                    <div className="text-[11px] font-bold text-slate-400 uppercase">Tidak Lulus</div>
                    <div className="text-xl font-black text-rose-600 dark:text-rose-400">
                        {summaryStats.tidakLulus}
                    </div>
                </div>
                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 print:border-slate-300">
                    <div className="text-[11px] font-bold text-slate-400 uppercase">Rata-rata Akhir</div>
                    <div className="text-xl font-black font-mono text-indigo-600 dark:text-indigo-400">
                        {summaryStats.rataRata}
                    </div>
                </div>
            </div>

            {/* Rekap Table */}
            <div className="bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 rounded-2xl shadow-xs overflow-hidden print:border-slate-300 print:shadow-none">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 print:bg-slate-100 print:text-slate-900">
                            <tr>
                                <th className="py-3 px-3">No</th>
                                <th className="py-3 px-3">No. Daftar &amp; NISN</th>
                                <th className="py-3 px-3">Nama Lengkap</th>
                                <th className="py-3 px-3">Pilihan Jurusan</th>
                                <th className="py-3 px-3 text-center">Akademik</th>
                                <th className="py-3 px-3 text-center">Kejuruan</th>
                                <th className="py-3 px-3 text-center">BTQ</th>
                                <th className="py-3 px-3 text-center">Akhir / KKM</th>
                                <th className="py-3 px-3">Kelulusan &amp; Jurusan Final</th>
                                <th className="py-3 px-3">Penilai</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 print:divide-slate-300">
                            {loading ? (
                                Array.from({ length: 5 }).map((_, i) => (
                                    <tr key={i} className="animate-pulse">
                                        <td colSpan={10} className="py-4 px-3">
                                            <div className="h-4 bg-slate-100 dark:bg-slate-800 rounded w-full" />
                                        </td>
                                    </tr>
                                ))
                            ) : filteredRows.length > 0 ? (
                                filteredRows.map((row, index) => {
                                    const cbt = row.cbtAssessment;
                                    const kkm = cbt?.kkm ?? 75;
                                    return (
                                        <tr
                                            key={row.id}
                                            className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40 transition print:text-slate-950"
                                        >
                                            <td className="py-3 px-3 font-mono text-slate-500">
                                                {index + 1}
                                            </td>
                                            <td className="py-3 px-3 font-mono text-[11px]">
                                                <div className="font-bold text-slate-800 dark:text-slate-200 print:text-slate-950">
                                                    {row.nomorPendaftaran}
                                                </div>
                                                <div className="text-slate-400">{row.nisn}</div>
                                            </td>
                                            <td className="py-3 px-3">
                                                <div className="font-bold text-slate-900 dark:text-white print:text-slate-950">
                                                    {row.namaLengkap}
                                                </div>
                                                <div className="text-[10px] text-slate-400">
                                                    {row.sekolahAsal}
                                                </div>
                                            </td>
                                            <td className="py-3 px-3 font-medium">{row.jurusan}</td>
                                            <td className="py-3 px-3 text-center font-mono font-semibold">
                                                {cbt ? cbt.nilaiAkademik : '-'}
                                            </td>
                                            <td className="py-3 px-3 text-center font-mono font-semibold">
                                                {cbt ? cbt.nilaiMinatKejuruan : '-'}
                                            </td>
                                            <td className="py-3 px-3 text-center font-mono font-semibold">
                                                {cbt ? cbt.nilaiWawancaraBtq : '-'}
                                            </td>
                                            <td className="py-3 px-3 text-center font-mono">
                                                {cbt ? (
                                                    <span
                                                        className={`font-black ${
                                                            cbt.nilaiAkhir >= kkm
                                                                ? 'text-emerald-600 dark:text-emerald-400'
                                                                : 'text-rose-600 dark:text-rose-400'
                                                        }`}
                                                    >
                                                        {cbt.nilaiAkhir} / {kkm}
                                                    </span>
                                                ) : (
                                                    '-'
                                                )}
                                            </td>
                                            <td className="py-3 px-3">
                                                <div className="inline-flex items-center gap-1 font-bold">
                                                    {(row.effectiveStatusKelulusan === 'LULUS_PILIHAN_1' ||
                                                        row.effectiveStatusKelulusan === 'LULUS_PILIHAN_2') && (
                                                        <Award className="w-3.5 h-3.5 text-emerald-500 print:hidden" />
                                                    )}
                                                    {row.effectiveStatusKelulusan === 'TIDAK_LULUS' && (
                                                        <XCircle className="w-3.5 h-3.5 text-rose-500 print:hidden" />
                                                    )}
                                                    {row.effectiveStatusProgres === 'SELESAI' &&
                                                        row.effectiveStatusKelulusan === 'BELUM_DINILAI' && (
                                                            <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 print:hidden" />
                                                        )}
                                                    <span>
                                                        {KELULUSAN_LABEL[row.effectiveStatusKelulusan]}
                                                    </span>
                                                </div>
                                                {cbt?.jurusanDiterima && (
                                                    <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                                        {cbt.jurusanDiterima}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="py-3 px-3 text-[11px] text-slate-500 dark:text-slate-400">
                                                {cbt?.dinilaiOleh?.nama || '-'}
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td
                                        colSpan={10}
                                        className="py-10 text-center text-xs text-slate-400"
                                    >
                                        Tidak ada data rekapitulasi nilai sesuai filter yang dipilih.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Tanda Tangan Khusus Print */}
            <div className="hidden print:flex justify-end pt-6 text-xs text-slate-900">
                <div className="text-right space-y-12">
                    <div>
                        <div>
                            Sekampung,{' '}
                            {new Date().toLocaleDateString('id-ID', {
                                day: 'numeric',
                                month: 'long',
                                year: 'numeric',
                            })}
                        </div>
                        <div className="font-bold">Koordinator Tim Penguji CBT,</div>
                    </div>
                    <div className="font-bold underline">
                        Tim Penilai Seleksi SPMB SMK Muhammadiyah Sekampung
                    </div>
                </div>
            </div>
        </div>
    );
}
