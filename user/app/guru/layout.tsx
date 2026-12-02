'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Award, LogOut, Moon, ShieldCheck, Sun } from 'lucide-react';

interface StoredUser {
    userId?: string;
    nama?: string;
    email?: string;
    role?: string;
}

function UserGuruLayoutInner({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const [authorizedUser, setAuthorizedUser] = useState<StoredUser | null>(null);
    const [isDark, setIsDark] = useState(false);

    useEffect(() => {
        const storedTheme = localStorage.getItem('theme');
        const prefersDark =
            storedTheme === 'dark' || document.documentElement.classList.contains('dark');
        if (prefersDark) {
            document.documentElement.classList.add('dark');
        }
        const token = localStorage.getItem('access_token');
        const rawUser = localStorage.getItem('user');

        const t = setTimeout(() => {
            setIsDark(prefersDark);
            if (!token || !rawUser) {
                router.replace('/login');
                return;
            }
            try {
                const parsed = JSON.parse(rawUser) as StoredUser;
                if (parsed.role !== 'GURU' && parsed.role !== 'ADMIN') {
                    router.replace('/dashboard');
                    return;
                }
                setAuthorizedUser(parsed);
            } catch {
                router.replace('/login');
            }
        }, 0);

        return () => clearTimeout(t);
    }, [router]);

    const toggleTheme = () => {
        const nextDark = !isDark;
        setIsDark(nextDark);
        if (nextDark) {
            document.documentElement.classList.add('dark');
            localStorage.setItem('theme', 'dark');
        } else {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('theme', 'light');
        }
    };

    const handleLogout = () => {
        localStorage.removeItem('access_token');
        localStorage.removeItem('user');
        router.push('/login');
    };

    if (!authorizedUser) {
        return (
            <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
                <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans transition-colors">
            <header className="sticky top-0 z-30 h-16 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between">
                <Link href="/guru/penilaian-cbt" className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 p-1 flex items-center justify-center shrink-0">
                        <img
                            src="/logo.png"
                            alt="Logo SMK Muska"
                            className="w-full h-full object-contain"
                            onError={(e) => {
                                e.currentTarget.src = '/logo.svg';
                            }}
                        />
                    </div>
                    <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-extrabold tracking-tight text-slate-900 dark:text-white truncate flex items-center gap-2">
                            <span>Portal Penilaian CBT</span>
                            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
                                <ShieldCheck className="w-3 h-3" />
                                {authorizedUser.role}
                            </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            SPMB SMK Muhammadiyah Sekampung
                        </div>
                    </div>
                </Link>

                <div className="flex items-center gap-2 sm:gap-3">
                    <Link
                        href="/pengumuman"
                        className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition"
                    >
                        <Award className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Cek Pengumuman</span>
                    </Link>

                    <button
                        type="button"
                        onClick={toggleTheme}
                        className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                        title="Ganti Tema"
                    >
                        {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
                    </button>

                    <div className="hidden sm:flex flex-col items-end text-right mr-1">
                        <span className="text-xs font-bold text-slate-800 dark:text-white leading-tight">
                            {authorizedUser.nama || 'Tim Penguji CBT'}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            Penguji Seleksi Masuk
                        </span>
                    </div>

                    <button
                        type="button"
                        onClick={handleLogout}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40 border border-rose-200 dark:border-rose-800/60 transition cursor-pointer"
                    >
                        <LogOut className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Keluar</span>
                    </button>
                </div>
            </header>

            <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">{children}</main>
        </div>
    );
}

export default function UserGuruLayout({ children }: { children: React.ReactNode }) {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
                    <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                </div>
            }
        >
            <UserGuruLayoutInner>{children}</UserGuruLayoutInner>
        </Suspense>
    );
}
