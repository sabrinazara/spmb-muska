'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import ChartJS from 'chart.js/auto';
import { BarChart3, CheckCircle2, XCircle } from 'lucide-react';
import {
    CbtAssessmentData,
    CbtKelulusanStatus,
    CbtProgressStatus,
} from '@/lib/cbt-api';

export interface GuruChartStudentRow {
    id: string;
    nomorPendaftaran: string;
    namaLengkap: string;
    jurusan: string;
    cbtAssessment: CbtAssessmentData | null;
    effectiveStatusProgres: CbtProgressStatus;
    effectiveStatusKelulusan: CbtKelulusanStatus;
}

interface GuruCbtStatsChartProps {
    students: GuruChartStudentRow[];
    loading?: boolean;
}

type ChartViewMode = 'jurusan' | 'komponen' | 'peserta';

export default function GuruCbtStatsChart({
    students,
    loading = false,
}: GuruCbtStatsChartProps) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const chartRef = useRef<ChartJS | null>(null);

    const detectedDefaultKkm = useMemo(() => {
        const graded = students.find(
            (s) => s.cbtAssessment && s.effectiveStatusProgres === 'SELESAI',
        );
        return graded?.cbtAssessment?.kkm ?? 75;
    }, [students]);

    const [customKkm, setCustomKkm] = useState<number | null>(null);
    const [viewMode, setViewMode] = useState<ChartViewMode>('jurusan');
    const [themeVersion, setThemeVersion] = useState(0);

    const activeKkm = customKkm ?? detectedDefaultKkm;

    // Watch dark/light mode changes on <html>
    useEffect(() => {
        const observer = new MutationObserver(() => {
            setThemeVersion((v) => v + 1);
        });
        observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['class'],
        });
        return () => observer.disconnect();
    }, []);

    const gradedStudents = useMemo(
        () =>
            students.filter(
                (s) => s.cbtAssessment && s.effectiveStatusProgres === 'SELESAI',
            ),
        [students],
    );

    const summary = useMemo(() => {
        let lulus1 = 0;
        let lulus2 = 0;
        let tidakLulus = 0;
        let aboveKkm = 0;
        let belowKkm = 0;
        let totalSum = 0;

        for (const s of students) {
            if (s.effectiveStatusKelulusan === 'LULUS_PILIHAN_1') lulus1 += 1;
            else if (s.effectiveStatusKelulusan === 'LULUS_PILIHAN_2') lulus2 += 1;
            else if (s.effectiveStatusKelulusan === 'TIDAK_LULUS') tidakLulus += 1;

            if (s.cbtAssessment && s.effectiveStatusProgres === 'SELESAI') {
                const score = s.cbtAssessment.nilaiAkhir;
                totalSum += score;
                if (score >= activeKkm) aboveKkm += 1;
                else belowKkm += 1;
            }
        }

        const averageOverall =
            gradedStudents.length > 0
                ? Number((totalSum / gradedStudents.length).toFixed(2))
                : 0;

        return {
            lulus1,
            lulus2,
            tidakLulus,
            aboveKkm,
            belowKkm,
            averageOverall,
            delta: Number((averageOverall - activeKkm).toFixed(2)),
        };
    }, [students, gradedStudents, activeKkm]);

    const chartData = useMemo(() => {
        if (gradedStudents.length === 0) {
            return {
                labels: [] as string[],
                values: [] as number[],
                counts: [] as number[],
                subtitles: [] as string[],
            };
        }

        if (viewMode === 'komponen') {
            const count = gradedStudents.length;
            let sumAkd = 0;
            let sumKej = 0;
            let sumBtq = 0;
            let sumAkhir = 0;

            for (const s of gradedStudents) {
                const c = s.cbtAssessment!;
                sumAkd += c.nilaiAkademik;
                sumKej += c.nilaiMinatKejuruan;
                sumBtq += c.nilaiWawancaraBtq;
                sumAkhir += c.nilaiAkhir;
            }

            return {
                labels: ['Akademik Umum', 'Minat Kejuruan', 'Wawancara & BTQ', 'Nilai Akhir'],
                values: [
                    Number((sumAkd / count).toFixed(2)),
                    Number((sumKej / count).toFixed(2)),
                    Number((sumBtq / count).toFixed(2)),
                    Number((sumAkhir / count).toFixed(2)),
                ],
                counts: [count, count, count, count],
                subtitles: [
                    `Rata-rata dari ${count} peserta`,
                    `Rata-rata dari ${count} peserta`,
                    `Rata-rata dari ${count} peserta`,
                    `Gabungan 3 komponen (${count} peserta)`,
                ],
            };
        }

        if (viewMode === 'peserta') {
            const topRows = gradedStudents.slice(0, 14);
            return {
                labels: topRows.map((s) =>
                    s.namaLengkap.length > 16
                        ? `${s.namaLengkap.slice(0, 15)}…`
                        : s.namaLengkap,
                ),
                values: topRows.map((s) => s.cbtAssessment!.nilaiAkhir),
                counts: topRows.map(() => 1),
                subtitles: topRows.map((s) => `${s.jurusan} • ${s.nomorPendaftaran}`),
            };
        }

        // Default: grouped by Jurusan Pilihan
        const bucket = new Map<string, { sum: number; count: number }>();
        for (const s of gradedStudents) {
            const key = s.jurusan || 'Lainnya';
            const prev = bucket.get(key) || { sum: 0, count: 0 };
            bucket.set(key, {
                sum: prev.sum + s.cbtAssessment!.nilaiAkhir,
                count: prev.count + 1,
            });
        }

        const entries = Array.from(bucket.entries()).sort((a, b) =>
            a[0].localeCompare(b[0]),
        );

        return {
            labels: entries.map(([jurusan]) =>
                jurusan.length > 18 ? `${jurusan.slice(0, 17)}…` : jurusan,
            ),
            values: entries.map(([, stat]) =>
                Number((stat.sum / stat.count).toFixed(2)),
            ),
            counts: entries.map(([, stat]) => stat.count),
            subtitles: entries.map(
                ([jurusan, stat]) => `${jurusan} (${stat.count} peserta selesai)`,
            ),
        };
    }, [gradedStudents, viewMode]);

    // Render / Update Chart.js
    useEffect(() => {
        if (!canvasRef.current) return;

        if (chartRef.current) {
            chartRef.current.destroy();
            chartRef.current = null;
        }

        if (chartData.labels.length === 0) return;

        const isDark = document.documentElement.classList.contains('dark');
        const gridColor = isDark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.08)';
        const tickColor = isDark ? '#94a3b8' : '#475569';

        const barColors = chartData.values.map((v) =>
            v >= activeKkm ? 'rgba(16, 185, 129, 0.85)' : 'rgba(244, 63, 94, 0.85)',
        );
        const barBorders = chartData.values.map((v) =>
            v >= activeKkm ? '#059669' : '#e11d48',
        );

        const kkmLineData = chartData.labels.map(() => activeKkm);

        chartRef.current = new ChartJS(canvasRef.current, {
            type: 'bar',
            data: {
                labels: chartData.labels,
                datasets: [
                    {
                        label: `Batas KKM (${activeKkm})`,
                        data: kkmLineData,
                        type: 'line',
                        borderColor: '#f59e0b',
                        backgroundColor: 'rgba(245, 158, 11, 0.15)',
                        borderWidth: 2.5,
                        borderDash: [7, 5],
                        pointRadius: 0,
                        pointHoverRadius: 4,
                        fill: false,
                        order: 0,
                    },
                    {
                        label: 'Nilai Rata-rata',
                        data: chartData.values,
                        backgroundColor: barColors,
                        borderColor: barBorders,
                        borderWidth: 1.5,
                        borderRadius: 8,
                        barPercentage: 0.56,
                        order: 1,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: 'index',
                    intersect: false,
                },
                plugins: {
                    legend: {
                        display: false,
                    },
                    tooltip: {
                        backgroundColor: isDark
                            ? 'rgba(15, 23, 42, 0.96)'
                            : 'rgba(255, 255, 255, 0.96)',
                        titleColor: isDark ? '#f8fafc' : '#0f172a',
                        bodyColor: isDark ? '#cbd5e1' : '#334155',
                        borderColor: isDark
                            ? 'rgba(148, 163, 184, 0.25)'
                            : 'rgba(15, 23, 42, 0.12)',
                        borderWidth: 1,
                        padding: 10,
                        callbacks: {
                            afterTitle: (items) => {
                                const idx = items[0]?.dataIndex ?? 0;
                                return chartData.subtitles[idx] || '';
                            },
                            label: (ctx) => {
                                const val = Number(ctx.parsed.y ?? 0);
                                if (ctx.datasetIndex === 0) {
                                    return ` Batas Minimal KKM: ${val}`;
                                }
                                const diff = Number((val - activeKkm).toFixed(2));
                                const statusText =
                                    diff >= 0
                                        ? `+${diff} memenuhi KKM`
                                        : `${diff} di bawah KKM`;
                                return ` Rata-rata Skor: ${val} (${statusText})`;
                            },
                        },
                    },
                },
                scales: {
                    y: {
                        min: 0,
                        max: 100,
                        grid: {
                            color: gridColor,
                        },
                        ticks: {
                            stepSize: 25,
                            color: tickColor,
                            font: {
                                size: 11,
                                family: 'monospace',
                            },
                        },
                    },
                    x: {
                        grid: {
                            display: false,
                        },
                        ticks: {
                            color: tickColor,
                            font: {
                                size: 11,
                                weight: 600,
                            },
                        },
                    },
                },
            },
        });

        return () => {
            if (chartRef.current) {
                chartRef.current.destroy();
                chartRef.current = null;
            }
        };
    }, [chartData, activeKkm, themeVersion]);

    return (
        <div className="lg:col-span-2 bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-6 shadow-xs space-y-5">
            {/* Header Chart & Kontrol Mode + KKM */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 text-emerald-500" />
                        <span>Grafik Nilai Rata-rata CBT vs Batas KKM</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Perbandingan capaian skor siswa selesai dinilai terhadap ambang kelulusan KKM ({activeKkm}).
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {/* Input KKM Referensi */}
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                        <span>KKM:</span>
                        <input
                            type="number"
                            min={0}
                            max={100}
                            step={1}
                            value={activeKkm}
                            onChange={(e) => {
                                const parsed = Number(e.target.value);
                                if (!Number.isNaN(parsed)) {
                                    setCustomKkm(Math.max(0, Math.min(100, parsed)));
                                }
                            }}
                            className="w-12 text-center font-mono font-black bg-white dark:bg-slate-900 text-slate-900 dark:text-white border border-amber-300 dark:border-amber-700 rounded-md py-0.5 focus:outline-none focus:border-amber-500"
                        />
                    </label>

                    {/* Segmented Mode Tabs */}
                    <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-bold">
                        {(
                            [
                                ['jurusan', 'Per Jurusan'],
                                ['komponen', 'Per Komponen'],
                                ['peserta', 'Per Siswa'],
                            ] as const
                        ).map(([mode, label]) => (
                            <button
                                key={mode}
                                type="button"
                                onClick={() => setViewMode(mode)}
                                className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                                    viewMode === mode
                                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                                }`}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Canvas Grafik */}
            <div className="relative h-64 sm:h-72 w-full">
                {loading ? (
                    <div className="w-full h-full rounded-xl bg-slate-100 dark:bg-slate-900 animate-pulse flex items-center justify-center text-xs text-slate-400">
                        Memuat grafik penilaian CBT...
                    </div>
                ) : gradedStudents.length > 0 ? (
                    <canvas ref={canvasRef} />
                ) : (
                    <div className="w-full h-full rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center p-6 space-y-1.5">
                        <BarChart3 className="w-8 h-8 text-slate-300 dark:text-slate-700" />
                        <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                            Belum Ada Data Nilai CBT Selesai
                        </div>
                        <p className="text-[11px] text-slate-400 max-w-sm">
                            Grafik perbandingan nilai rata-rata terhadap KKM {activeKkm} akan tampil otomatis setelah ada peserta yang selesai dinilai.
                        </p>
                    </div>
                )}
            </div>

            {/* Legend & Ringkasan KKM + Keputusan */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        <span className="w-3 h-3 rounded bg-emerald-500 inline-block" />
                        <span>≥ KKM ({summary.aboveKkm} siswa)</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                        <span className="w-3 h-3 rounded bg-rose-500 inline-block" />
                        <span>&lt; KKM ({summary.belowKkm} siswa)</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                        <span className="w-5 border-t-2 border-dashed border-amber-500 inline-block" />
                        <span>Garis KKM ({activeKkm})</span>
                    </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">
                        Rata-rata:{' '}
                        <strong
                            className={
                                summary.averageOverall >= activeKkm
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-rose-600 dark:text-rose-400'
                            }
                        >
                            {summary.averageOverall}
                        </strong>
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Lulus: {summary.lulus1 + summary.lulus2}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-bold">
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Tidak Lulus: {summary.tidakLulus}</span>
                    </span>
                </div>
            </div>
        </div>
    );
}
