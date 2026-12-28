import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Batch } from './entities/batch.entity';
import { SfgStage } from './entities/sfg-stage.entity';
import { CreateBatchDto } from './dto/create-batch.dto';
import { UpdateBatchDto } from './dto/update-batch.dto';
import { BatchSearchQueryDto, BatchSearchResponse } from './dto/batch-search-query.dto';
import { User } from '../users/entities/user.entity';
import { UserRoleIdentifier } from '../users/user-role.constants';
import { Plant } from '../plants/entities/plant.entity';
import { Customer } from '../customers/entities/customer.entity';
import { CableType } from '../cable-profiles/entities/cable-type.entity';
import { CableProfile } from '../cable-profiles/entities/cable-profile.entity';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/entities/audit-log.entity';

const BATCH_RELATIONS = {
    plant: true,
    customer: true,
    sfg_stage: true,
    cable_type: true,
    cable_profile: true,
} as const;

/** Escapes LIKE wildcards so a search for "B_01" or "50%" matches literally. */
function escapeLike(value: string): string {
    return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

@Injectable()
export class BatchesService {
    constructor(
        @InjectRepository(Batch)
        private readonly batchRepository: Repository<Batch>,
        @InjectRepository(Plant)
        private readonly plantRepository: Repository<Plant>,
        @InjectRepository(Customer)
        private readonly customerRepository: Repository<Customer>,
        @InjectRepository(SfgStage)
        private readonly sfgStageRepository: Repository<SfgStage>,
        @InjectRepository(CableType)
        private readonly cableTypeRepository: Repository<CableType>,
        @InjectRepository(CableProfile)
        private readonly cableProfileRepository: Repository<CableProfile>,
        private readonly auditService: AuditService,
    ) { }

    async create(dto: CreateBatchDto, actor: User | null): Promise<Batch> {
        const actorId = this.assertAdmin(actor);
        await this.assertUniqueBatchName(dto.batch_name);
        await this.assertConfigExists(dto);

        const batch = this.batchRepository.create({
            batch: dto.batch_name,
            fiber_type: dto.fiber_type,
            status: dto.status ?? true,
            plant: { id: dto.plant_id } as Plant,
            customer: { id: dto.customer_id } as Customer,
            sfg_stage: { id: dto.sfg_stage_id } as SfgStage,
            cable_type: { id: dto.cable_type_id } as CableType,
            cable_profile: { id: dto.cable_profile_id } as CableProfile,
            created_by: { id: actorId } as User,
            modified_by: { id: actorId } as User,
        });
        const saved = await this.batchRepository.save(batch);
        await this.auditService.logAudit({
            user_id: actorId,
            action: AuditAction.CREATE,
            entity_name: 'batches',
            entity_id: saved.id,
            new_values: dto as unknown as Record<string, unknown>,
        });
        return this.findOne(saved.id);
    }

    /** Every batch that is not deleted, newest first. */
    async findAll(): Promise<Batch[]> {
        return this.batchRepository.find({
            where: { deleted: false },
            relations: BATCH_RELATIONS,
            order: { created_at: 'DESC', id: 'DESC' },
        });
    }

    /**
     * Active batches for the tester's batch picker: a page at a time, newest first, optionally
     * filtered by part of the batch number.
     */
    async search(query: BatchSearchQueryDto): Promise<BatchSearchResponse<Batch>> {
        const page = query.page ?? 1;
        const limit = query.limit ?? 10;

        const qb = this.batchRepository
            .createQueryBuilder('b')
            .leftJoinAndSelect('b.plant', 'plant')
            .leftJoinAndSelect('b.customer', 'customer')
            .leftJoinAndSelect('b.sfg_stage', 'sfg_stage')
            .leftJoinAndSelect('b.cable_type', 'cable_type')
            .leftJoinAndSelect('b.cable_profile', 'cable_profile')
            .where('b.deleted = :deleted', { deleted: false })
            .andWhere('b.status = :status', { status: true });

        if (query.q) {
            qb.andWhere('b.batch_name LIKE :q', { q: `%${escapeLike(query.q)}%` });
        }

        const [items, total] = await qb
            .orderBy('b.created_at', 'DESC')
            .addOrderBy('b.id', 'DESC')
            .skip((page - 1) * limit)
            .take(limit)
            .getManyAndCount();

        return { items, total, page, limit, has_more: page * limit < total };
    }

    async findOne(id: number): Promise<Batch> {
        const batch = await this.batchRepository.findOne({
            where: { id, deleted: false },
            relations: BATCH_RELATIONS,
        });
        if (!batch) throw new NotFoundException(`Batch #${id} not found`);
        return batch;
    }

    async update(id: number, dto: UpdateBatchDto, actor: User | null): Promise<Batch> {
        const actorId = this.assertAdmin(actor);
        const batch = await this.findOne(id);
        const oldValues = this.toAuditValues(batch);

        if (dto.batch_name !== undefined && dto.batch_name !== batch.batch) {
            await this.assertUniqueBatchName(dto.batch_name, id);
            batch.batch = dto.batch_name;
        }

        // The profile must still match the cable type when only one of them changes.
        await this.assertConfigExists({
            plant_id: dto.plant_id,
            customer_id: dto.customer_id,
            sfg_stage_id: dto.sfg_stage_id,
            cable_type_id: dto.cable_type_id ?? batch.cable_type?.id,
            cable_profile_id: dto.cable_profile_id ?? batch.cable_profile?.id,
        });

        if (dto.fiber_type !== undefined) batch.fiber_type = dto.fiber_type;
        if (dto.status !== undefined) batch.status = dto.status;
        if (dto.plant_id !== undefined) batch.plant = { id: dto.plant_id } as Plant;
        if (dto.customer_id !== undefined) batch.customer = { id: dto.customer_id } as Customer;
        if (dto.sfg_stage_id !== undefined) batch.sfg_stage = { id: dto.sfg_stage_id } as SfgStage;
        if (dto.cable_type_id !== undefined) batch.cable_type = { id: dto.cable_type_id } as CableType;
        if (dto.cable_profile_id !== undefined) batch.cable_profile = { id: dto.cable_profile_id } as CableProfile;
        batch.modified_by = { id: actorId } as User;

        await this.batchRepository.save(batch);
        await this.auditService.logAudit({
            user_id: actorId,
            action: AuditAction.UPDATE,
            entity_name: 'batches',
            entity_id: id,
            old_values: oldValues,
            new_values: dto as unknown as Record<string, unknown>,
        });
        return this.findOne(id);
    }

    /** Soft delete: testing sessions keep their link to the batch. */
    async remove(id: number, actor: User | null): Promise<void> {
        const actorId = this.assertAdmin(actor);
        const batch = await this.findOne(id);
        batch.deleted = true;
        batch.modified_by = { id: actorId } as User;
        await this.batchRepository.save(batch);
        await this.auditService.logAudit({
            user_id: actorId,
            action: AuditAction.DELETE,
            entity_name: 'batches',
            entity_id: id,
        });
    }

    /** Returns the admin's user id. */
    private assertAdmin(actor: User | null): number {
        if (!actor || actor.userRole?.identifier !== UserRoleIdentifier.IT_ADMIN) {
            throw new ForbiddenException('Only an admin can create, change or delete batches');
        }
        return actor.id;
    }

    /** Batch numbers are drum numbers, so they are unique across all plants. */
    private async assertUniqueBatchName(batchName: string, excludeId?: number): Promise<void> {
        const qb = this.batchRepository
            .createQueryBuilder('b')
            .where('b.batch_name = :batchName', { batchName })
            .andWhere('b.deleted = :deleted', { deleted: false });
        if (excludeId != null) qb.andWhere('b.id != :excludeId', { excludeId });
        if (await qb.getExists()) {
            throw new ConflictException(`Batch number "${batchName}" already exists`);
        }
    }

    private async assertConfigExists(ids: {
        plant_id?: number;
        customer_id?: number;
        sfg_stage_id?: number;
        cable_type_id?: number;
        cable_profile_id?: number;
    }): Promise<void> {
        if (ids.plant_id != null && !(await this.plantRepository.existsBy({ id: ids.plant_id }))) {
            throw new NotFoundException(`Plant #${ids.plant_id} not found`);
        }
        if (
            ids.customer_id != null &&
            !(await this.customerRepository.existsBy({ id: ids.customer_id, deleted: false }))
        ) {
            throw new NotFoundException(`Customer #${ids.customer_id} not found`);
        }
        if (
            ids.sfg_stage_id != null &&
            !(await this.sfgStageRepository.existsBy({ id: ids.sfg_stage_id, deleted: false }))
        ) {
            throw new NotFoundException(`SFG stage #${ids.sfg_stage_id} not found`);
        }
        if (
            ids.cable_type_id != null &&
            !(await this.cableTypeRepository.existsBy({ id: ids.cable_type_id, deleted: false }))
        ) {
            throw new NotFoundException(`Cable type #${ids.cable_type_id} not found`);
        }
        if (ids.cable_profile_id != null) {
            const profile = await this.cableProfileRepository.findOne({
                where: { id: ids.cable_profile_id, deleted: false },
                relations: { cable_type: true },
            });
            if (!profile) throw new NotFoundException(`Cable profile #${ids.cable_profile_id} not found`);
            if (ids.cable_type_id != null && profile.cable_type?.id !== ids.cable_type_id) {
                throw new BadRequestException(
                    `Cable profile "${profile.cable_profile_name}" does not belong to the selected cable type`,
                );
            }
        }
    }

    private toAuditValues(batch: Batch): Record<string, unknown> {
        return {
            batch_name: batch.batch,
            fiber_type: batch.fiber_type,
            status: batch.status,
            plant_id: batch.plant?.id ?? null,
            customer_id: batch.customer?.id ?? null,
            sfg_stage_id: batch.sfg_stage?.id ?? null,
            cable_type_id: batch.cable_type?.id ?? null,
            cable_profile_id: batch.cable_profile?.id ?? null,
        };
    }
}
