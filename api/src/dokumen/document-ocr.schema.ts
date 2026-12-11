export type CanonicalDocumentType =
    | 'KK'
    | 'KARTU_PELAJAR'
    | 'SKL_IJAZAH'
    | 'AKTA_KELAHIRAN'
    | 'KIP'
    | 'PAS_FOTO';

export interface KartuKeluargaExtractedData {
    no_kk: string;
    nik: string;
    nama: string;
    tempat_tanggal_lahir: string;
    jenis_kelamin: string;
    alamat: string;
    rt_rw: string;
    kel_desa: string;
    kecamatan: string;
    agama: string;
    pekerjaan: string;
}

export interface KartuPelajarExtractedData {
    nama: string;
    tempat_tanggal_lahir: string;
    jenis_kelamin: string;
    alamat: string;
    nis_nisn: string;
}

export interface SklIjazahExtractedData {
    nomor_ijazah_nasional: string;
    nama_satuan_pendidikan: string;
    npsn: string;
    nama_lengkap: string;
    tempat_tanggal_lahir: string;
    nisn: string;
    pernyataan_kelulusan: string;
    tempat_tanggal_penerbitan: string;
}

export interface AktaKelahiranExtractedData {
    nama_lengkap: string;
    tempat_tanggal_lahir: string;
    jenis_kelamin: string;
    status_kewarganegaraan: string;
    nik: string;
    nama_orang_tua: string;
}

export interface KipExtractedData {
    nama_pemegang: string;
    tanggal_lahir: string;
    nisn: string;
    jenis_kelamin: string;
    nama_ibu_wali: string;
    nama_ayah_wali: string;
    alamat: string;
    nomor_kartu: string;
}

export type StructuredExtractedData =
    | KartuKeluargaExtractedData
    | KartuPelajarExtractedData
    | SklIjazahExtractedData
    | AktaKelahiranExtractedData
    | KipExtractedData;

export function normalizeDocumentType(rawType?: string | null): CanonicalDocumentType | string {
    const upper = (rawType || '').trim().toUpperCase().replace(/[\s-]+/g, '_');

    if (!upper) return 'KK';
    if (upper === 'PAS_FOTO' || upper === 'FOTO' || upper === 'PASFOTO') {
        return 'PAS_FOTO';
    }
    if (
        upper === 'KARTU_PELAJAR' ||
        upper === 'KIA_KARTU_PELAJAR' ||
        upper === 'KIA' ||
        upper.includes('PELAJAR')
    ) {
        return 'KARTU_PELAJAR';
    }
    if (
        upper === 'SKL_IJAZAH' ||
        upper === 'SKL' ||
        upper === 'IJAZAH' ||
        upper === 'IJAZAH_SMP' ||
        upper.includes('IJAZAH') ||
        upper.includes('SKL')
    ) {
        return 'SKL_IJAZAH';
    }
    if (upper === 'AKTA_KELAHIRAN' || upper === 'AKTA' || upper.includes('AKTA')) {
        return 'AKTA_KELAHIRAN';
    }
    if (upper === 'KIP' || upper === 'KARTU_INDONESIA_PINTAR' || upper === 'KIP_K') {
        return 'KIP';
    }
    if (upper === 'KK' || upper === 'KARTU_KELUARGA' || upper === 'KTP') {
        return 'KK';
    }
    return upper;
}

export function isNoOcrDocumentType(rawType?: string | null): boolean {
    return normalizeDocumentType(rawType) === 'PAS_FOTO';
}

const cleanVal = (value: unknown): string => {
    if (value === null || value === undefined) return '';
    const s = String(value).replace(/\s+/g, ' ').trim();
    if (!s || s === '-' || s.toLowerCase() === 'null' || s.toLowerCase() === 'undefined') {
        return '';
    }
    return s;
};

const pickFirstClean = (...values: unknown[]): string => {
    for (const v of values) {
        const cleaned = cleanVal(v);
        if (cleaned) return cleaned;
    }
    return '';
};

const extract16Digits = (text: string): string[] => {
    const matches = (text || '').match(/\b\d{16}\b/g);
    return matches ? Array.from(new Set(matches)) : [];
};

const extractPotentialNikFromText = (text: string): string => {
    const exact = text.match(/\b\d{16}\b/);
    if (exact) return exact[0];

    let normalized = (text || '').replace(/[\s\W_]+/g, '').toUpperCase();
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
    return normMatch ? normMatch[0] : '';
};

const splitLines = (text: string): string[] =>
    (text || '')
        .split(/\r?\n/)
        .map((l) => l.replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').trim())
        .filter(Boolean);

const findLineAfterLabel = (
    lines: string[],
    labelRegex: RegExp,
    excludeRegex?: RegExp,
): string => {
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (excludeRegex && excludeRegex.test(line)) continue;
        const m = line.match(labelRegex);
        if (m) {
            const after = line.slice((m.index || 0) + m[0].length).replace(/^[\s:=.\-~]+/, '').trim();
            if (after && after.length >= 2) {
                return after;
            }
            const next = lines[i + 1];
            if (next && !/^[:=~.\-]+$/.test(next) && (!excludeRegex || !excludeRegex.test(next))) {
                return next.replace(/^[\s:=.\-~]+/, '').trim();
            }
        }
    }
    return '';
};

const normalizeGender = (raw: string): string => {
    const u = (raw || '').toUpperCase();
    if (!u) return '';
    if (u.includes('PEREMPUAN') || u.includes('WANITA') || /^P\b/.test(u.trim())) {
        return 'Perempuan';
    }
    if (u.includes('LAKI') || u.includes('PRIA') || /^L\b/.test(u.trim())) {
        return 'Laki-laki';
    }
    return cleanVal(raw);
};

const cleanPersonName = (raw: string): string => {
    return (raw || '')
        .replace(/[^A-Za-zÀ-ÿ\s.',`\-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
};

const KIP_NOISE_WORDS = new Set([
    'KIP', 'KIPK', 'KULIAH', 'DIGITAL', 'KARTU', 'INDONESIA', 'PINTAR', 'PROGRAM',
    'KEMENTERIAN', 'KEMENDIKBUD', 'KEMENDIKBUDRISTEK', 'KEMDIKBUD', 'KEMDIKBUDRISTEK',
    'KEMDIKTISAINTEK', 'PENDIDIKAN', 'KEBUDAYAAN', 'RISET', 'TEKNOLOGI', 'SAINS',
    'PUSLAPDIK', 'PUSAT', 'PEMBIAYAAN', 'ASESMEN', 'HOTLINE', 'REPUBLIK', 'PEMERINTAH',
    'SISWA', 'MAHASISWA', 'PELAJAR', 'PESERTA', 'SEKOLAH', 'PERGURUAN', 'TINGGI',
    'NOMOR', 'KODE', 'REGISTRASI', 'PENDAFTARAN', 'BERLAKU', 'MASA', 'TAHUN', 'PERIODE',
    'TERDAFTAR', 'NISN', 'NIK', 'TANDA', 'IDENTITAS', 'PEMEGANG', 'PENERIMA', 'ASAL', 'NAMA',
]);

const isNoisePersonName = (candidate: string, ignoreCode?: string): boolean => {
    const trimmed = cleanPersonName(candidate);
    if (!trimmed || trimmed.length < 3) return true;
    if (/\d|@|http|www\.|\.go\.id|\.sch\.id|\.co\.id|\.com/i.test(candidate)) return true;

    const words = trimmed.toUpperCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return true;
    if (words.some((w) => KIP_NOISE_WORDS.has(w))) return true;

    const alphaCode = (ignoreCode || '').replace(/[^A-Z]/gi, '').toUpperCase();
    if (alphaCode.length >= 4 && words.some((w) => w === alphaCode || w.includes(alphaCode))) {
        return true;
    }
    if (words.some((w) => w.length >= 4 && !/[AEIOU]/.test(w))) {
        return true;
    }
    return false;
};

export function parseDocumentByType(
    documentTypeInput: string,
    rawText: string,
    rawParsedInput?: Record<string, any> | null,
    studentNik?: string | null,
): StructuredExtractedData | null {
    const docType = normalizeDocumentType(documentTypeInput);
    if (docType === 'PAS_FOTO') {
        return null;
    }

    const rawParsed = rawParsedInput && typeof rawParsedInput === 'object' ? rawParsedInput : {};
    const text = rawText || '';
    const upperText = text.toUpperCase();
    const lines = splitLines(text);

    // 1. KARTU PELAJAR
    if (docType === 'KARTU_PELAJAR') {
        const nisMatch =
            text.match(/\b(?:NISN\s*\/\s*NIS|NIS\s*\/\s*NISN|NISN|NIS|NO\.?\s*INDUK(?:\s*SISWA)?)\s*[:=~.\-]*\s*([0-9][0-9\s\/\-]{4,24})/i) ||
            text.match(/\b(\d{4,6}\s*\/\s*\d{10}|\d{10})\b/);
        const extractedNisNisn = pickFirstClean(
            rawParsed.nis_nisn,
            nisMatch?.[1]?.replace(/\s+/g, ''),
            rawParsed.nisn && rawParsed.nis ? `${rawParsed.nis}/${rawParsed.nisn}` : '',
            rawParsed.nisn,
            rawParsed.nis,
        );

        const extractedNama = pickFirstClean(
            findLineAfterLabel(
                lines,
                /\bNAMA(?:\s*(?:LENGKAP|SISWA|PESERTA\s*DIDIK|PELAJAR))?\b/i,
                /(?:SEKOLAH|KEPALA|ORTU|ORANG\s*TUA|AYAH|IBU|KOTA|KABUPATEN|DESA)/i,
            ),
            rawParsed.nama_lengkap,
            rawParsed.nama,
        );

        const ttlLine = findLineAfterLabel(
            lines,
            /\b(?:TTL|TEMPAT(?:\s*(?:,|\/|DAN)\s*|\s+)T(?:GL|ANGGAL)\.?\s*LAHIR|TPT\s*\/\s*TGL\.?\s*LAHIR)\b/i,
        );
        const extractedTtl = pickFirstClean(
            rawParsed.tempat_tanggal_lahir,
            ttlLine,
            [cleanVal(rawParsed.tempat_lahir), cleanVal(rawParsed.tanggal_lahir)].filter(Boolean).join(', '),
        );

        const jkRaw = pickFirstClean(
            findLineAfterLabel(lines, /\b(?:JENIS\s*KELAMIN|J\.?\s*K\.?|KELAMIN)\b/i),
            rawParsed.jenis_kelamin,
            upperText.includes('PEREMPUAN') ? 'Perempuan' : upperText.includes('LAKI') ? 'Laki-laki' : '',
        );

        const extractedAlamat = pickFirstClean(
            findLineAfterLabel(lines, /\bALAMAT(?:\s*(?:SISWA|RUMAH|TINGGAL))?\b/i, /(?:SEKOLAH|WEBSITE|EMAIL)/i),
            rawParsed.alamat,
        );

        return {
            nama: cleanPersonName(extractedNama) || extractedNama,
            tempat_tanggal_lahir: extractedTtl,
            jenis_kelamin: normalizeGender(jkRaw),
            alamat: extractedAlamat,
            nis_nisn: extractedNisNisn,
        };
    }

    // 2. SKL / IJAZAH SMP
    if (docType === 'SKL_IJAZAH') {
        const ninMatch =
            text.match(/(?:NOMOR\s+IJAZAH\s+NASIONAL|NO\.?\s*IJAZAH\s+NASIONAL|NO\.?\s*IJAZAH|IJAZAH\s+NO\.?|NIN|NOMOR\s+SKL|NO\.?\s*SURAT)\s*[:=~.\-#]*\s*([A-Z0-9][A-Z0-9\-\/\. ]{4,30})/i) ||
            text.match(/\b((?:DN|LN|M|SKL)[-\/][A-Z0-9\-\/]{5,25})\b/i);

        let satuanPendidikan = findLineAfterLabel(
            lines,
            /\b(?:NAMA\s+SATUAN\s+PENDIDIKAN|SATUAN\s+PENDIDIKAN|ASAL\s+SEKOLAH|SEKOLAH\s+ASAL)\b/i,
        );
        if (!satuanPendidikan) {
            const schoolLine = lines.find((l) =>
                /\b(?:SMP|SMPN|MTS|MTSN|PKBM)\s+[A-Za-z0-9]/i.test(l) &&
                !/SURAT\s+KETERANGAN\s+LULUS|IJAZAH|KEMENTERIAN/i.test(l),
            );
            if (schoolLine) {
                satuanPendidikan = schoolLine.replace(/^(?:NAMA\s+SEKOLAH|SEKOLAH)\s*[:\-]?\s*/i, '').trim();
            }
        }

        const npsnMatch = text.match(/\b(?:NPSN|NOMOR\s+POKOK\s+SEKOLAH\s+NASIONAL)\s*[:=~.\-]*\s*(\d{8})\b/i);
        const nisnMatch = text.match(/\b(?:NISN|NOMOR\s+INDUK\s+SISWA\s+NASIONAL)\s*[:=~.\-]*\s*(\d{8,12})\b/i);

        const namaLengkap = pickFirstClean(
            findLineAfterLabel(
                lines,
                /\bNAMA(?:\s*(?:LENGKAP|PESERTA\s*DIDIK|SISWA))?\b/i,
                /(?:SATUAN\s+PENDIDIKAN|SEKOLAH|KEPALA|ORTU|ORANG\s*TUA|AYAH|IBU|WALI)/i,
            ),
            rawParsed.nama_lengkap,
            rawParsed.nama,
        );

        const ttlLine = findLineAfterLabel(
            lines,
            /\b(?:TEMPAT(?:\s*(?:,|\/|DAN)\s*|\s+)T(?:GL|ANGGAL)\.?\s*LAHIR|TTL)\b/i,
        );
        const extractedTtl = pickFirstClean(
            rawParsed.tempat_tanggal_lahir,
            ttlLine,
            [cleanVal(rawParsed.tempat_lahir), cleanVal(rawParsed.tanggal_lahir)].filter(Boolean).join(', '),
        );

        let pernyataanKelulusan = cleanVal(rawParsed.pernyataan_kelulusan);
        if (!pernyataanKelulusan) {
            const gradLineIdx = lines.findIndex((l) =>
                /\b(?:DINYATAKAN\s+LULUS|TELAH\s+LULUS|LULUS\s+DARI|BERSTATUS\s+LULUS)\b/i.test(l),
            );
            if (gradLineIdx >= 0) {
                pernyataanKelulusan = lines[gradLineIdx];
            } else if (/\bLULUS\b/i.test(text)) {
                pernyataanKelulusan = 'LULUS';
            }
        }

        let tempatTanggalPenerbitan = cleanVal(rawParsed.tempat_tanggal_penerbitan);
        if (!tempatTanggalPenerbitan) {
            const issuedMatch = text.match(
                /([A-Za-z][A-Za-z\s.]{2,30},\s*\d{1,2}\s+(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s+\d{4})/i,
            );
            if (issuedMatch?.[1]) {
                tempatTanggalPenerbitan = issuedMatch[1].trim();
            } else {
                tempatTanggalPenerbitan = findLineAfterLabel(
                    lines,
                    /\b(?:DITERBITKAN\s+DI|TANGGAL\s+TERBIT|TGL\.?\s*TERBIT|TEMPAT.*TANGGAL.*PENERBITAN)\b/i,
                );
            }
        }

        return {
            nomor_ijazah_nasional: pickFirstClean(rawParsed.nomor_ijazah_nasional, ninMatch?.[1]),
            nama_satuan_pendidikan: pickFirstClean(rawParsed.nama_satuan_pendidikan, satuanPendidikan, rawParsed.sekolah_asal),
            npsn: pickFirstClean(rawParsed.npsn, npsnMatch?.[1]),
            nama_lengkap: cleanPersonName(namaLengkap) || namaLengkap,
            tempat_tanggal_lahir: extractedTtl,
            nisn: pickFirstClean(rawParsed.nisn, nisnMatch?.[1]),
            pernyataan_kelulusan: pernyataanKelulusan,
            tempat_tanggal_penerbitan: tempatTanggalPenerbitan,
        };
    }

    // 3. AKTA KELAHIRAN
    if (docType === 'AKTA_KELAHIRAN') {
        const nikMatch = text.match(/\b(?:NIK|NOMOR\s+INDUK\s+KEPENDUDUKAN)\s*[:=~.\-]*\s*(\d{16})\b/i);
        const extractedNik = pickFirstClean(
            rawParsed.nik,
            nikMatch?.[1],
            extract16Digits(text)[0],
            extractPotentialNikFromText(text),
        );

        let namaLengkap = pickFirstClean(
            rawParsed.nama_lengkap,
            findLineAfterLabel(
                lines,
                /\bNAMA(?:\s*(?:LENGKAP|ANAK))?\b/i,
                /(?:AYAH|IBU|ORANG\s*TUA|KEPALA|DINAS|PEJABAT)/i,
            ),
        );
        if (!namaLengkap) {
            const aktaNameMatch = text.match(
                /(?:BERNAMA|YANG\s+DIBERI\s+NAMA)\s*[:\-]?\s*([A-Z][A-Z\s.'`]{2,60}?)(?:\s+(?:ANAK|DARI|LAHIR|PADA)|\n|$)/i,
            );
            if (aktaNameMatch?.[1]) {
                namaLengkap = aktaNameMatch[1].trim();
            }
        }
        if (!namaLengkap) {
            namaLengkap = cleanVal(rawParsed.nama);
        }

        let ttl = pickFirstClean(
            rawParsed.tempat_tanggal_lahir,
            findLineAfterLabel(lines, /\b(?:TEMPAT(?:\s*(?:,|\/|DAN)\s*|\s+)T(?:GL|ANGGAL)\.?\s*LAHIR|TTL)\b/i),
            [cleanVal(rawParsed.tempat_lahir), cleanVal(rawParsed.tanggal_lahir)].filter(Boolean).join(', '),
        );
        if (!ttl) {
            const aktaTtlMatch = text.match(
                /(?:DI\s+([A-Za-z\s]{2,30})[,\s]+(?:PADA\s+)?TANGGAL\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4}|\d{1,2}[-\/]\d{1,2}[-\/]\d{4}))/i,
            );
            if (aktaTtlMatch) {
                ttl = `${aktaTtlMatch[1].trim()}, ${aktaTtlMatch[2].trim()}`;
            }
        }

        const jkRaw = pickFirstClean(
            rawParsed.jenis_kelamin,
            findLineAfterLabel(lines, /\b(?:JENIS\s*KELAMIN|KELAMIN)\b/i),
            /ANAK\s+PEREMPUAN|PEREMPUAN/i.test(text)
                ? 'Perempuan'
                : /ANAK\s+LAKI[-\s]*LAKI|LAKI[-\s]*LAKI/i.test(text)
                    ? 'Laki-laki'
                    : '',
        );

        let statusKewarganegaraan = pickFirstClean(
            rawParsed.status_kewarganegaraan,
            rawParsed.kewarganegaraan,
            findLineAfterLabel(lines, /\b(?:STATUS\s+KEWARGANEGARAAN|KEWARGANEGARAAN|WARGA\s+NEGARA)\b/i),
        );
        if (!statusKewarganegaraan) {
            if (/WARGA\s+NEGARA\s+INDONESIA|\bWNI\b/i.test(text)) {
                statusKewarganegaraan = 'Warga Negara Indonesia (WNI)';
            } else if (/WARGA\s+NEGARA\s+ASING|\bWNA\b/i.test(text)) {
                statusKewarganegaraan = 'Warga Negara Asing (WNA)';
            }
        }

        let namaOrangTua = cleanVal(rawParsed.nama_orang_tua);
        if (!namaOrangTua) {
            const labeledOrtu = findLineAfterLabel(lines, /\b(?:NAMA\s+ORANG\s*TUA|ORANG\s*TUA)\b/i);
            const ayahLine = findLineAfterLabel(lines, /\b(?:NAMA\s+AYAH(?:\s*KANDUNG)?|AYAH)\b/i);
            const ibuLine = findLineAfterLabel(lines, /\b(?:NAMA\s+IBU(?:\s*KANDUNG)?|IBU)\b/i);
            const pasanganMatch = text.match(
                /(?:PASANGAN\s+SUAMI\s+ISTER?I|ANAK\s+DARI)\s+([A-Z][A-Z\s.'`]{2,45})\s+(?:DAN|DENGAN)\s+([A-Z][A-Z\s.'`]{2,45})/i,
            );
            const singleIbuMatch = text.match(
                /(?:DARI\s+SEORANG\s+IBU(?:\s+BERNAMA)?)\s*[:\-]?\s*([A-Z][A-Z\s.'`]{2,50}?)(?:\n|\.|PADA|$)/i,
            );

            if (labeledOrtu) {
                namaOrangTua = labeledOrtu;
            } else if (ayahLine || ibuLine) {
                namaOrangTua = [
                    ayahLine ? `Ayah: ${cleanPersonName(ayahLine) || ayahLine}` : '',
                    ibuLine ? `Ibu: ${cleanPersonName(ibuLine) || ibuLine}` : '',
                ]
                    .filter(Boolean)
                    .join(' & ');
            } else if (pasanganMatch) {
                namaOrangTua = `${cleanPersonName(pasanganMatch[1])} & ${cleanPersonName(pasanganMatch[2])}`;
            } else if (singleIbuMatch?.[1]) {
                namaOrangTua = `Ibu: ${cleanPersonName(singleIbuMatch[1]) || singleIbuMatch[1].trim()}`;
            }
        }

        return {
            nama_lengkap: cleanPersonName(namaLengkap) || namaLengkap,
            tempat_tanggal_lahir: ttl,
            jenis_kelamin: normalizeGender(jkRaw),
            status_kewarganegaraan: statusKewarganegaraan,
            nik: extractedNik,
            nama_orang_tua: namaOrangTua,
        };
    }

    // 4. KIP (KARTU INDONESIA PINTAR)
    if (docType === 'KIP') {
        let nomorKartu = cleanVal(rawParsed.nomor_kartu);
        if (!nomorKartu) {
            const labeledMatch = upperText.match(
                /(?:NO\.?[ ]*KIP|NOMOR[ ]*KIP|KODE[ ]*KIP|KIP[ ]*NO\.?|NO\.?[ ]*KARTU|NOMOR[ ]*KARTU|KIPK|KIP-K)[ ]*[:=\-#.]*[ ]*([A-Z0-9][A-Z0-9\- ]{4,22})/,
            );
            if (labeledMatch?.[1]) {
                const candidate = labeledMatch[1].trim().replace(/[ ]+/g, '');
                if (candidate.length >= 5 && /[0-9]/.test(candidate)) {
                    nomorKartu = candidate;
                }
            }
        }
        if (!nomorKartu) {
            const longDigits = (upperText.match(/\b\d{6,16}\b/g) || []).filter(
                (d) => !/^(19|20)\d{2}$/.test(d),
            );
            if (longDigits.length > 0) {
                nomorKartu = longDigits.sort((a, b) => b.length - a.length)[0] || '';
            }
        }
        if (!nomorKartu) {
            const alphanum = upperText.match(/\b(?=[A-Z0-9]{6,8}\b)(?=.*\d)(?=.*[A-Z])[A-Z0-9]+\b/g) || [];
            if (alphanum.length > 0) {
                nomorKartu = alphanum[0] || '';
            }
        }

        const nisnMatch = text.match(/\bNISN\s*[:=~.\-]*\s*(\d{8,12})\b/i);
        const extractedNisn = pickFirstClean(rawParsed.nisn, nisnMatch?.[1]);

        let namaPemegang = cleanVal(rawParsed.nama_pemegang);
        if (!namaPemegang && rawParsed.nama && !isNoisePersonName(rawParsed.nama, nomorKartu)) {
            namaPemegang = cleanPersonName(rawParsed.nama);
        }
        if (!namaPemegang) {
            const labeledName = findLineAfterLabel(
                lines,
                /\bNAMA(?:\s*(?:PEMEGANG|PENERIMA|SISWA|MAHASISWA|LENGKAP|PESERTA))?\b/i,
                /(?:SEKOLAH|IBU|AYAH|WALI|ORTU|PERGURUAN|ORANG\s*TUA)/i,
            );
            if (labeledName && !isNoisePersonName(labeledName, nomorKartu)) {
                namaPemegang = cleanPersonName(labeledName);
            }
        }
        if (!namaPemegang) {
            for (const line of lines) {
                if (/\d/.test(line)) continue;
                const candidate = cleanPersonName(line);
                const words = candidate.split(/\s+/).filter(Boolean);
                if (words.length >= 2 && words.length <= 5 && candidate.length >= 6 && !isNoisePersonName(candidate, nomorKartu)) {
                    namaPemegang = candidate;
                    break;
                }
            }
        }

        const tglLahir = pickFirstClean(
            rawParsed.tanggal_lahir,
            findLineAfterLabel(lines, /\b(?:TANGGAL\s*LAHIR|TGL\.?\s*LAHIR|LAHIR|TTL)\b/i),
        );

        const jkRaw = pickFirstClean(
            rawParsed.jenis_kelamin,
            findLineAfterLabel(lines, /\b(?:JENIS\s*KELAMIN|KELAMIN|JK)\b/i),
            upperText.includes('PEREMPUAN') ? 'Perempuan' : upperText.includes('LAKI') ? 'Laki-laki' : '',
        );

        const namaIbuWali = pickFirstClean(
            rawParsed.nama_ibu_wali,
            findLineAfterLabel(lines, /\b(?:NAMA\s+IBU(?:\s*(?:\/|DAN|ATAU)?\s*WALI)?|IBU\s*KANDUNG|IBU)\b/i),
        );

        const namaAyahWali = pickFirstClean(
            rawParsed.nama_ayah_wali,
            findLineAfterLabel(lines, /\b(?:NAMA\s+AYAH(?:\s*(?:\/|DAN|ATAU)?\s*WALI)?|AYAH\s*KANDUNG|AYAH)\b/i),
        );

        const alamat = pickFirstClean(
            rawParsed.alamat,
            findLineAfterLabel(lines, /\bALAMAT\b/i),
        );

        return {
            nama_pemegang: namaPemegang,
            tanggal_lahir: tglLahir,
            nisn: extractedNisn,
            jenis_kelamin: normalizeGender(jkRaw),
            nama_ibu_wali: isNoisePersonName(namaIbuWali, nomorKartu) ? '' : cleanPersonName(namaIbuWali) || namaIbuWali,
            nama_ayah_wali: isNoisePersonName(namaAyahWali, nomorKartu) ? '' : cleanPersonName(namaAyahWali) || namaAyahWali,
            alamat,
            nomor_kartu: nomorKartu,
        };
    }

    // 5. DEFAULT / KK (KARTU KELUARGA)
    const detectedNik =
        pickFirstClean(rawParsed.nik, extractPotentialNikFromText(text), studentNik) || '';
    const detectedNoKk = pickFirstClean(
        rawParsed.no_kk,
        rawParsed.nomor_kk,
        findLineAfterLabel(lines, /\b(?:NO\.?\s*KARTU\s*KELUARGA|NO\.?\s*KK|NOMOR\s*KK)\b/i).match(/\d{16}/)?.[0],
        extract16Digits(text).find((n) => n !== detectedNik),
    );

    const ttl = pickFirstClean(
        rawParsed.tempat_tanggal_lahir,
        [cleanVal(rawParsed.tempat_lahir), cleanVal(rawParsed.tanggal_lahir)].filter(Boolean).join(', '),
        findLineAfterLabel(lines, /\b(?:TTL|TEMPAT(?:\s*(?:,|\/|DAN)\s*|\s+)T(?:GL|ANGGAL)\.?\s*LAHIR)\b/i),
    );

    return {
        no_kk: detectedNoKk,
        nik: detectedNik,
        nama: pickFirstClean(
            rawParsed.nama,
            findLineAfterLabel(lines, /\bNAMA(?:\s*(?:LENGKAP|SISWA))?\b/i, /(?:KEPALA\s*KELUARGA|SEKOLAH|IBU|AYAH)/i),
        ),
        tempat_tanggal_lahir: ttl,
        jenis_kelamin: normalizeGender(
            pickFirstClean(
                rawParsed.jenis_kelamin,
                findLineAfterLabel(lines, /\b(?:JENIS\s*KELAMIN|KELAMIN|JK)\b/i),
            ),
        ),
        alamat: pickFirstClean(rawParsed.alamat, findLineAfterLabel(lines, /\bALAMAT\b/i)),
        rt_rw: pickFirstClean(rawParsed.rt_rw, text.match(/\bRT\s*\/?\s*RW\s*[:.]?\s*(\d{1,3}\s*\/\s*\d{1,3})/i)?.[1]?.replace(/\s+/g, '')),
        kel_desa: pickFirstClean(rawParsed.kel_desa, findLineAfterLabel(lines, /\b(?:KEL(?:URAHAN)?\s*\/\s*DESA|DESA|KELURAHAN)\b/i)),
        kecamatan: pickFirstClean(rawParsed.kecamatan, findLineAfterLabel(lines, /\bKECAMATAN\b/i)),
        agama: pickFirstClean(rawParsed.agama, findLineAfterLabel(lines, /\bAGAMA\b/i)),
        pekerjaan: pickFirstClean(rawParsed.pekerjaan, 'PELAJAR / MAHASISWA'),
    };
}

export function sanitizeExtractedDataForType(
    documentTypeInput: string,
    payload: Record<string, any> | null | undefined,
): Record<string, string> | null {
    const docType = normalizeDocumentType(documentTypeInput);
    if (docType === 'PAS_FOTO') return null;

    const src = payload && typeof payload === 'object' ? payload : {};

    switch (docType) {
        case 'KARTU_PELAJAR':
            return {
                nama: cleanVal(src.nama),
                tempat_tanggal_lahir: cleanVal(src.tempat_tanggal_lahir),
                jenis_kelamin: cleanVal(src.jenis_kelamin),
                alamat: cleanVal(src.alamat),
                nis_nisn: cleanVal(src.nis_nisn || src.nisn || src.nis),
            };
        case 'SKL_IJAZAH':
            return {
                nomor_ijazah_nasional: cleanVal(src.nomor_ijazah_nasional),
                nama_satuan_pendidikan: cleanVal(src.nama_satuan_pendidikan),
                npsn: cleanVal(src.npsn),
                nama_lengkap: cleanVal(src.nama_lengkap || src.nama),
                tempat_tanggal_lahir: cleanVal(src.tempat_tanggal_lahir),
                nisn: cleanVal(src.nisn),
                pernyataan_kelulusan: cleanVal(src.pernyataan_kelulusan),
                tempat_tanggal_penerbitan: cleanVal(src.tempat_tanggal_penerbitan),
            };
        case 'AKTA_KELAHIRAN':
            return {
                nama_lengkap: cleanVal(src.nama_lengkap || src.nama),
                tempat_tanggal_lahir: cleanVal(src.tempat_tanggal_lahir),
                jenis_kelamin: cleanVal(src.jenis_kelamin),
                status_kewarganegaraan: cleanVal(src.status_kewarganegaraan),
                nik: cleanVal(src.nik),
                nama_orang_tua: cleanVal(src.nama_orang_tua),
            };
        case 'KIP':
            return {
                nama_pemegang: cleanVal(src.nama_pemegang || src.namaDiKartu),
                tanggal_lahir: cleanVal(src.tanggal_lahir),
                nisn: cleanVal(src.nisn),
                jenis_kelamin: cleanVal(src.jenis_kelamin),
                nama_ibu_wali: cleanVal(src.nama_ibu_wali),
                nama_ayah_wali: cleanVal(src.nama_ayah_wali),
                alamat: cleanVal(src.alamat),
                nomor_kartu: cleanVal(src.nomor_kartu || src.nomorKip),
            };
        case 'KK':
        default:
            return {
                no_kk: cleanVal(src.no_kk || src.nomor_kk),
                nik: cleanVal(src.nik),
                nama: cleanVal(src.nama || src.nama_lengkap),
                tempat_tanggal_lahir: cleanVal(src.tempat_tanggal_lahir),
                jenis_kelamin: cleanVal(src.jenis_kelamin),
                alamat: cleanVal(src.alamat),
                rt_rw: cleanVal(src.rt_rw),
                kel_desa: cleanVal(src.kel_desa),
                kecamatan: cleanVal(src.kecamatan),
                agama: cleanVal(src.agama),
                pekerjaan: cleanVal(src.pekerjaan),
            };
    }
}
