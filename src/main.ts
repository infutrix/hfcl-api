import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe, ClassSerializerInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  // CORS_ORIGINS: comma-separated allowlist, e.g. http://172.20.161.106:3000.
  // localhost origins stay allowed so testing stations (whose client runs on the
  // station itself) and local dev keep working. Empty = allow any origin.
  const corsOrigins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const localhostOrigin = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

  app.enableCors({
    origin: corsOrigins.length
      ? (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) =>
        callback(null, !origin || corsOrigins.includes(origin) || localhostOrigin.test(origin))
      : true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS','PUT'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));

  const config = new DocumentBuilder()
    .setTitle('HFCL APIs')
    .setDescription(
      'REST API documentation for HFCL platform.\n\n' +
      '## Authentication\n' +
      'Protected endpoints require a **Bearer JWT token** in the `Authorization` header.\n\n' +
      '## Error Codes\n' +
      '| Code | Meaning |\n' +
      '|------|---------|\n' +
      '| 400  | Validation failed – check request body |\n' +
      '| 404  | Resource not found |\n' +
      '| 409  | Conflict – duplicate entry |\n' +
      '| 500  | Internal server error |',
    )
    .setVersion('1.0')
    .setContact('HFCL Dev Team', '', 'dev@hfcl.com')
    .addBearerAuth(
      { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Enter JWT token' },
      'access-token',
    )
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  const port = process.env.APP_PORT ?? 3000;
  await app.listen(port, '0.0.0.0');
  console.log(`Application running on: http://localhost:${port}`);
  console.log(`Swagger docs: http://localhost:${port}/api/docs`);
}
bootstrap();
