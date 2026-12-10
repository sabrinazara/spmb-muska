'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import {
    CheckCircle2,
    AlertCircle,
    ChevronDown,
    Check,
    Save,
    ArrowRight,
    ArrowLeft,
    Sparkles,
    User,
    Activity,
    Users,
    Award,
    BookOpen,
    X,
    Lock,
} from 'lucide-react';
import { API_ENDPOINTS } from '@/lib/api';
import {
    getBiodataStepMissingFields,
    isBiodataStepComplete,
    isBiodataStepUnlocked,
    getFirstIncompleteBiodataStep,
    isAllBiodataStepsComplete,
} from '@/lib/registration-steps';

const GisMapPicker = dynamic(() => import('@/components/GisMapPicker'), {
    ssr: false,
    loading: () => (
        <div className="w-full h-64 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse p-4 flex flex-col justify-between">
            <div className="flex items-center justify-between">
                <div className="h-4 w-36 rounded-md bg-slate-200 dark:bg-slate-800" />
                <div className="h-6 w-24 rounded-lg bg-slate-200 dark:bg-slate-800" />
            </div>
            <div className="flex-1 my-3 rounded-xl bg-slate-200/70 dark:bg-slate-800/70" />
            <div className="h-3 w-48 rounded bg-slate-200 dark:bg-slate-800" />
        </div>
    ),
});

export default function LengkapiDataPage() {
    const router = useRouter();
    const [currentStep, setCurrentStep] = useState(1);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const [formData, setFormData] = useState({
        // 1. Data Diri
        namaLengkap: '',
        jenisKelamin: 'Laki-laki',
        agama: 'Islam',
        tempatLahir: '',
        tanggalLahir: '',
        alamat: '',
        noHpWa: '',
        sekolahAsal: '',
        nisn: '',
        nik: '',
        latitude: null as number | null,
        longitude: null as number | null,

        // 2. Data Fisik
        beratBadan: '',
        tinggiBadan: '',

        // 3. Data Orang Tua & Wali
        namaAyah: '',
        pekerjaanAyah: '',
        namaIbu: '',
        namaIbuKandung: '',
        pekerjaanIbu: '',
        alamatOrtu: '',
        noHpOrtu: '',
        namaWali: '',
        alamatWali: '',
        noHpWali: '',

        // 4. Pilihan Jurusan
        jurusan: 'Teknik Jaringan Komputer dan Telekomunikasi',

        // 4. Ukuran Baju
        ukuranBaju: '',
        ukuranBajuLainnya: '',

        // 5. Intra & Ekstrakurikuler
        intrakurikuler: '',
        ekstrakurikuler: [] as string[],
    });

    const JURUSAN_OPTIONS = [
        'Teknik Jaringan Komputer dan Telekomunikasi',
        'Teknik Otomotif (Teknik Sepeda Motor)',
        'Desain Komunikasi Visual',
        'Bisnis Digital dan Kreatif',
        'Kulineri (Tata Boga)',
        'Kecantikan dan Tata Rias',
        'Teknik Pemesinan (CNC)',
        'Teknik Pengelasan (Welding)',
    ];

    const UKURAN_BAJU_OPTIONS = [
        'S (30-40 kg)',
        'M (40-45 kg)',
        'L (45-50 kg)',
        'XL (50-55 kg)',
        'XXL (55-60 kg)',
        'XXXL (60-65 kg)',
        '4XL (65-70 kg)',
        'Lainnya',
    ];

    const INTRAKURIKULER_OPTIONS = [
        'IPM',
        'Hizbul Wathan',
        'Tapak Suci',
        'Pramuka',
    ];

    const EKSTRAKURIKULER_OPTIONS = [
        'Bola Voli',
        'Paskibra',
        'Beladiri',
        'Futsal',
        'Web programing',
        'Paduan suara',
        'Seni tari',
        'Muska band',
        'E-Sport',
        'Jurnalistik',
    ];

    const AGAMA_OPTIONS = [
        'Islam',
        'Kristen',
        'Katolik',
        'Hindu',
        'Budha',
        'Khonghucu',
    ];

    const STEPS = [
        { id: 1, title: 'Data Diri', desc: 'Identitas pribadi calon siswa', icon: User },
        { id: 2, title: 'Data Fisik', desc: 'Tinggi & berat badan', icon: Activity },
        { id: 3, title: 'Orang Tua & Wali', desc: 'Kontak keluarga & wali', icon: Users },
        { id: 4, title: 'Jurusan & Seragam', desc: 'Pilihan kejuruan & ukuran', icon: Award },
        { id: 5, title: 'Minat & Organisasi', desc: 'Intra & ekstrakurikuler', icon: BookOpen },
    ];

    useEffect(() => {
        const token = localStorage.getItem('access_token');
        if (!token) {
            router.push('/login');
            return;
        }

        fetch(API_ENDPOINTS.PENDAFTARAN.SAYA, {
            headers: { Authorization: `Bearer ${token}` },
        })
            .then((res) => res.json())
            .then((data) => {
                if (data && data.id) {
                    const matchedJurusan =
                        JURUSAN_OPTIONS.find((j) =>
                            data.jurusan && (j.toLowerCase().includes(data.jurusan.toLowerCase()) || data.jurusan.toLowerCase().includes(j.toLowerCase()))
                        ) || data.jurusan || JURUSAN_OPTIONS[0];

                    const hydrated = {
                        namaLengkap: data.namaLengkap || data.user?.nama || '',
                        jenisKelamin: data.jenisKelamin || 'Laki-laki',
                        agama: data.agama || 'Islam',
                        tempatLahir: data.tempatLahir || '',
                        tanggalLahir: data.tanggalLahir || '',
                        alamat: data.alamat || '',
                        noHpWa: data.noHpWa || '',
                        sekolahAsal: data.sekolahAsal || '',
                        nisn: data.nisn || '',
                        nik: data.nik || '',
                        latitude: data.latitude !== undefined && data.latitude !== null ? Number(data.latitude) : null,
                        longitude: data.longitude !== undefined && data.longitude !== null ? Number(data.longitude) : null,
                        beratBadan: data.beratBadan ? String(data.beratBadan) : '',
                        tinggiBadan: data.tinggiBadan ? String(data.tinggiBadan) : '',
                        namaAyah: data.namaAyah || '',
                        pekerjaanAyah: data.pekerjaanAyah || '',
                        namaIbu: data.namaIbu || data.namaIbuKandung || '',
                        namaIbuKandung: data.namaIbuKandung || data.namaIbu || '',
                        pekerjaanIbu: data.pekerjaanIbu || '',
                        alamatOrtu: data.alamatOrtu || '',
                        noHpOrtu: data.noHpOrtu || '',
                        namaWali: data.namaWali || '',
                        alamatWali: data.alamatWali || '',
                        noHpWali: data.noHpWali || '',
                        jurusan: matchedJurusan,
                        ukuranBaju: data.ukuranBaju || '',
                        ukuranBajuLainnya: data.ukuranBajuLainnya || '',
                        intrakurikuler: data.intrakurikuler || '',
                        ekstrakurikuler: Array.isArray(data.ekstrakurikuler) ? data.ekstrakurikuler : [],
                    };
                    setFormData(hydrated);
                    const firstIncomplete = getFirstIncompleteBiodataStep(hydrated);
                    setCurrentStep(firstIncomplete ?? 1);
                }
            })
            .catch((err) => console.error('Fetch error:', err))
            .finally(() => setLoading(false));
    }, [router]);

    const handleInputChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
    ) => {
        const { name, value } = e.target;
        setFormData((prev) => {
            const updated = { ...prev, [name]: value };
            if (name === 'namaIbu') {
                updated.namaIbuKandung = value;
            }
            if (name === 'namaIbuKandung') {
                updated.namaIbu = value;
            }
            return updated;
        });
    };

    const handleCheckboxChange = (option: string) => {
        setFormData((prev) => {
            const exists = prev.ekstrakurikuler.includes(option);
            return {
                ...prev,
                ekstrakurikuler: exists
                    ? prev.ekstrakurikuler.filter((item) => item !== option)
                    : [...prev.ekstrakurikuler, option],
            };
        });
    };

    const calculateBMI = () => {
        const bb = parseFloat(formData.beratBadan);
        const tb = parseFloat(formData.tinggiBadan) / 100;
        if (!bb || !tb || tb <= 0) return null;
        const bmi = bb / (tb * tb);
        let category = 'Normal';
        let color = 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
        if (bmi < 18.5) {
            category = 'Berat Badan Kurang';
            color = 'text-amber-700 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800';
        } else if (bmi >= 25 && bmi < 29.9) {
            category = 'Kelebihan Berat Badan';
            color = 'text-amber-700 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800';
        } else if (bmi >= 30) {
            category = 'Obesitas';
            color = 'text-rose-700 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800';
        }
        return { value: bmi.toFixed(1), category, color };
    };

    const handleSubmit = async (e?: React.FormEvent, isDraft: boolean = false) => {
        if (e) e.preventDefault();

        if (!isDraft && currentStep < 5) {
            if (isCurrentStepValid) {
                setCurrentStep((prev) => Math.min(5, prev + 1));
                setMessage(null);
                window.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
                setMessage({
                    type: 'error',
                    text: `Step ${currentStep} (${STEPS.find((s) => s.id === currentStep)?.title || ''}) belum lengkap. Lengkapi: ${missingCurrentStep.join(', ')}.`,
                });
            }
            return;
        }

        if (!isDraft) {
            const firstIncomplete = getFirstIncompleteBiodataStep(formData);
            if (firstIncomplete !== null) {
                const missing = getBiodataStepMissingFields(firstIncomplete, formData);
                setCurrentStep(firstIncomplete);
                setMessage({
                    type: 'error',
                    text: `Step ${firstIncomplete} (${STEPS.find((s) => s.id === firstIncomplete)?.title || ''}) belum lengkap. Lengkapi: ${missing.join(', ')}.`,
                });
                window.scrollTo({ top: 0, behavior: 'smooth' });
                return;
            }
        }

        setSaving(true);
        setMessage(null);

        const token = localStorage.getItem('access_token');
        if (!token) {
            router.push('/login');
            return;
        }

        try {
            const res = await fetch(API_ENDPOINTS.PENDAFTARAN.LENGKAPI_DATA, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    ...formData,
                    latitude: formData.latitude !== null ? Number(formData.latitude) : null,
                    longitude: formData.longitude !== null ? Number(formData.longitude) : null,
                    namaIbu: formData.namaIbuKandung || formData.namaIbu,
                    namaIbuKandung: formData.namaIbuKandung || formData.namaIbu,
                    beratBadan: formData.beratBadan ? parseFloat(formData.beratBadan) : undefined,
                    tinggiBadan: formData.tinggiBadan ? parseFloat(formData.tinggiBadan) : undefined,
                }),
            });

            const result = await res.json();

            if (res.ok) {
                const allComplete = isAllBiodataStepsComplete(formData);
                window.dispatchEvent(new Event('pendaftaran-updated'));
                setMessage({
                    type: 'success',
                    text: allComplete
                        ? 'Formulir biodata lengkap (Step 1-5) berhasil disimpan! Tahap Unggah Berkas di Dashboard kini sudah terbuka.'
                        : 'Draft sementara berhasil disimpan. Lengkapi seluruh 5 step formulir secara berurutan agar tahap Unggah Berkas terbuka.',
                });
                window.scrollTo({ top: 0, behavior: 'smooth' });
            } else {
                setMessage({
                    type: 'error',
                    text: result.message || 'Gagal menyimpan kelengkapan formulir pendaftaran.',
                });
            }
        } catch {
            setMessage({
                type: 'error',
                text: 'Terjadi kegagalan jaringan saat mengirim data ke server backend.',
            });
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="space-y-6 font-sans antialiased pb-12 animate-pulse">
                {/* Skeleton Banner */}
                <div className="rounded-3xl bg-slate-200 dark:bg-slate-800/90 p-6 sm:p-8 space-y-3">
                    <div className="h-7 sm:h-8 w-3/4 max-w-md rounded-xl bg-slate-300 dark:bg-slate-700" />
                    <div className="h-4 w-full max-w-xl rounded-lg bg-slate-300/80 dark:bg-slate-700/80" />
                    <div className="h-4 w-2/3 max-w-md rounded-lg bg-slate-300/80 dark:bg-slate-700/80" />
                </div>

                {/* Skeleton 5-Step Stepper */}
                <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 sm:p-4">
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {Array.from({ length: 5 }).map((_, idx) => (
                            <div
                                key={idx}
                                className="p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 space-y-2"
                            >
                                <div className="flex items-center justify-between">
                                    <div className="h-4 w-12 rounded bg-slate-200 dark:bg-slate-800" />
                                    <div className="h-4 w-4 rounded bg-slate-200 dark:bg-slate-800" />
                                </div>
                                <div className="h-3.5 w-20 rounded bg-slate-200 dark:bg-slate-800" />
                                <div className="h-2.5 w-24 rounded bg-slate-200/80 dark:bg-slate-800/80" />
                            </div>
                        ))}
                    </div>
                </div>

                {/* Skeleton Form Card */}
                <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6">
                    <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                        <div className="w-9 h-9 rounded-xl bg-slate-200 dark:bg-slate-800 shrink-0" />
                        <div className="space-y-2 flex-1">
                            <div className="h-5 w-52 rounded-lg bg-slate-200 dark:bg-slate-800" />
                            <div className="h-3 w-72 max-w-full rounded bg-slate-200/80 dark:bg-slate-800/80" />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                        <div className="sm:col-span-2 space-y-2">
                            <div className="h-3 w-40 rounded bg-slate-200 dark:bg-slate-800" />
                            <div className="h-11 w-full rounded-xl bg-slate-100 dark:bg-slate-900" />
                        </div>
                        {Array.from({ length: 6 }).map((_, idx) => (
                            <div key={idx} className="space-y-2">
                                <div className="h-3 w-32 rounded bg-slate-200 dark:bg-slate-800" />
                                <div className="h-11 w-full rounded-xl bg-slate-100 dark:bg-slate-900" />
                            </div>
                        ))}
                        <div className="sm:col-span-2 space-y-2">
                            <div className="h-3 w-44 rounded bg-slate-200 dark:bg-slate-800" />
                            <div className="h-24 w-full rounded-xl bg-slate-100 dark:bg-slate-900" />
                        </div>
                        <div className="sm:col-span-2 h-52 w-full rounded-2xl bg-slate-100 dark:bg-slate-900" />
                    </div>

                    <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                        <div className="h-10 w-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
                        <div className="h-10 w-40 rounded-xl bg-slate-200 dark:bg-slate-800" />
                    </div>
                </div>
            </div>
        );
    }

    const bmiInfo = calculateBMI();
    const missingCurrentStep = getBiodataStepMissingFields(currentStep, formData);
    const isCurrentStepValid = missingCurrentStep.length === 0;
    const isAllStepsValid = isAllBiodataStepsComplete(formData);

    return (
        <div className="space-y-6 font-sans antialiased pb-12">
            {/* PAGE TITLE & PROGRESS BANNER */}
            <div className="bg-emerald-700 dark:bg-emerald-800 border border-emerald-600/30 dark:border-emerald-700/50 text-white rounded-3xl p-6 sm:p-8 shadow-md relative overflow-hidden transition-colors duration-200">
                <div className="relative z-10 max-w-2xl">
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-white leading-tight">
                        Formulir Kelengkapan Data Diri Calon Siswa
                    </h1>
                    <p className="text-xs sm:text-sm text-emerald-100/90 mt-2 leading-relaxed">
                        Lengkapi 5 tahapan biodata berikut secara akurat sesuai berkas Kartu Keluarga, KIA/KTP, dan Ijazah untuk verifikasi pendaftaran.
                    </p>
                </div>
            </div>

            {/* ALERT NOTIFICATION */}
            {message && (
                <div
                    className={`p-4 rounded-2xl text-xs sm:text-sm font-medium flex items-center justify-between border shadow-2xs animate-in fade-in duration-200 ${message.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                        : 'bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200 border-rose-200 dark:border-rose-800'
                        }`}
                >
                    <div className="flex items-center gap-2.5">
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${message.type === 'success' ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                            }`}>
                            {message.type === 'success' ? (
                                <Check className="w-3.5 h-3.5" />
                            ) : (
                                <AlertCircle className="w-3.5 h-3.5" />
                            )}
                        </span>
                        <span>{message.text}</span>
                    </div>
                    <button
                        onClick={() => setMessage(null)}
                        className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 ml-2 cursor-pointer"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* STEPPER NAVIGATION TABS */}
            <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 sm:p-4 shadow-xs">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {STEPS.map((step) => {
                        const isActive = currentStep === step.id;
                        const unlocked = isBiodataStepUnlocked(step.id, formData);
                        const isDone = unlocked && isBiodataStepComplete(step.id, formData) && !isActive;
                        const StepIcon = step.icon;

                        return (
                            <button
                                key={step.id}
                                type="button"
                                disabled={!unlocked}
                                aria-disabled={!unlocked}
                                title={
                                    !unlocked
                                        ? `Terkunci: Selesaikan Step ${step.id - 1} terlebih dahulu`
                                        : step.title
                                }
                                onClick={() => {
                                    if (!unlocked) return;
                                    setCurrentStep(step.id);
                                }}
                                className={`flex flex-col text-left p-3 rounded-xl transition-all relative ${
                                    !unlocked
                                        ? 'bg-slate-100/80 dark:bg-slate-900/40 text-slate-400 dark:text-slate-600 border border-slate-200/80 dark:border-slate-800/70 opacity-65 cursor-not-allowed'
                                        : isActive
                                            ? 'bg-emerald-600 text-white shadow-md cursor-pointer'
                                            : isDone
                                                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100/60 text-emerald-900 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 cursor-pointer'
                                                : 'bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800 cursor-pointer'
                                }`}
                            >
                                <div className="flex items-center justify-between w-full mb-1.5">
                                    <span className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                                        !unlocked
                                            ? 'bg-slate-200/90 dark:bg-slate-800 text-slate-500 dark:text-slate-500'
                                            : isActive
                                                ? 'bg-amber-400 text-slate-950'
                                                : isDone
                                                    ? 'bg-emerald-600 text-white'
                                                    : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                    }`}>
                                        {!unlocked ? (
                                            <>
                                                <Lock className="w-2.5 h-2.5" />
                                                <span>STEP {step.id}</span>
                                            </>
                                        ) : isDone ? (
                                            <>
                                                <Check className="w-3 h-3 stroke-[3]" />
                                                <span>SELESAI</span>
                                            </>
                                        ) : (
                                            `STEP ${step.id}`
                                        )}
                                    </span>
                                    {!unlocked ? (
                                        <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-600" />
                                    ) : (
                                        <StepIcon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                                    )}
                                </div>
                                <div className="text-xs font-bold truncate">{step.title}</div>
                                <div className={`text-[10px] truncate ${
                                    !unlocked
                                        ? 'text-slate-400 dark:text-slate-600'
                                        : isActive
                                            ? 'text-emerald-100'
                                            : 'text-slate-400 dark:text-slate-500'
                                }`}>
                                    {!unlocked ? `Selesaikan Step ${step.id - 1} dahulu` : step.desc}
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* MULTI-STEP FORM WRAPPER */}
            <form onSubmit={handleSubmit} className="space-y-6">
                {/* STEP 1: DATA DIRI */}
                {currentStep === 1 && (
                    <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xs animate-in fade-in duration-200">
                        <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800 mb-6">
                            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-extrabold flex items-center justify-center text-sm shadow-xs">
                                01
                            </div>
                            <div>
                                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                                    Data Diri Calon Peserta Didik
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Isi identitas pribadi sesuai dokumen Akta Kelahiran, KK, atau KTP/KIA
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                            <div className="sm:col-span-2">
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                    Nama Lengkap Calon Siswa *
                                </label>
                                <input
                                    type="text"
                                    name="namaLengkap"
                                    required
                                    value={formData.namaLengkap}
                                    onChange={handleInputChange}
                                    placeholder="Contoh: faiz nizar nuaim"
                                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                />
                            </div>

                            {/* MODERN DROPDOWN: Jenis Kelamin */}
                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                    Jenis Kelamin *
                                </label>
                                <div className="relative">
                                    <select
                                        name="jenisKelamin"
                                        value={formData.jenisKelamin}
                                        onChange={handleInputChange}
                                        className="w-full px-4 py-2.5 pr-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-900 dark:text-white appearance-none focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                    >
                                        <option value="Laki-laki">Laki-laki</option>
                                        <option value="Perempuan">Perempuan</option>
                                    </select>
                                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
                                </div>
                            </div>

                            {/* MODERN DROPDOWN: Agama */}
                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                    Agama *
                                </label>
                                <div className="relative">
                                    <select
                                        name="agama"
                                        value={formData.agama}
                                        onChange={handleInputChange}
                                        className="w-full px-4 py-2.5 pr-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-900 dark:text-white appearance-none focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                    >
                                        {AGAMA_OPTIONS.map((item) => (
                                            <option key={item} value={item}>
                                                {item}
                                            </option>
                                        ))}
                                    </select>
                                    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3.5 top-3.5 pointer-events-none" />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                    Tempat Lahir *
                                </label>
                                <input
                                    type="text"
                                    name="tempatLahir"
                                    required
                                    value={formData.tempatLahir}
                                    onChange={handleInputChange}
                                    placeholder="Contoh: Sekampung / Lampung Timur"
                                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                    Tanggal Lahir *
                                </label>
                                <input
                                    type="date"
                                    name="tanggalLahir"
                                    required
                                    value={formData.tanggalLahir}
                                    onChange={handleInputChange}
                                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                    NISN (10 Digit) *
                                </label>
                                <input
                                    type="text"
                                    name="nisn"
                                    required
                                    maxLength={10}
                                    value={formData.nisn}
                                    onChange={handleInputChange}
                                    placeholder="Nomor Induk Siswa Nasional"
                                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                    NIK Siswa (16 Digit) *
                                </label>
                                <input
                                    type="text"
                                    name="nik"
                                    required
                                    maxLength={16}
                                    value={formData.nik}
                                    onChange={handleInputChange}
                                    placeholder="Sesuai Kartu Keluarga / KIA"
                                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                    Sekolah Asal (SMP / MTs) *
                                </label>
                                <input
                                    type="text"
                                    name="sekolahAsal"
                                    required
                                    value={formData.sekolahAsal}
                                    onChange={handleInputChange}
                                    placeholder="Contoh: SMP Muhammadiyah 1 Sekampung"
                                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                    No. Handphone / WhatsApp Siswa *
                                </label>
                                <input
                                    type="tel"
                                    name="noHpWa"
                                    required
                                    value={formData.noHpWa}
                                    onChange={handleInputChange}
                                    placeholder="Contoh: 081234567890"
                                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                />
                            </div>

                            <div className="sm:col-span-2">
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                    Alamat Lengkap Tempat Tinggal *
                                </label>
                                <textarea
                                    name="alamat"
                                    rows={2}
                                    required
                                    value={formData.alamat}
                                    onChange={handleInputChange}
                                    placeholder="Dusun/Jalan, RT/RW, Desa/Kelurahan, Kecamatan, Kabupaten"
                                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                />
                            </div>

                            {/* PETA ZONASI / GIS SEDERHANA */}
                            <div className="sm:col-span-2 pt-2">
                                <GisMapPicker
                                    latitude={formData.latitude}
                                    longitude={formData.longitude}
                                    onChange={({ latitude, longitude }) => {
                                        setFormData((prev) => ({
                                            ...prev,
                                            latitude,
                                            longitude,
                                        }));
                                    }}
                                />
                            </div>
                        </div>
                    </div>
                )}

                {/* STEP 2: DATA FISIK */}
                {currentStep === 2 && (
                    <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xs animate-in fade-in duration-200">
                        <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800 mb-6">
                            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-extrabold flex items-center justify-center text-sm shadow-xs">
                                02
                            </div>
                            <div>
                                <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                                    Data Fisik Calon Siswa
                                </h2>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                    Digunakan untuk pendataan kesehatan dan penyesuaian seragam praktik
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                    Berat Badan (kg) *
                                </label>
                                <div className="relative">
                                    <input
                                        type="number"
                                        name="beratBadan"
                                        required
                                        min={25}
                                        max={160}
                                        value={formData.beratBadan}
                                        onChange={handleInputChange}
                                        placeholder="Contoh: 48"
                                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 pr-12 transition"
                                    />
                                    <span className="absolute right-4 top-2.5 text-xs font-bold text-slate-400">
                                        KG
                                    </span>
                                </div>
                                <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 block">
                                    Rentang berat badan normal siswa SMP/SMK (30 - 75 kg)
                                </span>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                    Tinggi Badan (cm) *
                                </label>
                                <div className="relative">
                                    <input
                                        type="number"
                                        name="tinggiBadan"
                                        required
                                        min={110}
                                        max={215}
                                        value={formData.tinggiBadan}
                                        onChange={handleInputChange}
                                        placeholder="Contoh: 165"
                                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 pr-12 transition"
                                    />
                                    <span className="absolute right-4 top-2.5 text-xs font-bold text-slate-400">
                                        CM
                                    </span>
                                </div>
                                <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 block">
                                    Rentang tinggi badan (135 - 190 cm)
                                </span>
                            </div>

                            {/* BMI CALCULATOR WIDGET */}
                            {bmiInfo && (
                                <div className="sm:col-span-2 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between">
                                    <div>
                                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                                            Indeks Massa Tubuh (BMI)
                                        </span>
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className="text-lg font-extrabold text-slate-900 dark:text-white">
                                                {bmiInfo.value}
                                            </span>
                                            <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold border ${bmiInfo.color}`}>
                                                {bmiInfo.category}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="text-right text-xs text-slate-400 dark:text-slate-500 hidden sm:block">
                                        Kalkulasi otomatis sistem kesehatan sekolah
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* STEP 3: ORANG TUA & WALI */}
                {currentStep === 3 && (
                    <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xs animate-in fade-in duration-200 space-y-8">
                        <div>
                            <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800 mb-6">
                                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-extrabold flex items-center justify-center text-sm shadow-xs">
                                    03
                                </div>
                                <div>
                                    <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                                        Data Orang Tua Kandung & Wali
                                    </h2>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Informasi kontak dan pekerjaan orang tua/wali murid
                                    </p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                        Nama Ayah Kandung *
                                    </label>
                                    <input
                                        type="text"
                                        name="namaAyah"
                                        required
                                        value={formData.namaAyah}
                                        onChange={handleInputChange}
                                        placeholder="Nama lengkap ayah"
                                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                        Pekerjaan Ayah
                                    </label>
                                    <input
                                        type="text"
                                        name="pekerjaanAyah"
                                        value={formData.pekerjaanAyah}
                                        onChange={handleInputChange}
                                        placeholder="Petani / Wiraswasta / PNS / Buruh / dll"
                                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                        Nama Ibu Kandung *
                                    </label>
                                    <input
                                        type="text"
                                        name="namaIbuKandung"
                                        required
                                        value={formData.namaIbuKandung || formData.namaIbu}
                                        onChange={handleInputChange}
                                        placeholder="Nama lengkap ibu kandung"
                                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                        Pekerjaan Ibu
                                    </label>
                                    <input
                                        type="text"
                                        name="pekerjaanIbu"
                                        value={formData.pekerjaanIbu}
                                        onChange={handleInputChange}
                                        placeholder="Ibu Rumah Tangga / Guru / Pedagang / dll"
                                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                        Alamat Orang Tua
                                    </label>
                                    <input
                                        type="text"
                                        name="alamatOrtu"
                                        value={formData.alamatOrtu}
                                        onChange={handleInputChange}
                                        placeholder="Kosongkan jika sama dengan alamat siswa"
                                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                        No. Handphone / WhatsApp Orang Tua *
                                    </label>
                                    <input
                                        type="tel"
                                        name="noHpOrtu"
                                        required
                                        value={formData.noHpOrtu}
                                        onChange={handleInputChange}
                                        placeholder="Nomor HP aktif ayah/ibu"
                                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* DATA WALI */}
                        <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
                            <h3 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider mb-1">
                                Data Wali Murid (Opsional)
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                                Hanya diisi jika calon siswa tinggal bersama wali (bukan orang tua kandung)
                            </p>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                        Nama Wali
                                    </label>
                                    <input
                                        type="text"
                                        name="namaWali"
                                        value={formData.namaWali}
                                        onChange={handleInputChange}
                                        placeholder="Nama lengkap wali"
                                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                        Alamat Wali
                                    </label>
                                    <input
                                        type="text"
                                        name="alamatWali"
                                        value={formData.alamatWali}
                                        onChange={handleInputChange}
                                        placeholder="Alamat tempat tinggal wali"
                                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                        No. HP / WhatsApp Wali
                                    </label>
                                    <input
                                        type="tel"
                                        name="noHpWali"
                                        value={formData.noHpWali}
                                        onChange={handleInputChange}
                                        placeholder="08xxxxxxxxxx"
                                        className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* STEP 4: PILIHAN JURUSAN & UKURAN BAJU */}
                {currentStep === 4 && (
                    <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xs animate-in fade-in duration-200 space-y-8">
                        <div>
                            <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800 mb-6">
                                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-extrabold flex items-center justify-center text-sm shadow-xs">
                                    04
                                </div>
                                <div>
                                    <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                                        Pilihan Jurusan & Ukuran Seragam
                                    </h2>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Pilih 1 dari 8 Program Keahlian unggulan SMK Muhammadiyah Sekampung
                                    </p>
                                </div>
                            </div>

                            {/* MODERN RADIO CARDS: Jurusan */}
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-3">
                                Program Keahlian Pilihan (Wajib Pilih 1) *
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-8">
                                {JURUSAN_OPTIONS.map((item, idx) => {
                                    const isSelected = formData.jurusan === item;
                                    return (
                                        <label
                                            key={idx}
                                            onClick={() => setFormData(prev => ({ ...prev, jurusan: item }))}
                                            className={`flex items-start gap-3.5 p-4 rounded-xl border cursor-pointer transition-all ${isSelected
                                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-600 text-emerald-950 dark:text-emerald-100 ring-2 ring-emerald-500/20 shadow-xs'
                                                : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50 text-slate-800 dark:text-slate-200'
                                                }`}
                                        >
                                            <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 border ${isSelected ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                                                }`}>
                                                {isSelected && <span className="w-2 h-2 rounded-full bg-white"></span>}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="text-sm font-bold">{item}</div>
                                                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
                                                    <span>Standar kurikulum industri & sertifikasi kompetensi</span>
                                                </div>
                                            </div>
                                        </label>
                                    );
                                })}
                            </div>

                            {/* MODERN RADIO CARDS: Ukuran Baju */}
                            <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                    Pilihan Ukuran Baju Seragam Sekolah *
                                </label>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                                    Disesuaikan dengan berat badan Anda untuk kelayakan seragam praktik dan almamater
                                </p>

                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
                                    {UKURAN_BAJU_OPTIONS.map((size) => {
                                        const isSelected = formData.ukuranBaju === size;
                                        return (
                                            <label
                                                key={size}
                                                onClick={() => setFormData(prev => ({ ...prev, ukuranBaju: size }))}
                                                className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition ${isSelected
                                                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-950 dark:text-amber-200 font-bold ring-2 ring-amber-400/20'
                                                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50 text-slate-700 dark:text-slate-300 text-xs sm:text-sm'
                                                    }`}
                                            >
                                                <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 border ${isSelected ? 'border-amber-500 bg-amber-500 text-white' : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                                                    }`}>
                                                    {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-white"></span>}
                                                </div>
                                                <span className="text-xs sm:text-sm">{size}</span>
                                            </label>
                                        );
                                    })}
                                </div>

                                {formData.ukuranBaju === 'Lainnya' && (
                                    <div className="p-4 bg-amber-50/60 dark:bg-amber-950/30 rounded-xl border border-amber-300 dark:border-amber-700/80 animate-in fade-in duration-200">
                                        <label className="block text-xs font-bold text-amber-950 dark:text-amber-200 uppercase tracking-wider mb-1.5">
                                            Tuliskan Ukuran Seragam Khusus *
                                        </label>
                                        <input
                                            type="text"
                                            name="ukuranBajuLainnya"
                                            required
                                            value={formData.ukuranBajuLainnya}
                                            onChange={handleInputChange}
                                            placeholder="Contoh: 5XL / Lingkar Dada 125 cm"
                                            className="w-full px-4 py-2.5 rounded-xl border border-amber-300 dark:border-amber-600 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600"
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* STEP 5: INTRAKURIKULER & EKSTRAKURIKULER */}
                {currentStep === 5 && (
                    <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xs animate-in fade-in duration-200 space-y-8">
                        <div>
                            <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800 mb-6">
                                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-extrabold flex items-center justify-center text-sm shadow-xs">
                                    05
                                </div>
                                <div>
                                    <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                                        Minat Organisasi & Pengembangan Diri
                                    </h2>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Wadah pembinaan karakter dan bakat di SMK Muhammadiyah Sekampung
                                    </p>
                                </div>
                            </div>

                            {/* MODERN RADIO CARDS: INTRAKURIKULER */}
                            <div className="mb-8">
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                    Organisasi Intrakurikuler (Wajib Pilih 1) *
                                </label>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                                    Organisasi resmi kesiswaan Muhammadiyah dan kepanduan
                                </p>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                    {INTRAKURIKULER_OPTIONS.map((item) => {
                                        const isChecked = formData.intrakurikuler === item;
                                        return (
                                            <label
                                                key={item}
                                                onClick={() => setFormData(prev => ({ ...prev, intrakurikuler: item }))}
                                                className={`flex items-center gap-3.5 p-4 rounded-xl border cursor-pointer transition ${isChecked
                                                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-600 text-emerald-950 dark:text-emerald-100 font-bold shadow-xs'
                                                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50 text-slate-700 dark:text-slate-300'
                                                    }`}
                                            >
                                                <div className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${isChecked ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                                                    }`}>
                                                    {isChecked && <span className="w-2 h-2 rounded-full bg-white"></span>}
                                                </div>
                                                <span className="text-sm font-semibold">{item}</span>
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* MODERN CHECKLIST CARDS: EKSTRAKURIKULER */}
                            <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
                                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                                    Ekstrakurikuler Pilihan (Bisa Pilih Lebih Dari Satu)
                                </label>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                                    Pilih kegiatan seni, olahraga, dan teknologi yang diminati
                                </p>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                    {EKSTRAKURIKULER_OPTIONS.map((item) => {
                                        const isChecked = formData.ekstrakurikuler.includes(item);
                                        return (
                                            <label
                                                key={item}
                                                onClick={() => handleCheckboxChange(item)}
                                                className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer transition select-none ${isChecked
                                                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-500 text-amber-950 dark:text-amber-200 font-bold shadow-xs'
                                                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50 text-slate-700 dark:text-slate-300'
                                                    }`}
                                            >
                                                <div className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 border transition-colors ${isChecked ? 'border-amber-500 bg-amber-500 text-white' : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                                                    }`}>
                                                    {isChecked && <Check className="w-3 h-3 text-white stroke-[3]" />}
                                                </div>
                                                <span className="text-xs sm:text-sm">{item}</span>
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* BOTTOM NAVIGATION CONTROLS */}
                <div className="bg-white dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3 shadow-xs">
                    {!isCurrentStepValid ? (
                        <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 text-[11px] sm:text-xs text-amber-900 dark:text-amber-200 flex items-start sm:items-center gap-2">
                            <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
                            <span>
                                {currentStep < 5 ? 'Step selanjutnya masih terkunci. ' : 'Tombol selesai masih terkunci. '}
                                Lengkapi field wajib (*): <strong>{missingCurrentStep.join(', ')}</strong>
                            </span>
                        </div>
                    ) : (
                        <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 text-[11px] sm:text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span>
                                {currentStep < 5
                                    ? `Step ${currentStep} lengkap! Step ${currentStep + 1} sudah terbuka.`
                                    : 'Seluruh Step 1-5 sudah lengkap. Klik "Simpan & Selesaikan Formulir" untuk menyelesaikan tahap ini.'}
                            </span>
                        </div>
                    )}

                    <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                        <div>
                            {currentStep > 1 ? (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCurrentStep((prev) => Math.max(1, prev - 1));
                                        window.scrollTo({ top: 0, behavior: 'smooth' });
                                    }}
                                    className="w-full sm:w-auto px-5 py-2.5 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-bold rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
                                >
                                    <ArrowLeft className="w-4 h-4" />
                                    <span>Sebelumnya</span>
                                </button>
                            ) : (
                                <span className="text-xs text-slate-400 dark:text-slate-500 italic">Langkah 1 dari 5</span>
                            )}
                        </div>

                        <div className="flex items-center gap-3 w-full sm:w-auto">
                            {/* SAVE DRAFT BUTTON */}
                            <button
                                type="button"
                                onClick={() => handleSubmit(undefined, true)}
                                disabled={saving}
                                className="flex-1 sm:flex-initial px-4 py-2.5 bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs sm:text-sm font-semibold rounded-xl transition border border-slate-300 dark:border-slate-700 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
                            >
                                <Save className="w-4 h-4 text-slate-500" />
                                <span>{saving ? 'Menyimpan...' : 'Simpan Sementara'}</span>
                            </button>

                            {/* NEXT OR FINAL SUBMIT BUTTON */}
                            {currentStep < 5 ? (
                                <button
                                    type="button"
                                    disabled={!isCurrentStepValid}
                                    onClick={() => {
                                        if (!isCurrentStepValid) return;
                                        setCurrentStep((prev) => Math.min(5, prev + 1));
                                        window.scrollTo({ top: 0, behavior: 'smooth' });
                                    }}
                                    className={`flex-1 sm:flex-initial px-6 py-2.5 text-xs sm:text-sm font-bold rounded-xl transition flex items-center justify-center gap-1.5 ${
                                        isCurrentStepValid
                                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-md cursor-pointer'
                                            : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                                    }`}
                                >
                                    {!isCurrentStepValid && <Lock className="w-3.5 h-3.5" />}
                                    <span>{isCurrentStepValid ? 'Selanjutnya' : 'Step Terkunci'}</span>
                                    {isCurrentStepValid && <ArrowRight className="w-4 h-4" />}
                                </button>
                            ) : (
                                <button
                                    type="submit"
                                    disabled={saving || !isAllStepsValid}
                                    className="flex-1 sm:flex-initial px-7 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold rounded-xl shadow-lg transition flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                                >
                                    {saving ? (
                                        <>
                                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                                            <span>Menyimpan Formulir...</span>
                                        </>
                                    ) : (
                                        <>
                                            {isAllStepsValid ? (
                                                <CheckCircle2 className="w-4 h-4 text-amber-300" />
                                            ) : (
                                                <Lock className="w-4 h-4" />
                                            )}
                                            <span>Simpan & Selesaikan Formulir</span>
                                        </>
                                    )}
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </form>
        </div>
    );
}
