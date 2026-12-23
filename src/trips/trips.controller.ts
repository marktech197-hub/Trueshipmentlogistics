import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
  ApiBody,
  ApiNotFoundResponse,
  ApiConflictResponse,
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
      'Saves a live-location ping for each supplied shipment, or starts a timed travel leg when travelMinutes is provided. Only picked_up, in_transit, at_hub, and out_for_delivery shipments are accepted.',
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
  @ApiConflictResponse({
    description:
      'A shipment is on hold and its status must be changed before updating its location.',
  })
  postLocation(@Body() dto: PostLocationDto) {
    return this.tripsService.postLocation(dto);
  }

  @Get('active')
  @ApiOperation({
    summary: 'List active GPS-tracked shipments',
    description:
      'Returns shipments whose status is picked_up, in_transit, at_hub, or out_for_delivery, including any active leg ID for administration.',
  })
  @ApiOkResponse({
    description: 'Trackable shipments and their optional active leg.',
    schema: {
      example: [
        {
          id: 42,
          trackingNumber: 'TSL123456789012',
          status: 'in_transit',
          serviceType: 'road',
          origin: 'Accra',
          destination: 'Kumasi',
          createdAt: '2026-01-03T10:00:00.000Z',
          activeLeg: {
            id: 91,
            fromLat: 5.6037,
            fromLng: -0.187,
            toLat: 6.6885,
            toLng: -1.6244,
            fromLabel: 'Accra depot',
            toLabel: 'Kumasi hub',
            startedAt: '2026-01-03T11:00:00.000Z',
            arriveAt: '2026-01-03T12:00:00.000Z',
            route: [
              [5.6037, -0.187],
              [6.6885, -1.6244],
            ],
          },
        },
      ],
    },
  })
  findActive() {
    return this.tripsService.findActive();
  }

  @Delete('legs/:id')
  @ApiOperation({
    summary: 'Cancel an active shipment leg',
    description:
      'Cancels the active timed leg, saves its interpolated current position, and publishes the cancellation.',
  })
  @ApiOkResponse({
    description: 'The estimated latest location and server time.',
    schema: {
      example: {
        latestLocation: {
          lat: 5.8,
          lng: -0.5,
          recordedAt: '2026-01-03T12:00:00.000Z',
          source: 'estimated',
        },
        serverTime: '2026-01-03T12:00:00.000Z',
      },
    },
  })
  @ApiNotFoundResponse({ description: 'No active leg exists with this ID.' })
  cancelLeg(@Param('id', ParseIntPipe) id: number) {
    return this.tripsService.cancelLeg(id);
  }
}
