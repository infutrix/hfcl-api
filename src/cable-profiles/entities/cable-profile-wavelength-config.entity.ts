import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
} from 'typeorm';
import { CableProfile } from './cable-profile.entity';
import { CableWavelength } from './cable-wavelength.entity';

/** A cable profile's own wavelength settings (nm, gri, limits); one row per nm per profile. */
@Entity('cable_profile_wavelength_configs')
export class CableProfileWavelengthConfig {
    @PrimaryGeneratedColumn()
    id: number;

    @Index()
    @ManyToOne(() => CableProfile, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'cable_profile_id' })
    cable_profile: CableProfile;

    /**
     * Legacy link to the global `cable_wavelengths` list. New and edited rows leave it null: the
     * profile owns wavelength, gri and limits (see scripts/sql/014-per-profile-wavelength-configs.sql).
     */
    @Index()
    @ManyToOne(() => CableWavelength, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'cable_wavelength_id' })
    cable_wavelength: CableWavelength;

    @Column({
        type: 'int',
        nullable: false,
        comment: 'Wavelength in nm (denormalized from cable_wavelengths.value); unique per cable_profile_id',
    })
    wavelength: number;

    @Column({ name: 'gri', type: 'decimal', precision: 6, scale: 4, nullable: false })
    gri: number;

    /** Required since scripts/sql/015: every profile wavelength has both limits. */
    @Column({ name: 'min_attenuation', type: 'decimal', precision: 5, scale: 3 })
    min_attenuation: number;

    @Column({ name: 'max_attenuation', type: 'decimal', precision: 5, scale: 3 })
    max_attenuation: number;

    @Column({ name: 'unit', type: 'varchar', length: 10, default: 'dB/km' })
    unit: string;

    @CreateDateColumn({ name: 'created_at' })
    created_at: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updated_at: Date;
}
