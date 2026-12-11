import {
    Controller,
    Post,
    UseInterceptors,
    UploadedFile,
    Body,
    UseGuards,
    Request,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { DokumenService } from './dokumen.service';
import { AuthGuard } from '../auth/auth.guard';
import { imageUploadMulterOptions } from '../common/upload-options';

@Controller('dokumen')
@UseGuards(AuthGuard)
export class DokumenController {
    constructor(private readonly dokumenService: DokumenService) { }

    @Post('scan-preview')
    @UseInterceptors(FileInterceptor('file', imageUploadMulterOptions))
    async scanPreview(
        @UploadedFile() file: Express.Multer.File,
        @Body('documentType') documentType?: string,
        @Body('jenisDokumen') jenisDokumen?: string,
        @Body('studentNik') studentNik?: string,
        @Body('captureSource') captureSource?: string,
    ) {
        return this.dokumenService.scanPreview(
            file,
            studentNik,
            captureSource,
            documentType || jenisDokumen || 'KK',
        );
    }

    @Post('upload')
    @UseInterceptors(FileInterceptor('file', imageUploadMulterOptions))
    async uploadDokumen(
        @Request() req: any,
        @UploadedFile() file: Express.Multer.File,
        @Body('pendaftaranId') bodyPendaftaranId?: string,
        @Body('documentType') documentType?: string,
        @Body('jenisDokumen') jenisDokumen?: string,
        @Body('confirmedNik') confirmedNik?: string,
        @Body('confirmedText') confirmedText?: string,
        @Body('confirmedParsedData') confirmedParsedData?: string,
        @Body('extractedData') extractedData?: string,
        @Body('parsedData') parsedData?: string,
        @Body('captureSource') captureSource?: string,
    ) {
        const idToUse = bodyPendaftaranId || req.user.sub;
        const resolvedJenis = jenisDokumen || documentType || 'KK';
        return this.dokumenService.prosesUploadDokumen(
            file,
            idToUse,
            resolvedJenis,
            confirmedNik,
            confirmedText,
            confirmedParsedData || extractedData || parsedData,
            captureSource,
            documentType || jenisDokumen,
        );
    }
}
