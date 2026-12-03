import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createTask } from '../../api/tasks.js';
import { createProject, listProjects } from '../../api/users.js';
import TaskForm from './TaskForm.jsx';

const TaskLogContext = createContext(null);

// One New task form for the whole app, opened by Log in the phone bar and New task on the Tasks
// page. Pages that list tasks reload when one is saved, through useTaskChanges.
export function TaskLogProvider({ children }) {
  const [open, setOpen] = useState(false);
  const [projects, setProjects] = useState([]);
  const listeners = useRef(new Set());

  const changed = useCallback(() => { listeners.current.forEach(listener => listener()); }, []);
  const subscribe = useCallback((listener) => {
    listeners.current.add(listener);
    return () => { listeners.current.delete(listener); };
  }, []);
  const openLog = useCallback(() => {
    setOpen(true);
    // The form opens at once; the project list fills in when it arrives.
    listProjects().then(setProjects).catch(() => {});
  }, []);

  const save = async (body) => {
    const saved = await createTask(body);
    changed();
    return saved;
  };
  const addProject = async (name) => {
    const project = await createProject({ name });
    setProjects(list => [...list, project]);
    return project;
  };

  const value = useMemo(() => ({ openLog, subscribe }), [openLog, subscribe]);
  return (
    <TaskLogContext.Provider value={value}>
      {children}
      {open && <TaskForm projects={projects} onSubmit={save} onCreateProject={addProject} onAttachmentsChanged={changed} onClose={() => setOpen(false)} />}
    </TaskLogContext.Provider>
  );
}

// { openLog }, or null outside the signed-in pages.
export function useTaskLog() {
  return useContext(TaskLogContext);
}

// Runs onChange after a task is saved from the shared form, so the page can reload its list.
export function useTaskChanges(onChange) {
  const context = useContext(TaskLogContext);
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(() => context?.subscribe(() => latest.current()), [context]);
}
