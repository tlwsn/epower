import { Controller, ForbiddenException, Get, Headers } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private configService: ConfigService,
  ) {}

  @Get('ping')
  ping(@Headers() headers: { [key: string]: string }) {
    const apiKey = headers['credentials'];
    if (!apiKey) {
      throw new ForbiddenException();
    }

    if (apiKey != this.configService.getOrThrow('API_KEY')) {
      throw new ForbiddenException();
    }

    return this.appService.ping();
  }
}
