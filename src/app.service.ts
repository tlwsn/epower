import { HttpService } from '@nestjs/axios';
import { CACHE_MANAGER, Cache } from '@nestjs/cache-manager';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';

@Injectable()
export class AppService {
  private logger = new Logger(AppService.name);
  private LAST_SEEN_KEY = 'LAST_SEEN';
  private POWER_STATE_KEY = 'POWER_STATE';
  private POWER_ON_TIME_KEY = 'POWER_ON_TIME';

  constructor(
    private configService: ConfigService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    private httpService: HttpService,
  ) {}

  private async sendToTg(message: string) {
    const url = `https://api.telegram.org/bot${this.configService.getOrThrow('TG_TOKEN')}/sendMessage`;
    const chatId = +this.configService.getOrThrow('TG_CHAT_ID');
    try {
      await this.httpService.axiosRef.post(url, {
        chat_id: chatId,
        text: message,
        parse_mode: 'Markdown',
      });
      this.logger.log(`Сообщение отправлено в чат ${chatId}`);
    } catch (error) {
      this.logger.error(`Ошибка Telegram API: ${(error as Error).message}`);
    }
  }

  private formatDuration(start: Date, end: Date): string {
    const diffMs = Math.abs(end.getTime() - start.getTime());
    const diffMinutes = Math.floor(diffMs / (1000 * 60));

    const hours = Math.floor(diffMinutes / 60);
    const minutes = diffMinutes % 60;

    let result = '';

    if (hours > 0) {
      result += `${hours} ч. `;
    }

    if (minutes > 0 || hours === 0) {
      result += `${minutes} мин.`;
    }

    return result.trim();
  }

  async ping(): Promise<string> {
    const now = new Date();

    const isPower = await this.cacheManager.get<boolean>(this.POWER_STATE_KEY);
    if (isPower == undefined) {
      await this.cacheManager.set(this.POWER_STATE_KEY, true);
    }

    if (isPower == false) {
      const lastSeenTime = await this.cacheManager.get<Date>(
        this.LAST_SEEN_KEY,
      );
      let diff = 'н/д';
      if (lastSeenTime) {
        diff = this.formatDuration(new Date(lastSeenTime), now);
      }

      await Promise.all([
        this.cacheManager.set(this.POWER_ON_TIME_KEY, new Date()),
        this.cacheManager.set(this.POWER_STATE_KEY, true),
        this.sendToTg(`🟢 Свет появился. \nСвета не было: *${diff}*`),
      ]);
    }

    await this.cacheManager.set(this.LAST_SEEN_KEY, now);
    return 'pong';
  }

  @Cron(CronExpression.EVERY_30_SECONDS)
  async check() {
    try {
      const isPower = await this.cacheManager.get<boolean>(
        this.POWER_STATE_KEY,
      );
      if (isPower === false) {
        return;
      }

      const now = new Date();
      const lastSeenTime = await this.cacheManager.get<Date>(
        this.LAST_SEEN_KEY,
      );

      if (!lastSeenTime) {
        return;
      }

      const diffInSeconds = Math.floor(
        (now.getTime() - new Date(lastSeenTime).getTime()) / 1000,
      );

      if (diffInSeconds > 15) {
        if (isPower) {
          await this.cacheManager.set(this.POWER_STATE_KEY, false);

          let diff = 'н/д';
          const powerOnTime = await this.cacheManager.get<Date>(
            this.POWER_ON_TIME_KEY,
          );
          const lastSeenTime = await this.cacheManager.get<Date>(
            this.LAST_SEEN_KEY,
          );
          if (powerOnTime && lastSeenTime) {
            diff = this.formatDuration(
              new Date(powerOnTime),
              new Date(lastSeenTime),
            );
          }

          await this.sendToTg(`🔴 Свет отключился. Свет был: *${diff}*`);
        }
      }
    } catch (error) {
      console.log((error as Error).message);
    }
  }
}
