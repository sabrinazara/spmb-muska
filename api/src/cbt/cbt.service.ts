import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import {
    CbtKelulusanStatus,
    CbtProgressStatus,
    Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface SaveCbtAssessmentDto {
    nilaiAkademik: number;
    nilaiMinatKejuruan: number;
    nilaiWawancaraBtq: number;
    kkm?: number;
    statusProgres?: CbtProgressStatus | string;
    statusKelulusan?: CbtKelulusanStatus | string;
    jurusanDiterima?: string | null;
    catatanGuru?: string | null;
}

@Injectable()
export class CbtService {
    constructor(private readonly prisma: PrismaService) {}

    private validateScore(value: unknown, label: string): number {
        const parsed = Number(value);
        if (value === undefined || value === null || value === '' || Number.isNaN(parsed)) {
            throw new BadRequestException(`${label} wajib diisi dengan angka valid`);
        }
        if (parsed < 0 || parsed > 100) {
            throw new BadRequestException(`${label} harus berada pada rentang 0 sampai 100`);
        }
        return Number(parsed.toFixed(2));
    }

    async listStudentsForCbt(search?: string, status?: string) {
        const filters: Prisma.PendaftaranWhereInput[] = [];
        const cleanSearch = search?.trim();

        if (cleanSearch) {
            filters.push({
                OR: [
                    { namaLengkap: { contains: cleanSearch, mode: 'insensitive' } },
                    { nisn: { contains: cleanSearch, mode: 'insensitive' } },
                    { nomorPendaftaran: { contains: cleanSearch, mode: 'insensitive' } },
                    { user: { nama: { contains: cleanSearch, mode: 'insensitive' } } },
                ],
            });
        }

        const normalizedStatus = status?.trim().toUpperCase();
        if (normalizedStatus === 'BELUM_TES') {
            filters.push({
                OR: [
                    { cbtAssessment: { is: null } },
                    { cbtAssessment: { statusProgres: CbtProgressStatus.BELUM_TES } },
                ],
            });
        } else if (normalizedStatus === 'MENUNGGU_PENILAIAN') {
            filters.push({
                cbtAssessment: { statusProgres: CbtProgressStatus.MENUNGGU_PENILAIAN },
            });
        } else if (normalizedStatus === 'SELESAI') {
            filters.push({
                cbtAssessment: { statusProgres: CbtProgressStatus.SELESAI },
            });
        }

        const where: Prisma.PendaftaranWhereInput =
            filters.length > 0 ? { AND: filters } : {};

        const [students, totalSiswa, groupedCounts] = await Promise.all([
            this.prisma.pendaftaran.findMany({
                where,
                include: {
                    user: {
                        select: {
                            id: true,
                            nama: true,
                            email: true,
                        },
                    },
                    cbtAssessment: {
                        include: {
                            dinilaiOleh: {
                                select: {
                                    id: true,
                                    nama: true,
                                    email: true,
                                },
                            },
                        },
                    },
                },
                orderBy: { createdAt: 'desc' },
            }),
            this.prisma.pendaftaran.count(),
            this.prisma.cbtAssessment.groupBy({
                by: ['statusProgres'],
                _count: { _all: true },
            }),
        ]);

        let menungguPenilaian = 0;
        let selesai = 0;
        for (const group of groupedCounts) {
            if (group.statusProgres === CbtProgressStatus.MENUNGGU_PENILAIAN) {
                menungguPenilaian = group._count._all;
            } else if (group.statusProgres === CbtProgressStatus.SELESAI) {
                selesai = group._count._all;
            }
        }
        const belumTes = Math.max(0, totalSiswa - menungguPenilaian - selesai);

        const data = students.map((student) => ({
            id: student.id,
            userId: student.userId,
            nomorPendaftaran: student.nomorPendaftaran || `MUSKA-${student.nisn.slice(-4)}`,
            namaLengkap: student.namaLengkap || student.user?.nama || 'Calon Siswa',
            email: student.user?.email || '-',
            nisn: student.nisn,
            sekolahAsal: student.sekolahAsal || '-',
            jurusan: student.jurusan,
            statusVerifikasi: student.status,
            jadwalUjian: student.jadwalUjian || '-',
            ruangUjian: student.ruangUjian || '-',
            nilaiUjian: student.nilaiUjian,
            statusKelulusanPendaftaran: student.statusKelulusan || 'MENUNGGU',
            cbtAssessment: student.cbtAssessment
                ? {
                      id: student.cbtAssessment.id,
                      studentId: student.cbtAssessment.studentId,
                      nilaiAkademik: student.cbtAssessment.nilaiAkademik,
                      nilaiMinatKejuruan: student.cbtAssessment.nilaiMinatKejuruan,
                      nilaiWawancaraBtq: student.cbtAssessment.nilaiWawancaraBtq,
                      nilaiAkhir: student.cbtAssessment.nilaiAkhir,
                      kkm: student.cbtAssessment.kkm,
                      statusProgres: student.cbtAssessment.statusProgres,
                      statusKelulusan: student.cbtAssessment.statusKelulusan,
                      jurusanDiterima: student.cbtAssessment.jurusanDiterima,
                      catatanGuru: student.cbtAssessment.catatanGuru,
                      dinilaiOlehId: student.cbtAssessment.dinilaiOlehId,
                      dinilaiOleh: student.cbtAssessment.dinilaiOleh,
                      dinilaiPada: student.cbtAssessment.dinilaiPada,
                  }
                : null,
            effectiveStatusProgres:
                student.cbtAssessment?.statusProgres ?? CbtProgressStatus.BELUM_TES,
            effectiveStatusKelulusan:
                student.cbtAssessment?.statusKelulusan ?? CbtKelulusanStatus.BELUM_DINILAI,
        }));

        return {
            data,
            total: data.length,
            summary: {
                totalSiswa,
                belumTes,
                menungguPenilaian,
                selesai,
            },
        };
    }

    async getJurusanOptions() {
        return this.prisma.jurusan.findMany({
            select: {
                id: true,
                namaJurusan: true,
                singkatan: true,
            },
            orderBy: { namaJurusan: 'asc' },
        });
    }

    async getStudentCbtDetail(studentId: string) {
        const [student, jurusanList, allQueue] = await Promise.all([
            this.prisma.pendaftaran.findUnique({
                where: { id: studentId },
                include: {
                    user: {
                        select: { id: true, nama: true, email: true },
                    },
                    cbtAssessment: {
                        include: {
                            dinilaiOleh: {
                                select: { id: true, nama: true, email: true },
                            },
                        },
                    },
                },
            }),
            this.getJurusanOptions(),
            this.prisma.pendaftaran.findMany({
                select: {
                    id: true,
                    cbtAssessment: {
                        select: { statusProgres: true },
                    },
                },
                orderBy: { createdAt: 'desc' },
            }),
        ]);

        if (!student) {
            throw new NotFoundException('Data calon siswa tidak ditemukan');
        }

        const idx = allQueue.findIndex((item) => item.id === studentId);
        const prevId = idx > 0 ? allQueue[idx - 1].id : null;
        const nextId = idx >= 0 && idx < allQueue.length - 1 ? allQueue[idx + 1].id : null;
        const nextPending =
            allQueue.find(
                (item, i) =>
                    i > idx &&
                    item.cbtAssessment?.statusProgres !== CbtProgressStatus.SELESAI,
            ) ||
            allQueue.find(
                (item) =>
                    item.id !== studentId &&
                    item.cbtAssessment?.statusProgres !== CbtProgressStatus.SELESAI,
            ) ||
            null;

        return {
            student: {
                id: student.id,
                userId: student.userId,
                nomorPendaftaran:
                    student.nomorPendaftaran || `MUSKA-${student.nisn.slice(-4)}`,
                namaLengkap: student.namaLengkap || student.user?.nama || 'Calon Siswa',
                email: student.user?.email || '-',
                noHpWa: student.noHpWa || '-',
                nisn: student.nisn,
                sekolahAsal: student.sekolahAsal || '-',
                jurusan: student.jurusan,
                statusVerifikasi: student.status,
                jadwalUjian: student.jadwalUjian || '-',
                ruangUjian: student.ruangUjian || '-',
                nilaiUjian: student.nilaiUjian,
                statusKelulusanPendaftaran: student.statusKelulusan || 'MENUNGGU',
                cbtAssessment: student.cbtAssessment,
                effectiveStatusProgres:
                    student.cbtAssessment?.statusProgres ?? CbtProgressStatus.BELUM_TES,
                effectiveStatusKelulusan:
                    student.cbtAssessment?.statusKelulusan ??
                    CbtKelulusanStatus.BELUM_DINILAI,
            },
            jurusanList,
            navigation: {
                prevId,
                nextId,
                nextPendingId: nextPending?.id || null,
                position: idx >= 0 ? idx + 1 : 1,
                total: allQueue.length,
            },
        };
    }

    async upsertAssessment(
        studentId: string,
        body: SaveCbtAssessmentDto,
        reviewer: { sub: string; email: string; role: string },
    ) {
        const student = await this.prisma.pendaftaran.findUnique({
            where: { id: studentId },
            include: {
                user: { select: { nama: true, email: true } },
            },
        });

        if (!student) {
            throw new NotFoundException('Data pendaftar calon siswa tidak ditemukan');
        }

        const nilaiAkademik = this.validateScore(body.nilaiAkademik, 'Nilai Akademik');
        const nilaiMinatKejuruan = this.validateScore(body.nilaiMinatKejuruan, 'Nilai Minat Kejuruan');
        const nilaiWawancaraBtq = this.validateScore(body.nilaiWawancaraBtq, 'Nilai Wawancara / BTQ');
        const kkm =
            body.kkm !== undefined && body.kkm !== null && String(body.kkm) !== ''
                ? this.validateScore(body.kkm, 'Batas KKM')
                : 75;

        const nilaiAkhir = Number(
            ((nilaiAkademik + nilaiMinatKejuruan + nilaiWawancaraBtq) / 3).toFixed(2),
        );

        const rawProgres = (body.statusProgres || CbtProgressStatus.SELESAI).toString().toUpperCase();
        if (!Object.values(CbtProgressStatus).includes(rawProgres as CbtProgressStatus)) {
            throw new BadRequestException('statusProgres tidak valid (BELUM_TES, MENUNGGU_PENILAIAN, SELESAI)');
        }
        const statusProgres = rawProgres as CbtProgressStatus;

        const rawKelulusan = (body.statusKelulusan || CbtKelulusanStatus.BELUM_DINILAI)
            .toString()
            .toUpperCase();
        if (!Object.values(CbtKelulusanStatus).includes(rawKelulusan as CbtKelulusanStatus)) {
            throw new BadRequestException(
                'statusKelulusan tidak valid (BELUM_DINILAI, LULUS_PILIHAN_1, LULUS_PILIHAN_2, TIDAK_LULUS)',
            );
        }
        const statusKelulusan = rawKelulusan as CbtKelulusanStatus;

        let jurusanDiterima = body.jurusanDiterima?.trim() || null;
        if (statusKelulusan === CbtKelulusanStatus.LULUS_PILIHAN_1 && !jurusanDiterima) {
            jurusanDiterima = student.jurusan;
        }
        const catatanGuru = body.catatanGuru?.trim() || null;

        let mappedPendaftaranKelulusan = 'MENUNGGU';
        if (statusProgres === CbtProgressStatus.SELESAI) {
            if (
                statusKelulusan === CbtKelulusanStatus.LULUS_PILIHAN_1 ||
                statusKelulusan === CbtKelulusanStatus.LULUS_PILIHAN_2
            ) {
                mappedPendaftaranKelulusan = 'LULUS';
            } else if (statusKelulusan === CbtKelulusanStatus.TIDAK_LULUS) {
                mappedPendaftaranKelulusan = 'TIDAK_LULUS';
            }
        }

        const now = new Date();
        const dinilaiPada = statusProgres === CbtProgressStatus.BELUM_TES ? null : now;
        const reviewerUser = await this.prisma.user.findUnique({
            where: { id: reviewer.sub },
            select: { id: true, nama: true, email: true },
        });

        const result = await this.prisma.$transaction(async (tx) => {
            const assessment = await tx.cbtAssessment.upsert({
                where: { studentId },
                create: {
                    studentId,
                    nilaiAkademik,
                    nilaiMinatKejuruan,
                    nilaiWawancaraBtq,
                    nilaiAkhir,
                    kkm,
                    statusProgres,
                    statusKelulusan,
                    jurusanDiterima,
                    catatanGuru,
                    dinilaiOlehId: reviewerUser ? reviewerUser.id : null,
                    dinilaiPada,
                },
                update: {
                    nilaiAkademik,
                    nilaiMinatKejuruan,
                    nilaiWawancaraBtq,
                    nilaiAkhir,
                    kkm,
                    statusProgres,
                    statusKelulusan,
                    jurusanDiterima,
                    catatanGuru,
                    dinilaiOlehId: reviewerUser ? reviewerUser.id : null,
                    dinilaiPada,
                },
                include: {
                    dinilaiOleh: {
                        select: { id: true, nama: true, email: true },
                    },
                },
            });

            await tx.pendaftaran.update({
                where: { id: studentId },
                data: {
                    nilaiUjian:
                        statusProgres === CbtProgressStatus.BELUM_TES ? null : nilaiAkhir,
                    statusKelulusan: mappedPendaftaranKelulusan,
                },
            });

            await tx.auditLog.create({
                data: {
                    adminId: reviewer.sub,
                    adminNama: `${reviewerUser?.nama || reviewer.email} (${reviewer.role})`,
                    aksi: 'PENILAIAN_CBT',
                    detail: `Nilai CBT ${student.namaLengkap || student.nisn}: Akademik=${nilaiAkademik}, Minat=${nilaiMinatKejuruan}, BTQ=${nilaiWawancaraBtq}, Akhir=${nilaiAkhir}, Progres=${statusProgres}, Status=${statusKelulusan}${jurusanDiterima ? `, Jurusan=${jurusanDiterima}` : ''}`,
                    targetUser: student.nisn,
                },
            });

            return assessment;
        });

        return {
            message: 'Penilaian CBT siswa berhasil disimpan dan disinkronkan',
            assessment: result,
            syncedPendaftaran: {
                nilaiUjian: statusProgres === CbtProgressStatus.BELUM_TES ? null : nilaiAkhir,
                statusKelulusan: mappedPendaftaranKelulusan,
                jurusanDiterima,
            },
        };
    }

    async getMyCbtAssessment(userId: string) {
        const pendaftaran = await this.prisma.pendaftaran.findUnique({
            where: { userId },
            include: {
                user: {
                    select: { id: true, nama: true, email: true },
                },
                cbtAssessment: {
                    include: {
                        dinilaiOleh: {
                            select: { id: true, nama: true },
                        },
                    },
                },
            },
        });

        if (!pendaftaran) {
            return {
                pendaftaran: null,
                cbtAssessment: null,
            };
        }

        const pengumumanSetting = await this.prisma.systemSetting.findUnique({
            where: { key: 'pengumumanDibuka' },
        });

        return {
            pengumumanDibuka: pengumumanSetting?.value === 'true',
            pendaftaran: {
                id: pendaftaran.id,
                nomorPendaftaran:
                    pendaftaran.nomorPendaftaran || `MUSKA-${pendaftaran.nisn.slice(-4)}`,
                namaLengkap: pendaftaran.namaLengkap || pendaftaran.user?.nama || 'Calon Siswa',
                nisn: pendaftaran.nisn,
                nik: pendaftaran.nik,
                sekolahAsal: pendaftaran.sekolahAsal || '-',
                jurusanPilihan: pendaftaran.jurusan,
                jurusanDiterima:
                    pendaftaran.cbtAssessment?.jurusanDiterima || pendaftaran.jurusan,
                jadwalUjian: pendaftaran.jadwalUjian || null,
                ruangUjian: pendaftaran.ruangUjian || null,
                nilaiUjian:
                    pendaftaran.cbtAssessment?.nilaiAkhir ?? pendaftaran.nilaiUjian ?? null,
                statusKelulusan: pendaftaran.statusKelulusan || 'MENUNGGU',
            },
            cbtAssessment: pendaftaran.cbtAssessment
                ? {
                      id: pendaftaran.cbtAssessment.id,
                      nilaiAkademik: pendaftaran.cbtAssessment.nilaiAkademik,
                      nilaiMinatKejuruan: pendaftaran.cbtAssessment.nilaiMinatKejuruan,
                      nilaiWawancaraBtq: pendaftaran.cbtAssessment.nilaiWawancaraBtq,
                      nilaiAkhir: pendaftaran.cbtAssessment.nilaiAkhir,
                      kkm: pendaftaran.cbtAssessment.kkm,
                      statusProgres: pendaftaran.cbtAssessment.statusProgres,
                      statusKelulusan: pendaftaran.cbtAssessment.statusKelulusan,
                      jurusanDiterima: pendaftaran.cbtAssessment.jurusanDiterima,
                      catatanGuru: pendaftaran.cbtAssessment.catatanGuru,
                      dinilaiPada: pendaftaran.cbtAssessment.dinilaiPada,
                      dinilaiOleh: pendaftaran.cbtAssessment.dinilaiOleh
                          ? { nama: pendaftaran.cbtAssessment.dinilaiOleh.nama || 'Tim Penguji CBT' }
                          : null,
                  }
                : null,
        };
    }
}
