import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
  ApiBody,
} from '@nestjs/swagger';
import { PostLocationDto } from './dto/post-location.dto.js';
import { AdminGuard } from '../auth/admin.guard.js';
import { TripsService } from './trips.service.js';

@ApiTags('trips')
@ApiBearerAuth()
@UseGuards(AdminGuard)
@Controller('trips')
export class TripsController {
  constructor(private readonly tripsService: TripsService) {}

  @Post('location')
  @ApiOperation({
    summary: 'Record GPS positions',
    description:
      'Saves one live-location ping for each supplied shipment and publishes the update to the tracking room. Only picked_up, in_transit, at_hub, and out_for_delivery shipments are accepted.',
  })
  @ApiBody({ type: PostLocationDto })
  @ApiOkResponse({
    description: 'Saved pings and published changed locations.',
    schema: {
      example: { updated: 2, recordedAt: '2026-01-03T12:00:00.000Z' },
    },
  })
  @ApiUnauthorizedResponse({
    description: 'Valid admin bearer token required.',
  })
  @ApiForbiddenResponse({ description: 'Authenticated user is not an admin.' })
  postLocation(@Body() dto: PostLocationDto) {
    return this.tripsService.postLocation(dto);
  }

  @Get('active')
  @ApiOperation({
    summary: 'List active GPS-tracked shipments',
    description:
      'Returns shipments whose status is picked_up, in_transit, at_hub, or out_for_delivery and can therefore receive location updates.',
  })
  findActive() {
    return this.tripsService.findActive();
  }
}
