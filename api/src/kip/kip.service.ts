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
    'KARTU',
    'INDONESIA',
    'PINTAR',
    'PROGRAM',
    'KEMENTERIAN',
    'KEMENDIKBUD',
    'KEMDIKBUD',
    'PENDIDIKAN',
    'KEBUDAYAAN',
    'REPUBLIK',
    'PEMERINTAH',
    'SISWA',
    'PELAJAR',
    'SEKOLAH',
    'NOMOR',
    'BERLAKU',
    'TERDAFTAR',
    'NISN',
    'NIK',
    'TANDA',
    'IDENTITAS',
];

@Injectable()
export class KipService {
    constructor(
        private prisma: PrismaService,
        private aiIntegrationService: AiIntegrationService,
    ) { }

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

        // Pola eksplisit berlabel Nomor KIP / No. KIP / No. Kartu
        const labeledMatch = upperText.match(
            /(?:NO\.?\s*KIP|NOMOR\s*KIP|KODE\s*KIP|KIP\s*NO\.?|NO\.?\s*KARTU)\s*[:=\-#.]*\s*([A-Z0-9][A-Z0-9\-\s]{4,22})/,
        );
        if (labeledMatch?.[1]) {
            nomorKip = labeledMatch[1].trim().replace(/\s+/g, '');
        }

        // Fallback pola angka panjang (10-16 digit seperti Nomor Kartu KIP / NISN / NIK di kartu)
        if (!nomorKip) {
            const longDigits = upperText.match(/\b\d{6,16}\b/g) || [];
            const nonYearDigits = longDigits.filter((d) => !/^(19|20)\d{2}$/.test(d));
            if (nonYearDigits.length > 0) {
                // Prioritaskan urutan digit terpanjang yang bukan tahun
                nomorKip = nonYearDigits.sort((a, b) => b.length - a.length)[0] ?? '';
            }
        }

        // Fallback kode alfanumerik 6 karakter khas Kartu Indonesia Pintar (mis. P98A7B)
        if (!nomorKip) {
            const alphanumCandidates = upperText.match(/\b(?=[A-Z0-9]{6,8}\b)(?=.*\d)[A-Z0-9]+\b/g) || [];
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
        let namaDiKartu =
            parsedData?.nama && parsedData.nama !== '-'
                ? String(parsedData.nama).trim()
                : '';

        if (!namaDiKartu) {
            for (const line of lines) {
                const upperLine = line.toUpperCase();
                if (
                    upperLine.includes('NAMA') &&
                    !['SEKOLAH', 'IBU', 'AYAH', 'ORTU'].some((skip) => upperLine.includes(skip))
                ) {
                    const cleaned = line
                        .replace(/^.*?NAMA(?:\s*(?:SISWA|PENERIMA|LENGKAP|PEMEGANG))?\s*[:=~.\-]*\s*/i, '')
                        .replace(/[^A-Za-z\s.'`]/g, '')
                        .trim();
                    if (cleaned.length >= 3) {
                        namaDiKartu = cleaned;
                        break;
                    }
                }
            }
        }

        // Heuristik baris nama kapital penuh pada kartu KIP jika label "Nama:" tidak tercetak
        if (!namaDiKartu) {
            for (const line of lines) {
                const candidate = line.replace(/[^A-Za-z\s.'`]/g, '').trim();
                const words = candidate.split(/\s+/).filter(Boolean);
                const upperCand = candidate.toUpperCase();
                const containsHeaderNoise = KIP_HEADER_NOISE.some((kw) =>
                    upperCand.includes(kw),
                );
                if (
                    words.length >= 2 &&
                    words.length <= 5 &&
                    candidate.length >= 6 &&
                    !containsHeaderNoise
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

        const [items, total, pending, verified, rejected] = await Promise.all([
            this.prisma.kipSubmission.findMany({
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
            }),
            this.prisma.kipSubmission.count(),
            this.prisma.kipSubmission.count({ where: { status: KipStatus.PENDING } }),
            this.prisma.kipSubmission.count({ where: { status: KipStatus.VERIFIED } }),
            this.prisma.kipSubmission.count({ where: { status: KipStatus.REJECTED } }),
        ]);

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
