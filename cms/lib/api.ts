/**
 * Manajemen Terpusat URL API & Endpoint CMS Admin SPMB SMK Muhammadiyah Sekampung (PPDB-MUSKA)
 */

// Helper penentu URL service dinamis (Otomatis mendeteksi IP LAN saat diakses dari HP walau .env.local memakai localhost)
const isLoopbackUrl = (url: string): boolean => {
    return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url.trim());
};

const resolveServiceUrl = (configuredUrl: string | undefined, defaultPort: number): string => {
    const configured = configuredUrl?.trim();
    if (typeof window !== 'undefined' && window.location.hostname) {
        const host = window.location.hostname;
        if (host !== 'localhost' && host !== '127.0.0.1' && (!configured || isLoopbackUrl(configured))) {
            return `${window.location.protocol}//${host}:${defaultPort}`;
        }
    }
    if (configured) {
        return configured;
    }
    return `http://localhost:${defaultPort}`;
};

export const API_BASE_URL = resolveServiceUrl(process.env.NEXT_PUBLIC_API_URL, 3001);

export const AI_BASE_URL = resolveServiceUrl(process.env.NEXT_PUBLIC_AI_URL, 8000);

export const USER_URL = resolveServiceUrl(process.env.NEXT_PUBLIC_USER_URL, 3000);

/**
 * Normalisasi URL media /uploads/... agar memakai path relatif (lewat Next.js rewrites)
 * sehingga tetap tampil normal dari localhost maupun IP LAN HP.
 */
export function resolveMediaUrl(url: string | null | undefined, fallback: string = '/logo.png'): string {
    if (!url) return fallback;
    const localUploadsMatch = url.match(/^https?:\/\/(?:localhost|127\.0\.0\.1):3001(\/uploads\/.*)$/i);
    if (localUploadsMatch) {
        return localUploadsMatch[1];
    }
    return url;
}

export const API_ENDPOINTS = {
    AUTH: {
        LOGIN: `${API_BASE_URL}/auth/login`,
        REGISTER: `${API_BASE_URL}/auth/register`,
        ME: `${API_BASE_URL}/auth/me`,
    },
    ADMIN: {
        STATS: `${API_BASE_URL}/admin/stats`,
        PENDAFTAR: `${API_BASE_URL}/admin/pendaftar`,
        DETAIL_PENDAFTAR: (id: string) => `${API_BASE_URL}/admin/pendaftar/${id}`,
        VERIFIKASI_DOKUMEN: (id: string) => `${API_BASE_URL}/admin/verifikasi/${id}`,
        VERIFIKASI_PEMBAYARAN: (id: string) => `${API_BASE_URL}/admin/verifikasi-pembayaran/${id}`,
        INPUT_NILAI: (id: string) => `${API_BASE_URL}/admin/nilai/${id}`,
        KNOWLEDGE_BASE: `${API_BASE_URL}/admin/knowledge-base`,
        AUDIT_LOGS: `${API_BASE_URL}/admin/audit-logs`,
        EXPORT_EXCEL: `${API_BASE_URL}/admin/export-excel`,
        USERS: `${API_BASE_URL}/admin/users`,
        SETTINGS: `${API_BASE_URL}/admin/settings`,
        NOTIFICATIONS: `${API_BASE_URL}/admin/notifications`,
        KUOTA: `${API_BASE_URL}/admin/kuota`,
        UPDATE_KUOTA: (id: string) => `${API_BASE_URL}/admin/kuota/${id}`,
        UPDATE_NILAI: (id: string) => `${API_BASE_URL}/admin/nilai/${id}`,
        UPDATE_KELULUSAN_BATCH: `${API_BASE_URL}/admin/kelulusan/batch`,
        SELEKSI_OTOMATIS: `${API_BASE_URL}/admin/seleksi-otomatis`,
        DB_BACKUP: `${API_BASE_URL}/admin/db/backup`,
        DB_RESTORE: `${API_BASE_URL}/admin/db/restore`,
        KIP_LIST: `${API_BASE_URL}/admin/kip`,
        KIP_CREATE: `${API_BASE_URL}/admin/kip`,
        KIP_UPDATE: (id: string) => `${API_BASE_URL}/admin/kip/${id}`,
        KIP_VERIFY: (id: string) => `${API_BASE_URL}/admin/kip/${id}/status`,
        KIP_DELETE: (id: string) => `${API_BASE_URL}/admin/kip/${id}`,
    },
    WEBSITE: {
        PUBLIC_DATA: `${API_BASE_URL}/landing-page`,
        SLIDERS: `${API_BASE_URL}/landing-page/admin/sliders`,
        SLIDER_BY_ID: (id: string) => `${API_BASE_URL}/landing-page/admin/sliders/${id}`,
        PROFIL: `${API_BASE_URL}/landing-page/admin/profil`,
        WKS: `${API_BASE_URL}/landing-page/admin/wks`,
        WKS_BY_ID: (id: string) => `${API_BASE_URL}/landing-page/admin/wks/${id}`,
        GURU: `${API_BASE_URL}/landing-page/admin/guru`,
        GURU_BY_ID: (id: string) => `${API_BASE_URL}/landing-page/admin/guru/${id}`,
        PROGRAMS: `${API_BASE_URL}/landing-page/admin/programs`,
        PROGRAM_BY_ID: (id: string) => `${API_BASE_URL}/landing-page/admin/programs/${id}`,
        MITRA: `${API_BASE_URL}/landing-page/admin/mitra`,
        MITRA_BY_ID: (id: string) => `${API_BASE_URL}/landing-page/admin/mitra/${id}`,
        BERITA: `${API_BASE_URL}/landing-page/admin/berita`,
        BERITA_BY_ID: (id: string) => `${API_BASE_URL}/landing-page/admin/berita/${id}`,
        AGENDA: `${API_BASE_URL}/landing-page/admin/agenda`,
        AGENDA_BY_ID: (id: string) => `${API_BASE_URL}/landing-page/admin/agenda/${id}`,
        PRESTASI: `${API_BASE_URL}/landing-page/admin/prestasi`,
        PRESTASI_BY_ID: (id: string) => `${API_BASE_URL}/landing-page/admin/prestasi/${id}`,
        GALERI: `${API_BASE_URL}/landing-page/admin/galeri`,
        GALERI_BY_ID: (id: string) => `${API_BASE_URL}/landing-page/admin/galeri/${id}`,
        UPLOAD_IMAGE: `${API_BASE_URL}/landing-page/admin/upload`,
    },
    AI: {
        CHAT: `${API_BASE_URL}/ai/chat`,
        RAG_CHAT_DIRECT: `${AI_BASE_URL}/rag/chat`,
        OCR_SCAN_DIRECT: `${AI_BASE_URL}/ocr/scan`,
    },
} as const;

export function getAuthToken(): string | null {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('access_token');
}

export function getAuthHeaders(customHeaders: Record<string, string> = {}): Record<string, string> {
    const token = getAuthToken();
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...customHeaders,
    };
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
}

export function getAuthUploadHeaders(): Record<string, string> {
    const token = getAuthToken();
    const headers: Record<string, string> = {};
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
}
