import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { AdminGuard } from '../auth/admin.guard.js';
import { ListEmailLogsQueryDto } from './dto/list-email-logs-query.dto.js';
import { NotificationsService } from './notifications.service.js';

@ApiTags('email-logs')
@ApiBearerAuth()
@UseGuards(AdminGuard)
@Controller('email-logs')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({
    summary: 'List customer email delivery logs',
    description:
      'Returns paginated delivery attempts, optionally filtered by shipment and queued/sent/failed status.',
  })
  @ApiOkResponse({ description: 'Paginated email log list.' })
  findAll(@Query() query: ListEmailLogsQueryDto) {
    return this.notifications.findAll(query);
  }

  @Post(':id/resend')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Resend a failed customer email',
    description: 'Queues a new delivery attempt for the failed email log.',
  })
  @ApiParam({ name: 'id', example: 1, description: 'Email log ID.' })
  @ApiAcceptedResponse({ description: 'Email resend queued.' })
  @ApiConflictResponse({ description: 'Only failed email logs can be resent.' })
  @ApiNotFoundResponse({ description: 'Email log not found.' })
  resend(@Param('id', ParseIntPipe) id: number) {
    return this.notifications.resend(id);
  }
}
