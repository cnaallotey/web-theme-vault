export type AppErrorCode = "not_found" | "invalid" | "conflict" | "unavailable" | "rate_limited" | "forbidden";

/**
 * Expected failures the dashboard can show to the owner. Anything that belongs
 * to another account is reported as not_found, so IDs cannot be probed.
 */
export class AppError extends Error {
  constructor(
    readonly code: AppErrorCode,
    message: string,
    readonly details: string[] = [],
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFound = (what: string) => new AppError("not_found", `${what} not found`);
