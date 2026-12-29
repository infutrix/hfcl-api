import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/entities/audit-log.entity';
import { CreateFiberTypeDto } from './dto/create-fiber-type.dto';
import { FiberType } from './entities/fiber-type.entity';

/** Categories listed first, in this order; any other category follows, then "Other". */
const CATEGORY_ORDER = ['Single Mode', 'Multi Mode'];
const DEFAULT_CATEGORY = 'Other';

function categoryRank(category: string): number {
    const index = CATEGORY_ORDER.indexOf(category);
    if (index >= 0) return index;
    return category === DEFAULT_CATEGORY ? CATEGORY_ORDER.length + 1 : CATEGORY_ORDER.length;
}

@Injectable()
export class FiberTypesService {
    private readonly logger = new Logger(FiberTypesService.name);

    constructor(
        @InjectRepository(FiberType)
        private readonly fiberTypeRepository: Repository<FiberType>,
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

    async create(dto: CreateFiberTypeDto, actorId?: number): Promise<FiberType> {
        // The name column is case-insensitive, so this also finds "om3" for "OM3".
        const existing = await this.fiberTypeRepository.findOne({ where: { name: dto.name } });
        if (existing) throw new ConflictException(`Fiber type "${existing.name}" already exists`);
        return this.insert(dto.name, dto.category ?? DEFAULT_CATEGORY, actorId);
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
