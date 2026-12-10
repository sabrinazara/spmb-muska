import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AiIntegrationService } from '../ai-integration/ai-integration.service';
import { Express } from 'express';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class DokumenService {
    constructor(
        private prisma: PrismaService,
        private aiIntegrationService: AiIntegrationService,
    ) { }

    private extractPotentialNik(text: string): string | null {
        // Cari urutan 16 digit angka
        const match = text.match(/\b\d{16}\b/);
        if (match) return match[0];

        // Cari pola NIK dengan normalisasi OCR (misal huruf O/I/L yang terbaca)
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

    async scanPreview(file: Express.Multer.File, studentNik?: string, captureSource?: string) {
        if (!file) {
            throw new BadRequestException('Berkas gambar tidak ditemukan');
        }

        const sourceMode = this.normalizeCaptureSource(captureSource);
        let teksEkstraksi = '';
        let ocrResult: any = null;
        let ocrError = false;

        try {
            ocrResult = await this.aiIntegrationService.scanDocument(file, studentNik);
            teksEkstraksi = ocrResult?.text || '';
            if (ocrResult?.error) {
                ocrError = true;
            }
        } catch (error) {
            ocrError = true;
            console.warn('Layanan OCR Python/HF gagal merespons:', (error as any)?.message);
        }

        const rawParsed = ocrResult?.parsed_data || {};
        const detectedNik = ocrResult?.detectedNik || rawParsed?.nik || this.extractPotentialNik(teksEkstraksi) || studentNik || null;

        // Ensure tempat_tanggal_lahir is built if tempat_lahir / tanggal_lahir exist
        const parsed = {
            ...rawParsed,
            nik: detectedNik && detectedNik !== '-' ? detectedNik : (studentNik || ''),
            tempat_tanggal_lahir: rawParsed.tempat_tanggal_lahir && rawParsed.tempat_tanggal_lahir !== '-'
                ? rawParsed.tempat_tanggal_lahir
                : [rawParsed.tempat_lahir, rawParsed.tanggal_lahir].filter((v) => v && v !== '-').join(', '),
            no_kk: rawParsed.no_kk && rawParsed.no_kk !== '-' ? rawParsed.no_kk : (rawParsed.nomor_kk && rawParsed.nomor_kk !== '-' ? rawParsed.nomor_kk : ''),
            pekerjaan: rawParsed.pekerjaan && rawParsed.pekerjaan !== '-' ? rawParsed.pekerjaan : 'PELAJAR / MAHASISWA',
        };

        const hasExtractedText = teksEkstraksi.trim().length > 0;
        const ocrStatus = ocrError || (!hasExtractedText && ocrResult?.confidence === 'LOW')
            ? 'OFFLINE'
            : hasExtractedText
                ? 'SUCCESS'
                : 'PARTIAL';

        return {
            filename: file.originalname,
            fileSizeBytes: file.size,
            captureSource: sourceMode,
            text: teksEkstraksi,
            detectedNik: detectedNik && detectedNik !== '-' ? detectedNik : null,
            parsed: parsed,
            parsedData: parsed,
            confidence: ocrResult?.confidence || 'MEDIUM',
            ocrStatus,
        };
    }

    async prosesUploadDokumen(
        file: Express.Multer.File,
        pendaftaranIdOrUserId: string,
        jenisDokumen: string,
        confirmedNik?: string,
        confirmedText?: string,
        confirmedParsedData?: string | any,
        captureSource?: string,
    ) {
        if (!file) {
            throw new BadRequestException('Berkas dokumen wajib diunggah');
        }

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

        // Ekstraksi OCR jika confirmedText belum ada
        let teksEkstraksi = confirmedText || '';
        let parsedDataObj: any = null;

        if (confirmedParsedData) {
            try {
                parsedDataObj = typeof confirmedParsedData === 'string'
                    ? JSON.parse(confirmedParsedData)
                    : confirmedParsedData;
            } catch {
                parsedDataObj = null;
            }
        }

        if (!teksEkstraksi || !parsedDataObj) {
            try {
                const ocrResult = await this.aiIntegrationService.scanDocument(file);
                if (!teksEkstraksi) teksEkstraksi = ocrResult?.text || '';
                if (!parsedDataObj) parsedDataObj = ocrResult?.parsed_data || null;
            } catch (error) {
                console.warn('Layanan OCR Python offline atau gagal:', (error as any)?.message);
            }
        }

        // Validasi KTP / KK dengan NIK Pendaftar
        let statusValidasi: 'PENDING' | 'VALID' | 'INVALID' = 'PENDING';

        const nikPendaftar = pendaftaran.nik.replace(/[\s\W_]+/g, '');
        const nikToCompare = (
            confirmedNik ||
            parsedDataObj?.nik ||
            this.extractPotentialNik(teksEkstraksi) ||
            ''
        ).replace(/[\s\W_]+/g, '');

        const docUpper = jenisDokumen.toUpperCase();
        const isIdentityDoc = docUpper.includes('KTP') || docUpper.includes('KK') || docUpper.includes('PELAJAR') || docUpper.includes('KIA');

        if (isIdentityDoc) {
            let teksBersihOCR = teksEkstraksi.replace(/[\s\W_]+/g, '').toUpperCase();
            teksBersihOCR = teksBersihOCR
                .replace(/O/g, '0')
                .replace(/I/g, '1')
                .replace(/L/g, '1')
                .replace(/B/g, '8')
                .replace(/S/g, '5')
                .replace(/Z/g, '2')
                .replace(/G/g, '6')
                .replace(/A/g, '4');

            const isNikCocok = (nikToCompare && nikToCompare === nikPendaftar) || teksBersihOCR.includes(nikPendaftar);
            // Untuk Kartu Pelajar / KIA, jika teks terbaca dan ada nama siswa atau NIK cocok
            const isKartuPelajarValid = docUpper.includes('PELAJAR') && (teksEkstraksi.length > 20 || isNikCocok);
            statusValidasi = (isNikCocok || isKartuPelajarValid) ? 'VALID' : 'INVALID';
        } else {
            // Untuk Ijazah / SKL / Akta jika terisi teks kita anggap PENDING/VALID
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

        // Simpan payload ekstraksi berstruktur (JSON) ke database
        const sourceMode = this.normalizeCaptureSource(captureSource);
        const hasiltEkstraksiToSave = JSON.stringify({
            text: teksEkstraksi,
            parsed: parsedDataObj,
            detectedNik: nikToCompare || null,
            captureSource: sourceMode,
            fileSizeBytes: file.size,
        });

        // Simpan ke database
        const dokumen = await this.prisma.dokumen.create({
            data: {
                pendaftaranId: pendaftaran.id,
                jenisDokumen: jenisDokumen,
                fileUrl: `/uploads/${safeFilename}`,
                hasiltEkstraksi: hasiltEkstraksiToSave,
                status: statusValidasi,
            },
        });

        // Khusus Bukti Transfer Pembayaran
        if (jenisDokumen.toUpperCase() === 'BUKTI_TRANSFER' || jenisDokumen.toLowerCase().includes('bayar')) {
            await this.prisma.pendaftaran.update({
                where: { id: pendaftaran.id },
                data: {
                    buktiPembayaran: `/uploads/${safeFilename}`,
                    statusPembayaran: 'MENUNGGU_VERIFIKASI',
                },
            });
        }

        // Cek apakah seluruh 5 berkas wajib di dropdown sudah diunggah dan ada dokumen identitas yang VALID
        const requiredDocTypes = ['KK', 'KIA_KARTU_PELAJAR', 'SKL_IJAZAH', 'PAS_FOTO', 'AKTA'];
        const allDocsForStudent = await this.prisma.dokumen.findMany({
            where: { pendaftaranId: pendaftaran.id },
            select: { jenisDokumen: true, status: true },
        });
        const uploadedJenisSet = new Set(allDocsForStudent.map((d) => d.jenisDokumen));
        const hasAllRequiredDocs = requiredDocTypes.every((docType) => uploadedJenisSet.has(docType));
        const hasValidIdentityDoc = allDocsForStudent.some((d) => {
            const upper = d.jenisDokumen.toUpperCase();
            return d.status === 'VALID' && (upper.includes('KTP') || upper.includes('KK') || upper.includes('PELAJAR') || upper.includes('KIA'));
        });

        // Otomatis perbarui status Pendaftaran menjadi VALID hanya bila seluruh berkas wajib telah lengkap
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
                ? statusValidasi === 'VALID'
                    ? `Dokumen ${jenisDokumen} berhasil disimpan & tervalidasi OCR! Lanjutkan mengunggah sisa berkas wajib pada dropdown.`
                    : `Dokumen ${jenisDokumen} berhasil disimpan! Lanjutkan mengunggah sisa berkas wajib pada dropdown.`
                : statusValidasi === 'VALID'
                    ? `Dokumen ${jenisDokumen} valid dan seluruh 5 berkas wajib telah lengkap!`
                    : `Dokumen ${jenisDokumen} berhasil disimpan, seluruh 5 berkas wajib menunggu verifikasi panitia.`,
            status: statusValidasi,
            data: dokumen,
            teksEkstraksi,
            parsedData: parsedDataObj,
        };
    }
}