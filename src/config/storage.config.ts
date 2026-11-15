import { registerAs } from '@nestjs/config';
export default registerAs('storage', () => ({
  endpoint: process.env.STORAGE_ENDPOINT,
  region: process.env.STORAGE_REGION ?? 'auto',
  bucket: process.env.STORAGE_BUCKET ?? 'escola-conducao',
  accessKey: process.env.STORAGE_ACCESS_KEY,
  secretKey: process.env.STORAGE_SECRET_KEY,
  forcePathStyle: process.env.STORAGE_FORCE_PATH_STYLE !== 'false',
  localDir: process.env.STORAGE_LOCAL_DIR ?? './storage-data',
}));
