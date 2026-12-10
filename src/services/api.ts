/**
 * The single place the frontend talks to a server.
 *
 * Two modes:
 *  - API mode: VITE_API_URL is set (it defaults to the live backend). Every
 *    domain service calls the FastAPI app under /api/v1.
 *  - Local mode: VITE_API_URL is empty. Accounts, patients and records stay in
 *    localStorage and the dataset is parsed in the browser, so the app still
 *    runs with no server at all.
 *
 * Render's free tier sleeps, so a failed request is not automatically a real
 * failure. `apiRequest` separates "the server did not answer" (ApiUnavailable,
 * retry and say so) from "the server answered with an error" (ApiError, show
 * the message the API sent).
 */

export const API_URL = String(import.meta.env.VITE_API_URL ?? "https://physio-monitor-backend.onrender.com").replace(/\/+$/, "");
export const API_BASE = `${API_URL}/api/v1`;
export const API_MODE = API_URL.length > 0;

/** The server did not answer: sleeping instance, offline, or a gateway timeout. */
export class ApiUnavailableError extends Error {
  retryable = true;
  constructor(message = "The server did not answer.") {
    super(message);
    this.name = "ApiUnavailableError";
  }
}

/** The server answered with a non-2xx status. */
export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;
  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
  /** 401 means the token is gone or wrong; every other status is a normal error. */
  get unauthorized(): boolean {
    return this.status === 401;
  }
}

const TOKEN_KEY = "physio.token.v1";
let memoryToken: string | null = null;

export function getAuthToken(): string | null {
  if (memoryToken) return memoryToken;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  memoryToken = token;
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable: the in-memory token still works for this tab */
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  timeoutMs?: number;
  signal?: AbortSignal;
}

/** JSON request against the API. Throws ApiUnavailableError or ApiError. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, timeoutMs = 20000, signal } = options;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const token = getAuthToken();

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ?? controller.signal,
    });
  } catch (error) {
    // A sleeping Render instance usually refuses the connection or times out.
    throw new ApiUnavailableError(error instanceof Error && error.name === "AbortError" ? "The server took too long to answer." : "The server could not be reached.");
  } finally {
    window.clearTimeout(timer);
  }

  if (response.status === 502 || response.status === 503 || response.status === 504) {
    throw new ApiUnavailableError("The server is starting up.");
  }

  if (!response.ok) {
    let message = `Request failed (HTTP ${response.status}).`;
    let code: string | undefined;
    let details: unknown;
    try {
      const payload = (await response.json()) as { error?: { message?: string; code?: string; details?: unknown } };
      if (payload.error) {
        message = payload.error.message ?? message;
        code = payload.error.code;
        details = payload.error.details;
      }
    } catch {
      /* the body was not the documented error object */
    }
    throw new ApiError(message, response.status, code, details);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** GET /health. Resolves true when the API answers, false when it does not. */
export async function probeBackend(timeoutMs = 12000): Promise<boolean> {
  try {
    await apiRequest<{ status?: string }>("/health", { timeoutMs });
    return true;
  } catch {
    return false;
  }
}
