export interface CompressedImageResult {
  file: File;
  originalSize: number;
  compressedSize: number;
  wasCompressed: boolean;
  width: number;
  height: number;
}

export interface CompressOptions {
  maxSizeBytes?: number;
  maxDimension?: number;
  forceCompress?: boolean;
}

const DEFAULT_MAX_SIZE_BYTES = 950 * 1024; // ~0.93 MB (aman di bawah batas 1 MB)
const DEFAULT_MAX_DIMENSION = 1800; // Resolusi tajam untuk pembacaan AI OCR

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Gagal mengonversi gambar dari canvas.'));
        }
      },
      'image/jpeg',
      quality,
    );
  });
}

async function decodeImageSource(
  file: File,
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback ke HTMLImageElement jika format tidak didukung createImageBitmap
    }
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Berkas gambar tidak dapat dibaca oleh browser.'));
    };
    img.src = objectUrl;
  });
}

/**
 * Mengompresi berkas gambar di sisi client agar ukurannya <= maxSizeBytes (default < 1 MB)
 * dengan tetap mempertahankan ketajaman teks untuk AI OCR.
 */
export async function compressImageFile(
  file: File,
  options: CompressOptions = {},
): Promise<CompressedImageResult> {
  const maxSizeBytes = options.maxSizeBytes ?? DEFAULT_MAX_SIZE_BYTES;
  const maxDimension = options.maxDimension ?? DEFAULT_MAX_DIMENSION;
  const forceCompress = options.forceCompress ?? false;

  const isSupportedDirectMime = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(
    (file.type || '').toLowerCase(),
  );

  // Jika file biasa sudah di bawah batas 1 MB dan format valid, tidak perlu dikompresi ulang
  if (!forceCompress && file.size <= maxSizeBytes && isSupportedDirectMime) {
    return {
      file,
      originalSize: file.size,
      compressedSize: file.size,
      wasCompressed: false,
      width: 0,
      height: 0,
    };
  }

  const decoded = await decodeImageSource(file);

  try {
    let targetWidth = decoded.width;
    let targetHeight = decoded.height;

    if (targetWidth > maxDimension || targetHeight > maxDimension) {
      const scale = Math.min(maxDimension / targetWidth, maxDimension / targetHeight);
      targetWidth = Math.max(1, Math.round(targetWidth * scale));
      targetHeight = Math.max(1, Math.round(targetHeight * scale));
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser tidak mendukung Canvas 2D untuk kompresi gambar.');
    }

    const qualities = [0.9, 0.82, 0.74, 0.65, 0.55, 0.45];
    let bestBlob: Blob | null = null;
    let finalWidth = targetWidth;
    let finalHeight = targetHeight;

    for (let scaleStep = 0; scaleStep < 5; scaleStep++) {
      canvas.width = finalWidth;
      canvas.height = finalHeight;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, finalWidth, finalHeight);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      decoded.draw(ctx, finalWidth, finalHeight);

      for (const quality of qualities) {
        const blob = await canvasToJpegBlob(canvas, quality);
        bestBlob = blob;
        if (blob.size <= maxSizeBytes) {
          break;
        }
      }

      if (bestBlob && bestBlob.size <= maxSizeBytes) {
        break;
      }

      // Perkecil dimensi bertahap jika foto kamera sangat besar
      finalWidth = Math.max(480, Math.round(finalWidth * 0.8));
      finalHeight = Math.max(480, Math.round(finalHeight * 0.8));
    }

    if (!bestBlob) {
      throw new Error('Gagal mengompresi gambar.');
    }

    const baseName = (file.name || 'dokumen').replace(/\.[^/.]+$/, '');
    const compressedFile = new File([bestBlob], `${baseName}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });

    return {
      file: compressedFile,
      originalSize: file.size,
      compressedSize: compressedFile.size,
      wasCompressed: true,
      width: finalWidth,
      height: finalHeight,
    };
  } finally {
    decoded.cleanup();
  }
}
