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
      'Returns up to the 200 latest location pings for the shipment route, newest or oldest according to service implementation.',
  })
  @ApiParam({
    name: 'trackingNumber',
    example: 'TSL123456789012',
    description: 'Public shipment tracking number.',
  })
  @ApiOkResponse({
    description:
      'Safe route point array containing latitude, longitude, and recorded time.',
  })
  @ApiNotFoundResponse({ description: 'Unknown tracking number.' })
  getRoute(@Param() params: TrackingNumberParamDto) {
    return this.trackingService.getRoute(params.trackingNumber);
  }
}
