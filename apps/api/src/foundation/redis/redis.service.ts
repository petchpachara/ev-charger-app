import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import Redis from 'ioredis';
import { FoundationConfigService } from '../config';

/**
 * RedisService wraps ioredis providing get/set/del/publish/subscribe
 * and exposes the raw client for use by Socket.IO Redis adapter.
 */
@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client!: Redis;
  private subscriberClient!: Redis;

  constructor(private readonly config: FoundationConfigService) {}

  async onModuleInit(): Promise<void> {
    const redisUrl = this.config.redisUrl;

    this.client = new Redis(redisUrl, {
      maxRetriesPerRequest: 3,
      lazyConnect: true,
    });

    this.subscriberClient = new Redis(redisUrl, {
      maxRetriesPerRequest: 3,
      lazyConnect: true,
    });

    await this.client.connect();
    await this.subscriberClient.connect();

    this.logger.log('Redis connected');
  }

  async onModuleDestroy(): Promise<void> {
    await this.client?.quit();
    await this.subscriberClient?.quit();
    this.logger.log('Redis disconnected');
  }

  /**
   * Raw ioredis client — used by Socket.IO Redis adapter
   */
  getClient(): Redis {
    return this.client;
  }

  /**
   * Dedicated subscriber client — used by Socket.IO Redis adapter
   */
  getSubscriberClient(): Redis {
    return this.subscriberClient;
  }

  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds) {
      await this.client.set(key, value, 'EX', ttlSeconds);
    } else {
      await this.client.set(key, value);
    }
  }

  async del(key: string): Promise<number> {
    return this.client.del(key);
  }

  async publish(channel: string, message: string): Promise<number> {
    return this.client.publish(channel, message);
  }

  async subscribe(
    channel: string,
    handler: (message: string) => void,
  ): Promise<void> {
    await this.subscriberClient.subscribe(channel);
    this.subscriberClient.on('message', (ch: string, msg: string) => {
      if (ch === channel) {
        handler(msg);
      }
    });
  }

  async unsubscribe(channel: string): Promise<void> {
    await this.subscriberClient.unsubscribe(channel);
  }
}
