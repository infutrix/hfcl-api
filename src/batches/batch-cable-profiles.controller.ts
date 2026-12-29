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
import { BatchCableProfilesService } from './batch-cable-profiles.service';
import { CreateBatchCableProfileDto } from './dto/create-batch-cable-profile.dto';
import { UpdateBatchCableProfileDto } from './dto/update-batch-cable-profile.dto';
import { BatchCableProfile } from './entities/batch-cable-profile.entity';

@ApiTags('Batch cable profiles')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('batch-cable-profiles')
export class BatchCableProfilesController {
    constructor(private readonly batchCableProfilesService: BatchCableProfilesService) { }

    @Post()
    @ApiOperation({ summary: 'Create a batch cable profile' })
    @ApiResponse({ status: 201, description: 'Created.', type: BatchCableProfile })
    @ApiResponse({ status: 400, description: 'Validation failed.' })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    async create(
        @Body() dto: CreateBatchCableProfileDto,
        @CurrentUser() user: User | null,
    ): Promise<BatchCableProfile> {
        return this.batchCableProfilesService.create(dto, user);
    }

    @Get()
    @ApiOperation({
        summary: 'List batch cable profiles (not soft-deleted)',
        description: 'IT Admin: all sessions. Other roles: filtered by token user plant_id.',
    })
    @ApiResponse({ status: 200, description: 'List returned.', type: [BatchCableProfile] })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    async findAll(@CurrentUser() user: User | null): Promise<BatchCableProfile[]> {
        return this.batchCableProfilesService.findAll(user);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Get a batch cable profile by ID' })
    @ApiParam({ name: 'id', type: Number, description: 'Numeric ID' })
    @ApiResponse({ status: 200, description: 'Found.', type: BatchCableProfile })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    @ApiResponse({ status: 404, description: 'Not found.' })
    async findOne(@Param('id', ParseIntPipe) id: number): Promise<BatchCableProfile> {
        return this.batchCableProfilesService.findOne(id);
    }

    @Patch(':id')
    @ApiOperation({ summary: 'Update a batch cable profile' })
    @ApiParam({ name: 'id', type: Number, description: 'Numeric ID' })
    @ApiResponse({ status: 200, description: 'Updated.', type: BatchCableProfile })
    @ApiResponse({ status: 400, description: 'Validation failed.' })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    @ApiResponse({ status: 404, description: 'Not found.' })
    async update(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: UpdateBatchCableProfileDto,
        @CurrentUser() user: User | null,
    ): Promise<BatchCableProfile> {
        return this.batchCableProfilesService.update(id, dto, user?.id);
    }

    @Post(':id/verify')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Verify a batch session',
        description: 'Admin: any session. Plant supervisor: sessions of their own plant. Records who verified it and when.',
    })
    @ApiParam({ name: 'id', type: Number, description: 'Numeric ID' })
    @ApiResponse({ status: 200, description: 'Verified.', type: BatchCableProfile })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    @ApiResponse({ status: 403, description: 'Not an admin or plant supervisor of this plant.' })
    @ApiResponse({ status: 404, description: 'Not found.' })
    async verify(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User | null): Promise<BatchCableProfile> {
        return this.batchCableProfilesService.setVerified(id, true, user);
    }

    @Delete(':id/verify')
    @ApiOperation({ summary: 'Withdraw the verification of a batch session' })
    @ApiParam({ name: 'id', type: Number, description: 'Numeric ID' })
    @ApiResponse({ status: 200, description: 'Verification removed.', type: BatchCableProfile })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    @ApiResponse({ status: 403, description: 'Not an admin or plant supervisor of this plant.' })
    @ApiResponse({ status: 404, description: 'Not found.' })
    async unverify(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User | null): Promise<BatchCableProfile> {
        return this.batchCableProfilesService.setVerified(id, false, user);
    }

    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({
        summary: 'Delete a batch report (soft delete, admin only)',
        description: 'The parent batch is left as it is, so it can be tested again; opening it starts a new session.',
    })
    @ApiParam({ name: 'id', type: Number, description: 'Numeric ID' })
    @ApiResponse({ status: 204, description: 'Soft-deleted.' })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    @ApiResponse({ status: 403, description: 'Not an admin.' })
    @ApiResponse({ status: 404, description: 'Not found.' })
    async remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User | null): Promise<void> {
        return this.batchCableProfilesService.remove(id, user);
    }
}
