// Imported as `apiClient` because this file ALSO exports a local `api` object
// at the bottom (`export const api = { auth: authService, ... }`). The local
// declaration shadows the import, so `api.auth.*` inside this file silently
// referred to the wrong object. Naming the import distinctly removes the trap.
import { api as apiClient } from "@/lib/api-client";
import { buildApiUrl } from "@/lib/apiBase";
import { dispatchSessionExpired } from "@/lib/sessionEvents";
import { dispatchAppError } from "@/lib/appErrorEvents";
import { ensureArray } from "@/lib/ensureArray";
import { simplifyErrorMessage } from "@/lib/errorMessages";

const ACCESS_TOKEN_SESSION_TIMEOUT_MS = 8000;
const ACCESS_TOKEN_REFRESH_TIMEOUT_MS = 12000;
const AUTH_REFRESH_BASE_BACKOFF_MS = 4000;
const AUTH_REFRESH_MAX_BACKOFF_MS = 45000;
const AUTH_TOKEN_DIAGNOSTIC_DEDUP_MS = 12000;

let authRefreshFailures = 0;
let authRefreshCooldownUntil = 0;
let lastAuthTokenDiagnosticAt = 0;
let lastAuthTokenDiagnosticKey = "";

type AccessTokenResolution =
  | { status: "ok"; token: string }
  | { status: "no_session"; reason: string }
  | { status: "transient_failure"; reason: string; statusCode: 408 | 503 };
async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  try {
    const timeoutPromise = new Promise<T>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        reject(new Error(`${label} timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutHandle) clearTimeout(timeoutHandle);
  }
}

// Read the `roles` claim straight out of the stored JWT.
//
// The custom-JWT auth embeds roles at sign-in, so there is no need for a
// network round-trip on the hot path. This is also what avoids building a URL
// with an `undefined` path segment.
function decodeTokenRoles(): string[] {
  try {
    const token = localStorage.getItem('murekefu_auth_token');
    if (!token) return [];
    const part = token.split('.')[1];
    if (!part) return [];
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = typeof atob === 'function'
      ? atob(padded)
      : Buffer.from(padded, 'base64').toString('utf8');
    const payload = JSON.parse(json);
    return Array.isArray(payload?.roles) ? payload.roles : [];
  } catch {
    return [];
  }
}

function isTransientAuthNetworkError(err: any): boolean {
  if (!err) return false;
  const name = String(err?.name || "");
  const message = String(err?.message || "").toLowerCase();
  return (
    name === "TypeError" ||
    name === "AuthRetryableFetchError" ||
    name === "NavigatorLockAcquireTimeoutError" ||
    message.includes("failed to fetch") ||
    message.includes("network request failed") ||
    message.includes("network changed") ||
    message.includes("err_network_changed") ||
    message.includes("navigator lock") ||
    message.includes("lockacquiretimeout") ||
    message.includes("timeout") ||
    message.includes("timed out")
  );
}

function isTimeoutLikeError(err: any): boolean {
  if (!err) return false;
  const name = String(err?.name || "");
  const message = String(err?.message || "").toLowerCase();
  return (
    name === "AbortError" ||
    name === "NavigatorLockAcquireTimeoutError" ||
    message.includes("timeout") ||
    message.includes("timed out") ||
    message.includes("lockacquiretimeout")
  );
}

function isSessionMissingError(err: any): boolean {
  if (!err) return false;
  const message = String(err?.message || "").toLowerCase();
  return (
    message.includes("auth session missing") ||
    message.includes("session missing") ||
    message.includes("missing refresh token") ||
    message.includes("refresh token not found") ||
    message.includes("invalid refresh token") ||
    message.includes("session not found")
  );
}

function getTransientStatusCode(err: any): 408 | 503 {
  return isTimeoutLikeError(err) ? 408 : 503;
}

function logAccessTokenDiagnostic(
  status: "no_session" | "transient_failure",
  reason: string,
) {
  const key = `${status}:${reason}`;
  const now = Date.now();
  if (
    key === lastAuthTokenDiagnosticKey &&
    now - lastAuthTokenDiagnosticAt < AUTH_TOKEN_DIAGNOSTIC_DEDUP_MS
  ) {
    return;
  }
  lastAuthTokenDiagnosticAt = now;
  lastAuthTokenDiagnosticKey = key;
  console.warn(`[auth-token] ${status} (${reason})`);
}

function canAttemptRefreshNow(): boolean {
  const online = typeof navigator === "undefined" ? true : navigator.onLine;
  if (!online) return false;
  return Date.now() >= authRefreshCooldownUntil;
}

function registerRefreshFailure() {
  authRefreshFailures += 1;
  const backoffMs = Math.min(
    AUTH_REFRESH_MAX_BACKOFF_MS,
    AUTH_REFRESH_BASE_BACKOFF_MS * Math.max(1, authRefreshFailures),
  );
  authRefreshCooldownUntil = Date.now() + backoffMs;
}

function registerRefreshSuccess() {
  authRefreshFailures = 0;
  authRefreshCooldownUntil = 0;
}

const authClient = apiClient.auth;

async function refreshSessionSafely(
  reason: string,
  timeoutMs: number = ACCESS_TOKEN_REFRESH_TIMEOUT_MS,
): Promise<AccessTokenResolution> {
  if (!canAttemptRefreshNow()) {
    logAccessTokenDiagnostic("transient_failure", `${reason}:refresh_cooldown`);
    return {
      status: "transient_failure",
      reason: "refresh_cooldown",
      statusCode: 503,
    };
  }

  try {
    const { data, error } = await withTimeout(
      authClient.refreshSession(),
      timeoutMs,
      reason,
    );
    if (error) {
      registerRefreshFailure();
      if (isSessionMissingError(error)) {
        logAccessTokenDiagnostic("no_session", `${reason}:refresh_error`);
        return { status: "no_session", reason: "refresh_error_no_session" };
      }
      logAccessTokenDiagnostic("transient_failure", `${reason}:refresh_error`);
      return {
        status: "transient_failure",
        reason: "refresh_error",
        statusCode: getTransientStatusCode(error),
      };
    }

    if (!data?.session?.access_token) {
      registerRefreshFailure();
      logAccessTokenDiagnostic("no_session", `${reason}:refresh_no_session`);
      return { status: "no_session", reason: "refresh_no_session" };
    }

    registerRefreshSuccess();
    return { status: "ok", token: data.session.access_token };
  } catch (err: any) {
    registerRefreshFailure();
    if (isSessionMissingError(err)) {
      logAccessTokenDiagnostic("no_session", `${reason}:refresh_exception`);
      return { status: "no_session", reason: "refresh_exception_no_session" };
    }
    if (isTransientAuthNetworkError(err)) {
      logAccessTokenDiagnostic("transient_failure", `${reason}:refresh_exception`);
      return {
        status: "transient_failure",
        reason: "refresh_exception",
        statusCode: getTransientStatusCode(err),
      };
    }
    logAccessTokenDiagnostic("transient_failure", `${reason}:refresh_unknown`);
    return { status: "transient_failure", reason: "refresh_unknown", statusCode: 503 };
  }
}

// NOTE: the token helpers below must use the real auth shim from
// `@/lib/api-client`. They previously called `api.auth.getSession()` on a
// LOCAL `api` object (re-declared at the bottom of this file as
// `export const api = { auth: authService, ... }`) whose `authService` has NO
// getSession/refreshSession — only syncUser/getUserRole/logAudit. So
// `api.auth.getSession()` was `undefined`, calling it threw a TypeError, and
// every request fell into the catch that logs
// `[auth-token] transient_failure (get_session_exception_transient)`.
// `authClient` is captured at the top of this module, before both token
// helpers, so they always resolve to the real shim.
async function getAccessToken(): Promise<AccessTokenResolution> {
  try {
    const { data, error } = await withTimeout(
      authClient.getSession(),
      ACCESS_TOKEN_SESSION_TIMEOUT_MS,
      "Session lookup",
    );

    if (error) {
      if (isSessionMissingError(error)) {
        logAccessTokenDiagnostic("no_session", "get_session_error_no_session");
        return { status: "no_session", reason: "get_session_error_no_session" };
      }
      if (isTransientAuthNetworkError(error)) {
        const refreshed = await refreshSessionSafely(
          "Session refresh after getSession error",
        );
        if (refreshed.status === "ok") return refreshed;
        logAccessTokenDiagnostic("transient_failure", "get_session_transient_error");
        return {
          status: "transient_failure",
          reason: "get_session_transient_error",
          statusCode: getTransientStatusCode(error),
        };
      }
      logAccessTokenDiagnostic("transient_failure", "get_session_error_unknown");
      return {
        status: "transient_failure",
        reason: "get_session_error_unknown",
        statusCode: 503,
      };
    }

    if (!data?.session) {
      const refreshed = await refreshSessionSafely("Session refresh");
      if (refreshed.status === "ok") return refreshed;
      if (refreshed.status === "transient_failure") {
        logAccessTokenDiagnostic("transient_failure", "session_missing_refresh_failed");
        return refreshed;
      }
      logAccessTokenDiagnostic("no_session", "no_active_session");
      return { status: "no_session", reason: "no_active_session" };
    }

    const session = data.session;
    const now = Math.floor(Date.now() / 1000);
    const expiresAt = session.expires_at || 0;

    // Refresh shortly before expiry to avoid edge-case 401s on slow requests.
    if (expiresAt - now <= 30) {
      try {
        const refreshed = await refreshSessionSafely(
          "Proactive session refresh",
        );
        if (refreshed.status === "ok") return refreshed;
      } catch {
        // Ignore refresh failures and return existing token as best effort.
      }
    }

    return { status: "ok", token: session.access_token };
  } catch (err: any) {
    if (isSessionMissingError(err)) {
      logAccessTokenDiagnostic("no_session", "get_session_exception_no_session");
      return { status: "no_session", reason: "get_session_exception_no_session" };
    }
    if (isTransientAuthNetworkError(err)) {
      logAccessTokenDiagnostic("transient_failure", "get_session_exception_transient");
      return {
        status: "transient_failure",
        reason: "get_session_exception_transient",
        statusCode: getTransientStatusCode(err),
      };
    }
    logAccessTokenDiagnostic("transient_failure", "get_session_exception_unknown");
    return {
      status: "transient_failure",
      reason: "get_session_exception_unknown",
      statusCode: 503,
    };
  }
}

function isRetriableNetworkError(err: any): boolean {
  if (!err) return false;
  const name = String(err?.name || "");
  const message = String(err?.message || "").toLowerCase();
  if (name === "AbortError") return true;
  return (
    message.includes("failed to fetch") ||
    message.includes("networkerror") ||
    message.includes("network request failed") ||
    message.includes("network changed") ||
    message.includes("err_network_changed") ||
    message.includes("load failed") ||
    message.includes("timed out") ||
    message.includes("timeout")
  );
}

function shouldRetryRequest(method: string): boolean {
  const m = String(method || "GET").toUpperCase();
  return m === "GET" || m === "HEAD" || m === "OPTIONS";
}

async function readResponsePayload(
  response: Response,
): Promise<{ text: string; json: any | null }> {
  try {
    const text = await response.text();
    if (!text) return { text: "", json: null };

    try {
      return { text, json: JSON.parse(text) };
    } catch {
      return { text, json: null };
    }
  } catch {
    return { text: "", json: null };
  }
}

export async function apiRequest<T>(
  endpoint: string,
  options: RequestInit & { timeoutMs?: number; requiresAuth?: boolean } = {},
): Promise<T> {
  const { timeoutMs = 20000, requiresAuth = false, ...requestOptions } = options;
  const tokenResult = await getAccessToken();
  const token = tokenResult.status === "ok" ? tokenResult.token : null;

  if (requiresAuth && tokenResult.status !== "ok") {
    if (tokenResult.status === "no_session") {
      dispatchSessionExpired({
        endpoint,
        status: 401,
        message: "No bearer token provided",
      });
      const err = new Error("Your session has expired. Please log in again.");
      (err as any).status = 401;
      (err as any).reason = tokenResult.reason;
      throw err;
    }

    const statusCode = tokenResult.statusCode || 503;
    const transientMessage =
      statusCode === 408
        ? "Authentication timed out. Please check your connection and try again."
        : "Authentication is temporarily unavailable. Please retry in a moment.";
    dispatchAppError({
      title: "Connection issue",
      message: transientMessage,
      status: statusCode,
      actions: ["refresh", "ok"],
    });
    const err = new Error(transientMessage);
    (err as any).status = statusCode;
    (err as any).reason = tokenResult.reason;
    throw err;
  }

  const baseHeaders: HeadersInit = {
    "Content-Type": "application/json",
    ...(requestOptions.headers || {}),
  };

  const url = buildApiUrl(endpoint);
  const externalSignal = requestOptions.signal;

  const executeFetch = async (bearerToken: string | null): Promise<Response> => {
    const headers: HeadersInit = {
      ...baseHeaders,
    };
    if (bearerToken) headers["Authorization"] = `Bearer ${bearerToken}`;

    const controller = new AbortController();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener("abort", () => controller.abort(), {
          once: true,
        });
      }
    }

    const timeout = setTimeout(() => {
      controller.abort();
    }, timeoutMs);

    try {
      return await fetch(url, {
        ...requestOptions,
        headers,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
  };

  const method = String(requestOptions.method || "GET").toUpperCase();
  const maxAttempts = shouldRetryRequest(method) ? 2 : 1;
  let response: Response | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      response = await executeFetch(token);
      break;
    } catch (err: any) {
      const isLastAttempt = attempt >= maxAttempts;
      const retriable = isRetriableNetworkError(err);

      if (!isLastAttempt && retriable) {
        const backoffMs = 350 * attempt;
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
        continue;
      }

      if (err?.name === "AbortError") {
        const timeoutError = new Error(
          "Request timed out. Please check your connection and try again.",
        );
        (timeoutError as any).status = 408;
        throw timeoutError;
      }

      if (retriable) {
        const networkError = new Error(
          "Network changed or unavailable. Please reconnect and try again.",
        );
        (networkError as any).status = 503;
        throw networkError;
      }

      throw err;
    }
  }

  if (!response) {
    throw new Error("Request failed before receiving a response");
  }

  // If the access token is stale, refresh and retry once automatically.
  if (response.status === 401 && token) {
    try {
      const refreshed = await refreshSessionSafely(
        "401 response session refresh",
        10000,
      );

      if (refreshed.status === "ok" && refreshed.token !== token) {
        response = await executeFetch(refreshed.token);
      }
    } catch {
      // Keep original 401 response path.
    }
  }

  if (!response.ok) {
    const payload = await readResponsePayload(response);
    const errorBody: any =
      payload.json ?? { message: payload.text || response.statusText };

    const rawMessage =
      errorBody?.message ||
      errorBody?.error ||
      errorBody?.details ||
      "API request failed";

    const authMessage = String(rawMessage || "").toLowerCase();
    const looksLikeExpiredSession =
      authMessage.includes("expired") ||
      authMessage.includes("invalid token") ||
      authMessage.includes("invalid or expired token") ||
      authMessage.includes("jwt") ||
      authMessage.includes("no bearer token");

    // Only emit global session-expired when we had a token and server indicates
    // the token/session is actually invalid. This avoids false logouts caused by
    // transient token lookup/network issues.
    if (response.status === 401 && token && looksLikeExpiredSession) {
      dispatchSessionExpired({
        endpoint,
        status: 401,
        message: rawMessage,
      });
    }

    const safeMessage = simplifyErrorMessage(rawMessage, response.status);
    const isSupportTicketAction =
      endpoint.startsWith("/support/admin/tickets/") && method !== "GET";

    if (isSupportTicketAction) {
      dispatchAppError({
        title: response.status === 404
          ? "Support ticket action unavailable"
          : "Support ticket action failed",
        message: safeMessage || "The support ticket action could not be completed.",
        rawMessage,
        status: response.status,
        source: `${method} ${endpoint.replace(/^\/support\/admin\/tickets\/[^/]+/, "/support/admin/tickets/:id")}`,
        reportable: true,
        actions: ["ok", "report"],
      });
    } else if ((response.status >= 500) || response.status === 503 || response.status === 408) {
      dispatchAppError({
        title: response.status >= 500 ? "Server error" : "Connection issue",
        message: safeMessage || "A request failed.",
        rawMessage,
        status: response.status,
        source: `${method} ${endpoint}`,
        reportable: true,
        actions: response.status >= 500 ? ["refresh", "exit", "ok", "report"] : ["refresh", "ok", "report"],
      });
    }

    const err = new Error(safeMessage);
    (err as any).status = response.status;
    (err as any).body = errorBody;
    (err as any).rawMessage = rawMessage;
    throw err;
  }

  const payload = await readResponsePayload(response);
  if (payload.json !== null) {
    return payload.json as T;
  }
  if (payload.text) {
    return payload.text as unknown as T;
  }
  return undefined as unknown as T;
}

export const authService = {
  async syncUser(authUser: {
    id: string;
    email?: string | null;
    user_metadata?: Record<string, any>;
  }) {
    const ensured = await apiRequest<any>("/users/ensure", {
      method: "POST",
      body: JSON.stringify({
        auth_uid: authUser.id,
        email: authUser.email ?? null,
        display_name: authUser.user_metadata?.name || null,
        avatar_url: authUser.user_metadata?.picture || null,
      }),
    });

    // Roles are already embedded in the JWT. Interpolating `authUser.id`
    // directly produced the literal URL `/api/user/roles/undefined` (404)
    // whenever the caller had no Supabase-style auth uid, which is always the
    // case with the custom-JWT auth. Prefer the token's own roles and only
    // fall back to the endpoint when a real id is available.
    const tokenRoles = decodeTokenRoles();
    const roles = tokenRoles.length
      ? tokenRoles
      : authUser?.id
        ? await apiRequest<string[]>(`/user/roles/${authUser.id}`, {
            method: "GET",
          }).catch(() => [])
        : [];

    return {
      ...ensured,
      roles: roles || [],
    };
  },

  async getUserRole(authUid: string): Promise<string | null> {
    if (!authUid) return null;
    const roles = await apiRequest<string[]>(`/user/roles/${authUid}`, {
      method: "GET",
    }).catch(() => []);
    return roles.length > 0 ? roles[0] : null;
  },
  async logAudit(userId: string, action: string, payload: any) {
    try {
      await apiRequest<any>("/admin/audit-log", {
        method: "POST",
        body: JSON.stringify({ user_id: userId, action, payload }),
        requiresAuth: true,
        timeoutMs: 10000,
      });
    } catch (error) {
      console.error("Error logging audit:", error);
    }
  },
};

export const compositionService = {
  async getAll(filters?: {
    category?: string;
    search?: string;
    sortBy?: string;
  }) {
    const params = new URLSearchParams();
    if (filters?.category) params.set("category", String(filters.category));
    if (filters?.search) params.set("search", String(filters.search));

    const endpoint = `/compositions${params.toString() ? `?${params.toString()}` : ""}`;
    const payload = await apiRequest<any>(endpoint, {
      method: "GET",
      timeoutMs: 45000,
    });
    return ensureArray<any>(payload, ["compositions"]);
  },

  async getById(id: string) {
    return await apiRequest(`/compositions/${id}`, { method: "GET" });
  },

  async convertPriceToUsd(payload: {
    priceInput?: string;
    amount?: number;
    currencyHint?: string;
  }) {
    return await apiRequest<{
      success: boolean;
      detectedBy: "ai" | "heuristic";
      aiConfidence?: number | null;
      originalAmount: number;
      originalCurrency: string;
      rateToUsd: number;
      usdAmount: number;
      usdCurrency: "USD";
      convertedAt: string;
    }>("/compositions/price-to-usd", {
      method: "POST",
      body: JSON.stringify(payload),
      requiresAuth: true,
      timeoutMs: 30000,
    });
  },

  async create(compositionData: {
    title: string;
    description: string;
    category_id?: number;
    price: number;
    price_currency?: string;
    pdf_url: string;
    midi_url?: string;
    thumbnail_url?: string;
    original_link?: string;
    duration?: string;
    accompaniment?: string | string[];
    voice_parts?: string[];
    composer_id: string;
  }) {
    return await apiRequest(`/compositions`, {
      method: "POST",
      body: JSON.stringify(compositionData),
    });
  },

  async update(
    id: string,
    updates: Partial<{
      title: string;
      description: string;
      category_id: number;
      price: number;
      price_currency: string;
      is_published: boolean;
      difficulty: string | null;
      duration: string | null;
      language: string | null;
      accompaniment: string | string[] | null;
      voice_parts: string[] | null;
      pdf_url: string | null;
      midi_url: string | null;
      thumbnail_url: string | null;
      original_link: string | null;
    }>,
  ) {
    return await apiRequest(`/compositions/${id}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    });
  },

  async delete(id: string) {
    await apiRequest(`/compositions/${id}?hard=true`, {
      method: "DELETE",
    });
  },

  async getByComposer(composerId: string) {
    return await apiRequest(`/compositions/composer/${composerId}`, {
      method: "GET",
    });
  },
};

export const arrangementService = {
  async getAll() {
    const payload = await apiRequest<any>("/arrangements", {
      method: "GET",
      timeoutMs: 45000,
    });
    return ensureArray<any>(payload, ["arrangements"]);
  },

  async getById(id: string) {
    return await apiRequest(`/arrangements/${id}`, { method: "GET" });
  },

  async getByArranger(arrangerId: string) {
    return await apiRequest(`/arrangements/arranger/${arrangerId}`, {
      method: "GET",
    });
  },

  async create(arrangementData: {
    title: string;
    description: string;
    category_id?: number;
    price: number;
    file_url?: string;
    thumbnail_url?: string;
    is_published?: boolean;
  }) {
    return await apiRequest("/arrangements", {
      method: "POST",
      body: JSON.stringify(arrangementData),
    });
  },

  async update(
    id: string,
    updates: Partial<{
      title: string;
      description: string;
      category_id: number;
      price: number;
      file_url: string;
      thumbnail_url: string;
      is_published: boolean;
    }>,
  ) {
    return await apiRequest(`/arrangements/${id}`, {
      method: "PUT",
      body: JSON.stringify(updates),
    });
  },

  async delete(id: string) {
    await apiRequest(`/arrangements/${id}`, { method: "DELETE" });
  },
};

export const purchaseService = {
  async create(purchaseData: {
    buyer_id: string;
    composition_id: string;
    price_paid: number;
    payment_ref: string;
  }) {
    return await apiRequest(`/purchases`, {
      method: "POST",
      body: JSON.stringify({
        composition_id: purchaseData.composition_id,
        price_paid: purchaseData.price_paid,
        payment_ref: purchaseData.payment_ref,
      }),
      requiresAuth: true,
    });
  },

  async getByBuyer(_buyerId?: string) {
    const payload = await apiRequest<any>(`/purchases`, {
      method: "GET",
      requiresAuth: true,
    });
    return ensureArray<any>(payload, ["purchases"]);
  },

  async getDownloadLink(purchaseId: string) {
    return await apiRequest<{
      purchaseId: string;
      compositionId: string;
      fileName: string;
      downloadUrl: string;
    }>(`/purchases/${purchaseId}/download`, {
      method: "GET",
      requiresAuth: true,
      timeoutMs: 25000,
    });
  },

  async discard(purchaseId: string) {
    await apiRequest(`/purchases/${purchaseId}`, {
      method: "DELETE",
      requiresAuth: true,
    });
  },
};

export const checkoutService = {
  async submitManualPayment(payload: {
    mpesaCode: string;
    items: Array<{ composition_id: string }>;
  }) {
    return await apiRequest<{
      success: boolean;
      checkoutBatchId: string;
      totalAmount: number;
      mpesa?: {
        businessNumber?: string;
        accountNo?: string;
        businessName?: string;
        paymentUrl?: string;
      };
      submitted: Array<{
        id: string;
        composition_id: string;
        amount: number;
        status: string;
      }>;
      skipped?: {
        alreadyPurchased?: string[];
        alreadyPending?: string[];
      };
    }>(`/checkout/submit`, {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 25000,
      requiresAuth: true,
    });
  },

  async getMyCheckoutStatus() {
    return await apiRequest<any[]>(`/checkout/status`, {
      method: "GET",
      requiresAuth: true,
    });
  },
};

export const payheroService = {
  async initiatePayment(payload: {
    phone: string;
    items: Array<{ composition_id: string }>;
  }) {
    return await apiRequest<{
      success: boolean;
      payheroReference?: string;
      checkoutBatchId?: string;
      totalAmount: number;
      currency: string;
      phone: string;
      submitted: Array<{
        id: string;
        composition_id: string;
        amount: number;
        status: string;
      }>;
      skipped?: {
        alreadyPurchased?: string[];
        alreadyPending?: string[];
      };
    }>(`/payhero/initiate`, {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 30000,
      requiresAuth: true,
    });
  },

  async checkStatus(reference: string) {
    return await apiRequest<any>(`/payhero/status?reference=${encodeURIComponent(reference)}`, {
      method: "GET",
      requiresAuth: true,
    });
  },
};

export const fypService = {
  async getRecommendations(_buyerId: string, limit: number = 20) {
    return await apiRequest(`/purchases/recommendations?limit=${limit}`, {
      method: "GET",
      requiresAuth: true,
    });
  },

  async updatePreferences(_buyerId: string, categoryId: number, weight: number) {
    await apiRequest(`/purchases/preferences`, {
      method: "PUT",
      body: JSON.stringify({
        category_id: categoryId,
        weight,
      }),
      requiresAuth: true,
    });
  },
};

export const categoryService = {
  async getAll() {
    return await apiRequest(`/categories`, { method: "GET" });
  },

  async create(name: string, description?: string) {
    return await apiRequest(`/categories`, {
      method: "POST",
      body: JSON.stringify({ name, description }),
    });
  },
};

export const enrollmentService = {
  async submit(payload: {
    full_name: string;
    email: string;
    music_class: string;
    skill_level: string;
    notes?: string;
  }) {
    return await apiRequest<{
      success: boolean;
      message: string;
      enrollment: any;
    }>(`/enrollments`, {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 30000,
      requiresAuth: true,
    });
  },

  async getMine(limit: number = 100) {
    return await apiRequest<any[]>(`/enrollments/my?limit=${limit}`, {
      method: "GET",
      timeoutMs: 30000,
      requiresAuth: true,
    });
  },
};

export const registrationService = {
  async getRegulations() {
    return await apiRequest<{
      enrollmentFee: number;
      composerRequestFee: number;
      bankName: string;
      bankAccountNumber: string;
      accountName: string;
      controllingAdminIdentifier?: string;
      updatedAt?: string | null;
    }>(`/registration/regulations`, {
      method: "GET",
      timeoutMs: 20000,
    });
  },

  async getMyPayments(type?: "enrollment" | "composer_request") {
    const params = new URLSearchParams();
    if (type) params.set("type", type);
    return await apiRequest<any[]>(
      `/registration/payments/my${params.toString() ? `?${params.toString()}` : ""}`,
      {
        method: "GET",
        timeoutMs: 20000,
      },
    );
  },

  async submitPayment(payload: {
    registrationType: "enrollment" | "composer_request";
    paymentRef: string;
  }) {
    return await apiRequest<{
      success: boolean;
      message: string;
      submission: any;
      regulations?: any;
    }>(`/registration/payments/submit`, {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 25000,
      requiresAuth: true,
    });
  },
};

export const requestRoleService = {
  async getInviteStatus(requestedRole: "composer" | "admin" = "composer") {
    const params = new URLSearchParams();
    params.set("requestedRole", requestedRole);
    return await apiRequest<{
      available: boolean;
      requestedRole: "composer" | "admin";
      canAccept?: boolean;
      accepted?: boolean;
      invite?: {
        id: string;
        email: string;
        used: boolean;
        usedBy: string | null;
        usedAt: string | null;
        createdAt: string | null;
      };
    }>(`/request-role/invite-status?${params.toString()}`, {
      method: "GET",
      timeoutMs: 20000,
      requiresAuth: true,
    });
  },

  async acceptInvite(requestedRole: "composer" | "admin" = "composer") {
    return await apiRequest<{
      success: boolean;
      message: string;
      requestedRole: "composer" | "admin";
      roles: string[];
      invite: {
        id: string;
        email: string;
        used: boolean;
        usedBy: string | null;
        usedAt: string | null;
        createdAt: string | null;
      } | null;
    }>(`/request-role/accept-invite`, {
      method: "POST",
      body: JSON.stringify({ requestedRole }),
      timeoutMs: 20000,
      requiresAuth: true,
    });
  },
};

export const mediaService = {
  async getLandingImages(options?: {
    query?: string;
    perPage?: number;
    mode?: "instruments" | "mixed";
    queries?: string[];
  }) {
    const query = options?.query || "choir music performance";
    const perPage = options?.perPage ?? 12;
    const mode = options?.mode || "instruments";
    const params = new URLSearchParams();
    params.set("query", query);
    params.set("perPage", String(perPage));
    params.set("mode", mode);
    if (Array.isArray(options?.queries) && options.queries.length > 0) {
      params.set("queries", options.queries.join(","));
    }
    return await apiRequest<{
      source: string;
      mode?: string;
      items: Array<{
        id: number;
        photographer: string;
        width?: number;
        height?: number;
        alt?: string;
        src: {
          large2x?: string | null;
          large?: string | null;
          landscape?: string | null;
          medium?: string | null;
        };
        url?: string | null;
      }>;
    }>(`/media/landing-images?${params.toString()}`, { method: "GET" });
  },

  async getCompositionBackground(options: {
    title: string;
    description?: string;
    language?: string;
    accompaniment?: string;
    voiceParts?: string[];
    perPage?: number;
  }) {
    const params = new URLSearchParams();
    params.set("title", options.title);
    if (options.description) params.set("description", options.description);
    if (options.language) params.set("language", options.language);
    if (options.accompaniment)
      params.set("accompaniment", options.accompaniment);
    if (Array.isArray(options.voiceParts) && options.voiceParts.length > 0) {
      params.set("voiceParts", options.voiceParts.join(","));
    }
    params.set("perPage", String(options.perPage ?? 10));

    return await apiRequest<{
      source: string;
      shortDescription?: string;
      queries?: string[];
      warning?: string;
      errors?: string[];
      items: Array<{
        id: number;
        photographer: string;
        width?: number;
        height?: number;
        alt?: string;
        src: {
          original?: string | null;
          large2x?: string | null;
          large?: string | null;
          landscape?: string | null;
          medium?: string | null;
          portrait?: string | null;
          small?: string | null;
        };
        url?: string | null;
      }>;
    }>(`/media/composition-background?${params.toString()}`, { method: "GET" });
  },
};

export const reportService = {
  async create(reportData: {
    reported_by: string;
    composition_id: string;
    reason: string;
    details?: string;
  }) {
    return await apiRequest<any>("/admin/reports", {
      method: "POST",
      body: JSON.stringify(reportData),
      requiresAuth: true,
      timeoutMs: 15000,
    });
  },

  async getAll(status?: string) {
    const params = status ? `?status=${encodeURIComponent(status)}` : "";
    return await apiRequest<any[]>(`/admin/reports${params}`, {
      method: "GET",
      requiresAuth: true,
      timeoutMs: 15000,
    });
  },

  async resolve(
    reportId: string,
    adminNotes: string,
    deleteComposition: boolean = false,
  ) {
    return await apiRequest<any>(`/admin/reports/${reportId}`, {
      method: "PATCH",
      body: JSON.stringify({ admin_notes: adminNotes, resolve_composition: deleteComposition }),
      requiresAuth: true,
      timeoutMs: 15000,
    });
  },
};

export const storageService = {
  async uploadCommunityAttachment(
    file: File,
    _userId: string,
    options?: { timeoutMs?: number },
  ): Promise<{
    url: string;
    path: string | null;
    bucket: "community";
    mimeType: string | null;
  }> {
    const tokenResult = await getAccessToken();
    if (tokenResult.status !== "ok") {
      if (tokenResult.status === "no_session") {
        const err = new Error("Your session has expired. Please log in again.");
        (err as any).status = 401;
        throw err;
      }
      const err = new Error(
        tokenResult.statusCode === 408
          ? "Authentication timed out. Please check your connection and try again."
          : "Authentication is temporarily unavailable. Please retry in a moment.",
      );
      (err as any).status = tokenResult.statusCode || 503;
      throw err;
    }

    if (!file) {
      throw new Error("No file selected for upload");
    }

    if (file.size > 30 * 1024 * 1024) {
      throw new Error("Community attachment is too large. Please keep it under 30MB.");
    }

    const mime = String(file.type || "").toLowerCase();
    const name = String(file.name || "").toLowerCase();
    const documentExtensions = [
      ".pdf",
      ".doc",
      ".docx",
      ".txt",
      ".rtf",
      ".csv",
      ".xls",
      ".xlsx",
      ".ppt",
      ".pptx",
    ];
    const isDocumentMime =
      mime === "application/pdf" ||
      mime === "text/plain" ||
      mime === "text/csv" ||
      mime === "application/rtf" ||
      mime === "application/msword" ||
      mime ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      mime === "application/vnd.ms-excel" ||
      mime ===
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
      mime === "application/vnd.ms-powerpoint" ||
      mime ===
        "application/vnd.openxmlformats-officedocument.presentationml.presentation";
    const isDocumentExtension = documentExtensions.some((ext) => name.endsWith(ext));
    const isSupportedAttachment =
      mime.startsWith("image/") ||
      mime.startsWith("video/") ||
      mime.startsWith("audio/") ||
      isDocumentMime ||
      isDocumentExtension;

    if (!isSupportedAttachment) {
      throw new Error(
        "Use an image, video, audio file, or a document such as PDF, Word, Excel, PowerPoint, or text.",
      );
    }

    const formData = new FormData();
    formData.append("file", file);

    const url = buildApiUrl("/upload/community");
    const timeoutMs = Math.max(5000, options?.timeoutMs ?? 45000);
    const controller = new AbortController();
    const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenResult.token}`,
        },
        body: formData,
        signal: controller.signal,
      });
    } catch (error: any) {
      if (error?.name === "AbortError") {
        throw new Error("Upload timed out. Please check your network and try again.");
      }
      throw new Error(
        error?.message || "Upload failed due to a network error. Please try again.",
      );
    } finally {
      clearTimeout(timeoutHandle);
    }

    if (!response.ok) {
      let errorMessage = `Upload failed with status ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.message || errorMessage;
      } catch {
        // ignore parsing failures
      }
      throw new Error(errorMessage);
    }

    const result: any = await response.json();
    if (!result.success || !result.url) {
      throw new Error("Server upload returned no URL");
    }

    return {
      url: result.url,
      path: result.path || null,
      bucket: "community",
      mimeType: result.mimeType || mime || null,
    };
  },

  async uploadFile(
    bucket: "compositions" | "thumbnails" | "avatars",
    file: File,
    _userId: string,
    options?: { timeoutMs?: number },
  ): Promise<string> {
    const tokenResult = await getAccessToken();
    if (tokenResult.status !== "ok") {
      if (tokenResult.status === "no_session") {
        const err = new Error("Your session has expired. Please log in again.");
        (err as any).status = 401;
        throw err;
      }
      const err = new Error(
        tokenResult.statusCode === 408
          ? "Authentication timed out. Please check your connection and try again."
          : "Authentication is temporarily unavailable. Please retry in a moment.",
      );
      (err as any).status = tokenResult.statusCode || 503;
      throw err;
    }
    const token = tokenResult.token;

    if (!file) {
      throw new Error("No file selected for upload");
    }

    if (bucket === "avatars" && file.size > 8 * 1024 * 1024) {
      throw new Error("Avatar file is too large. Please use an image under 8MB.");
    }

    if (
      (bucket === "avatars" || bucket === "thumbnails") &&
      !String(file.type || "").startsWith("image/")
    ) {
      throw new Error("Only image files are allowed for avatar and thumbnail uploads.");
    }

    if (
      bucket === "compositions" &&
      (() => {
        const mime = String(file.type || "").toLowerCase();
        const name = String(file.name || "").toLowerCase();
        const hasMidiExtension = name.endsWith(".mid") || name.endsWith(".midi");
        const hasPdfExtension = name.endsWith(".pdf");
        if (
          [
            "application/pdf",
            "audio/midi",
            "audio/x-midi",
            "audio/mid",
            "application/x-midi",
          ].includes(mime)
        ) {
          return false;
        }
        if (mime === "application/octet-stream") {
          return !(hasMidiExtension || hasPdfExtension);
        }
        return !(hasMidiExtension || hasPdfExtension);
      })()
    ) {
      throw new Error(
        "Only PDF or MIDI files are allowed for composition uploads.",
      );
    }

    const formData = new FormData();
    formData.append("file", file);

    const url = buildApiUrl(`/upload/${bucket}`);
    const timeoutMs = Math.max(5000, options?.timeoutMs ?? 30000);
    const controller = new AbortController();
    const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

    let response: Response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
        signal: controller.signal,
      });
    } catch (error: any) {
      if (error?.name === "AbortError") {
        throw new Error("Upload timed out. Please check your network and try again.");
      }
      throw new Error(
        error?.message || "Upload failed due to a network error. Please try again.",
      );
    } finally {
      clearTimeout(timeoutHandle);
    }

    if (!response.ok) {
      let errorMessage = `Upload failed with status ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.message || errorMessage;
      } catch {
        // ignore parsing failures
      }
      throw new Error(errorMessage);
    }

    const result: any = await response.json();
    if (!result.success || !result.url) {
      throw new Error("Server upload returned no URL");
    }

    return result.url;
  },

  async deleteFile(bucket: string, path: string) {
    await apiRequest<any>(`/upload/${bucket}`, {
      method: "DELETE",
      body: JSON.stringify({ path }),
      requiresAuth: true,
      timeoutMs: 10000,
    });
  },
};

export const analyticsService = {
  async getComposerStats(composerId: string) {
    const payload = await apiRequest<any>(`/compositions/composer/${composerId}`, {
      method: "GET",
      requiresAuth: true,
      timeoutMs: 15000,
    });
    const compositions = Array.isArray(payload) ? payload : [];
    const totalCompositions = compositions.length;
    const totalViews = compositions.reduce(
      (sum, c) => sum + (c.views || 0),
      0,
    );
    const totalPurchases = compositions.reduce(
      (sum, c) => sum + (c.purchases || 0),
      0,
    );
    const totalRevenue = compositions.reduce(
      (sum, c) => sum + (c.purchases || 0) * c.price,
      0,
    );
    return {
      totalCompositions,
      totalViews,
      totalPurchases,
      totalRevenue,
      compositions,
    };
  },

  async getAdminStats() {
    try {
      const [
        usersRes,
        compositionsRes,
        purchasesRes,
        reportsRes,
      ] = await Promise.all([
        apiRequest<any[]>("/admin/users", { method: "GET", requiresAuth: true, timeoutMs: 15000 }),
        apiRequest<any[]>("/admin/compositions", { method: "GET", requiresAuth: true, timeoutMs: 15000 }),
        apiRequest<any[]>("/admin/transactions", { method: "GET", requiresAuth: true, timeoutMs: 15000 }),
        apiRequest<any[]>("/admin/reports?status=pending", { method: "GET", requiresAuth: true, timeoutMs: 15000 }),
      ]);
      return {
        totalUsers: Array.isArray(usersRes) ? usersRes.length : 0,
        totalCompositions: Array.isArray(compositionsRes) ? compositionsRes.filter((c: any) => !c.deleted).length : 0,
        totalPurchases: Array.isArray(purchasesRes) ? purchasesRes.length : 0,
        pendingReports: Array.isArray(reportsRes) ? reportsRes.length : 0,
      };
    } catch (error) {
      console.error("Error fetching admin stats:", error);
      return { totalUsers: 0, totalCompositions: 0, totalPurchases: 0, pendingReports: 0 };
    }
  },
};

export { getAccessToken };

export const api = {
  auth: authService,
  compositions: compositionService,
  arrangements: arrangementService,
  purchases: purchaseService,
  checkout: checkoutService,
  payhero: payheroService,
  fyp: fypService,
  categories: categoryService,
  enrollments: enrollmentService,
  registration: registrationService,
  media: mediaService,
  reports: reportService,
  storage: storageService,
  analytics: analyticsService,
};

export default api;
