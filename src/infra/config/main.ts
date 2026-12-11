import { LoggingInterceptor } from "@infra/commons/interceptors/logging.interceptor";
import { createHttpValidationPipe } from "./http-validation";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "../modules/app/app.module";
import { SwaggerConfig } from "./swagger/swagger.config";

async function bootstrap(): Promise<void> {
  process.env.TZ = "UTC";
  const app = await NestFactory.create(AppModule);

  app.enableCors({
    origin: process.env.CORS_ORIGIN,
    methods: "GET,PUT,PATCH,POST,DELETE,OPTIONS",
    credentials: true,
    allowedHeaders: "Content-Type, Accept, Authorization"
  });
  SwaggerConfig.config(app);
  app.useGlobalPipes(createHttpValidationPipe());

  app.useGlobalInterceptors(new LoggingInterceptor());

  await app.listen(process.env.PORT!);

  console.log(`Server is running on port ${process.env.PORT}`);
}
bootstrap();
