<?php
declare(strict_types=1);
// Isolated integration tests: never reads config/.env or touches the app database.
$testDb = new PDO('sqlite::memory:');
$testDb->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$testDb->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
function db(): PDO { global $testDb; return $testDb; }
foreach (['core/Database.php', 'core/ApiException.php', 'core/Auth.php', 'helpers/validation.php', 'models/Project.php', 'models/Task.php', 'models/TaskImport.php'] as $file) require __DIR__ . '/../' . $file;
db()->exec('CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, email TEXT COLLATE NOCASE, role TEXT, is_active INTEGER);
 CREATE TABLE projects (id INTEGER PRIMARY KEY, name TEXT COLLATE NOCASE, color TEXT, created_by INTEGER);
 CREATE TABLE tasks (id INTEGER PRIMARY KEY, user_id INTEGER, project_id INTEGER, name TEXT, start_datetime TEXT, end_datetime TEXT, duration_minutes INTEGER, notes TEXT);
 CREATE TABLE task_day_hours (id INTEGER PRIMARY KEY, task_id INTEGER, user_id INTEGER, project_id INTEGER, work_date TEXT, minutes INTEGER);
 CREATE TABLE task_attachments (id INTEGER PRIMARY KEY, task_id INTEGER);
 INSERT INTO users VALUES (1,"Admin","admin@example.com","admin",1),(2,"Employee","worker@example.com","employee",1),(3,"Viewer","viewer@example.com","viewer",1),(4,"Inactive","inactive@example.com","employee",0);');
$admin = Database::one('SELECT * FROM users WHERE id=1');
$worker = Database::one('SELECT * FROM users WHERE id=2');
$viewer = Database::one('SELECT * FROM users WHERE id=3');
$row = ['name'=>'Night shift', 'date'=>'2026-10-06', 'start_time'=>'23:00', 'end_time'=>'01:00', 'project'=>'Website', 'notes'=>"Review, \"mobile\"\nSecond line"];
function check(bool $condition, string $message): void { if (!$condition) throw new RuntimeException($message); echo "PASS: $message\n"; }
function countRows(string $table): int { return (int) Database::one("SELECT COUNT(*) AS n FROM $table")['n']; }

$plan = TaskImport::plan($worker, [$row, $row]);
check($plan['ready']===1 && $plan['duplicates']===1 && count($plan['new_projects'])===1, 'preview skips duplicates within file and lists new projects');
check(countRows('tasks')===0 && countRows('projects')===0, 'preview writes nothing');
$summary = TaskImport::summary($plan);
check(!isset($summary['rows'][0]['_task']), 'preview does not expose internal fields');
$saved = TaskImport::save($worker, [$row, $row]);
check($saved===['imported'=>1, 'skipped'=>1, 'projects_created'=>1], 'batch saves one task and project');
$days = Database::all('SELECT work_date, minutes FROM task_day_hours ORDER BY work_date');
check(count($days)===2 && (int)$days[0]['minutes']===60 && (int)$days[1]['minutes']===60, 'overnight tasks split correctly into daily totals');
check(TaskImport::save($worker, [$row])['skipped']===1 && countRows('tasks')===1, 'reimport matches saved tasks and skips them');
$bad = array_merge($row, ['date'=>'2026-02-30']);
$another = array_merge($row, ['name'=>'Other entry', 'project'=>'Other project']);
check(isset(TaskImport::save($worker, [$another, $bad])['invalid']) && countRows('tasks')===1 && countRows('projects')===1, 'invalid row prevents the entire batch from saving');
check(TaskImport::plan($worker, [array_merge($row,['user_email'=>'admin@example.com'])])['errors']===1, 'employees cannot import for another user');
check(TaskImport::save($admin, [array_merge($row,['user_email'=>'worker@example.com', 'name'=>'Admin imported'])])['imported']===1, 'admin can import for active employees');
foreach (['viewer@example.com', 'inactive@example.com', 'missing@example.com'] as $email) check(TaskImport::plan($admin, [array_merge($row,['user_email'=>$email])])['errors']===1, "reject invalid owner $email");
check(TaskImport::plan($worker, [array_merge($row,['project_owner_email'=>'admin@example.com'])])['errors']===1, 'employees cannot import other users projects');
$shared = array_merge($row, ['name'=>'Shared project task', 'user_email'=>'worker@example.com', 'project_owner_email'=>'admin@example.com']);
check(TaskImport::save($admin, [$shared])['projects_created']===1, 'admin can import a shared project with its original owner');
check(TaskImport::save($admin, [$shared])['skipped']===1, 'shared-project tasks reimport without duplication');
check((int)Database::one('SELECT created_by FROM projects WHERE id = (SELECT project_id FROM tasks WHERE name = ?)', ['Shared project task'])['created_by']===1, 'shared project keeps its administrator ownership');
try { TaskImport::plan($viewer, [$row]); check(false, 'viewer blocked'); } catch (ApiException $e) { check($e->status===403, 'viewer import is forbidden'); }
foreach (['date'=>[], 'start_time'=>123, 'notes'=>[], 'project_color'=>'bad', 'user_id'=>1] as $field=>$value) check(TaskImport::plan($worker, [array_merge($row,[$field=>$value])])['errors']===1, "invalid $field becomes a row error");
foreach ([[], ['key'=>$row], null] as $input) {
    try { TaskImport::plan($worker,$input); check(false,'invalid input blocked'); } catch (ApiException $e) { check($e->status===422,'empty/non-list batches rejected'); }
}
$largeBatch = [];
for ($i=1; $i<=1001; $i++) $largeBatch[] = array_merge($row, ['name'=>"Large batch task $i"]);
$largePlan = TaskImport::plan($worker, $largeBatch);
check($largePlan['ready']===1001 && $largePlan['errors']===0, 'preview accepts more than 500 tasks');
$largeResult = TaskImport::save($worker, $largeBatch);
check($largeResult['imported']===1001 && $largeResult['skipped']===0, 'save imports more than 500 tasks atomically');
check(TaskImport::save($worker, $largeBatch)['skipped']===1001, 'large reimports still skip duplicates');
$beforeTasks=countRows('tasks'); $beforeProjects=countRows('projects'); $beforeDays=countRows('task_day_hours');
db()->exec("CREATE TRIGGER fail_task BEFORE INSERT ON tasks WHEN NEW.name = 'Force failure' BEGIN SELECT RAISE(ABORT, 'test failure'); END;");
try {
    TaskImport::save($worker, [array_merge($row,['name'=>'Before failure','project'=>'Rollback project']), array_merge($row,['name'=>'Force failure'])]);
    check(false,'failure expected');
} catch (PDOException $e) {
    check(countRows('tasks')===$beforeTasks && countRows('projects')===$beforeProjects && countRows('task_day_hours')===$beforeDays, 'database failure rolls back tasks, projects and daily hours together');
}
echo "All task import tests passed.\n";
