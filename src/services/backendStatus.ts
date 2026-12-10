/**
 * Render's free tier sleeps. The app must say so instead of blaming the user,
 * so every server call funnels its "did not answer" case here.
 */
import { ApiUnavailableError, probeBackend } from "./api";

export type BackendState = "unknown" | "ok" | "waking" | "down";

/**
 * Waits for the backend to answer, probing between attempts.
 * `onAttempt` receives the attempt number so the UI can count down.
 */
export async function waitForBackend(onAttempt?: (attempt: number, total: number) => void, attempts = 5, delayMs = 3500): Promise<boolean> {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    onAttempt?.(attempt, attempts);
    if (await probeBackend(20000)) return true;
    if (attempt < attempts) await new Promise((resolve) => window.setTimeout(resolve, delayMs));
  }
  return false;
}

export const isUnavailable = (error: unknown): boolean => error instanceof ApiUnavailableError;
