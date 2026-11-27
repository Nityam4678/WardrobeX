export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly details?: Array<{ path: string; message: string }>,
  ) {
    super(message)
    this.name = 'AppError'
  }
}
