<?php
declare(strict_types=1);

// Isolated tests for token authorization, reads, and write retries.
$pdo = new PDO('sqlite::memory:', null, null, [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
]);
function db(): PDO { global $pdo; return $pdo; }

spl_autoload_register(function (string $class): void {
    foreach (['core', 'models'] as $dir) {
        $file = __DIR__ . "/../$dir/$class.php";
        if (is_file($file)) { require $file; return; }
    }
});
require __DIR__ . '/../helpers/validation.php';

$pdo->exec('PRAGMA foreign_keys = ON;
    CREATE TABLE users (id INTEGER PRIMARY KEY, role TEXT, is_active INTEGER);
    CREATE TABLE projects (id INTEGER PRIMARY KEY, name TEXT, created_by INTEGER, is_archived INTEGER DEFAULT 0);
    CREATE TABLE integration_tokens (id INTEGER PRIMARY KEY, user_id INTEGER, label TEXT, secret_hash TEXT UNIQUE,
        scopes TEXT, projects_restricted INTEGER, created_at TEXT, expires_at TEXT, revoked_at TEXT, last_used_at TEXT,
        rate_window INTEGER DEFAULT 0, rate_count INTEGER DEFAULT 0);
    CREATE TABLE integration_token_projects (token_id INTEGER, project_id INTEGER REFERENCES projects(id) ON DELETE CASCADE,
        PRIMARY KEY (token_id, project_id));
    CREATE TABLE work_notes (id INTEGER PRIMARY KEY, user_id INTEGER, token_id INTEGER,
        project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL, work_date TEXT, title TEXT, body TEXT, created_at TEXT);
    CREATE TABLE integration_writes (token_id INTEGER, request_id TEXT, operation TEXT, payload_hash TEXT,
        record_id INTEGER, created_at TEXT, PRIMARY KEY (token_id, request_id));
    CREATE TABLE tasks (id INTEGER PRIMARY KEY, user_id INTEGER,
        project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL, name TEXT,
        start_datetime TEXT, end_datetime TEXT, duration_minutes INTEGER, notes TEXT);
    CREATE TABLE task_day_hours (task_id INTEGER, user_id INTEGER, project_id INTEGER, work_date TEXT, minutes INTEGER);
    INSERT INTO users VALUES (1, "admin", 1), (2, "employee", 1);
    INSERT INTO projects (id, name, created_by) VALUES (1, "Allowed", 1), (2, "Other", 1), (3, "External", 2);');

function check(bool $condition, string $description): void {
    if (!$condition) throw new RuntimeException($description);
    echo "PASS: $description\n";
}

function expectStatus(int $status, callable $call, string $description): void {
    try {
        $call();
    } catch (ApiException $e) {
        check($e->status === $status, $description);
        return;
    }
    throw new RuntimeException("Expected API error $status: $description");
}

$restricted = IntegrationToken::issue(1, 'Agent Test', ['notes:create', 'projects:read'], [1], 30);
$usingRestricted = fn($call) => IntegrationToken::using('Bearer ' . $restricted['secret'], $call);
$unrestricted = IntegrationToken::issue(1, 'Time Entry Test', IntegrationToken::SCOPES, null, 30);
$usingUnrestricted = fn($call) => IntegrationToken::using('Bearer ' . $unrestricted['secret'], $call);
$stored = Database::one('SELECT secret_hash FROM integration_tokens WHERE id = ?', [$restricted['id']]);
check($stored['secret_hash'] === hash('sha256', $restricted['secret']), 'store the token hash');
check(!str_contains(json_encode(IntegrationToken::listFor(1)), $stored['secret_hash']), 'token list exposes no secrets or hashes');
check(IntegrationToken::listFor(2) === [], 'tokens are listed only for their owner');
expectStatus(404, fn() => IntegrationToken::revoke(2, $restricted['id']), 'another account cannot revoke a token');
expectStatus(401, fn() => IntegrationToken::using(null, fn($token) => $token), 'unauthenticated requests are rejected');
check($usingRestricted([AgentOperations::class, 'listProjects'])['projects'] === [['id' => 1, 'name' => 'Allowed']], 'project discovery honors the allowlist');

$note = ['request_id' => 'work-note-001', 'project_id' => 1, 'date' => '2026-11-24', 'title' => 'Work summary', 'body' => "First line\nSecond line"];
$writeNote = fn($body) => $usingRestricted(fn($token) => AgentOperations::createNote($token, $body));
$saved = $writeNote($note);
$retry = $writeNote(array_reverse($note, true));
check(!$saved['replayed'] && $retry === ['id' => $saved['id'], 'replayed' => true], 'a retry returns the original note ID');
check(WorkNote::page(1, null)['notes'][0]['body'] === $note['body'] && WorkNote::page(2, null)['notes'] === [], 'multiline notes are visible only to their owner');
check((int) Database::one('SELECT COUNT(*) AS total FROM task_day_hours')['total'] === 0, 'work notes add no tracked time');
expectStatus(409, fn() => $writeNote(array_replace($note, ['body' => 'Different text'])), 'a request ID cannot be reused for different content');
expectStatus(403, fn() => $writeNote(array_replace($note, ['request_id' => 'unlisted-001', 'project_id' => 2])), 'reject a project outside the token allowlist');
expectStatus(403, fn() => $writeNote(array_replace($note, ['request_id' => 'unassigned-001', 'project_id' => null])), 'a restricted token requires an approved project');
expectStatus(422, fn() => $writeNote($note + ['user_id' => 2]), 'reject attempts to choose the target account');

$task = ['request_id' => 'time-entry-001', 'name' => 'Overnight work', 'date' => '2026-11-24', 'start_time' => '23:30', 'end_time' => '00:15'];
$writeTask = fn($body) => $usingUnrestricted(fn($token) => AgentOperations::createTask($token, $body));
expectStatus(403, fn() => $usingRestricted(fn($token) => AgentOperations::createTask($token, $task)), 'notes-only tokens cannot log tasks');
expectStatus(403, fn() => $writeTask($task + ['project_id' => 3]), 'an admin-owned token cannot use another user’s project');
$taskResult = $writeTask($task);
check($writeTask($task) === ['id' => $taskResult['id'], 'replayed' => true], 'a task retry returns the original task ID');
$dayHours = Database::all('SELECT work_date, minutes FROM task_day_hours ORDER BY work_date');
check(array_column($dayHours, 'minutes') === [30, 15], 'agent tasks use the normal midnight split');

$pdo->exec("CREATE TRIGGER fail_audit BEFORE INSERT ON integration_writes
    WHEN NEW.request_id = 'rollback-001' BEGIN SELECT RAISE(ABORT, 'Fixture audit failure'); END;");
$failed = false;
try {
    $writeTask(array_replace($task, ['request_id' => 'rollback-001']));
} catch (PDOException $e) {
    $failed = true;
}
check($failed && (int) Database::one('SELECT COUNT(*) AS total FROM tasks')['total'] === 1
    && count(Database::all('SELECT task_id FROM task_day_hours')) === 2, 'an audit failure rolls back the task and its daily hours');

$pdo->exec('DELETE FROM projects WHERE id = 1');
check($usingRestricted([AgentOperations::class, 'listProjects'])['projects'] === [], 'project deletions do not widen token access');
expectStatus(403, fn() => $writeNote(array_replace($note, ['request_id' => 'after-delete-001', 'project_id' => 2])), 'a token with no remaining projects stays restricted');
IntegrationToken::revoke(1, $restricted['id']);
expectStatus(401, fn() => $writeNote($note), 'revocation blocks retries immediately');
check(WorkNote::page(1, null)['notes'][0]['source'] === 'Agent Test', 'notes retain their source after token revocation');
$pdo->exec('UPDATE users SET is_active = 0 WHERE id = 1');
expectStatus(401, fn() => $writeTask($task), 'inactive accounts cannot use their tokens');
$pdo->exec("UPDATE users SET is_active = 1, role = 'viewer' WHERE id = 1");
expectStatus(401, fn() => $writeTask($task), 'viewer accounts cannot use previously issued tokens');
$pdo->exec("UPDATE users SET role = 'admin' WHERE id = 1; UPDATE integration_tokens SET expires_at = '2000-01-01 00:00:00'");
expectStatus(401, fn() => $writeTask($task), 'expired tokens are rejected');

$manualId = WorkNote::create(2, null, 3, '2026-11-24', 'Manual work note', "Direct entry\nSecond line");
$manual = WorkNote::page(2, null)['notes'];
check(count($manual) === 1 && (int) $manual[0]['id'] === $manualId && $manual[0]['source'] === null,
    'signed-in work notes are listed without a token');
check($manual[0]['project_name'] === 'External' && count(WorkNote::page(1, null)['notes']) === 1,
    'manual notes retain the project and are private to their author');

$reader = IntegrationToken::issue(1, 'Note Reader', ['notes:read'], null, 30);
$projectReader = IntegrationToken::issue(1, 'Project Note Reader', ['notes:read'], [2], 30);
$writer = IntegrationToken::issue(1, 'Second Agent', ['notes:create'], null, 30);
$readNotes = fn(array $credential, array $query = []) => IntegrationToken::using('Bearer ' . $credential['secret'],
    fn($token) => AgentOperations::listNotes($token, $query));

$projectNote = array_replace($note, ['request_id' => 'project-note-001', 'project_id' => 2]);
$projectNoteId = IntegrationToken::using('Bearer ' . $writer['secret'],
    fn($token) => AgentOperations::createNote($token, $projectNote))['id'];
$unassignedId = WorkNote::create(1, null, null, '2026-11-24', 'Unassigned note', 'Saved manually');
$pdo->exec('INSERT INTO projects (id, name, created_by) VALUES (4, "Separate project", 1)');
$separateId = WorkNote::create(1, null, 4, '2026-11-24', 'Separate project note', 'Outside the selected projects');

$accountNotes = $readNotes($reader)['notes'];
check(array_column($accountNotes, 'id') === [$separateId, $unassignedId, $projectNoteId, $saved['id']]
    && array_column($accountNotes, 'source') === [null, null, 'Second Agent', 'Agent Test'],
    'a reader sees its account’s manual notes and notes from other agents, including a revoked author token');
check(array_column($readNotes($projectReader)['notes'], 'id') === [$projectNoteId],
    'project restrictions also apply to note reads');
expectStatus(403, fn() => $readNotes($writer), 'save-only tokens cannot read notes');
expectStatus(403, fn() => IntegrationToken::using('Bearer ' . $reader['secret'],
    fn($token) => AgentOperations::createNote($token, $projectNote)), 'read-only tokens cannot save notes');
expectStatus(422, fn() => $readNotes($reader, ['before' => 0]), 'note cursors must be positive');
expectStatus(422, fn() => $readNotes($reader, ['user_id' => 2]), 'notes cannot be requested for another account');

$projectNoteIds = [$projectNoteId];
for ($i = 1; $i <= 25; $i++) {
    $projectNoteIds[] = WorkNote::create(1, null, 2, '2026-11-24', "Project note $i", 'Pagination fixture');
}
WorkNote::create(1, null, 4, '2026-11-24', 'Newer out-of-scope note', 'Outside the selected projects');
$projectNoteIds = array_reverse($projectNoteIds);
$firstPage = $readNotes($projectReader);
check(array_column($firstPage['notes'], 'id') === array_slice($projectNoteIds, 0, 25)
    && $firstPage['next_cursor'] === $projectNoteIds[24], 'note pagination applies the project filter before the page limit');
$olderPage = $readNotes($projectReader, ['before' => (string) $firstPage['next_cursor']]);
check(array_column($olderPage['notes'], 'id') === [$projectNoteId] && $olderPage['next_cursor'] === null,
    'the next cursor retrieves older notes without duplicates');

$pdo->exec('DELETE FROM projects WHERE id = 2');
check($readNotes($projectReader) === ['notes' => [], 'next_cursor' => null],
    'a read token with no remaining projects cannot see unassigned notes');
IntegrationToken::revoke(1, $reader['id']);
expectStatus(401, fn() => $readNotes($reader), 'revoked tokens cannot read notes');

$taskReader = IntegrationToken::issue(1, 'Task Reader', ['tasks:read'], null, 30);
$projectTaskReader = IntegrationToken::issue(1, 'Project Task Reader', ['tasks:read'], [4], 30);
$taskWriter = IntegrationToken::issue(1, 'Task Writer', ['tasks:create'], null, 30);
$readTasks = fn(array $credential, array $query = []) => IntegrationToken::using('Bearer ' . $credential['secret'],
    fn($token) => AgentOperations::listTasks($token, $query));

$pdo->exec('INSERT INTO projects (id, name, created_by) VALUES (5, "Other owned project", 1)');
$start = '2026-11-24 09:00:00';
$end = '2026-11-24 09:15:00';
$manualTaskId = Task::create(1, 4, 'Manual task', $start, $end, 15, "Line one\nLine two");
$otherProjectTaskId = Task::create(1, 5, 'Unselected project task', $start, $end, 15, null);
Task::create(2, 4, 'Other account’s task in selected project', $start, $end, 15, null);
Task::create(1, 3, 'Task in other account’s project', $start, $end, 15, null);

$accountTasks = $readTasks($taskReader)['tasks'];
check(array_column($accountTasks, 'id') === [$otherProjectTaskId, $manualTaskId, $taskResult['id']],
    'a task reader sees historical agent and manual tasks within its account and project access');
check($accountTasks[1]['notes'] === "Line one\nLine two" && $accountTasks[1]['project_name'] === 'Separate project'
    && $accountTasks[2]['end_datetime'] === '2026-11-25 00:15:00' && $accountTasks[2]['duration_minutes'] === 45,
    'task reads preserve project details, notes, and overnight timing');
check(array_column($readTasks($projectTaskReader)['tasks'], 'id') === [$manualTaskId],
    'selected projects limit results to the token owner’s tasks in those projects');
expectStatus(403, fn() => $readTasks($taskWriter), 'task creation does not grant read access');
expectStatus(403, fn() => IntegrationToken::using('Bearer ' . $taskReader['secret'],
    fn($token) => AgentOperations::createTask($token, $task)), 'task read access does not grant creation');
expectStatus(422, fn() => $readTasks($taskReader, ['before' => -1]), 'task cursors must be positive');
expectStatus(422, fn() => $readTasks($taskReader, ['user_id' => 2]), 'a task token cannot select another account');

$projectTaskIds = [$manualTaskId];
for ($i = 1; $i <= 25; $i++) {
    $projectTaskIds[] = Task::create(1, 4, "Paginated task $i", $start, $end, 15, null);
}
Task::create(1, 5, 'Newer task outside the allowlist', $start, $end, 15, null);
$projectTaskIds = array_reverse($projectTaskIds);
$taskPage = $readTasks($projectTaskReader);
check(array_column($taskPage['tasks'], 'id') === array_slice($projectTaskIds, 0, 25)
    && $taskPage['next_cursor'] === $projectTaskIds[24], 'task pagination scopes the query before applying the page limit');
$olderTasks = $readTasks($projectTaskReader, ['before' => (string) $taskPage['next_cursor']]);
check(array_column($olderTasks['tasks'], 'id') === [$manualTaskId] && $olderTasks['next_cursor'] === null,
    'the task cursor retrieves the remaining older entry');

$pdo->exec('DELETE FROM projects WHERE id = 4');
check($readTasks($projectTaskReader) === ['tasks' => [], 'next_cursor' => null],
    'deleting a token’s final selected project keeps its task reads restricted');
IntegrationToken::revoke(1, $taskReader['id']);
expectStatus(401, fn() => $readTasks($taskReader), 'revoked tokens cannot read tasks');
