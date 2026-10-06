export const TASK_COLUMNS = ['name', 'date', 'start_time', 'end_time', 'project', 'notes', 'user_email', 'project_color', 'project_owner_email'];
const REQUIRED = TASK_COLUMNS.slice(0, 4);
export const MAX_TASK_FILE_BYTES = 5 * 1024 * 1024;
const dangerous = value => /^[\s]*[=+\-@]/u.test(value) || /^[\t\r\n]/u.test(value);

// Escape formula-like spreadsheet cells, reversibly, including literal apostrophes.
function encodeCell(value) {
  let text = String(value ?? '');
  if (text.startsWith("'") || dangerous(text)) text = "'" + text;
  return `"${text.replaceAll('"', '""')}"`;
}
function decodeCell(value) {
  return value.startsWith("''") || (value.startsWith("'") && dangerous(value.slice(1))) ? value.slice(1) : value;
}

function csvRows(source) {
  const rows = [];
  let row = [], cell = '', quoted = false, closed = false;
  const pushCell = () => { row.push(cell); cell = ''; closed = false; };
  const pushRow = () => { pushCell(); if (row.some(value => value.trim() !== '')) rows.push(row); row = []; };
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') { cell += '"'; i++; }
        else { quoted = false; closed = true; }
      } else cell += char;
    } else if (char === ',') pushCell();
    else if (char === '\r' || char === '\n') {
      pushRow();
      if (char === '\r' && source[i + 1] === '\n') i++;
    } else if (char === '"' && cell === '' && !closed) quoted = true;
    else {
      if (closed || char === '"') throw new Error('Invalid CSV quoting. Use double quotes around cells containing commas or line breaks.');
      cell += char;
    }
  }
  if (quoted) throw new Error('The CSV file contains an unclosed quoted cell.');
  pushRow();
  return rows;
}

export function validateTaskFileSize(bytes) {
  if (bytes > MAX_TASK_FILE_BYTES) throw new Error('The file must be 5 MB or smaller.');
}

export function parseTaskFile(source, filename) {
  validateTaskFileSize(new TextEncoder().encode(source).byteLength);
  const text = source.replace(/^\uFEFF/, '');
  let tasks;
  if (/\.json$/i.test(filename)) {
    let data;
    try { data = JSON.parse(text); } catch { throw new Error('This file is not valid JSON.'); }
    if (Array.isArray(data)) tasks = data;
    else {
      if (data?.format !== 'time-tracker-tasks' || data?.version !== 1) throw new Error('Use a Time Tracker JSON export (version 1) or an array of task objects.');
      tasks = data.tasks;
    }
  } else if (/\.csv$/i.test(filename)) {
    const [header, ...rows] = csvRows(text);
    if (!header) throw new Error('The CSV file is empty.');
    const columns = header.map(value => value.trim().toLowerCase());
    if (new Set(columns).size !== columns.length) throw new Error('The CSV contains repeated column names.');
    const missing = REQUIRED.filter(key => !columns.includes(key));
    if (missing.length) throw new Error(`Missing CSV columns: ${missing.join(', ')}. Download the template for the expected format.`);
    const unknown = columns.filter(key => !TASK_COLUMNS.includes(key));
    if (unknown.length) throw new Error(`Unknown CSV columns: ${unknown.join(', ')}.`);
    tasks = rows.map((cells, index) => {
      if (cells.length !== columns.length) throw new Error(`Task row ${index + 1} has ${cells.length} cells; expected ${columns.length}.`);
      return Object.fromEntries(columns.map((key, i) => [key, decodeCell(cells[i])]));
    });
  } else throw new Error('Choose a .csv or .json file.');
  if (!Array.isArray(tasks) || !tasks.length) throw new Error('The file must contain at least one task.');
  tasks.forEach((task, index) => {
    if (!task || typeof task !== 'object' || Array.isArray(task)) throw new Error(`Task row ${index + 1} must be an object.`);
    const unknown = Object.keys(task).filter(key => !TASK_COLUMNS.includes(key));
    if (unknown.length) throw new Error(`Task row ${index + 1} has unknown fields: ${unknown.join(', ')}.`);
  });
  return tasks;
}

export function portableTasks(tasks) {
  return tasks.map(task => ({
    name: task.name,
    date: task.start_datetime.slice(0, 10),
    start_time: task.start_datetime.slice(11, 16),
    end_time: task.end_datetime.slice(11, 16),
    project: task.project_name || '',
    notes: task.notes || '',
    user_email: task.user_email || '',
    project_color: task.project_color || '',
    project_owner_email: task.project_owner_email || '',
  }));
}

export function serializeTasks(tasks, format) {
  if (format === 'json') return JSON.stringify({ format: 'time-tracker-tasks', version: 1, tasks }, null, 2);
  return '\uFEFF' + [TASK_COLUMNS.join(','), ...tasks.map(task => TASK_COLUMNS.map(key => encodeCell(task[key])).join(','))].join('\r\n') + '\r\n';
}

export function downloadTasks(tasks, format, filename) {
  const blob = new Blob([serializeTasks(tasks, format)], { type: format === 'json' ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const TEMPLATE_TASKS = [{ name: 'Design review', date: '2026-10-06', start_time: '09:00', end_time: '10:00', project: 'Website', notes: 'Review the mobile layout', user_email: '', project_color: '#0f766e', project_owner_email: '' }];
