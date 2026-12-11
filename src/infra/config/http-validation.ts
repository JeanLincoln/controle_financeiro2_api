import { ValidationPipe, ValidationPipeOptions } from "@nestjs/common";

const validationOptions: ValidationPipeOptions = {
  transform: true,
  transformOptions: { enableImplicitConversion: true }
};

export const createHttpValidationPipe = () =>
  new ValidationPipe(validationOptions);

export const transactionBodyValidationPipe = new ValidationPipe({
  ...validationOptions,
  whitelist: true,
  forbidNonWhitelisted: true
});
