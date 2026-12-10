export interface BiodataFields {
    namaLengkap?: string | null;
    jenisKelamin?: string | null;
    agama?: string | null;
    tempatLahir?: string | null;
    tanggalLahir?: string | null;
    nisn?: string | null;
    nik?: string | null;
    sekolahAsal?: string | null;
    noHpWa?: string | null;
    alamat?: string | null;
    beratBadan?: string | number | null;
    tinggiBadan?: string | number | null;
    namaAyah?: string | null;
    namaIbu?: string | null;
    namaIbuKandung?: string | null;
    noHpOrtu?: string | null;
    jurusan?: string | null;
    ukuranBaju?: string | null;
    ukuranBajuLainnya?: string | null;
    intrakurikuler?: string | null;
}

export interface PendaftaranProgressInput extends BiodataFields {
    id?: string;
    status?: 'PENDING' | 'VALID' | 'INVALID' | string | null;
    jadwalUjian?: string | null;
    dokumen?: Array<{ id: string; jenisDokumen?: string; status?: string }> | null;
}

export interface RequiredDokumenMeta {
    key: string;
    label: string;
    shortLabel: string;
    description: string;
}

export const REQUIRED_DOKUMEN_TYPES: RequiredDokumenMeta[] = [
    {
        key: 'KK',
        label: 'Kartu Keluarga (KK) - Utama Verifikasi NIK',
        shortLabel: 'Kartu Keluarga (KK)',
        description: 'Utama verifikasi NIK calon siswa',
    },
    {
        key: 'KIA_KARTU_PELAJAR',
        label: 'Kartu Pelajar SMP / KIA (Kartu Identitas Anak)',
        shortLabel: 'Kartu Pelajar / KIA',
        description: 'Identitas siswa SMP/MTs atau KIA',
    },
    {
        key: 'SKL_IJAZAH',
        label: 'Surat Keterangan Lulus (SKL) / Ijazah SMP',
        shortLabel: 'SKL / Ijazah SMP',
        description: 'Bukti kelulusan jenjang SMP/MTs',
    },
    {
        key: 'PAS_FOTO',
        label: 'Pas Foto Resmi Calon Siswa (3x4)',
        shortLabel: 'Pas Foto 3x4',
        description: 'Foto formal latar merah/biru',
    },
    {
        key: 'AKTA',
        label: 'Akta Kelahiran Siswa',
        shortLabel: 'Akta Kelahiran',
        description: 'Dokumen akta kelahiran resmi',
    },
];

const hasText = (value?: string | null): boolean => Boolean(value && value.trim().length > 0);

const toFiniteNumber = (value?: string | number | null): number | null => {
    if (value === null || value === undefined) return null;
    const raw = typeof value === 'number' ? String(value) : value.trim();
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) ? num : null;
};

/**
 * Mengembalikan daftar nama field wajib yang belum lengkap untuk tiap step formulir biodata (1-5).
 */
export function getBiodataStepMissingFields(stepId: number, data?: BiodataFields | null): string[] {
    if (!data) {
        return ['Seluruh data wajib'];
    }

    const missing: string[] = [];

    switch (stepId) {
        case 1: {
            if (!hasText(data.namaLengkap)) missing.push('Nama Lengkap');
            if (!hasText(data.jenisKelamin)) missing.push('Jenis Kelamin');
            if (!hasText(data.agama)) missing.push('Agama');
            if (!hasText(data.tempatLahir)) missing.push('Tempat Lahir');
            if (!hasText(data.tanggalLahir)) missing.push('Tanggal Lahir');
            if (!data.nisn || data.nisn.trim().length !== 10) missing.push('NISN (10 Digit)');
            if (!data.nik || data.nik.trim().length !== 16) missing.push('NIK (16 Digit)');
            if (!hasText(data.sekolahAsal)) missing.push('Sekolah Asal');
            if (!hasText(data.noHpWa)) missing.push('No. HP / WA Siswa');
            if (!hasText(data.alamat)) missing.push('Alamat Lengkap');
            break;
        }
        case 2: {
            const bb = toFiniteNumber(data.beratBadan);
            const tb = toFiniteNumber(data.tinggiBadan);
            if (bb === null || bb < 25 || bb > 160) missing.push('Berat Badan (25-160 kg)');
            if (tb === null || tb < 110 || tb > 215) missing.push('Tinggi Badan (110-215 cm)');
            break;
        }
        case 3: {
            if (!hasText(data.namaAyah)) missing.push('Nama Ayah Kandung');
            if (!hasText(data.namaIbuKandung) && !hasText(data.namaIbu)) missing.push('Nama Ibu Kandung');
            if (!hasText(data.noHpOrtu)) missing.push('No. HP / WA Orang Tua');
            break;
        }
        case 4: {
            if (!hasText(data.jurusan)) missing.push('Pilihan Jurusan');
            if (!hasText(data.ukuranBaju)) missing.push('Ukuran Seragam');
            if (data.ukuranBaju === 'Lainnya' && !hasText(data.ukuranBajuLainnya)) {
                missing.push('Ukuran Seragam Khusus');
            }
            break;
        }
        case 5: {
            if (!hasText(data.intrakurikuler)) missing.push('Organisasi Intrakurikuler');
            break;
        }
        default:
            break;
    }

    return missing;
}

export function isBiodataStepComplete(stepId: number, data?: BiodataFields | null): boolean {
    return getBiodataStepMissingFields(stepId, data).length === 0;
}

export function isBiodataStepUnlocked(stepId: number, data?: BiodataFields | null): boolean {
    for (let i = 1; i < stepId; i += 1) {
        if (!isBiodataStepComplete(i, data)) {
            return false;
        }
    }
    return true;
}

export function getFirstIncompleteBiodataStep(data?: BiodataFields | null): number | null {
    for (let stepId = 1; stepId <= 5; stepId += 1) {
        if (!isBiodataStepComplete(stepId, data)) {
            return stepId;
        }
    }
    return null;
}

export function countCompletedBiodataSteps(data?: BiodataFields | null): number {
    let count = 0;
    for (let stepId = 1; stepId <= 5; stepId += 1) {
        if (isBiodataStepComplete(stepId, data)) {
            count += 1;
        } else {
            break;
        }
    }
    return count;
}

export function isAllBiodataStepsComplete(data?: BiodataFields | null): boolean {
    return getFirstIncompleteBiodataStep(data) === null;
}

export interface DashboardStageGates {
    isBiodataComplete: boolean;
    completedBiodataSteps: number;
    hasUploadedDocs: boolean;
    uploadedRequiredDocCount: number;
    totalRequiredDocCount: number;
    missingRequiredDocLabels: string[];
    isVerified: boolean;
    isExamReady: boolean;
    isUploadUnlocked: boolean;
    isStatusUnlocked: boolean;
    isKartuUjianUnlocked: boolean;
}

/**
 * Menghitung kunci tahap berurutan pada portal dashboard siswa:
 * Tahap 01 (Akun) -> Tahap 02 (Biodata 1-5) -> Tahap 03 (Seluruh 5 Berkas Dropdown)
 * -> Tahap 04 (Status Verifikasi) -> Tahap 05 (Kartu Ujian CBT).
 */
export function getDashboardStageGates(pendaftaran?: PendaftaranProgressInput | null): DashboardStageGates {
    const isBiodataComplete = isAllBiodataStepsComplete(pendaftaran);
    const completedBiodataSteps = countCompletedBiodataSteps(pendaftaran);

    const uploadedDocKeys = new Set(
        (pendaftaran?.dokumen || [])
            .map((doc) => doc.jenisDokumen)
            .filter((jenis): jenis is string => Boolean(jenis)),
    );
    const missingRequiredDocLabels = REQUIRED_DOKUMEN_TYPES
        .filter((item) => !uploadedDocKeys.has(item.key))
        .map((item) => item.shortLabel);
    const totalRequiredDocCount = REQUIRED_DOKUMEN_TYPES.length;
    const uploadedRequiredDocCount = totalRequiredDocCount - missingRequiredDocLabels.length;
    const hasUploadedDocs = missingRequiredDocLabels.length === 0;

    const isVerified = pendaftaran?.status === 'VALID';
    const isExamReady = isVerified && Boolean(pendaftaran?.jadwalUjian);

    const isUploadUnlocked = isBiodataComplete;
    const isStatusUnlocked = isBiodataComplete && hasUploadedDocs;
    const isKartuUjianUnlocked = isStatusUnlocked && isVerified;

    return {
        isBiodataComplete,
        completedBiodataSteps,
        hasUploadedDocs,
        uploadedRequiredDocCount,
        totalRequiredDocCount,
        missingRequiredDocLabels,
        isVerified,
        isExamReady,
        isUploadUnlocked,
        isStatusUnlocked,
        isKartuUjianUnlocked,
    };
}
