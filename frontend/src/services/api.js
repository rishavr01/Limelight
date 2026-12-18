
import axios from "axios";

const baseURL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000/api" : "/api");

const TOKEN_KEYS = {
  erp: "limelight_token",
  website: "limelight_website_token",
};

// Create a portal-specific axios client. Every request carries that portal's token
// and a 401 clears only that portal's token (never the other workspace's session).
function createPortalClient(portal) {
  const client = axios.create({
    baseURL,
    headers: { "Content-Type": "application/json" },
  });

  client.interceptors.request.use((config) => {
    const url = config.url || "";
    // Login/setup endpoints must not attach any bearer token.
    if (url.startsWith("/auth/login") || url.startsWith("/auth/setup-admin")) {
      return config;
    }
    const token = localStorage.getItem(TOKEN_KEYS[portal]);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  });

  client.interceptors.response.use(
    (response) => response,
    (error) => {
      const sent = error.config?.headers?.Authorization;
      const current = localStorage.getItem(TOKEN_KEYS[portal]);
      if (error.response?.status === 401 && current && sent === `Bearer ${current}`) {
        // Clear only this client's portal session, using the bound portal (not the current URL).
        localStorage.removeItem(TOKEN_KEYS[portal]);
        window.dispatchEvent(
          new CustomEvent("limelight:unauthorized", { detail: { portal } })
        );
      }
      return Promise.reject(error);
    }
  );

  return client;
}

// Explicit, immutable portal clients.
export const erpApi = createPortalClient("erp");
export const websiteApi = createPortalClient("website");

// Token-less client for authentication endpoints (login/setup). Returns tokens only.
const authApi = axios.create({
  baseURL,
  headers: { "Content-Type": "application/json" },
});

export default authApi;
