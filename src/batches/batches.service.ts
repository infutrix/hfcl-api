import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Repository } from 'typeorm';
import { Batch, BatchTestingSummary } from './entities/batch.entity';
import { BatchCableProfile, BatchCableProfileStatus } from './entities/batch-cable-profile.entity';
import { BatchFiberTesting } from './entities/batch-fiber-testing.entity';
import { SfgStage } from './entities/sfg-stage.entity';
import { CreateBatchDto } from './dto/create-batch.dto';
import { UpdateBatchDto } from './dto/update-batch.dto';
import { StartBatchDto } from './dto/start-batch.dto';
import { BatchSearchQueryDto, BatchSearchResponse } from './dto/batch-search-query.dto';
import { User } from '../users/entities/user.entity';
import { UserRoleIdentifier } from '../users/user-role.constants';
import { Plant } from '../plants/entities/plant.entity';
import { Customer } from '../customers/entities/customer.entity';
import { CableType } from '../cable-profiles/entities/cable-type.entity';
import { CableProfile } from '../cable-profiles/entities/cable-profile.entity';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/entities/audit-log.entity';
import { BatchCableProfilesService } from './batch-cable-profiles.service';
import { FiberTypesService } from '../fiber-types/fiber-types.service';
import { claimBatchForTester, testerName } from './batch-claim.util';

/** Fields of a batch only an admin may change; the tester holding it sets everything else. */
const ADMIN_ONLY_FIELDS = ['batch_name', 'status', 'plant_id'] as const;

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
        @InjectRepository(BatchCableProfile)
        private readonly batchCableProfileRepository: Repository<BatchCableProfile>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
        private readonly auditService: AuditService,
        private readonly batchCableProfilesService: BatchCableProfilesService,
        private readonly fiberTypesService: FiberTypesService,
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
        await this.fiberTypesService.ensureExists(dto.fiber_type, actorId);
        await this.auditService.logAudit({
            user_id: actorId,
            action: AuditAction.CREATE,
            entity_name: 'batches',
            entity_id: saved.id,
            new_values: dto as unknown as Record<string, unknown>,
        });
        return this.findOne(saved.id);
    }

    /**
     * A tester types a batch (drum) number on the QA dashboard and presses Done.
     * - New number: creates the batch in the tester's plant and gives it to them. They set its
     *   customer, SFG stage, fiber type and cable profile afterwards (see update).
     * - Their own batch, or one nobody holds: opens it for them.
     * - Held by another tester: 409 with code BATCH_IN_USE naming that tester, unless take_over is
     *   set. Taking over moves the batch and its open session to this tester, so the next fiber
     *   tests are recorded under their name. Results already saved stay with whoever tested them.
     */
    async start(dto: StartBatchDto, actor: User | null): Promise<Batch> {
        if (!actor?.id) throw new BadRequestException('Authenticated user is required');

        const existing = await this.batchRepository.findOne({
            where: { batch: dto.batch_name, deleted: false },
            relations: { assigned_to: true },
        });

        if (!existing) {
            const batch = this.batchRepository.create({
                batch: dto.batch_name,
                fiber_type: '',
                status: true,
                plant: actor.plant ? ({ id: actor.plant.id } as Plant) : null,
                assigned_to: { id: actor.id } as User,
                assigned_at: new Date(),
                created_by: { id: actor.id } as User,
                modified_by: { id: actor.id } as User,
            });
            const saved = await this.batchRepository.save(batch);
            await this.auditService.logAudit({
                user_id: actor.id,
                action: AuditAction.CREATE,
                entity_name: 'batches',
                entity_id: saved.id,
                new_values: { batch_name: dto.batch_name, assigned_to_id: actor.id, source: 'qa_dashboard' },
            });
            return this.findOne(saved.id);
        }

        if (!existing.status) {
            throw new BadRequestException(`Batch "${existing.batch}" is inactive. Ask an admin to activate it.`);
        }
        await this.assertNotCompleted(existing);

        const holder = existing.assigned_to;
        if (!holder) {
            if (await claimBatchForTester(this.batchRepository, existing, actor.id)) {
                await this.auditService.logAudit({
                    user_id: actor.id,
                    action: AuditAction.UPDATE,
                    entity_name: 'batches',
                    entity_id: existing.id,
                    old_values: { assigned_to_id: null },
                    new_values: { assigned_to_id: actor.id },
                });
            }
        } else if (holder.id !== actor.id) {
            if (!dto.take_over) {
                const name = testerName(holder);
                throw new ConflictException({
                    statusCode: 409,
                    error: 'Conflict',
                    code: 'BATCH_IN_USE',
                    message: `${name} is testing batch "${existing.batch}".`,
                    assigned_to: { id: holder.id, name },
                });
            }
            await this.takeOver(existing.id, holder.id, actor.id);
        }
        return this.findOne(existing.id);
    }

    /**
     * A batch whose test session was saved as completed, or approved (verified) by an admin or plant
     * supervisor, is finished: testers can't open it again from the QA dashboard. 409 BATCH_COMPLETED.
     */
    private async assertNotCompleted(batch: Batch): Promise<void> {
        const session = await this.batchCableProfileRepository.findOne({
            where: { batch: { id: batch.id }, deleted: false },
            relations: { verified_by: true },
            order: { id: 'DESC' },
        });
        if (!session) return;
        const approved = !!session.verified_at;
        if (!approved && session.status !== BatchCableProfileStatus.COMPLETED) return;
        throw new ConflictException({
            statusCode: 409,
            error: 'Conflict',
            code: 'BATCH_COMPLETED',
            message: approved
                ? `Batch "${batch.batch}" is already completed and approved${session.verified_by ? ` by ${testerName(session.verified_by)}` : ''}.`
                : `Batch "${batch.batch}" is already completed.`,
        });
    }

    /** Moves the batch and its open sessions to the tester who confirmed the take-over. */
    private async takeOver(batchId: number, previousTesterId: number, testerId: number): Promise<void> {
        await this.batchRepository.update(batchId, {
            assigned_to: { id: testerId } as User,
            assigned_at: new Date(),
            modified_by: { id: testerId } as User,
        });
        await this.batchCableProfileRepository.update(
            { batch: { id: batchId }, deleted: false },
            { operator: { id: testerId } as User, modified_by: { id: testerId } as User },
        );
        await this.auditService.logAudit({
            user_id: testerId,
            action: AuditAction.UPDATE,
            entity_name: 'batches',
            entity_id: batchId,
            old_values: { assigned_to_id: previousTesterId },
            new_values: { assigned_to_id: testerId, reason: 'Taken over on the QA dashboard' },
        });
    }

    /** Every batch that is not deleted, newest first. */
    async findAll(): Promise<Batch[]> {
        const batches = await this.batchRepository.find({
            where: { deleted: false },
            // assigned_to comes back without the password (User.password is @Exclude()d).
            relations: { ...BATCH_RELATIONS, assigned_to: true },
            order: { created_at: 'DESC', id: 'DESC' },
        });
        const summaries = await this.testingSummaries(batches.map((b) => b.id));
        for (const batch of batches) batch.testing = summaries.get(batch.id);
        return batches;
    }

    /**
     * Active batches for the testing app, a page at a time, newest first, optionally filtered by
     * part of the batch number. scope "mine" is the tester's picked-up batches (the QA dashboard
     * picker); "available" is what nobody has picked up yet (the testing app dashboard).
     */
    async search(query: BatchSearchQueryDto, actor: User | null): Promise<BatchSearchResponse<Batch>> {
        const page = query.page ?? 1;
        const limit = query.limit ?? 10;
        const scope = query.scope ?? 'mine';

        const qb = this.batchRepository
            .createQueryBuilder('b')
            .leftJoinAndSelect('b.plant', 'plant')
            .leftJoinAndSelect('b.customer', 'customer')
            .leftJoinAndSelect('b.sfg_stage', 'sfg_stage')
            .leftJoinAndSelect('b.cable_type', 'cable_type')
            .leftJoinAndSelect('b.cable_profile', 'cable_profile')
            // Only the tester's name: never the rest of the user row.
            .leftJoin('b.assigned_to', 'assigned_to')
            .addSelect(['assigned_to.id', 'assigned_to.first_name', 'assigned_to.last_name'])
            .where('b.deleted = :deleted', { deleted: false })
            .andWhere('b.status = :status', { status: true });

        if (scope === 'available') {
            // Testers can only pick batches an admin has fully set up.
            qb.andWhere('b.assigned_to_id IS NULL')
                .andWhere('b.sfg_stage_id IS NOT NULL')
                .andWhere('b.cable_profile_id IS NOT NULL')
                .andWhere("b.fiber_type <> ''");
        } else if (!this.isAdmin(actor)) {
            qb.andWhere('b.assigned_to_id = :testerId', { testerId: actor?.id ?? 0 });
        }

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
            // The users come back without the password: User.password is @Exclude()d
            // and the global ClassSerializerInterceptor strips it.
            relations: { ...BATCH_RELATIONS, created_by: true, modified_by: true, assigned_to: true },
        });
        if (!batch) throw new NotFoundException(`Batch #${id} not found`);
        batch.testing = (await this.testingSummaries([id])).get(id);
        return batch;
    }

    /**
     * Admins can change anything. The tester holding the batch sets its customer, SFG stage, fiber
     * type and cable type / profile from the QA dashboard, one field at a time as they pick them.
     */
    async update(id: number, dto: UpdateBatchDto, actor: User | null): Promise<Batch> {
        const batch = await this.findOne(id);
        const actorId = this.assertCanEdit(batch, actor, dto);
        const oldValues = this.toAuditValues(batch);

        // The fiber matrix of a session is built from the cable profile, so a new cable type or
        // profile needs a new session. Anything already saved would be lost: the user must confirm.
        const profileChanging =
            (dto.cable_type_id !== undefined && dto.cable_type_id !== batch.cable_type?.id) ||
            (dto.cable_profile_id !== undefined && dto.cable_profile_id !== batch.cable_profile?.id);
        if (profileChanging && batch.testing?.has_saved_data && !dto.reset_test_data) {
            const testedFibers = batch.testing.tested_fibers;
            throw new ConflictException(
                `Testing has already started on batch "${batch.batch}"` +
                    (testedFibers > 0 ? `: ${testedFibers} fiber(s) tested. ` : '. ') +
                    'Changing the cable type or profile deletes the saved results. Confirm to continue.',
            );
        }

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
        // A type typed by hand (admin "Other") joins the list so it can be picked next time.
        if (dto.fiber_type !== undefined) await this.fiberTypesService.ensureExists(dto.fiber_type, actorId);
        await this.auditService.logAudit({
            user_id: actorId,
            action: AuditAction.UPDATE,
            entity_name: 'batches',
            entity_id: id,
            old_values: oldValues,
            new_values: dto as unknown as Record<string, unknown>,
        });

        if (profileChanging) {
            await this.resetTestSessions(batch, actorId);
        } else {
            await this.syncSessionConfig(id, dto, actorId);
        }
        return this.findOne(id);
    }

    /**
     * Deletes (soft) the batch's testing sessions and their results after its cable type or profile
     * changed, then opens a fresh pending session for the tester holding the batch, built on the
     * new profile. The tester keeps the batch.
     */
    private async resetTestSessions(batch: Batch, actorId: number): Promise<void> {
        const sessions = await this.batchCableProfileRepository.find({
            where: { batch: { id: batch.id }, deleted: false },
            select: { id: true },
        });
        if (sessions.length > 0) {
            const ids = sessions.map((s) => s.id);
            await this.batchCableProfileRepository.update(
                { id: In(ids) },
                { deleted: true, modified_by: { id: actorId } as User },
            );
            await this.auditService.logAudit({
                user_id: actorId,
                action: AuditAction.DELETE,
                entity_name: 'batch_cable_profiles',
                entity_id: batch.id,
                old_values: { batch_id: batch.id, session_ids: ids, tested_fibers: batch.testing?.tested_fibers ?? 0 },
                new_values: { reason: 'Batch cable type or profile changed' },
            });
        }

        if (batch.assigned_to) {
            const tester = await this.userRepository.findOne({
                where: { id: batch.assigned_to.id },
                relations: { plant: true, userRole: true },
            });
            if (tester) {
                await this.batchCableProfilesService.create({ batch_id: batch.id, fiber_type: batch.fiber_type }, tester);
            }
        }
    }

    /**
     * SFG stage, customer and fiber type do not change the fiber matrix: the open session takes the
     * new values and keeps its results.
     */
    private async syncSessionConfig(batchId: number, dto: UpdateBatchDto, actorId: number): Promise<void> {
        const patch: Partial<Pick<BatchCableProfile, 'sfg_stage' | 'customer' | 'fiber_type' | 'modified_by'>> = {};
        if (dto.sfg_stage_id !== undefined) patch.sfg_stage = { id: dto.sfg_stage_id } as SfgStage;
        if (dto.customer_id !== undefined) patch.customer = { id: dto.customer_id } as Customer;
        if (dto.fiber_type !== undefined) patch.fiber_type = dto.fiber_type;
        if (Object.keys(patch).length === 0) return;
        patch.modified_by = { id: actorId } as User;

        const sessions = await this.batchCableProfileRepository.find({
            where: { batch: { id: batchId }, deleted: false },
            select: { id: true },
        });
        if (sessions.length === 0) return;
        await this.batchCableProfileRepository.update({ id: In(sessions.map((s) => s.id)) }, patch);
    }

    /** Per batch: open sessions and how many fibers have a saved result. */
    private async testingSummaries(batchIds: number[]): Promise<Map<number, BatchTestingSummary>> {
        const summaries = new Map<number, BatchTestingSummary>(
            batchIds.map((id) => [id, { session_count: 0, tested_fibers: 0, has_saved_data: false }]),
        );
        if (batchIds.length === 0) return summaries;

        const rows = await this.batchCableProfileRepository
            .createQueryBuilder('bcp')
            .leftJoin(BatchFiberTesting, 'bft', 'bft.batch_cable_profile_id = bcp.id AND bft.testing_counter > 0')
            .select('bcp.batch_id', 'batch_id')
            .addSelect('COUNT(DISTINCT bcp.id)', 'session_count')
            .addSelect('COUNT(bft.id)', 'tested_fibers')
            .where('bcp.deleted = :deleted', { deleted: false })
            .andWhere('bcp.batch_id IN (:...batchIds)', { batchIds })
            .groupBy('bcp.batch_id')
            .getRawMany<{ batch_id: number; session_count: string; tested_fibers: string }>();

        for (const row of rows) {
            const testedFibers = Number(row.tested_fibers);
            summaries.set(Number(row.batch_id), {
                session_count: Number(row.session_count),
                tested_fibers: testedFibers,
                has_saved_data: testedFibers > 0,
            });
        }

        // Physical parameters and length / IOR readings are only stored once the tester saves them.
        const withOtherData = await this.batchCableProfileRepository
            .createQueryBuilder('bcp')
            .select('DISTINCT bcp.batch_id', 'batch_id')
            .where('bcp.deleted = :deleted', { deleted: false })
            .andWhere('bcp.batch_id IN (:...batchIds)', { batchIds })
            .andWhere(
                new Brackets((qb) => {
                    qb.where(
                        'EXISTS (SELECT 1 FROM batch_physical_params bpp WHERE bpp.batch_cable_profile_id = bcp.id)',
                    ).orWhere(
                        'EXISTS (SELECT 1 FROM batch_cable_wavelength_testing bcwt WHERE bcwt.batch_cable_profile_id = bcp.id ' +
                            'AND (bcwt.ior_value_in_nm IS NOT NULL OR bcwt.fiber_value IS NOT NULL))',
                    );
                }),
            )
            .getRawMany<{ batch_id: number }>();
        for (const row of withOtherData) {
            const summary = summaries.get(Number(row.batch_id));
            if (summary) summary.has_saved_data = true;
        }
        return summaries;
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

    /**
     * A tester picks up a batch from the testing app dashboard. Only they can test it from then on,
     * until an admin releases it. Also opens the tester's pending session on it, so the batch shows
     * in their tests straight away. Picking up a batch you already have is a no-op.
     */
    async pick(id: number, actor: User | null): Promise<Batch> {
        if (!actor?.id) throw new BadRequestException('Authenticated user is required');
        const batch = await this.findOne(id);
        if (!batch.status) {
            throw new BadRequestException(`Batch "${batch.batch}" is inactive. Ask an admin to activate it.`);
        }
        if (!batch.sfg_stage || !batch.cable_profile || !batch.fiber_type) {
            throw new BadRequestException(
                `Batch "${batch.batch}" is not fully set up yet. Ask an admin to complete it before testing.`,
            );
        }

        const assigned = await claimBatchForTester(this.batchRepository, batch, actor.id);
        if (assigned) {
            await this.auditService.logAudit({
                user_id: actor.id,
                action: AuditAction.UPDATE,
                entity_name: 'batches',
                entity_id: id,
                old_values: { assigned_to_id: null },
                new_values: { assigned_to_id: actor.id },
            });
        }
        await this.batchCableProfilesService.create({ batch_id: id, fiber_type: batch.fiber_type }, actor);
        return this.findOne(id);
    }

    /** Admin only: frees a picked-up batch so any tester can pick it up again. */
    async release(id: number, actor: User | null): Promise<Batch> {
        const actorId = this.assertAdmin(actor);
        const batch = await this.findOne(id);
        if (!batch.assigned_to) return batch;

        await this.batchRepository.update(id, {
            assigned_to: null,
            assigned_at: null,
            modified_by: { id: actorId } as User,
        });
        await this.auditService.logAudit({
            user_id: actorId,
            action: AuditAction.UPDATE,
            entity_name: 'batches',
            entity_id: id,
            old_values: { assigned_to_id: batch.assigned_to.id },
            new_values: { assigned_to_id: null },
        });
        return this.findOne(id);
    }

    private isAdmin(actor: User | null): boolean {
        return actor?.userRole?.identifier === UserRoleIdentifier.IT_ADMIN;
    }

    /**
     * Returns the editor's user id. Admins may change any field; the tester holding the batch may
     * change everything except its number, status and plant.
     */
    private assertCanEdit(batch: Batch, actor: User | null, dto: UpdateBatchDto): number {
        if (this.isAdmin(actor)) return actor!.id;
        if (!actor?.id) throw new ForbiddenException('Authenticated user is required');
        if (batch.assigned_to?.id !== actor.id) {
            throw new ForbiddenException(
                batch.assigned_to
                    ? `${testerName(batch.assigned_to)} is testing batch "${batch.batch}". Open it from the QA dashboard to take it over.`
                    : `Open batch "${batch.batch}" from the QA dashboard before changing it.`,
            );
        }
        const blocked = ADMIN_ONLY_FIELDS.filter((field) => dto[field] !== undefined);
        if (blocked.length > 0) {
            throw new ForbiddenException(`Only an admin can change the batch's ${blocked.join(', ')}`);
        }
        return actor.id;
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
