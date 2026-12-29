import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BatchCableProfile, BatchCableProfileStatus } from './entities/batch-cable-profile.entity';
import { User } from '../users/entities/user.entity';
import { CableProfile } from '../cable-profiles/entities/cable-profile.entity';
import { CableType } from '../cable-profiles/entities/cable-type.entity';
import { Customer } from '../customers/entities/customer.entity';
import { OtdrDevice } from '../otdr-devices/entities/otdr-device.entity';
import { Plant } from '../plants/entities/plant.entity';
import { Batch } from './entities/batch.entity';
import { SfgStage } from './entities/sfg-stage.entity';
import { CreateBatchCableProfileDto } from './dto/create-batch-cable-profile.dto';
import { UpdateBatchCableProfileDto } from './dto/update-batch-cable-profile.dto';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/entities/audit-log.entity';
import { UserRoleIdentifier } from '../users/user-role.constants';

import { BatchFiberTestingService } from './batch-fiber-testing.service';
import { batchCableProfileListRelations } from './batch-cable-profile.relations';
import { claimBatchForTester } from './batch-claim.util';

const batchCableProfileRelations = batchCableProfileListRelations;

@Injectable()
export class BatchCableProfilesService {
    constructor(
        @InjectRepository(BatchCableProfile)
        private readonly batchCableProfileRepository: Repository<BatchCableProfile>,
        @InjectRepository(Batch)
        private readonly batchRepository: Repository<Batch>,
        @InjectRepository(CableProfile)
        private readonly cableProfileRepository: Repository<CableProfile>,
        @InjectRepository(SfgStage)
        private readonly sfgStageRepository: Repository<SfgStage>,
        private readonly auditService: AuditService,
        private readonly batchFiberTestingService: BatchFiberTestingService,
    ) { }

    async create(input: CreateBatchCableProfileDto, actor?: User | null): Promise<BatchCableProfile> {
        const dto = await this.applyBatchConfig(input, actor ?? null);
        const actorId = actor?.id;
        const plantId = actor?.plant?.id ?? null;
        let cable_type: CableType | null | undefined;
        if (dto.cable_profile_id != null) {
            const profile = await this.cableProfileRepository.findOne({
                where: { id: dto.cable_profile_id },
                relations: { cable_type: true },
            });
            if (!profile) {
                throw new NotFoundException(`Cable Profile #${dto.cable_profile_id} not found`);
            }
            cable_type = profile.cable_type ? ({ id: profile.cable_type.id } as CableType) : null;
        }

        let batch_name = '';
        let batchRef: Batch | undefined;
        if (dto.batch_id != null) {
            const batchEntity = await this.batchRepository.findOne({ where: { id: dto.batch_id } });
            if (!batchEntity) {
                throw new NotFoundException(`Batch #${dto.batch_id} not found`);
            }
            batch_name = batchEntity.batch;
            batchRef = { id: dto.batch_id } as Batch;
        }

        if (dto.stage_id != null) {
            const stage = await this.sfgStageRepository.findOne({
                where: { id: dto.stage_id, deleted: false },
            });
            if (!stage) {
                throw new NotFoundException(`SFG stage #${dto.stage_id} not found`);
            }
        }

        const existing = await this.findExistingBySessionKeys(dto);
        if (existing) {
            // A batch has one session (one report). Switching OTDR, or the batch passing to another
            // tester after an admin release, updates that session instead of opening a new one.
            const oldValues: Record<string, unknown> = {};
            const newValues: Record<string, unknown> = {};
            const patch: Partial<Pick<BatchCableProfile, 'fiber_type' | 'otdr_device' | 'operator'>> = {};
            if (dto.fiber_type && existing.fiber_type !== dto.fiber_type) {
                patch.fiber_type = dto.fiber_type;
                oldValues.fiber_type = existing.fiber_type;
                newValues.fiber_type = dto.fiber_type;
            }
            if (dto.otdr_device_id && existing.otdr_device?.id !== dto.otdr_device_id) {
                patch.otdr_device = { id: dto.otdr_device_id } as OtdrDevice;
                oldValues.otdr_device_id = existing.otdr_device?.id ?? null;
                newValues.otdr_device_id = dto.otdr_device_id;
            }
            if (actorId && !this.isAdmin(actor) && existing.operator?.id !== actorId) {
                patch.operator = { id: actorId } as User;
                oldValues.operator_id = existing.operator?.id ?? null;
                newValues.operator_id = actorId;
            }
            if (Object.keys(patch).length > 0) {
                await this.batchCableProfileRepository.update(existing.id, {
                    ...patch,
                    ...(actorId ? { modified_by: { id: actorId } as User } : {}),
                });
                await this.auditService.logAudit({
                    user_id: actorId,
                    action: AuditAction.UPDATE,
                    entity_name: 'batch_cable_profiles',
                    entity_id: existing.id,
                    old_values: oldValues,
                    new_values: newValues,
                });
            }
            return this.findOne(existing.id);
        }

        const row = this.batchCableProfileRepository.create({
            fiber_type: dto.fiber_type,
            batch: batchRef,
            batch_name,
            plant: plantId != null ? ({ id: plantId } as Plant) : undefined,
            otdr_device: dto.otdr_device_id != null ? ({ id: dto.otdr_device_id } as OtdrDevice) : undefined,
            otdr_length_km: dto.otdr_length_km ?? null,
            cable_profile: dto.cable_profile_id != null ? ({ id: dto.cable_profile_id } as CableProfile) : undefined,
            ...(dto.cable_profile_id != null ? { cable_type } : {}),
            operator: actorId ? ({ id: actorId } as User) : undefined,
            customer: dto.customer_id != null ? ({ id: dto.customer_id } as Customer) : undefined,
            sfg_stage: dto.stage_id != null ? ({ id: dto.stage_id } as SfgStage) : undefined,
            status: dto.status ?? BatchCableProfileStatus.PENDING,
            created_by: actorId ? ({ id: actorId } as User) : undefined,
            modified_by: actorId ? ({ id: actorId } as User) : undefined,
        });

        const saved = await this.batchCableProfileRepository.save(row);

        try {
            await this.batchFiberTestingService.saveFiberTestingMatrix(saved.id);
        } catch (error) {
            await this.batchCableProfileRepository.remove(saved);
            throw error;
        }
    
        await this.auditService.logAudit({
            user_id: actorId,
            action: AuditAction.CREATE,
            entity_name: 'batch_cable_profiles',
            entity_id: saved.id,
            new_values: dto as unknown as Record<string, unknown>,
        });
        return this.findOne(saved.id);
    }

    async findAll(actor: User | null): Promise<BatchCableProfile[]> {
        const isAdmin = actor?.userRole?.identifier === UserRoleIdentifier.IT_ADMIN;

        if (isAdmin) {
            return this.batchCableProfileRepository.find({
                where: { deleted: false },
                relations: { ...batchCableProfileRelations },
                order: { id: 'ASC' },
            });
        }

        const plantId = actor?.plant?.id ?? null;
        if (plantId == null) {
            return [];
        }

        return this.batchCableProfileRepository.find({
            where: { deleted: false, plant: { id: plantId } },
            relations: { ...batchCableProfileRelations },
            order: { id: 'ASC' },
        });
    }

    async findOne(id: number): Promise<BatchCableProfile> {
        const row = await this.batchCableProfileRepository.findOne({
            where: { id, deleted: false },
            relations: { ...batchCableProfileRelations },
        });
        if (!row) throw new NotFoundException(`Batch cable profile #${id} not found`);
        return row;
    }

    async update(id: number, dto: UpdateBatchCableProfileDto, actorId?: number): Promise<BatchCableProfile> {
        const row = await this.findOne(id);
        const oldValues = { ...row };

        if (dto.fiber_type !== undefined) row.fiber_type = dto.fiber_type;

        if (dto.batch_id !== undefined) {
            if (dto.batch_id != null) {
                const batchEntity = await this.batchRepository.findOne({ where: { id: dto.batch_id } });
                if (!batchEntity) {
                    throw new NotFoundException(`Batch #${dto.batch_id} not found`);
                }
                row.batch = { id: dto.batch_id } as Batch;
                row.batch_name = batchEntity.batch;
            } else {
                row.batch = null;
                row.batch_name = '';
            }
        }
        if (dto.otdr_device_id !== undefined) {
            row.otdr_device = dto.otdr_device_id != null ? ({ id: dto.otdr_device_id } as OtdrDevice) : null;
        }
        if (dto.otdr_length_km !== undefined) {
            row.otdr_length_km = dto.otdr_length_km ?? null;
        }
        if (dto.cable_profile_id !== undefined) {
            if (dto.cable_profile_id != null) {
                const profile = await this.cableProfileRepository.findOne({
                    where: { id: dto.cable_profile_id },
                    relations: { cable_type: true },
                });
                if (!profile) {
                    throw new NotFoundException(`Cable Profile #${dto.cable_profile_id} not found`);
                }
                row.cable_profile = { id: dto.cable_profile_id } as CableProfile;
                row.cable_type = profile.cable_type ? ({ id: profile.cable_type.id } as CableType) : null;
            } else {
                row.cable_profile = null;
                row.cable_type = null;
            }
        }
    
        row.operator = actorId ? ({ id: actorId } as User) : null;
        
        if (dto.customer_id !== undefined) {
            row.customer = dto.customer_id != null ? ({ id: dto.customer_id } as Customer) : null;
        }

        if (dto.stage_id !== undefined) {
            if (dto.stage_id != null) {
                const stage = await this.sfgStageRepository.findOne({
                    where: { id: dto.stage_id, deleted: false },
                });
                if (!stage) {
                    throw new NotFoundException(`SFG stage #${dto.stage_id} not found`);
                }
                row.sfg_stage = { id: dto.stage_id } as SfgStage;
            } else {
                row.sfg_stage = null;
            }
        }

        if (dto.status !== undefined) {
            row.status = dto.status;
        }

        row.modified_by = actorId ? ({ id: actorId } as User) : row.modified_by;
        await this.batchCableProfileRepository.save(row);
        await this.auditService.logAudit({
            user_id: actorId,
            action: AuditAction.UPDATE,
            entity_name: 'batch_cable_profiles',
            entity_id: id,
            old_values: oldValues as unknown as Record<string, unknown>,
            new_values: dto as unknown as Record<string, unknown>,
        });
        return this.findOne(id);
    }

    /**
     * Signs off (or withdraws the sign-off of) a session's test report. Admins may verify any
     * session; plant supervisors only sessions of their own plant.
     */
    async setVerified(id: number, verified: boolean, actor: User | null): Promise<BatchCableProfile> {
        const role = actor?.userRole?.identifier;
        if (!actor || (role !== UserRoleIdentifier.IT_ADMIN && role !== UserRoleIdentifier.PLANT_SUPERVISOR)) {
            throw new ForbiddenException('Only an admin or plant supervisor can verify batch sessions');
        }
        const row = await this.findOne(id);
        if (role === UserRoleIdentifier.PLANT_SUPERVISOR && row.plant?.id !== actor.plant?.id) {
            throw new ForbiddenException('Plant supervisors can only verify sessions of their own plant');
        }

        const oldValues = { verified_by_id: row.verified_by?.id ?? null, verified_at: row.verified_at };
        row.verified_by = verified ? ({ id: actor.id } as User) : null;
        row.verified_at = verified ? new Date() : null;
        row.modified_by = { id: actor.id } as User;
        await this.batchCableProfileRepository.save(row);
        await this.auditService.logAudit({
            user_id: actor.id,
            action: AuditAction.UPDATE,
            entity_name: 'batch_cable_profiles',
            entity_id: id,
            old_values: oldValues,
            new_values: { verified_by_id: verified ? actor.id : null, verified_at: row.verified_at },
        });
        return this.findOne(id);
    }

    /**
     * Deletes a session's test report (soft delete, admin only). The parent batch is left as it
     * is: once its report is gone, the batch can be tested again and opening it starts a new session.
     */
    async remove(id: number, actor: User | null): Promise<void> {
        if (!actor || !this.isAdmin(actor)) {
            throw new ForbiddenException('Only an admin can delete a batch report');
        }
        const row = await this.findOne(id);
        row.deleted = true;
        row.modified_by = { id: actor.id } as User;
        await this.batchCableProfileRepository.save(row);
        await this.auditService.logAudit({
            user_id: actor.id,
            action: AuditAction.DELETE,
            entity_name: 'batch_cable_profiles',
            entity_id: id,
            old_values: {
                batch_id: row.batch?.id ?? null,
                batch_name: row.batch_name,
                plant_id: row.plant?.id ?? null,
                operator_id: row.operator?.id ?? null,
                status: row.status,
            },
        });
    }

    private isAdmin(actor: User | null | undefined): boolean {
        return actor?.userRole?.identifier === UserRoleIdentifier.IT_ADMIN;
    }

    /**
     * A batch carries its testing configuration (SFG stage, cable profile, customer, fiber type),
     * set by an admin. The session takes those values; a request that names different ones is
     * rejected rather than opening a session that does not match its batch.
     */
    private async applyBatchConfig(
        dto: CreateBatchCableProfileDto,
        actor: User | null,
    ): Promise<CreateBatchCableProfileDto> {
        if (dto.batch_id == null) return dto;
        const batch = await this.batchRepository.findOne({
            where: { id: dto.batch_id, deleted: false },
            relations: { sfg_stage: true, cable_profile: true, customer: true, assigned_to: true },
        });
        if (!batch) throw new NotFoundException(`Batch #${dto.batch_id} not found`);

        // Only the tester who picked the batch up may test it. A batch nobody has picked up yet goes
        // to the first tester who opens a session on it (testing app builds without the pick-up step).
        if (actor?.id && !this.isAdmin(actor)) {
            await claimBatchForTester(this.batchRepository, batch, actor.id);
        }

        const resolved = { ...dto };
        const pick = (field: string, preset: number | undefined, requested: number | undefined) => {
            if (preset == null) return requested;
            // 0 is what older testing-app builds send for "none".
            if (requested && requested !== preset) {
                throw new BadRequestException(
                    `Batch "${batch.batch}" is set up with a different ${field}. Reload the batch and try again.`,
                );
            }
            return preset;
        };
        resolved.stage_id = pick('SFG stage', batch.sfg_stage?.id, dto.stage_id);
        resolved.cable_profile_id = pick('cable profile', batch.cable_profile?.id, dto.cable_profile_id);
        resolved.customer_id = pick('customer', batch.customer?.id, dto.customer_id);

        if (batch.fiber_type) {
            if (dto.fiber_type && dto.fiber_type !== batch.fiber_type) {
                throw new BadRequestException(
                    `Batch "${batch.batch}" is set up with fiber type ${batch.fiber_type}. Reload the batch and try again.`,
                );
            }
            resolved.fiber_type = batch.fiber_type;
        }
        return resolved;
    }

    private async findExistingBySessionKeys(
        dto: CreateBatchCableProfileDto,
    ): Promise<BatchCableProfile | null> {
        const qb = this.batchCableProfileRepository
            .createQueryBuilder('bcp')
            .leftJoinAndSelect('bcp.otdr_device', 'otdr_device')
            .leftJoin('bcp.operator', 'operator')
            .addSelect(['operator.id'])
            .where('bcp.deleted = :deleted', { deleted: false });

        if (dto.batch_id != null) {
            // One session per batch, whatever OTDR, profile or stage is sent. Older data may hold
            // several sessions for a batch (one per OTDR); keep using the latest one.
            return qb
                .andWhere('bcp.batch_id = :batchId', { batchId: dto.batch_id })
                .orderBy('bcp.modified_at', 'DESC')
                .addOrderBy('bcp.id', 'DESC')
                .getOne();
        }
        qb.andWhere('bcp.batch_id IS NULL');

        if (dto.otdr_device_id != null) {
            qb.andWhere('bcp.otdr_device_id = :otdrDeviceId', { otdrDeviceId: dto.otdr_device_id });
        } else {
            qb.andWhere('bcp.otdr_device_id IS NULL');
        }

        if (dto.cable_profile_id != null) {
            qb.andWhere('bcp.cable_profile_id = :cableProfileId', {
                cableProfileId: dto.cable_profile_id,
            });
        } else {
            qb.andWhere('bcp.cable_profile_id IS NULL');
        }

        if (dto.stage_id != null) {
            qb.andWhere('bcp.sfg_stage_id = :sfgStageId', { sfgStageId: dto.stage_id });
        } else {
            qb.andWhere('bcp.sfg_stage_id IS NULL');
        }

        return qb.getOne();
    }
}
