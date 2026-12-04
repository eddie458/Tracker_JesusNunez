import { deleteTask } from '../../api/tasks.js';
import { useToast } from '../ui/Toast.jsx';

const pendingKey = (id) => `task:${id}`;

// Deleting a task shows a toast with Undo instead of asking first. The task is hidden at once and
// only deleted on the server when the toast goes; onDeleted then reloads. If the delete fails, the
// task comes back and an error toast says so.
export function useTaskDelete(onDeleted) {
  const { undoable, pendingKeys } = useToast();
  const remove = (task) => undoable({
    key: pendingKey(task.id),
    message: `Deleted “${task.name}”`,
    commit: ({ keepalive }) => deleteTask(task.id, { keepalive }),
    onCommitted: onDeleted,
    failureMessage: `Couldn’t delete “${task.name}”.`,
  });
  // The tasks to show: everything but those waiting to be deleted.
  const withoutPending = (tasks) => tasks.filter(task => !pendingKeys.has(pendingKey(task.id)));
  return { remove, withoutPending };
}
