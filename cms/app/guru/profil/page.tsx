'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    Award,
    CheckCircle2,
    ClipboardCheck,
    Lock,
    LogOut,
    Mail,
    Printer,
    ShieldCheck,
    UserCircle,
} from 'lucide-react';
import { API_ENDPOINTS } from '@/lib/api';
import { CBT_API_ENDPOINTS, CbtAssessmentData } from '@/lib/cbt-api';

interface ProfileResponse {
    id: string;
    email: string;
    nama: string | null;
    role: string;
}

interface CbtStudentLite {
    id: string;
    cbtAssessment: (CbtAssessmentData & { dinilaiOlehId?: string | null }) | null;
}

export default function GuruProfilPage() {
    const router = useRouter();
    const [profile, setProfile] = useState<ProfileResponse | null>(null);
    const [students, setStudents] = useState<CbtStudentLite[]>([]);
    const [loading, setLoading] = useState(true);

    const getAuthHeaders = () => {
        const token =
            localStorage.getItem('cms_access_token') || localStorage.getItem('access_token');
        return {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token || ''}`,
        };
    };

    const loadProfile = useCallback(async () => {
        setLoading(true);
        try {
            const [resMe, resCbt] = await Promise.all([
                fetch(API_ENDPOINTS.AUTH.ME, { headers: getAuthHeaders() }),
                fetch(CBT_API_ENDPOINTS.GURU.LIST(), { headers: getAuthHeaders() }),
            ]);

            if (resMe.status === 401 || resMe.status === 403) {
                router.replace('/login');
                return;
            }

            if (resMe.ok) {
                const me = (await resMe.json()) as ProfileResponse;
                setProfile(me);
            }
            if (resCbt.ok) {
                const cbt = await resCbt.json();
                setStudents(Array.isArray(cbt.data) ? cbt.data : []);
            }
        } catch {
            // Leave fallback cleanly
        } finally {
            setLoading(false);
        }
    }, [router]);

    useEffect(() => {
        const t = setTimeout(() => {
            void loadProfile();
        }, 0);
        return () => clearTimeout(t);
    }, [loadProfile]);

    const handleLogout = () => {
        localStorage.removeItem('cms_access_token');
        localStorage.removeItem('cms_user');
        localStorage.removeItem('access_token');
        localStorage.removeItem('user');
        router.push('/login');
    };

    const stats = useMemo(() => {
        const totalGradedAll = students.filter(
            (s) => s.cbtAssessment?.statusProgres === 'SELESAI',
        ).length;
        const gradedByMe = profile?.id
            ? students.filter(
                  (s) =>
                      s.cbtAssessment?.dinilaiOlehId === profile.id ||
                      s.cbtAssessment?.dinilaiOleh?.id === profile.id,
              ).length
            : 0;
        return { totalGradedAll, gradedByMe };
    }, [students, profile]);

    return (
        <div className="space-y-6 max-w-4xl">
            <div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2.5">
                    <UserCircle className="w-6 h-6 text-emerald-500" />
                    <span>Profil Akun Penguji CBT</span>
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Informasi identitas akun, hak akses portal penilaian CBT, dan ringkasan kontribusi penilaian Anda.
                </p>
            </div>

            {loading ? (
                <div className="bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 animate-pulse space-y-4">
                    <div className="h-14 w-14 rounded-2xl bg-slate-200 dark:bg-slate-800" />
                    <div className="h-5 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
                    <div className="h-4 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Kartu Identitas */}
                    <div className="md:col-span-2 bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-6 shadow-xs space-y-6">
                        <div className="flex items-center gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
                            <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center text-lg font-black shrink-0">
                                {profile?.nama ? profile.nama.substring(0, 2).toUpperCase() : 'GU'}
                            </div>
                            <div className="min-w-0">
                                <div className="text-lg font-extrabold text-slate-900 dark:text-white truncate">
                                    {profile?.nama || 'Tim Penguji CBT'}
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                                    <Mail className="w-3.5 h-3.5 text-emerald-500" />
                                    <span className="font-mono">{profile?.email || '-'}</span>
                                </div>
                                <span className="mt-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-500/15 text-indigo-500 dark:text-indigo-400 border border-indigo-500/30">
                                    <ShieldCheck className="w-3 h-3" />
                                    <span>
                                        {profile?.role === 'GURU'
                                            ? 'GURU PENILAI CBT'
                                            : profile?.role || 'GURU'}
                                    </span>
                                </span>
                            </div>
                        </div>

                        {/* Hak Akses Akun */}
                        <div className="space-y-3">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Matriks Hak Akses Role
                            </h3>

                            <div className="space-y-2 text-xs">
                                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 font-semibold text-emerald-900 dark:text-emerald-200">
                                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                        <span>Input, Edit &amp; Finalisasi Nilai CBT Calon Siswa</span>
                                    </div>
                                    <span className="text-[10px] font-extrabold text-emerald-700 dark:text-emerald-400 uppercase">
                                        Diizinkan
                                    </span>
                                </div>

                                <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 font-semibold text-emerald-900 dark:text-emerald-200">
                                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                        <span>Rekapitulasi, Cetak Laporan &amp; Export Nilai CBT</span>
                                    </div>
                                    <span className="text-[10px] font-extrabold text-emerald-700 dark:text-emerald-400 uppercase">
                                        Diizinkan
                                    </span>
                                </div>

                                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 font-semibold text-slate-600 dark:text-slate-300">
                                        <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                                        <span>Pengaturan Sistem CMS Admin &amp; Manajemen Pengguna</span>
                                    </div>
                                    <span className="text-[10px] font-bold text-slate-400 uppercase">
                                        {profile?.role === 'ADMIN' ? 'Diizinkan (Admin)' : 'Khusus Admin'}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                            <p className="text-[11px] text-slate-400">
                                Untuk perubahan password atau email akun Guru, silakan hubungi Administrator Panitia SPMB.
                            </p>
                            <button
                                type="button"
                                onClick={handleLogout}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                            >
                                <LogOut className="w-3.5 h-3.5" />
                                <span>Logout dari Portal</span>
                            </button>
                        </div>
                    </div>

                    {/* Ringkasan Aktivitas */}
                    <div className="space-y-4">
                        <div className="bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 shadow-xs space-y-2">
                            <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                                <span>Dinilai Oleh Anda</span>
                                <Award className="w-4 h-4 text-emerald-500" />
                            </div>
                            <div className="text-3xl font-black text-emerald-500">
                                {stats.gradedByMe}
                            </div>
                            <p className="text-[11px] text-slate-400">
                                Total peserta yang evaluasinya tercatat atas akun Anda
                            </p>
                        </div>

                        <div className="bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 shadow-xs space-y-2">
                            <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                                <span>Total Selesai (Semua Penguji)</span>
                                <ClipboardCheck className="w-4 h-4 text-indigo-500" />
                            </div>
                            <div className="text-3xl font-black text-slate-900 dark:text-white">
                                {stats.totalGradedAll}
                            </div>
                            <p className="text-[11px] text-slate-400">
                                Jumlah keseluruhan calon siswa berstatus selesai dinilai
                            </p>
                        </div>

                        <div className="bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800/80 rounded-2xl p-5 shadow-xs space-y-2.5">
                            <div className="text-xs font-bold text-slate-900 dark:text-white">
                                Navigasi Cepat
                            </div>
                            <Link
                                href="/guru/penilaian-cbt"
                                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                            >
                                <ClipboardCheck className="w-3.5 h-3.5" />
                                <span>Buka Penilaian CBT</span>
                            </Link>
                            <Link
                                href="/guru/rekap-nilai"
                                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold transition"
                            >
                                <Printer className="w-3.5 h-3.5" />
                                <span>Buka Rekap &amp; Cetak</span>
                            </Link>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
