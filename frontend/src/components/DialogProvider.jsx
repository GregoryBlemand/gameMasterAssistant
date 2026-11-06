import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Modal } from './Modal.jsx';

const DialogContext = createContext(null);

export function useConfirm() {
  const confirm = useContext(DialogContext);
  if (!confirm) throw new Error('useConfirm doit être utilisé dans DialogProvider');
  return confirm;
}

export function DialogProvider({ children }) {
  const [dialog, setDialog] = useState(null);
  const resolver = useRef(null);

  const confirm = useCallback((options) => {
    return new Promise((resolve) => {
      resolver.current = resolve;
      setDialog({
        title: 'Confirmer',
        message: 'Êtes-vous sûr ?',
        confirmLabel: 'Confirmer',
        cancelLabel: 'Annuler',
        danger: false,
        ...options
      });
    });
  }, []);

  const finish = useCallback((value) => {
    resolver.current?.(value);
    resolver.current = null;
    setDialog(null);
  }, []);

  return (
    <DialogContext.Provider value={confirm}>
      {children}
      {dialog ? (
        <Modal
          title={dialog.title}
          onClose={() => finish(false)}
          footer={
            <>
              <button className="btn btn-ghost" data-act="cancel" type="button" onClick={() => finish(false)}>
                {dialog.cancelLabel}
              </button>
              <button
                className={`btn ${dialog.danger ? 'btn-danger' : 'btn-primary'}`}
                data-act="ok"
                type="button"
                onClick={() => finish(true)}
              >
                {dialog.confirmLabel}
              </button>
            </>
          }
        >
          <p className="confirm-text">{dialog.message}</p>
        </Modal>
      ) : null}
    </DialogContext.Provider>
  );
}
