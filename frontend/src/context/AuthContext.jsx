import React, { useEffect, useState } from "react";
import api from "../services/api";

import { AuthContext } from "./session";

const erpTokenKey = "limelight_token";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearUnauthorized = () => {
    localStorage.removeItem(erpTokenKey);
    setUser(null);
  };

  useEffect(() => {
    const handleUnauthorized = () => clearUnauthorized();
    window.addEventListener("limelight:unauthorized", handleUnauthorized);

    void loadUser();

    return () => {
      window.removeEventListener("limelight:unauthorized", handleUnauthorized);
    };
  }, []);

  async function loadUser() {
    const token = localStorage.getItem(erpTokenKey);
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const response = await api.get("/auth/me");
      if (localStorage.getItem(erpTokenKey) !== token) return;
      setUser(response.data.user || response.data);
    } catch (error) {
      if (localStorage.getItem(erpTokenKey) !== token) return;
      if (error.response?.status === 401 || error.response?.status === 403) {
        localStorage.removeItem(erpTokenKey);
      }
      setUser(null);
    } finally {
      setLoading(false);
    }
  }

  const login = async (email, password) => {
    const response = await api.post("/auth/login", { email, password });
    const data = response.data.data || response.data;

    if (!data.token || !data.user) {
      throw new Error("Invalid login response from server");
    }

    localStorage.setItem(erpTokenKey, data.token);
    setUser(data.user);
    setLoading(false);

    return data.user;
  };

  const logout = () => {
    localStorage.removeItem(erpTokenKey);
    setUser(null);
    setLoading(false);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}