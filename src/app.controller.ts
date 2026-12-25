import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { AppService } from './app.service';

@ApiTags('App')
@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @ApiSecurity({}) // public route — no sid cookie required
  @ApiOperation({
    summary: 'Health / greeting endpoint',
    description:
      'Simple public endpoint used to verify the API is reachable. Returns a plain greeting string (not a JSON object).',
  })
  @ApiResponse({
    status: 200,
    description: 'Greeting',
    schema: { type: 'string', example: 'Hello World!' },
  })
  getHello(): string {
    return this.appService.getHello();
  }
}
