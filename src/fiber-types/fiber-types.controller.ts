import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    ParseBoolPipe,
    ParseIntPipe,
    Patch,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';
import { CreateFiberTypeDto } from './dto/create-fiber-type.dto';
import { UpdateFiberTypeDto } from './dto/update-fiber-type.dto';
import { FiberType } from './entities/fiber-type.entity';
import { FiberTypesService, FiberTypeWithUsage } from './fiber-types.service';

@ApiTags('Fiber Types')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('fiber-types')
export class FiberTypesController {
    constructor(private readonly fiberTypesService: FiberTypesService) { }

    @Get()
    @ApiOperation({ summary: 'List fiber types, grouped by category (Single Mode, Multi Mode, ..., Other)' })
    @ApiQuery({
        name: 'with_usage',
        required: false,
        type: Boolean,
        description: 'Also return `batch_count`: how many batches use each type (admin Fiber Types page).',
    })
    @ApiResponse({ status: 200, description: 'List of fiber types.', type: [FiberType] })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    findAll(
        @Query('with_usage', new ParseBoolPipe({ optional: true })) withUsage?: boolean,
    ): Promise<FiberType[] | FiberTypeWithUsage[]> {
        return withUsage ? this.fiberTypesService.findAllWithUsage() : this.fiberTypesService.findAll();
    }

    @Post()
    @ApiOperation({
        summary: 'Add a fiber type',
        description: 'Any signed-in user, so QA testers can add one from the QA dashboard. Category defaults to "Other".',
    })
    @ApiResponse({ status: 201, description: 'Fiber type created.', type: FiberType })
    @ApiResponse({ status: 400, description: 'Validation failed.' })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    @ApiResponse({ status: 409, description: 'A fiber type with this name already exists (case ignored).' })
    create(@Body() dto: CreateFiberTypeDto, @CurrentUser() user: User | null): Promise<FiberType> {
        return this.fiberTypesService.create(dto, user?.id);
    }

    @Patch(':id')
    @ApiOperation({
        summary: 'Rename or regroup a fiber type (admin only)',
        description: 'Batches keep the name they were saved with; only the list the pickers offer changes.',
    })
    @ApiParam({ name: 'id', type: Number })
    @ApiResponse({ status: 200, description: 'Fiber type updated.', type: FiberType })
    @ApiResponse({ status: 403, description: 'Not an admin.' })
    @ApiResponse({ status: 404, description: 'Fiber type not found.' })
    @ApiResponse({ status: 409, description: 'Another fiber type already has this name (case ignored).' })
    update(
        @Param('id', ParseIntPipe) id: number,
        @Body() dto: UpdateFiberTypeDto,
        @CurrentUser() user: User | null,
    ): Promise<FiberType> {
        return this.fiberTypesService.update(id, dto, user);
    }

    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({
        summary: 'Remove a fiber type from the list (admin only)',
        description: 'Batches already set to it keep it.',
    })
    @ApiParam({ name: 'id', type: Number })
    @ApiResponse({ status: 204, description: 'Fiber type removed.' })
    @ApiResponse({ status: 403, description: 'Not an admin.' })
    @ApiResponse({ status: 404, description: 'Fiber type not found.' })
    remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: User | null): Promise<void> {
        return this.fiberTypesService.remove(id, user);
    }
}
