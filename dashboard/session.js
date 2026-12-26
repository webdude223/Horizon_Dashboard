export const storage = "horizon-browser-session";
const legacy = "horizon-owner-session";
const api = "http://127.0.0.1:8787/api";
export function expired(key) {
  if (!key || sessionStorage.getItem(storage) !== key) return;
  sessionStorage.removeItem(storage);
  sessionStorage.removeItem(legacy);
  sessionStorage.setItem("signed-out", "1");
  history.replaceState(null, "", "/");
  location.reload();
}
export async function request(key, path, body) {
  const response = await fetch(api + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + key,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(5000),
  });
  if ([401, 403].includes(response.status)) {
    if (path !== "/login") expired(key);
    throw Error("Choose a valid owner key.");
  }
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw Error("Horizon is unavailable.");
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}
export async function login(owner) {
  const device = localStorage.getItem("horizon-device");
  const { token } = await request(owner, "/login", device ? { device } : {});
  sessionStorage.setItem(storage, token);
  sessionStorage.removeItem(legacy);
  sessionStorage.removeItem("signed-out");
  return token;
}
export async function migrate() {
  const previous = sessionStorage.getItem(legacy);
  if (!previous) return;
  try {
    await login(previous);
  } catch {
    sessionStorage.removeItem(legacy);
    sessionStorage.setItem("signed-out", "1");
  }
}
export async function logout(key) {
  const current = (await request(key, "/sessions")).find((s) => s.current);
  if (current)
    await request(key, "/sessions", { action: "logout", id: current.id });
  expired(key);
}
