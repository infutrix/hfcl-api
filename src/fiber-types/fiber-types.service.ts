import { ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/entities/audit-log.entity';
import { Batch } from '../batches/entities/batch.entity';
import { User } from '../users/entities/user.entity';
import { UserRoleIdentifier } from '../users/user-role.constants';
import { CreateFiberTypeDto } from './dto/create-fiber-type.dto';
import { UpdateFiberTypeDto } from './dto/update-fiber-type.dto';
import { FiberType } from './entities/fiber-type.entity';

/** Categories listed first, in this order; any other category follows, then "Other". */
const CATEGORY_ORDER = ['Single Mode', 'Multi Mode'];
const DEFAULT_CATEGORY = 'Other';

function categoryRank(category: string): number {
    const index = CATEGORY_ORDER.indexOf(category);
    if (index >= 0) return index;
    return category === DEFAULT_CATEGORY ? CATEGORY_ORDER.length + 1 : CATEGORY_ORDER.length;
}

/** A fiber type with the number of (not deleted) batches set to it, for the admin list. */
export type FiberTypeWithUsage = FiberType & { batch_count: number };

@Injectable()
export class FiberTypesService {
    private readonly logger = new Logger(FiberTypesService.name);

    constructor(
        @InjectRepository(FiberType)
        private readonly fiberTypeRepository: Repository<FiberType>,
        @InjectRepository(Batch)
        private readonly batchRepository: Repository<Batch>,
        private readonly auditService: AuditService,
    ) { }

    /** Grouped by category (Single Mode, Multi Mode, others, Other), then in sheet order, then by name. */
    async findAll(): Promise<FiberType[]> {
        const types = await this.fiberTypeRepository.find();
        return types.sort(
            (a, b) =>
                categoryRank(a.category) - categoryRank(b.category) ||
                a.category.localeCompare(b.category) ||
                (a.sort_order || Number.MAX_SAFE_INTEGER) - (b.sort_order || Number.MAX_SAFE_INTEGER) ||
                a.name.localeCompare(b.name),
        );
    }

    /** Same list, each with how many batches use it (names matched ignoring case, like the column). */
    async findAllWithUsage(): Promise<FiberTypeWithUsage[]> {
        const [types, usage] = await Promise.all([
            this.findAll(),
            this.batchRepository
                .createQueryBuilder('b')
                .select('LOWER(TRIM(b.fiber_type))', 'name')
                .addSelect('COUNT(*)', 'count')
                .where('b.deleted = :deleted', { deleted: false })
                .groupBy('LOWER(TRIM(b.fiber_type))')
                .getRawMany<{ name: string; count: string }>(),
        ]);
        const counts = new Map(usage.map((row) => [row.name, Number(row.count)]));
        return types.map((type) => ({ ...type, batch_count: counts.get(type.name.toLowerCase()) ?? 0 }));
    }

    async create(dto: CreateFiberTypeDto, actorId?: number): Promise<FiberType> {
        await this.assertNameFree(dto.name);
        return this.insert(dto.name, dto.category ?? DEFAULT_CATEGORY, actorId);
    }

    /**
     * Renames or regroups a fiber type (admin only). Batches keep the name they were saved with:
     * this changes the list the pickers offer, not existing batches or reports.
     */
    async update(id: number, dto: UpdateFiberTypeDto, actor: User | null): Promise<FiberType> {
        const actorId = this.assertAdmin(actor);
        const fiberType = await this.findOne(id);
        if (dto.name !== undefined && dto.name !== fiberType.name) await this.assertNameFree(dto.name, id);

        const oldValues = { name: fiberType.name, category: fiberType.category };
        if (dto.name !== undefined) fiberType.name = dto.name;
        if (dto.category !== undefined) fiberType.category = dto.category;
        const saved = await this.fiberTypeRepository.save(fiberType);
        await this.auditService.logAudit({
            user_id: actorId,
            action: AuditAction.UPDATE,
            entity_name: 'fiber_types',
            entity_id: id,
            old_values: oldValues,
            new_values: dto as Record<string, unknown>,
        });
        return saved;
    }

    /** Removes a fiber type from the list (admin only). Batches already set to it keep it. */
    async remove(id: number, actor: User | null): Promise<void> {
        const actorId = this.assertAdmin(actor);
        const fiberType = await this.findOne(id);
        await this.fiberTypeRepository.delete(id);
        await this.auditService.logAudit({
            user_id: actorId,
            action: AuditAction.DELETE,
            entity_name: 'fiber_types',
            entity_id: id,
            old_values: { name: fiberType.name, category: fiberType.category },
        });
    }

    /**
     * Adds a fiber type saved on a batch to the list if it isn't there yet (for example one an admin
     * typed under "Other"), so it can be picked for the next batch. Blank names are ignored.
     * Never throws: the batch is already saved, and a missing list entry must not fail that save.
     */
    async ensureExists(name: string | null | undefined, actorId?: number): Promise<void> {
        const trimmed = name?.trim();
        if (!trimmed) return;
        try {
            if (await this.fiberTypeRepository.exists({ where: { name: trimmed } })) return;
            await this.insert(trimmed, DEFAULT_CATEGORY, actorId);
        } catch (error) {
            // ER_DUP_ENTRY: another request added the same name in the meantime, which is all we need.
            if ((error as { code?: string }).code === 'ER_DUP_ENTRY') return;
            this.logger.warn(`Could not add fiber type "${trimmed}" to the list: ${(error as Error).message}`);
        }
    }

    private async findOne(id: number): Promise<FiberType> {
        const fiberType = await this.fiberTypeRepository.findOne({ where: { id } });
        if (!fiberType) throw new NotFoundException(`Fiber type #${id} not found`);
        return fiberType;
    }

    /** The name column is case-insensitive, so this also finds "om3" for "OM3". */
    private async assertNameFree(name: string, excludeId?: number): Promise<void> {
        const existing = await this.fiberTypeRepository.findOne({
            where: excludeId ? { name, id: Not(excludeId) } : { name },
        });
        if (existing) throw new ConflictException(`Fiber type "${existing.name}" already exists`);
    }

    private assertAdmin(actor: User | null): number {
        if (!actor || actor.userRole?.identifier !== UserRoleIdentifier.IT_ADMIN) {
            throw new ForbiddenException('Only an admin can rename or delete fiber types');
        }
        return actor.id;
    }

    private async insert(name: string, category: string, actorId?: number): Promise<FiberType> {
        const saved = await this.fiberTypeRepository.save(
            this.fiberTypeRepository.create({
                name,
                category,
                created_by: actorId ? { id: actorId } : null,
            }),
        );
        await this.auditService.logAudit({
            user_id: actorId,
            action: AuditAction.CREATE,
            entity_name: 'fiber_types',
            entity_id: saved.id,
            new_values: { name, category },
        });
        return saved;
    }
}
