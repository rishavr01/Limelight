
import React, { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import api, { setAuthPortal } from "../services/api";

import { AuthContext } from "./session";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [websiteUser, setWebsiteUser] = useState(null);
  const [websiteLoading, setWebsiteLoading] = useState(true);
  const { pathname } = useLocation();

  const clearUnauthorized = (portal) => {
    if (portal === "website") {
      localStorage.removeItem("limelight_website_token");
      setWebsiteUser(null);
    } else {
      localStorage.removeItem("limelight_token");
      setUser(null);
    }
  };

  useEffect(() => {
    setAuthPortal(pathname.startsWith("/store-admin") ? "website" : "erp");
  }, [pathname]);

  useEffect(() => {
    const handleUnauthorized = (event) => {
      const portal = event.detail && event.detail.portal ? event.detail.portal : "erp";
      clearUnauthorized(portal);
    };
    window.addEventListener("limelight:unauthorized", handleUnauthorized);

    loadUser("erp");
    loadUser("website");

    return () => {
      window.removeEventListener("limelight:unauthorized", handleUnauthorized);
    };
  }, []);

  async function loadUser(portal) {
    const tokenKey = portal === "website" ? "limelight_website_token" : "limelight_token";
    const token = localStorage.getItem(tokenKey);
    if (!token) {
      if (portal === "website") { setWebsiteUser(null); setWebsiteLoading(false); }
      else { setUser(null); setLoading(false); }
      return;
    }
    setAuthPortal(portal);
    try {
      const response = await api.get("/auth/me");
      const data = response.data.user || response.data;
      if (portal === "website") setWebsiteUser(data);
      else setUser(data);
    } catch {
      localStorage.removeItem(tokenKey);
      if (portal === "website") setWebsiteUser(null);
      else setUser(null);
    } finally {
      if (portal === "website") setWebsiteLoading(false);
      else setLoading(false);
    }
  }

  const login = async (email, password, website = false) => {
    const response = await api.post("/auth/login", { email, password, website });
    const data = response.data.data || response.data;

    if (!data.token || !data.user) {
      throw new Error("Invalid login response from server");
    }

    const tokenKey = website ? "limelight_website_token" : "limelight_token";
    localStorage.setItem(tokenKey, data.token);
    setAuthPortal(website ? "website" : "erp");
    if (website) {
      setWebsiteUser(data.user);
      setWebsiteLoading(false);
    } else {
      setUser(data.user);
      setLoading(false);
    }

    return data.user;
  };

  const logout = (website = false) => {
    const tokenKey = website ? "limelight_website_token" : "limelight_token";
    localStorage.removeItem(tokenKey);
    if (website) {
      setWebsiteUser(null);
      setWebsiteLoading(false);
    } else {
      setUser(null);
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, websiteUser, websiteLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
