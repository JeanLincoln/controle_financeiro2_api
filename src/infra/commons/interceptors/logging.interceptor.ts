import {
  Injectable,
  CallHandler,
  ExecutionContext,
  HttpException,
  InternalServerErrorException,
  NestInterceptor,
  Logger
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { Observable, catchError, tap } from "rxjs";

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(LoggingInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const route = `${context.getClass().name}.${context.getHandler().name}`;
    const label = `[${randomUUID()}] ${request.method} ${route}`;
    const startTime = Date.now();

    this.logger.log(`${label} - Request started`);

    return next.handle().pipe(
      tap(() => {
        this.logger.log(
          `${label} - ${response.statusCode} in ${Date.now() - startTime}ms`
        );
      }),
      catchError((error: unknown) => {
        const exception =
          error instanceof HttpException
            ? error
            : new InternalServerErrorException();
        this.logger.error(
          `${label} - ${exception.getStatus()} in ${Date.now() - startTime}ms`
        );
        throw exception;
      })
    );
  }
}
