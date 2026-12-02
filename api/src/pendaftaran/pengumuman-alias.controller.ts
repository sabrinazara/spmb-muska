import { Controller, Get, Query } from '@nestjs/common';
import { PendaftaranService } from './pendaftaran.service';

@Controller('api/pengumuman')
export class PengumumanAliasController {
    constructor(private readonly pendaftaranService: PendaftaranService) {}

    @Get('status')
    async getStatus() {
        return this.pendaftaranService.getPengumumanStatus();
    }

    @Get('cek')
    async cekKelulusan(
        @Query('keyword') keyword?: string,
        @Query('nisn') nisn?: string,
        @Query('nomor') nomor?: string,
    ) {
        return this.pendaftaranService.cekKelulusanPublic(
            keyword || nisn || nomor || '',
        );
    }
}
