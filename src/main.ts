import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';
import  cookieParser from 'cookie-parser';
import { setupSwagger } from './docs/swagger.setup';
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api/v1');
  app.use(cookieParser());
  // CORS — allow the frontend origin with credentials (needed for httpOnly `sid` cookie)
  //   - `origin` must be exact when `credentials: true` (cannot use '*')
  //   - Set CORS_ORIGIN in .env (default: http://localhost:5173)
  app.enableCors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
    credentials: true,
  });
  app.useGlobalFilters(new PrismaExceptionFilter());
  setupSwagger(app);
  await app.listen(3000);

  console.log(`Application is running on: http://localhost:3000/api/v1`);
}
void bootstrap();
