import { useState } from 'react';
import { createProject, updateProject } from '../../api/users.js';
import { faintIn, lookAlikes, presetName, suggestColour } from '../../utils/projectColours.js';
import Icon from '../Icon.jsx';
import Alert from '../ui/Alert.jsx';
import Dialog, { DialogBody, DialogFooter } from '../ui/Dialog.jsx';
import LineBadge from '../ui/LineBadge.jsx';
import Status from '../ui/Status.jsx';
import ProjectColorPicker from './ProjectColorPicker.jsx';

// A project's colour by preset name or hex code, with a warning when its line is hard to see or
// looks like another project's.
function ColourNote({ project, projects }) {
  const alike = lookAlikes(project.color, projects.filter(other => other.id !== project.id));
  const faint = faintIn(project.color);
  const name = presetName(project.color);
  let warning = null;
  if (alike.length) {
    const closest = alike[0];
    warning = closest.everyone ? `Looks like ${closest.project.name}` : `Close to ${closest.project.name} with colour blindness`;
  } else if (faint.length) {
    warning = faint.includes('day') ? 'Hard to see by day' : 'Hard to see at night';
  }
  return (
    <span className="flex min-w-0 flex-col items-start gap-0.5">
      {name ? <span className="text-ink-2">{name}</span> : <span className="font-mono text-[13px] text-ink-2">{project.color || 'No colour'}</span>}
      {warning && <Status tone="warn" icon="alert" className="whitespace-normal">{warning}</Status>}
    </span>
  );
}

// Every project, with its badge, its colour and who made it. Edit opens the side panel.
export default function ProjectsTab({ projects, onEdit, onDelete }) {
  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-sm text-ink-3">A project’s colour marks its time on route lines and badges. Colours that look alike, or are hard to see, are flagged here.</p>
      <table className="data-table">
        <caption className="sr-only">Projects</caption>
        <thead>
          <tr>
            <th scope="col">Project</th>
            <th scope="col" className="max-sm:hidden">Colour</th>
            <th scope="col" className="max-md:hidden">Created by</th>
            <th scope="col"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {projects.map(project => (
            <tr key={project.id}>
              <td>
                <span className="flex min-w-0 items-center gap-2.5">
                  <LineBadge name={project.name} color={project.color} />
                  <span className="min-w-0 break-words font-semibold text-ink">{project.name}</span>
                </span>
                <span className="mt-1 block pl-[38px] text-[13px] sm:hidden"><ColourNote project={project} projects={projects} /></span>
              </td>
              <td className="max-sm:hidden"><ColourNote project={project} projects={projects} /></td>
              <td className="text-ink-2 max-md:hidden">{project.owner_name}</td>
              <td className="w-px whitespace-nowrap text-right">
                <button type="button" className="btn-text" aria-label={`Edit ${project.name}`} onClick={() => onEdit(project)}><Icon name="edit" className="h-4 w-4" />Edit</button>
                <button type="button" className="btn-danger-ghost" aria-label={`Delete ${project.name}`} onClick={() => onDelete(project)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!projects.length && <p className="py-8 text-center text-sm font-medium text-ink-2">No projects yet. Add one to group time by the work it was for.</p>}
    </div>
  );
}

// A project's name and colour, in the side panel: a new project, or one being changed.
export function ProjectPanel({ project, projects, onSaved, onClose }) {
  const adding = !project;
  const others = projects.filter(other => other.id !== project?.id);
  const [name, setName] = useState(project?.name ?? '');
  const [color, setColor] = useState(() => project?.color || suggestColour(others));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const body = { name: name.trim(), color };
      const saved = adding ? await createProject(body) : await updateProject(project.id, body);
      await onSaved(saved ?? { ...project, ...body });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Dialog size="panel" title={adding ? 'Add project' : 'Edit project'} description={adding ? undefined : project.name} onClose={onClose} busy={busy}>
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <DialogBody className="space-y-5">
          <label className="block">
            <span className="field-label">Name</span>
            <input required maxLength={120} disabled={busy} className="input-field" value={name} onChange={event => setName(event.target.value)} />
          </label>
          <ProjectColorPicker value={color} onChange={setColor} name={name.trim()} others={others} disabled={busy} />
          {error && <Alert>{error}</Alert>}
        </DialogBody>
        <DialogFooter>
          <button type="button" className="btn-outline" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy || !name.trim()}>{busy ? 'Saving…' : adding ? 'Add project' : 'Save project'}</button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
