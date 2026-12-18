
import React, { useEffect, useState } from "react";
import api, { erpApi, websiteApi } from "../services/api";

import { AuthContext } from "./session";

const erpTokenKey = "limelight_token";
const websiteTokenKey = "limelight_website_token";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [websiteUser, setWebsiteUser] = useState(null);
  const [websiteLoading, setWebsiteLoading] = useState(true);

  const clearUnauthorized = (portal) => {
    if (portal === "website") {
      localStorage.removeItem(websiteTokenKey);
      setWebsiteUser(null);
    } else {
      localStorage.removeItem(erpTokenKey);
      setUser(null);
    }
  };

  useEffect(() => {
    const handleUnauthorized = (event) => {
      const portal = event.detail && event.detail.portal ? event.detail.portal : "erp";
      clearUnauthorized(portal);
    };
    window.addEventListener("limelight:unauthorized", handleUnauthorized);

    void loadUser("erp");
    void loadUser("website");

    return () => {
      window.removeEventListener("limelight:unauthorized", handleUnauthorized);
    };
  }, []);

  async function loadUser(portal) {
    const tokenKey = portal === "website" ? websiteTokenKey : erpTokenKey;
    const token = localStorage.getItem(tokenKey);
    if (!token) {
      if (portal === "website") { setWebsiteUser(null); setWebsiteLoading(false); }
      else { setUser(null); setLoading(false); }
      return;
    }
    const client = portal === "website" ? websiteApi : erpApi;
    try {
      const response = await client.get("/auth/me");
      if (localStorage.getItem(tokenKey) !== token) return;
      const data = response.data.user || response.data;
      if (portal === "website") setWebsiteUser(data);
      else setUser(data);
    } catch (error) {
      if (localStorage.getItem(tokenKey) !== token) return;
      if (error.response?.status === 403) localStorage.removeItem(tokenKey);
      if (portal === "website") setWebsiteUser(null);
      else setUser(null);
    } finally {
      if (portal === "website") setWebsiteLoading(false);
      else setLoading(false);
    }
  }

  const login = async (email, password, website = false, challenge = "", preference = "") => {
    const response = challenge
      ? await api.post("/auth/select-workspace", { challenge, workspace: website ? "website" : "erp" })
      : await api.post("/auth/login", { email, password, workspace: preference });
    const data = response.data.data || response.data;

    if (data.selectionRequired) return data;

    if (!data.token || !data.user) {
      throw new Error("Invalid login response from server");
    }

    const selectedWebsite = data.portal ? data.portal === "website" : website;
    const tokenKey = selectedWebsite ? websiteTokenKey : erpTokenKey;
    localStorage.setItem(tokenKey, data.token);
    if (selectedWebsite) {
      setWebsiteUser(data.user);
      setWebsiteLoading(false);
    } else {
      setUser(data.user);
      setLoading(false);
    }

    return data.user;
  };

  const logout = (website = false) => {
    localStorage.removeItem(website ? websiteTokenKey : erpTokenKey);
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
