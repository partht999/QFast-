import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import * as cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { allowedOrigins, originIsAllowed } from './common/cors';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.use(json({ limit: '2mb' }));
  app.use(urlencoded({ extended: true, limit: '2mb' }));

  // Behind Render/NGINX the client IP arrives in X-Forwarded-For; the rate limiter needs it.
  const expressApp = app.getHttpAdapter().getInstance();
  if (process.env.TRUST_PROXY !== 'false') expressApp.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    }),
  );
  app.use(cookieParser());

  const origins = allowedOrigins();
  app.enableCors({
    origin: (origin, callback) => callback(null, originIsAllowed(origin, origins)),
    credentials: true,
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Origin', 'X-Requested-With', 'Content-Type', 'Accept', 'Authorization', 'Idempotency-Key'],
    exposedHeaders: ['Content-Range', 'X-Total-Count'],
    optionsSuccessStatus: 204,
    // Authorization headers force a preflight on every call; let browsers cache it.
    maxAge: 600,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();

  const docsEnabled = process.env.NODE_ENV !== 'production' || process.env.ENABLE_API_DOCS === 'true';
  if (docsEnabled) {
    const config = new DocumentBuilder()
      .setTitle('QFast Platform API')
      .setDescription('Restaurant operations API: POS, kitchen, tables, menu, inventory, queue and growth tools')
      .setVersion('3.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  }

  const port = process.env.PORT || 3001;
  await app.listen(port, '0.0.0.0');
  logger.log(`QFast API listening on :${port}/api/v1 (CORS: ${origins.join(', ') || 'none'})`);
  if (docsEnabled) logger.log(`API docs at :${port}/api/docs`);
}
bootstrap();
