import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';
import  cookieParser from 'cookie-parser';
import { setupSwagger } from './docs/swagger.setup';
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api/v1');
  app.use(cookieParser());
  app.useGlobalFilters(new PrismaExceptionFilter());
  setupSwagger(app);
  await app.listen(3000);

  console.log(`Application is running on: http://localhost:3000/api/v1`);
}
void bootstrap();
