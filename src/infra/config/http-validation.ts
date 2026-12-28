import { ValidationPipe, ValidationPipeOptions } from "@nestjs/common";

const validationOptions: ValidationPipeOptions = {
  transform: true,
  transformOptions: { enableImplicitConversion: true }
};

export const createHttpValidationPipe = () =>
  new ValidationPipe(validationOptions);

const strictBodyValidationOptions: ValidationPipeOptions = {
  ...validationOptions,
  whitelist: true,
  forbidNonWhitelisted: true
};

export const strictBodyValidationPipe = new ValidationPipe(
  strictBodyValidationOptions
);
