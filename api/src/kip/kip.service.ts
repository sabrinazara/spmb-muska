import {
    Injectable,
    BadRequestException,
    NotFoundException,
    ForbiddenException,
} from '@nestjs/common';
import { KipStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AiIntegrationService } from '../ai-integration/ai-integration.service';
import {
    KipExtractedData,
    parseDocumentByType,
    sanitizeExtractedDataForType,
} from '../dokumen/document-ocr.schema';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class KipService {
    constructor(
        private prisma: PrismaService,
        private aiIntegrationService: AiIntegrationService,
    ) { }

    private parseKipFields(
        rawText: string,
        parsedData?: Record<string, any> | null,
    ): KipExtractedData {
        const result = parseDocumentByType('KIP', rawText || '', parsedData || null);
        return (
            (result as KipExtractedData) || {
                nama_pemegang: '',
                tanggal_lahir: '',
                nisn: '',
                jenis_kelamin: '',
                nama_ibu_wali: '',
                nama_ayah_wali: '',
                alamat: '',
                nomor_kartu: '',
            }
        );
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

    async scanPreview(
        file: Express.Multer.File,
        captureSource?: string,
        documentType: string = 'KIP',
    ) {
        if (!file) {
            throw new BadRequestException('Foto kartu KIP wajib diunggah untuk dipindai.');
        }

        let ocrRawText = '';
        let ocrResult: any = null;
        let ocrError = false;

        try {
            ocrResult = await this.aiIntegrationService.scanDocument(file, undefined, documentType || 'KIP');
            ocrRawText = ocrResult?.text || '';
            if (ocrResult?.error) {
                ocrError = true;
            }
        } catch (error) {
            ocrError = true;
            console.warn('Layanan AI OCR gagal merespons untuk KIP:', (error as any)?.message);
        }

        const extractedData = this.parseKipFields(ocrRawText, ocrResult?.parsed_data);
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
            documentType: 'KIP',
            ocrRawText,
            nomorKip: extractedData.nomor_kartu,
            namaDiKartu: extractedData.nama_pemegang,
            extractedData,
            parsedData: extractedData,
            confidence: ocrResult?.confidence || 'MEDIUM',
            ocrStatus,
        };
    }

    async submitKip(
        userId: string,
        file: Express.Multer.File,
        payload: {
            documentType?: string;
            nomorKip?: string;
            namaDiKartu?: string;
            nama_pemegang?: string;
            tanggal_lahir?: string;
            nisn?: string;
            jenis_kelamin?: string;
            nama_ibu_wali?: string;
            nama_ayah_wali?: string;
            alamat?: string;
            nomor_kartu?: string;
            extractedData?: string | Record<string, any>;
            ocrRawText?: string;
        },
    ) {
        if (!file) {
            throw new BadRequestException('Foto kartu KIP wajib diunggah.');
        }

        let ocrRawText = (payload.ocrRawText || '').trim();
        let parsedJsonInput: Record<string, any> = {};

        if (payload.extractedData) {
            try {
                parsedJsonInput =
                    typeof payload.extractedData === 'string'
                        ? JSON.parse(payload.extractedData)
                        : payload.extractedData;
            } catch {
                parsedJsonInput = {};
            }
        }

        let ocrParsed: KipExtractedData = this.parseKipFields(ocrRawText, parsedJsonInput);

        if (!ocrRawText) {
            try {
                const ocrResult = await this.aiIntegrationService.scanDocument(file, undefined, 'KIP');
                ocrRawText = (ocrResult?.text || '').trim();
                ocrParsed = this.parseKipFields(ocrRawText, ocrResult?.parsed_data);
            } catch {
                // Tetap lanjutkan simpan meskipun AI engine sedang offline
            }
        }

        const mergedStructured = sanitizeExtractedDataForType('KIP', {
            nama_pemegang:
                payload.nama_pemegang ||
                payload.namaDiKartu ||
                parsedJsonInput?.nama_pemegang ||
                ocrParsed.nama_pemegang,
            tanggal_lahir:
                payload.tanggal_lahir ||
                parsedJsonInput?.tanggal_lahir ||
                ocrParsed.tanggal_lahir,
            nisn: payload.nisn || parsedJsonInput?.nisn || ocrParsed.nisn,
            jenis_kelamin:
                payload.jenis_kelamin ||
                parsedJsonInput?.jenis_kelamin ||
                ocrParsed.jenis_kelamin,
            nama_ibu_wali:
                payload.nama_ibu_wali ||
                parsedJsonInput?.nama_ibu_wali ||
                ocrParsed.nama_ibu_wali,
            nama_ayah_wali:
                payload.nama_ayah_wali ||
                parsedJsonInput?.nama_ayah_wali ||
                ocrParsed.nama_ayah_wali,
            alamat: payload.alamat || parsedJsonInput?.alamat || ocrParsed.alamat,
            nomor_kartu:
                payload.nomor_kartu ||
                payload.nomorKip ||
                parsedJsonInput?.nomor_kartu ||
                ocrParsed.nomor_kartu,
        }) as unknown as KipExtractedData;

        const finalNomorKartu = (mergedStructured.nomor_kartu || '').trim();
        const finalNamaPemegang = (mergedStructured.nama_pemegang || '').trim();

        if (!finalNomorKartu) {
            throw new BadRequestException('Nomor Kartu KIP wajib diisi sebelum menyimpan pengajuan.');
        }
        if (!finalNamaPemegang) {
            throw new BadRequestException('Nama Pemegang di kartu KIP wajib diisi.');
        }

        const imageUrl = this.saveKipImage(file);

        const created = await this.prisma.kipSubmission.create({
            data: {
                userId,
                documentType: 'KIP',
                nomorKip: finalNomorKartu,
                namaDiKartu: finalNamaPemegang,
                namaPemegang: finalNamaPemegang,
                tanggalLahir: mergedStructured.tanggal_lahir || null,
                nisn: mergedStructured.nisn || null,
                jenisKelamin: mergedStructured.jenis_kelamin || null,
                namaIbuWali: mergedStructured.nama_ibu_wali || null,
                namaAyahWali: mergedStructured.nama_ayah_wali || null,
                alamat: mergedStructured.alamat || null,
                nomorKartu: finalNomorKartu,
                extractedData: mergedStructured as any,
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
        return {
            items: items.map((item) => this.normalizeKipRecord(item)),
        };
    }

    private normalizeKipRecord<T extends Record<string, any>>(item: T): T & { extractedData: KipExtractedData } {
        const existingJson =
            item.extractedData && typeof item.extractedData === 'object'
                ? (item.extractedData as Record<string, any>)
                : {};
        const fallbackParsed = item.ocrRawText ? this.parseKipFields(item.ocrRawText, existingJson) : null;

        const extractedData: KipExtractedData = {
            nama_pemegang: item.namaPemegang || existingJson.nama_pemegang || item.namaDiKartu || fallbackParsed?.nama_pemegang || '',
            tanggal_lahir: item.tanggalLahir || existingJson.tanggal_lahir || fallbackParsed?.tanggal_lahir || '',
            nisn: item.nisn || existingJson.nisn || fallbackParsed?.nisn || '',
            jenis_kelamin: item.jenisKelamin || existingJson.jenis_kelamin || fallbackParsed?.jenis_kelamin || '',
            nama_ibu_wali: item.namaIbuWali || existingJson.nama_ibu_wali || fallbackParsed?.nama_ibu_wali || '',
            nama_ayah_wali: item.namaAyahWali || existingJson.nama_ayah_wali || fallbackParsed?.nama_ayah_wali || '',
            alamat: item.alamat || existingJson.alamat || fallbackParsed?.alamat || '',
            nomor_kartu: item.nomorKartu || existingJson.nomor_kartu || item.nomorKip || fallbackParsed?.nomor_kartu || '',
        };

        return {
            ...item,
            documentType: item.documentType || 'KIP',
            extractedData,
        };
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
                { nomorKartu: { contains: searchTerm, mode: 'insensitive' } },
                { namaDiKartu: { contains: searchTerm, mode: 'insensitive' } },
                { namaPemegang: { contains: searchTerm, mode: 'insensitive' } },
                { nisn: { contains: searchTerm, mode: 'insensitive' } },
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

        const rawItems = await this.prisma.kipSubmission.findMany({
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
            items: rawItems.map((item) => this.normalizeKipRecord(item)),
            stats: { total, pending, verified, rejected },
        };
    }

    async adminCreate(
        body: {
            userId: string;
            nomorKip?: string;
            namaDiKartu?: string;
            nama_pemegang?: string;
            tanggal_lahir?: string;
            nisn?: string;
            jenis_kelamin?: string;
            nama_ibu_wali?: string;
            nama_ayah_wali?: string;
            alamat?: string;
            nomor_kartu?: string;
            imageUrl?: string;
            ocrRawText?: string;
            status?: KipStatus;
            catatanAdmin?: string;
        },
        adminUser: any,
    ) {
        const nomorKartu = (body.nomor_kartu || body.nomorKip || '').trim();
        const namaPemegang = (body.nama_pemegang || body.namaDiKartu || '').trim();

        if (!body.userId || !nomorKartu || !namaPemegang) {
            throw new BadRequestException('userId, nomor_kartu/nomorKip, dan nama_pemegang/namaDiKartu wajib diisi.');
        }

        const user = await this.prisma.user.findUnique({ where: { id: body.userId } });
        if (!user) {
            throw new NotFoundException('Akun siswa tidak ditemukan.');
        }

        const structured: KipExtractedData = {
            nama_pemegang: namaPemegang,
            tanggal_lahir: (body.tanggal_lahir || '').trim(),
            nisn: (body.nisn || '').trim(),
            jenis_kelamin: (body.jenis_kelamin || '').trim(),
            nama_ibu_wali: (body.nama_ibu_wali || '').trim(),
            nama_ayah_wali: (body.nama_ayah_wali || '').trim(),
            alamat: (body.alamat || '').trim(),
            nomor_kartu: nomorKartu,
        };

        const created = await this.prisma.kipSubmission.create({
            data: {
                userId: body.userId,
                documentType: 'KIP',
                nomorKip: nomorKartu,
                namaDiKartu: namaPemegang,
                namaPemegang,
                tanggalLahir: structured.tanggal_lahir || null,
                nisn: structured.nisn || null,
                jenisKelamin: structured.jenis_kelamin || null,
                namaIbuWali: structured.nama_ibu_wali || null,
                namaAyahWali: structured.nama_ayah_wali || null,
                alamat: structured.alamat || null,
                nomorKartu,
                extractedData: structured as any,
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
            nama_pemegang?: string;
            tanggal_lahir?: string;
            nisn?: string;
            jenis_kelamin?: string;
            nama_ibu_wali?: string;
            nama_ayah_wali?: string;
            alamat?: string;
            nomor_kartu?: string;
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

        const existingNormalized = this.normalizeKipRecord(existing).extractedData;

        const nextStatus =
            body.status && ['PENDING', 'VERIFIED', 'REJECTED'].includes(body.status)
                ? body.status
                : existing.status;

        const nextNomorKartu =
            body.nomor_kartu !== undefined
                ? body.nomor_kartu.trim()
                : body.nomorKip !== undefined
                    ? body.nomorKip.trim()
                    : existingNormalized.nomor_kartu || existing.nomorKip;

        const nextNamaPemegang =
            body.nama_pemegang !== undefined
                ? body.nama_pemegang.trim()
                : body.namaDiKartu !== undefined
                    ? body.namaDiKartu.trim()
                    : existingNormalized.nama_pemegang || existing.namaDiKartu;

        const nextStructured: KipExtractedData = {
            nama_pemegang: nextNamaPemegang,
            tanggal_lahir:
                body.tanggal_lahir !== undefined ? body.tanggal_lahir.trim() : existingNormalized.tanggal_lahir,
            nisn: body.nisn !== undefined ? body.nisn.trim() : existingNormalized.nisn,
            jenis_kelamin:
                body.jenis_kelamin !== undefined ? body.jenis_kelamin.trim() : existingNormalized.jenis_kelamin,
            nama_ibu_wali:
                body.nama_ibu_wali !== undefined ? body.nama_ibu_wali.trim() : existingNormalized.nama_ibu_wali,
            nama_ayah_wali:
                body.nama_ayah_wali !== undefined ? body.nama_ayah_wali.trim() : existingNormalized.nama_ayah_wali,
            alamat: body.alamat !== undefined ? body.alamat.trim() : existingNormalized.alamat,
            nomor_kartu: nextNomorKartu,
        };

        const updated = await this.prisma.kipSubmission.update({
            where: { id },
            data: {
                nomorKip: nextNomorKartu,
                namaDiKartu: nextNamaPemegang,
                namaPemegang: nextNamaPemegang,
                tanggalLahir: nextStructured.tanggal_lahir || null,
                nisn: nextStructured.nisn || null,
                jenisKelamin: nextStructured.jenis_kelamin || null,
                namaIbuWali: nextStructured.nama_ibu_wali || null,
                namaAyahWali: nextStructured.nama_ayah_wali || null,
                alamat: nextStructured.alamat || null,
                nomorKartu: nextNomorKartu,
                extractedData: nextStructured as any,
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
