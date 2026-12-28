import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateBatchDto {
    @ApiProperty({ example: 'B-2026-0001', description: 'Batch number (also the drum number), unique' })
    @Transform(trim)
    @IsString()
    @IsNotEmpty()
    @MaxLength(150)
    batch_name: string;

    @ApiProperty({ example: 1, description: 'Plant ID' })
    @IsInt()
    @Min(1)
    plant_id: number;

    @ApiProperty({ example: 1, description: 'SFG stage ID' })
    @IsInt()
    @Min(1)
    sfg_stage_id: number;

    @ApiProperty({ example: 1, description: 'Cable type ID' })
    @IsInt()
    @Min(1)
    cable_type_id: number;

    @ApiProperty({ example: 1, description: 'Cable profile ID (must belong to the cable type)' })
    @IsInt()
    @Min(1)
    cable_profile_id: number;

    @ApiProperty({ example: 'G.657A1', description: 'Fiber type' })
    @Transform(trim)
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    fiber_type: string;

    @ApiProperty({ example: 1, description: 'Customer ID' })
    @IsInt()
    @Min(1)
    customer_id: number;

    @ApiPropertyOptional({ example: true, description: 'true = active (shown to testers), false = inactive' })
    @IsOptional()
    @IsBoolean()
    status?: boolean;
}
