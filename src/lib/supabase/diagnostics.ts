type ErrorShape = {
  name?: unknown;
  message?: unknown;
  code?: unknown;
  details?: unknown;
  hint?: unknown;
  status?: unknown;
  cause?: unknown;
};

export function summarizeSupabaseError(error: unknown) {
  const record = error && typeof error === "object" ? error as ErrorShape : undefined;
  const value = error instanceof Error ? error : undefined;
  const message = String(value?.message ?? record?.message ?? error ?? "Unknown Supabase error");
  const cause = (value?.cause ?? record?.cause) as ErrorShape | undefined;
  const redact = (input: unknown) => String(input ?? "").replace(/https?:\/\/[^\s]+/g, "[redacted-url]").slice(0, 500);

  return {
    name: String(value?.name ?? record?.name ?? "Error"),
    message: redact(message),
    code: record?.code == null ? undefined : redact(record.code),
    details: record?.details == null ? undefined : redact(record.details),
    hint: record?.hint == null ? undefined : redact(record.hint),
    status: record?.status == null ? undefined : record.status,
    cause: cause ? {
      code: cause.code == null ? undefined : redact(cause.code),
      message: cause.message == null ? undefined : redact(cause.message),
    } : undefined,
  };
}
