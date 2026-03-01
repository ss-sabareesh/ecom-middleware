import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse =
      exception instanceof HttpException
        ? exception.getResponse()
        : { message: exception?.message ?? 'Unknown error' };

    const message = (exceptionResponse as any)?.message;
    const isValidationArray =
      Array.isArray(message) && message.every((m) => typeof m === 'string');

    // Extract error detail safely
    const errorDetail = isValidationArray
      ? message
      : (exceptionResponse as any)?.error?.response?.error ??
        (exceptionResponse as any)?.error ??
        { message: exception?.message ?? 'An error occurred' };

    const shortCode =
      (exceptionResponse as any)?.shortCode ?? exception?.name ?? 'Error';

    const userMessage = isValidationArray
      ? 'Validation failed'
      : (exceptionResponse as any)?.message ??
        exception?.message ??
        'An error occurred';

    response.status(status).json({
      isError: true,
      shortCode,
      message: userMessage,
      error: errorDetail,
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}