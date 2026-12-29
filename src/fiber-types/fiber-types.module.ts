import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { Batch } from '../batches/entities/batch.entity';
import { FiberType } from './entities/fiber-type.entity';
import { FiberTypesController } from './fiber-types.controller';
import { FiberTypesService } from './fiber-types.service';

@Module({
    imports: [TypeOrmModule.forFeature([FiberType, Batch]), AuditModule],
    controllers: [FiberTypesController],
    providers: [FiberTypesService],
    exports: [FiberTypesService],
})
export class FiberTypesModule { }
