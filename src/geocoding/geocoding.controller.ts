import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiOkResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { GeocodeQueryDto } from './dto/geocode-query.dto.js';
import { GeocodingService } from './geocoding.service.js';

@ApiTags('geocoding')
@ApiBearerAuth()
@Controller('geocode')
export class GeocodingController {
  constructor(private readonly geocodingService: GeocodingService) {}

  @Get()
  @ApiOperation({
    summary: 'Search cities and countries',
    description:
      'Server-side OpenStreetMap geocoding lookup for use in shipment origin and destination fields. Results contain a display label and latitude/longitude.',
  })
  @ApiQuery({
    name: 'q',
    required: true,
    type: String,
    description: 'Country or city name, for example: Accra, Ghana.',
    example: 'Accra, Ghana',
  })
  @ApiOkResponse({
    description:
      'Up to five geocoded suggestions. An empty array means no result or an upstream failure.',
  })
  @ApiUnauthorizedResponse({
    description: 'Admin bearer token missing or invalid.',
  })
  search(@Query() query: GeocodeQueryDto) {
    return this.geocodingService.search(query.q);
  }
}
