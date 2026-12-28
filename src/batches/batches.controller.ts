import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    ParseIntPipe,
    Patch,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiOperation,
    ApiParam,
    ApiResponse,
    ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';
import { BatchesService } from './batches.service';
import { CreateBatchDto } from './dto/create-batch.dto';
import { UpdateBatchDto } from './dto/update-batch.dto';
import { BatchSearchQueryDto, BatchSearchResponse } from './dto/batch-search-query.dto';
import { Batch } from './entities/batch.entity';

@ApiTags('Batches')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('batches')
export class BatchesController {
    constructor(private readonly batchesService: BatchesService) { }

    @Post()
    @ApiOperation({ summary: 'Create a batch with its testing configuration (admin only)' })
    @ApiResponse({ status: 201, description: 'Batch created.', type: Batch })
    @ApiResponse({ status: 400, description: 'Validation failed, or the profile is not of the cable type.' })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    @ApiResponse({ status: 403, description: 'Not an admin.' })
    @ApiResponse({ status: 409, description: 'Batch number already exists.' })
    async create(@Body() dto: CreateBatchDto, @CurrentUser() user: User | null): Promise<Batch> {
        return this.batchesService.create(dto, user);
    }

    @Get()
    @ApiOperation({ summary: 'Get all batches (not deleted), newest first' })
    @ApiResponse({ status: 200, description: 'List of batches.', type: [Batch] })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    async findAll(): Promise<Batch[]> {
        return this.batchesService.findAll();
    }

    @Get('search')
    @ApiOperation({
        summary: 'Search active batches, a page at a time',
        description: 'Newest first. q matches part of the batch number. Used by the tester batch picker.',
    })
    @ApiResponse({ status: 200, description: '{ items, total, page, limit, has_more }' })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    async search(@Query() query: BatchSearchQueryDto): Promise<BatchSearchResponse<Batch>> {
        return this.batchesService.search(query);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get a batch by ID' })
    @ApiParam({ name: 'id', type: Number, description: 'Numeric ID of the batch' })
    @ApiResponse({ status: 200, description: 'Batch found.', type: Batch })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    @ApiResponse({ status: 404, description: 'Batch not found.' })
    async findOne(@Param('id', ParseIntPipe) id: number): Promise<Batch> {
        return this.batchesService.findOne(id);
    }

    @Patch(':id')
    @ApiOperation({ summary: 'Update a batch (admin only)' })
    @ApiParam({ name: 'id', type: Number, description: 'Numeric ID of the batch' })
    @ApiResponse({ status: 200, description: 'Batch updated.', type: Batch })
    @ApiResponse({ status: 400, description: 'Validation failed, or the profile is not of the cable type.' })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    @ApiResponse({ status: 403, description: 'Not an admin.' })
    @ApiResponse({ status: 404, description: 'Batch not found.' })
    @ApiResponse({ status: 409, description: 'Batch number already exists.' })
    async update(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: UpdateBatchDto,
        @CurrentUser() user: User | null,
    ): Promise<Batch> {
        return this.batchesService.update(id, dto, user);
    }

    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Soft-delete a batch (admin only)' })
    @ApiParam({ name: 'id', type: Number, description: 'Numeric ID of the batch' })
    @ApiResponse({ status: 204, description: 'Batch deleted.' })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    @ApiResponse({ status: 403, description: 'Not an admin.' })
    @ApiResponse({ status: 404, description: 'Batch not found.' })
    async remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User | null): Promise<void> {
        return this.batchesService.remove(id, user);
    }
}
