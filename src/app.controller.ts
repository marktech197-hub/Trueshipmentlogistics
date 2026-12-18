import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from './auth/public.decorator.js';
import { AppService } from './app.service.js';

@ApiTags('app')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Public()
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Public()
  @Get('health')
  @ApiOperation({
    summary: 'Check application health',
    description:
      'Public liveness endpoint used by Render health checks. It does not verify database connectivity.',
  })
  @ApiOkResponse({
    description: 'The application process is running.',
    schema: { example: { status: 'ok' } },
  })
  getHealth(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
