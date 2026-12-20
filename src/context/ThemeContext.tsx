"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export type ThemeMode = "dark" | "light";

interface ThemeContextType {
  theme: ThemeMode;
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  isReady: boolean;
}

export const ADMIN_THEME_STORAGE_KEY = "vip_barber_admin_theme_mode_v2";

const ThemeContext = createContext<ThemeContextType>({
  theme: "light",
  toggleTheme: () => {},
  setTheme: () => {},
  isReady: false,
});

function applyThemeClass(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (mode === "light") {
    root.classList.remove("dark");
    root.classList.add("light");
    root.setAttribute("data-theme", "light");
  } else {
    root.classList.remove("light");
    root.classList.add("dark");
    root.setAttribute("data-theme", "dark");
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute =
    pathname === "/admin" || Boolean(pathname?.startsWith("/admin/"));
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(ADMIN_THEME_STORAGE_KEY);
      if (stored === "light" || stored === "dark") {
        setThemeState(stored);
      } else {
        setThemeState("light");
      }
    } catch {
      // ignore storage errors
    } finally {
      setIsReady(true);
    }
  }, []);

  // Aydınlık (gündüz) mod YALNIZCA /admin berber panelinde uygulanır; müşteri ekranı her zaman koyu VIP temada kalır
  useEffect(() => {
    if (!isReady) return;
    applyThemeClass(isAdminRoute && theme === "light" ? "light" : "dark");
  }, [isAdminRoute, theme, isReady]);

  const setTheme = (mode: ThemeMode) => {
    setThemeState(mode);
    applyThemeClass(isAdminRoute && mode === "light" ? "light" : "dark");
    try {
      localStorage.setItem(ADMIN_THEME_STORAGE_KEY, mode);
    } catch {
      // storage quota or disabled
    }
  };

  const toggleTheme = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme, isReady }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
