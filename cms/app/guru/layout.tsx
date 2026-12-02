'use client';

import { Suspense, useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
    ArrowLeftRight,
    ChevronDown,
    ClipboardCheck,
    Clock,
    LayoutDashboard,
    LogOut,
    Menu,
    Moon,
    PanelLeftClose,
    PanelLeftOpen,
    Printer,
    ShieldCheck,
    Sun,
    UserCircle,
    X,
} from 'lucide-react';

interface GuruUser {
    userId?: string;
    nama?: string;
    email?: string;
    role?: string;
}

function GuruLayoutInner({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [isCollapsed, setIsCollapsed] = useState(false);
    const [guruUser, setGuruUser] = useState<GuruUser | null>(null);
    const [isCheckingAuth, setIsCheckingAuth] = useState(true);
    const [isDark, setIsDark] = useState(true);
    const [currentTime, setCurrentTime] = useState<string>('');
    const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
        evaluasi: true,
        akun: true,
    });

    // Live clock matching Admin CMS
    useEffect(() => {
        const updateClock = () => {
            const now = new Date();
            const dateStr = now.toLocaleDateString('id-ID', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
            });
            const timeStr = now.toLocaleTimeString('id-ID', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
            });
            setCurrentTime(`${dateStr} • ${timeStr} WIB`);
        };
        updateClock();
        const timer = setInterval(updateClock, 1000);
        return () => clearInterval(timer);
    }, []);

    // Initialize Theme, Sidebar state, and Auth safely
    useEffect(() => {
        const savedTheme = localStorage.getItem('cms_theme');
        const prefersLight = savedTheme === 'light';
        if (prefersLight) {
            document.documentElement.classList.remove('dark');
        } else {
            document.documentElement.classList.add('dark');
        }

        const savedCollapsed = localStorage.getItem('cms_guru_sidebar_collapsed') === 'true';
        const token =
            localStorage.getItem('cms_access_token') || localStorage.getItem('access_token');
        const rawUser = localStorage.getItem('cms_user') || localStorage.getItem('user');

        const timer = setTimeout(() => {
            setIsDark(!prefersLight);
            setIsCollapsed(savedCollapsed);

            if (!token || !rawUser) {
                router.replace('/login');
                return;
            }

            try {
                const parsed = JSON.parse(rawUser) as GuruUser;
                if (parsed.role !== 'GURU' && parsed.role !== 'ADMIN') {
                    router.replace('/login');
                    return;
                }
                setGuruUser(parsed);
            } catch {
                router.replace('/login');
                return;
            } finally {
                setIsCheckingAuth(false);
            }
        }, 0);

        return () => clearTimeout(timer);
    }, [router]);

    const toggleTheme = () => {
        const nextDark = !isDark;
        setIsDark(nextDark);
        if (nextDark) {
            document.documentElement.classList.add('dark');
            localStorage.setItem('cms_theme', 'dark');
        } else {
            document.documentElement.classList.remove('dark');
            localStorage.setItem('cms_theme', 'light');
        }
    };

    const toggleCollapse = () => {
        const next = !isCollapsed;
        setIsCollapsed(next);
        localStorage.setItem('cms_guru_sidebar_collapsed', String(next));
    };

    const toggleGroup = (key: string) => {
        setOpenGroups((prev) => ({
            ...prev,
            [key]: !prev[key],
        }));
    };

    const handleLogout = () => {
        localStorage.removeItem('cms_access_token');
        localStorage.removeItem('cms_user');
        localStorage.removeItem('access_token');
        localStorage.removeItem('user');
        router.push('/login');
    };

    const getInitials = (name?: string) => {
        if (!name || !name.trim()) return 'GU';
        const parts = name.trim().split(/\s+/);
        if (parts.length >= 2) {
            return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
        }
        return name.trim().substring(0, 2).toUpperCase();
    };

    const getPageTitle = () => {
        if (pathname === '/guru') return 'Dashboard Guru Penguji CBT';
        if (pathname === '/guru/penilaian-cbt') return 'Penilaian CBT Calon Siswa';
        if (pathname.startsWith('/guru/penilaian-cbt/')) return 'Lembar Penilaian CBT Siswa';
        if (pathname === '/guru/rekap-nilai') return 'Rekap & Cetak Nilai CBT';
        if (pathname === '/guru/profil') return 'Profil Akun Guru Penguji';
        return 'Portal Guru CBT • SMK MUSKA';
    };

    const navGroups = [
        {
            key: 'evaluasi',
            title: 'Evaluasi & Seleksi',
            items: [
                {
                    name: 'Penilaian CBT',
                    href: '/guru/penilaian-cbt',
                    icon: ClipboardCheck,
                },
                {
                    name: 'Rekap & Cetak Nilai',
                    href: '/guru/rekap-nilai',
                    icon: Printer,
                },
            ],
        },
        {
            key: 'akun',
            title: 'Pengaturan Akun',
            items: [
                {
                    name: 'Profil Akun',
                    href: '/guru/profil',
                    icon: UserCircle,
                },
            ],
        },
    ];

    if (isCheckingAuth || !guruUser) {
        return (
            <div className="min-h-screen bg-slate-950 flex items-center justify-center font-sans">
                <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    return (
        <div
            className={`min-h-screen flex antialiased font-sans transition-colors duration-200 ${
                isDark ? 'bg-slate-900 text-slate-100' : 'bg-slate-100 text-slate-800'
            }`}
        >
            {/* Mobile Backdrop */}
            {sidebarOpen && (
                <div
                    onClick={() => setSidebarOpen(false)}
                    className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden print:hidden"
                />
            )}

            {/* Sidebar Desktop & Mobile */}
            <aside
                className={`fixed lg:sticky top-0 left-0 bottom-0 z-50 border-r flex flex-col justify-between shrink-0 h-screen transition-all duration-300 ease-in-out print:hidden ${
                    isCollapsed ? 'lg:w-20 w-64' : 'w-64'
                } ${
                    isDark
                        ? 'bg-slate-950 border-slate-800/80 text-slate-200'
                        : 'bg-white border-slate-200 text-slate-700 shadow-md'
                } ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
            >
                <div className="flex flex-col flex-1 min-h-0">
                    {/* Brand Header */}
                    <div
                        className={`h-16 flex items-center border-b transition-colors ${
                            isCollapsed ? 'lg:justify-center justify-between px-3' : 'justify-between px-4'
                        } ${
                            isDark
                                ? 'border-slate-800/80 bg-slate-950/50'
                                : 'border-slate-200 bg-slate-50/80'
                        }`}
                    >
                        <Link
                            href="/guru"
                            onClick={() => setSidebarOpen(false)}
                            className={`flex items-center gap-3 group min-w-0 ${
                                isCollapsed ? 'lg:justify-center' : ''
                            }`}
                            title="Portal Guru CBT SMK MUSKA"
                        >
                            <div className="w-11 h-11 flex items-center justify-center shrink-0">
                                <img
                                    src="/logo.png"
                                    onError={(e) => {
                                        e.currentTarget.src = '/logo.svg';
                                    }}
                                    alt="Logo SMK Muhammadiyah Sekampung"
                                    className="w-full h-full object-contain filter drop-shadow-sm"
                                />
                            </div>
                            <div
                                className={`min-w-0 transition-all duration-200 ${
                                    isCollapsed ? 'lg:hidden block' : 'block'
                                }`}
                            >
                                <div
                                    className={`text-sm font-extrabold tracking-wider uppercase leading-tight ${
                                        isDark ? 'text-white' : 'text-slate-900'
                                    }`}
                                >
                                    PORTAL GURU
                                </div>
                                <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 truncate">
                                    SMK MUSKA • CBT
                                </div>
                            </div>
                        </Link>

                        <button
                            onClick={() => setSidebarOpen(false)}
                            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                            aria-label="Tutup Menu"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {/* Navigation Menu */}
                    <nav className="p-3 space-y-2 flex-1 overflow-y-auto scrollbar-thin">
                        {/* Standalone: Dashboard */}
                        <div>
                            <div
                                className={`text-[10px] font-bold uppercase tracking-widest px-3 mb-1.5 ${
                                    isCollapsed ? 'lg:hidden block' : 'block'
                                } ${isDark ? 'text-slate-500' : 'text-slate-400'}`}
                            >
                                Utama
                            </div>
                            <Link
                                href="/guru"
                                onClick={() => setSidebarOpen(false)}
                                title={isCollapsed ? 'Dashboard' : undefined}
                                className={`flex items-center gap-3 rounded-xl text-xs font-semibold transition-all ${
                                    isCollapsed
                                        ? 'lg:justify-center lg:px-0 lg:w-11 lg:h-11 lg:mx-auto px-3 py-2.5'
                                        : 'px-3 py-2.5'
                                } ${
                                    pathname === '/guru'
                                        ? 'bg-emerald-600 text-white shadow-sm font-bold'
                                        : isDark
                                        ? 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                                        : 'text-slate-600 hover:text-emerald-700 hover:bg-emerald-50'
                                }`}
                            >
                                <LayoutDashboard className="w-4 h-4 shrink-0" />
                                <span
                                    className={`truncate ${
                                        isCollapsed ? 'lg:hidden block' : 'block'
                                    }`}
                                >
                                    Dashboard
                                </span>
                            </Link>
                        </div>

                        {/* Collapsible Groups */}
                        {navGroups.map((group) => {
                            const isGroupOpen = openGroups[group.key] ?? true;
                            const hasActiveChild = group.items.some(
                                (i) => pathname === i.href || pathname.startsWith(`${i.href}/`),
                            );

                            return (
                                <div key={group.key} className="pt-2">
                                    <button
                                        type="button"
                                        onClick={() => toggleGroup(group.key)}
                                        className={`w-full items-center justify-between px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-lg transition cursor-pointer ${
                                            isCollapsed ? 'lg:hidden flex' : 'flex'
                                        } ${
                                            hasActiveChild
                                                ? isDark
                                                    ? 'text-emerald-400 font-extrabold'
                                                    : 'text-emerald-700 font-extrabold'
                                                : isDark
                                                ? 'text-slate-400 hover:text-slate-200'
                                                : 'text-slate-500 hover:text-slate-800'
                                        }`}
                                    >
                                        <span>{group.title}</span>
                                        <ChevronDown
                                            className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                                isGroupOpen ? 'rotate-0' : '-rotate-90'
                                            }`}
                                        />
                                    </button>

                                    <div
                                        className={`h-px my-2 ${
                                            isCollapsed ? 'lg:block hidden' : 'hidden'
                                        } ${isDark ? 'bg-slate-800/80' : 'bg-slate-200'}`}
                                    />

                                    {(isGroupOpen || isCollapsed) && (
                                        <div className="mt-1 space-y-1">
                                            {group.items.map((item) => {
                                                const active = pathname === item.href;
                                                const IconComponent = item.icon;
                                                return (
                                                    <Link
                                                        key={item.href}
                                                        href={item.href}
                                                        onClick={() => setSidebarOpen(false)}
                                                        title={isCollapsed ? item.name : undefined}
                                                        className={`flex items-center gap-3 rounded-xl text-xs font-semibold transition-all ${
                                                            isCollapsed
                                                                ? 'lg:justify-center lg:px-0 lg:w-11 lg:h-11 lg:mx-auto px-3 py-2'
                                                                : 'px-3 py-2'
                                                        } ${
                                                            active
                                                                ? 'bg-emerald-600 text-white shadow-sm font-bold'
                                                                : isDark
                                                                ? 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                                                                : 'text-slate-600 hover:text-emerald-700 hover:bg-emerald-50'
                                                        }`}
                                                    >
                                                        <IconComponent className="w-4 h-4 shrink-0" />
                                                        <span
                                                            className={`truncate ${
                                                                isCollapsed ? 'lg:hidden block' : 'block'
                                                            }`}
                                                        >
                                                            {item.name}
                                                        </span>
                                                    </Link>
                                                );
                                            })}

                                            {/* Logout Item di Sidebar Menu (Bagian Pengaturan Akun) */}
                                            {group.key === 'akun' && (
                                                <button
                                                    type="button"
                                                    onClick={handleLogout}
                                                    title={isCollapsed ? 'Logout' : undefined}
                                                    className={`w-full flex items-center gap-3 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                                                        isCollapsed
                                                            ? 'lg:justify-center lg:px-0 lg:w-11 lg:h-11 lg:mx-auto px-3 py-2'
                                                            : 'px-3 py-2'
                                                    } ${
                                                        isDark
                                                            ? 'text-rose-400 hover:text-rose-200 hover:bg-rose-500/15'
                                                            : 'text-rose-600 hover:text-rose-700 hover:bg-rose-50'
                                                    }`}
                                                >
                                                    <LogOut className="w-4 h-4 shrink-0" />
                                                    <span
                                                        className={`truncate ${
                                                            isCollapsed ? 'lg:hidden block' : 'block'
                                                        }`}
                                                    >
                                                        Logout
                                                    </span>
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}

                        {guruUser.role === 'ADMIN' && (
                            <div className="pt-2">
                                <div
                                    className={`h-px mb-2 ${
                                        isDark ? 'bg-slate-800/80' : 'bg-slate-200'
                                    }`}
                                />
                                <Link
                                    href="/"
                                    onClick={() => setSidebarOpen(false)}
                                    title={isCollapsed ? 'Kembali ke CMS Admin' : undefined}
                                    className={`flex items-center gap-3 rounded-xl text-xs font-semibold transition-all ${
                                        isCollapsed
                                            ? 'lg:justify-center lg:px-0 lg:w-11 lg:h-11 lg:mx-auto px-3 py-2'
                                            : 'px-3 py-2'
                                    } ${
                                        isDark
                                            ? 'text-indigo-400 hover:text-white hover:bg-indigo-950/60'
                                            : 'text-indigo-700 hover:bg-indigo-50'
                                    }`}
                                >
                                    <ArrowLeftRight className="w-4 h-4 shrink-0" />
                                    <span
                                        className={`truncate ${
                                            isCollapsed ? 'lg:hidden block' : 'block'
                                        }`}
                                    >
                                        Kembali ke CMS Admin
                                    </span>
                                </Link>
                            </div>
                        )}
                    </nav>
                </div>

                {/* Footer Sidebar (User Profile Card, Logout & Info Sistem) */}
                <div
                    className={`p-3 border-t ${
                        isDark
                            ? 'border-slate-800/80 bg-slate-950/90'
                            : 'border-slate-200 bg-slate-50/90'
                    }`}
                >
                    {/* Expanded & Mobile Footer */}
                    <div className={isCollapsed ? 'lg:hidden block' : 'block'}>
                        <Link
                            href="/guru/profil"
                            onClick={() => setSidebarOpen(false)}
                            className={`flex items-center gap-2.5 mb-2.5 p-1.5 rounded-xl transition ${
                                isDark ? 'hover:bg-slate-900' : 'hover:bg-white'
                            }`}
                        >
                            <div
                                className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 ${
                                    isDark
                                        ? 'bg-slate-800 border border-slate-700 text-emerald-400'
                                        : 'bg-emerald-100 text-emerald-800'
                                }`}
                            >
                                {getInitials(guruUser.nama)}
                            </div>
                            <div className="min-w-0 flex-1">
                                <div
                                    className={`text-xs font-bold truncate ${
                                        isDark ? 'text-white' : 'text-slate-800'
                                    }`}
                                >
                                    {guruUser.nama || 'Tim Penguji CBT'}
                                </div>
                                <div
                                    className={`text-[10px] truncate ${
                                        isDark ? 'text-slate-400' : 'text-slate-500'
                                    }`}
                                >
                                    {guruUser.email || 'guru@muska.sch.id'}
                                </div>
                            </div>
                        </Link>
                        <button
                            type="button"
                            onClick={handleLogout}
                            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-rose-600 dark:text-rose-300 bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 border border-rose-200 dark:border-rose-500/20 rounded-xl transition cursor-pointer"
                        >
                            <LogOut className="w-3.5 h-3.5" />
                            <span>Keluar Panel</span>
                        </button>
                        <div
                            className={`mt-2.5 pt-2 border-t text-center text-[10px] font-medium ${
                                isDark
                                    ? 'border-slate-800/80 text-slate-500'
                                    : 'border-slate-200/80 text-slate-400'
                            }`}
                        >
                            &copy; {new Date().getFullYear()} SPMB SMK MUSKA
                        </div>
                    </div>

                    {/* Collapsed Desktop Footer */}
                    <div
                        className={`space-y-2 ${
                            isCollapsed ? 'lg:flex lg:flex-col lg:items-center hidden' : 'hidden'
                        }`}
                    >
                        <Link
                            href="/guru/profil"
                            className={`w-10 h-10 rounded-xl flex items-center justify-center text-xs font-bold border transition ${
                                isDark
                                    ? 'bg-slate-800 border-slate-700 text-emerald-400 hover:border-emerald-500'
                                    : 'bg-emerald-100 border-emerald-200 text-emerald-800 hover:border-emerald-400'
                            }`}
                            title={`${guruUser.nama || 'Tim Penguji CBT'} (${guruUser.email || ''})`}
                        >
                            {getInitials(guruUser.nama)}
                        </Link>
                        <button
                            type="button"
                            onClick={handleLogout}
                            title="Logout / Keluar Panel"
                            className="w-10 h-10 flex items-center justify-center text-rose-500 hover:text-white hover:bg-rose-600 rounded-xl transition cursor-pointer"
                        >
                            <LogOut className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </aside>

            {/* Main Content Area */}
            <div
                className={`flex-1 flex flex-col min-w-0 min-h-screen ${
                    isDark ? 'bg-slate-900' : 'bg-slate-100/70'
                }`}
            >
                {/* Header Navbar */}
                <header
                    className={`h-16 border-b sticky top-0 z-30 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between transition-colors print:hidden ${
                        isDark
                            ? 'bg-slate-950/80 border-slate-800/80'
                            : 'bg-white/80 border-slate-200'
                    }`}
                >
                    <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                        <button
                            type="button"
                            onClick={() => setSidebarOpen(true)}
                            className={`p-2 rounded-lg lg:hidden cursor-pointer ${
                                isDark
                                    ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                                    : 'text-slate-600 hover:bg-slate-100'
                            }`}
                            aria-label="Buka Menu"
                        >
                            <Menu className="w-5 h-5" />
                        </button>

                        <button
                            type="button"
                            onClick={toggleCollapse}
                            className={`hidden lg:flex p-2 rounded-xl transition cursor-pointer ${
                                isDark
                                    ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                            }`}
                            title={isCollapsed ? 'Perluas Sidebar' : 'Kecilkan Sidebar'}
                            aria-label="Toggle Minimize Sidebar"
                        >
                            {isCollapsed ? (
                                <PanelLeftOpen className="w-5 h-5" />
                            ) : (
                                <PanelLeftClose className="w-5 h-5" />
                            )}
                        </button>

                        <h1
                            className={`text-sm font-bold tracking-tight truncate ${
                                isDark ? 'text-white' : 'text-slate-900'
                            }`}
                        >
                            {getPageTitle()}
                        </h1>
                    </div>

                    <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                        {currentTime && (
                            <div
                                className={`hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-mono font-medium shadow-2xs ${
                                    isDark
                                        ? 'bg-slate-950/80 text-emerald-400 border-slate-800'
                                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                }`}
                            >
                                <Clock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                <span>{currentTime}</span>
                            </div>
                        )}

                        <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-indigo-500/15 text-indigo-500 dark:text-indigo-400 border border-indigo-500/30">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>{guruUser.role === 'GURU' ? 'GURU PENILAI CBT' : guruUser.role}</span>
                        </span>

                        <button
                            type="button"
                            onClick={toggleTheme}
                            className={`p-2 rounded-xl transition cursor-pointer ${
                                isDark
                                    ? 'bg-slate-800 text-amber-300 hover:bg-slate-700 border border-slate-700'
                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
                            }`}
                            title={isDark ? 'Beralih ke Light Mode' : 'Beralih ke Dark Mode'}
                            aria-label="Toggle Theme"
                        >
                            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                        </button>
                    </div>
                </header>

                {/* Page Content Container */}
                <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
                    {children}
                </main>
            </div>
        </div>
    );
}

export default function GuruLayout({ children }: { children: React.ReactNode }) {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen bg-slate-950 flex items-center justify-center font-sans">
                    <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                </div>
            }
        >
            <GuruLayoutInner>{children}</GuruLayoutInner>
        </Suspense>
    );
}
