import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_TASK_FILE_BYTES, parseTaskFile, portableTasks, serializeTasks, TEMPLATE_TASKS, validateTaskFileSize } from './taskTransfer.js';

test('CSV round trip preserves Unicode, commas, quotes, and multiline notes', () => {
  const tasks = [{ ...TEMPLATE_TASKS[0], name: 'Diseño, "mobile"', notes: 'First line\r\nSecond line, done' }];
  assert.deepEqual(parseTaskFile(serializeTasks(tasks, 'csv'), 'tasks.CSV'), tasks);
});
test('CSV safely and reversibly escapes spreadsheet formulas and apostrophes', () => {
  for (const name of ['=SUM(A1)', '+123', '-cmd', '@test', '  =1+1', '\tvalue', '\nvalue', "'=literal", "'normal", "''double"]) {
    const tasks = [{ ...TEMPLATE_TASKS[0], name }];
    const csv = serializeTasks(tasks, 'csv');
    assert.ok(csv.includes('"\''));
    assert.deepEqual(parseTaskFile(csv, 'tasks.csv'), tasks);
  }
});
test('JSON round trip and plain arrays', () => {
  assert.deepEqual(parseTaskFile(serializeTasks(TEMPLATE_TASKS, 'json'), 'tasks.json'), TEMPLATE_TASKS);
  assert.deepEqual(parseTaskFile(JSON.stringify(TEMPLATE_TASKS), 'tasks.json'), TEMPLATE_TASKS);
});
test('JSON import template includes the versioned envelope and every editable task field', () => {
  const source = serializeTasks(TEMPLATE_TASKS, 'json');
  const template = JSON.parse(source);
  assert.equal(template.format, 'time-tracker-tasks');
  assert.equal(template.version, 1);
  assert.deepEqual(Object.keys(template.tasks[0]).sort(), ['name', 'date', 'start_time', 'end_time', 'project', 'notes', 'user_email', 'project_color', 'project_owner_email'].sort());
  assert.equal(template.tasks[0].user_email, '');
  assert.equal(template.tasks[0].project_owner_email, '');
  assert.deepEqual(parseTaskFile(source, 'task-import-template.json'), TEMPLATE_TASKS);
  template.tasks.push({ ...template.tasks[0], name: 'Second task', notes: 'Evidence review\nNext steps' });
  assert.deepEqual(parseTaskFile(JSON.stringify(template), 'task-import-template.json'), template.tasks);
});
test('minimal CSV, CRLF, BOM, blank lines, header whitespace', () => {
  assert.deepEqual(parseTaskFile('\uFEFF NAME,date,start_time,end_time\r\nReview,2026-10-06,23:00,01:00\r\n\r\n', 'a.csv'),
    [{ name: 'Review', date: '2026-10-06', start_time: '23:00', end_time: '01:00' }]);
});
test('rejects malformed CSV structure', () => {
  for (const source of ['', 'name,date\nTest,2026-10-06', 'name,date,start_time,end_time,name',
    'name,date,start_time,end_time,unexpected', 'name,date,start_time,end_time\nTest,2026-10-06',
    'name,date,start_time,end_time\n"Unclosed', 'name,date,start_time,end_time\n"Closed"x,2026-10-06,09:00,10:00']) {
    assert.throws(() => parseTaskFile(source, 'tasks.csv'));
  }
});
test('rejects unknown JSON fields, invalid versions, unsupported formats and empty lists', () => {
  for (const source of ['{', '{}', '[]', '[null]', '[[]]', '[{"id":1}]', JSON.stringify({format:'time-tracker-tasks',version:2,tasks:TEMPLATE_TASKS})]) {
    assert.throws(() => parseTaskFile(source, 'tasks.json'));
  }
  assert.throws(() => parseTaskFile('anything', 'tasks.txt'));
});
test('accepts more than 500 tasks in CSV and JSON when within the size limit', () => {
  const tasks = Array.from({length: 1001}, (_, i) => ({...TEMPLATE_TASKS[0], name: `Task ${i + 1}`}));
  for (const format of ['csv', 'json']) {
    const source = serializeTasks(tasks, format);
    assert.deepEqual(parseTaskFile(source, `tasks.${format}`), tasks);
  }
});
test('keeps the 5 MB limit, including exact boundary and UTF-8 byte sizes', () => {
  assert.doesNotThrow(() => validateTaskFileSize(MAX_TASK_FILE_BYTES));
  assert.throws(() => validateTaskFileSize(MAX_TASK_FILE_BYTES + 1), /5 MB/);
  assert.throws(() => parseTaskFile(' '.repeat(MAX_TASK_FILE_BYTES + 1), 'tasks.csv'), /5 MB/);
  assert.throws(() => parseTaskFile('é'.repeat(MAX_TASK_FILE_BYTES / 2 + 1), 'tasks.json'), /5 MB/);
});
test('exports portable fields without database IDs and preserves overnight time', () => {
  const tasks = portableTasks([{ id: 99, name: 'Night shift', start_datetime: '2026-10-06 23:00:00', end_datetime: '2026-10-07 01:00:00', notes: null, project_name: null, user_email: 'worker@example.com' }]);
  assert.equal(tasks[0].date, '2026-10-06');
  assert.equal(tasks[0].end_time, '01:00');
  assert.ok(!('id' in tasks[0]));
  assert.deepEqual(parseTaskFile(serializeTasks(tasks, 'json'), 'tasks.json'), tasks);
});
