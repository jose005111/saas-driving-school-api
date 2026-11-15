import { Global, Module } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { storageConfig } from '../../config';
import { MemoryStorageAdapter } from './memory-storage.adapter';
import { LocalStorageAdapter } from './local-storage.adapter';
import { S3StorageAdapter } from './s3-storage.adapter';
import { STORAGE_PORT } from './storage.port';

@Global()
@Module({
  providers: [
    {
      provide: STORAGE_PORT,
      inject: [storageConfig.KEY],
      useFactory: (config: ConfigType<typeof storageConfig>) => {
        if (config.endpoint && config.accessKey && config.secretKey)
          return new S3StorageAdapter({
            endpoint: config.endpoint,
            region: config.region,
            bucket: config.bucket,
            accessKey: config.accessKey,
            secretKey: config.secretKey,
            forcePathStyle: config.forcePathStyle,
          });
        if (process.env.NODE_ENV === 'test') return new MemoryStorageAdapter();
        return new LocalStorageAdapter(config.localDir);
      },
    },
  ],
  exports: [STORAGE_PORT],
})
export class StorageModule {}
