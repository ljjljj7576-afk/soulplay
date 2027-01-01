/** 统一错误：code 给程序判断，messageKey 对应 App / 后台的多语言词典（errors.*），details 给占位符 */
export class ApiError extends Error {
  constructor(
    public code: string,
    public messageKey: string,
    public status = 400,
    public details?: Record<string, unknown>,
  ) {
    super(code);
  }
}

export const Err = {
  unauthenticated: () => new ApiError('UNAUTHENTICATED', 'errors.unauthenticated', 401),
  forbidden: () => new ApiError('FORBIDDEN', 'errors.forbidden', 403),
  notFound: (key = 'errors.notFound') => new ApiError('NOT_FOUND', key, 404),
  validation: (key = 'errors.required', details?: Record<string, unknown>) => new ApiError('VALIDATION', key, 400, details),
  invalidState: (key = 'errors.invalidState') => new ApiError('INVALID_STATE', key, 409),
};
