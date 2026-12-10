/**
 * Account and session domain.
 *
 * API mode: POST /auth/login, POST /auth/register, GET /auth/me,
 * POST /auth/change-password with a JWT kept in localStorage.
 * Local mode: accounts in localStorage with SHA-256 password digests.
 */
import type { SessionUser } from "../types";
import { API_MODE, ApiError, apiRequest, getAuthToken, setAuthToken } from "./api";
import type { ApiUser, LoginResponse } from "./types";

export interface Account {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

const ACCOUNTS_KEY = "physio.accounts.v1";
const SESSION_KEY = "physio.session.v1";

export const accountFromApi = (user: ApiUser): SessionUser & { id?: string; role?: string } => ({
  name: user.full_name,
  email: user.email,
  id: user.id,
  role: user.role,
});

/* ---------------- API mode ---------------- */

export async function loginWithApi(email: string, password: string): Promise<SessionUser & { role?: string }> {
  const result = await apiRequest<LoginResponse>("/auth/login", { method: "POST", body: { email: email.trim(), password } });
  setAuthToken(result.token);
  return accountFromApi(result.user);
}

export async function registerWithApi(input: { name: string; email: string; password: string }): Promise<SessionUser & { role?: string }> {
  const user = await apiRequest<ApiUser>("/auth/register", {
    method: "POST",
    body: { full_name: input.name.trim(), email: input.email.trim(), password: input.password },
  });
  // Registration does not return a token, so the caller signs in right after.
  return accountFromApi(user);
}

export async function fetchCurrentUser(): Promise<(SessionUser & { role?: string }) | null> {
  if (!getAuthToken()) return null;
  const user = await apiRequest<ApiUser>("/auth/me");
  return accountFromApi(user);
}

export async function changeApiPassword(currentPassword: string, newPassword: string): Promise<void> {
  await apiRequest<void>("/auth/change-password", { method: "POST", body: { current_password: currentPassword, new_password: newPassword } });
}

/* ---------------- Local mode ---------------- */

async function hashPassword(password: string): Promise<string> {
  try {
    const bytes = new TextEncoder().encode(`physio-monitor::${password}`);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return `raw:${password}`;
  }
}

export function readAccounts(): Account[] {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Account[]) : [];
  } catch {
    return [];
  }
}

function writeAccounts(accounts: Account[]): void {
  try {
    window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    /* Storage can be full or blocked; the in-memory session still works. */
  }
}

export function findAccount(email: string): Account | undefined {
  const normalized = email.trim().toLowerCase();
  return readAccounts().find((account) => account.email.toLowerCase() === normalized);
}

export function accountExists(email: string): boolean {
  return !!findAccount(email);
}

export async function createAccount(input: { name: string; email: string; password: string }): Promise<Account> {
  const account: Account = {
    id: `acc-${Date.now().toString(36)}`,
    name: input.name.trim(),
    email: input.email.trim(),
    passwordHash: await hashPassword(input.password),
    createdAt: new Date().toISOString(),
  };
  writeAccounts([...readAccounts(), account]);
  return account;
}

export async function verifyAccount(email: string, password: string): Promise<Account | undefined> {
  const account = findAccount(email);
  if (!account) return undefined;
  return account.passwordHash === (await hashPassword(password)) ? account : undefined;
}

export async function setPassword(email: string, password: string): Promise<boolean> {
  const accounts = readAccounts();
  const index = accounts.findIndex((account) => account.email.toLowerCase() === email.trim().toLowerCase());
  if (index < 0) return false;
  accounts[index] = { ...accounts[index], passwordHash: await hashPassword(password) };
  writeAccounts(accounts);
  return true;
}

/* ---------------- Session ---------------- */

export function readSession(): SessionUser | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY) ?? window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionUser;
    return parsed?.email ? parsed : null;
  } catch {
    return null;
  }
}

export function writeSession(user: SessionUser, remember: boolean): void {
  try {
    const payload = JSON.stringify(user);
    if (remember) {
      window.localStorage.setItem(SESSION_KEY, payload);
      window.sessionStorage.removeItem(SESSION_KEY);
    } else {
      window.sessionStorage.setItem(SESSION_KEY, payload);
      window.localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    /* Ignore storage failures - the in-memory session still works. */
  }
}

export function clearSession(): void {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
    window.localStorage.removeItem(SESSION_KEY);
    setAuthToken(null);
  } catch {
    /* no-op */
  }
}

export { API_MODE, ApiError };
