import { Module, Global } from '@nestjs/common';
import { RedisService } from './redis.service';

/**
 * Global RedisModule — provides RedisService (ioredis wrapper)
 * for cache, pub/sub, and Socket.IO adapter backplane.
 */
@Global()
@Module({
  providers: [RedisService],
  exports: [RedisService],
})
export class RedisModule {}
