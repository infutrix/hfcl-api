import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Not, Repository } from 'typeorm';
import { CableProfile } from './entities/cable-profile.entity';
import { CableProfileWavelengthConfig } from './entities/cable-profile-wavelength-config.entity';
import { CableType } from './entities/cable-type.entity';
import { User } from '../users/entities/user.entity';
import { CableProfileWavelengthConfigDto, CreateCableProfileDto } from './dto/create-cable-profile.dto';
import { UpdateCableProfileDto } from './dto/update-cable-profile.dto';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '../audit/entities/audit-log.entity';
import {
    CableProfileStructure,
    ColorProfile,
    findColorTemplate,
    listColorTemplates,
    normalizeStructure,
    resolveColorProfile,
    validateStructure,
} from './cable-profile-structure';

export type CableProfileColorsResponse = { profiles: ColorProfile[] };

@Injectable()
export class CableProfilesService {
    constructor(
        @InjectRepository(CableProfile)
        private readonly cableProfileRepository: Repository<CableProfile>,
        @InjectRepository(CableProfileWavelengthConfig)
        private readonly profileWavelengthConfigRepository: Repository<CableProfileWavelengthConfig>,
        private readonly dataSource: DataSource,
        private readonly auditService: AuditService,
    ) { }

    async create(dto: CreateCableProfileDto, actorId?: number): Promise<CableProfile> {
        const structure = dto.structure ? this.checkedStructure(dto.structure) : null;
        if (!structure && !findColorTemplate(dto.profile_key_value)) {
            throw new BadRequestException(
                `Define the cable structure: "${dto.profile_key_value}" is not a built-in profile template`,
            );
        }
        this.assertValidWavelengthConfigs(dto.wavelength_configs);
        await this.assertUnique(dto.cable_profile_name, dto.profile_key_value);

        const queryRunner = this.dataSource.createQueryRunner();
        await queryRunner.connect();
        await queryRunner.startTransaction();
        try {
            const profile = queryRunner.manager.create(CableProfile, {
                cable_profile_name: dto.cable_profile_name,
                cable_type: dto.cable_type_id ? { id: dto.cable_type_id } as CableType : undefined,
                profile_key_value: dto.profile_key_value,
                structure,
                status: dto.status,
                created_by: actorId ? { id: actorId } as User : undefined,
                modified_by: actorId ? { id: actorId } as User : undefined,
            });
            const saved = await queryRunner.manager.save(profile);

            if (dto.wavelength_configs?.length) {
                await this.saveWavelengthConfigs(queryRunner.manager, saved.id, dto.wavelength_configs);
            }

            await queryRunner.commitTransaction();
            await this.auditService.logAudit({
                user_id: actorId,
                action: AuditAction.CREATE,
                entity_name: 'cable_profiles',
                entity_id: saved.id,
                new_values: dto as Record<string, any>,
            });
            return this.findOne(saved.id);
        } catch (error) {
            await queryRunner.rollbackTransaction();
            throw error;
        } finally {
            await queryRunner.release();
        }
    }

    async findAll(): Promise<CableProfile[]> {
        const profiles = await this.cableProfileRepository.find({
            // Newest first, so the admin list and the QA dashboard dropdown lead with new profiles.
            order: { created_at: 'DESC', id: 'DESC', wavelength_configs: { wavelength: 'ASC' } },
            // cable_type lets the admin batch form offer only the profiles of the chosen type.
            relations: ['wavelength_configs', 'cable_type'],
        });
        return profiles.map((p) => this.withColorProfile(p));
    }

    async findOne(id: number): Promise<CableProfile> {
        const profile = await this.cableProfileRepository.findOne({
            where: { id },
            // cable_wavelength is only set on rows saved before wavelengths became per-profile;
            // the admin form uses it to prefill limits those old rows left empty.
            relations: ['wavelength_configs', 'wavelength_configs.cable_wavelength', 'cable_type'],
            order: { wavelength_configs: { wavelength: 'ASC' } },
        });
        if (!profile) throw new NotFoundException(`Cable Profile #${id} not found`);
        return this.withColorProfile(profile);
    }

    async update(id: number, dto: UpdateCableProfileDto, actorId?: number): Promise<CableProfile> {
        const profile = await this.findOne(id);
        const oldValues = { ...profile };
        const structure = dto.structure ? this.checkedStructure(dto.structure) : undefined;
        this.assertValidWavelengthConfigs(dto.wavelength_configs);
        await this.assertUnique(dto.cable_profile_name, dto.profile_key_value, id);

        const queryRunner = this.dataSource.createQueryRunner();
        await queryRunner.connect();
        await queryRunner.startTransaction();
        try {
            if (dto.cable_profile_name !== undefined) profile.cable_profile_name = dto.cable_profile_name;
            if (dto.cable_type_id !== undefined) profile.cable_type = { id: dto.cable_type_id } as CableType;
            if (dto.profile_key_value !== undefined) profile.profile_key_value = dto.profile_key_value as any;
            if (structure) profile.structure = structure;
            if (dto.status !== undefined) profile.status = dto.status;
            if (actorId) profile.modified_by = { id: actorId } as User;
            const saved = await queryRunner.manager.save(profile);

            if (dto.wavelength_configs !== undefined) {
                // The list sent is the profile's full wavelength list: rows left out are removed.
                await queryRunner.manager.delete(CableProfileWavelengthConfig, {
                    cable_profile: { id },
                });
                if (dto.wavelength_configs.length) {
                    await this.saveWavelengthConfigs(queryRunner.manager, saved.id, dto.wavelength_configs);
                }
            }

            await queryRunner.commitTransaction();
            await this.auditService.logAudit({
                user_id: actorId,
                action: AuditAction.UPDATE,
                entity_name: 'cable_profiles',
                entity_id: id,
                old_values: oldValues,
                new_values: dto as Record<string, any>,
            });
            return this.findOne(id);
        } catch (error) {
            await queryRunner.rollbackTransaction();
            throw error;
        } finally {
            await queryRunner.release();
        }
    }

    async remove(id: number, actorId?: number): Promise<void> {
        const profile = await this.findOne(id);
        await this.cableProfileRepository.remove(profile);
        await this.auditService.logAudit({
            user_id: actorId,
            action: AuditAction.DELETE,
            entity_name: 'cable_profiles',
            entity_id: id,
        });
    }

    /** Built-in templates (cable-profile-colors.data.json) used to prefill a new profile's structure. */
    getCableProfileColors(): CableProfileColorsResponse {
        return { profiles: listColorTemplates() };
    }

    private withColorProfile<T extends CableProfile>(profile: T): T {
        profile.colorProfile = resolveColorProfile(profile);
        return profile;
    }

    /** One row per nm, and min may not be above max. */
    private assertValidWavelengthConfigs(configs: CableProfileWavelengthConfigDto[] | undefined): void {
        if (!configs?.length) return;
        const seen = new Set<number>();
        for (const c of configs) {
            if (seen.has(c.wavelength)) {
                throw new BadRequestException(`Wavelength ${c.wavelength} nm is listed more than once`);
            }
            seen.add(c.wavelength);
            if (c.minAttenuation > c.maxAttenuation) {
                throw new BadRequestException(
                    `Wavelength ${c.wavelength} nm: min attenuation must not be above max attenuation`,
                );
            }
        }
    }

    /**
     * The profile owns its wavelength values; rows are no longer linked to the global
     * `cable_wavelengths` list (cable_wavelength_id stays null).
     */
    private async saveWavelengthConfigs(
        manager: EntityManager,
        profileId: number,
        configs: CableProfileWavelengthConfigDto[],
    ): Promise<void> {
        const entities = configs.map((wc) =>
            manager.create(CableProfileWavelengthConfig, {
                cable_profile: { id: profileId } as CableProfile,
                wavelength: wc.wavelength,
                gri: wc.gri,
                min_attenuation: wc.minAttenuation,
                max_attenuation: wc.maxAttenuation,
                unit: wc.unit?.trim() || 'dB/km',
            }),
        );
        await manager.save(entities);
    }

    private checkedStructure(structure: CableProfileStructure): CableProfileStructure {
        const errors = validateStructure(structure);
        if (errors.length) {
            throw new BadRequestException(errors.join('; '));
        }
        return normalizeStructure(structure);
    }

    /** Clear 409s instead of a raw duplicate-key error from the unique indexes. */
    private async assertUnique(name: string | undefined, key: string | undefined, exceptId?: number): Promise<void> {
        const idFilter = exceptId ? { id: Not(exceptId) } : {};
        if (name !== undefined && (await this.cableProfileRepository.exists({ where: { cable_profile_name: name, ...idFilter } }))) {
            throw new ConflictException(`A cable profile named "${name}" already exists`);
        }
        if (key !== undefined && (await this.cableProfileRepository.exists({ where: { profile_key_value: key, ...idFilter } }))) {
            throw new ConflictException(`Profile key "${key}" is already used by another cable profile`);
        }
    }
}
