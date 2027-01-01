import { authRequest, request } from "./apiClient";

export async function loginUser(credentials) {
  const { data } = await request("/auth/login", {
    method: "POST",
    body: credentials,
  });
  return data.user;
}

export function registerUser(details) {
  return request("/auth/register", { method: "POST", body: details });
}

export function logoutUser() {
  return request("/auth/logout", { method: "POST" });
}

export async function getCurrentUser() {
  const { data } = await authRequest("/users/me");
  return data.user;
}
