'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Loader2,
    Save,
    XCircle,
} from 'lucide-react';
import {
    CBT_API_ENDPOINTS,
    CbtAssessmentData,
    CbtKelulusanStatus,
    CbtProgressStatus,
} from '@/lib/cbt-api';

interface StudentDetail {
    id: string;
    nomorPendaftaran: string;
    namaLengkap: string;
    email: string;
    noHpWa: string;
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

interface JurusanOption {
    id: string;
    namaJurusan: string;
    singkatan?: string | null;
}

interface NavigationInfo {
    prevId: string | null;
    nextId: string | null;
    nextPendingId: string | null;
    position: number;
    total: number;
}

const SCORE_ROWS: Array<{
    key: 'akademik' | 'kejuruan' | 'btq';
    title: string;
    rubric: string;
}> = [
    {
        key: 'akademik',
        title: 'Tes Akademik Umum',
        rubric: 'Penguasaan literasi, numerasi dasar, dan logika umum CBT.',
    },
    {
        key: 'kejuruan',
        title: 'Minat & Bakat Kejuruan',
        rubric: 'Kesesuaian minat peserta terhadap kompetensi keahlian yang dipilih.',
    },
    {
        key: 'btq',
        title: 'Wawancara & BTQ',
        rubric: 'Kemampuan baca tulis Al-Qur’an, sikap, serta kesiapan belajar di SMK.',
    },
];

const DECISION_CARDS: Array<{
    value: CbtKelulusanStatus;
    title: string;
    desc: string;
}> = [
    {
        value: 'BELUM_DINILAI',
        title: 'Belum Diputuskan',
        desc: 'Masih ditangguhkan / menunggu rapat kelulusan.',
    },
    {
        value: 'LULUS_PILIHAN_1',
        title: 'Lulus Pilihan 1',
        desc: 'Diterima sesuai jurusan pilihan utama pendaftar.',
    },
    {
        value: 'LULUS_PILIHAN_2',
        title: 'Lulus Pilihan 2',
        desc: 'Diterima pada jurusan alternatif / rekomendasi guru.',
    },
    {
        value: 'TIDAK_LULUS',
        title: 'Tidak Lulus',
        desc: 'Belum memenuhi kriteria atau ambang kelulusan.',
    },
];

export default function GuruPenilaianCbtDetailPage() {
    const params = useParams<{ studentId: string }>();
    const router = useRouter();
    const studentId = params?.studentId;

    const [student, setStudent] = useState<StudentDetail | null>(null);
    const [jurusanList, setJurusanList] = useState<JurusanOption[]>([]);
    const [navigation, setNavigation] = useState<NavigationInfo>({
        prevId: null,
        nextId: null,
        nextPendingId: null,
        position: 1,
        total: 1,
    });

    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [saveNotice, setSaveNotice] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);

    // Grading form state
    const [nilaiAkademik, setNilaiAkademik] = useState<string>('80');
    const [nilaiMinatKejuruan, setNilaiMinatKejuruan] = useState<string>('80');
    const [nilaiWawancaraBtq, setNilaiWawancaraBtq] = useState<string>('80');
    const [kkmInput, setKkmInput] = useState<string>('75');
    const [statusProgres, setStatusProgres] = useState<CbtProgressStatus>('SELESAI');
    const [statusKelulusan, setStatusKelulusan] = useState<CbtKelulusanStatus>('BELUM_DINILAI');
    const [jurusanDiterima, setJurusanDiterima] = useState<string>('');
    const [catatanGuru, setCatatanGuru] = useState<string>('');
    const [saving, setSaving] = useState(false);

    const getAuthHeaders = () => {
        const token =
            localStorage.getItem('cms_access_token') || localStorage.getItem('access_token');
        return {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token || ''}`,
        };
    };

    const loadStudentDetail = useCallback(async () => {
        if (!studentId) return;
        setLoading(true);
        setLoadError(null);
        setSaveNotice(null);

        try {
            const res = await fetch(CBT_API_ENDPOINTS.GURU.DETAIL(studentId), {
                headers: getAuthHeaders(),
            });
            if (res.status === 401 || res.status === 403) {
                router.replace('/login');
                return;
            }
            const json = await res.json();
            if (!res.ok) {
                throw new Error(json.message || 'Data peserta CBT tidak ditemukan');
            }

            const s = json.student as StudentDetail;
            setStudent(s);
            setJurusanList(Array.isArray(json.jurusanList) ? json.jurusanList : []);
            if (json.navigation) {
                setNavigation(json.navigation);
            }

            const cbt = s.cbtAssessment;
            setNilaiAkademik(cbt ? String(cbt.nilaiAkademik) : '80');
            setNilaiMinatKejuruan(cbt ? String(cbt.nilaiMinatKejuruan) : '80');
            setNilaiWawancaraBtq(cbt ? String(cbt.nilaiWawancaraBtq) : '80');
            setKkmInput(cbt ? String(cbt.kkm ?? 75) : '75');
            setStatusProgres(cbt?.statusProgres ?? 'SELESAI');
            setStatusKelulusan(cbt?.statusKelulusan ?? 'BELUM_DINILAI');
            setJurusanDiterima(cbt?.jurusanDiterima ?? s.jurusan ?? '');
            setCatatanGuru(cbt?.catatanGuru ?? '');
        } catch (err: unknown) {
            setLoadError(err instanceof Error ? err.message : 'Gagal memuat lembar penilaian');
        } finally {
            setLoading(false);
        }
    }, [studentId, router]);

    useEffect(() => {
        const t = setTimeout(() => {
            void loadStudentDetail();
        }, 0);
        return () => clearTimeout(t);
    }, [loadStudentDetail]);

    const liveMetrics = useMemo(() => {
        const a = Math.max(0, Math.min(100, Number(nilaiAkademik) || 0));
        const b = Math.max(0, Math.min(100, Number(nilaiMinatKejuruan) || 0));
        const c = Math.max(0, Math.min(100, Number(nilaiWawancaraBtq) || 0));
        const kkm = Math.max(0, Math.min(100, Number(kkmInput) || 75));
        const avg = Number(((a + b + c) / 3).toFixed(2));
        const delta = Number((avg - kkm).toFixed(2));
        return {
            a,
            b,
            c,
            kkm,
            avg,
            delta,
            meetsKkm: avg >= kkm,
        };
    }, [nilaiAkademik, nilaiMinatKejuruan, nilaiWawancaraBtq, kkmInput]);

    const getScoreValue = (key: 'akademik' | 'kejuruan' | 'btq') => {
        if (key === 'akademik') return nilaiAkademik;
        if (key === 'kejuruan') return nilaiMinatKejuruan;
        return nilaiWawancaraBtq;
    };

    const setScoreValue = (key: 'akademik' | 'kejuruan' | 'btq', val: string) => {
        if (key === 'akademik') setNilaiAkademik(val);
        else if (key === 'kejuruan') setNilaiMinatKejuruan(val);
        else setNilaiWawancaraBtq(val);
    };

    const handleDecisionSelect = (next: CbtKelulusanStatus) => {
        setStatusKelulusan(next);
        if (next === 'LULUS_PILIHAN_1' && student && !jurusanDiterima.trim()) {
            setJurusanDiterima(student.jurusan);
        }
        if (next !== 'BELUM_DINILAI') {
            setStatusProgres('SELESAI');
        }
    };

    const submitAssessment = async (goToNextPending: boolean) => {
        if (!student) return;
        setSaving(true);
        setSaveNotice(null);

        try {
            const payload = {
                nilaiAkademik: Number(nilaiAkademik),
                nilaiMinatKejuruan: Number(nilaiMinatKejuruan),
                nilaiWawancaraBtq: Number(nilaiWawancaraBtq),
                kkm: Number(kkmInput) || 75,
                statusProgres,
                statusKelulusan,
                jurusanDiterima: jurusanDiterima.trim() || null,
                catatanGuru: catatanGuru.trim() || null,
            };

            const res = await fetch(CBT_API_ENDPOINTS.GURU.SAVE(student.id), {
                method: 'POST',
                headers: getAuthHeaders(),
                body: JSON.stringify(payload),
            });
            const json = await res.json();
            if (!res.ok) {
                throw new Error(json.message || 'Gagal menyimpan penilaian CBT');
            }

            if (goToNextPending && navigation.nextPendingId) {
                router.push(`/guru/penilaian-cbt/${navigation.nextPendingId}`);
                return;
            }

            setSaveNotice({
                type: 'success',
                text: `Nilai CBT untuk ${student.namaLengkap} berhasil disimpan dan disinkronkan.`,
            });
            await loadStudentDetail();
        } catch (err: unknown) {
            setSaveNotice({
                type: 'error',
                text: err instanceof Error ? err.message : 'Gagal menghubungi server',
            });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="space-y-6 animate-pulse">
                <div className="h-6 w-56 bg-slate-200 dark:bg-slate-800 rounded" />
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-4 h-96 bg-slate-200 dark:bg-slate-800 rounded-2xl" />
                    <div className="lg:col-span-8 h-[520px] bg-slate-200 dark:bg-slate-800 rounded-2xl" />
                </div>
            </div>
        );
    }

    if (loadError || !student) {
        return (
            <div className="bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-4 max-w-lg mx-auto my-8">
                <XCircle className="w-10 h-10 text-rose-500 mx-auto" />
                <div className="space-y-1">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        Peserta Tidak Ditemukan
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                        {loadError || 'Data pendaftar CBT tidak tersedia atau telah dihapus.'}
                    </p>
                </div>
                <Link
                    href="/guru/penilaian-cbt"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Kembali ke Daftar Peserta</span>
                </Link>
            </div>
        );
    }

    const lastEvaluatedStr = student.cbtAssessment?.dinilaiPada
        ? new Date(student.cbtAssessment.dinilaiPada).toLocaleDateString('id-ID', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
          })
        : null;

    return (
        <div className="space-y-5 pb-10">
            {/* Top Bar Breadcrumb & Prev/Next Student Stepper */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-3">
                    <Link
                        href="/guru/penilaian-cbt"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-emerald-500 transition"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Daftar Peserta</span>
                    </Link>
                    <span className="text-xs font-mono tabular-nums text-slate-400">
                        Peserta {navigation.position} / {navigation.total}
                    </span>
                </div>

                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        disabled={!navigation.prevId}
                        onClick={() =>
                            navigation.prevId &&
                            router.push(`/guru/penilaian-cbt/${navigation.prevId}`)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-35 hover:border-slate-400 transition cursor-pointer"
                    >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Sebelumnya</span>
                    </button>
                    <button
                        type="button"
                        disabled={!navigation.nextId}
                        onClick={() =>
                            navigation.nextId &&
                            router.push(`/guru/penilaian-cbt/${navigation.nextId}`)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-35 hover:border-slate-400 transition cursor-pointer"
                    >
                        <span>Berikutnya</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                </div>
            </div>

            {saveNotice && (
                <div
                    className={`p-3.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-between gap-3 ${
                        saveNotice.type === 'success'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                            : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                    }`}
                >
                    <div className="flex items-center gap-2">
                        {saveNotice.type === 'success' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                            <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        )}
                        <span>{saveNotice.text}</span>
                    </div>
                    <Link
                        href="/guru/rekap-nilai"
                        className="text-xs font-bold underline shrink-0"
                    >
                        Lihat Rekap Nilai →
                    </Link>
                </div>
            )}

            {/* Asymmetric 2-Column Academic Grading Workbench */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* KOLOM KIRI: Dossier Peserta + Rapor Skor Langsung */}
                <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
                    {/* Identitas Peserta */}
                    <div className="bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
                        <div className="flex items-start gap-3">
                            <div className="w-11 h-11 rounded-xl bg-slate-900 dark:bg-slate-800 text-white font-black text-sm flex items-center justify-center shrink-0">
                                {student.namaLengkap.substring(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                                <h1 className="text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                                    {student.namaLengkap}
                                </h1>
                                <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                    {student.nomorPendaftaran} · NISN {student.nisn}
                                </p>
                            </div>
                        </div>

                        <dl className="grid grid-cols-1 gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-400">Pilihan Awal</dt>
                                <dd className="font-bold text-slate-800 dark:text-slate-200 text-right">
                                    {student.jurusan}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-400">Asal Sekolah</dt>
                                <dd className="font-semibold text-slate-700 dark:text-slate-300 text-right">
                                    {student.sekolahAsal}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-slate-400">Ruang / Jadwal</dt>
                                <dd className="font-mono text-slate-700 dark:text-slate-300 text-right">
                                    {student.ruangUjian} ({student.jadwalUjian})
                                </dd>
                            </div>
                        </dl>
                    </div>

                    {/* Panel Skor & Garis Ambang KKM (Bukan kotak AI glowing) */}
                    <div className="bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                Kalkulasi Nilai Akhir
                            </span>
                            <span
                                className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                                    liveMetrics.meetsKkm
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                        : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                }`}
                            >
                                {liveMetrics.meetsKkm
                                    ? `+${liveMetrics.delta} di atas KKM`
                                    : `${liveMetrics.delta} di bawah KKM`}
                            </span>
                        </div>

                        <div className="flex items-baseline justify-between">
                            <div
                                className={`text-4xl font-black font-mono tabular-nums tracking-tight ${
                                    liveMetrics.meetsKkm
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-rose-600 dark:text-rose-400'
                                }`}
                            >
                                {liveMetrics.avg}
                            </div>
                            <div className="text-right text-xs text-slate-400 font-mono tabular-nums">
                                Batas KKM:{' '}
                                <strong className="text-slate-800 dark:text-white">
                                    {liveMetrics.kkm}
                                </strong>
                            </div>
                        </div>

                        {/* Scale Bar with Explicit KKM Pin */}
                        <div className="space-y-1.5">
                            <div className="relative h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                                <div
                                    className={`h-full rounded-full transition-all duration-200 ${
                                        liveMetrics.meetsKkm ? 'bg-emerald-500' : 'bg-rose-500'
                                    }`}
                                    style={{ width: `${Math.min(100, liveMetrics.avg)}%` }}
                                />
                                <div
                                    title={`KKM ${liveMetrics.kkm}`}
                                    className="absolute -top-1 bottom-0 w-0.5 h-4 bg-slate-900 dark:bg-white"
                                    style={{ left: `${Math.min(100, liveMetrics.kkm)}%` }}
                                />
                            </div>
                            <div className="flex justify-between text-[10px] font-mono text-slate-400">
                                <span>0</span>
                                <span>KKM {liveMetrics.kkm}</span>
                                <span>100</span>
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-center">
                            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900">
                                <div className="text-[10px] text-slate-400">Akademik</div>
                                <div className="text-sm font-extrabold font-mono tabular-nums text-slate-800 dark:text-white">
                                    {liveMetrics.a}
                                </div>
                            </div>
                            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900">
                                <div className="text-[10px] text-slate-400">Kejuruan</div>
                                <div className="text-sm font-extrabold font-mono tabular-nums text-slate-800 dark:text-white">
                                    {liveMetrics.b}
                                </div>
                            </div>
                            <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900">
                                <div className="text-[10px] text-slate-400">BTQ</div>
                                <div className="text-sm font-extrabold font-mono tabular-nums text-slate-800 dark:text-white">
                                    {liveMetrics.c}
                                </div>
                            </div>
                        </div>

                        {lastEvaluatedStr && (
                            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400 leading-relaxed">
                                Terakhir disimpan {lastEvaluatedStr}
                                {student.cbtAssessment?.dinilaiOleh?.nama
                                    ? ` oleh ${student.cbtAssessment.dinilaiOleh.nama}`
                                    : ''}
                                .
                            </div>
                        )}
                    </div>
                </aside>

                {/* KOLOM KANAN: Lembar Input Penilaian Resmi (Terstruktur, Tanpa Modal) */}
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        void submitAssessment(false);
                    }}
                    className="lg:col-span-8 bg-white dark:bg-slate-950/90 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden"
                >
                    {/* BAGIAN 1: KOMPONEN NILAI */}
                    <section className="p-6 space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <span className="text-[11px] font-bold font-mono text-emerald-600 dark:text-emerald-400">
                                    01 / KOMPONEN SKOR
                                </span>
                                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                                    Input Nilai Ujian Seleksi CBT
                                </h2>
                            </div>

                            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800">
                                <span>Batas KKM:</span>
                                <input
                                    type="number"
                                    step="0.5"
                                    min="0"
                                    max="100"
                                    value={kkmInput}
                                    onChange={(e) => setKkmInput(e.target.value)}
                                    className="w-14 text-center font-mono font-bold text-slate-900 dark:text-white bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg py-0.5 focus:outline-none focus:border-emerald-500"
                                />
                            </label>
                        </div>

                        <div className="space-y-4">
                            {SCORE_ROWS.map((row) => {
                                const rawVal = getScoreValue(row.key);
                                const numVal = Math.max(0, Math.min(100, Number(rawVal) || 0));
                                return (
                                    <div
                                        key={row.key}
                                        className="p-4 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center"
                                    >
                                        <div className="sm:col-span-6 space-y-0.5">
                                            <div className="text-sm font-bold text-slate-900 dark:text-white">
                                                {row.title}
                                            </div>
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                                                {row.rubric}
                                            </p>
                                        </div>

                                        <div className="sm:col-span-4">
                                            <input
                                                type="range"
                                                min="0"
                                                max="100"
                                                step="1"
                                                value={numVal}
                                                onChange={(e) =>
                                                    setScoreValue(row.key, e.target.value)
                                                }
                                                className="w-full accent-emerald-600 cursor-pointer"
                                            />
                                        </div>

                                        <div className="sm:col-span-2 flex items-center justify-end gap-1.5">
                                            <input
                                                type="number"
                                                step="0.1"
                                                min="0"
                                                max="100"
                                                required
                                                value={rawVal}
                                                onChange={(e) =>
                                                    setScoreValue(row.key, e.target.value)
                                                }
                                                className="w-20 text-right px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-sm font-black tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>

                    {/* BAGIAN 2: STATUS & PENEMPATAN */}
                    <section className="p-6 space-y-5">
                        <div>
                            <span className="text-[11px] font-bold font-mono text-emerald-600 dark:text-emerald-400">
                                02 / PENETAPAN HASIL
                            </span>
                            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                                Progres Tes, Keputusan Kelulusan &amp; Jurusan
                            </h2>
                        </div>

                        {/* Status Progres Segmented Buttons */}
                        <div className="space-y-2">
                            <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                Tahap Progres Seleksi
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                {(
                                    [
                                        ['BELUM_TES', 'Belum Tes CBT'],
                                        ['MENUNGGU_PENILAIAN', 'Menunggu Penilaian'],
                                        ['SELESAI', 'Selesai & Publikasikan'],
                                    ] as const
                                ).map(([val, label]) => {
                                    const active = statusProgres === val;
                                    return (
                                        <button
                                            key={val}
                                            type="button"
                                            onClick={() => setStatusProgres(val)}
                                            className={`px-3.5 py-2.5 rounded-xl border text-xs font-bold text-left transition cursor-pointer ${
                                                active
                                                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 border-slate-900 dark:border-white'
                                                    : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Keputusan Kelulusan Tactile Cards */}
                        <div className="space-y-2">
                            <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                Keputusan Kelulusan
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {DECISION_CARDS.map((opt) => {
                                    const active = statusKelulusan === opt.value;
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => handleDecisionSelect(opt.value)}
                                            className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                                                active
                                                    ? opt.value === 'TIDAK_LULUS'
                                                        ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 ring-1 ring-rose-500'
                                                        : opt.value === 'BELUM_DINILAI'
                                                        ? 'bg-slate-100 dark:bg-slate-800 border-slate-500 ring-1 ring-slate-500'
                                                        : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 ring-1 ring-emerald-500'
                                                    : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 hover:border-slate-400'
                                            }`}
                                        >
                                            <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                                                {opt.title}
                                            </div>
                                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                                                {opt.desc}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Jurusan Diterima / Rekomendasi */}
                        <div className="space-y-2">
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                                Jurusan Diterima / Rekomendasi Jurusan
                            </label>
                            <input
                                type="text"
                                value={jurusanDiterima}
                                onChange={(e) => setJurusanDiterima(e.target.value)}
                                placeholder="Tuliskan jurusan final atau rekomendasi penguji..."
                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                            />
                            {jurusanList.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 pt-0.5">
                                    {jurusanList.map((j) => (
                                        <button
                                            key={j.id}
                                            type="button"
                                            onClick={() => setJurusanDiterima(j.namaJurusan)}
                                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                                                jurusanDiterima === j.namaJurusan
                                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-emerald-500'
                                            }`}
                                        >
                                            {j.singkatan ? `${j.singkatan} · ` : ''}
                                            {j.namaJurusan}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </section>

                    {/* BAGIAN 3: CATATAN EVALUASI & SUBMIT */}
                    <section className="p-6 space-y-5">
                        <div>
                            <span className="text-[11px] font-bold font-mono text-emerald-600 dark:text-emerald-400">
                                03 / CATATAN PENGUJI
                            </span>
                            <label className="block text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
                                Catatan Evaluasi &amp; Umpan Balik Siswa
                            </label>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Catatan ini akan tampil pada kartu transparansi nilai siswa setelah status selesai.
                            </p>
                        </div>

                        <textarea
                            rows={3}
                            value={catatanGuru}
                            onChange={(e) => setCatatanGuru(e.target.value)}
                            placeholder="Contoh: Peserta menunjukkan minat praktik bengkel yang kuat serta bacaan BTQ yang lancar."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                        />

                        <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <Link
                                href="/guru/penilaian-cbt"
                                className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white"
                            >
                                Batal &amp; Kembali ke Daftar
                            </Link>

                            <div className="flex flex-wrap items-center gap-2.5">
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold transition cursor-pointer"
                                >
                                    {saving ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <Save className="w-4 h-4" />
                                    )}
                                    <span>Simpan Penilaian</span>
                                </button>

                                {navigation.nextPendingId && (
                                    <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() => void submitAssessment(true)}
                                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer"
                                    >
                                        <span>Simpan &amp; Lanjut Peserta Berikutnya</span>
                                        <ArrowRight className="w-4 h-4" />
                                    </button>
                                )}
                            </div>
                        </div>
                    </section>
                </form>
            </div>
        </div>
    );
}
