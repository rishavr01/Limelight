import axios from "axios";

const baseURL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000/api" : "/api");

const TOKEN_KEY = "limelight_token";

// ERP-only axios client. Every request carries the ERP bearer token and a 401
// clears only that ERP session.
const erpApi = axios.create({
  baseURL,
  headers: { "Content-Type": "application/json" },
});

erpApi.interceptors.request.use((config) => {
  const url = config.url || "";
  // Login/setup endpoints must not attach any bearer token.
  if (url.startsWith("/auth/login") || url.startsWith("/auth/setup-admin")) {
    return config;
  }
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

erpApi.interceptors.response.use(
  (response) => response,
  (error) => {
    const sent = error.config?.headers?.Authorization;
    const current = localStorage.getItem(TOKEN_KEY);
    if (error.response?.status === 401 && current && sent === `Bearer ${current}`) {
      // Clear only the ERP session.
      localStorage.removeItem(TOKEN_KEY);
      window.dispatchEvent(new CustomEvent("limelight:unauthorized"));
    }
    return Promise.reject(error);
  }
);

export default erpApi;
export { erpApi };