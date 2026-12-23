import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  StreamableFile,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiResponseDto } from '../dto/api-response.dto';

@Injectable()
export class TransformInterceptor<T>
  implements NestInterceptor<T, ApiResponseDto<T>>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<ApiResponseDto<T>> {
    const httpCtx = context.switchToHttp();
    const response = httpCtx.getResponse();
    const statusCode = response.statusCode;

    return next.handle().pipe(
      map((data) => {
        if (data instanceof StreamableFile || response.headersSent) {
          return data;
        }
        // If data is already wrapped in ApiResponse envelope
        if (data && typeof data === 'object' && 'success' in data && 'data' in data) {
          return {
            ...data,
            statusCode: data.statusCode || statusCode,
            timestamp: data.timestamp || new Date().toISOString(),
          };
        }

        return {
          success: true,
          statusCode,
          data,
          timestamp: new Date().toISOString(),
        };
      }),
    );
  }
}

