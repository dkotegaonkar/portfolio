import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // The Next.js frontend owns :3000, so the API listens on :8080.
  const port = process.env.PORT ?? 8080;

  app.enableCors({
    origin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:3000',
    credentials: true,
  });

  await app.listen(port);
  console.log(`API listening on http://localhost:${port}`);
}

void bootstrap();
