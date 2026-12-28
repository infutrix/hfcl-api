import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class BatchSearchQueryDto {
    @ApiPropertyOptional({ example: 'B-2026', description: 'Matches part of the batch number' })
    @IsOptional()
    @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
    @IsString()
    @MaxLength(150)
    q?: string;

    @ApiPropertyOptional({ example: 1, default: 1, description: 'Page number, from 1' })
    @IsOptional()
    @IsInt()
    @Min(1)
    page?: number = 1;

    @ApiPropertyOptional({ example: 10, default: 10, description: 'Results per page (1-50)' })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(50)
    limit?: number = 10;
}

export type BatchSearchResponse<T> = {
    items: T[];
    total: number;
    page: number;
    limit: number;
    has_more: boolean;
};
