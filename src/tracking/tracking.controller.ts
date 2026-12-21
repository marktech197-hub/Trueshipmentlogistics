import { Controller, Get, Param } from '@nestjs/common';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../auth/public.decorator.js';
import { TrackingNumberParamDto } from './dto/tracking-number-param.dto.js';
import { TrackingService } from './tracking.service.js';

@ApiTags('tracking')
@Controller('track')
export class TrackingController {
  constructor(private readonly trackingService: TrackingService) {}

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get(':trackingNumber')
  @ApiOperation({
    summary: 'Track a shipment publicly',
    description:
      'Returns non-sensitive shipment progress and timeline data by tracking number. Internal IDs and full contact details are not exposed.',
  })
  @ApiParam({
    name: 'trackingNumber',
    example: 'TSL123456789012',
    description: 'Public shipment tracking number.',
  })
  @ApiOkResponse({
    description:
      'Tracking, progress, timeline, package, and latest-location data.',
    schema: {
      example: {
        trackingNumber: 'TSL123456789012',
        serverTime: '2026-01-03T12:00:00.000Z',
        status: 'in_transit',
        origin: { name: 'Accra', lat: 5.6037, lng: -0.187 },
        destination: { name: 'Kumasi', lat: 6.6885, lng: -1.6244 },
        latestLocation: {
          lat: 6.1,
          lng: -0.8,
          recordedAt: '2026-01-03T12:00:00.000Z',
          source: 'reported',
        },
        lastReportedAt: '2026-01-03T12:00:00.000Z',
        activeLeg: {
          fromLat: 5.6037,
          fromLng: -0.187,
          toLat: 6.1,
          toLng: -0.8,
          fromLabel: 'Accra depot',
          toLabel: 'Kumasi hub',
          startedAt: '2026-01-03T11:00:00.000Z',
          arriveAt: '2026-01-03T12:00:00.000Z',
          route: [
            [5.6037, -0.187],
            [6.1, -0.8],
          ],
        },
      },
    },
  })
  @ApiNotFoundResponse({ description: 'Unknown tracking number.' })
  @ApiTooManyRequestsResponse({
    description: 'Public tracking limit exceeded.',
  })
  track(@Param() params: TrackingNumberParamDto) {
    return this.trackingService.track(params.trackingNumber);
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get(':trackingNumber/route')
  @ApiOperation({
    summary: 'Get public route points',
    description:
      'Returns up to the 200 latest location pings in oldest-to-newest order. Each point contains only latitude, longitude, and recorded time.',
  })
  @ApiParam({
    name: 'trackingNumber',
    example: 'TSL123456789012',
    description: 'Public shipment tracking number.',
  })
  @ApiOkResponse({
    description:
      'Array of safe route points containing latitude, longitude, and recorded time.',
    schema: {
      example: [
        {
          lat: 5.6037,
          lng: -0.187,
          recordedAt: '2026-01-03T11:00:00.000Z',
        },
        {
          lat: 6.1,
          lng: -0.8,
          recordedAt: '2026-01-03T12:00:00.000Z',
        },
      ],
    },
  })
  @ApiNotFoundResponse({ description: 'Unknown tracking number.' })
  getRoute(@Param() params: TrackingNumberParamDto) {
    return this.trackingService.getRoute(params.trackingNumber);
  }
}
