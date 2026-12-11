'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
    CreditCard,
    CheckCircle2,
    AlertCircle,
    Loader2,
    Sparkles,
    Info,
    Eye,
    Camera,
    RefreshCw,
    X,
    Check,
    FolderOpen,
    Trash2,
    FileText,
    Clock,
    XCircle,
} from 'lucide-react';
import { API_ENDPOINTS, API_BASE_URL } from '@/lib/api';
import CameraCaptureModal from '@/components/CameraCaptureModal';
import { compressImageFile, formatFileSize } from '@/lib/imageCompression';

interface KipSubmissionItem {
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
    status: 'PENDING' | 'VERIFIED' | 'REJECTED';
    catatanAdmin: string | null;
    createdAt: string;
}

export default function KipSiswaPage() {
    const router = useRouter();
    const [submissions, setSubmissions] = useState<KipSubmissionItem[]>([]);
    const [studentName, setStudentName] = useState('');
    const [loading, setLoading] = useState(true);

    // Form upload, camera & kompresi state
    const [file, setFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [captureSource, setCaptureSource] = useState<'CAMERA' | 'FILE'>('FILE');
    const [compressing, setCompressing] = useState(false);
    const [compressionInfo, setCompressionInfo] = useState<{
        originalSize: number;
        compressedSize: number;
        wasCompressed: boolean;
    } | null>(null);
    const [isCameraModalOpen, setIsCameraModalOpen] = useState(false);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const nativeCameraInputRef = useRef<HTMLInputElement>(null);

    // OCR preview & manual correction state (8 Skema Field KIP)
    const [scanningOcr, setScanningOcr] = useState(false);
    const [ocrScanned, setOcrScanned] = useState(false);
    const [kipFields, setKipFields] = useState({
        nama_pemegang: '',
        tanggal_lahir: '',
        nisn: '',
        jenis_kelamin: '',
        nama_ibu_wali: '',
        nama_ayah_wali: '',
        alamat: '',
        nomor_kartu: '',
    });
    const [ocrRawText, setOcrRawText] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    // Modal preview & alert
    const [modalImage, setModalImage] = useState<string | null>(null);
    const [alert, setAlert] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);

    const fetchData = useCallback(async () => {
        const token = localStorage.getItem('access_token');
        if (!token) {
            router.push('/login');
            return;
        }

        try {
            const [resKip, resSaya] = await Promise.all([
                fetch(API_ENDPOINTS.KIP.SAYA, {
                    headers: { Authorization: `Bearer ${token}` },
                }),
                fetch(API_ENDPOINTS.PENDAFTARAN.SAYA, {
                    headers: { Authorization: `Bearer ${token}` },
                }),
            ]);

            if (resKip.status === 401 || resKip.status === 403) {
                localStorage.removeItem('access_token');
                router.push('/login');
                return;
            }

            if (resKip.ok) {
                const kipData = await resKip.json();
                setSubmissions(kipData?.items || []);
            } else {
                const errBody = await resKip.json().catch(() => null);
                setAlert({
                    type: 'warning',
                    text: errBody?.message || 'Riwayat pengajuan KIP belum dapat dimuat dari server.',
                });
            }
            if (resSaya.ok) {
                const sayaData = await resSaya.json();
                if (sayaData?.namaLengkap) {
                    setStudentName(sayaData.namaLengkap);
                }
            }
        } catch (err) {
            console.error('Gagal memuat data KIP:', err);
        } finally {
            setLoading(false);
        }
    }, [router]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchData();
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchData]);

    useEffect(() => {
        return () => {
            if (previewUrl) {
                URL.revokeObjectURL(previewUrl);
            }
        };
    }, [previewUrl]);

    const executeKipOcr = async (
        targetFile?: File | null,
        sourceOverride?: 'CAMERA' | 'FILE',
    ) => {
        const fileToScan = targetFile || file;
        if (!fileToScan) {
            setAlert({ type: 'error', text: 'Pilih file atau ambil foto kartu KIP terlebih dahulu.' });
            return;
        }

        const sourceToUse = sourceOverride || captureSource;
        setScanningOcr(true);
        setAlert(null);

        const token = localStorage.getItem('access_token');
        const formData = new FormData();
        formData.append('file', fileToScan);
        formData.append('captureSource', sourceToUse);

        try {
            const res = await fetch(API_ENDPOINTS.KIP.SCAN_PREVIEW, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
                body: formData,
            });

            const result = await res.json();

            if (res.ok) {
                const rawText = result.ocrRawText || result.text || '';
                const extracted = result.extractedData || result.parsed || result.parsedData || {};
                const detectedNomor = extracted.nomor_kartu || result.nomorKip || '';
                const detectedNama = extracted.nama_pemegang || result.namaDiKartu || studentName || '';

                setOcrRawText(rawText);
                setKipFields({
                    nama_pemegang: detectedNama,
                    tanggal_lahir: extracted.tanggal_lahir || '',
                    nisn: extracted.nisn || '',
                    jenis_kelamin: extracted.jenis_kelamin || '',
                    nama_ibu_wali: extracted.nama_ibu_wali || '',
                    nama_ayah_wali: extracted.nama_ayah_wali || '',
                    alamat: extracted.alamat || '',
                    nomor_kartu: detectedNomor,
                });
                setOcrScanned(true);

                if (result.ocrStatus === 'OFFLINE' || !rawText.trim()) {
                    setAlert({
                        type: 'warning',
                        text: 'Pemindaian AI OCR belum membaca teks kartu KIP dengan jelas. Silakan isi atau koreksi Nomor KIP dan Nama di Kartu secara manual di bawah.',
                    });
                } else if (!detectedNomor || !detectedNama) {
                    setAlert({
                        type: 'warning',
                        text: 'Sebagian data kartu KIP belum terbaca penuh oleh OCR. Mohon periksa dan lengkapi Nomor KIP serta Nama di Kartu sesuai fisik kartu sebelum mengirim.',
                    });
                } else {
                    setAlert({
                        type: 'success',
                        text: 'Ekstraksi AI OCR Kartu KIP selesai! Periksa & koreksi Nomor KIP serta Nama di Kartu sebelum mengajukan.',
                    });
                }
            } else {
                setAlert({
                    type: 'error',
                    text: result.message || 'Gagal menjalankan OCR pada foto kartu KIP.',
                });
            }
        } catch {
            setOcrScanned(true);
            setKipFields((prev) => ({
                ...prev,
                nama_pemegang: prev.nama_pemegang || studentName || '',
            }));
            setAlert({
                type: 'warning',
                text: 'Layanan AI OCR sedang tidak terjangkau. Anda tetap dapat mengisi Nomor KIP dan Nama di Kartu secara manual sebelum menyimpan.',
            });
        } finally {
            setScanningOcr(false);
        }
    };

    const processSelectedImage = async (selectedFile: File, source: 'CAMERA' | 'FILE') => {
        const isImage =
            (selectedFile.type && selectedFile.type.startsWith('image/')) ||
            /\.(jpe?g|png|webp|heic|heif)$/i.test(selectedFile.name || '');

        if (!isImage) {
            setAlert({
                type: 'error',
                text: 'Format berkas tidak valid. Gunakan file gambar JPG, PNG, atau WEBP.',
            });
            return;
        }

        setOcrScanned(false);
        setOcrRawText('');
        setKipFields({
            nama_pemegang: '',
            tanggal_lahir: '',
            nisn: '',
            jenis_kelamin: '',
            nama_ibu_wali: '',
            nama_ayah_wali: '',
            alamat: '',
            nomor_kartu: '',
        });
        setAlert(null);
        setCompressing(true);

        try {
            const compressed = await compressImageFile(selectedFile, {
                maxSizeBytes: 950 * 1024,
                maxDimension: 1800,
                forceCompress: source === 'CAMERA' || selectedFile.size > 950 * 1024,
            });

            if (compressed.file.size > 1024 * 1024) {
                setAlert({
                    type: 'error',
                    text: 'Ukuran foto setelah kompresi masih di atas 1 MB. Coba ambil ulang foto lebih jelas.',
                });
                return;
            }

            setFile(compressed.file);
            setCaptureSource(source);
            setCompressionInfo({
                originalSize: compressed.originalSize,
                compressedSize: compressed.compressedSize,
                wasCompressed: compressed.wasCompressed,
            });
            setPreviewUrl(URL.createObjectURL(compressed.file));

            await executeKipOcr(compressed.file, source);
        } catch (err: unknown) {
            setAlert({
                type: 'error',
                text: err instanceof Error ? err.message : 'Gagal mengompresi foto kartu KIP.',
            });
        } finally {
            setCompressing(false);
        }
    };

    const handleFileChange = async (
        e: React.ChangeEvent<HTMLInputElement>,
        source: 'CAMERA' | 'FILE' = 'FILE',
    ) => {
        const selected = e.target.files?.[0];
        e.target.value = '';
        if (selected) {
            await processSelectedImage(selected, source);
        }
    };

    const handleOpenCamera = () => {
        setAlert(null);
        if (typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function') {
            setIsCameraModalOpen(true);
        } else {
            nativeCameraInputRef.current?.click();
        }
    };

    const handleKipFieldChange = (key: keyof typeof kipFields, value: string) => {
        setKipFields((prev) => ({ ...prev, [key]: value }));
    };

    const handleSubmitKip = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!file) {
            setAlert({ type: 'error', text: 'Pilih file atau ambil foto kartu KIP terlebih dahulu.' });
            return;
        }
        if (!kipFields.nomor_kartu.trim()) {
            setAlert({ type: 'error', text: 'Nomor Kartu KIP wajib diisi.' });
            return;
        }
        if (!kipFields.nama_pemegang.trim()) {
            setAlert({ type: 'error', text: 'Nama Pemegang Kartu KIP wajib diisi.' });
            return;
        }

        setSubmitting(true);
        setAlert(null);

        const token = localStorage.getItem('access_token');
        const formData = new FormData();
        formData.append('file', file);
        formData.append('documentType', 'KIP');
        formData.append('nomorKip', kipFields.nomor_kartu.trim());
        formData.append('namaDiKartu', kipFields.nama_pemegang.trim());

        // 8 Skema Field KIP
        formData.append('nama_pemegang', kipFields.nama_pemegang.trim());
        formData.append('tanggal_lahir', kipFields.tanggal_lahir.trim());
        formData.append('nisn', kipFields.nisn.trim());
        formData.append('jenis_kelamin', kipFields.jenis_kelamin.trim());
        formData.append('nama_ibu_wali', kipFields.nama_ibu_wali.trim());
        formData.append('nama_ayah_wali', kipFields.nama_ayah_wali.trim());
        formData.append('alamat', kipFields.alamat.trim());
        formData.append('nomor_kartu', kipFields.nomor_kartu.trim());

        formData.append('ocrRawText', ocrRawText);
        formData.append('extractedData', JSON.stringify(kipFields));

        try {
            const res = await fetch(API_ENDPOINTS.KIP.SUBMIT, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
                body: formData,
            });

            const result = await res.json();
            if (res.ok) {
                setAlert({
                    type: 'success',
                    text: result.message || 'Pengajuan KIP berhasil dikirim dan menunggu verifikasi admin.',
                });
                setFile(null);
                setPreviewUrl(null);
                setCompressionInfo(null);
                setCaptureSource('FILE');
                setOcrScanned(false);
                setKipFields({
                    nama_pemegang: '',
                    tanggal_lahir: '',
                    nisn: '',
                    jenis_kelamin: '',
                    nama_ibu_wali: '',
                    nama_ayah_wali: '',
                    alamat: '',
                    nomor_kartu: '',
                });
                setOcrRawText('');
                if (fileInputRef.current) fileInputRef.current.value = '';
                if (nativeCameraInputRef.current) nativeCameraInputRef.current.value = '';
                await fetchData();
            } else {
                setAlert({
                    type: 'error',
                    text: result.message || 'Gagal mengajukan kartu KIP.',
                });
            }
        } catch {
            setAlert({
                type: 'error',
                text: 'Gagal terhubung ke backend saat mengirim pengajuan KIP.',
            });
        } finally {
            setSubmitting(false);
        }
    };

    const handleDeletePending = async (id: string) => {
        const token = localStorage.getItem('access_token');
        if (!token) return;
        setDeletingId(id);
        setAlert(null);

        try {
            const res = await fetch(API_ENDPOINTS.KIP.DELETE_MINE(id), {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${token}` },
            });
            const result = await res.json();
            if (res.ok) {
                setAlert({ type: 'success', text: result.message || 'Pengajuan KIP dibatalkan.' });
                await fetchData();
            } else {
                setAlert({ type: 'error', text: result.message || 'Gagal membatalkan pengajuan.' });
            }
        } catch {
            setAlert({ type: 'error', text: 'Gagal terhubung ke server.' });
        } finally {
            setDeletingId(null);
        }
    };

    if (loading) {
        return (
            <div className="space-y-5 sm:space-y-6 font-sans animate-pulse">
                <div className="space-y-2">
                    <div className="h-7 bg-slate-200 dark:bg-slate-800 rounded-lg w-3/4 sm:w-1/3" />
                    <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-full sm:w-2/3" />
                </div>
                <div className="h-24 bg-blue-100/60 dark:bg-blue-950/40 rounded-2xl" />
                <div className="h-64 bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4">
                    <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-1/2 sm:w-1/3" />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="h-12 bg-slate-100 dark:bg-slate-900 rounded-xl" />
                        <div className="h-12 bg-slate-100 dark:bg-slate-900 rounded-xl" />
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-5 sm:space-y-6 font-sans pb-20 sm:pb-12 min-w-0 max-w-full overflow-x-hidden animate-in fade-in duration-300">
            {/* Header */}
            <div>
                <h1 className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                    Pengajuan Penerima KIP (Kartu Indonesia Pintar)
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Khusus calon siswa pemegang Kartu Indonesia Pintar (KIP). Unggah atau foto kartu KIP Anda untuk dipindai otomatis oleh AI OCR dan diverifikasi panitia.
                </p>
            </div>

            {/* Banner Informasi */}
            <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/80 rounded-2xl p-3.5 sm:p-5 flex items-start gap-3 shadow-2xs">
                <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Info className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                </div>
                <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold uppercase tracking-wider text-blue-900 dark:text-blue-300">
                        Panduan Foto Kartu KIP
                    </div>
                    <p className="text-xs text-blue-800/90 dark:text-blue-300/80 mt-1 leading-relaxed">
                        Pastikan <strong>Nomor KIP</strong> dan <strong>Nama Pemegang Kartu</strong> terlihat terang dan tidak terpotong. Hasil scan AI OCR dapat Anda koreksi manual terlebih dahulu sebelum dikirim ke admin.
                    </p>
                </div>
            </div>

            {/* Alert Feedback */}
            {alert && (
                <div
                    className={`p-3.5 sm:p-4 rounded-2xl text-xs sm:text-sm font-medium flex items-start sm:items-center justify-between gap-2.5 border shadow-2xs animate-in fade-in duration-200 ${
                        alert.type === 'success'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                            : alert.type === 'warning'
                                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-800'
                                : 'bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 border-rose-200 dark:border-rose-800'
                    }`}
                >
                    <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                        <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 ${
                                alert.type === 'success'
                                    ? 'bg-emerald-600 text-white'
                                    : alert.type === 'warning'
                                        ? 'bg-amber-500 text-white'
                                        : 'bg-rose-600 text-white'
                            }`}
                        >
                            {alert.type === 'success' ? (
                                <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                                <AlertCircle className="w-3.5 h-3.5" />
                            )}
                        </span>
                        <span className="leading-relaxed break-words">{alert.text}</span>
                    </div>
                    <button
                        onClick={() => setAlert(null)}
                        className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer shrink-0 p-1"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* FORM UPLOAD & CAMERA KIP + OCR */}
            <form
                onSubmit={handleSubmitKip}
                className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 lg:p-8 shadow-xs space-y-5 sm:space-y-6 overflow-hidden"
            >
                <div className="flex items-start sm:items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-extrabold flex items-center justify-center shadow-xs shrink-0 mt-0.5 sm:mt-0">
                        <CreditCard className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                            Unggah / Foto Kartu KIP &amp; Scan AI OCR
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                            Pilih file dari perangkat atau gunakan kamera HP langsung (otomatis dikompresi maks. 1 MB)
                        </p>
                    </div>
                </div>

                {/* Tombol Pilihan Input File vs Kamera */}
                <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                        Foto Kartu Indonesia Pintar (KIP) *
                    </label>

                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/*"
                        onChange={(e) => handleFileChange(e, 'FILE')}
                        className="hidden"
                    />
                    <input
                        ref={nativeCameraInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(e) => handleFileChange(e, 'CAMERA')}
                        className="hidden"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 max-w-2xl">
                        <button
                            type="button"
                            disabled={compressing || scanningOcr}
                            onClick={handleOpenCamera}
                            className="w-full px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-sm font-bold shadow-sm inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60 sm:order-2"
                        >
                            <Camera className="w-4 h-4 shrink-0" />
                            <span>Ambil Foto dengan Kamera</span>
                        </button>

                        <button
                            type="button"
                            disabled={compressing || scanningOcr}
                            onClick={() => fileInputRef.current?.click()}
                            className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60 sm:order-1"
                        >
                            <FolderOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span>Upload File Biasa</span>
                        </button>
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                        Format didukung: JPG, PNG, WEBP. Foto besar otomatis dikompresi ke <strong>≤ 1 MB</strong> di perangkat Anda.
                    </p>
                </div>

                {/* Status Kompresi */}
                {compressing && (
                    <div className="p-3.5 sm:p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-3 text-xs sm:text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                        <Loader2 className="w-5 h-5 animate-spin text-emerald-600 shrink-0" />
                        <span>Mengompresi gambar kartu KIP agar maksimal 1 MB...</span>
                    </div>
                )}

                {/* Preview Foto & Hasil Ekstraksi OCR */}
                {previewUrl && !compressing && (
                    <div className="p-3.5 sm:p-6 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-5 animate-in fade-in duration-200 overflow-hidden min-w-0">
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 w-full min-w-0">
                            <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 w-full min-w-0 flex-1">
                                <div className="w-full h-44 sm:w-32 sm:h-24 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shrink-0 shadow-xs flex items-center justify-center p-1.5">
                                    <img src={previewUrl} alt="Preview Kartu KIP" className="w-full h-full object-contain" />
                                </div>
                                <div className="min-w-0 flex-1 space-y-1">
                                    <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white break-all sm:break-normal sm:truncate">
                                        {file?.name}
                                    </div>
                                    <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 break-words">
                                        Ukuran kirim: <strong className="text-slate-700 dark:text-slate-200">{formatFileSize(file?.size || 0)}</strong>
                                        {compressionInfo?.wasCompressed && (
                                            <span className="text-emerald-700 dark:text-emerald-400 block sm:inline sm:ml-1">
                                                (kompresi dari {formatFileSize(compressionInfo.originalSize)})
                                            </span>
                                        )}
                                    </div>
                                    <div className="pt-1 flex flex-wrap items-center gap-1.5">
                                        <span className="text-[11px] text-emerald-800 dark:text-emerald-300 font-semibold bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 rounded-md inline-flex items-center gap-1">
                                            <Check className="w-3 h-3 shrink-0" />
                                            <span>Siap Dipindai (≤ 1 MB)</span>
                                        </span>
                                        <span className="text-[11px] text-slate-700 dark:text-slate-300 font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-0.5 rounded-md inline-flex items-center gap-1">
                                            {captureSource === 'CAMERA' ? (
                                                <>
                                                    <Camera className="w-3 h-3 text-emerald-600 shrink-0" />
                                                    <span>Kamera Seluler</span>
                                                </>
                                            ) : (
                                                <>
                                                    <FileText className="w-3 h-3 text-blue-600 shrink-0" />
                                                    <span>Upload File</span>
                                                </>
                                            )}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className={`grid ${captureSource === 'CAMERA' ? 'grid-cols-2 sm:flex' : 'grid-cols-1 sm:flex'} items-center gap-2 w-full lg:w-auto shrink-0`}>
                                {captureSource === 'CAMERA' && (
                                    <button
                                        type="button"
                                        onClick={handleOpenCamera}
                                        disabled={scanningOcr}
                                        className="px-3.5 sm:px-4 py-3 sm:py-2.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs sm:text-sm rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                                    >
                                        <Camera className="w-4 h-4 text-emerald-600 shrink-0" />
                                        <span>Foto Ulang</span>
                                    </button>
                                )}

                                <button
                                    type="button"
                                    onClick={() => executeKipOcr(file, captureSource)}
                                    disabled={scanningOcr}
                                    className="px-4 sm:px-5 py-3 sm:py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                                >
                                    {scanningOcr ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin text-amber-300 shrink-0" />
                                            <span>AI Memindai Kartu KIP...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Sparkles className="w-4 h-4 text-white shrink-0" />
                                            <span>{ocrScanned ? 'Pindai Ulang' : 'Jalankan Ekstraksi OCR'}</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>

                        {/* FORM KOREKSI HASIL OCR */}
                        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                                        <span>Hasil Deteksi AI OCR (Dapat Dikoreksi Manual)</span>
                                        {ocrScanned && (
                                            <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full">
                                                Terpindai
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                                        Pastikan Nomor KIP dan Nama Pemegang Kartu sudah sesuai dengan fisik kartu sebelum disimpan.
                                    </p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4 p-3.5 sm:p-5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                                <div className="min-w-0">
                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                        Nomor Kartu KIP *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={kipFields.nomor_kartu}
                                        onChange={(e) => handleKipFieldChange('nomor_kartu', e.target.value)}
                                        placeholder="Nomor kartu KIP"
                                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 font-mono text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                    />
                                </div>

                                <div className="min-w-0">
                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                        Nama Pemegang *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={kipFields.nama_pemegang}
                                        onChange={(e) => handleKipFieldChange('nama_pemegang', e.target.value)}
                                        placeholder="Nama pada kartu KIP"
                                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                    />
                                </div>

                                <div className="min-w-0">
                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                        Tanggal Lahir
                                    </label>
                                    <input
                                        type="text"
                                        value={kipFields.tanggal_lahir}
                                        onChange={(e) => handleKipFieldChange('tanggal_lahir', e.target.value)}
                                        placeholder="DD-MM-YYYY"
                                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                    />
                                </div>

                                <div className="min-w-0">
                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                        NISN
                                    </label>
                                    <input
                                        type="text"
                                        value={kipFields.nisn}
                                        onChange={(e) => handleKipFieldChange('nisn', e.target.value)}
                                        placeholder="10 Digit NISN"
                                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                    />
                                </div>

                                <div className="min-w-0">
                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                        Jenis Kelamin
                                    </label>
                                    <input
                                        type="text"
                                        value={kipFields.jenis_kelamin}
                                        onChange={(e) => handleKipFieldChange('jenis_kelamin', e.target.value)}
                                        placeholder="Laki-laki / Perempuan"
                                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                    />
                                </div>

                                <div className="min-w-0">
                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                        Nama Ibu / Wali
                                    </label>
                                    <input
                                        type="text"
                                        value={kipFields.nama_ibu_wali}
                                        onChange={(e) => handleKipFieldChange('nama_ibu_wali', e.target.value)}
                                        placeholder="Nama Ibu Kandung / Wali"
                                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                    />
                                </div>

                                <div className="min-w-0">
                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                        Nama Ayah / Wali
                                    </label>
                                    <input
                                        type="text"
                                        value={kipFields.nama_ayah_wali}
                                        onChange={(e) => handleKipFieldChange('nama_ayah_wali', e.target.value)}
                                        placeholder="Nama Ayah Kandung / Wali"
                                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                    />
                                </div>

                                <div className="min-w-0">
                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                        Alamat
                                    </label>
                                    <input
                                        type="text"
                                        value={kipFields.alamat}
                                        onChange={(e) => handleKipFieldChange('alamat', e.target.value)}
                                        placeholder="Alamat domisili"
                                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                    />
                                </div>
                            </div>

                            <details className="p-3 bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                                <summary className="font-semibold cursor-pointer text-slate-700 dark:text-slate-300 hover:text-emerald-600 transition">
                                    Lihat Transkripsi Teks Mentah Hasil Scan AI OCR
                                </summary>
                                <textarea
                                    rows={3}
                                    value={ocrRawText}
                                    onChange={(e) => setOcrRawText(e.target.value)}
                                    placeholder="Teks mentah hasil pembacaan OCR..."
                                    className="mt-2 w-full p-2.5 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:border-emerald-500"
                                />
                            </details>

                            <div className="pt-2 flex justify-end">
                                <button
                                    type="submit"
                                    disabled={submitting || scanningOcr}
                                    className="w-full sm:w-auto px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                                >
                                    {submitting ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin text-white" />
                                            <span>Mengirim Pengajuan KIP...</span>
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle2 className="w-4 h-4 text-white" />
                                            <span>Konfirmasi & Ajukan Kartu KIP</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </form>

            {/* RIWAYAT PENGAJUAN KIP SISWA */}
            <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 lg:p-8 shadow-xs">
                <div className="flex items-start sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800 mb-5">
                    <div className="min-w-0">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                            Riwayat Pengajuan Kartu KIP Saya
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                            Pantau status verifikasi kartu KIP oleh panitia SPMB
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={fetchData}
                        className="p-2 text-slate-500 hover:text-emerald-600 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-xl transition cursor-pointer shrink-0"
                        title="Segarkan Data"
                    >
                        <RefreshCw className="w-4 h-4" />
                    </button>
                </div>

                {(() => {
                    const renderKipStatusBadge = (status: KipSubmissionItem['status']) => {
                        if (status === 'VERIFIED') {
                            return (
                                <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span>Disetujui (VERIFIED)</span>
                                </span>
                            );
                        }
                        if (status === 'REJECTED') {
                            return (
                                <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 whitespace-nowrap">
                                    <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                    <span>Ditolak (REJECTED)</span>
                                </span>
                            );
                        }
                        return (
                            <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 whitespace-nowrap">
                                <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                <span>Menunggu Verifikasi</span>
                            </span>
                        );
                    };

                    const preparedSubmissions = submissions.map((item) => ({
                        ...item,
                        formattedDate: new Date(item.createdAt).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                        }),
                        fullImgUrl: item.imageUrl.startsWith('http')
                            ? item.imageUrl
                            : `${API_BASE_URL}${item.imageUrl.startsWith('/') ? '' : '/'}${item.imageUrl}`,
                    }));

                    if (preparedSubmissions.length === 0) {
                        return (
                            <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                                Belum ada pengajuan Kartu Indonesia Pintar (KIP).
                            </div>
                        );
                    }

                    return (
                        <>
                            {/* Tampilan Kartu Responsif Khusus Mobile (< md) */}
                            <div className="md:hidden space-y-3">
                                {preparedSubmissions.map((item) => (
                                    <div
                                        key={item.id}
                                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2.5"
                                    >
                                        <div className="flex flex-wrap items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                                    Nomor KIP
                                                </div>
                                                <div className="font-mono font-bold text-sm text-slate-900 dark:text-white break-all">
                                                    {item.nomorKip}
                                                </div>
                                            </div>
                                            {renderKipStatusBadge(item.status)}
                                        </div>

                                        <div className="space-y-0.5">
                                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                                                {item.namaDiKartu}
                                            </div>
                                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                Diajukan: {item.formattedDate}
                                            </div>
                                        </div>

                                        {item.catatanAdmin && (
                                            <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-300 break-words">
                                                <span className="font-bold text-slate-500 mr-1">Catatan Admin:</span>
                                                {item.catatanAdmin}
                                            </div>
                                        )}

                                        <div className={`grid ${item.status === 'PENDING' ? 'grid-cols-2' : 'grid-cols-1'} gap-2 pt-0.5`}>
                                            <button
                                                type="button"
                                                onClick={() => setModalImage(item.fullImgUrl)}
                                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-xl transition cursor-pointer"
                                            >
                                                <Eye className="w-3.5 h-3.5" />
                                                <span>Lihat Kartu</span>
                                            </button>

                                            {item.status === 'PENDING' && (
                                                <button
                                                    type="button"
                                                    disabled={deletingId === item.id}
                                                    onClick={() => handleDeletePending(item.id)}
                                                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 border border-rose-200 dark:border-rose-900 rounded-xl transition cursor-pointer disabled:opacity-50"
                                                >
                                                    {deletingId === item.id ? (
                                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                    ) : (
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    )}
                                                    <span>Batalkan</span>
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Tampilan Tabel Desktop / Tablet (>= md) */}
                            <div className="hidden md:block overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead>
                                        <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                                            <th className="pb-3 pr-4">Nomor KIP</th>
                                            <th className="pb-3 pr-4">Nama di Kartu</th>
                                            <th className="pb-3 pr-4">Waktu Pengajuan</th>
                                            <th className="pb-3 pr-4">Status</th>
                                            <th className="pb-3 pr-4">Catatan Admin</th>
                                            <th className="pb-3 text-right">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {preparedSubmissions.map((item) => (
                                            <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/50 transition">
                                                <td className="py-3.5 pr-4 font-mono font-bold text-slate-900 dark:text-white">
                                                    {item.nomorKip}
                                                </td>
                                                <td className="py-3.5 pr-4 font-semibold text-slate-800 dark:text-slate-200">
                                                    {item.namaDiKartu}
                                                </td>
                                                <td className="py-3.5 pr-4 text-xs text-slate-500 dark:text-slate-400">
                                                    {item.formattedDate}
                                                </td>
                                                <td className="py-3.5 pr-4">
                                                    {renderKipStatusBadge(item.status)}
                                                </td>
                                                <td className="py-3.5 pr-4 text-xs text-slate-600 dark:text-slate-400 max-w-xs">
                                                    {item.catatanAdmin || '-'}
                                                </td>
                                                <td className="py-3.5 text-right whitespace-nowrap space-x-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => setModalImage(item.fullImgUrl)}
                                                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-lg transition cursor-pointer"
                                                    >
                                                        <Eye className="w-3.5 h-3.5" />
                                                        <span>Lihat</span>
                                                    </button>

                                                    {item.status === 'PENDING' && (
                                                        <button
                                                            type="button"
                                                            disabled={deletingId === item.id}
                                                            onClick={() => handleDeletePending(item.id)}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 border border-rose-200 dark:border-rose-900 rounded-lg transition cursor-pointer disabled:opacity-50"
                                                            title="Batalkan Pengajuan"
                                                        >
                                                            {deletingId === item.id ? (
                                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                            ) : (
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            )}
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    );
                })()}
            </div>

            {/* MODAL PREVIEW FOTO KARTU KIP */}
            {modalImage && (
                <div
                    onClick={() => setModalImage(null)}
                    className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white dark:bg-slate-950 rounded-2xl max-w-2xl w-full p-3.5 sm:p-4 shadow-2xl space-y-3 sm:space-y-4 border border-slate-200 dark:border-slate-800 max-h-[90dvh] flex flex-col"
                    >
                        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                Pratinjau Foto Kartu KIP
                            </h3>
                            <button
                                onClick={() => setModalImage(null)}
                                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="flex-1 min-h-0 max-h-[68dvh] overflow-auto flex items-center justify-center bg-slate-100 dark:bg-slate-900 rounded-xl p-2">
                            <img
                                src={modalImage}
                                alt="Kartu KIP"
                                className="max-w-full max-h-[62dvh] object-contain rounded-lg shadow-xs"
                            />
                        </div>
                        <div className="flex justify-end">
                            <a
                                href={modalImage}
                                target="_blank"
                                rel="noreferrer"
                                className="w-full sm:w-auto text-center px-4 py-2.5 sm:py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition cursor-pointer"
                            >
                                Buka di Tab Baru
                            </a>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL LIVE CAMERA SELULER */}
            {isCameraModalOpen && (
                <CameraCaptureModal
                    isOpen={isCameraModalOpen}
                    jenisDokumen="KIP"
                    onClose={() => setIsCameraModalOpen(false)}
                    onCaptureComplete={(capturedFile) => {
                        void processSelectedImage(capturedFile, 'CAMERA');
                    }}
                    onFallbackNativeCamera={() => {
                        nativeCameraInputRef.current?.click();
                    }}
                />
            )}
        </div>
    );
}
