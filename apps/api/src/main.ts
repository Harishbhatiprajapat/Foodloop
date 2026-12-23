import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import {
  AllExceptionsFilter,
  TransformInterceptor,
  LoggingInterceptor,
} from './common';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  const configService = app.get(ConfigService);
  const port = configService.get<number>('app.port', 4000);
  const apiPrefix = configService.get<string>('app.apiPrefix', 'api/v1');
  const corsOrigin = configService.get<string | string[]>('app.corsOrigin', [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);

  // Security HTTP headers (CSP/HSTS/XSS/nosniff)
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );

  // Global Prefix: /api/v1
  app.setGlobalPrefix(apiPrefix);

  // CORS for Next.js frontend
  app.enableCors({
    origin: corsOrigin,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // Global Validation Pipe with class-validator
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Global Error Response Filter
  app.useGlobalFilters(new AllExceptionsFilter());

  // Global Interceptors
  app.useGlobalInterceptors(new LoggingInterceptor(), new TransformInterceptor());

  // Swagger API Documentation setup
  const swaggerConfig = new DocumentBuilder()
    .setTitle('FOODLOOP API')
    .setDescription(
      'Zero-Waste Food Sharing & Redistribution Platform — Modular Backend API Specification',
    )
    .setVersion('1.0')
    .addTag('system', 'Health & platform telemetry')
    .addTag('auth', 'Authentication and session management')
    .addTag('users', 'User profiles and roles')
    .addTag('donors', 'Commercial food donors (Hotels, messes, caterers)')
    .addTag('ngos', 'Verified shelters and beneficiary networks')
    .addTag('volunteers', 'Volunteer courier fleet & logistics')
    .addTag('food-listings', 'Surplus edible food listings')
    .addTag('matching', 'Algorithmic proximity & dietary matching')
    .addTag('reservations', 'Listing reservations and claims')
    .addTag('pickups', 'Digital OTP handoffs & cold-chain transit logs')
    .addTag('notifications', 'System and event notifications')
    .addTag('impact', 'Environmental ledger & Scope 3 emissions reporting')
    .addTag('admin', 'Operations, verification queue & audit')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup(`${apiPrefix}/docs`, app, document, {
    customSiteTitle: 'FOODLOOP API Documentation',
  });
  SwaggerModule.setup('docs', app, document);

  await app.listen(port);
  logger.log(`🌿 FOODLOOP API server listening on http://localhost:${port}/${apiPrefix}`);
  logger.log(`📖 Swagger documentation at http://localhost:${port}/${apiPrefix}/docs`);
  logger.log(`🩺 Health endpoint at http://localhost:${port}/${apiPrefix}/health`);
}

bootstrap();
