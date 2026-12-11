import {
    Controller,
    Get,
    Post,
    Put,
    Delete,
    Body,
    Param,
    Query,
    UseGuards,
    Request,
    UseInterceptors,
    UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { KipStatus } from '@prisma/client';
import { KipService } from './kip.service';
import { AuthGuard } from '../auth/auth.guard';
import { AdminGuard } from '../admin/admin.guard';
import { imageUploadMulterOptions } from '../common/upload-options';

@Controller('kip')
@UseGuards(AuthGuard)
export class KipController {
    constructor(private readonly kipService: KipService) { }

    @Post('scan-preview')
    @UseInterceptors(FileInterceptor('file', imageUploadMulterOptions))
    async scanPreview(
        @UploadedFile() file: Express.Multer.File,
        @Body('captureSource') captureSource?: string,
        @Body('documentType') documentType?: string,
    ) {
        return this.kipService.scanPreview(file, captureSource, documentType || 'KIP');
    }

    @Post('submit')
    @UseInterceptors(FileInterceptor('file', imageUploadMulterOptions))
    async submitKip(
        @Request() req: any,
        @UploadedFile() file: Express.Multer.File,
        @Body('documentType') documentType?: string,
        @Body('nomorKip') nomorKip?: string,
        @Body('namaDiKartu') namaDiKartu?: string,
        @Body('nama_pemegang') nama_pemegang?: string,
        @Body('tanggal_lahir') tanggal_lahir?: string,
        @Body('nisn') nisn?: string,
        @Body('jenis_kelamin') jenis_kelamin?: string,
        @Body('nama_ibu_wali') nama_ibu_wali?: string,
        @Body('nama_ayah_wali') nama_ayah_wali?: string,
        @Body('alamat') alamat?: string,
        @Body('nomor_kartu') nomor_kartu?: string,
        @Body('extractedData') extractedData?: string,
        @Body('ocrRawText') ocrRawText?: string,
    ) {
        return this.kipService.submitKip(req.user.sub, file, {
            documentType: documentType || 'KIP',
            nomorKip,
            namaDiKartu,
            nama_pemegang,
            tanggal_lahir,
            nisn,
            jenis_kelamin,
            nama_ibu_wali,
            nama_ayah_wali,
            alamat,
            nomor_kartu,
            extractedData,
            ocrRawText,
        });
    }

    @Get('saya')
    async getMySubmissions(@Request() req: any) {
        return this.kipService.getMySubmissions(req.user.sub);
    }

    @Delete('saya/:id')
    async deleteMySubmission(@Param('id') id: string, @Request() req: any) {
        return this.kipService.deleteMySubmission(id, req.user.sub);
    }
}

@Controller('admin/kip')
@UseGuards(AdminGuard)
export class KipAdminController {
    constructor(private readonly kipService: KipService) { }

    @Get()
    async findAll(
        @Query('status') status?: string,
        @Query('search') search?: string,
    ) {
        return this.kipService.adminGetAll({ status, search });
    }

    @Post()
    async create(
        @Body()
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
        @Request() req: any,
    ) {
        return this.kipService.adminCreate(body, req.user);
    }

    @Put(':id/status')
    async verifyStatus(
        @Param('id') id: string,
        @Body('status') status: KipStatus,
        @Body('catatanAdmin') catatanAdmin: string | undefined,
        @Request() req: any,
    ) {
        return this.kipService.adminVerifyStatus(id, status, catatanAdmin, req.user);
    }

    @Put(':id')
    async update(
        @Param('id') id: string,
        @Body()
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
        @Request() req: any,
    ) {
        return this.kipService.adminUpdate(id, body, req.user);
    }

    @Delete(':id')
    async remove(@Param('id') id: string, @Request() req: any) {
        return this.kipService.adminDelete(id, req.user);
    }
}
