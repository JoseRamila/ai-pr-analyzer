export const INVALID_PR_URL =
  "Enter a public GitHub pull request URL, for example https://github.com/owner/repo/pull/123.";

export function analysisErrorMessage(status: number, payload: unknown): string {
  if (status === 422) return INVALID_PR_URL;

  if (typeof payload === "object" && payload !== null && "detail" in payload) {
    const detail = payload.detail;
    if (typeof detail === "string" && detail.trim()) return detail.trim();
  }

  return "Could not analyze this pull request. Please try again.";
}
