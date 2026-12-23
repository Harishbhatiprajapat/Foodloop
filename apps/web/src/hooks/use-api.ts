'use client';

import { useState, useCallback, useEffect } from 'react';
import { ApiResponse } from '@foodloop/shared-types';
import { ApiError } from '@/lib/api-client';

interface UseApiOptions<T> {
  immediate?: boolean;
  initialData?: T | null;
  onSuccess?: (data: T) => void;
  onError?: (error: ApiError) => void;
}

export function useApi<T, P extends any[] = any[]>(
  apiFn: (...args: P) => Promise<ApiResponse<T>>,
  options: UseApiOptions<T> = {},
) {
  const { immediate = false, initialData = null, onSuccess, onError } = options;

  const [data, setData] = useState<T | null>(initialData);
  const [loading, setLoading] = useState<boolean>(immediate);
  const [error, setError] = useState<string | null>(null);
  const [statusCode, setStatusCode] = useState<number | null>(null);

  const execute = useCallback(
    async (...args: P): Promise<T | null> => {
      setLoading(true);
      setError(null);
      try {
        const response = await apiFn(...args);
        setData(response.data);
        setStatusCode(response.statusCode || 200);
        if (onSuccess) {
          onSuccess(response.data);
        }
        return response.data;
      } catch (err: any) {
        const apiError =
          err instanceof ApiError
            ? err
            : new ApiError(err.message || 'Unknown error occurred', 500);
        setError(apiError.message);
        setStatusCode(apiError.statusCode);
        if (onError) {
          onError(apiError);
        }
        return null;
      } finally {
        setLoading(false);
      }
    },
    [apiFn, onSuccess, onError],
  );

  useEffect(() => {
    if (immediate) {
      execute(...([] as unknown as P));
    }
  }, [immediate, execute]);

  const reset = useCallback(() => {
    setData(initialData);
    setError(null);
    setLoading(false);
    setStatusCode(null);
  }, [initialData]);

  return {
    data,
    loading,
    error,
    statusCode,
    execute,
    reset,
    setData,
  };
}

