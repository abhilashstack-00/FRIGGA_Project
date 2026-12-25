// Every request to the backend goes through this file.

const BASE_URL = import.meta.env.VITE_API_URL || '';
const TOKEN_KEY = 'envault-token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

class RequestError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

// AuthContext sets this, so an expired login sends the user back to the login page.
let onLoggedOut = () => {};
export function setLoggedOutHandler(handler) {
  onLoggedOut = handler;
}

async function request(path, { method = 'GET', body } = {}) {
  const token = tokenStore.get();
  let response;
  try {
    response = await fetch(`${BASE_URL}/api${path}`, {
      method,
      headers: {
        ...(body && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new RequestError(0, "Can't reach the server. Check your connection and try again.");
  }

  if (response.status === 204) return null;
  const data = await response.json().catch(() => null);
  if (response.ok && data) return data;

  if (response.status === 401 && token) onLoggedOut();
  throw new RequestError(
    response.status,
    data?.message ?? "The server didn't answer properly. Try again in a moment.",
    data?.details
  );
}

export const api = {
  register: (details) => request('/auth/register', { method: 'POST', body: details }),
  enterDemo: () => request('/demo', { method: 'POST' }),
  login: (details) => request('/auth/login', { method: 'POST', body: details }),
  me: () => request('/auth/me'),
  saveAccount: (changes) => request('/auth/me', { method: 'PATCH', body: changes }),

  board: (from, to) =>
    request(`/board?${new URLSearchParams({ from: from.toISOString(), to: to.toISOString() })}`),

  myBookings: () => request('/bookings/mine'),
  createBooking: (booking) => request('/bookings', { method: 'POST', body: booking }),
  releaseBooking: (id) => request(`/bookings/${id}/release`, { method: 'POST' }),
  extendBooking: (id) => request(`/bookings/${id}/extend`, { method: 'POST' }),

  suggestions: ({ purpose, minutes, from, to }) =>
    request(`/suggestions?${new URLSearchParams({ purpose, minutes, from: from.toISOString(), to: to.toISOString() })}`),

  usage: () => request('/reports/usage'),

  log: (before) => request(`/log?${new URLSearchParams(before && { before })}`),
  checkLog: (fingerprint) => request(`/log/check?${new URLSearchParams(fingerprint && { fingerprint })}`),

  addServer: (server) => request('/servers', { method: 'POST', body: server }),
  removeServer: (id) => request(`/servers/${id}`, { method: 'DELETE' }),
  createAccessKey: (id) => request(`/servers/${id}/access-key`, { method: 'POST' }),

  users: () => request('/users'),
  saveServerAccount: (id, serverAccount) => request(`/users/${id}`, { method: 'PATCH', body: { serverAccount } }),
  invites: () => request('/invites'),
  createInvite: (name) => request('/invites', { method: 'POST', body: { name } }),
  cancelInvite: (id) => request(`/invites/${id}`, { method: 'DELETE' }),
};
