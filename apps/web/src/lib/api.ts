import createClient from "openapi-fetch";

import type { paths } from "@eil/api-client";

export const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000").replace(
  /\/$/,
  "",
);

export const api = createClient<paths>({ baseUrl: apiBaseUrl });

const REQUEST_TIMEOUT_MS = 30_000;

let accessToken: string | null = null;

export function setApiToken(token: string | null): void {
  accessToken = token;
}

api.use({
  onRequest({ request }) {
    if (accessToken) {
      request.headers.set("Authorization", `Bearer ${accessToken}`);
    }
    request.headers.set("Accept", "application/json");
    return withTimeout(request);
  },
});

/** Abort a read that never settles so the UI can surface an error instead of hanging. */
function withTimeout(request: Request): Request {
  if (
    request.method !== "GET" ||
    typeof AbortSignal === "undefined" ||
    typeof AbortSignal.timeout !== "function"
  ) {
    return request;
  }
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal =
    typeof AbortSignal.any === "function" && request.signal
      ? AbortSignal.any([request.signal, timeout])
      : timeout;
  return new Request(request, { signal });
}

export function problemMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message || fallback;
  if (error instanceof Error && error.message.trim().length > 0 && !isGenericError(error.message)) {
    return error.message;
  }
  const problem = asProblem(error);
  if (problem) {
    const detail = problem.detail;
    if (typeof detail === "string" && detail.trim().length > 0) return detail.trim();
    if (Array.isArray(detail)) {
      const joined = detail.map(formatProblemDetail).filter(Boolean).join("; ");
      if (joined.length > 0) return joined;
    }
    if (
      typeof problem.message === "string" &&
      problem.message.trim().length > 0 &&
      !isGenericError(problem.message)
    ) {
      return problem.message.trim();
    }
    if (typeof problem.title === "string" && problem.title.trim().length > 0)
      return problem.title.trim();
    if (typeof problem.error === "string" && problem.error.trim().length > 0)
      return problem.error.trim();
  }
  return fallback;
}

function isGenericError(message: string): boolean {
  return (
    message.startsWith("Cannot read properties of") ||
    message.startsWith("Cannot read property") ||
    message === "Failed to fetch" ||
    message === "NetworkError when attempting to fetch resource."
  );
}

function formatProblemDetail(item: unknown): string {
  if (typeof item === "string") return item;
  if (item && typeof item === "object") {
    const o = item as { loc?: unknown; msg?: unknown; message?: unknown; field?: unknown };
    const msg =
      (typeof o.msg === "string" && o.msg) || (typeof o.message === "string" && o.message) || "";
    const loc = Array.isArray(o.loc)
      ? o.loc.filter((p) => p !== "body" && typeof p === "string").join(".")
      : typeof o.field === "string"
        ? o.field
        : "";
    if (loc && msg) return `${loc}: ${msg}`;
    if (msg) return msg;
    if (loc) return loc;
  }
  return "";
}

interface ProblemShape {
  detail?: unknown;
  title?: unknown;
  message?: unknown;
  error?: unknown;
}

function asProblem(error: unknown): ProblemShape | null {
  if (error && typeof error === "object") return error as ProblemShape;
  return null;
}

/** Per-field error map (FastAPI 422 `detail` array / problem `errors`) for form field highlighting. */
export function problemFields(error: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  const problem = asProblem(error instanceof ApiError ? error.body : error);
  if (!problem) return out;
  const push = (field: string, msg: string) => {
    if (field && msg && !out[field]) out[field] = msg;
  };
  const collect = (items: unknown) => {
    if (!Array.isArray(items)) return;
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const o = item as {
        loc?: unknown;
        msg?: unknown;
        message?: unknown;
        field?: unknown;
        name?: unknown;
      };
      const msg =
        (typeof o.msg === "string" && o.msg) || (typeof o.message === "string" && o.message) || "";
      const field =
        (typeof o.field === "string" && o.field) ||
        (typeof o.name === "string" && o.name) ||
        (Array.isArray(o.loc)
          ? o.loc.filter((p) => p !== "body" && typeof p === "string").join(".")
          : "");
      if (msg) push(field, msg);
    }
  };
  collect(problem.detail);
  collect((problem as { errors?: unknown }).errors);
  return out;
}

/** Error thrown for non-2xx API responses (RFC-9457 problem body attached). */
export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;
  constructor(status: number, body: unknown, fallback: string) {
    super(problemMessage(body, fallback));
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
  get code(): string | null {
    return problemCode(this.body);
  }
  get isForbidden(): boolean {
    return this.status === 403 || isForbidden(this.body);
  }
}

/** Throw `ApiError` when an openapi-fetch result is not ok. */
export function ensureOk<T>(
  result: { data?: T; error?: unknown; response: Response },
  fallback = "Request failed",
): T {
  if (!result.response.ok) {
    throw new ApiError(result.response.status, result.error ?? null, fallback);
  }
  return result.data ?? (undefined as T);
}

/** Machine-readable error code from an RFC-9457 problem body, if present. */
export function problemCode(error: unknown): string | null {
  if (error && typeof error === "object") {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string" && code.length > 0) return code;
  }
  return null;
}

/** True when an API error is an authorization denial (not "no data"). */
export function isForbidden(error: unknown): boolean {
  return problemCode(error) === "forbidden" || problemCode(error) === "sod_violation";
}
