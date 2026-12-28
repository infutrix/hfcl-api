import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';
import { CreateBatchDto } from './create-batch.dto';

export class UpdateBatchDto extends PartialType(CreateBatchDto) {
    @ApiPropertyOptional({
        example: true,
        description:
            'Required when changing the cable type or profile of a batch that already has test results: ' +
            'confirms those results may be deleted. The tester then starts again on the new profile.',
    })
    @IsOptional()
    @IsBoolean()
    reset_test_data?: boolean;
}
