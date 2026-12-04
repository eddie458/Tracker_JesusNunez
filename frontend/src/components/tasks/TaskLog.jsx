import { useCallback, useMemo, useRef, useState } from 'react';
import { createTask } from '../../api/tasks.js';
import { createProject, listProjects } from '../../api/users.js';
import { suggestColour } from '../../utils/projectColours.js';
import TaskForm from './TaskForm.jsx';
import { TaskLogContext } from './taskLogContext.js';

export { useTaskChanges, useTaskLog } from './taskLogContext.js';

// One Log time panel for the whole app, opened by Log in the phone bar and Log time on the
// dashboard and Tasks page, plus logEntry for quick add. Pages that list entries reload when one
// is saved, through useTaskChanges.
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
    // The panel opens at once; the project list fills in when it arrives.
    listProjects().then(setProjects).catch(() => {});
  }, []);

  // Quick add saves straight away, without the panel.
  const logEntry = useCallback(async (body) => {
    const saved = await createTask(body);
    changed();
    return saved;
  }, [changed]);

  const addProject = async (name) => {
    const project = await createProject({ name, color: suggestColour(projects) });
    setProjects(list => [...list, project]);
    return project;
  };

  const value = useMemo(() => ({ openLog, logEntry, subscribe }), [openLog, logEntry, subscribe]);
  // The panel reports the change once, after any attachments, so pages reload once per entry.
  return (
    <TaskLogContext.Provider value={value}>
      {children}
      {open && <TaskForm projects={projects} onSubmit={createTask} onCreateProject={addProject} onAttachmentsChanged={changed} onClose={() => setOpen(false)} />}
    </TaskLogContext.Provider>
  );
}
