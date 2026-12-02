import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { GuruCbtController, StudentCbtController } from './cbt.controller';
import { CbtService } from './cbt.service';

@Module({
    imports: [PrismaModule],
    controllers: [GuruCbtController, StudentCbtController],
    providers: [CbtService],
    exports: [CbtService],
})
export class CbtModule {}
