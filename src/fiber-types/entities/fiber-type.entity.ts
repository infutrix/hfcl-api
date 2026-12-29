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

/**
 * A fiber type a batch can be set to (G.657A1, OM3, ...). Batches keep the name itself in
 * `batches.fiber_type`, so this table is the list to pick from, not a foreign key.
 */
@Entity('fiber_types')
export class FiberType {
    @PrimaryGeneratedColumn()
    id: number;

    /** Unique, ignoring case (the column collation is case-insensitive). */
    @Index({ unique: true })
    @Column({ name: 'name', type: 'varchar', length: 100 })
    name: string;

    /** Group shown in the pickers: "Single Mode", "Multi Mode" or "Other". */
    @Column({ name: 'category', type: 'varchar', length: 50, default: 'Other' })
    category: string;

    /** Order inside the category; types added later go last (0 sorts by name after the seeded ones). */
    @Column({ name: 'sort_order', type: 'int', default: 0 })
    sort_order: number;

    @CreateDateColumn({ name: 'created_at' })
    created_at: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updated_at: Date;

    @Index()
    @ManyToOne(() => User, (user) => user.id, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'created_by_id' })
    created_by: User | null;
}
