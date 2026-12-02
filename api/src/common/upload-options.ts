import { BadRequestException } from '@nestjs/common';

export const ALLOWED_IMAGE_MIME_TYPES = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
];

export const imageUploadMulterOptions = {
    limits: {
        fileSize: 5 * 1024 * 1024, // Batas aman server 5MB (client mengompresi foto <= 1MB)
    },
    fileFilter: (
        _req: any,
        file: Express.Multer.File,
        callback: (error: Error | null, acceptFile: boolean) => void,
    ) => {
        const hasValidMime = ALLOWED_IMAGE_MIME_TYPES.includes(
            (file.mimetype || '').toLowerCase(),
        );
        const hasValidExt = /\.(jpe?g|png|webp)$/i.test(file.originalname || '');

        if (!hasValidMime && !hasValidExt) {
            return callback(
                new BadRequestException(
                    'Format file harus berupa gambar JPG, JPEG, PNG, atau WEBP.',
                ),
                false,
            );
        }
        callback(null, true);
    },
};
