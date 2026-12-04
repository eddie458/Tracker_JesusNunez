<?php
declare(strict_types=1);
// Disposable SQLite + real HTTP tests for GET /api/stats/summary; never loads production/local .env.
$directory = sys_get_temp_dir().'/tracker-stats-test-'.bin2hex(random_bytes(8));
mkdir($directory, 0700); mkdir($directory.'/sessions', 0700);
$pdo = new PDO('sqlite:'.$directory.'/fixture.sqlite');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec('CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, email TEXT, password_hash TEXT, role TEXT, is_active INTEGER DEFAULT 1);
CREATE TABLE user_login_events (id INTEGER PRIMARY KEY, user_id INTEGER, logged_in_at TEXT);
CREATE TABLE viewer_assignments (id INTEGER PRIMARY KEY, viewer_id INTEGER, target_user_id INTEGER);
CREATE TABLE projects (id INTEGER PRIMARY KEY, name TEXT, color TEXT, created_by INTEGER, is_archived INTEGER DEFAULT 0);
CREATE TABLE task_day_hours (id INTEGER PRIMARY KEY, task_id INTEGER, user_id INTEGER, project_id INTEGER, work_date TEXT, minutes INTEGER);');
$insert = $pdo->prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, 1)');
foreach ([[1,'Admin','admin'],[2,'Worker','employee'],[3,'Viewer','viewer'],[4,'Other','employee']] as [$id,$name,$role]) {
    $insert->execute([$id,$name,strtolower($name).'@example.com',password_hash('TestOnly123!',PASSWORD_BCRYPT),$role]);
}
// The viewer may read the worker. The worker logged time on two projects and without one, over two
// weeks; another employee logged time on the first project.
$pdo->exec("INSERT INTO viewer_assignments VALUES (1,3,2);
INSERT INTO projects VALUES (1,'Client portal','#0f766e',2,0),(2,'Data pipeline','#4338ca',2,0);
INSERT INTO task_day_hours VALUES (1,1,2,1,'2026-11-30',120),(2,2,2,2,'2026-11-30',60),(3,3,2,1,'2026-12-01',90),
  (4,4,2,NULL,'2026-12-01',30),(5,5,2,2,'2026-12-08',45),(6,6,4,1,'2026-11-30',600)");
$socket = stream_socket_server('tcp://127.0.0.1:0',$errno,$errstr);
if (!$socket) throw new RuntimeException($errstr);
$port = (int)substr(strrchr(stream_socket_get_name($socket,false),':'),1); fclose($socket);
$token = bin2hex(random_bytes(24));
$server = proc_open([PHP_BINARY,'-S',"127.0.0.1:$port",__DIR__.'/user_fixture.php'],[['pipe','r'],['file',$directory.'/server.log','a'],['file',$directory.'/server.log','a']],$pipes,__DIR__,array_merge(getenv(),['TRACKER_USER_TEST_DIR'=>$directory,'TRACKER_USER_TEST_TOKEN'=>$token]));
$checks = 0;
function statsRequest(string $method,string $path,string $client,?array $body=null):array {
    global $port,$token,$directory;
    $curl = curl_init("http://127.0.0.1:$port$path");
    curl_setopt_array($curl,[CURLOPT_CUSTOMREQUEST=>$method,CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>10,CURLOPT_COOKIEJAR=>"$directory/$client.cookies",CURLOPT_COOKIEFILE=>"$directory/$client.cookies",CURLOPT_HTTPHEADER=>["X-Test-Token: $token",'Content-Type: application/json']]);
    if ($body!==null) curl_setopt($curl,CURLOPT_POSTFIELDS,json_encode($body));
    $raw = curl_exec($curl); if ($raw===false) throw new RuntimeException(curl_error($curl));
    $status = curl_getinfo($curl,CURLINFO_RESPONSE_CODE); $curl = null;
    return ['status'=>$status,'json'=>json_decode($raw,true),'raw'=>$raw];
}
function summary(string $client,string $query):array { return statsRequest('GET','/api/stats/summary?'.$query,$client); }
function statsCheck(bool $ok,string $message,string $detail=''):void { global $checks; if (!$ok) throw new RuntimeException("$message\n$detail"); $checks++; echo "PASS: $message\n"; }
// Minutes by row label, in the order the summary lists them.
function expectTotals(array $response,array $expected,string $message):void {
    $totals = array_map('intval',array_column($response['json']['rows'] ?? [],'minutes','label'));
    statsCheck($response['status']===200 && $totals===$expected,$message,"Got {$response['status']}: {$response['raw']}");
}
try {
    for ($i=0;$i<50;$i++) { $ready=@fsockopen('127.0.0.1',$port); if ($ready) { fclose($ready); break; } usleep(100000); }
    foreach (['admin','worker','viewer'] as $client) statsCheck(statsRequest('POST','/api/auth/login',$client,['email'=>"$client@example.com",'password'=>'TestOnly123!'])['status']===200,"$client login");
    expectTotals(summary('worker','group_by=project'),['Client portal'=>210,'Data pipeline'=>105,'(none)'=>30],'without a project, the totals cover every project');
    expectTotals(summary('worker','group_by=project&project_id=1'),['Client portal'=>210],'a project narrows the project totals');
    $daily = summary('worker','group_by=day&project_id=1');
    expectTotals($daily,['2026-11-30'=>120,'2026-12-01'=>90],'a project narrows the daily totals');
    statsCheck(array_values(array_unique(array_column($daily['json']['stacked'],'project')))===['Client portal'],'a project narrows the stacked data',$daily['raw']);
    expectTotals(summary('worker','group_by=week&project_id=2'),['2026-11-30'=>60,'2026-12-08'=>45],'a project narrows the weekly totals');
    expectTotals(summary('worker','group_by=day&project_id=1&from=2026-12-01&to=2026-12-31'),['2026-12-01'=>90],'a project and dates narrow together');
    expectTotals(summary('admin','user_id=2&group_by=project&project_id=1'),['Client portal'=>210],"an admin can narrow a person's totals to a project");
    expectTotals(summary('admin','group_by=project&project_id=1'),['Client portal'=>810],"with no person chosen, an admin's project totals count everyone");
    expectTotals(summary('viewer','user_id=2&group_by=day&project_id=1'),['2026-11-30'=>120,'2026-12-01'=>90],'a viewer can narrow an assigned person to a project');
    foreach (['viewer','worker'] as $client) statsCheck(summary($client,'user_id=4&project_id=1')['status']===403,"a project doesn't let the $client read someone else's totals");
    foreach (['abc','1.5',''] as $value) statsCheck(summary('worker','project_id='.$value)['status']===422,"project_id \"$value\" is refused");
    echo "All $checks isolated stats checks passed.\n";
} finally {
    if (is_resource($server)) { proc_terminate($server); proc_close($server); }
    foreach (glob($directory.'/sessions/*') as $file) unlink($file);
    rmdir($directory.'/sessions');
    foreach (glob($directory.'/*') as $file) unlink($file);
    rmdir($directory);
}
