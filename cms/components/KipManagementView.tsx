'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
    CreditCard,
    Search,
    RefreshCw,
    CheckCircle2,
    XCircle,
    Clock,
    Eye,
    Trash2,
    Edit3,
    X,
    FileText,
    Loader2,
    Sparkles,
    AlertCircle,
    User,
} from 'lucide-react';
import { API_ENDPOINTS, API_BASE_URL, getAuthHeaders } from '@/lib/api';
import { cmsToast, useToast } from '@/components/ToastProvider';
import Pagination from '@/components/Pagination';

type KipStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

interface KipSubmissionAdmin {
    id: string;
    userId: string;
    nomorKip: string;
    namaDiKartu: string;
    documentType?: string;
    namaPemegang?: string;
    tanggalLahir?: string;
    nisn?: string;
    jenisKelamin?: string;
    namaIbuWali?: string;
    namaAyahWali?: string;
    alamat?: string;
    nomorKartu?: string;
    extractedData?: Record<string, string | undefined>;
    imageUrl: string;
    ocrRawText: string | null;
    status: KipStatus;
    catatanAdmin: string | null;
    createdAt: string;
    user?: {
        id: string;
        nama: string | null;
        email: string;
        pendaftaran?: {
            id: string;
            nomorPendaftaran: string | null;
            namaLengkap: string | null;
            nisn: string;
            nik: string;
            jurusan: string;
            noHpWa: string | null;
        } | null;
    };
}

interface KipStats {
    total: number;
    pending: number;
    verified: number;
    rejected: number;
}

const ITEMS_PER_PAGE = 10;

export default function KipManagementView() {
    const router = useRouter();
    const { confirmAction } = useToast();

    const [items, setItems] = useState<KipSubmissionAdmin[]>([]);
    const [stats, setStats] = useState<KipStats>({
        total: 0,
        pending: 0,
        verified: 0,
        rejected: 0,
    });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Filter & pagination
    const [search, setSearch] = useState('');
    const [filterStatus, setFilterStatus] = useState<'ALL' | KipStatus>('ALL');
    const [currentPage, setCurrentPage] = useState(1);

    // Modal Inspect Side-by-Side (Foto Kartu vs Hasil OCR + Approve/Reject)
    const [inspectItem, setInspectItem] = useState<KipSubmissionAdmin | null>(null);
    const [inspectNote, setInspectNote] = useState('');
    const [updatingId, setUpdatingId] = useState<string | null>(null);

    // Modal Edit Data KIP (CRUD Update)
    const [editItem, setEditItem] = useState<KipSubmissionAdmin | null>(null);
    const [editForm, setEditForm] = useState({
        nomorKip: '',
        namaDiKartu: '',
        nama_pemegang: '',
        tanggal_lahir: '',
        nisn: '',
        jenis_kelamin: '',
        nama_ibu_wali: '',
        nama_ayah_wali: '',
        alamat: '',
        nomor_kartu: '',
        status: 'PENDING' as KipStatus,
        catatanAdmin: '',
    });
    const [savingEdit, setSavingEdit] = useState(false);

    const fetchKipList = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            if (filterStatus !== 'ALL') params.set('status', filterStatus);
            if (search.trim()) params.set('search', search.trim());

            const res = await fetch(`${API_ENDPOINTS.ADMIN.KIP_LIST}?${params.toString()}`, {
                headers: getAuthHeaders(),
            });

            if (res.status === 401 || res.status === 403) {
                localStorage.removeItem('access_token');
                localStorage.removeItem('user');
                router.push('/login?expired=1');
                return;
            }

            if (!res.ok) {
                const errData = await res.json().catch(() => null);
                throw new Error(errData?.message || 'Gagal memuat daftar pengajuan KIP.');
            }

            const data = await res.json();
            setItems(data.items || []);
            if (data.stats) {
                setStats(data.stats);
            }
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Gagal terhubung ke backend.');
        } finally {
            setLoading(false);
        }
    }, [filterStatus, search, router]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setCurrentPage(1);
            void fetchKipList();
        }, 250);
        return () => clearTimeout(timer);
    }, [fetchKipList]);

    const totalPages = Math.max(1, Math.ceil(items.length / ITEMS_PER_PAGE));
    const currentItems = useMemo(
        () => items.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE),
        [items, currentPage],
    );

    const getImageUrl = (url: string) => {
        if (!url) return '/logo.png';
        if (url.startsWith('http://') || url.startsWith('https://')) return url;
        return `${API_BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`;
    };

    const handleVerifyStatus = async (
        item: KipSubmissionAdmin,
        status: 'VERIFIED' | 'REJECTED',
        catatan?: string,
    ) => {
        setUpdatingId(item.id);
        try {
            const defaultNote =
                status === 'VERIFIED'
                    ? 'Kartu Indonesia Pintar (KIP) telah diverifikasi dan disetujui panitia.'
                    : 'Pengajuan KIP ditolak. Pastikan foto kartu KIP jelas dan sesuai identitas pendaftar.';

            const res = await fetch(API_ENDPOINTS.ADMIN.KIP_VERIFY(item.id), {
                method: 'PUT',
                headers: getAuthHeaders(),
                body: JSON.stringify({
                    status,
                    catatanAdmin: catatan !== undefined && catatan.trim() ? catatan.trim() : defaultNote,
                }),
            });

            const result = await res.json();
            if (!res.ok) {
                throw new Error(result?.message || 'Gagal memperbarui status KIP.');
            }

            cmsToast.success(
                status === 'VERIFIED'
                    ? `Kartu KIP #${item.nomorKip} disetujui (VERIFIED).`
                    : `Kartu KIP #${item.nomorKip} ditolak (REJECTED).`,
            );
            setInspectItem(null);
            await fetchKipList();
        } catch (err: unknown) {
            cmsToast.error(err instanceof Error ? err.message : 'Gagal memperbarui status KIP.');
        } finally {
            setUpdatingId(null);
        }
    };

    const handleOpenInspect = (item: KipSubmissionAdmin) => {
        setInspectItem(item);
        setInspectNote(item.catatanAdmin || '');
    };

    const handleOpenEdit = (item: KipSubmissionAdmin) => {
        const ext = item.extractedData || {};
        setEditItem(item);
        setEditForm({
            nomorKip: item.nomorKartu || ext.nomor_kartu || item.nomorKip || '',
            namaDiKartu: item.namaPemegang || ext.nama_pemegang || item.namaDiKartu || '',
            nama_pemegang: item.namaPemegang || ext.nama_pemegang || item.namaDiKartu || '',
            tanggal_lahir: item.tanggalLahir || ext.tanggal_lahir || '',
            nisn: item.nisn || ext.nisn || '',
            jenis_kelamin: item.jenisKelamin || ext.jenis_kelamin || '',
            nama_ibu_wali: item.namaIbuWali || ext.nama_ibu_wali || '',
            nama_ayah_wali: item.namaAyahWali || ext.nama_ayah_wali || '',
            alamat: item.alamat || ext.alamat || '',
            nomor_kartu: item.nomorKartu || ext.nomor_kartu || item.nomorKip || '',
            status: item.status,
            catatanAdmin: item.catatanAdmin || '',
        });
    };

    const handleSaveEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editItem) return;

        setSavingEdit(true);
        try {
            const res = await fetch(API_ENDPOINTS.ADMIN.KIP_UPDATE(editItem.id), {
                method: 'PUT',
                headers: getAuthHeaders(),
                body: JSON.stringify(editForm),
            });
            const result = await res.json();
            if (!res.ok) {
                throw new Error(result?.message || 'Gagal memperbarui data KIP.');
            }
            cmsToast.update(`Data KIP #${editForm.nomorKip} berhasil diperbarui.`);
            setEditItem(null);
            await fetchKipList();
        } catch (err: unknown) {
            cmsToast.error(err instanceof Error ? err.message : 'Gagal menyimpan perubahan KIP.');
        } finally {
            setSavingEdit(false);
        }
    };

    const handleDelete = (item: KipSubmissionAdmin) => {
        confirmAction({
            title: 'Hapus Pengajuan KIP?',
            message: `Yakin ingin menghapus pengajuan KIP #${item.nomorKip} (${item.namaDiKartu})? Tindakan ini tidak dapat dibatalkan.`,
            confirmLabel: 'Ya, Hapus Data',
            type: 'danger',
            onConfirm: async () => {
                const res = await fetch(API_ENDPOINTS.ADMIN.KIP_DELETE(item.id), {
                    method: 'DELETE',
                    headers: getAuthHeaders(),
                });
                const result = await res.json();
                if (!res.ok) {
                    cmsToast.error(result?.message || 'Gagal menghapus data KIP.');
                    return;
                }
                cmsToast.delete(`Pengajuan KIP #${item.nomorKip} dihapus.`);
                if (inspectItem?.id === item.id) setInspectItem(null);
                await fetchKipList();
            },
        });
    };

    return (
        <div className="space-y-6 font-sans pb-10 animate-in fade-in duration-300">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                        <span>Verifikasi Penerima Kartu Indonesia Pintar (KIP)</span>
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        Bandingkan foto kartu KIP yang diunggah siswa dengan hasil pembacaan OCR.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => void fetchKipList()}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 hover:border-emerald-500 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold shadow-2xs transition cursor-pointer self-start sm:self-auto"
                >
                    <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-emerald-600' : ''}`} />
                    <span>Refresh</span>
                </button>
            </div>

            {/* Summary Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="p-4 rounded-2xl bg-slate-900 text-white shadow-xs">
                    <div className="text-[11px] font-bold uppercase text-slate-400">Total Pengajuan KIP</div>
                    <div className="text-2xl font-extrabold mt-1">{stats.total}</div>
                </div>
                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70">
                    <div className="text-[11px] font-bold uppercase text-amber-700 dark:text-amber-400 flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Menunggu</span>
                    </div>
                    <div className="text-2xl font-extrabold text-amber-700 dark:text-amber-300 mt-1">{stats.pending}</div>
                </div>
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70">
                    <div className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Disetujui</span>
                    </div>
                    <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-1">{stats.verified}</div>
                </div>
                <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70">
                    <div className="text-[11px] font-bold uppercase text-rose-700 dark:text-rose-400 flex items-center gap-1">
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Ditolak</span>
                    </div>
                    <div className="text-2xl font-extrabold text-rose-700 dark:text-rose-300 mt-1">{stats.rejected}</div>
                </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between shadow-2xs">
                <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Cari nomor KIP, nama di kartu, nama pendaftar, NISN, atau email..."
                        className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                    />
                </div>

                <div className="flex items-center gap-2">
                    <select
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value as 'ALL' | KipStatus)}
                        className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200 focus:outline-none focus:border-emerald-500"
                    >
                        <option value="ALL">Semua Status</option>
                        <option value="PENDING">PENDING (Menunggu)</option>
                        <option value="VERIFIED">VERIFIED (Disetujui)</option>
                        <option value="REJECTED">REJECTED (Ditolak)</option>
                    </select>
                </div>
            </div>

            {error && (
                <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs sm:text-sm flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{error}</span>
                </div>
            )}

            {/* Tabel Daftar Pengaju KIP */}
            <div className="bg-white dark:bg-slate-950/80 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-slate-100/80 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-bold text-[11px]">
                            <tr>
                                <th className="p-3.5 w-12 text-center border-r border-slate-200/70 dark:border-slate-800/70">No</th>
                                <th className="p-3.5 border-r border-slate-200/70 dark:border-slate-800/70">Foto Kartu</th>
                                <th className="p-3.5 border-r border-slate-200/70 dark:border-slate-800/70">Pendaftar</th>
                                <th className="p-3.5 border-r border-slate-200/70 dark:border-slate-800/70">Nomor & Nama KIP</th>
                                <th className="p-3.5 border-r border-slate-200/70 dark:border-slate-800/70">Hasil OCR</th>
                                <th className="p-3.5 border-r border-slate-200/70 dark:border-slate-800/70">Status & Catatan</th>
                                <th className="p-3.5 text-center border-r border-slate-200/70 dark:border-slate-800/70">Aksi</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
                            {loading ? (
                                <tr>
                                    <td colSpan={7} className="py-12 text-center text-slate-400">
                                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                                        <span>Memuat daftar pengajuan KIP...</span>
                                    </td>
                                </tr>
                            ) : currentItems.length > 0 ? (
                                currentItems.map((item, idx) => {
                                    const imgSrc = getImageUrl(item.imageUrl);
                                    const siswaName =
                                        item.user?.pendaftaran?.namaLengkap ||
                                        item.user?.nama ||
                                        'Siswa Belum Lengkapi Data';
                                    const isBusy = updatingId === item.id;

                                    return (
                                        <tr
                                            key={item.id}
                                            className="hover:bg-slate-50 dark:hover:bg-slate-900/50 transition"
                                        >
                                            <td className="p-3.5 text-center font-mono text-slate-400 border-r border-slate-100 dark:border-slate-800/60">
                                                {(currentPage - 1) * ITEMS_PER_PAGE + idx + 1}
                                            </td>

                                            {/* Thumbnail Foto Kartu */}
                                            <td className="p-3.5 border-r border-slate-100 dark:border-slate-800/60">
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenInspect(item)}
                                                    className="w-24 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 hover:border-emerald-500 transition relative group cursor-pointer block"
                                                    title="Klik untuk Bandingkan Foto vs OCR"
                                                >
                                                    <img
                                                        src={imgSrc}
                                                        alt={`KIP ${item.nomorKip}`}
                                                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                                    />
                                                    <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-white text-[10px] font-bold">
                                                        Periksa
                                                    </span>
                                                </button>
                                            </td>

                                            {/* Data Pendaftar */}
                                            <td className="p-3.5 border-r border-slate-100 dark:border-slate-800/60">
                                                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                                    <User className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                                    <span>{siswaName}</span>
                                                </div>
                                                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                                    {item.user?.pendaftaran?.nisn
                                                        ? `NISN: ${item.user.pendaftaran.nisn}`
                                                        : item.user?.email}
                                                </div>
                                                {item.user?.pendaftaran?.jurusan && (
                                                    <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
                                                        {item.user.pendaftaran.jurusan}
                                                    </div>
                                                )}
                                            </td>

                                            {/* Data KIP */}
                                            <td className="p-3.5 border-r border-slate-100 dark:border-slate-800/60">
                                                <div className="font-mono font-extrabold text-slate-900 dark:text-white text-xs">
                                                    #{item.nomorKip}
                                                </div>
                                                <div className="text-slate-700 dark:text-slate-300 font-semibold mt-0.5">
                                                    {item.namaDiKartu}
                                                </div>
                                                <div className="text-[10px] text-slate-400 mt-0.5">
                                                    {new Date(item.createdAt).toLocaleDateString('id-ID', {
                                                        day: 'numeric',
                                                        month: 'short',
                                                        year: 'numeric',
                                                    })}
                                                </div>
                                            </td>

                                            {/* Preview Hasil OCR */}
                                            {/* Preview Hasil OCR */}
                                            <td className="p-3.5 border-r border-slate-100 dark:border-slate-800/60 max-w-[220px]">
                                                <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[10px] text-slate-600 dark:text-slate-300 max-h-[60px] overflow-y-auto whitespace-pre-wrap break-words">
                                                    {item.ocrRawText ? item.ocrRawText : '(Tidak ada teks mentah OCR)'}
                                                </div>
                                            </td>

                                            {/* Status & Catatan */}
                                            <td className="p-3.5 border-r border-slate-100 dark:border-slate-800/60 max-w-[200px]">
                                                {item.status === 'VERIFIED' ? (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                                        <span>VERIFIED</span>
                                                    </span>
                                                ) : item.status === 'REJECTED' ? (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                                                        <XCircle className="w-3.5 h-3.5" />
                                                        <span>REJECTED</span>
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                                        <Clock className="w-3.5 h-3.5" />
                                                        <span>PENDING</span>
                                                    </span>
                                                )}
                                                {item.catatanAdmin && (
                                                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                                                        {item.catatanAdmin}
                                                    </p>
                                                )}
                                            </td>

                                            {/* Aksi: Preview, Approve, Reject, Edit, Hapus */}
                                            <td className="p-3.5 text-right whitespace-nowrap">
                                                <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenInspect(item)}
                                                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs inline-flex items-center gap-1 transition cursor-pointer"
                                                        title="Preview Foto vs OCR"
                                                    >
                                                        <Eye className="w-3.5 h-3.5" />
                                                        <span>Periksa</span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        disabled={isBusy || item.status === 'VERIFIED'}
                                                        onClick={() => void handleVerifyStatus(item, 'VERIFIED')}
                                                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold text-xs inline-flex items-center gap-1 transition cursor-pointer"
                                                        title="Setujui KIP (Approve)"
                                                    >
                                                        {isBusy ? (
                                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                        ) : (
                                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                                        )}
                                                        <span>Setuju</span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        disabled={isBusy || item.status === 'REJECTED'}
                                                        onClick={() => void handleVerifyStatus(item, 'REJECTED')}
                                                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white font-bold text-xs inline-flex items-center gap-1 transition cursor-pointer"
                                                        title="Tolak KIP (Reject)"
                                                    >
                                                        <XCircle className="w-3.5 h-3.5" />
                                                        <span>Tolak</span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenEdit(item)}
                                                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-emerald-500 text-slate-600 dark:text-slate-300 hover:text-emerald-600 transition cursor-pointer"
                                                        title="Edit Data KIP"
                                                    >
                                                        <Edit3 className="w-3.5 h-3.5" />
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => handleDelete(item)}
                                                        className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-900/50 text-rose-500 hover:bg-rose-600 hover:text-white transition cursor-pointer"
                                                        title="Hapus Data KIP"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            ) : (
                                <tr>
                                    <td colSpan={7} className="py-12 text-center text-slate-400 text-xs">
                                        Tidak ada data pengajuan KIP yang ditemukan.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination Kontrol */}
                <Pagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    totalItems={items.length}
                    itemsPerPage={ITEMS_PER_PAGE}
                    onPageChange={(page) => setCurrentPage(page)}
                />
            </div>

            {/* MODAL PERBANDINGAN: FOTO KARTU KIP VS HASIL OCR + APPROVE/REJECT */}
            {inspectItem && (
                <div
                    onClick={() => setInspectItem(null)}
                    className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-4xl w-full overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
                    >
                        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                            <div>
                                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <span>Detail Foto Kartu KIP dan Hasil AI OCR</span>
                                </h3>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    Pengaju: {inspectItem.user?.pendaftaran?.namaLengkap || inspectItem.user?.nama || inspectItem.user?.email}
                                </p>
                            </div>
                            <button
                                onClick={() => setInspectItem(null)}
                                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-5">
                            {/* Kolom Kiri: Preview Foto Kartu */}
                            <div className="space-y-2">
                                <div className="text-xs font-bold text-slate-600 dark:text-slate-400">
                                    Foto Fisik Kartu KIP
                                </div>
                                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 p-2 flex items-center justify-center min-h-[240px]">
                                    <img
                                        src={getImageUrl(inspectItem.imageUrl)}
                                        alt={`Kartu KIP ${inspectItem.nomorKip}`}
                                        className="max-w-full max-h-[340px] object-contain rounded-xl"
                                    />
                                </div>
                                <a
                                    href={getImageUrl(inspectItem.imageUrl)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-xs font-semibold text-emerald-600 hover:underline inline-block"
                                >
                                    Detail Gambar &rarr;
                                </a>
                            </div>

                            {/* Kolom Kanan: Hasil OCR & Verifikasi Admin */}
                            <div className="space-y-4">
                                <div className="text-xs font-bold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                                    <span>Data Terinput & Hasil Teks OCR</span>
                                </div>

                                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
                                    {(() => {
                                        const ext = inspectItem.extractedData || {};
                                        return (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                                <div>
                                                    <span className="text-slate-500 block text-[10px] font-bold uppercase">Nomor Kartu KIP</span>
                                                    <span className="font-mono font-extrabold text-sm text-slate-900 dark:text-white">
                                                        {inspectItem.nomorKartu || ext.nomor_kartu || inspectItem.nomorKip || '-'}
                                                    </span>
                                                </div>
                                                <div>
                                                    <span className="text-slate-500 block text-[10px] font-bold uppercase">Nama Pemegang</span>
                                                    <span className="font-bold text-slate-900 dark:text-slate-200">
                                                        {inspectItem.namaPemegang || ext.nama_pemegang || inspectItem.namaDiKartu || '-'}
                                                    </span>
                                                </div>
                                                <div>
                                                    <span className="text-slate-500 block text-[10px] font-bold uppercase">Tanggal Lahir</span>
                                                    <span className="text-slate-800 dark:text-slate-200">
                                                        {inspectItem.tanggalLahir || ext.tanggal_lahir || '-'}
                                                    </span>
                                                </div>
                                                <div>
                                                    <span className="text-slate-500 block text-[10px] font-bold uppercase">NISN</span>
                                                    <span className="font-mono text-slate-800 dark:text-slate-200">
                                                        {inspectItem.nisn || ext.nisn || '-'}
                                                    </span>
                                                </div>
                                                <div>
                                                    <span className="text-slate-500 block text-[10px] font-bold uppercase">Jenis Kelamin</span>
                                                    <span className="text-slate-800 dark:text-slate-200">
                                                        {inspectItem.jenisKelamin || ext.jenis_kelamin || '-'}
                                                    </span>
                                                </div>
                                                <div>
                                                    <span className="text-slate-500 block text-[10px] font-bold uppercase">Nama Ibu / Wali</span>
                                                    <span className="text-slate-800 dark:text-slate-200">
                                                        {inspectItem.namaIbuWali || ext.nama_ibu_wali || '-'}
                                                    </span>
                                                </div>
                                                <div>
                                                    <span className="text-slate-500 block text-[10px] font-bold uppercase">Nama Ayah / Wali</span>
                                                    <span className="text-slate-800 dark:text-slate-200">
                                                        {inspectItem.namaAyahWali || ext.nama_ayah_wali || '-'}
                                                    </span>
                                                </div>
                                                <div>
                                                    <span className="text-slate-500 block text-[10px] font-bold uppercase">Alamat</span>
                                                    <span className="text-slate-800 dark:text-slate-200">
                                                        {inspectItem.alamat || ext.alamat || '-'}
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })()}
                                    <div>
                                        <span className="text-slate-600 block text-[10px] font-bold mb-1">
                                            Teks Mentah
                                        </span>
                                        <pre className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap max-h-28 overflow-y-auto">
                                            {inspectItem.ocrRawText || 'Tidak ada teks mentah OCR tersimpan.'}
                                        </pre>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                        Catatan
                                    </label>
                                    <textarea
                                        rows={2}
                                        value={inspectNote}
                                        onChange={(e) => setInspectNote(e.target.value)}
                                        placeholder="Tulis catatan persetujuan atau alasan penolakan untuk siswa..."
                                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="px-5 py-4 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-end gap-2.5">
                            <button
                                type="button"
                                disabled={updatingId === inspectItem.id}
                                onClick={() => void handleVerifyStatus(inspectItem, 'REJECTED', inspectNote)}
                                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                            >
                                <XCircle className="w-4 h-4" />
                                <span>Tolak</span>
                            </button>
                            <button
                                type="button"
                                disabled={updatingId === inspectItem.id}
                                onClick={() => void handleVerifyStatus(inspectItem, 'VERIFIED', inspectNote)}
                                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                            >
                                {updatingId === inspectItem.id ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <CheckCircle2 className="w-4 h-4" />
                                )}
                                <span>Setuju</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL EDIT DATA KIP (CRUD) */}
            {editItem && (
                <div
                    onClick={() => setEditItem(null)}
                    className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200"
                >
                    <form
                        onSubmit={handleSaveEdit}
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[92vh] overflow-y-auto"
                    >
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                Edit Data Pengajuan KIP (8 Field Terstruktur)
                            </h3>
                            <button
                                type="button"
                                onClick={() => setEditItem(null)}
                                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div>
                                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                                    Nomor Kartu KIP *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={editForm.nomor_kartu}
                                    onChange={(e) => setEditForm({ ...editForm, nomor_kartu: e.target.value, nomorKip: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono font-bold text-slate-900 dark:text-white"
                                />
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                                    Nama Pemegang *
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={editForm.nama_pemegang}
                                    onChange={(e) => setEditForm({ ...editForm, nama_pemegang: e.target.value, namaDiKartu: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                                />
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                                    Tanggal Lahir
                                </label>
                                <input
                                    type="text"
                                    value={editForm.tanggal_lahir}
                                    onChange={(e) => setEditForm({ ...editForm, tanggal_lahir: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                                />
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                                    NISN
                                </label>
                                <input
                                    type="text"
                                    value={editForm.nisn}
                                    onChange={(e) => setEditForm({ ...editForm, nisn: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-white"
                                />
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                                    Jenis Kelamin
                                </label>
                                <input
                                    type="text"
                                    value={editForm.jenis_kelamin}
                                    onChange={(e) => setEditForm({ ...editForm, jenis_kelamin: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                                />
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                                    Nama Ibu / Wali
                                </label>
                                <input
                                    type="text"
                                    value={editForm.nama_ibu_wali}
                                    onChange={(e) => setEditForm({ ...editForm, nama_ibu_wali: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                                />
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                                    Nama Ayah / Wali
                                </label>
                                <input
                                    type="text"
                                    value={editForm.nama_ayah_wali}
                                    onChange={(e) => setEditForm({ ...editForm, nama_ayah_wali: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                                />
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                                    Alamat
                                </label>
                                <input
                                    type="text"
                                    value={editForm.alamat}
                                    onChange={(e) => setEditForm({ ...editForm, alamat: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                                />
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                                    Status Verifikasi
                                </label>
                                <select
                                    value={editForm.status}
                                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value as KipStatus })}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-semibold text-slate-900 dark:text-white"
                                >
                                    <option value="PENDING">PENDING</option>
                                    <option value="VERIFIED">VERIFIED</option>
                                    <option value="REJECTED">REJECTED</option>
                                </select>
                            </div>

                            <div className="sm:col-span-2">
                                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                                    Catatan Admin
                                </label>
                                <textarea
                                    rows={2}
                                    value={editForm.catatanAdmin}
                                    onChange={(e) => setEditForm({ ...editForm, catatanAdmin: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                                />
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setEditItem(null)}
                                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                disabled={savingEdit}
                                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                                {savingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                <span>Simpan Perubahan</span>
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
