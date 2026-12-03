'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
    UploadCloud,
    FileText,
    CheckCircle2,
    AlertCircle,
    Loader2,
    Sparkles,
    Info,
    Eye,
    ShieldCheck,
    Camera,
    RefreshCw,
    X,
    ChevronDown,
    Check,
    FolderOpen,
} from 'lucide-react';
import { API_ENDPOINTS, API_BASE_URL } from '@/lib/api';
import CameraCaptureModal from '@/components/CameraCaptureModal';
import { compressImageFile, formatFileSize } from '@/lib/imageCompression';

interface DokumenItem {
    id: string;
    jenisDokumen: string;
    fileUrl: string;
    status: 'PENDING' | 'VALID' | 'INVALID';
    createdAt: string;
    hasiltEkstraksi?: string;
}

interface ParsedOcrData {
    nik?: string;
    nama?: string;
    tempat_tanggal_lahir?: string;
    jenis_kelamin?: string;
    alamat?: string;
    rt_rw?: string;
    kel_desa?: string;
    kecamatan?: string;
    agama?: string;
    pekerjaan?: string;
    no_kk?: string;
}

export default function UploadDokumenPage() {
    const router = useRouter();
    const [dokumenList, setDokumenList] = useState<DokumenItem[]>([]);
    const [studentNik, setStudentNik] = useState<string>('');
    const [loading, setLoading] = useState(true);

    // Form upload & OCR state
    const [jenisDokumen, setJenisDokumen] = useState('KK');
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

    // OCR preview state
    const [scanningOcr, setScanningOcr] = useState(false);
    const [ocrScanned, setOcrScanned] = useState(false);
    const [extractedText, setExtractedText] = useState('');
    const [confirmedNik, setConfirmedNik] = useState('');
    const [parsedFields, setParsedFields] = useState<ParsedOcrData>({});
    const [submitting, setSubmitting] = useState(false);

    // Image Modal preview
    const [modalImage, setModalImage] = useState<string | null>(null);
    const [alert, setAlert] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);

    const fetchData = useCallback(async () => {
        const token = localStorage.getItem('access_token');
        if (!token) {
            router.push('/login');
            return;
        }

        try {
            const res = await fetch(API_ENDPOINTS.PENDAFTARAN.SAYA, {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (res.ok) {
                const data = await res.json();
                if (data) {
                    setStudentNik(data.nik || '');
                    setDokumenList(data.dokumen || []);
                }
            }
        } catch (e) {
            console.error(e);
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

    // Cleanup object URL agar tidak terjadi memory leak di browser seluler
    useEffect(() => {
        return () => {
            if (previewUrl) {
                URL.revokeObjectURL(previewUrl);
            }
        };
    }, [previewUrl]);

    const executeOcrScan = async (
        targetFile?: File | null,
        sourceOverride?: 'CAMERA' | 'FILE',
    ) => {
        const fileToScan = targetFile || file;
        if (!fileToScan) {
            setAlert({ type: 'error', text: 'Pilih file atau ambil foto dokumen terlebih dahulu.' });
            return;
        }

        const sourceToUse = sourceOverride || captureSource;

        setScanningOcr(true);
        setAlert(null);

        const token = localStorage.getItem('access_token');
        const formData = new FormData();
        formData.append('file', fileToScan);
        formData.append('captureSource', sourceToUse);
        if (studentNik) {
            formData.append('studentNik', studentNik);
        }

        try {
            const res = await fetch(API_ENDPOINTS.DOKUMEN.SCAN_PREVIEW, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`,
                },
                body: formData,
            });

            const result = await res.json();

            if (res.ok) {
                const rawText = result.text || '';
                const rawParsed = result.parsed || result.parsedData || {};
                const detectedNik = result.detectedNik || rawParsed.nik || studentNik || '';

                const normalizedFields: ParsedOcrData = {
                    nik: detectedNik,
                    nama: rawParsed.nama && rawParsed.nama !== '-' ? rawParsed.nama : '',
                    tempat_tanggal_lahir: rawParsed.tempat_tanggal_lahir && rawParsed.tempat_tanggal_lahir !== '-'
                        ? rawParsed.tempat_tanggal_lahir
                        : [rawParsed.tempat_lahir, rawParsed.tanggal_lahir].filter((v: string | undefined) => v && v !== '-').join(', '),
                    jenis_kelamin: rawParsed.jenis_kelamin && rawParsed.jenis_kelamin !== '-' ? rawParsed.jenis_kelamin : '',
                    alamat: rawParsed.alamat && rawParsed.alamat !== '-' ? rawParsed.alamat : '',
                    rt_rw: rawParsed.rt_rw && rawParsed.rt_rw !== '-' ? rawParsed.rt_rw : '',
                    kel_desa: rawParsed.kel_desa && rawParsed.kel_desa !== '-' ? rawParsed.kel_desa : '',
                    kecamatan: rawParsed.kecamatan && rawParsed.kecamatan !== '-' ? rawParsed.kecamatan : '',
                    agama: rawParsed.agama && rawParsed.agama !== '-' ? rawParsed.agama : '',
                    pekerjaan: rawParsed.pekerjaan && rawParsed.pekerjaan !== '-' ? rawParsed.pekerjaan : 'PELAJAR / MAHASISWA',
                    no_kk: rawParsed.no_kk && rawParsed.no_kk !== '-' ? rawParsed.no_kk : (rawParsed.nomor_kk && rawParsed.nomor_kk !== '-' ? rawParsed.nomor_kk : ''),
                };

                setExtractedText(rawText);
                setConfirmedNik(detectedNik);
                setParsedFields(normalizedFields);
                setOcrScanned(true);

                if (result.ocrStatus === 'OFFLINE' || !rawText.trim()) {
                    setAlert({
                        type: 'warning',
                        text: 'Pemindaian AI OCR belum menemukan teks yang jelas (atau engine AI sedang bersiap). Silakan periksa atau lengkapi data pada formulir di bawah secara manual sebelum menyimpan.',
                    });
                } else {
                    setAlert({
                        type: 'success',
                        text: 'Ekstraksi AI OCR selesai! Silakan periksa dan koreksi data hasil ekstraksi di formulir sebelum menyimpan.',
                    });
                }
            } else {
                setAlert({
                    type: 'error',
                    text: result.detail || result.message || 'Gagal menjalankan OCR pada berkas.',
                });
            }
        } catch {
            setOcrScanned(true);
            setConfirmedNik((prev) => prev || studentNik || '');
            setParsedFields((prev) => ({ ...prev, nik: prev.nik || studentNik || '' }));
            setAlert({
                type: 'warning',
                text: 'Koneksi ke layanan AI OCR sedang terkendala. Anda tetap dapat melengkapi data pada formulir secara manual lalu menyimpan berkas.',
            });
        } finally {
            setScanningOcr(false);
        }
    };

    /**
     * Memproses berkas gambar dari Upload File maupun Kamera Seluler:
     * Mengompresi gambar di sisi client agar maksimal 1 MB sebelum dikirim ke endpoint OCR NestJS.
     */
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
        setExtractedText('');
        setConfirmedNik('');
        setParsedFields({});
        setAlert(null);
        setCompressing(true);

        try {
            // Kompresi client-side: selalu kompresi hasil kamera dan file > 950 KB agar <= 1 MB
            const compressed = await compressImageFile(selectedFile, {
                maxSizeBytes: 950 * 1024,
                maxDimension: 1800,
                forceCompress: source === 'CAMERA' || selectedFile.size > 950 * 1024,
            });

            if (compressed.file.size > 1024 * 1024) {
                setAlert({
                    type: 'error',
                    text: 'Ukuran gambar setelah kompresi masih melebihi 1 MB. Coba ambil ulang foto dengan jarak lebih ideal.',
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

            // Jalankan ekstraksi AI OCR otomatis segera setelah kompresi selesai
            await executeOcrScan(compressed.file, source);
        } catch (err: unknown) {
            setAlert({
                type: 'error',
                text: err instanceof Error ? err.message : 'Gagal memproses atau mengompresi gambar. Coba pilih ulang gambar.',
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
        // Reset input value agar file/foto dengan nama sama bisa dipilih ulang
        e.target.value = '';
        if (selected) {
            await processSelectedImage(selected, source);
        }
    };

    const handleOpenCamera = () => {
        setAlert(null);
        // Gunakan modal live camera (getUserMedia) bila tersedia (HTTPS / localhost),
        // atau langsung buka kamera bawaan HP (capture="environment") jika tidak tersedia (mis. HTTP LAN).
        if (typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function') {
            setIsCameraModalOpen(true);
        } else {
            nativeCameraInputRef.current?.click();
        }
    };

    const handleRunOcr = async () => {
        await executeOcrScan(file, captureSource);
    };

    const handleParsedFieldChange = (key: keyof ParsedOcrData, value: string) => {
        setParsedFields((prev) => ({
            ...prev,
            [key]: value,
        }));
        if (key === 'nik') {
            setConfirmedNik(value);
        }
    };

    const handleSubmitDokumen = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!file) {
            setAlert({ type: 'error', text: 'Pilih file atau ambil foto gambar terlebih dahulu.' });
            return;
        }

        setSubmitting(true);
        setAlert(null);

        const token = localStorage.getItem('access_token');
        const formData = new FormData();
        formData.append('file', file);
        formData.append('jenisDokumen', jenisDokumen);
        formData.append('captureSource', captureSource);
        formData.append('confirmedNik', confirmedNik);
        formData.append('confirmedText', extractedText);
        formData.append('confirmedParsedData', JSON.stringify(parsedFields));
        formData.append('parsedData', JSON.stringify(parsedFields));

        try {
            const res = await fetch(API_ENDPOINTS.DOKUMEN.UPLOAD, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`,
                },
                body: formData,
            });

            const result = await res.json();

            if (res.ok) {
                setAlert({
                    type: 'success',
                    text: result.message || 'Dokumen berhasil diunggah dan disimpan ke database panitia.',
                });
                setFile(null);
                setPreviewUrl(null);
                setCompressionInfo(null);
                setCaptureSource('FILE');
                setOcrScanned(false);
                setExtractedText('');
                setConfirmedNik('');
                setParsedFields({});
                if (fileInputRef.current) fileInputRef.current.value = '';
                if (nativeCameraInputRef.current) nativeCameraInputRef.current.value = '';
                await fetchData();
            } else {
                setAlert({
                    type: 'error',
                    text: result.message || 'Gagal menyimpan dokumen.',
                });
            }
        } catch {
            setAlert({
                type: 'error',
                text: 'Gagal terhubung ke backend saat mengunggah dokumen.',
            });
        } finally {
            setSubmitting(false);
        }
    };

    // SKELETON LOADING
    if (loading) {
        return (
            <div className="space-y-6 font-sans animate-pulse">
                <div className="h-8 bg-slate-200 dark:bg-slate-800 rounded-lg w-1/3"></div>
                <div className="h-4 bg-slate-200 dark:bg-slate-800 rounded w-2/3"></div>
                <div className="h-20 bg-emerald-100/60 dark:bg-emerald-950/40 rounded-2xl"></div>
                <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-4">
                    <div className="h-6 bg-slate-200 dark:bg-slate-800 rounded w-1/4"></div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="h-12 bg-slate-100 dark:bg-slate-900 rounded-xl"></div>
                        <div className="h-12 bg-slate-100 dark:bg-slate-900 rounded-xl"></div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-5 sm:space-y-6 font-sans pb-20 sm:pb-12 min-w-0 max-w-full overflow-x-hidden animate-in fade-in duration-300">
            {/* Header Title */}
            <div>
                <h1 className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                    Unggah Dokumen Persyaratan
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Unggah dokumen persyaratan calon siswa baru. Sistem dilengkapi pemindai AI OCR otomatis untuk mengekstraksi seluruh data identitas dokumen.
                </p>
            </div>

            {/* NOTIFIKASI PENDAFTARAN GRATIS & SOLUSI KTP SMP */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
                {/* Banner 1: Pendaftaran Gratis */}
                <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/80 rounded-2xl p-3.5 sm:p-5 flex items-start gap-3 shadow-2xs">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                        <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold uppercase tracking-wider text-emerald-900 dark:text-emerald-300">
                            Pendaftaran Online 100% Gratis
                        </div>
                        <p className="text-xs text-emerald-800/90 dark:text-emerald-300/80 mt-1 leading-relaxed">
                            Pendaftaran online awal tidak dipungut biaya (Rp 0). Biaya administrasi daftar ulang (seragam &amp; SPP) dibayarkan langsung secara offline saat siswa datang ke sekolah pada jadwal yang ditentukan.
                        </p>
                    </div>
                </div>

                {/* Banner 2: Solusi KTP Siswa SMP */}
                <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/80 rounded-2xl p-3.5 sm:p-5 flex items-start gap-3 shadow-2xs">
                    <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                        <Info className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold uppercase tracking-wider text-blue-900 dark:text-blue-300">
                            Petunjuk Identitas Calon Siswa (SMP/MTs)
                        </div>
                        <p className="text-xs text-blue-800/90 dark:text-blue-300/80 mt-1 leading-relaxed">
                            Karena lulusan SMP/MTs belum memiliki e-KTP, gunakan <strong>Kartu Keluarga (KK)</strong> sebagai berkas utama untuk verifikasi NIK, atau gunakan <strong>Kartu Pelajar / KIA</strong> dan <strong>SKL</strong>.
                        </p>
                    </div>
                </div>
            </div>

            {/* Alert Message */}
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
                    <button onClick={() => setAlert(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer shrink-0 p-1">
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* FORMULIR UPLOAD & SCAN AI OCR */}
            <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 lg:p-8 shadow-xs space-y-5 sm:space-y-6">
                <div className="flex items-start sm:items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-extrabold flex items-center justify-center shadow-xs shrink-0 mt-0.5 sm:mt-0">
                        <UploadCloud className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">Unggah Berkas &amp; Ekstraksi AI OCR</h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">Pilih berkas dari perangkat atau ambil foto langsung menggunakan kamera seluler (otomatis dikompresi maks. 1 MB)</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
                    <div className="lg:col-span-5 min-w-0">
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                            Jenis Dokumen Persyaratan *
                        </label>
                        <div className="relative">
                            <select
                                value={jenisDokumen}
                                onChange={(e) => setJenisDokumen(e.target.value)}
                                className="w-full px-3.5 sm:px-4 py-3 sm:py-2.5 pr-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-900 dark:text-white appearance-none truncate focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                            >
                                <option value="KK">Kartu Keluarga (KK) - Utama Verifikasi NIK</option>
                                <option value="KIA_KARTU_PELAJAR">Kartu Pelajar SMP / KIA (Kartu Identitas Anak)</option>
                                <option value="SKL_IJAZAH">Surat Keterangan Lulus (SKL) / Ijazah SMP</option>
                                <option value="PAS_FOTO">Pas Foto Resmi Calon Siswa (3x4)</option>
                                <option value="AKTA">Akta Kelahiran Siswa</option>
                            </select>
                            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                    </div>

                    <div className="lg:col-span-7 min-w-0">
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                            Pilih Foto / Scan Dokumen *
                        </label>

                        {/* Hidden Native File Input (Galeri / File Biasa) */}
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/*"
                            onChange={(e) => handleFileChange(e, 'FILE')}
                            className="hidden"
                        />

                        {/* Hidden Native Mobile Camera Input (capture="environment") */}
                        <input
                            ref={nativeCameraInputRef}
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={(e) => handleFileChange(e, 'CAMERA')}
                            className="hidden"
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {/* Tombol Ambil Foto dengan Kamera (utama di mobile) */}
                            <button
                                type="button"
                                disabled={compressing || scanningOcr}
                                onClick={handleOpenCamera}
                                className="w-full px-4 py-3 sm:py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-sm sm:text-sm font-bold shadow-sm inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60 sm:order-2"
                            >
                                <Camera className="w-4 h-4 shrink-0" />
                                <span>Ambil Foto dengan Kamera</span>
                            </button>

                            {/* Tombol Upload File Biasa */}
                            <button
                                type="button"
                                disabled={compressing || scanningOcr}
                                onClick={() => fileInputRef.current?.click()}
                                className="w-full px-4 py-3 sm:py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60 sm:order-1"
                            >
                                <FolderOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                <span>Upload File Biasa</span>
                            </button>
                        </div>

                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                            Format JPG, PNG, atau WEBP. Foto berukuran besar otomatis dikompresi ke <strong>≤ 1 MB</strong> sebelum dikirim ke AI OCR.
                        </p>
                    </div>
                </div>

                {/* Indikator Kompresi Gambar Client-Side */}
                {compressing && (
                    <div className="p-3.5 sm:p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-3 text-xs sm:text-sm font-semibold text-emerald-800 dark:text-emerald-200 animate-in fade-in duration-200">
                        <Loader2 className="w-5 h-5 animate-spin text-emerald-600 shrink-0" />
                        <span>Sedang mengoptimalkan dan mengompresi foto agar maksimal 1 MB...</span>
                    </div>
                )}

                {/* Preview & OCR Button */}
                {previewUrl && !compressing && (
                    <div className="p-3.5 sm:p-6 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 animate-in fade-in duration-200 overflow-hidden min-w-0">
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 w-full min-w-0">
                            <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 w-full min-w-0 flex-1">
                                <div className="w-full h-44 sm:w-28 sm:h-28 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shrink-0 shadow-xs flex items-center justify-center p-1.5">
                                    <img src={previewUrl} alt="Preview Dokumen" className="w-full h-full object-contain" />
                                </div>
                                <div className="min-w-0 flex-1 space-y-1">
                                    <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white break-all sm:break-normal sm:truncate">
                                        {file?.name}
                                    </div>
                                    <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 space-y-0.5 break-words">
                                        <div>
                                            Ukuran kirim: <strong className="text-slate-700 dark:text-slate-200">{formatFileSize(file?.size || 0)}</strong>
                                            {compressionInfo?.wasCompressed && (
                                                <span className="text-emerald-700 dark:text-emerald-400 block sm:inline sm:ml-1">
                                                    (dikompresi dari {formatFileSize(compressionInfo.originalSize)})
                                                </span>
                                            )}
                                        </div>
                                        <div className="truncate">Tipe: {file?.type || 'image/jpeg'}</div>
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
                                        className="px-3.5 sm:px-4 py-3 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs sm:text-sm rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                                    >
                                        <Camera className="w-4 h-4 text-emerald-600 shrink-0" />
                                        <span>Foto Ulang</span>
                                    </button>
                                )}

                                <button
                                    type="button"
                                    onClick={handleRunOcr}
                                    disabled={scanningOcr}
                                    className="px-4 sm:px-5 py-3 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                                >
                                    {scanningOcr ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin text-amber-300 shrink-0" />
                                            <span>AI Memindai OCR...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                                            <span>{ocrScanned ? 'Pindai Ulang OCR' : 'Jalankan Ekstraksi'}</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>

                        {/* FULL STRUCTURED OCR RESULT / VERIFICATION */}
                        {ocrScanned ? (
                            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4 animate-in fade-in duration-200">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                    <div className="min-w-0">
                                        <div className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                                            <span>Seluruh Data Hasil Ekstraksi AI OCR</span>
                                            <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full">
                                                Lengkap
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                                            Semua teks dan data identitas yang berhasil dibaca. Anda dapat mengoreksi sebelum konfirmasi simpan.
                                        </p>
                                    </div>
                                    <span className="self-start sm:self-auto shrink-0 inline-flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 rounded-full">
                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                        <span>Ekstraksi Sukses</span>
                                    </span>
                                </div>

                                {/* STRUCTURED IDENTITY FIELDS GRID */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-3.5 sm:p-5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                                    {/* NIK */}
                                    <div className="sm:col-span-2 lg:col-span-1 min-w-0">
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                            NIK (16 Digit)
                                        </label>
                                        <input
                                            type="text"
                                            maxLength={16}
                                            value={confirmedNik}
                                            onChange={(e) => handleParsedFieldChange('nik', e.target.value)}
                                            placeholder="16 Digit NIK"
                                            className="w-full px-3 py-2.5 sm:py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 font-mono text-sm sm:text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                        />
                                        <div className="text-[10px] text-slate-500 mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                            <span>Akun: {studentNik || '-'}</span>
                                            {confirmedNik && confirmedNik === studentNik ? (
                                                <span className="text-emerald-600 font-bold inline-flex items-center gap-0.5">
                                                    <Check className="w-3 h-3" /> Cocok
                                                </span>
                                            ) : (
                                                <span className="text-amber-600 font-semibold">(Pastikan NIK sesuai)</span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Nama */}
                                    <div className="min-w-0">
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                            Nama Lengkap
                                        </label>
                                        <input
                                            type="text"
                                            value={parsedFields.nama || ''}
                                            onChange={(e) => handleParsedFieldChange('nama', e.target.value)}
                                            placeholder="Nama lengkap di berkas"
                                            className="w-full px-3 py-2.5 sm:py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 text-sm sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500 font-medium"
                                        />
                                    </div>

                                    {/* Tempat / Tgl Lahir */}
                                    <div className="min-w-0">
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                            Tempat / Tgl Lahir
                                        </label>
                                        <input
                                            type="text"
                                            value={parsedFields.tempat_tanggal_lahir || ''}
                                            onChange={(e) => handleParsedFieldChange('tempat_tanggal_lahir', e.target.value)}
                                            placeholder="Contoh: Lampung, 15-05-2010"
                                            className="w-full px-3 py-2.5 sm:py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 text-sm sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                        />
                                    </div>

                                    {/* Jenis Kelamin */}
                                    <div className="min-w-0">
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                            Jenis Kelamin
                                        </label>
                                        <input
                                            type="text"
                                            value={parsedFields.jenis_kelamin || ''}
                                            onChange={(e) => handleParsedFieldChange('jenis_kelamin', e.target.value)}
                                            placeholder="Laki-laki / Perempuan"
                                            className="w-full px-3 py-2.5 sm:py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 text-sm sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                        />
                                    </div>

                                    {/* Alamat */}
                                    <div className="sm:col-span-2 min-w-0">
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                            Alamat Tempat Tinggal
                                        </label>
                                        <input
                                            type="text"
                                            value={parsedFields.alamat || ''}
                                            onChange={(e) => handleParsedFieldChange('alamat', e.target.value)}
                                            placeholder="Jalan/Dusun"
                                            className="w-full px-3 py-2.5 sm:py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 text-sm sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                        />
                                    </div>

                                    {/* RT / RW */}
                                    <div className="min-w-0">
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                            RT / RW
                                        </label>
                                        <input
                                            type="text"
                                            value={parsedFields.rt_rw || ''}
                                            onChange={(e) => handleParsedFieldChange('rt_rw', e.target.value)}
                                            placeholder="001/002"
                                            className="w-full px-3 py-2.5 sm:py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 text-sm sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                        />
                                    </div>

                                    {/* Kelurahan / Desa */}
                                    <div className="min-w-0">
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                            Kelurahan / Desa
                                        </label>
                                        <input
                                            type="text"
                                            value={parsedFields.kel_desa || ''}
                                            onChange={(e) => handleParsedFieldChange('kel_desa', e.target.value)}
                                            placeholder="Nama Desa"
                                            className="w-full px-3 py-2.5 sm:py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 text-sm sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                        />
                                    </div>

                                    {/* Kecamatan */}
                                    <div className="min-w-0">
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                            Kecamatan
                                        </label>
                                        <input
                                            type="text"
                                            value={parsedFields.kecamatan || ''}
                                            onChange={(e) => handleParsedFieldChange('kecamatan', e.target.value)}
                                            placeholder="Nama Kecamatan"
                                            className="w-full px-3 py-2.5 sm:py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 text-sm sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                        />
                                    </div>

                                    {/* Agama */}
                                    <div className="min-w-0">
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                            Agama
                                        </label>
                                        <input
                                            type="text"
                                            value={parsedFields.agama || ''}
                                            onChange={(e) => handleParsedFieldChange('agama', e.target.value)}
                                            placeholder="Islam / Kristen / dll"
                                            className="w-full px-3 py-2.5 sm:py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 text-sm sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                        />
                                    </div>

                                    {/* Pekerjaan */}
                                    <div className="min-w-0">
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                            Pekerjaan / Status
                                        </label>
                                        <input
                                            type="text"
                                            value={parsedFields.pekerjaan || ''}
                                            onChange={(e) => handleParsedFieldChange('pekerjaan', e.target.value)}
                                            placeholder="Pelajar / Mahasiswa"
                                            className="w-full px-3 py-2.5 sm:py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 text-sm sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                        />
                                    </div>

                                    {/* No KK */}
                                    <div className="min-w-0">
                                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                            No. Kartu Keluarga (KK)
                                        </label>
                                        <input
                                            type="text"
                                            value={parsedFields.no_kk || ''}
                                            onChange={(e) => handleParsedFieldChange('no_kk', e.target.value)}
                                            placeholder="16 Digit No KK"
                                            className="w-full px-3 py-2.5 sm:py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border border-slate-300 dark:border-slate-700 font-mono text-sm sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                        />
                                    </div>
                                </div>

                                {/* Raw OCR Text in Collapsible Details */}
                                <details className="p-3 bg-slate-50 dark:bg-slate-900/60 rounded-xl border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                                    <summary className="font-semibold cursor-pointer text-slate-700 dark:text-slate-300 hover:text-emerald-600 transition">
                                        Lihat Transkripsi Teks Mentah Hasil Scan AI
                                    </summary>
                                    <textarea
                                        rows={3}
                                        value={extractedText}
                                        onChange={(e) => setExtractedText(e.target.value)}
                                        className="mt-2 w-full p-2.5 bg-white dark:bg-slate-950 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-mono text-slate-800 dark:text-slate-200 focus:outline-none focus:border-emerald-500"
                                    />
                                </details>

                                <div className="pt-2 flex justify-end">
                                    <button
                                        type="button"
                                        onClick={handleSubmitDokumen}
                                        disabled={submitting}
                                        className="w-full sm:w-auto px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                                    >
                                        {submitting ? (
                                            <>
                                                <Loader2 className="w-4 h-4 animate-spin text-white" />
                                                <span>Menyimpan Dokumen & Data Ekstraksi...</span>
                                            </>
                                        ) : (
                                            <>
                                                <CheckCircle2 className="w-4 h-4 text-amber-300" />
                                                <span>Konfirmasi & Simpan Berkas</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="pt-2 flex justify-end">
                                <button
                                    type="button"
                                    onClick={handleSubmitDokumen}
                                    disabled={submitting}
                                    className="w-full sm:w-auto px-5 py-2.5 bg-slate-700 hover:bg-slate-800 text-white font-semibold text-xs sm:text-sm rounded-xl transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                                >
                                    {submitting ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin text-white" />
                                            <span>Menyimpan...</span>
                                        </>
                                    ) : (
                                        <>
                                            <UploadCloud className="w-4 h-4" />
                                            <span>Langsung Simpan Tanpa OCR</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* TABEL / KARTU DOKUMEN YANG TELAH DIUNGGAH */}
            <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 lg:p-8 shadow-xs">
                <div className="flex items-start sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800 mb-5">
                    <div className="min-w-0">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">Daftar Dokumen yang Telah Diunggah</h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">Berkas yang diunggah akan diverifikasi secara teliti oleh panitia SPMB</p>
                    </div>
                    <button
                        onClick={fetchData}
                        className="p-2 text-slate-500 hover:text-emerald-600 hover:bg-slate-100 dark:hover:bg-slate-900 rounded-xl transition cursor-pointer shrink-0"
                        title="Segarkan data"
                    >
                        <RefreshCw className="w-4 h-4" />
                    </button>
                </div>

                {(() => {
                    const JENIS_LABELS: Record<string, string> = {
                        KK: 'Kartu Keluarga (KK)',
                        KIA_KARTU_PELAJAR: 'Kartu Pelajar / KIA',
                        SKL_IJAZAH: 'SKL / Ijazah SMP',
                        PAS_FOTO: 'Pas Foto 3x4',
                        AKTA: 'Akta Kelahiran',
                    };

                    const getOcrSummary = (raw?: string) => {
                        if (!raw) return '-';
                        try {
                            const parsedObj = JSON.parse(raw);
                            const parts: string[] = [];
                            if (parsedObj?.detectedNik) parts.push(`NIK: ${parsedObj.detectedNik}`);
                            if (parsedObj?.parsed?.nama) parts.push(parsedObj.parsed.nama);
                            if (parts.length > 0) return parts.join(' • ');
                            if (parsedObj?.text) return `${parsedObj.text.slice(0, 48)}...`;
                            return parsedObj?.captureSource === 'CAMERA' ? 'Foto Kamera Seluler' : 'Data Terkirim';
                        } catch {
                            return `${raw.slice(0, 48)}...`;
                        }
                    };

                    const renderStatusBadge = (status: DokumenItem['status']) => {
                        if (status === 'VALID') {
                            return (
                                <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 whitespace-nowrap">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span>Terverifikasi (Valid)</span>
                                </span>
                            );
                        }
                        if (status === 'INVALID') {
                            return (
                                <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 whitespace-nowrap">
                                    <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                                    <span>Perlu Perbaikan</span>
                                </span>
                            );
                        }
                        return (
                            <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 whitespace-nowrap">
                                <Loader2 className="w-3.5 h-3.5 text-amber-600 animate-spin shrink-0" />
                                <span>Menunggu Verifikasi</span>
                            </span>
                        );
                    };

                    const preparedDocs = dokumenList.map((doc) => ({
                        ...doc,
                        label: JENIS_LABELS[doc.jenisDokumen] || doc.jenisDokumen,
                        formattedDate: new Date(doc.createdAt).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                        }),
                        ocrSummary: getOcrSummary(doc.hasiltEkstraksi),
                        fullDocUrl: doc.fileUrl.startsWith('http')
                            ? doc.fileUrl
                            : `${API_BASE_URL}${doc.fileUrl.startsWith('/') ? '' : '/'}${doc.fileUrl}`,
                    }));

                    if (preparedDocs.length === 0) {
                        return (
                            <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                                Belum ada dokumen persyaratan yang diunggah.
                            </div>
                        );
                    }

                    return (
                        <>
                            {/* Tampilan Kartu Responsif Khusus Mobile (< md) */}
                            <div className="md:hidden space-y-3">
                                {preparedDocs.map((doc) => (
                                    <div
                                        key={doc.id}
                                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2.5"
                                    >
                                        <div className="flex flex-wrap items-start justify-between gap-2">
                                            <div className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                                                {doc.label}
                                            </div>
                                            {renderStatusBadge(doc.status)}
                                        </div>

                                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                            Diunggah: {doc.formattedDate}
                                        </div>

                                        <div className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 text-[11px] font-mono text-slate-600 dark:text-slate-300 break-words">
                                            <span className="font-sans font-semibold text-slate-400 mr-1">OCR:</span>
                                            {doc.ocrSummary}
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => setModalImage(doc.fullDocUrl)}
                                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-xl transition cursor-pointer"
                                        >
                                            <Eye className="w-3.5 h-3.5" />
                                            <span>Lihat File Dokumen</span>
                                        </button>
                                    </div>
                                ))}
                            </div>

                            {/* Tampilan Tabel Desktop / Tablet (>= md) */}
                            <div className="hidden md:block overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead>
                                        <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                                            <th className="pb-3">Jenis Dokumen</th>
                                            <th className="pb-3">Waktu Unggah</th>
                                            <th className="pb-3">Hasil AI OCR</th>
                                            <th className="pb-3">Status Verifikasi</th>
                                            <th className="pb-3 text-right">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {preparedDocs.map((doc) => (
                                            <tr key={doc.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/50 transition">
                                                <td className="py-3.5 font-bold text-slate-900 dark:text-white">
                                                    {doc.label}
                                                </td>
                                                <td className="py-3.5 text-xs text-slate-500 dark:text-slate-400">
                                                    {doc.formattedDate}
                                                </td>
                                                <td className="py-3.5 max-w-xs truncate text-xs text-slate-500 dark:text-slate-400 font-mono">
                                                    {doc.ocrSummary}
                                                </td>
                                                <td className="py-3.5">
                                                    {renderStatusBadge(doc.status)}
                                                </td>
                                                <td className="py-3.5 text-right">
                                                    <button
                                                        type="button"
                                                        onClick={() => setModalImage(doc.fullDocUrl)}
                                                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200 dark:border-emerald-800 rounded-lg transition cursor-pointer"
                                                    >
                                                        <Eye className="w-3.5 h-3.5" />
                                                        <span>Lihat File</span>
                                                    </button>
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

            {/* PREVIEW MODAL IMAGE */}
            {modalImage && (
                <div
                    onClick={() => setModalImage(null)}
                    className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white dark:bg-slate-950 rounded-2xl max-w-2xl w-full p-3.5 sm:p-4 shadow-2xl space-y-3 sm:space-y-4 border border-slate-200 dark:border-slate-800 max-h-[90dvh] flex flex-col"
                    >
                        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Pratinjau Berkas Dokumen</h3>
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
                                alt="Dokumen Pratinjau"
                                className="max-w-full max-h-[62dvh] object-contain rounded-lg shadow-xs"
                                onError={(e) => {
                                    e.currentTarget.alt = 'File tidak dapat dimuat sebagai gambar.';
                                }}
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
                    jenisDokumen={jenisDokumen}
                    onClose={() => setIsCameraModalOpen(false)}
                    onCaptureComplete={(capturedFile) => {
                        processSelectedImage(capturedFile, 'CAMERA');
                    }}
                    onFallbackNativeCamera={() => {
                        nativeCameraInputRef.current?.click();
                    }}
                />
            )}
        </div>
    );
}
