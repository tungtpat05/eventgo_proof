'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { usePathname } from 'next/navigation';

const STORAGE_KEY = 'eventgo_customer_sidebar_collapsed';

interface CustomerLayoutContextValue {
  collapsed: boolean;
  toggleCollapsed: () => void;
  setCollapsed: (value: boolean) => void;
  mobileMenuOpen: boolean;
  openMobileMenu: () => void;
  closeMobileMenu: () => void;
  setMobileMenuOpen: (value: boolean) => void;
}

const CustomerLayoutContext = createContext<CustomerLayoutContextValue | null>(null);

export function CustomerLayoutProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsedState] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'true') {
        setCollapsedState(true);
      }
    } catch {
      // Ignore storage access errors in restricted environments
    }
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const setCollapsed = useCallback((value: boolean) => {
    setCollapsedState(value);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(value));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsedState((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const openMobileMenu = useCallback(() => setMobileMenuOpen(true), []);
  const closeMobileMenu = useCallback(() => setMobileMenuOpen(false), []);

  return (
    <CustomerLayoutContext.Provider
      value={{
        collapsed,
        toggleCollapsed,
        setCollapsed,
        mobileMenuOpen,
        openMobileMenu,
        closeMobileMenu,
        setMobileMenuOpen,
      }}
    >
      {children}
    </CustomerLayoutContext.Provider>
  );
}

export function useCustomerLayout() {
  const ctx = useContext(CustomerLayoutContext);
  if (!ctx) {
    return {
      collapsed: false,
      toggleCollapsed: () => {},
      setCollapsed: () => {},
      mobileMenuOpen: false,
      openMobileMenu: () => {},
      closeMobileMenu: () => {},
      setMobileMenuOpen: () => {},
    };
  }
  return ctx;
}
