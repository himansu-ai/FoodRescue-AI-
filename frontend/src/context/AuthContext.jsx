import { createContext, useContext, useEffect, useState } from "react";
import api from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("fr_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(Boolean(localStorage.getItem("fr_access")));

  const refreshProfile = async () => {
    const token = localStorage.getItem("fr_access");
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get("/auth/me/");
      setUser(res.data);
      localStorage.setItem("fr_user", JSON.stringify(res.data));
    } catch {
      localStorage.removeItem("fr_access");
      localStorage.removeItem("fr_refresh");
      localStorage.removeItem("fr_user");
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshProfile();
  }, []);

  const login = async (username, password) => {
    const res = await api.post("/auth/login/", { username, password });
    localStorage.setItem("fr_access", res.data.access);
    localStorage.setItem("fr_refresh", res.data.refresh);
    localStorage.setItem("fr_user", JSON.stringify(res.data.user));
    setUser(res.data.user);
    return res.data.user;
  };

  const register = async (payload) => {
    const res = await api.post("/auth/register/", payload);
    if (res.data?.access && res.data?.user) {
      localStorage.setItem("fr_access", res.data.access);
      localStorage.setItem("fr_refresh", res.data.refresh);
      localStorage.setItem("fr_user", JSON.stringify(res.data.user));
      setUser(res.data.user);
      return res.data.user;
    }
    return res.data;
  };

  const logout = () => {
    localStorage.removeItem("fr_access");
    localStorage.removeItem("fr_refresh");
    localStorage.removeItem("fr_user");
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
