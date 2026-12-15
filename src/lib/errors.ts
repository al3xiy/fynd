/**
 * Turn raw infrastructure/database errors into short, plain-language messages
 * that are safe to log in RunEvents and show in the UI. Never expose SQL text.
 */
export function friendlyError(err: unknown, fallback = "Something went wrong. Please try again."): string {
  const raw =
    typeof err === "string"
      ? err
      : err && typeof err === "object" && "message" in err
        ? String((err as { message?: unknown }).message ?? "")
        : ""
  if (!raw.trim()) return fallback
  if (/Failed query:/i.test(raw) || /NeonDbError|invalid byte sequence|relation .+ does not exist|syntax error at or near/i.test(raw)) {
    return "The database had a temporary problem saving or reading data. Please try again."
  }
  if (/timeout|timed out|aborted|ETIMEDOUT|ECONNRESET|ENOTFOUND|fetch failed|ECONNREFUSED/i.test(raw)) {
    return "A network request timed out or could not connect. Please try again."
  }
  if (/rate.?limit|too many requests|\b429\b|quota/i.test(raw)) {
    return "The provider is temporarily rate-limiting requests. Fynd will wait, retry, or use a fallback."
  }
  if (/Unauthorized|\b401\b/i.test(raw)) {
    return "Your session expired. Please sign in again."
  }
  if (/invalid json|failed to validate json|unexpected token/i.test(raw)) {
    return "The model returned an unexpected response. Fynd fell back to a safe alternative."
  }
  if (/zod|invalid input|validation/i.test(raw) && raw.length < 240) {
    return "Some information from that source was incomplete or malformed, so it was skipped."
  }
  if (raw.length > 180 || /\b(select|insert into|update|delete from)\b/i.test(raw)) {
    return "An unexpected server error occurred. Please try again."
  }
  return raw
}

export function friendlyErrorDetail(err: unknown) {
  return friendlyError(err)
}
