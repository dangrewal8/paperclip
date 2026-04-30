import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

const STORAGE_KEY = "paperclip:newUi";

interface FlagContextValue {
  enabled: boolean;
  setEnabled: (next: boolean) => void;
}

const FlagContext = createContext<FlagContextValue>({
  enabled: false,
  setEnabled: () => {},
});

function readInitial(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function NewUiFlagProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabledState] = useState<boolean>(readInitial);

  const setEnabled = useCallback((next: boolean) => {
    setEnabledState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "true" : "false");
    } catch {
      // storage unavailable (private mode, quota) — in-memory state still updated
    }
  }, []);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setEnabledState(e.newValue === "true");
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return (
    <FlagContext.Provider value={{ enabled, setEnabled }}>
      {children}
    </FlagContext.Provider>
  );
}

export function useNewUi(): boolean {
  return useContext(FlagContext).enabled;
}

export function useSetNewUi(): (next: boolean) => void {
  return useContext(FlagContext).setEnabled;
}
