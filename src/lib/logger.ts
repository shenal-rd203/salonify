type LogMeta = Record<string, unknown>;

function write(level: "info" | "warn" | "error", event: string, meta?: LogMeta) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...(meta ?? {}),
  };
  const line = JSON.stringify(entry);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}

export function logInfo(event: string, meta?: LogMeta) {
  write("info", event, meta);
}

export function logWarn(event: string, meta?: LogMeta) {
  write("warn", event, meta);
}

export function logError(event: string, error: unknown, meta?: LogMeta) {
  const errInfo =
    error instanceof Error
      ? { errorName: error.name, errorMessage: error.message }
      : { errorMessage: String(error) };
  write("error", event, { ...errInfo, ...(meta ?? {}) });
}
