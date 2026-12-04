import { createContext, useCallback, useContext, useRef, useState } from 'react';
import Dialog, { DialogFooter } from './Dialog.jsx';

const ConfirmContext = createContext(null);

// Asks before something that can't be undone. Focus starts on Cancel, so Enter never confirms by
// accident; Escape and a click outside also cancel.
export function ConfirmDialog({ title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', tone = 'danger', onConfirm, onCancel }) {
  const cancelRef = useRef(null);
  return (
    <Dialog role="alertdialog" size="sm" title={title} description={message} onClose={onCancel} hideClose divided={false} closeOnScrim initialFocusRef={cancelRef}>
      <DialogFooter divided={false} className="pt-3">
        <button ref={cancelRef} type="button" onClick={onCancel} className="btn-outline">{cancelLabel}</button>
        <button type="button" onClick={onConfirm} className={tone === 'danger' ? 'btn-danger' : 'btn-primary'}>{confirmLabel}</button>
      </DialogFooter>
    </Dialog>
  );
}

// Shows one ConfirmDialog for the whole app. useConfirm() returns confirm(options), which resolves
// true when confirmed and false otherwise:
//   if (!(await confirm({ title, message, confirmLabel }))) return;
export function ConfirmProvider({ children }) {
  const [request, setRequest] = useState(null);
  const pending = useRef(null);

  const confirm = useCallback(options => new Promise(resolve => {
    pending.current?.resolve(false);
    pending.current = { ...options, resolve };
    setRequest(pending.current);
  }), []);

  const settle = useCallback(answer => {
    pending.current?.resolve(answer);
    pending.current = null;
    setRequest(null);
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {request && <ConfirmDialog key={request.title} {...request} onConfirm={() => settle(true)} onCancel={() => settle(false)} />}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const confirm = useContext(ConfirmContext);
  if (!confirm) throw new Error('useConfirm must be used within ConfirmProvider');
  return confirm;
}
