import { createContext, useCallback, useContext, useState } from 'react';
import { createPortal } from 'react-dom';

const ToastContext = createContext(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((items) => items.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (message, type = 'success') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      setToasts((items) => [...items, { id, message, type }]);
      window.setTimeout(() => dismiss(id), 3200);
    },
    [dismiss]
  );

  const root = document.getElementById('toast-root');

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {root
        ? createPortal(
            toasts.map((item) => (
              <div key={item.id} className={`toast ${item.type}`}>
                {item.message}
              </div>
            )),
            root
          )
        : null}
    </ToastContext.Provider>
  );
}
