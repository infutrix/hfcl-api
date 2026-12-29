import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';
import { CreateFiberTypeDto } from './dto/create-fiber-type.dto';
import { FiberType } from './entities/fiber-type.entity';
import { FiberTypesService } from './fiber-types.service';

@ApiTags('Fiber Types')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('fiber-types')
export class FiberTypesController {
    constructor(private readonly fiberTypesService: FiberTypesService) { }

    @Get()
    @ApiOperation({ summary: 'List fiber types, grouped by category (Single Mode, Multi Mode, ..., Other)' })
    @ApiResponse({ status: 200, description: 'List of fiber types.', type: [FiberType] })
    @ApiResponse({ status: 401, description: 'Unauthorized.' })
    findAll(): Promise<FiberType[]> {
        return this.fiberTypesService.findAll();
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
}
