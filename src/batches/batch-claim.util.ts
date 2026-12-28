import { ConflictException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { Batch } from './entities/batch.entity';

/** "First Last", or "another tester" when the user is unknown. */
export function testerName(user: { first_name?: string; last_name?: string } | null | undefined): string {
    const name = [user?.first_name, user?.last_name].filter(Boolean).join(' ');
    return name || 'another tester';
}

/**
 * Gives an unassigned batch to the tester. One conditional UPDATE, so when two testers pick the
 * same batch at once only one of them gets it; the other gets a 409 naming who has it.
 * Does nothing if the batch is already the tester's.
 * @returns true if this call assigned the batch, false if it already was the tester's.
 */
export async function claimBatchForTester(
    batchRepository: Repository<Batch>,
    batch: Pick<Batch, 'id' | 'batch'> & { assigned_to: { id: number } | null },
    testerId: number,
): Promise<boolean> {
    if (batch.assigned_to) {
        if (batch.assigned_to.id === testerId) return false;
        await throwTakenBy(batchRepository, batch);
    }

    const result = await batchRepository
        .createQueryBuilder()
        .update(Batch)
        .set({ assigned_to: { id: testerId }, assigned_at: () => 'CURRENT_TIMESTAMP' })
        .where('id = :id', { id: batch.id })
        .andWhere('assigned_to_id IS NULL')
        .execute();

    if (!result.affected) {
        // Someone else got it between our read and the update.
        const current = await batchRepository.findOne({ where: { id: batch.id }, relations: { assigned_to: true } });
        if (current?.assigned_to?.id === testerId) return false;
        await throwTakenBy(batchRepository, batch);
    }
    return true;
}

async function throwTakenBy(
    batchRepository: Repository<Batch>,
    batch: Pick<Batch, 'id' | 'batch'>,
): Promise<never> {
    const current = await batchRepository.findOne({ where: { id: batch.id }, relations: { assigned_to: true } });
    throw new ConflictException(
        `Batch "${batch.batch}" was picked up by ${testerName(current?.assigned_to)}. Only they can test it.`,
    );
}
