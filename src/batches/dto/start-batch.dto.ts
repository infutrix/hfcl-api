import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** A tester starts a batch from the QA dashboard by typing its batch (drum) number. */
export class StartBatchDto {
    @ApiProperty({ example: 'B-2026-0001', description: 'Batch number (also the drum number)' })
    @Transform(trim)
    @IsString()
    @IsNotEmpty()
    @MaxLength(150)
    batch_name: string;

    @ApiPropertyOptional({
        example: true,
        description:
            'When another tester is testing the batch, confirms this tester takes it over. Without it ' +
            'the request fails with 409 and code BATCH_IN_USE, naming the other tester.',
    })
    @IsOptional()
    @IsBoolean()
    take_over?: boolean;
}
