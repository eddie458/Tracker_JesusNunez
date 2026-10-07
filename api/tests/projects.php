<?php
declare(strict_types=1);
// Disposable SQLite + real HTTP tests; never loads production/local .env.
$directory = sys_get_temp_dir().'/tracker-project-test-'.bin2hex(random_bytes(8));
mkdir($directory, 0700); mkdir($directory.'/sessions', 0700);
$pdo = new PDO('sqlite:'.$directory.'/fixture.sqlite');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->exec('CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, email TEXT, password_hash TEXT, role TEXT, is_active INTEGER DEFAULT 1);
CREATE TABLE user_login_events (id INTEGER PRIMARY KEY, user_id INTEGER, logged_in_at TEXT);
CREATE TABLE projects (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, color TEXT, created_by INTEGER, is_archived INTEGER DEFAULT 0, UNIQUE(created_by,name));');
$insert = $pdo->prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, 1)');
foreach ([[1,'Admin','admin'],[2,'Worker','employee'],[3,'Viewer','viewer']] as [$id,$name,$role]) {
    $insert->execute([$id,$name,strtolower($name).'@example.com',password_hash('TestOnly123!',PASSWORD_BCRYPT),$role]);
}
$pdo->exec("INSERT INTO projects VALUES (1,'Admin project','#0f766e',1,0),(2,'Worker project','#0284c7',2,0),(3,'Legacy viewer project','#475569',3,0)");
$socket = stream_socket_server('tcp://127.0.0.1:0',$errno,$errstr);
if (!$socket) throw new RuntimeException($errstr);
$port = (int)substr(strrchr(stream_socket_get_name($socket,false),':'),1); fclose($socket);
$token = bin2hex(random_bytes(24));
$server = proc_open([PHP_BINARY,'-S',"127.0.0.1:$port",__DIR__.'/user_fixture.php'],[['pipe','r'],['file',$directory.'/server.log','a'],['file',$directory.'/server.log','a']],$pipes,__DIR__,array_merge(getenv(),['TRACKER_USER_TEST_DIR'=>$directory,'TRACKER_USER_TEST_TOKEN'=>$token]));
$csrf = []; $checks = 0;
function projectRequest(string $method,string $path,string $client='admin',?array $body=null,?string $csrfOverride=null):array {
    global $port,$token,$directory,$csrf;
    $curl = curl_init("http://127.0.0.1:$port$path");
    curl_setopt_array($curl,[CURLOPT_CUSTOMREQUEST=>$method,CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>10,CURLOPT_COOKIEJAR=>"$directory/$client.cookies",CURLOPT_COOKIEFILE=>"$directory/$client.cookies",CURLOPT_HTTPHEADER=>["X-Test-Token: $token",'Content-Type: application/json','X-CSRF-Token: '.($csrfOverride??($csrf[$client]??''))]]);
    if ($body!==null) curl_setopt($curl,CURLOPT_POSTFIELDS,json_encode($body));
    $raw = curl_exec($curl); if ($raw===false) throw new RuntimeException(curl_error($curl));
    $status = curl_getinfo($curl,CURLINFO_RESPONSE_CODE); $curl = null;
    $data = json_decode($raw,true); if (isset($data['csrf_token'])) $csrf[$client] = $data['csrf_token'];
    return ['status'=>$status,'json'=>$data];
}
function projectCheck(bool $ok,string $message):void { global $checks; if (!$ok) throw new RuntimeException($message); $checks++; echo "PASS: $message\n"; }
function projectColor(int $id):string { global $pdo; return (string)$pdo->query('SELECT color FROM projects WHERE id='.$id)->fetchColumn(); }
try {
    for ($i=0;$i<50;$i++) { $ready=@fsockopen('127.0.0.1',$port); if ($ready) { fclose($ready); break; } usleep(100000); }
    foreach (['admin','worker','viewer'] as $client) projectCheck(projectRequest('POST','/api/auth/login',$client,['email'=>"$client@example.com",'password'=>'TestOnly123!'])['status']===200,"$client login");
    projectCheck(projectRequest('PUT','/api/projects/1','admin',['color'=>'#e11d48'])['status']===200 && projectColor(1)==='#e11d48','preset color saves');
    projectCheck(projectRequest('PUT','/api/projects/2','admin',['color'=>'#12AbCD'])['status']===200 && strtolower(projectColor(2))==='#12abcd','admin can save any custom color for another owner');
    projectCheck(projectRequest('PUT','/api/projects/2','worker',['color'=>'#123456'])['status']===200 && projectColor(2)==='#123456','owner can save a custom color');
    projectCheck(projectRequest('PUT','/api/projects/2','worker',['color'=>'#123456'])['status']===200,'saving the same color is safe');
    foreach (['red','#abc','#12345678','',null] as $color) projectCheck(projectRequest('PUT','/api/projects/2','admin',['color'=>$color])['status']===422 && projectColor(2)==='#123456','invalid color cannot overwrite saved value');
    projectCheck(projectRequest('PUT','/api/projects/1','worker',['color'=>'#ffffff'])['status']===403,'employee cannot edit another owner');
    projectCheck(projectRequest('PUT','/api/projects/2','viewer',['color'=>'#ffffff'])['status']===403,'viewers cannot edit other projects');
    projectCheck(projectRequest('PUT','/api/projects/3','viewer',['color'=>'#ffffff'])['status']===403,'viewer role remains read-only even for legacy-owned projects');
    projectCheck(projectRequest('PUT','/api/projects/999','admin',['color'=>'#ffffff'])['status']===404,'missing project returns 404');
    projectCheck(projectRequest('PUT','/api/projects/1','admin',['color'=>'#ffffff'],'bad')['status']===419,'saving requires CSRF');
    projectCheck(projectRequest('GET','/api/projects')['status']===200,'saved projects reload');
    echo "All $checks isolated project checks passed.\n";
} finally {
    if (is_resource($server)) { proc_terminate($server); proc_close($server); }
    foreach (glob($directory.'/sessions/*') as $file) unlink($file);
    rmdir($directory.'/sessions');
    foreach (glob($directory.'/*') as $file) unlink($file);
    rmdir($directory);
}
