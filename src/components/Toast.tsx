import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

interface ToastOptions {
  message: string;
  action?: { label: string; onClick: () => void };
  durationMs?: number;
}

const ToastContext = createContext<(t: ToastOptions) => void>(() => {});
const DismissContext = createContext<() => void>(() => {});

export const useToast = () => useContext(ToastContext);
/** Blendet eine offene Meldung sofort aus (z. B. beim Start einer Lernrunde). */
export const useDismissToast = () => useContext(DismissContext);

/** Snackbar über der Navigationsleiste, z. B. „Stapel gelöscht – Rückgängig“. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(ToastOptions & { key: number }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const show = useCallback((t: ToastOptions) => {
    setToast({ ...t, key: Date.now() });
  }, []);

  const dismiss = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), toast.durationMs ?? (toast.action ? 6000 : 3000));
    return () => clearTimeout(timer.current);
  }, [toast]);

  return (
    <ToastContext.Provider value={show}>
      <DismissContext.Provider value={dismiss}>{children}</DismissContext.Provider>
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-24 z-40 mx-auto max-w-md">
        {toast && (
          <div
            key={toast.key}
            role="status"
            className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-slate-900 py-2 pr-2 pl-4 text-white shadow-lg dark:bg-slate-700"
          >
            <p className="flex-1 py-2 text-sm">{toast.message}</p>
            {toast.action && (
              <button
                type="button"
                className="min-h-11 rounded-xl px-3 text-sm font-semibold text-primary-400 hover:bg-white/10"
                onClick={() => {
                  toast.action!.onClick();
                  setToast(null);
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}
