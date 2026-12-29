import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { FiberType } from './entities/fiber-type.entity';
import { FiberTypesController } from './fiber-types.controller';
import { FiberTypesService } from './fiber-types.service';

@Module({
    imports: [TypeOrmModule.forFeature([FiberType]), AuditModule],
    controllers: [FiberTypesController],
    providers: [FiberTypesService],
    exports: [FiberTypesService],
})
export class FiberTypesModule { }
