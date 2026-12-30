/**
 * Leveled console logger with optional timestamps and production gating.
 */
export enum LogLevel {
  NONE = 0,
  ERROR = 1,
  WARN = 2,
  INFO = 3,
  DEBUG = 4,
  TRACE = 5,
}
/** Timestamp format options for log prefixes. */
export enum LogTimestampFormat {
  OFF = 0,
  LOCAL = 1,
  ISO = 2,
}
function isEnumMember(value: unknown, members: Record<string, string | number>): boolean {
  return Object.values(members).includes(value as string | number);
}
/** Static leveled logger wrapping the console. */
export class Logger {
  /** When true, suppresses non-error logs. */
  private static production: boolean = false;
  /** Minimum level that will be emitted. */
  private static logLevel: LogLevel = LogLevel.ERROR;
  /** Active timestamp format. */
  private static timestampFormat: LogTimestampFormat = LogTimestampFormat.ISO;
  /**
   * Logs an informational message.
   * @param message - Primary message/value.
   * @param optionalParams - Additional values to log.
   */
  public static info(message?: unknown, ...optionalParams: unknown[]): void {
    if (Logger.logLevel < LogLevel.INFO || Logger.production) return;
    console.info(`[${Logger.timestamp}]`, message, ...optionalParams);
  }
  /**
   * Logs a debug message.
   * @param message - Primary message/value.
   * @param optionalParams - Additional values to log.
   */
  public static debug(message?: unknown, ...optionalParams: unknown[]): void {
    if (Logger.logLevel < LogLevel.DEBUG || Logger.production) return;
    console.debug(`[${Logger.timestamp}]`, message, ...optionalParams);
  }
  /**
   * Logs an error message.
   * @param message - Primary message/value.
   * @param optionalParams - Additional values to log.
   */
  public static error(message?: unknown, ...optionalParams: unknown[]): void {
    if (Logger.logLevel < LogLevel.ERROR) return;
    console.error(`[${Logger.timestamp}]`, message, ...optionalParams);
  }
  /**
   * Logs a warning message.
   * @param message - Primary message/value.
   * @param optionalParams - Additional values to log.
   */
  public static warn(message?: unknown, ...optionalParams: unknown[]): void {
    if (Logger.logLevel < LogLevel.WARN) return;
    console.warn(`[${Logger.timestamp}]`, message, ...optionalParams);
  }
  /** Clears the console when logging is enabled. */
  public static clear(): void {
    if (Logger.logLevel === LogLevel.NONE) return;
    console.clear();
  }
  /**
   * Starts a console timer.
   * @param label - Timer label.
   */
  public static time(label: string): void {
    if (Logger.logLevel === LogLevel.NONE || Logger.production) return;
    console.time(label);
  }
  /**
   * Ends a console timer.
   * @param label - Timer/group label.
   */
  public static timeEnd(label: string): void {
    if (Logger.logLevel === LogLevel.NONE || Logger.production) return;
    console.timeEnd(label);
  }
  /**
   * Starts a console group.
   * @param label - Group label.
   */
  public static group(label: string): void {
    if (Logger.logLevel === LogLevel.NONE || Logger.production) return;
    console.group(label);
  }
  /** Ends the current console group. */
  public static groupEnd(): void {
    if (Logger.logLevel === LogLevel.NONE || Logger.production) return;
    console.groupEnd();
  }
  /**
   * Logs a trace message with stack.
   * @param message - Primary message/value.
   * @param optionalParams - Additional values to log.
   */
  public static trace(message?: unknown, ...optionalParams: unknown[]): void {
    if (Logger.logLevel < LogLevel.TRACE || Logger.production) return;
    console.trace(`[${Logger.timestamp}]`, message, ...optionalParams);
  }
  /**
   * Starts a collapsed console group.
   * @param label - Timer/group label.
   */
  public static groupCollapsed(label: string): void {
    if (Logger.logLevel === LogLevel.NONE || Logger.production) return;
    console.groupCollapsed(label);
  }
  /**
   * Logs an object with console.dir.
   * @param message - Value to inspect.
   * @param optionalParams - Additional values.
   */
  public static dir(message?: unknown, ...optionalParams: unknown[]): void {
    if (Logger.logLevel === LogLevel.NONE || Logger.production) return;
    console.dir(message, ...optionalParams);
  }
  /**
   * Logs a DOM/XML value with console.dirxml.
   * @param value - Value to inspect.
   */
  public static dirxml(value: unknown): void {
    if (Logger.logLevel === LogLevel.NONE || Logger.production) return;
    console.dirxml(value);
  }
  /**
   * Logs tabular data with console.table.
   * @param tabularData - Data to display.
   * @param properties - Optional columns to include.
   */
  public static table(tabularData: unknown, properties?: string[]): void {
    if (Logger.logLevel === LogLevel.NONE || Logger.production) return;
    console.table(tabularData, properties);
  }
  /** Current timestamp string based on the configured format. */
  private static get timestamp(): string {
    if (Logger.timestampFormat === LogTimestampFormat.ISO) return new Date().toISOString();
    else if (Logger.timestampFormat === LogTimestampFormat.LOCAL)
      return new Date().toLocaleString();
    return '';
  }
  /**
   * Sets the timestamp format (ignored for invalid values).
   * @param format - Desired timestamp format.
   */
  public static setTimestampFormat(format: LogTimestampFormat): void {
    if (!isEnumMember(format, LogTimestampFormat)) return;
    Logger.timestampFormat = format;
  }
  /**
   * Enables or disables production mode (suppresses non-error logs).
   * @param value - Whether production mode is active.
   */
  public static setProduction(value: boolean): void {
    Logger.production = value;
  }
  /**
   * Sets the minimum log level (ignored for invalid values).
   * @param level - Desired log level.
   */
  public static setLogLevel(level: LogLevel): void {
    if (!isEnumMember(level, LogLevel)) return;
    Logger.logLevel = level;
  }
}
