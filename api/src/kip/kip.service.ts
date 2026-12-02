import {
    Injectable,
    BadRequestException,
    NotFoundException,
    ForbiddenException,
} from '@nestjs/common';
import { KipStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AiIntegrationService } from '../ai-integration/ai-integration.service';
import * as fs from 'fs';
import * as path from 'path';

interface KipOcrParsed {
    nomorKip: string;
    namaDiKartu: string;
}

const KIP_HEADER_NOISE = [
    'KIP',
    'KIPK',
    'KULIAH',
    'DIGITAL',
    'KARTU',
    'INDONESIA',
    'PINTAR',
    'PROGRAM',
    'KEMENTERIAN',
    'KEMENDIKBUD',
    'KEMENDIKBUDRISTEK',
    'KEMDIKBUD',
    'KEMDIKBUDRISTEK',
    'KEMDIKTISAINTEK',
    'PENDIDIKAN',
    'KEBUDAYAAN',
    'RISET',
    'TEKNOLOGI',
    'SAINS',
    'PUSLAPDIK',
    'PUSAT',
    'PEMBIAYAAN',
    'ASESMEN',
    'HOTLINE',
    'JANUARI',
    'FEBRUARI',
    'MARET',
    'APRIL',
    'MEI',
    'JUNI',
    'JULI',
    'AGUSTUS',
    'SEPTEMBER',
    'OKTOBER',
    'NOVEMBER',
    'DESEMBER',
    'REPUBLIK',
    'PEMERINTAH',
    'SISWA',
    'MAHASISWA',
    'PELAJAR',
    'PESERTA',
    'SEKOLAH',
    'PERGURUAN',
    'TINGGI',
    'NOMOR',
    'KODE',
    'REGISTRASI',
    'PENDAFTARAN',
    'BERLAKU',
    'MASA',
    'TAHUN',
    'PERIODE',
    'TERDAFTAR',
    'NISN',
    'NIK',
    'TANDA',
    'IDENTITAS',
    'PEMEGANG',
    'PENERIMA',
    'ASAL',
    'NAMA',
];

@Injectable()
export class KipService {
    constructor(
        private prisma: PrismaService,
        private aiIntegrationService: AiIntegrationService,
    ) { }

    private isNoiseOrCodeName(candidate: string, nomorKip: string): boolean {
        const trimmed = (candidate || '').trim();
        if (!trimmed || trimmed.length < 3) return true;

        // Nama orang tidak boleh mengandung angka, email, atau URL
        if (/\d|@|http|www\.|\.go\.id|\.sch\.id|\.co\.id|\.com/i.test(trimmed)) return true;

        const upper = trimmed.toUpperCase();
        const words = upper.replace(/[^A-Z\s]/g, ' ').split(/\s+/).filter(Boolean);
        if (words.length === 0) return true;

        // Tolak jika mengandung kata kunci header kartu KIP / KIP-Kuliah
        const hasNoiseWord = words.some((w) => KIP_HEADER_NOISE.includes(w));
        if (hasNoiseWord) return true;

        // Tolak jika merupakan sisa huruf dari kode nomorKip (mis. K3QA5PK -> KQAPK)
        const cleanNomorAlpha = (nomorKip || '').replace(/[^A-Z]/gi, '').toUpperCase();
        if (cleanNomorAlpha.length >= 4) {
            if (words.some((w) => w === cleanNomorAlpha || w.includes(cleanNomorAlpha))) {
                return true;
            }
        }

        // Nama orang di Indonesia umumnya tidak berupa satu kata singkatan konsonan semua tanpa vokal
        if (words.some((w) => w.length >= 4 && !/[AEIOU]/.test(w))) {
            return true;
        }

        return false;
    }

    /**
     * Mengekstrak nomor KIP dan nama pemegang kartu dari teks hasil AI OCR.
     */
    private extractKipDetails(rawText: string, parsedData?: Record<string, any>): KipOcrParsed {
        const text = rawText || '';
        const upperText = text.toUpperCase();
        const lines = text
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean);

        // 1. Ekstraksi Nomor KIP
        let nomorKip = '';

        // Pola eksplisit berlabel Nomor KIP / No. KIP / No. Kartu / KIPK (tanpa melompati baris baru)
        const labeledMatch = upperText.match(
            /(?:NO\.?[ ]*KIP|NOMOR[ ]*KIP|KODE[ ]*KIP|KIP[ ]*NO\.?|NO\.?[ ]*KARTU|KIPK|KIP-K)[ ]*[:=\-#.]*[ ]*([A-Z0-9][A-Z0-9\- ]{4,22})/,
        );
        if (labeledMatch?.[1]) {
            const candidateId = labeledMatch[1].trim().replace(/[ ]+/g, '');
            if (candidateId.length >= 5 && /[0-9]/.test(candidateId)) {
                nomorKip = candidateId;
            }
        }

        // Fallback pola angka panjang (6-16 digit seperti Nomor Kartu KIP / NISN / NIK di kartu)
        if (!nomorKip) {
            const longDigits = upperText.match(/\b\d{6,16}\b/g) || [];
            const nonYearDigits = longDigits.filter((d) => !/^(19|20)\d{2}$/.test(d));
            if (nonYearDigits.length > 0) {
                nomorKip = nonYearDigits.sort((a, b) => b.length - a.length)[0] ?? '';
            }
        }

        // Fallback kode alfanumerik 6-8 karakter khas Kartu Indonesia Pintar (mis. K3QA5PK, P98A7B)
        if (!nomorKip) {
            const alphanumCandidates =
                upperText.match(/\b(?=[A-Z0-9]{6,8}\b)(?=.*\d)(?=.*[A-Z])[A-Z0-9]+\b/g) || [];
            if (alphanumCandidates.length > 0) {
                nomorKip = alphanumCandidates[0] ?? '';
            }
        }

        if (!nomorKip && parsedData?.nisn && parsedData.nisn !== '-') {
            nomorKip = String(parsedData.nisn).trim();
        }
        if (!nomorKip && parsedData?.nik && parsedData.nik !== '-') {
            nomorKip = String(parsedData.nik).trim();
        }

        // 2. Ekstraksi Nama Pemegang Kartu
        let namaDiKartu = '';
        if (parsedData?.nama && parsedData.nama !== '-') {
            const candidateFromParser = String(parsedData.nama).trim();
            if (!this.isNoiseOrCodeName(candidateFromParser, nomorKip)) {
                namaDiKartu = candidateFromParser;
            }
        }

        if (!namaDiKartu) {
            for (let i = 0; i < lines.length; i++) {
                const line = lines[i];
                const upperLine = line.toUpperCase();
                if (
                    /\bNAMA\b/.test(upperLine) &&
                    !['SEKOLAH', 'IBU', 'AYAH', 'ORTU', 'PERGURUAN'].some((skip) =>
                        upperLine.includes(skip),
                    )
                ) {
                    const sameLine = line
                        .replace(
                            /^.*?NAMA(?:\s*(?:SISWA|MAHASISWA|PENERIMA|LENGKAP|PEMEGANG|PESERTA))?\s*[:=~.\-]*\s*/i,
                            '',
                        )
                        .trim();

                    if (sameLine && !this.isNoiseOrCodeName(sameLine, nomorKip)) {
                        namaDiKartu = sameLine.replace(/[^A-Za-z\s.'`]/g, ' ').replace(/\s+/g, ' ').trim();
                        break;
                    }

                    // Jika nilai nama berada tepat pada baris di bawah label "Nama"
                    const nextLine = lines[i + 1];
                    if (nextLine && !this.isNoiseOrCodeName(nextLine, nomorKip)) {
                        namaDiKartu = nextLine.replace(/[^A-Za-z\s.'`]/g, ' ').replace(/\s+/g, ' ').trim();
                        break;
                    }
                }
            }
        }

        // Heuristik baris nama murni huruf tanpa angka/kode kartu jika label "Nama:" tidak tercetak
        if (!namaDiKartu) {
            for (const line of lines) {
                // Pastikan baris mentah tidak mengandung angka atau kode campuran huruf-angka sebelum dibersihkan
                if (/\d/.test(line)) continue;

                const candidate = line.replace(/[^A-Za-z\s.'`]/g, ' ').replace(/\s+/g, ' ').trim();
                const words = candidate.split(/\s+/).filter(Boolean);
                if (
                    words.length >= 2 &&
                    words.length <= 5 &&
                    candidate.length >= 6 &&
                    !this.isNoiseOrCodeName(candidate, nomorKip)
                ) {
                    namaDiKartu = candidate;
                    break;
                }
            }
        }

        return {
            nomorKip: nomorKip.slice(0, 40),
            namaDiKartu: namaDiKartu.slice(0, 100),
        };
    }

    private saveKipImage(file: Express.Multer.File): string {
        const uploadDir = path.join(process.cwd(), 'uploads', 'kip');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        const safeName = `${Date.now()}-${(file.originalname || 'kip.jpg').replace(/[^a-zA-Z0-9.-]/g, '_')}`;
        const fullPath = path.join(uploadDir, safeName);
        fs.writeFileSync(fullPath, file.buffer);
        return `/uploads/kip/${safeName}`;
    }

    private deleteLocalImageIfExists(imageUrl?: string | null) {
        if (!imageUrl || !imageUrl.startsWith('/uploads/')) return;
        try {
            const relative = imageUrl.replace(/^\/+/, '');
            const fullPath = path.join(process.cwd(), relative);
            if (fs.existsSync(fullPath)) {
                fs.unlinkSync(fullPath);
            }
        } catch {
            // Abaikan kegagalan hapus file lokal
        }
    }

    private async writeAuditLog(
        adminUser: any,
        aksi: string,
        detail: string,
        targetUser?: string,
    ) {
        try {
            await this.prisma.auditLog.create({
                data: {
                    adminId: adminUser?.sub || adminUser?.userId || null,
                    adminNama: adminUser?.nama || adminUser?.email || 'Administrator',
                    aksi,
                    detail,
                    targetUser: targetUser || null,
                },
            });
        } catch {
            // Audit log gagal tidak boleh menggagalkan aksi utama
        }
    }

    // =========================================================================
    // ENDPOINT SISWA
    // =========================================================================

    async scanPreview(file: Express.Multer.File, captureSource?: string) {
        if (!file) {
            throw new BadRequestException('Foto kartu KIP wajib diunggah untuk dipindai.');
        }

        let ocrRawText = '';
        let ocrResult: any = null;
        let ocrError = false;

        try {
            ocrResult = await this.aiIntegrationService.scanDocument(file);
            ocrRawText = ocrResult?.text || '';
            if (ocrResult?.error) {
                ocrError = true;
            }
        } catch (error) {
            ocrError = true;
            console.warn('Layanan AI OCR gagal merespons untuk KIP:', (error as any)?.message);
        }

        const extracted = this.extractKipDetails(ocrRawText, ocrResult?.parsed_data);
        const hasText = ocrRawText.trim().length > 0;
        const ocrStatus =
            ocrError || (!hasText && ocrResult?.confidence === 'LOW')
                ? 'OFFLINE'
                : hasText
                    ? 'SUCCESS'
                    : 'PARTIAL';

        return {
            filename: file.originalname,
            fileSizeBytes: file.size,
            captureSource: (captureSource || '').toUpperCase() === 'CAMERA' ? 'CAMERA' : 'FILE',
            ocrRawText,
            nomorKip: extracted.nomorKip,
            namaDiKartu: extracted.namaDiKartu,
            confidence: ocrResult?.confidence || 'MEDIUM',
            ocrStatus,
        };
    }

    async submitKip(
        userId: string,
        file: Express.Multer.File,
        payload: {
            nomorKip?: string;
            namaDiKartu?: string;
            ocrRawText?: string;
        },
    ) {
        if (!file) {
            throw new BadRequestException('Foto kartu KIP wajib diunggah.');
        }

        let ocrRawText = (payload.ocrRawText || '').trim();
        let parsedOcr: KipOcrParsed = { nomorKip: '', namaDiKartu: '' };

        // Otomatis jalankan AI OCR apabila siswa langsung menyimpan tanpa scan preview
        if (!ocrRawText) {
            try {
                const ocrResult = await this.aiIntegrationService.scanDocument(file);
                ocrRawText = (ocrResult?.text || '').trim();
                parsedOcr = this.extractKipDetails(ocrRawText, ocrResult?.parsed_data);
            } catch {
                // Tetap lanjutkan simpan meskipun AI engine sedang offline
            }
        } else {
            parsedOcr = this.extractKipDetails(ocrRawText);
        }

        const finalNomorKip = (payload.nomorKip || parsedOcr.nomorKip || '').trim();
        const finalNamaDiKartu = (payload.namaDiKartu || parsedOcr.namaDiKartu || '').trim();

        if (!finalNomorKip) {
            throw new BadRequestException('Nomor KIP wajib diisi sebelum menyimpan pengajuan.');
        }
        if (!finalNamaDiKartu) {
            throw new BadRequestException('Nama pemilik di kartu KIP wajib diisi.');
        }

        const imageUrl = this.saveKipImage(file);

        const created = await this.prisma.kipSubmission.create({
            data: {
                userId,
                nomorKip: finalNomorKip,
                namaDiKartu: finalNamaDiKartu,
                imageUrl,
                ocrRawText: ocrRawText || null,
                status: KipStatus.PENDING,
            },
        });

        return {
            message: 'Pengajuan Kartu Indonesia Pintar (KIP) berhasil dikirim dan menunggu verifikasi admin.',
            data: created,
        };
    }

    async getMySubmissions(userId: string) {
        const items = await this.prisma.kipSubmission.findMany({
            where: { userId },
            orderBy: { createdAt: 'desc' },
        });
        return { items };
    }

    async deleteMySubmission(id: string, userId: string) {
        const existing = await this.prisma.kipSubmission.findUnique({ where: { id } });
        if (!existing) {
            throw new NotFoundException('Data pengajuan KIP tidak ditemukan.');
        }
        if (existing.userId !== userId) {
            throw new ForbiddenException('Anda tidak berhak menghapus pengajuan milik akun lain.');
        }
        if (existing.status !== KipStatus.PENDING) {
            throw new BadRequestException(
                'Pengajuan yang sudah diverifikasi/ditolak oleh admin tidak dapat dihapus.',
            );
        }

        await this.prisma.kipSubmission.delete({ where: { id } });
        this.deleteLocalImageIfExists(existing.imageUrl);

        return { message: 'Pengajuan KIP berhasil dibatalkan.' };
    }

    // =========================================================================
    // ENDPOINT ADMIN (CRUD & VERIFIKASI KIP)
    // =========================================================================

    async adminGetAll(query: { status?: string; search?: string }) {
        const statusFilter = (query.status || 'ALL').toUpperCase();
        const searchTerm = (query.search || '').trim();

        const where: any = {};
        if (statusFilter !== 'ALL' && ['PENDING', 'VERIFIED', 'REJECTED'].includes(statusFilter)) {
            where.status = statusFilter as KipStatus;
        }
        if (searchTerm) {
            where.OR = [
                { nomorKip: { contains: searchTerm, mode: 'insensitive' } },
                { namaDiKartu: { contains: searchTerm, mode: 'insensitive' } },
                { user: { nama: { contains: searchTerm, mode: 'insensitive' } } },
                { user: { email: { contains: searchTerm, mode: 'insensitive' } } },
                {
                    user: {
                        pendaftaran: {
                            is: { namaLengkap: { contains: searchTerm, mode: 'insensitive' } },
                        },
                    },
                },
                {
                    user: {
                        pendaftaran: {
                            is: { nisn: { contains: searchTerm, mode: 'insensitive' } },
                        },
                    },
                },
            ];
        }

        const items = await this.prisma.kipSubmission.findMany({
            where,
            include: {
                user: {
                    select: {
                        id: true,
                        nama: true,
                        email: true,
                        pendaftaran: {
                            select: {
                                id: true,
                                nomorPendaftaran: true,
                                namaLengkap: true,
                                nisn: true,
                                nik: true,
                                jurusan: true,
                                noHpWa: true,
                            },
                        },
                    },
                },
            },
            orderBy: { createdAt: 'desc' },
        });

        const grouped = await this.prisma.kipSubmission.groupBy({
            by: ['status'],
            _count: { status: true },
        });

        let pending = 0;
        let verified = 0;
        let rejected = 0;
        for (const row of grouped) {
            if (row.status === KipStatus.PENDING) pending = row._count.status;
            else if (row.status === KipStatus.VERIFIED) verified = row._count.status;
            else if (row.status === KipStatus.REJECTED) rejected = row._count.status;
        }
        const total = pending + verified + rejected;

        return {
            items,
            stats: { total, pending, verified, rejected },
        };
    }

    async adminCreate(
        body: {
            userId: string;
            nomorKip: string;
            namaDiKartu: string;
            imageUrl?: string;
            ocrRawText?: string;
            status?: KipStatus;
            catatanAdmin?: string;
        },
        adminUser: any,
    ) {
        if (!body.userId || !body.nomorKip || !body.namaDiKartu) {
            throw new BadRequestException('userId, nomorKip, dan namaDiKartu wajib diisi.');
        }

        const user = await this.prisma.user.findUnique({ where: { id: body.userId } });
        if (!user) {
            throw new NotFoundException('Akun siswa tidak ditemukan.');
        }

        const created = await this.prisma.kipSubmission.create({
            data: {
                userId: body.userId,
                nomorKip: body.nomorKip.trim(),
                namaDiKartu: body.namaDiKartu.trim(),
                imageUrl: body.imageUrl || '/logo.png',
                ocrRawText: body.ocrRawText || null,
                status: body.status || KipStatus.PENDING,
                catatanAdmin: body.catatanAdmin || null,
            },
        });

        await this.writeAuditLog(
            adminUser,
            'CREATE_KIP',
            `Menambahkan pengajuan KIP #${created.nomorKip} (${created.namaDiKartu})`,
            user.email,
        );

        return { message: 'Data KIP berhasil ditambahkan.', data: created };
    }

    async adminUpdate(
        id: string,
        body: {
            nomorKip?: string;
            namaDiKartu?: string;
            status?: KipStatus;
            catatanAdmin?: string;
        },
        adminUser: any,
    ) {
        const existing = await this.prisma.kipSubmission.findUnique({
            where: { id },
            include: { user: true },
        });
        if (!existing) {
            throw new NotFoundException('Data pengajuan KIP tidak ditemukan.');
        }

        const nextStatus =
            body.status && ['PENDING', 'VERIFIED', 'REJECTED'].includes(body.status)
                ? body.status
                : existing.status;

        const updated = await this.prisma.kipSubmission.update({
            where: { id },
            data: {
                nomorKip: body.nomorKip !== undefined ? body.nomorKip.trim() : existing.nomorKip,
                namaDiKartu:
                    body.namaDiKartu !== undefined ? body.namaDiKartu.trim() : existing.namaDiKartu,
                status: nextStatus,
                catatanAdmin:
                    body.catatanAdmin !== undefined ? body.catatanAdmin : existing.catatanAdmin,
            },
        });

        await this.writeAuditLog(
            adminUser,
            `UPDATE_KIP_${updated.status}`,
            `Memperbarui pengajuan KIP #${updated.nomorKip} (${updated.namaDiKartu}) -> ${updated.status}`,
            existing.user?.email || existing.userId,
        );

        return { message: 'Data pengajuan KIP berhasil diperbarui.', data: updated };
    }

    async adminVerifyStatus(
        id: string,
        status: KipStatus,
        catatanAdmin: string | undefined,
        adminUser: any,
    ) {
        if (!['PENDING', 'VERIFIED', 'REJECTED'].includes(status)) {
            throw new BadRequestException('Status verifikasi KIP tidak valid.');
        }

        return this.adminUpdate(
            id,
            {
                status,
                catatanAdmin: catatanAdmin ?? undefined,
            },
            adminUser,
        );
    }

    async adminDelete(id: string, adminUser: any) {
        const existing = await this.prisma.kipSubmission.findUnique({
            where: { id },
            include: { user: true },
        });
        if (!existing) {
            throw new NotFoundException('Data pengajuan KIP tidak ditemukan.');
        }

        await this.prisma.kipSubmission.delete({ where: { id } });
        this.deleteLocalImageIfExists(existing.imageUrl);

        await this.writeAuditLog(
            adminUser,
            'DELETE_KIP',
            `Menghapus pengajuan KIP #${existing.nomorKip} (${existing.namaDiKartu})`,
            existing.user?.email || existing.userId,
        );

        return { message: 'Data pengajuan KIP berhasil dihapus.' };
    }
}
