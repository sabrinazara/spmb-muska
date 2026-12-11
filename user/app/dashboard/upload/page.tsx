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
    Lock,
    ArrowRight,
} from 'lucide-react';
import Link from 'next/link';
import { API_ENDPOINTS, API_BASE_URL } from '@/lib/api';
import { REQUIRED_DOKUMEN_TYPES } from '@/lib/registration-steps';
import CameraCaptureModal from '@/components/CameraCaptureModal';
import { compressImageFile, formatFileSize } from '@/lib/imageCompression';

interface DokumenItem {
    id: string;
    jenisDokumen: string;
    documentType?: string;
    fileUrl: string;
    status: 'PENDING' | 'VALID' | 'INVALID';
    createdAt: string;
    hasiltEkstraksi?: string;
    extractedData?: Record<string, string | undefined>;
}

interface ParsedOcrData {
    // KK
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

    // Kartu Pelajar
    nis_nisn?: string;

    // SKL / Ijazah SMP
    nomor_ijazah_nasional?: string;
    nama_satuan_pendidikan?: string;
    npsn?: string;
    nama_lengkap?: string;
    nisn?: string;
    pernyataan_kelulusan?: string;
    tempat_tanggal_penerbitan?: string;

    // Akta Kelahiran
    status_kewarganegaraan?: string;
    nama_orang_tua?: string;

    [key: string]: string | undefined;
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

    // Image Modal preview & Validation info modal
    const [modalImage, setModalImage] = useState<string | null>(null);
    const [showFieldErrors, setShowFieldErrors] = useState(false);
    const [infoModal, setInfoModal] = useState<{
        title: string;
        subtitle: string;
        items: string[];
        mode: 'FORM_INCOMPLETE' | 'DROPDOWN_INCOMPLETE';
        nextMissingKey?: string;
        nextMissingLabel?: string;
    } | null>(null);
    const [alert, setAlert] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);

    const fetchData = useCallback(async () => {
        const token = localStorage.getItem('access_token');
        if (!token) {
            router.push('/login');
            return null;
        }

        try {
            const res = await fetch(API_ENDPOINTS.PENDAFTARAN.SAYA, {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (res.ok) {
                const data = await res.json();
                if (data) {
                    setStudentNik(data.nik || '');
                    const docs: DokumenItem[] = data.dokumen || [];
                    setDokumenList(docs);
                    return docs;
                }
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
        return null;
    }, [router]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void fetchData().then((docs) => {
                if (!docs) return;
                const uploadedSet = new Set(docs.map((d) => d.jenisDokumen));
                const nextMissing = REQUIRED_DOKUMEN_TYPES.find((item) => !uploadedSet.has(item.key));
                if (nextMissing) {
                    setJenisDokumen(nextMissing.key);
                }
            });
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

    const handleSelectJenisDokumen = (newKey: string) => {
        if (newKey === jenisDokumen) return;
        setJenisDokumen(newKey);
        setFile(null);
        setPreviewUrl(null);
        setCompressionInfo(null);
        setCaptureSource('FILE');
        setScanningOcr(false);
        setOcrScanned(false);
        setShowFieldErrors(false);
        setExtractedText('');
        setConfirmedNik('');
        setParsedFields({});
        setAlert(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (nativeCameraInputRef.current) nativeCameraInputRef.current.value = '';
    };

    const executeOcrScan = async (
        targetFile?: File | null,
        sourceOverride?: 'CAMERA' | 'FILE',
    ) => {
        if (jenisDokumen === 'PAS_FOTO') {
            setScanningOcr(false);
            setOcrScanned(true);
            return;
        }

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
        formData.append('documentType', jenisDokumen);
        formData.append('jenisDokumen', jenisDokumen);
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
                const rawParsed = result.extractedData || result.parsed || result.parsedData || {};
                const detectedNik = result.detectedNik || rawParsed.nik || studentNik || '';

                let normalizedFields: ParsedOcrData = {};

                if (jenisDokumen === 'KIA_KARTU_PELAJAR') {
                    normalizedFields = {
                        nama: rawParsed.nama && rawParsed.nama !== '-' ? rawParsed.nama : '',
                        tempat_tanggal_lahir: rawParsed.tempat_tanggal_lahir && rawParsed.tempat_tanggal_lahir !== '-' ? rawParsed.tempat_tanggal_lahir : '',
                        jenis_kelamin: rawParsed.jenis_kelamin && rawParsed.jenis_kelamin !== '-' ? rawParsed.jenis_kelamin : '',
                        alamat: rawParsed.alamat && rawParsed.alamat !== '-' ? rawParsed.alamat : '',
                        nis_nisn: rawParsed.nis_nisn && rawParsed.nis_nisn !== '-' ? rawParsed.nis_nisn : '',
                    };
                } else if (jenisDokumen === 'SKL_IJAZAH') {
                    normalizedFields = {
                        nomor_ijazah_nasional: rawParsed.nomor_ijazah_nasional && rawParsed.nomor_ijazah_nasional !== '-' ? rawParsed.nomor_ijazah_nasional : '',
                        nama_satuan_pendidikan: rawParsed.nama_satuan_pendidikan && rawParsed.nama_satuan_pendidikan !== '-' ? rawParsed.nama_satuan_pendidikan : '',
                        npsn: rawParsed.npsn && rawParsed.npsn !== '-' ? rawParsed.npsn : '',
                        nama_lengkap: rawParsed.nama_lengkap && rawParsed.nama_lengkap !== '-' ? rawParsed.nama_lengkap : (rawParsed.nama || ''),
                        tempat_tanggal_lahir: rawParsed.tempat_tanggal_lahir && rawParsed.tempat_tanggal_lahir !== '-' ? rawParsed.tempat_tanggal_lahir : '',
                        nisn: rawParsed.nisn && rawParsed.nisn !== '-' ? rawParsed.nisn : '',
                        pernyataan_kelulusan: rawParsed.pernyataan_kelulusan && rawParsed.pernyataan_kelulusan !== '-' ? rawParsed.pernyataan_kelulusan : 'LULUS',
                        tempat_tanggal_penerbitan: rawParsed.tempat_tanggal_penerbitan && rawParsed.tempat_tanggal_penerbitan !== '-' ? rawParsed.tempat_tanggal_penerbitan : '',
                    };
                } else if (jenisDokumen === 'AKTA') {
                    normalizedFields = {
                        nama_lengkap: rawParsed.nama_lengkap && rawParsed.nama_lengkap !== '-' ? rawParsed.nama_lengkap : (rawParsed.nama || ''),
                        tempat_tanggal_lahir: rawParsed.tempat_tanggal_lahir && rawParsed.tempat_tanggal_lahir !== '-' ? rawParsed.tempat_tanggal_lahir : '',
                        jenis_kelamin: rawParsed.jenis_kelamin && rawParsed.jenis_kelamin !== '-' ? rawParsed.jenis_kelamin : '',
                        status_kewarganegaraan: rawParsed.status_kewarganegaraan && rawParsed.status_kewarganegaraan !== '-' ? rawParsed.status_kewarganegaraan : 'WNI',
                        nik: rawParsed.nik && rawParsed.nik !== '-' ? rawParsed.nik : detectedNik,
                        nama_orang_tua: rawParsed.nama_orang_tua && rawParsed.nama_orang_tua !== '-' ? rawParsed.nama_orang_tua : '',
                    };
                    setConfirmedNik(normalizedFields.nik || detectedNik);
                } else {
                    // Default KK
                    normalizedFields = {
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
                    setConfirmedNik(detectedNik);
                }

                setExtractedText(rawText);
                setParsedFields(normalizedFields);
                setOcrScanned(true);

                if (result.ocrStatus === 'OFFLINE' || (!rawText.trim() && Object.values(normalizedFields).every((v) => !v))) {
                    setAlert({
                        type: 'warning',
                        text: 'Pemindaian AI OCR belum menemukan teks yang jelas. Silakan periksa atau lengkapi data pada formulir di bawah secara manual sebelum menyimpan.',
                    });
                } else {
                    setAlert({
                        type: 'success',
                        text: 'Ekstraksi AI OCR selesai! Nilai form berhasil terisi otomatis sesuai jenis dokumen. Silakan periksa atau koreksi sebelum menyimpan.',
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
        setShowFieldErrors(false);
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

            if (jenisDokumen === 'PAS_FOTO') {
                // Pas Foto tidak membutuhkan pemrosesan OCR
                setOcrScanned(true);
                setAlert({
                    type: 'success',
                    text: 'Pas foto resmi berhasil dimuat. Berkas Pas Foto tidak memerlukan pemindaian OCR. Silakan periksa foto lalu klik "Simpan".',
                });
                return;
            }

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

    const getMissingFormItems = (): string[] => {
        const missing: string[] = [];
        if (!jenisDokumen.trim()) {
            missing.push('Jenis Dokumen Persyaratan belum dipilih');
        }
        if (!file) {
            missing.push('Foto / Scan Dokumen belum dipilih atau diambil');
            return missing;
        }

        // Pas Foto hanya perlu file gambar resmi tanpa kolom OCR
        if (jenisDokumen === 'PAS_FOTO') {
            return missing;
        }

        if (!ocrScanned) {
            missing.push('Pemindaian AI OCR & pengisian form data dokumen belum dijalankan (klik "Jalankan Ekstraksi")');
            return missing;
        }

        if (jenisDokumen === 'KIA_KARTU_PELAJAR') {
            if (!parsedFields.nama?.trim()) missing.push('Nama (Kartu Pelajar)');
            if (!parsedFields.tempat_tanggal_lahir?.trim()) missing.push('Tempat, Tanggal Lahir');
            if (!parsedFields.jenis_kelamin?.trim()) missing.push('Jenis Kelamin');
            if (!parsedFields.alamat?.trim()) missing.push('Alamat');
            if (!parsedFields.nis_nisn?.trim()) missing.push('NIS / NISN');
            return missing;
        }

        if (jenisDokumen === 'SKL_IJAZAH') {
            if (!parsedFields.nomor_ijazah_nasional?.trim()) missing.push('Nomor Ijazah Nasional / NIN');
            if (!parsedFields.nama_satuan_pendidikan?.trim()) missing.push('Nama Satuan Pendidikan (SMP/MTs)');
            if (!parsedFields.npsn?.trim()) missing.push('NPSN');
            if (!parsedFields.nama_lengkap?.trim()) missing.push('Nama Lengkap Siswa');
            if (!parsedFields.tempat_tanggal_lahir?.trim()) missing.push('Tempat dan Tanggal Lahir');
            if (!parsedFields.nisn?.trim()) missing.push('NISN');
            if (!parsedFields.pernyataan_kelulusan?.trim()) missing.push('Pernyataan Kelulusan');
            if (!parsedFields.tempat_tanggal_penerbitan?.trim()) missing.push('Tempat, Tanggal Penerbitan');
            return missing;
        }

        if (jenisDokumen === 'AKTA') {
            if (!parsedFields.nama_lengkap?.trim()) missing.push('Nama Lengkap Anak');
            if (!parsedFields.tempat_tanggal_lahir?.trim()) missing.push('Tempat dan Tanggal Lahir');
            if (!parsedFields.jenis_kelamin?.trim()) missing.push('Jenis Kelamin');
            if (!parsedFields.status_kewarganegaraan?.trim()) missing.push('Status Kewarganegaraan');
            if (!parsedFields.nik?.trim() || parsedFields.nik.trim().length !== 16) missing.push('NIK Anak (wajib 16 digit)');
            if (!parsedFields.nama_orang_tua?.trim()) missing.push('Nama Orang Tua (Ayah / Ibu)');
            return missing;
        }

        // Default KK
        if (confirmedNik.trim().length !== 16) {
            missing.push('NIK (wajib 16 digit)');
        }
        if (!parsedFields.nama?.trim()) missing.push('Nama Lengkap');
        if (!parsedFields.tempat_tanggal_lahir?.trim()) missing.push('Tempat / Tgl Lahir');
        if (!parsedFields.jenis_kelamin?.trim()) missing.push('Jenis Kelamin');
        if (!parsedFields.alamat?.trim()) missing.push('Alamat Tempat Tinggal');
        if (!parsedFields.rt_rw?.trim()) missing.push('RT / RW');
        if (!parsedFields.kel_desa?.trim()) missing.push('Kelurahan / Desa');
        if (!parsedFields.kecamatan?.trim()) missing.push('Kecamatan');
        if (!parsedFields.agama?.trim()) missing.push('Agama');
        if (!parsedFields.pekerjaan?.trim()) missing.push('Pekerjaan / Status');
        if (!parsedFields.no_kk?.trim()) missing.push('No. Kartu Keluarga (KK)');
        return missing;
    };

    const handleSubmitDokumen = async (e?: React.SyntheticEvent) => {
        e?.preventDefault();

        const missingItems = getMissingFormItems();
        if (missingItems.length > 0 || !file) {
            setShowFieldErrors(true);
            setInfoModal({
                mode: 'FORM_INCOMPLETE',
                title: 'Formulir Unggah Belum Lengkap',
                subtitle:
                    'Berkas tidak dapat dikirim sebelum seluruh kolom form dan dokumen terisi lengkap. Silakan lengkapi poin berikut:',
                items: missingItems,
            });
            return;
        }

        setSubmitting(true);
        setAlert(null);

        const token = localStorage.getItem('access_token');
        const formData = new FormData();
        formData.append('file', file);
        formData.append('jenisDokumen', jenisDokumen);
        formData.append('documentType', jenisDokumen);
        formData.append('captureSource', captureSource);
        formData.append('confirmedNik', confirmedNik || parsedFields.nik || studentNik);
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
                setFile(null);
                setPreviewUrl(null);
                setCompressionInfo(null);
                setCaptureSource('FILE');
                setOcrScanned(false);
                setShowFieldErrors(false);
                setExtractedText('');
                setConfirmedNik('');
                setParsedFields({});
                if (fileInputRef.current) fileInputRef.current.value = '';
                if (nativeCameraInputRef.current) nativeCameraInputRef.current.value = '';
                window.dispatchEvent(new Event('pendaftaran-updated'));

                const updatedDocs = await fetchData();
                const uploadedSet = new Set((updatedDocs || []).map((d) => d.jenisDokumen));
                const nextMissing = REQUIRED_DOKUMEN_TYPES.find((item) => !uploadedSet.has(item.key));

                if (nextMissing) {
                    setJenisDokumen(nextMissing.key);
                    setAlert({
                        type: 'success',
                        text: `${result.message || 'Dokumen berhasil disimpan.'} Sisa berkas dropdown wajib berikutnya (${nextMissing.shortLabel}) sudah dipilih otomatis.`,
                    });
                } else {
                    setAlert({
                        type: 'success',
                        text: 'Selamat! Seluruh 5 berkas wajib di dropdown telah lengkap diunggah. Anda dapat melanjutkan ke tahap Status Verifikasi.',
                    });
                }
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

    const uploadedDocKeys = new Set(dokumenList.map((doc) => doc.jenisDokumen));
    const missingDropdownDocs = REQUIRED_DOKUMEN_TYPES.filter((item) => !uploadedDocKeys.has(item.key));
    const uploadedDropdownCount = REQUIRED_DOKUMEN_TYPES.length - missingDropdownDocs.length;
    const hasAllDropdownDocs = missingDropdownDocs.length === 0;

    const getFieldClass = (isInvalid: boolean, extraClass: string = '') =>
        `w-full px-3 py-2.5 sm:py-2 bg-slate-50 dark:bg-slate-900 rounded-lg border text-sm sm:text-xs text-slate-900 dark:text-white focus:outline-none ${showFieldErrors && isInvalid
                ? 'border-rose-400 dark:border-rose-500 ring-2 ring-rose-500/15'
                : 'border-slate-300 dark:border-slate-700 focus:border-emerald-500'
            } ${extraClass}`.trim();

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
                        <div className="text-xs font-bold text-emerald-900 dark:text-emerald-300">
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
                        <div className="text-xs font-bold text-blue-900 dark:text-blue-300">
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
                    className={`p-3.5 sm:p-4 rounded-2xl text-xs sm:text-sm font-medium flex items-start sm:items-center justify-between gap-2.5 border shadow-2xs animate-in fade-in duration-200 ${alert.type === 'success'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                            : alert.type === 'warning'
                                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-800'
                                : 'bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 border-rose-200 dark:border-rose-800'
                        }`}
                >
                    <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                        <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 ${alert.type === 'success'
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
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">Wajib mengisi seluruh berkas pada dropdown ({uploadedDropdownCount}/{REQUIRED_DOKUMEN_TYPES.length}) serta melengkapi semua kolom form sebelum dikirim.</p>
                    </div>
                </div>

                {/* CHECKLIST 5 BERKAS WAJIB SESUAI DROPDOWN */}
                <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            Berkas Wajib
                        </div>
                        <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${hasAllDropdownDocs
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                    : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                }`}
                        >
                            {uploadedDropdownCount} / {REQUIRED_DOKUMEN_TYPES.length} Berkas Terunggah
                        </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                        {REQUIRED_DOKUMEN_TYPES.map((item) => {
                            const isUploaded = uploadedDocKeys.has(item.key);
                            const isSelected = jenisDokumen === item.key;

                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    onClick={() => handleSelectJenisDokumen(item.key)}
                                    className={`text-left p-2.5 rounded-xl border transition flex items-center gap-2 cursor-pointer ${isSelected
                                            ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 ring-2 ring-emerald-500/20'
                                            : isUploaded
                                                ? 'bg-white dark:bg-slate-950 border-emerald-200 dark:border-emerald-800/80 hover:border-emerald-400'
                                                : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 hover:border-amber-400'
                                        }`}
                                >
                                    <span
                                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${isUploaded
                                                ? 'bg-emerald-600 text-white'
                                                : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                            }`}
                                    >
                                        {isUploaded ? (
                                            <Check className="w-3 h-3 stroke-[3]" />
                                        ) : (
                                            <AlertCircle className="w-3 h-3" />
                                        )}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                                            {item.shortLabel}
                                        </div>
                                        <div
                                            className={`text-[10px] font-semibold ${isUploaded
                                                    ? 'text-emerald-700 dark:text-emerald-400'
                                                    : 'text-amber-700 dark:text-amber-400'
                                                }`}
                                        >
                                            {isUploaded ? 'Sudah Diunggah' : 'Belum Diunggah'}
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
                    <div className="lg:col-span-5 min-w-0">
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                            Jenis Dokumen Persyaratan *
                        </label>
                        <div className="relative">
                            <select
                                value={jenisDokumen}
                                onChange={(e) => handleSelectJenisDokumen(e.target.value)}
                                className="w-full px-3.5 sm:px-4 py-3 sm:py-2.5 pr-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-900 dark:text-white appearance-none truncate focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                            >
                                {REQUIRED_DOKUMEN_TYPES.map((item) => {
                                    const done = uploadedDocKeys.has(item.key);
                                    return (
                                        <option key={item.key} value={item.key}>
                                            {done ? `✓ ${item.label}` : item.label}
                                        </option>
                                    );
                                })}
                            </select>
                            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                    </div>

                    <div className="lg:col-span-7 min-w-0">
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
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
                                <span>Ambil Foto</span>
                            </button>

                            {/* Tombol Upload File Biasa */}
                            <button
                                type="button"
                                disabled={compressing || scanningOcr}
                                onClick={() => fileInputRef.current?.click()}
                                className="w-full px-4 py-3 sm:py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-sm sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60 sm:order-1"
                            >
                                <FolderOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                <span>Upload File</span>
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

                                {jenisDokumen !== 'PAS_FOTO' && (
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
                                                <Sparkles className="w-4 h-4 text-white shrink-0" />
                                                <span>{ocrScanned ? 'Pindai Ulang' : 'Jalankan Ekstraksi'}</span>
                                            </>
                                        )}
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* FULL STRUCTURED OCR RESULT / VERIFICATION */}
                        {ocrScanned && (
                            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-4 animate-in fade-in duration-200">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                    <div className="min-w-0">
                                        <div className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                                            <span>
                                                {jenisDokumen === 'PAS_FOTO' ? 'Informasi Pas Foto Resmi' : `Data Hasil Ekstraksi (${REQUIRED_DOKUMEN_TYPES.find(d => d.key === jenisDokumen)?.shortLabel})`}
                                            </span>
                                        </div>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                                            {jenisDokumen === 'PAS_FOTO'
                                                ? 'Pas foto formal akan digunakan untuk kartu ujian dan buku induk pendaftaran.'
                                                : 'Seluruh kolom form otomatis terisi dari hasil OCR. Anda dapat mengoreksi sebelum menyimpan.'}
                                        </p>
                                    </div>
                                </div>

                                {jenisDokumen === 'PAS_FOTO' ? (
                                    <div className="p-4 sm:p-5 rounded-xl bg-blue-50/70 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/80 text-xs text-blue-900 dark:text-blue-300 space-y-2">
                                        <div className="flex items-center gap-2 font-bold text-sm">
                                            <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                                            <span>Pas Foto Resmi Calon Siswa (Tanpa OCR)</span>
                                        </div>
                                        <p className="leading-relaxed">
                                            Berkas <strong>Pas Foto 3x4</strong> tidak memerlukan pemindaian teks OCR. Pastikan foto formal berbusana seragam sekolah asal atau pakaian rapi berlatar belakang polos. Silakan periksa hasil pratinjau lalu klik <strong>&quot;Simpan&quot;</strong> di bawah.
                                        </p>
                                    </div>
                                ) : (
                                    /* STRUCTURED IDENTITY FIELDS GRID PER DOCUMENT TYPE */
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-3.5 sm:p-5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
                                        {/* Dynamic Form Render depending on Document Type */}
                                        {jenisDokumen === 'KIA_KARTU_PELAJAR' && (
                                            <>
                                                {/* Kartu Pelajar: Nama, Tempat Tgl Lahir, Jenis Kelamin, Alamat, NIS/NISN */}
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Nama Lengkap (Kartu Pelajar) *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.nama || ''}
                                                        onChange={(e) => handleParsedFieldChange('nama', e.target.value)}
                                                        placeholder="Nama pada kartu"
                                                        className={getFieldClass(!parsedFields.nama?.trim(), 'font-medium')}
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Tempat, Tanggal Lahir *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.tempat_tanggal_lahir || ''}
                                                        onChange={(e) => handleParsedFieldChange('tempat_tanggal_lahir', e.target.value)}
                                                        placeholder="Tempat, DD-MM-YYYY"
                                                        className={getFieldClass(!parsedFields.tempat_tanggal_lahir?.trim())}
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Jenis Kelamin *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.jenis_kelamin || ''}
                                                        onChange={(e) => handleParsedFieldChange('jenis_kelamin', e.target.value)}
                                                        placeholder="Laki-laki / Perempuan"
                                                        className={getFieldClass(!parsedFields.jenis_kelamin?.trim())}
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        NIS / NISN *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.nis_nisn || ''}
                                                        onChange={(e) => handleParsedFieldChange('nis_nisn', e.target.value)}
                                                        placeholder="Nomor NIS atau NISN"
                                                        className={getFieldClass(!parsedFields.nis_nisn?.trim(), 'font-mono')}
                                                    />
                                                </div>
                                                <div className="sm:col-span-2 min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Alamat Tempat Tinggal *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.alamat || ''}
                                                        onChange={(e) => handleParsedFieldChange('alamat', e.target.value)}
                                                        placeholder="Alamat lengkap"
                                                        className={getFieldClass(!parsedFields.alamat?.trim())}
                                                    />
                                                </div>
                                            </>
                                        )}

                                        {jenisDokumen === 'SKL_IJAZAH' && (
                                            <>
                                                {/* SKL / Ijazah: NIN, Nama Satuan Pendidikan, NPSN, Nama Lengkap, Tgl Lahir, NISN, Kelulusan, Tgl Penerbitan */}
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Nomor Ijazah Nasional (NIN) *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.nomor_ijazah_nasional || ''}
                                                        onChange={(e) => handleParsedFieldChange('nomor_ijazah_nasional', e.target.value)}
                                                        placeholder="DN-XX/XX/XXXXXXX"
                                                        className={getFieldClass(!parsedFields.nomor_ijazah_nasional?.trim(), 'font-mono')}
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Nama Satuan Pendidikan *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.nama_satuan_pendidikan || ''}
                                                        onChange={(e) => handleParsedFieldChange('nama_satuan_pendidikan', e.target.value)}
                                                        placeholder="SMP / MTs asal"
                                                        className={getFieldClass(!parsedFields.nama_satuan_pendidikan?.trim())}
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        NPSN Sekolah *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.npsn || ''}
                                                        onChange={(e) => handleParsedFieldChange('npsn', e.target.value)}
                                                        placeholder="8 Digit NPSN"
                                                        className={getFieldClass(!parsedFields.npsn?.trim(), 'font-mono')}
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Nama Lengkap Siswa *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.nama_lengkap || ''}
                                                        onChange={(e) => handleParsedFieldChange('nama_lengkap', e.target.value)}
                                                        placeholder="Nama lengkap di Ijazah/SKL"
                                                        className={getFieldClass(!parsedFields.nama_lengkap?.trim(), 'font-medium')}
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Tempat &amp; Tanggal Lahir *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.tempat_tanggal_lahir || ''}
                                                        onChange={(e) => handleParsedFieldChange('tempat_tanggal_lahir', e.target.value)}
                                                        placeholder="Tempat, Tgl Lahir"
                                                        className={getFieldClass(!parsedFields.tempat_tanggal_lahir?.trim())}
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        NISN *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.nisn || ''}
                                                        onChange={(e) => handleParsedFieldChange('nisn', e.target.value)}
                                                        placeholder="10 Digit NISN"
                                                        className={getFieldClass(!parsedFields.nisn?.trim(), 'font-mono')}
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Pernyataan Kelulusan *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.pernyataan_kelulusan || 'LULUS'}
                                                        onChange={(e) => handleParsedFieldChange('pernyataan_kelulusan', e.target.value)}
                                                        placeholder="LULUS / LULUS UJIAN"
                                                        className={getFieldClass(!parsedFields.pernyataan_kelulusan?.trim())}
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Tempat &amp; Tgl Penerbitan *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.tempat_tanggal_penerbitan || ''}
                                                        onChange={(e) => handleParsedFieldChange('tempat_tanggal_penerbitan', e.target.value)}
                                                        placeholder="Kota, Tanggal Terbit"
                                                        className={getFieldClass(!parsedFields.tempat_tanggal_penerbitan?.trim())}
                                                    />
                                                </div>
                                            </>
                                        )}

                                        {jenisDokumen === 'AKTA' && (
                                            <>
                                                {/* Akta: Nama Lengkap, Tgl Lahir, Jenis Kelamin, Kewarganegaraan, NIK, Nama Ortu */}
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Nama Lengkap Anak *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.nama_lengkap || ''}
                                                        onChange={(e) => handleParsedFieldChange('nama_lengkap', e.target.value)}
                                                        placeholder="Nama di Akta Kelahiran"
                                                        className={getFieldClass(!parsedFields.nama_lengkap?.trim(), 'font-medium')}
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Tempat &amp; Tanggal Lahir *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.tempat_tanggal_lahir || ''}
                                                        onChange={(e) => handleParsedFieldChange('tempat_tanggal_lahir', e.target.value)}
                                                        placeholder="Tempat, DD-MM-YYYY"
                                                        className={getFieldClass(!parsedFields.tempat_tanggal_lahir?.trim())}
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Jenis Kelamin *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.jenis_kelamin || ''}
                                                        onChange={(e) => handleParsedFieldChange('jenis_kelamin', e.target.value)}
                                                        placeholder="Laki-laki / Perempuan"
                                                        className={getFieldClass(!parsedFields.jenis_kelamin?.trim())}
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Status Kewarganegaraan *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.status_kewarganegaraan || 'WNI'}
                                                        onChange={(e) => handleParsedFieldChange('status_kewarganegaraan', e.target.value)}
                                                        placeholder="WNI / WNA"
                                                        className={getFieldClass(!parsedFields.status_kewarganegaraan?.trim())}
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        NIK Anak (16 Digit) *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        maxLength={16}
                                                        value={parsedFields.nik || confirmedNik || ''}
                                                        onChange={(e) => {
                                                            handleParsedFieldChange('nik', e.target.value);
                                                            setConfirmedNik(e.target.value);
                                                        }}
                                                        placeholder="16 Digit NIK Anak"
                                                        className={getFieldClass((parsedFields.nik || confirmedNik || '').trim().length !== 16, 'font-mono font-bold')}
                                                    />
                                                </div>
                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Nama Orang Tua (Ayah / Ibu) *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.nama_orang_tua || ''}
                                                        onChange={(e) => handleParsedFieldChange('nama_orang_tua', e.target.value)}
                                                        placeholder="Nama Ayah / Ibu Kandung"
                                                        className={getFieldClass(!parsedFields.nama_orang_tua?.trim())}
                                                    />
                                                </div>
                                            </>
                                        )}

                                        {jenisDokumen === 'KK' && (
                                            <>
                                                {/* KK: NIK, Nama, Tempat Tgl Lahir, Jenis Kelamin, Alamat, RT/RW, Kel, Kec, Agama, Pekerjaan, No KK */}
                                                <div className="sm:col-span-2 lg:col-span-1 min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        NIK (16 Digit) *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        maxLength={16}
                                                        value={confirmedNik}
                                                        onChange={(e) => handleParsedFieldChange('nik', e.target.value)}
                                                        placeholder="16 Digit NIK"
                                                        className={getFieldClass(confirmedNik.trim().length !== 16, 'font-mono font-bold')}
                                                    />
                                                    <div className="text-[10px] text-slate-500 mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                                        <span>Akun: {studentNik || '-'}</span>
                                                        {confirmedNik && confirmedNik === studentNik ? (
                                                            <span className="text-emerald-600 font-bold inline-flex items-center gap-0.5">
                                                                <Check className="w-3 h-3" /> Cocok
                                                            </span>
                                                        ) : (
                                                            <span className="text-amber-600 font-semibold">(Wajib 16 digit)</span>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Nama Lengkap *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.nama || ''}
                                                        onChange={(e) => handleParsedFieldChange('nama', e.target.value)}
                                                        placeholder="Nama lengkap di berkas"
                                                        className={getFieldClass(!parsedFields.nama?.trim(), 'font-medium')}
                                                    />
                                                </div>

                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Tempat / Tgl Lahir *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.tempat_tanggal_lahir || ''}
                                                        onChange={(e) => handleParsedFieldChange('tempat_tanggal_lahir', e.target.value)}
                                                        placeholder="Contoh: Lampung, 15-05-2010"
                                                        className={getFieldClass(!parsedFields.tempat_tanggal_lahir?.trim())}
                                                    />
                                                </div>

                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Jenis Kelamin *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.jenis_kelamin || ''}
                                                        onChange={(e) => handleParsedFieldChange('jenis_kelamin', e.target.value)}
                                                        placeholder="Laki-laki / Perempuan"
                                                        className={getFieldClass(!parsedFields.jenis_kelamin?.trim())}
                                                    />
                                                </div>

                                                <div className="sm:col-span-2 min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Alamat Tempat Tinggal *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.alamat || ''}
                                                        onChange={(e) => handleParsedFieldChange('alamat', e.target.value)}
                                                        placeholder="Jalan/Dusun"
                                                        className={getFieldClass(!parsedFields.alamat?.trim())}
                                                    />
                                                </div>

                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        RT / RW *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.rt_rw || ''}
                                                        onChange={(e) => handleParsedFieldChange('rt_rw', e.target.value)}
                                                        placeholder="001/002"
                                                        className={getFieldClass(!parsedFields.rt_rw?.trim())}
                                                    />
                                                </div>

                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Kelurahan / Desa *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.kel_desa || ''}
                                                        onChange={(e) => handleParsedFieldChange('kel_desa', e.target.value)}
                                                        placeholder="Nama Desa"
                                                        className={getFieldClass(!parsedFields.kel_desa?.trim())}
                                                    />
                                                </div>

                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Kecamatan *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.kecamatan || ''}
                                                        onChange={(e) => handleParsedFieldChange('kecamatan', e.target.value)}
                                                        placeholder="Nama Kecamatan"
                                                        className={getFieldClass(!parsedFields.kecamatan?.trim())}
                                                    />
                                                </div>

                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Agama *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.agama || ''}
                                                        onChange={(e) => handleParsedFieldChange('agama', e.target.value)}
                                                        placeholder="Islam / Kristen / dll"
                                                        className={getFieldClass(!parsedFields.agama?.trim())}
                                                    />
                                                </div>

                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        Pekerjaan / Status *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.pekerjaan || ''}
                                                        onChange={(e) => handleParsedFieldChange('pekerjaan', e.target.value)}
                                                        placeholder="Pelajar / Mahasiswa"
                                                        className={getFieldClass(!parsedFields.pekerjaan?.trim())}
                                                    />
                                                </div>

                                                <div className="min-w-0">
                                                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1">
                                                        No. Kartu Keluarga (KK) *
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={parsedFields.no_kk || ''}
                                                        onChange={(e) => handleParsedFieldChange('no_kk', e.target.value)}
                                                        placeholder="16 Digit No KK"
                                                        className={getFieldClass(!parsedFields.no_kk?.trim(), 'font-mono')}
                                                    />
                                                </div>
                                            </>
                                        )}
                                    </div>
                                )}

                                {/* Raw OCR Text in Collapsible Details (Except for Pas Foto) */}
                                {jenisDokumen !== 'PAS_FOTO' && (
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
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* TOMBOL KIRIM FORMULIR (Selalu tersedia agar validasi modal berjalan bila ada kolom belum diisi) */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Pastikan foto dokumen dan seluruh kolom identitas bertanda (*) sudah terisi sebelum mengirim.
                    </p>
                    <button
                        type="button"
                        onClick={handleSubmitDokumen}
                        disabled={submitting || compressing || scanningOcr}
                        className="w-full sm:w-auto px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shrink-0"
                    >
                        {submitting ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin text-white" />
                                <span>Menyimpan Dokumen &amp; Data Ekstraksi...</span>
                            </>
                        ) : (
                            <>
                                <CheckCircle2 className="w-4 h-4 text-white" />
                                <span>Simpan</span>
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* TABEL / KARTU DOKUMEN YANG TELAH DIUNGGAH */}
            <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 lg:p-8 shadow-xs">
                <div className="flex items-start sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800 mb-5">
                    <div className="min-w-0">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">Daftar Dokumen yang Telah Diunggah</h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">Berkas yang diunggah akan diverifikasi secara teliti oleh panitia SPMB</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => void fetchData()}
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

                    const getOcrSummary = (jenis: string, raw?: string, extractedData?: Record<string, string | undefined>) => {
                        if (jenis === 'PAS_FOTO') {
                            return 'Foto Formal Siswa (Tanpa OCR)';
                        }
                        if (!raw && !extractedData) return '-';
                        try {
                            const parsedObj = raw ? JSON.parse(raw) : {};
                            const extracted = extractedData || parsedObj?.extractedData || parsedObj?.parsed || parsedObj?.parsedData || {};
                            const parts: string[] = [];

                            if (jenis === 'KIA_KARTU_PELAJAR' || jenis === 'KARTU_PELAJAR') {
                                if (extracted.nama) parts.push(extracted.nama);
                                if (extracted.nis_nisn) parts.push(`NIS/NISN: ${extracted.nis_nisn}`);
                            } else if (jenis === 'SKL_IJAZAH') {
                                if (extracted.nama_lengkap || extracted.nama) parts.push(extracted.nama_lengkap || extracted.nama);
                                if (extracted.nomor_ijazah_nasional) parts.push(`NIN: ${extracted.nomor_ijazah_nasional}`);
                            } else if (jenis === 'AKTA' || jenis === 'AKTA_KELAHIRAN') {
                                if (extracted.nama_lengkap || extracted.nama) parts.push(extracted.nama_lengkap || extracted.nama);
                                if (extracted.nik) parts.push(`NIK: ${extracted.nik}`);
                            } else {
                                if (parsedObj?.detectedNik || extracted.nik) parts.push(`NIK: ${parsedObj?.detectedNik || extracted.nik}`);
                                if (extracted.nama) parts.push(extracted.nama);
                            }

                            if (parts.length > 0) return parts.join(' • ');
                            if (parsedObj?.text) return `${parsedObj.text.slice(0, 48)}...`;
                            return 'Data Terverifikasi';
                        } catch {
                            return raw ? `${raw.slice(0, 48)}...` : 'Data Terverifikasi';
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
                        ocrSummary: getOcrSummary(doc.jenisDokumen, doc.hasiltEkstraksi, doc.extractedData),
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
                                        <tr className="border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-400 dark:text-slate-500">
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

            {/* LANJUT TAHAP STATUS VERIFIKASI (TERKUNCI HINGGA SEMUA 5 BERKAS DROPDOWN DIUNGGAH) */}
            <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        {hasAllDropdownDocs ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                            <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                        )}
                        <span>
                            {hasAllDropdownDocs
                                ? 'Seluruh 5 Berkas Wajib Sudah Lengkap!'
                                : `Lengkapi Semua Berkas Dropdown (${uploadedDropdownCount}/${REQUIRED_DOKUMEN_TYPES.length})`}
                        </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {hasAllDropdownDocs
                            ? 'Tahap Unggah Berkas selesai. Silakan lanjutkan ke halaman Status Verifikasi untuk memantau pemeriksaan panitia.'
                            : `Masih kurang: ${missingDropdownDocs.map((d) => d.shortLabel).join(', ')}.`}
                    </p>
                </div>

                {hasAllDropdownDocs ? (
                    <Link
                        href="/dashboard/status"
                        className="w-full sm:w-auto px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition shadow-md shrink-0"
                    >
                        <span>Lanjut ke Status Verifikasi</span>
                        <ArrowRight className="w-4 h-4" />
                    </Link>
                ) : (
                    <button
                        type="button"
                        onClick={() =>
                            setInfoModal({
                                mode: 'DROPDOWN_INCOMPLETE',
                                title: 'Berkas Wajib di Lengkapi',
                                subtitle: `Anda baru mengunggah ${uploadedDropdownCount} dari ${REQUIRED_DOKUMEN_TYPES.length} jenis berkas wajib yang tersedia pada dropdown. Lengkapi berkas berikut sebelum lanjut:`,
                                items: missingDropdownDocs.map((d) => d.label),
                                nextMissingKey: missingDropdownDocs[0]?.key,
                                nextMissingLabel: missingDropdownDocs[0]?.shortLabel,
                            })
                        }
                        className="w-full sm:w-auto px-5 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition cursor-pointer shrink-0"
                    >
                        <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <span>Lanjut ke Status Verifikasi</span>
                    </button>
                )}
            </div>

            {/* MODAL INFORMASI KELENGKAPAN FORM & BERKAS DROPDOWN */}
            {infoModal && (
                <div
                    onClick={() => setInfoModal(null)}
                    className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white dark:bg-slate-950 rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4 max-h-[90dvh] overflow-y-auto"
                    >
                        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                                    <AlertCircle className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                                        {infoModal.title}
                                    </h3>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                        Informasi Persyaratan Pengiriman Berkas
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setInfoModal(null)}
                                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-900 cursor-pointer"
                                aria-label="Tutup Modal"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                            {infoModal.subtitle}
                        </p>

                        <ul className="space-y-2 p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/70 text-xs text-rose-900 dark:text-rose-200">
                            {infoModal.items.map((item, idx) => (
                                <li key={idx} className="flex items-start gap-2">
                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-600 dark:bg-rose-400 mt-1.5 shrink-0" />
                                    <span className="font-semibold leading-relaxed">{item}</span>
                                </li>
                            ))}
                        </ul>

                        {!hasAllDropdownDocs && infoModal.mode === 'FORM_INCOMPLETE' && (
                            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                                <strong>Catatan Wajib:</strong> Seluruh {REQUIRED_DOKUMEN_TYPES.length} jenis dokumen pada dropdown wajib diunggah satu per satu (progres saat ini: {uploadedDropdownCount}/{REQUIRED_DOKUMEN_TYPES.length}).
                            </div>
                        )}

                        <div className="pt-2 flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5">

                            {infoModal.mode === 'FORM_INCOMPLETE' && file && !ocrScanned && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setInfoModal(null);
                                        void handleRunOcr();
                                    }}
                                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer inline-flex items-center justify-center gap-1.5"
                                >
                                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                                    <span>Jalankan Ekstraksi OCR</span>
                                </button>
                            )}

                            {infoModal.mode === 'DROPDOWN_INCOMPLETE' && infoModal.nextMissingKey && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setJenisDokumen(infoModal.nextMissingKey!);
                                        setInfoModal(null);
                                        window.scrollTo({ top: 0, behavior: 'smooth' });
                                    }}
                                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition cursor-pointer inline-flex items-center justify-center gap-1.5"
                                >
                                    <span>Selesai</span>
                                    <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}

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
