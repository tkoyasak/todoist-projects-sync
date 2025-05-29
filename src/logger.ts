type LogLevel = 'info' | 'warn' | 'error'

interface LogContext {
  timestamp: string
  level: LogLevel
  message: string
  [key: string]: unknown
}

class Logger {
  private format(
    level: LogLevel,
    message: string,
    context: Record<string, unknown> = {},
  ): LogContext {
    return {
      timestamp: new Date().toISOString(),
      level,
      message,
      ...context,
    }
  }

  info(message: string, context: Record<string, unknown> = {}) {
    console.log(this.format('info', message, context))
  }

  warn(message: string, context: Record<string, unknown> = {}) {
    console.warn(this.format('warn', message, context))
  }

  error(message: string, error?: Error, context: Record<string, unknown> = {}) {
    console.error(
      this.format('error', message, { ...context, error: error?.message, stack: error?.stack }),
    )
  }
}

export const logger = new Logger()
