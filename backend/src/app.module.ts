import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { BrowserGateway } from './gateway/browser.gateway';

@Module({
  imports: [
    // isGlobal so feature modules can inject ConfigService without re-importing.
    ConfigModule.forRoot({ isGlobal: true }),
  ],
  controllers: [AppController],
  providers: [AppService, BrowserGateway],
})
export class AppModule {}
