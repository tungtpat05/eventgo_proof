'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useState,
  useSyncExternalStore,
} from 'react';
import { usePathname } from 'next/navigation';

const STORAGE_KEY = 'eventgo_customer_sidebar_collapsed';
const storageListeners = new Set<() => void>();
let memoryCollapsed = false;

function subscribeCollapsed(callback: () => void) {
  storageListeners.add(callback);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    storageListeners.delete(callback);
    window.removeEventListener('storage', onStorage);
  };
}

function getCollapsedSnapshot(): boolean {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored !== null) {
      return stored === 'true';
    }
    return memoryCollapsed;
  } catch {
    // Ignore storage access errors in restricted environments
    return memoryCollapsed;
  }
}

function getCollapsedServerSnapshot(): boolean {
  return false;
}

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
  const collapsed = useSyncExternalStore(
    subscribeCollapsed,
    getCollapsedSnapshot,
    getCollapsedServerSnapshot
  );
  const [openPathname, setOpenPathname] = useState<string | null>(null);

  const mobileMenuOpen = openPathname === pathname;

  const setCollapsed = useCallback((value: boolean) => {
    memoryCollapsed = value;
    try {
      window.localStorage.setItem(STORAGE_KEY, String(value));
    } catch {
      // Ignore storage errors
    }
    storageListeners.forEach((listener) => listener());
  }, []);

  const toggleCollapsed = useCallback(() => {
    const next = !getCollapsedSnapshot();
    memoryCollapsed = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // Ignore storage errors
    }
    storageListeners.forEach((listener) => listener());
  }, []);

  const setMobileMenuOpen = useCallback(
    (value: boolean) => setOpenPathname(value ? pathname : null),
    [pathname]
  );
  const openMobileMenu = useCallback(() => setOpenPathname(pathname), [pathname]);
  const closeMobileMenu = useCallback(() => setOpenPathname(null), []);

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
