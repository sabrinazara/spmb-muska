import { API_BASE_URL } from './api';

export const CBT_API_ENDPOINTS = {
    GURU: {
        LIST: (search?: string, status?: string) => {
            const params = new URLSearchParams();
            if (search && search.trim()) params.set('search', search.trim());
            if (status && status !== 'ALL') params.set('status', status);
            const qs = params.toString();
            return `${API_BASE_URL}/guru/cbt${qs ? `?${qs}` : ''}`;
        },
        JURUSAN_LIST: `${API_BASE_URL}/guru/cbt/jurusan-list`,
        DETAIL: (studentId: string) => `${API_BASE_URL}/guru/cbt/${studentId}`,
        SAVE: (studentId: string) => `${API_BASE_URL}/guru/cbt/${studentId}`,
    },
    STUDENT: {
        SAYA: `${API_BASE_URL}/cbt/saya`,
    },
    PENGUMUMAN: {
        CEK: (keyword: string) =>
            `${API_BASE_URL}/api/pengumuman/cek?keyword=${encodeURIComponent(keyword)}`,
    },
};

export type CbtProgressStatus = 'BELUM_TES' | 'MENUNGGU_PENILAIAN' | 'SELESAI';
export type CbtKelulusanStatus =
    | 'BELUM_DINILAI'
    | 'LULUS_PILIHAN_1'
    | 'LULUS_PILIHAN_2'
    | 'TIDAK_LULUS';

export interface CbtAssessmentData {
    id?: string;
    studentId?: string;
    nilaiAkademik: number;
    nilaiMinatKejuruan: number;
    nilaiWawancaraBtq: number;
    nilaiAkhir: number;
    kkm: number;
    statusProgres: CbtProgressStatus;
    statusKelulusan: CbtKelulusanStatus;
    jurusanDiterima?: string | null;
    catatanGuru?: string | null;
    dinilaiPada?: string | null;
    dinilaiOleh?: {
        id?: string;
        nama?: string | null;
        email?: string | null;
    } | null;
}
