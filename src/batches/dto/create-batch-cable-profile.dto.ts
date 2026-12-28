import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { BatchCableProfileStatus } from '../entities/batch-cable-profile.entity';

export class CreateBatchCableProfileDto {
    @ApiPropertyOptional({ example: 1, description: 'Batch ID — links to batches.id (optional)' })
    @IsOptional()
    @IsInt()
    batch_id?: number;

    @ApiPropertyOptional({ example: 1, description: 'OTDR device ID (optional)' })
    @IsOptional()
    @IsInt()
    otdr_device_id?: number;

    @ApiPropertyOptional({ example: 100, description: 'OTDR length (km)' })
    @IsOptional()
    @IsNumber()
    otdr_length_km?: number;

    @ApiPropertyOptional({ example: 1, description: 'Cable profile ID (optional)' })
    @IsOptional()
    @IsInt()
    cable_profile_id?: number;

    @ApiPropertyOptional({ example: 1, description: 'Customer ID (optional)' })
    @IsOptional()
    @IsInt()
    customer_id?: number;

    @ApiPropertyOptional({
        example: 1,
        description: 'SFG stage ID — links to sfg_stages.id (maps to batch_cable_profiles.sfg_stage_id)',
    })
    @IsOptional()
    @IsInt()
    stage_id?: number;

    /**
     * Deprecated and ignored: the batch number is the drum number. Still accepted so testing-app
     * builds that send it keep working (the API rejects unknown fields).
     */
    @ApiPropertyOptional({ deprecated: true, description: 'Ignored. The batch number is the drum number.' })
    @IsOptional()
    @IsString()
    drum_number?: string;

    @ApiProperty({ example: 'Single Mode', description: 'Fiber type' })
    @IsString()
    @IsNotEmpty()
    fiber_type: string;

    @ApiPropertyOptional({
        enum: BatchCableProfileStatus,
        example: BatchCableProfileStatus.PENDING,
        description: '0 = pending, 1 = in-progress, 2 = completed',
    })
    @IsOptional()
    @IsEnum(BatchCableProfileStatus)
    status?: BatchCableProfileStatus;

}