export interface AppConfig {
  port: number;
  nodeEnv: string;
  apiPrefix: string;
  corsOrigin: string | string[];
  databaseUrl: string;
  redisHost: string;
  redisPort: number;
  redisPassword: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  jwtRefreshSecret: string;
  jwtRefreshExpiresIn: string;
  googleMapsServerApiKey: string;
  cloudinaryCloudName: string;
  cloudinaryApiKey: string;
  cloudinaryApiSecret: string;
  cloudinaryFolder: string;
}

const DEV_JWT_SECRET = 'foodloop_dev_secret_key_change_in_production';
const DEV_JWT_REFRESH_SECRET = 'foodloop_dev_refresh_secret_change_in_production';

export default (): { app: AppConfig } => {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const jwtSecret = process.env.JWT_SECRET || DEV_JWT_SECRET;
  const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET || DEV_JWT_REFRESH_SECRET;

  if (
    nodeEnv === 'production' &&
    process.env.ALLOW_INSECURE_DEV_SECRETS !== 'true' &&
    (jwtSecret === DEV_JWT_SECRET || jwtRefreshSecret === DEV_JWT_REFRESH_SECRET)
  ) {
    throw new Error(
      'SECURITY VIOLATION: JWT_SECRET and JWT_REFRESH_SECRET must be explicitly set to strong secrets in production.',
    );
  }

  return {
    app: {
      port: parseInt(process.env.PORT || '4000', 10),
      nodeEnv,
      apiPrefix: process.env.API_PREFIX || 'api/v1',
      corsOrigin: process.env.CORS_ORIGIN
        ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim())
        : ['http://localhost:3000', 'http://127.0.0.1:3000'],
      databaseUrl:
        process.env.DATABASE_URL ||
        'postgresql://foodloop_user:foodloop_password@localhost:5432/foodloop_db',
      redisHost: process.env.REDIS_HOST || 'localhost',
      redisPort: parseInt(process.env.REDIS_PORT || '6379', 10),
      redisPassword: process.env.REDIS_PASSWORD || '',
      jwtSecret,
      jwtExpiresIn: process.env.JWT_EXPIRES_IN || '15m',
      jwtRefreshSecret,
      jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
      googleMapsServerApiKey: process.env.GOOGLE_MAPS_SERVER_API_KEY || '',
      cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
      cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
      cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || '',
      cloudinaryFolder: process.env.CLOUDINARY_FOLDER || 'foodloop',
    },
  };
};
