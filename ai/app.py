import os
os.environ["GRADIO_SSR_MODE"] = "False"

import io
import re
import cv2
import numpy as np
from PIL import Image
import pytesseract
import gradio as gr
from typing import Optional, Dict, Any, Union

# Dukungan Hugging Face ZeroGPU (@spaces.GPU)
try:
    import spaces
except ImportError:
    class spaces:
        @staticmethod
        def GPU(fn=None, *args, **kwargs):
            if fn:
                return fn
            def decorator(f):
                return f
            return decorator

# Set Tesseract path for Windows environments if present
if os.name == 'nt' and os.path.exists(r'C:\Program Files\Tesseract-OCR\tesseract.exe'):
    pytesseract.pytesseract.tesseract_cmd = r'C:\Program Files\Tesseract-OCR\tesseract.exe'

INDONESIAN_MONTHS = {
    'januari': '01', 'jan': '01',
    'februari': '02', 'feb': '02',
    'maret': '03', 'mar': '03',
    'april': '04', 'apr': '04',
    'mei': '05', 'may': '05',
    'juni': '06', 'jun': '06',
    'juli': '07', 'jul': '07',
    'agustus': '08', 'agt': '08', 'ags': '08',
    'september': '09', 'sep': '09',
    'oktober': '10', 'okt': '10', 'oct': '10',
    'november': '11', 'nov': '11',
    'desember': '12', 'des': '12', 'dec': '12'
}

def clean_ocr_text(text: str) -> str:
    """Normalize OCR text removing non-printable artifacts."""
    return re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]', '', text)

def normalize_indonesian_date(raw_date_str: str) -> str:
    cleaned = raw_date_str.strip()
    match_num = re.search(r'(\d{1,2})[-/ ](\d{1,2})[-/ ](\d{4})', cleaned)
    if match_num:
        d, m, y = match_num.groups()
        return f"{int(d):02d}-{int(m):02d}-{y}"
    
    match_text = re.search(r'(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})', cleaned)
    if match_text:
        d, m_str, y = match_text.groups()
        m_num = INDONESIAN_MONTHS.get(m_str.lower(), '01')
        return f"{int(d):02d}-{m_num}-{y}"
    
    return raw_date_str

def preprocess_image_for_ocr(img: np.ndarray) -> list[tuple[str, np.ndarray]]:
    """Generate image variations for robust OCR extraction."""
    h, w = img.shape[:2]
    if w < 1400:
        scale = 1400.0 / w
        img = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_CUBIC)

    if len(img.shape) == 3:
        gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    else:
        gray = img

    _, thresh_otsu = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    filtered = cv2.bilateralFilter(gray, 9, 75, 75)
    clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8)).apply(filtered)
    _, thresh_otsu_clahe = cv2.threshold(clahe, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)

    return [
        ("CLAHE", clahe),
        ("OTSU_CLAHE", thresh_otsu_clahe),
        ("OTSU", thresh_otsu),
        ("GRAY", gray),
    ]

def normalize_gender(raw: str) -> str:
    u = (raw or '').upper()
    if 'PEREMPUAN' in u or 'WANITA' in u:
        return 'Perempuan'
    if 'LAKI' in u or 'PRIA' in u:
        return 'Laki-laki'
    return raw.strip()

def parse_document_by_type(text: str, doc_type: str = 'KK', student_nik: Optional[str] = None) -> Dict[str, Any]:
    """Parse OCR text into specific field schema according to document type."""
    t_clean = clean_ocr_text(text)
    lines = [l.strip() for l in t_clean.split('\n') if l.strip()]
    upper_text = t_clean.upper()
    dt = (doc_type or 'KK').upper().replace(' ', '_')

    # Pas Foto does not use OCR
    if dt in ['PAS_FOTO', 'FOTO']:
        return {"skipOcr": True, "documentType": "PAS_FOTO"}

    # 1. KARTU PELAJAR
    if dt in ['KARTU_PELAJAR', 'KIA_KARTU_PELAJAR', 'KIA']:
        data: Dict[str, Any] = {
            "documentType": "KARTU_PELAJAR",
            "nama": "",
            "tempat_tanggal_lahir": "",
            "jenis_kelamin": "",
            "alamat": "",
            "nis_nisn": "",
        }

        nis_m = re.search(r'\b(?:NISN\s*/\s*NIS|NIS\s*/\s*NISN|NISN|NIS|NO\.?\s*INDUK)\s*[:=~.\-]*\s*([0-9][0-9\s/\-]{4,24})', upper_text)
        if nis_m:
            data["nis_nisn"] = nis_m.group(1).replace(' ', '')
        else:
            ten_m = re.search(r'\b\d{10}\b', upper_text)
            if ten_m:
                data["nis_nisn"] = ten_m.group(0)

        for line in lines:
            u = line.upper()
            if not data["nama"] and 'NAMA' in u and not any(k in u for k in ['SEKOLAH', 'IBU', 'AYAH', 'KOTA', 'DESA']):
                val = re.sub(r'^(?:.*NAMA(?:\s*(?:LENGKAP|SISWA|PELAJAR))?\s*[:=~?.\s]*|[:=~?.\s]+)', '', line, flags=re.IGNORECASE).strip()
                val = re.sub(r'[^A-Za-z\s\.,\']', '', val).strip()
                if len(val) >= 3 and not any(k in val.upper() for k in ['PELAJAR', 'SMP', 'SEKOLAH']):
                    data["nama"] = val

            if not data["tempat_tanggal_lahir"] and any(k in u for k in ['TTL', 'TEMPAT', 'LAHIR', 'TPT/TGL']):
                val = re.sub(r'^(?:.*(?:TTL|TEMPAT[ /,\.]*TGL\.?\s*LAHIR|TPT/TGL|LAHIR)\s*[:=~?.]*\s*)', '', line, flags=re.IGNORECASE).strip()
                if len(val) >= 4:
                    data["tempat_tanggal_lahir"] = val

            if not data["jenis_kelamin"] and any(k in u for k in ['KELAMIN', 'JK']):
                data["jenis_kelamin"] = normalize_gender(line)

            if not data["alamat"] and 'ALAMAT' in u:
                val = re.sub(r'^(?:.*ALAMAT\s*[:=~?.]*\s*)', '', line, flags=re.IGNORECASE).strip()
                if len(val) >= 3:
                    data["alamat"] = val

        if not data["jenis_kelamin"]:
            data["jenis_kelamin"] = normalize_gender(upper_text)

        return data

    # 2. SKL / IJAZAH SMP
    if dt in ['SKL_IJAZAH', 'SKL', 'IJAZAH']:
        data_skl: Dict[str, Any] = {
            "documentType": "SKL_IJAZAH",
            "nomor_ijazah_nasional": "",
            "nama_satuan_pendidikan": "",
            "npsn": "",
            "nama_lengkap": "",
            "tempat_tanggal_lahir": "",
            "nisn": "",
            "pernyataan_kelulusan": "",
            "tempat_tanggal_penerbitan": "",
        }

        nin_m = re.search(r'(?:NOMOR\s+IJAZAH\s+NASIONAL|NO\.?\s*IJAZAH\s+NASIONAL|NIN|NO\.?\s*SKL)\s*[:=~.\-#]*\s*([A-Z0-9][A-Z0-9\-\/\. ]{4,30})', upper_text)
        if nin_m:
            data_skl["nomor_ijazah_nasional"] = nin_m.group(1).strip()

        npsn_m = re.search(r'\b(?:NPSN)\s*[:=~.\-]*\s*(\d{8})\b', upper_text)
        if npsn_m:
            data_skl["npsn"] = npsn_m.group(1)

        nisn_m = re.search(r'\b(?:NISN)\s*[:=~.\-]*\s*(\d{8,12})\b', upper_text)
        if nisn_m:
            data_skl["nisn"] = nisn_m.group(1)

        for line in lines:
            u = line.upper()
            if not data_skl["nama_satuan_pendidikan"] and any(k in u for k in ['SATUAN PENDIDIKAN', 'SEKOLAH ASAL', 'ASAL SEKOLAH']):
                val = re.sub(r'^(?:.*(?:SATUAN PENDIDIKAN|SEKOLAH ASAL)\s*[:=~?.\s]*)', '', line, flags=re.IGNORECASE).strip()
                if len(val) >= 3:
                    data_skl["nama_satuan_pendidikan"] = val

            if not data_skl["nama_lengkap"] and 'NAMA' in u and not any(k in u for k in ['SEKOLAH', 'SATUAN', 'KEPALA', 'ORANG TUA', 'AYAH', 'IBU']):
                val = re.sub(r'^(?:.*NAMA(?:\s*(?:LENGKAP|PESERTA DIDIK|SISWA))?\s*[:=~?.\s]*)', '', line, flags=re.IGNORECASE).strip()
                val = re.sub(r'[^A-Za-z\s\.,\']', '', val).strip()
                if len(val) >= 3:
                    data_skl["nama_lengkap"] = val

            if not data_skl["tempat_tanggal_lahir"] and any(k in u for k in ['TTL', 'TEMPAT', 'LAHIR']):
                val = re.sub(r'^(?:.*(?:TEMPAT[ /,\.]*TGL\.?\s*LAHIR|TTL|LAHIR)\s*[:=~?.]*\s*)', '', line, flags=re.IGNORECASE).strip()
                if len(val) >= 4:
                    data_skl["tempat_tanggal_lahir"] = val

        if 'LULUS' in upper_text:
            data_skl["pernyataan_kelulusan"] = "LULUS"

        issued_m = re.search(r'([A-Za-z\s.]{2,30},\s*\d{1,2}\s+[A-Za-z]+\s+\d{4})', t_clean)
        if issued_m:
            data_skl["tempat_tanggal_penerbitan"] = issued_m.group(1).strip()

        return data_skl

    # 3. AKTA KELAHIRAN
    if dt in ['AKTA_KELAHIRAN', 'AKTA']:
        data_akta: Dict[str, Any] = {
            "documentType": "AKTA_KELAHIRAN",
            "nama_lengkap": "",
            "tempat_tanggal_lahir": "",
            "jenis_kelamin": "",
            "status_kewarganegaraan": "Warga Negara Indonesia (WNI)",
            "nik": "",
            "nama_orang_tua": "",
        }

        all_16 = re.findall(r'\b\d{16}\b', upper_text)
        if all_16:
            data_akta["nik"] = all_16[0]

        for line in lines:
            u = line.upper()
            if not data_akta["nama_lengkap"] and 'NAMA' in u and not any(k in u for k in ['AYAH', 'IBU', 'ORANG TUA', 'KEPALA', 'PEJABAT']):
                val = re.sub(r'^(?:.*(?:BERNAMA|NAMA(?:\s*LENGKAP)?)\s*[:=~?.\s]*)', '', line, flags=re.IGNORECASE).strip()
                val = re.sub(r'[^A-Za-z\s\.,\']', '', val).strip()
                if len(val) >= 3:
                    data_akta["nama_lengkap"] = val

            if not data_akta["tempat_tanggal_lahir"] and any(k in u for k in ['TEMPAT', 'LAHIR', 'PADA TANGGAL', 'PADA HARI']):
                val = re.sub(r'^(?:.*(?:LAHIR|PADA TANGGAL)\s*[:=~?.]*\s*)', '', line, flags=re.IGNORECASE).strip()
                if len(val) >= 4:
                    data_akta["tempat_tanggal_lahir"] = val

            if not data_akta["jenis_kelamin"] and any(k in u for k in ['KELAMIN', 'ANAK LAKI', 'ANAK PEREMPUAN']):
                data_akta["jenis_kelamin"] = normalize_gender(line)

            if not data_akta["nama_orang_tua"] and any(k in u for k in ['ORANG TUA', 'SUAMI ISTERI', 'ANAK DARI', 'DARI IBU']):
                val = re.sub(r'^(?:.*(?:ORANG TUA|SUAMI ISTERI|ANAK DARI)\s*[:=~?.\s]*)', '', line, flags=re.IGNORECASE).strip()
                if len(val) >= 3:
                    data_akta["nama_orang_tua"] = val

        return data_akta

    # 4. KIP
    if dt == 'KIP':
        data_kip: Dict[str, Any] = {
            "documentType": "KIP",
            "nama_pemegang": "",
            "tanggal_lahir": "",
            "nisn": "",
            "jenis_kelamin": "",
            "nama_ibu_wali": "",
            "nama_ayah_wali": "",
            "alamat": "",
            "nomor_kartu": "",
        }

        kip_code = re.search(r'(?:NO\.?[ ]*KIP|NOMOR[ ]*KIP|KIP[ ]*NO\.?|NO\.?[ ]*KARTU)[ ]*[:=\-#.]*[ ]*([A-Z0-9\- ]{4,22})', upper_text)
        if kip_code:
            data_kip["nomor_kartu"] = kip_code.group(1).replace(' ', '')
        else:
            long_digits = re.findall(r'\b\d{6,16}\b', upper_text)
            if long_digits:
                data_kip["nomor_kartu"] = long_digits[0]

        nisn_m = re.search(r'\bNISN\s*[:=~.\-]*\s*(\d{8,12})\b', upper_text)
        if nisn_m:
            data_kip["nisn"] = nisn_m.group(1)

        for line in lines:
            u = line.upper()
            if not data_kip["nama_pemegang"] and 'NAMA' in u and not any(k in u for k in ['SEKOLAH', 'IBU', 'AYAH', 'WALI', 'KIP']):
                val = re.sub(r'^(?:.*NAMA(?:\s*(?:PEMEGANG|SISWA|PESERTA))?\s*[:=~?.\s]*)', '', line, flags=re.IGNORECASE).strip()
                val = re.sub(r'[^A-Za-z\s\.,\']', '', val).strip()
                if len(val) >= 3:
                    data_kip["nama_pemegang"] = val

            if not data_kip["tanggal_lahir"] and any(k in u for k in ['TANGGAL LAHIR', 'TGL LAHIR', 'LAHIR']):
                val = re.sub(r'^(?:.*(?:TANGGAL LAHIR|TGL LAHIR|LAHIR)\s*[:=~?.\s]*)', '', line, flags=re.IGNORECASE).strip()
                if len(val) >= 4:
                    data_kip["tanggal_lahir"] = val

            if not data_kip["jenis_kelamin"] and 'KELAMIN' in u:
                data_kip["jenis_kelamin"] = normalize_gender(line)

            if not data_kip["nama_ibu_wali"] and 'IBU' in u:
                val = re.sub(r'^(?:.*IBU(?:\s*WALI)?\s*[:=~?.\s]*)', '', line, flags=re.IGNORECASE).strip()
                if len(val) >= 3:
                    data_kip["nama_ibu_wali"] = val

            if not data_kip["nama_ayah_wali"] and 'AYAH' in u:
                val = re.sub(r'^(?:.*AYAH(?:\s*WALI)?\s*[:=~?.\s]*)', '', line, flags=re.IGNORECASE).strip()
                if len(val) >= 3:
                    data_kip["nama_ayah_wali"] = val

            if not data_kip["alamat"] and 'ALAMAT' in u:
                val = re.sub(r'^(?:.*ALAMAT\s*[:=~?.\s]*)', '', line, flags=re.IGNORECASE).strip()
                if len(val) >= 3:
                    data_kip["alamat"] = val

        return data_kip

    # 5. DEFAULT KK (KARTU KELUARGA)
    data_kk: Dict[str, Any] = {
        "documentType": "KK",
        "no_kk": "",
        "nik": student_nik or "",
        "nama": "",
        "tempat_tanggal_lahir": "",
        "jenis_kelamin": "",
        "alamat": "",
        "rt_rw": "",
        "kel_desa": "",
        "kecamatan": "",
        "agama": "",
        "pekerjaan": "PELAJAR / MAHASISWA",
    }

    all_16 = re.findall(r'\b\d{16}\b', upper_text)
    if all_16:
        data_kk["no_kk"] = all_16[0]
        if len(all_16) > 1 and not data_kk["nik"]:
            data_kk["nik"] = all_16[1]

    for line in lines:
        u = line.upper()
        if not data_kk["nama"] and 'NAMA' in u and not any(k in u for k in ['KEPALA', 'KELUARGA', 'SEKOLAH']):
            val = re.sub(r'^(?:.*NAMA(?:\s*LENGKAP)?\s*[:=~?.\s]*)', '', line, flags=re.IGNORECASE).strip()
            val = re.sub(r'[^A-Za-z\s\.,\']', '', val).strip()
            if len(val) >= 3:
                data_kk["nama"] = val

        if not data_kk["tempat_tanggal_lahir"] and any(k in u for k in ['TTL', 'TEMPAT', 'LAHIR']):
            val = re.sub(r'^(?:.*(?:TEMPAT[ /,\.]*TGL\.?\s*LAHIR|TTL)\s*[:=~?.]*\s*)', '', line, flags=re.IGNORECASE).strip()
            if len(val) >= 4:
                data_kk["tempat_tanggal_lahir"] = val

        if not data_kk["jenis_kelamin"] and 'KELAMIN' in u:
            data_kk["jenis_kelamin"] = normalize_gender(line)

        if not data_kk["alamat"] and 'ALAMAT' in u:
            val = re.sub(r'^(?:.*ALAMAT\s*[:=~?.]*\s*)', '', line, flags=re.IGNORECASE).strip()
            if len(val) >= 3:
                data_kk["alamat"] = val

        if not data_kk["rt_rw"] and ('RT' in u and 'RW' in u):
            rt_m = re.search(r'(\d{1,3}\s*/\s*\d{1,3})', u)
            if rt_m:
                data_kk["rt_rw"] = rt_m.group(1).replace(' ', '')

        if not data_kk["kel_desa"] and any(k in u for k in ['DESA', 'KELURAHAN']):
            kel_m = re.search(r'(?:DESA|KELURAHAN)\s*[:\.]?\s*([A-Za-z0-9\s]+)', u)
            if kel_m:
                data_kk["kel_desa"] = kel_m.group(1).strip().title()

        if not data_kk["kecamatan"] and 'KECAMATAN' in u:
            kec_m = re.search(r'KECAMATAN\s*[:\.]?\s*([A-Za-z0-9\s]+)', u)
            if kec_m:
                data_kk["kecamatan"] = kec_m.group(1).strip().title()

        if not data_kk["agama"] and 'AGAMA' in u:
            for ag in ['ISLAM', 'KRISTEN', 'KATOLIK', 'HINDU', 'BUDDHA', 'KONGHUCU']:
                if ag in u:
                    data_kk["agama"] = ag
                    break

    return data_kk

# ==========================================
# 1. FUNGSI PROSES OCR
# ==========================================
@spaces.GPU
def proses_ocr(gambar: Union[str, Image.Image, np.ndarray, None], document_type: str = "KK") -> Dict[str, Any]:
    """
    Memproses gambar dokumen sesuai document_type (KK, KARTU_PELAJAR, SKL_IJAZAH, AKTA_KELAHIRAN, KIP, PAS_FOTO).
    """
    dt = (document_type or "KK").upper().replace(" ", "_")

    if dt in ["PAS_FOTO", "FOTO"]:
        return {
            "skipOcr": True,
            "documentType": "PAS_FOTO",
            "text": "",
            "parsed_data": None,
            "detectedNik": None,
            "confidence": "SKIPPED"
        }

    if gambar is None:
        return {
            "error": "Tidak ada berkas gambar yang diunggah.",
            "documentType": dt,
            "text": "",
            "parsed_data": {},
            "detectedNik": None,
            "confidence": "LOW"
        }

    try:
        if isinstance(gambar, str):
            cv_img = cv2.imread(gambar)
        elif isinstance(gambar, Image.Image):
            cv_img = cv2.cvtColor(np.array(gambar), cv2.COLOR_RGB2BGR)
        elif isinstance(gambar, np.ndarray):
            if len(gambar.shape) == 3 and gambar.shape[2] == 3:
                cv_img = cv2.cvtColor(gambar, cv2.COLOR_RGB2BGR)
            else:
                cv_img = gambar
        else:
            return {
                "error": "Format gambar tidak didukung.",
                "documentType": dt,
                "text": "",
                "parsed_data": {},
                "detectedNik": None,
                "confidence": "LOW"
            }

        candidates = preprocess_image_for_ocr(cv_img)
        best_text = ""
        best_parsed: Dict[str, Any] = {}
        highest_score = -1

        for label, img_candidate in candidates:
            for psm in [4, 6]:
                config_str = f'--oem 3 --psm {psm}'
                try:
                    text_candidate = pytesseract.image_to_string(img_candidate, lang='ind+eng', config=config_str)
                except Exception:
                    try:
                        text_candidate = pytesseract.image_to_string(img_candidate, lang='ind', config=config_str)
                    except Exception:
                        text_candidate = pytesseract.image_to_string(img_candidate, lang='eng', config=config_str)

                parsed = parse_document_by_type(text_candidate, doc_type=dt)
                score = sum(1 for v in parsed.values() if v and v != "-")
                if parsed.get("nama") or parsed.get("nama_lengkap") or parsed.get("nama_pemegang"):
                    score += 5
                if parsed.get("nik") or parsed.get("nisn") or parsed.get("nomor_kartu") or parsed.get("nomor_ijazah_nasional"):
                    score += 5

                if score > highest_score:
                    highest_score = score
                    best_text = text_candidate
                    best_parsed = parsed

                if score >= 10:
                    break
            if highest_score >= 12:
                break

        detected_nik = best_parsed.get("nik") or None
        is_high_conf = bool(highest_score >= 8)

        return {
            "documentType": dt,
            "text": best_text.strip(),
            "parsed_data": best_parsed,
            "detectedNik": detected_nik,
            "confidence": "HIGH" if is_high_conf else "MEDIUM"
        }

    except Exception as e:
        return {
            "error": f"Gagal mengekstraksi OCR: {str(e)}",
            "documentType": dt,
            "text": "",
            "parsed_data": {},
            "detectedNik": None,
            "confidence": "ERROR"
        }

# ==========================================
# 2. FUNGSI TANYA RAG (CHATBOT)
# ==========================================
SPMB_KNOWLEDGE = """
Sekolah: SMK Muhammadiyah Sekampung (MUSKA), Lampung Timur.
Status Akreditasi: Terakreditasi A (Unggul).
Program Keahlian / Jurusan:
1. Teknik Jaringan Komputer dan Telekomunikasi
2. Teknik Otomotif (Teknik Sepeda Motor)
3. Desain Komunikasi Visual
4. Bisnis Digital dan Kreatif
5. Kulineri (Tata Boga)
6. Kecantikan dan Tata Rias
7. Teknik Pemesinan (CNC)
8. Teknik Pengelasan (Welding)

Biaya Pendaftaran: Gratis (Rp 0). Biaya administrasi & daftar ulang dibayarkan saat verifikasi berkas langsung di kampus.
Persyaratan Dokumen: Scan/Foto Kartu Keluarga (KK), Kartu Pelajar / KIA, SKL / Ijazah SMP, Pas Foto Resmi, dan Akta Kelahiran.
Alur Pendaftaran: Isi Biodata -> Unggah Berkas & OCR -> Tunggu Verifikasi -> Cetak Kartu Peserta -> Ikuti Ujian CBT -> Cek Pengumuman Kelulusan.
"""

@spaces.GPU
def tanya_rag(pertanyaan: str) -> str:
    q = (pertanyaan or '').lower().strip()
    if not q:
        return "Silakan ketik pertanyaan Anda seputar SPMB SMK Muhammadiyah Sekampung."

    if any(k in q for k in ["jurusan", "prodi", "kejuruan", "daftar jurusan", "pilihan"]):
        return (
            "SMK Muhammadiyah Sekampung memiliki 8 Program Keahlian unggulan berstandar industri:\n"
            "1. Teknik Jaringan Komputer dan Telekomunikasi (TJKT)\n"
            "2. Teknik Otomotif / Sepeda Motor (TSM)\n"
            "3. Desain Komunikasi Visual (DKV)\n"
            "4. Bisnis Digital dan Kreatif (BD)\n"
            "5. Kulineri / Tata Boga\n"
            "6. Kecantikan dan Tata Rias\n"
            "7. Teknik Pemesinan (CNC)\n"
            "8. Teknik Pengelasan (Welding)\n\n"
            "Semua jurusan dilengkapi bengkel & laboratorium berstandar industri modern."
        )

    if any(k in q for k in ["biaya", "bayar", "uang", "gratis", "tarif"]):
        return (
            "Pendaftaran online di SPMB SMK Muhammadiyah Sekampung adalah GRATIS (Rp 0). "
            "Biaya seragam dan administrasi daftar ulang dapat dibayarkan saat verifikasi berkas offline di sekolah setelah dinyatakan lulus seleksi."
        )

    if any(k in q for k in ["syarat", "dokumen", "berkas", "ktp", "kk", "ijazah", "upload"]):
        return (
            "Persyaratan berkas pendaftaran yang wajib diunggah:\n"
            "• Scan/Foto Kartu Keluarga (KK)\n"
            "• Scan/Foto Kartu Pelajar SMP / KIA\n"
            "• Scan/Foto Ijazah SMP/MTs atau Surat Keterangan Lulus (SKL)\n"
            "• Pas Foto calon siswa terbaru (formal tanpa OCR)\n"
            "• Scan/Foto Akta Kelahiran Siswa.\n"
            "Sistem kami dilengkapi teknologi OCR otomatis yang akan mengenali data berkas secara instan sesuai jenis dokumen."
        )

    return (
        f"Terima kasih atas pertanyaannya mengenai '{pertanyaan}'. "
        "Pendaftaran Siswa Baru (SPMB) SMK Muhammadiyah Sekampung sedang dibuka secara online. "
        "Silakan lengkapi formulir pendaftaran dan unggah berkas Anda."
    )

# ==========================================
# 3. ANTARMUKA GRADIO (gr.Blocks)
# ==========================================
with gr.Blocks(title="SPMB MUSKA AI Engine") as demo:
    gr.Markdown("# 🚀 SPMB SMK Muhammadiyah Sekampung - AI Engine")
    gr.Markdown("Layanan Microservice Kecerdasan Buatan untuk **Optical Character Recognition (OCR)** Multi-Dokumen dan **RAG Asisten Informasi SPMB**.")

    with gr.Tab("📄 OCR Dokumen SPMB"):
        gr.Markdown("Unggah foto/scan dokumen (KK, Kartu Pelajar, SKL/Ijazah, Akta Kelahiran, KIP, Pas Foto) untuk mengekstrak data teks dan identitas spesifik.")
        with gr.Row():
            with gr.Column():
                input_image = gr.Image(type="pil", label="Unggah Dokumen")
                input_type = gr.Dropdown(
                    choices=["KK", "KARTU_PELAJAR", "SKL_IJAZAH", "AKTA_KELAHIRAN", "KIP", "PAS_FOTO"],
                    value="KK",
                    label="Pilih Jenis Dokumen"
                )
                btn_ocr = gr.Button("🔍 Proses Ekstraksi Dokumen", variant="primary")
            with gr.Column():
                output_ocr = gr.JSON(label="Hasil Ekstraksi OCR (JSON)")

        btn_ocr.click(
            fn=proses_ocr,
            inputs=[input_image, input_type],
            outputs=output_ocr,
            api_name="ocr"
        )

    with gr.Tab("💬 SPMB RAG Chatbot"):
        gr.Markdown("Asisten virtual cerdas untuk menjawab informasi seputar pendaftaran, jurusan, biaya, jadwal ujian, dan persyaratan.")
        with gr.Row():
            with gr.Column():
                input_pertanyaan = gr.Textbox(lines=3, placeholder="Contoh: Apa saja syarat pendaftaran dan jurusan yang tersedia?", label="Pertanyaan Anda")
                btn_rag = gr.Button("💬 Tanyakan ke Asisten", variant="primary")
            with gr.Column():
                output_jawaban = gr.Textbox(lines=6, label="Jawaban Asisten SPMB")

        btn_rag.click(
            fn=tanya_rag,
            inputs=input_pertanyaan,
            outputs=output_jawaban,
            api_name="rag"
        )

if __name__ == "__main__":
    try:
        demo.launch(server_name="0.0.0.0", server_port=7860, ssr_mode=False)
    except TypeError:
        demo.launch(server_name="0.0.0.0", server_port=7860)
