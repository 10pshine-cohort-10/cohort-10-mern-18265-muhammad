const API_BASE_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function request(path, { method = "GET", body } = {}) {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}/api${path}`, {
      method,
      credentials: "include",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Unable to reach the server. Check your connection.");
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok || payload?.success !== true) {
    const fallback =
      response.status >= 500
        ? "The server is unavailable. Please try again shortly."
        : "Something went wrong. Please try again.";
    throw new ApiError(payload?.message || fallback, response.status);
  }

  return payload;
}

let refreshPromise = null;

// The backend rotates refresh tokens, so parallel callers must share one refresh.
function refreshSession() {
  refreshPromise ??= request("/auth/refresh", { method: "POST" }).finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

// For protected routes: refreshes an expired access token once, then retries.
export async function authRequest(path, options) {
  try {
    return await request(path, options);
  } catch (error) {
    if (error.status !== 401) throw error;
    await refreshSession();
    return request(path, options);
  }
}
