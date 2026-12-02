import { Module } from '@nestjs/common';
import { KipController, KipAdminController } from './kip.controller';
import { KipService } from './kip.service';
import { PrismaModule } from '../prisma/prisma.module';
import { AiIntegrationModule } from '../ai-integration/ai-integration.module';

@Module({
    imports: [PrismaModule, AiIntegrationModule],
    controllers: [KipController, KipAdminController],
    providers: [KipService],
    exports: [KipService],
})
export class KipModule { }
