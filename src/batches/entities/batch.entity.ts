import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Plant } from 'src/plants/entities/plant.entity';
import { Customer } from 'src/customers/entities/customer.entity';
import { CableType } from 'src/cable-profiles/entities/cable-type.entity';
import { CableProfile } from 'src/cable-profiles/entities/cable-profile.entity';
import { SfgStage } from './sfg-stage.entity';

/**
 * A tester starts a batch on the QA dashboard by typing its number (also the drum number), then
 * sets its customer, SFG stage, fiber type and cable profile there. The batch belongs to that
 * tester until another tester takes it over or an admin releases it.
 */
@Entity('batches')
export class Batch {
    @PrimaryGeneratedColumn()
    id: number;

    @Index()
    @ManyToOne(() => Plant, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'plant_id' })
    plant: Plant | null;

    @Index()
    @ManyToOne(() => Customer, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'customer_id' })
    customer: Customer | null;

    @Index()
    @ManyToOne(() => SfgStage, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'sfg_stage_id' })
    sfg_stage: SfgStage | null;

    @Index()
    @ManyToOne(() => CableType, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'cable_type_id' })
    cable_type: CableType | null;

    @Index()
    @ManyToOne(() => CableProfile, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'cable_profile_id' })
    cable_profile: CableProfile | null;

    /** Batch number, which is also the drum number. */
    @Column({ name: 'batch_name', type: 'varchar', length: 150 })
    batch: string;

    @Column({ name: 'fiber_type', type: 'varchar' })
    fiber_type: string;

    @Column({ name: 'status', type: 'boolean', default: true })
    status: boolean;

    @Column({ name: 'deleted', type: 'boolean', default: false })
    deleted: boolean;

    @CreateDateColumn({ name: 'created_at' })
    created_at: Date;

    @UpdateDateColumn({ name: 'modified_at' })
    modified_at: Date;

    @Index()
    @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'created_by_id' })
    created_by: User | null;

    @Index()
    @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'modified_by_id' })
    modified_by: User | null;

    /** The tester who picked the batch up. Only they can test it until an admin releases it. */
    @Index()
    @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'assigned_to_id' })
    assigned_to: User | null;

    @Column({ name: 'assigned_at', type: 'datetime', nullable: true })
    assigned_at: Date | null;

    /** Not stored: filled in by BatchesService.findAll / findOne so admins see testing has started. */
    testing?: BatchTestingSummary;
}

export type BatchTestingSummary = {
    /** Open (not deleted) testing sessions on the batch; normally one. */
    session_count: number;
    /** Fibers with at least one saved test result. Above 0 means testing has started. */
    tested_fibers: number;
    /**
     * True when an open session holds anything that a cable profile change would delete: fiber
     * results, physical parameters or length / IOR readings.
     */
    has_saved_data: boolean;
};
