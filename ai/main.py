from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import pytesseract
from PIL import Image
import io
import re
import cv2
import numpy as np
from pydantic import BaseModel
from typing import Optional, Dict, Any

app = FastAPI(title="SPMB MUSKA AI Microservice", description="OCR and RAG Service for SMK Muhammadiyah Sekampung")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Windows Tesseract path
pytesseract.pytesseract.tesseract_cmd = r'C:\Program Files\Tesseract-OCR\tesseract.exe'

def clean_ocr_text(text: str) -> str:
    return re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]', '', text)

def preprocess_image_for_ocr(image_bytes: bytes) -> list[tuple[str, np.ndarray]]:
    nparr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Gagal membaca berkas gambar.")

    h, w = img.shape[:2]
    if w < 1400:
        scale = 1400.0 / w
        img = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_CUBIC)

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    _, thresh_otsu = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    filtered = cv2.bilateralFilter(gray, 9, 75, 75)
    clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8)).apply(filtered)
    _, thresh_otsu_clahe = cv2.threshold(clahe, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)

    return [
        ("OTSU", thresh_otsu),
        ("GRAY", gray),
        ("CLAHE", clahe),
        ("OTSU_CLAHE", thresh_otsu_clahe),
    ]

def normalize_gender(raw: str) -> str:
    u = (raw or '').upper()
    if 'PEREMPUAN' in u or 'WANITA' in u:
        return 'Perempuan'
    if 'LAKI' in u or 'PRIA' in u:
        return 'Laki-laki'
    return raw.strip()

def parse_document_by_type(text: str, doc_type: str = 'KK', student_nik: Optional[str] = None) -> Dict[str, Any]:
    t_clean = clean_ocr_text(text)
    lines = [l.strip() for l in t_clean.split('\n') if l.strip()]
    upper_text = t_clean.upper()
    dt = (doc_type or 'KK').upper().replace(' ', '_')

    if dt in ['PAS_FOTO', 'FOTO']:
        return {"skipOcr": True, "documentType": "PAS_FOTO"}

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

    # DEFAULT KK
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

@app.get("/")
def index():
    return {
        "status": "AI Service Running",
        "service": "SPMB MUSKA RAG & Multi-Document OCR",
        "engine": "OpenCV + Tesseract OCR + Fast RAG",
        "version": "3.0.0"
    }

@app.post("/ocr/scan")
async def scan_document(
    file: UploadFile = File(...),
    account_nik: Optional[str] = Form(None),
    document_type: Optional[str] = Form("KK"),
):
    dt = (document_type or "KK").upper().replace(" ", "_")

    if dt in ["PAS_FOTO", "FOTO"]:
        return {
            "filename": file.filename,
            "documentType": "PAS_FOTO",
            "skipOcr": True,
            "text": "",
            "parsed_data": None,
            "detectedNik": None,
            "confidence": "SKIPPED",
        }

    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File harus berupa gambar (JPG, PNG, JPEG, dll)")

    try:
        contents = await file.read()
        preprocessed_candidates = preprocess_image_for_ocr(contents)

        best_text = ""
        best_parsed: Dict[str, Any] = {}
        best_score = -1

        for label, img in preprocessed_candidates:
            for psm in [4, 6]:
                config_str = f'--oem 3 --psm {psm}'
                try:
                    text_candidate = pytesseract.image_to_string(img, lang='ind+eng', config=config_str)
                except Exception:
                    try:
                        text_candidate = pytesseract.image_to_string(img, lang='ind', config=config_str)
                    except Exception:
                        text_candidate = pytesseract.image_to_string(img, lang='eng', config=config_str)

                parsed = parse_document_by_type(text_candidate, doc_type=dt, student_nik=account_nik)
                score = sum(1 for v in parsed.values() if v and v != "-")

                if score > best_score:
                    best_score = score
                    best_text = text_candidate
                    best_parsed = parsed

                if score >= 8:
                    break
            if best_score >= 10:
                break

        detected_nik = best_parsed.get("nik") or None

        return {
            "filename": file.filename,
            "documentType": dt,
            "text": best_text.strip(),
            "parsed_data": best_parsed,
            "detectedNik": detected_nik,
            "confidence": "HIGH" if (best_score >= 6) else "MEDIUM"
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Gagal memproses dokumen dengan OCR: {str(e)}")

class ChatRequest(BaseModel):
    question: str

SPMB_KNOWLEDGE = """
Sekolah: SMK Muhammadiyah Sekampung (MUSKA), Lampung Timur.
Status Akreditasi: Terakreditasi A (Unggul).
Program Keahlian:
1. Teknik Jaringan Komputer dan Telekomunikasi
2. Teknik Otomotif (Teknik Sepeda Motor)
3. Desain Komunikasi Visual
4. Bisnis Digital dan Kreatif
5. Kulineri (Tata Boga)
6. Kecantikan dan Tata Rias
7. Teknik Pemesinan (CNC)
8. Teknik Pengelasan (Welding)

Biaya Pendaftaran: Gratis (Rp 0). Biaya seragam & administrasi diselesaikan saat verifikasi offline.
Persyaratan Dokumen: Scan/Foto KK, Kartu Pelajar / KIA, SKL / Ijazah SMP, Pas Foto 3x4 formal, dan Akta Kelahiran.
"""

@app.post("/rag/chat")
async def chat_spmb(payload: ChatRequest):
    return {
        "question": payload.question,
        "answer": "Pendaftaran Siswa Baru (SPMB) SMK Muhammadiyah Sekampung sedang dibuka secara online. Silakan lengkapi formulir pendaftaran dan unggah berkas Anda.",
        "context_used": SPMB_KNOWLEDGE.strip()
    }
