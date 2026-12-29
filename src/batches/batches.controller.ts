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
import { StartBatchDto } from './dto/start-batch.dto';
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

    @Post('start')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Start or open a batch from the QA dashboard by its number',
        description:
            'Creates the batch for the logged-in tester if the number is new, or opens it if it is theirs or ' +
            'nobody holds it. If another tester holds it the call fails with 409 (code BATCH_IN_USE, ' +
            'assigned_to.name) unless take_over is true, which moves the batch and its open session to this tester.',
    })
    @ApiResponse({ status: 200, description: 'Batch opened or created.', type: Batch })
    @ApiResponse({ status: 400, description: 'Batch is inactive.' })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    @ApiResponse({
        status: 409,
        description: 'Another tester is testing the batch (BATCH_IN_USE), or it is already completed or approved (BATCH_COMPLETED).',
    })
    async start(@Body() dto: StartBatchDto, @CurrentUser() user: User | null): Promise<Batch> {
        return this.batchesService.start(dto, user);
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
        description:
            'Newest first. q matches part of the batch number. scope=mine (default) is the batches the ' +
            'tester picked up; scope=available is the fully set-up batches nobody has picked up yet.',
    })
    @ApiResponse({ status: 200, description: '{ items, total, page, limit, has_more }' })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    async search(
        @Query() query: BatchSearchQueryDto,
        @CurrentUser() user: User | null,
    ): Promise<BatchSearchResponse<Batch>> {
        return this.batchesService.search(query, user);
    }

    @Post(':id/pick')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Pick up a batch for testing',
        description:
            'Assigns the batch to the logged-in tester and opens their pending session on it. ' +
            'No other tester can test it until an admin releases it.',
    })
    @ApiParam({ name: 'id', type: Number, description: 'Numeric ID of the batch' })
    @ApiResponse({ status: 200, description: 'Batch picked up.', type: Batch })
    @ApiResponse({ status: 400, description: 'Batch is inactive or not fully set up.' })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    @ApiResponse({ status: 404, description: 'Batch not found.' })
    @ApiResponse({ status: 409, description: 'Another tester already picked up the batch.' })
    async pick(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User | null): Promise<Batch> {
        return this.batchesService.pick(id, user);
    }

    @Post(':id/release')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Release a picked-up batch so any tester can pick it up (admin only)' })
    @ApiParam({ name: 'id', type: Number, description: 'Numeric ID of the batch' })
    @ApiResponse({ status: 200, description: 'Batch released.', type: Batch })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    @ApiResponse({ status: 403, description: 'Not an admin.' })
    @ApiResponse({ status: 404, description: 'Batch not found.' })
    async release(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User | null): Promise<Batch> {
        return this.batchesService.release(id, user);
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
    @ApiOperation({
        summary: 'Update a batch',
        description:
            'Admins can change any field. The tester holding the batch can change its customer, SFG stage, ' +
            'fiber type and cable type / profile, but not its number, status or plant.',
    })
    @ApiParam({ name: 'id', type: Number, description: 'Numeric ID of the batch' })
    @ApiResponse({ status: 200, description: 'Batch updated.', type: Batch })
    @ApiResponse({ status: 400, description: 'Validation failed, or the profile is not of the cable type.' })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    @ApiResponse({ status: 403, description: 'Not an admin or the tester holding the batch.' })
    @ApiResponse({ status: 404, description: 'Batch not found.' })
    @ApiResponse({
        status: 409,
        description: 'Batch number already exists, or the profile change would delete saved results (send reset_test_data).',
    })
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
