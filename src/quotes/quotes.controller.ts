import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
  ApiParam,
  ApiBody,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AdminGuard } from '../auth/admin.guard.js';
import { Public } from '../auth/public.decorator.js';
import { CreateQuoteDto } from './dto/create-quote.dto.js';
import { ListQuotesQueryDto } from './dto/list-quotes-query.dto.js';
import { UpdateQuoteStatusDto } from './dto/update-quote-status.dto.js';
import { QuotesService } from './quotes.service.js';

@ApiTags('quotes')
@Controller('quotes')
export class QuotesController {
  constructor(private readonly quotesService: QuotesService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Submit a quote request' })
  @ApiBody({ type: CreateQuoteDto })
  @ApiCreatedResponse({
    description: 'Quote accepted and stored with status new.',
  })
  @ApiBadRequestResponse({
    description: 'One or more required fields are missing or invalid.',
  })
  @ApiTooManyRequestsResponse({
    description:
      'More than 5 public quote submissions were made from this IP within one minute.',
  })
  @Post()
  create(@Body() dto: CreateQuoteDto) {
    return this.quotesService.create(dto);
  }

  @Get()
  @UseGuards(AdminGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List quote requests' })
  @ApiOkResponse({
    description: 'Paginated quote requests ordered by newest first.',
  })
  @ApiUnauthorizedResponse({
    description: 'Admin bearer token missing or invalid.',
  })
  @ApiForbiddenResponse({ description: 'Authenticated user is not an admin.' })
  findAll(@Query() query: ListQuotesQueryDto) {
    return this.quotesService.findAll(query);
  }

  @Patch(':id/status')
  @UseGuards(AdminGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update a quote request status' })
  @ApiParam({ name: 'id', example: 1, description: 'Internal quote ID.' })
  @ApiBody({ type: UpdateQuoteStatusDto })
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateQuoteStatusDto,
  ) {
    return this.quotesService.updateStatus(id, dto);
  }
}
