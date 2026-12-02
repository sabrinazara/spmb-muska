import {
    Body,
    Controller,
    Get,
    Param,
    Patch,
    Post,
    Query,
    Request,
    UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CbtService } from './cbt.service';
import type { SaveCbtAssessmentDto } from './cbt.service';

@Controller(['guru/cbt', 'api/guru/cbt'])
@UseGuards(AuthGuard, RolesGuard)
@Roles('GURU', 'ADMIN')
export class GuruCbtController {
    constructor(private readonly cbtService: CbtService) {}

    @Get()
    async listStudents(
        @Query('search') search?: string,
        @Query('status') status?: string,
    ) {
        return this.cbtService.listStudentsForCbt(search, status);
    }

    @Get('jurusan-list')
    async getJurusanOptions() {
        return this.cbtService.getJurusanOptions();
    }

    @Get(':studentId')
    async getStudentDetail(@Param('studentId') studentId: string) {
        return this.cbtService.getStudentCbtDetail(studentId);
    }

    @Post(':studentId')
    async createOrUpdatePost(
        @Param('studentId') studentId: string,
        @Body() body: SaveCbtAssessmentDto,
        @Request() req: any,
    ) {
        return this.cbtService.upsertAssessment(studentId, body, req.user);
    }

    @Patch(':studentId')
    async createOrUpdatePatch(
        @Param('studentId') studentId: string,
        @Body() body: SaveCbtAssessmentDto,
        @Request() req: any,
    ) {
        return this.cbtService.upsertAssessment(studentId, body, req.user);
    }
}

@Controller(['cbt', 'api/cbt'])
@UseGuards(AuthGuard)
export class StudentCbtController {
    constructor(private readonly cbtService: CbtService) {}

    @Get('saya')
    async getMyCbt(@Request() req: any) {
        return this.cbtService.getMyCbtAssessment(req.user.sub);
    }
}
