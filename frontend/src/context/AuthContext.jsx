
import React, { createContext, useContext, useEffect, useState } from "react";
import api from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const handleUnauthorized = () => setUser(null);
    window.addEventListener("limelight:unauthorized", handleUnauthorized);
    const token = localStorage.getItem("limelight_token");

    if (!token) {
      setLoading(false);
      return () => window.removeEventListener("limelight:unauthorized", handleUnauthorized);
    }

    api.get("/auth/me")
      .then((response) => {
        setUser(response.data.user || response.data);
      })
      .catch(() => {
        localStorage.removeItem("limelight_token");
        setUser(null);
      })
      .finally(() => setLoading(false));
    return () => window.removeEventListener("limelight:unauthorized", handleUnauthorized);
  }, []);

  const login = async (email, password) => {
    const response = await api.post("/auth/login", { email, password });
    const data = response.data.data || response.data;

    if (!data.token || !data.user) {
      throw new Error("Invalid login response from server");
    }

    localStorage.setItem("limelight_token", data.token);
    setUser(data.user);

    return data.user;
  };

  const logout = () => {
    localStorage.removeItem("limelight_token");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
