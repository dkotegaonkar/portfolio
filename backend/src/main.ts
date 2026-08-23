import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

/** Origins allowed to reach the API and open a WebSocket, comma separated. */
export function allowedOrigins(): string[] {
  return (process.env.FRONTEND_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const port = process.env.PORT ?? 8080;

  app.enableCors({
    origin: allowedOrigins(),
    credentials: true,
  });

  // 0.0.0.0, not the default loopback binding: container platforms route
  // traffic in from outside the container, so a process listening only on
  // localhost passes its own health check and refuses every real request.
  await app.listen(port, '0.0.0.0');
  console.log(`API listening on :${port}`);
  console.log(`Allowed origins: ${allowedOrigins().join(', ')}`);
}

void bootstrap();
