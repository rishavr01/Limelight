
import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || (import.meta.env.DEV ? "http://localhost:5000/api" : "/api"),
  headers: {
    "Content-Type": "application/json",
  },
});

let authPortal = "erp";

export function setAuthPortal(portal) {
  authPortal = portal;
}

const tokenKey = () => (authPortal === "website" ? "limelight_website_token" : "limelight_token");

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(tokenKey());
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem(tokenKey());
      window.dispatchEvent(
        new CustomEvent("limelight:unauthorized", { detail: { portal: authPortal } })
      );
    }
    return Promise.reject(error);
  }
);

export default api;
