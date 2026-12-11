import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AiIntegrationService } from '../ai-integration/ai-integration.service';
import { Express } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import {
    isNoOcrDocumentType,
    normalizeDocumentType,
    parseDocumentByType,
    sanitizeExtractedDataForType,
} from './document-ocr.schema';

@Injectable()
export class DokumenService {
    constructor(
        private prisma: PrismaService,
        private aiIntegrationService: AiIntegrationService,
    ) { }

    private extractPotentialNik(text: string): string | null {
        const match = text.match(/\b\d{16}\b/);
        if (match) return match[0];

        let normalized = text.replace(/[\s\W_]+/g, '').toUpperCase();
        normalized = normalized
            .replace(/O/g, '0')
            .replace(/I/g, '1')
            .replace(/L/g, '1')
            .replace(/B/g, '8')
            .replace(/S/g, '5')
            .replace(/Z/g, '2')
            .replace(/G/g, '6')
            .replace(/A/g, '4');

        const normMatch = normalized.match(/\d{16}/);
        return normMatch ? normMatch[0] : null;
    }

    private normalizeCaptureSource(captureSource?: string): 'CAMERA' | 'FILE' {
        return (captureSource || '').toUpperCase() === 'CAMERA' ? 'CAMERA' : 'FILE';
    }

    async scanPreview(
        file: Express.Multer.File,
        studentNik?: string,
        captureSource?: string,
        documentTypeInput: string = 'KK',
    ) {
        if (!file) {
            throw new BadRequestException('Berkas gambar tidak ditemukan');
        }

        const sourceMode = this.normalizeCaptureSource(captureSource);
        const canonicalDocType = normalizeDocumentType(documentTypeInput);

        // Pas Foto TIDAK menggunakan OCR sama sekali
        if (isNoOcrDocumentType(canonicalDocType)) {
            return {
                filename: file.originalname,
                fileSizeBytes: file.size,
                captureSource: sourceMode,
                documentType: 'PAS_FOTO',
                skipOcr: true,
                text: '',
                detectedNik: null,
                parsed: null,
                parsedData: null,
                extractedData: null,
                confidence: 'SKIPPED',
                ocrStatus: 'SKIPPED',
            };
        }

        let teksEkstraksi = '';
        let ocrResult: any = null;
        let ocrError = false;

        try {
            ocrResult = await this.aiIntegrationService.scanDocument(file, studentNik, canonicalDocType);
            teksEkstraksi = ocrResult?.text || '';
            if (ocrResult?.error) {
                ocrError = true;
            }
        } catch (error) {
            ocrError = true;
            console.warn('Layanan OCR Python/HF gagal merespons:', (error as any)?.message);
        }

        const extractedData = parseDocumentByType(
            canonicalDocType,
            teksEkstraksi,
            ocrResult?.parsed_data,
            canonicalDocType === 'KK' ? studentNik : undefined,
        );

        const detectedNik =
            canonicalDocType === 'KK'
                ? ((extractedData as any)?.nik || this.extractPotentialNik(teksEkstraksi) || studentNik || null)
                : canonicalDocType === 'AKTA_KELAHIRAN'
                    ? ((extractedData as any)?.nik || this.extractPotentialNik(teksEkstraksi) || null)
                    : null;

        const hasExtractedText = teksEkstraksi.trim().length > 0;
        const hasAnyFieldValue = extractedData
            ? Object.values(extractedData).some((v) => typeof v === 'string' && v.trim().length > 0)
            : false;

        const ocrStatus = ocrError || (!hasExtractedText && ocrResult?.confidence === 'LOW')
            ? 'OFFLINE'
            : hasExtractedText
                ? 'SUCCESS'
                : hasAnyFieldValue
                    ? 'PARTIAL'
                    : 'OFFLINE';

        return {
            filename: file.originalname,
            fileSizeBytes: file.size,
            captureSource: sourceMode,
            documentType: canonicalDocType,
            skipOcr: false,
            text: teksEkstraksi,
            detectedNik: detectedNik && detectedNik !== '-' ? detectedNik : null,
            parsed: extractedData,
            parsedData: extractedData,
            extractedData,
            confidence: ocrResult?.confidence || 'MEDIUM',
            ocrStatus,
        };
    }

    async prosesUploadDokumen(
        file: Express.Multer.File,
        pendaftaranIdOrUserId: string,
        jenisDokumenInput: string,
        confirmedNik?: string,
        confirmedText?: string,
        confirmedParsedData?: string | any,
        captureSource?: string,
        explicitDocumentType?: string,
    ) {
        if (!file) {
            throw new BadRequestException('Berkas dokumen wajib diunggah');
        }

        // Validasi format & ukuran file gambar formal (khususnya penting untuk Pas Foto & semua berkas)
        const isValidImageMime = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(
            (file.mimetype || '').toLowerCase(),
        );
        const isValidImageExt = /\.(jpe?g|png|webp)$/i.test(file.originalname || '');
        if (!isValidImageMime && !isValidImageExt) {
            throw new BadRequestException('Format berkas gambar harus JPG, PNG, atau WEBP.');
        }

        const canonicalDocType = normalizeDocumentType(explicitDocumentType || jenisDokumenInput);
        const jenisDokumenStored = jenisDokumenInput || canonicalDocType;
        const isPasFoto = isNoOcrDocumentType(canonicalDocType);

        // Cari data pendaftaran berdasarkan pendaftaranId atau userId
        let pendaftaran = await this.prisma.pendaftaran.findUnique({
            where: { id: pendaftaranIdOrUserId },
        });

        if (!pendaftaran) {
            pendaftaran = await this.prisma.pendaftaran.findUnique({
                where: { userId: pendaftaranIdOrUserId },
            });
        }

        if (!pendaftaran) {
            throw new NotFoundException('Data pendaftaran tidak ditemukan. Pastikan Anda telah melengkapi biodata pendaftaran.');
        }

        let teksEkstraksi = isPasFoto ? '' : (confirmedText || '');
        let rawParsedFromUser: any = null;

        if (!isPasFoto && confirmedParsedData) {
            try {
                rawParsedFromUser = typeof confirmedParsedData === 'string'
                    ? JSON.parse(confirmedParsedData)
                    : confirmedParsedData;
            } catch {
                rawParsedFromUser = null;
            }
        }

        // Hanya jalankan OCR jika BUKAN Pas Foto dan belum ada data terstruktur dari preview
        if (!isPasFoto && (!teksEkstraksi || !rawParsedFromUser)) {
            try {
                const ocrResult = await this.aiIntegrationService.scanDocument(
                    file,
                    canonicalDocType === 'KK' ? pendaftaran.nik : undefined,
                    canonicalDocType,
                );
                if (!teksEkstraksi) teksEkstraksi = ocrResult?.text || '';
                if (!rawParsedFromUser) {
                    rawParsedFromUser = parseDocumentByType(
                        canonicalDocType,
                        teksEkstraksi,
                        ocrResult?.parsed_data,
                        canonicalDocType === 'KK' ? pendaftaran.nik : undefined,
                    );
                }
            } catch (error) {
                console.warn('Layanan OCR Python offline atau gagal:', (error as any)?.message);
            }
        }

        // Sanitasi strictly sesuai skema field documentType (tanpa bocoran field KK ke dokumen lain)
        const structuredExtractedData = isPasFoto
            ? null
            : sanitizeExtractedDataForType(
                canonicalDocType,
                rawParsedFromUser || parseDocumentByType(canonicalDocType, teksEkstraksi, null, pendaftaran.nik),
            );

        // Hitung status validasi dokumen berdasarkan jenis dokumen
        let statusValidasi: 'PENDING' | 'VALID' | 'INVALID' = 'PENDING';
        const nikPendaftar = pendaftaran.nik.replace(/[\s\W_]+/g, '');
        const nikToCompare = (
            confirmedNik ||
            (structuredExtractedData as any)?.nik ||
            this.extractPotentialNik(teksEkstraksi) ||
            ''
        ).replace(/[\s\W_]+/g, '');

        if (isPasFoto) {
            // Pas Foto tanpa OCR: validasi format & ukuran file gambar formal saja
            statusValidasi = file.size > 0 && file.size <= 5 * 1024 * 1024 ? 'PENDING' : 'INVALID';
        } else if (canonicalDocType === 'KK') {
            let teksBersihOCR = teksEkstraksi.replace(/[\s\W_]+/g, '').toUpperCase()
                .replace(/O/g, '0')
                .replace(/I/g, '1')
                .replace(/L/g, '1')
                .replace(/B/g, '8')
                .replace(/S/g, '5')
                .replace(/Z/g, '2')
                .replace(/G/g, '6')
                .replace(/A/g, '4');
            const isNikCocok = (nikToCompare && nikToCompare === nikPendaftar) || teksBersihOCR.includes(nikPendaftar);
            statusValidasi = isNikCocok ? 'VALID' : 'INVALID';
        } else if (canonicalDocType === 'KARTU_PELAJAR') {
            const hasKartuFields = Boolean(
                structuredExtractedData?.nama && structuredExtractedData?.nis_nisn,
            );
            statusValidasi = hasKartuFields || teksEkstraksi.length > 20 ? 'VALID' : 'PENDING';
        } else if (canonicalDocType === 'SKL_IJAZAH') {
            const hasSklFields = Boolean(
                structuredExtractedData?.nama_lengkap &&
                (structuredExtractedData?.nomor_ijazah_nasional || structuredExtractedData?.nisn),
            );
            statusValidasi = hasSklFields || teksEkstraksi.length > 20 ? 'VALID' : 'PENDING';
        } else if (canonicalDocType === 'AKTA_KELAHIRAN') {
            const isNikMatch = nikToCompare && nikToCompare === nikPendaftar;
            const hasAktaFields = Boolean(
                structuredExtractedData?.nama_lengkap && structuredExtractedData?.nama_orang_tua,
            );
            statusValidasi = isNikMatch || hasAktaFields || teksEkstraksi.length > 20 ? 'VALID' : 'PENDING';
        } else if (canonicalDocType === 'KIP') {
            const hasKipFields = Boolean(
                structuredExtractedData?.nomor_kartu && structuredExtractedData?.nama_pemegang,
            );
            statusValidasi = hasKipFields || teksEkstraksi.length > 20 ? 'VALID' : 'PENDING';
        } else {
            statusValidasi = teksEkstraksi.length > 10 ? 'VALID' : 'PENDING';
        }

        // Simpan file ke direktori uploads
        const uploadDir = path.join(process.cwd(), 'uploads');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        const safeFilename = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
        const filePath = path.join(uploadDir, safeFilename);
        fs.writeFileSync(filePath, file.buffer);

        const sourceMode = this.normalizeCaptureSource(captureSource);
        const hasiltEkstraksiToSave = isPasFoto
            ? JSON.stringify({
                documentType: 'PAS_FOTO',
                skipOcr: true,
                captureSource: sourceMode,
                fileSizeBytes: file.size,
                mimeType: file.mimetype,
            })
            : JSON.stringify({
                documentType: canonicalDocType,
                text: teksEkstraksi,
                parsed: structuredExtractedData,
                extractedData: structuredExtractedData,
                detectedNik: nikToCompare || null,
                captureSource: sourceMode,
                fileSizeBytes: file.size,
            });

        // Simpan ke database
        const dokumen = await this.prisma.dokumen.create({
            data: {
                pendaftaranId: pendaftaran.id,
                jenisDokumen: jenisDokumenStored,
                documentType: canonicalDocType,
                fileUrl: `/uploads/${safeFilename}`,
                hasiltEkstraksi: hasiltEkstraksiToSave,
                extractedData: structuredExtractedData ? (structuredExtractedData as any) : undefined,
                ocrRawText: isPasFoto ? null : (teksEkstraksi || null),
                status: statusValidasi,
            },
        });

        // Khusus Bukti Transfer Pembayaran
        if (canonicalDocType === 'BUKTI_TRANSFER' || jenisDokumenStored.toLowerCase().includes('bayar')) {
            await this.prisma.pendaftaran.update({
                where: { id: pendaftaran.id },
                data: {
                    buktiPembayaran: `/uploads/${safeFilename}`,
                    statusPembayaran: 'MENUNGGU_VERIFIKASI',
                },
            });
        }

        // Cek apakah seluruh 5 berkas wajib di dropdown sudah diunggah dan ada dokumen identitas yang VALID
        const requiredCanonicalTypes = ['KK', 'KARTU_PELAJAR', 'SKL_IJAZAH', 'PAS_FOTO', 'AKTA_KELAHIRAN'];
        const allDocsForStudent = await this.prisma.dokumen.findMany({
            where: { pendaftaranId: pendaftaran.id },
            select: { jenisDokumen: true, documentType: true, status: true },
        });
        const uploadedCanonicalSet = new Set(
            allDocsForStudent.map((d) => normalizeDocumentType(d.documentType || d.jenisDokumen)),
        );
        const hasAllRequiredDocs = requiredCanonicalTypes.every((docType) =>
            uploadedCanonicalSet.has(docType),
        );
        const hasValidIdentityDoc = allDocsForStudent.some((d) => {
            const norm = normalizeDocumentType(d.documentType || d.jenisDokumen);
            return d.status === 'VALID' && (norm === 'KK' || norm === 'KARTU_PELAJAR' || norm === 'AKTA_KELAHIRAN');
        });

        if (hasAllRequiredDocs && hasValidIdentityDoc) {
            await this.prisma.pendaftaran.update({
                where: { id: pendaftaran.id },
                data: {
                    status: 'VALID',
                    catatanVerifikasi: `Seluruh 5 berkas wajib telah lengkap dan dokumen identitas terverifikasi oleh sistem OCR (NIK: ${nikPendaftar}).`,
                },
            });
        }

        return {
            message: !hasAllRequiredDocs
                ? isPasFoto
                    ? `Pas Foto berhasil diunggah tanpa OCR! Lanjutkan mengunggah sisa berkas wajib pada dropdown.`
                    : statusValidasi === 'VALID'
                        ? `Dokumen ${jenisDokumenStored} berhasil disimpan & tervalidasi OCR! Lanjutkan mengunggah sisa berkas wajib pada dropdown.`
                        : `Dokumen ${jenisDokumenStored} berhasil disimpan! Lanjutkan mengunggah sisa berkas wajib pada dropdown.`
                : isPasFoto || statusValidasi !== 'VALID'
                    ? `Dokumen ${jenisDokumenStored} berhasil disimpan, seluruh 5 berkas wajib telah diunggah.`
                    : `Dokumen ${jenisDokumenStored} valid dan seluruh 5 berkas wajib telah lengkap!`,
            status: statusValidasi,
            documentType: canonicalDocType,
            data: dokumen,
            teksEkstraksi,
            parsedData: structuredExtractedData,
            extractedData: structuredExtractedData,
        };
    }
}
