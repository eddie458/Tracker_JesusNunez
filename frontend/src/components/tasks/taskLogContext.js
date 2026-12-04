import { createContext, useContext, useEffect, useRef } from 'react';

// The shared Log time panel's context, apart from its provider (TaskLog.jsx), so hooks the panel
// itself uses can listen for changes without importing it.
export const TaskLogContext = createContext(null);

// { openLog, logEntry }, or null outside the signed-in pages.
export function useTaskLog() {
  return useContext(TaskLogContext);
}

// Runs onChange after an entry is saved from the shared panel or quick add, so the page can reload
// its list.
export function useTaskChanges(onChange) {
  const context = useContext(TaskLogContext);
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => context?.subscribe(() => latest.current()), [context]);
}
