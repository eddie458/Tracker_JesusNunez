<?php
declare(strict_types=1);
// Isolated real HTTP/session tests. Never loads api/.env or changes real accounts.
$testDirectory = sys_get_temp_dir().'/tracker-user-test-'.bin2hex(random_bytes(8));
mkdir($testDirectory, 0700); mkdir($testDirectory.'/sessions', 0700);
$pdo = new PDO('sqlite:'.$testDirectory.'/fixture.sqlite');
$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
$pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
$pdo->exec('PRAGMA foreign_keys=ON;
 CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, email TEXT UNIQUE COLLATE NOCASE, password_hash TEXT, role TEXT, is_active INTEGER DEFAULT 1, created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE viewer_assignments (id INTEGER PRIMARY KEY AUTOINCREMENT, viewer_id INTEGER REFERENCES users(id), target_user_id INTEGER REFERENCES users(id), UNIQUE(viewer_id,target_user_id));
 CREATE TABLE user_login_events (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER REFERENCES users(id), logged_in_at TEXT);
 CREATE INDEX idx_login_user_id ON user_login_events(user_id,id);');
$insert = $pdo->prepare('INSERT INTO users (id,name,email,password_hash,role,is_active) VALUES (?,?,?,?,?,?)');
foreach ([[1,'Admin','admin@example.com','admin',1],[2,'Other admin','other@example.com','admin',1],[3,'Employee','worker@example.com','employee',1],[4,'Viewer','viewer@example.com','viewer',1],[5,'Other viewer','viewer2@example.com','viewer',1],[6,'Inactive','inactive@example.com','employee',0]] as [$id,$name,$email,$role,$active]) $insert->execute([$id,$name,$email,password_hash('TestOnly123!',PASSWORD_BCRYPT),$role,$active]);
$pdo->exec('INSERT INTO viewer_assignments(viewer_id,target_user_id) VALUES (4,3)');
$socket=stream_socket_server('tcp://127.0.0.1:0',$errno,$errstr);
if (!$socket) throw new RuntimeException($errstr);
$port=(int)substr(strrchr(stream_socket_get_name($socket,false),':'),1); fclose($socket);
$token=bin2hex(random_bytes(24));
$environment=array_merge(getenv(),['TRACKER_USER_TEST_DIR'=>$testDirectory,'TRACKER_USER_TEST_TOKEN'=>$token]);
$server=proc_open([PHP_BINARY,'-S',"127.0.0.1:$port",__DIR__.'/user_fixture.php'],[['pipe','r'],['file',$testDirectory.'/server.log','a'],['file',$testDirectory.'/server.log','a']],$pipes,__DIR__,$environment);
$csrf=[]; $checks=0;
function check(bool $condition,string $message):void { global $checks; if (!$condition) throw new RuntimeException($message); $checks++; echo "PASS: $message\n"; }
function request(string $method,string $path,string $client='admin',?array $body=null,?string $csrfOverride=null,bool $legacy=false):array {
    global $port,$token,$testDirectory,$csrf;
    $curl=curl_init("http://127.0.0.1:$port$path");
    curl_setopt_array($curl,[CURLOPT_CUSTOMREQUEST=>$method,CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>15,CURLOPT_COOKIEJAR=>$testDirectory."/$client.cookies",CURLOPT_COOKIEFILE=>$testDirectory."/$client.cookies",CURLOPT_HTTPHEADER=>["X-Test-Token: $token",'Content-Type: application/json','X-Test-Legacy: '.($legacy?'1':'0'),'X-CSRF-Token: '.($csrfOverride??($csrf[$client]??''))]]);
    if ($body!==null) curl_setopt($curl,CURLOPT_POSTFIELDS,json_encode($body));
    $raw=curl_exec($curl); if ($raw===false) throw new RuntimeException(curl_error($curl));
    $status=curl_getinfo($curl,CURLINFO_RESPONSE_CODE); $curl=null;
    $data=json_decode($raw,true);
    if (isset($data['csrf_token'])) $csrf[$client]=$data['csrf_token'];
    return ['status'=>$status,'json'=>$data,'body'=>$raw];
}
function login(string $client,string $email,string $password='TestOnly123!'):array { return request('POST','/api/auth/login',$client,['email'=>$email,'password'=>$password]); }
function row(int $id):array { global $pdo; $stmt=$pdo->prepare('SELECT * FROM users WHERE id=?'); $stmt->execute([$id]); return $stmt->fetch(); }
function loginCount(int $id):int { global $pdo; $stmt=$pdo->prepare('SELECT COUNT(*) FROM user_login_events WHERE user_id=?'); $stmt->execute([$id]); return (int)$stmt->fetchColumn(); }
try {
    for ($i=0;$i<50;$i++) { $ready=@fsockopen('127.0.0.1',$port); if ($ready) { fclose($ready); break; } usleep(100000); }
    check(login('admin','admin@example.com')['status']===200 && loginCount(1)===1,'successful login is recorded');
    check(!isset(request('GET','/api/auth/me')['json']['user']['password_hash']),'auth never exposes password hashes');
    check(loginCount(1)===1,'session restoration does not create a sign-in event');
    check(login('bad','admin@example.com','WrongPassword')['status']===401 && loginCount(1)===1,'failed logins are not recorded');
    check(login('bad','Admin')['status']===422,'display names cannot be used to sign in');
    check(login('bad','inactive@example.com')['status']===401 && loginCount(6)===0,'inactive accounts cannot log in');
    $time=$pdo->query('SELECT logged_in_at FROM user_login_events WHERE user_id=1')->fetchColumn();
    check(abs(time()-strtotime($time.' UTC'))<10,'login timestamps are stored in UTC');
    check(login('worker','worker@example.com')['status']===200 && login('viewer','viewer@example.com')['status']===200,'employees and viewers can sign in');
    check(request('GET','/api/users/3/logins','anonymous')['status']===401,'anonymous visitors cannot read login history');
    foreach (['worker','viewer'] as $client) {
        check(request('GET','/api/users/3/logins',$client)['status']===403,"$client cannot read other login history");
        check(request('GET','/api/users/4/viewer-targets',$client)['status']===403,"$client cannot read admin viewer settings");
    }
    check(request('PUT','/api/users/3','worker',['role'=>'admin'])['status']===403,'employees cannot escalate their role');
    check(request('PUT','/api/users/4','viewer',['viewer_target_ids'=>[1]])['status']===403,'viewers cannot grant themselves access');
    check(request('PUT','/api/users/2','worker',['name'=>'Unauthorized'])['status']===403,'employees cannot edit other users');
    check(request('PUT','/api/users/3','admin',['name'=>'No CSRF'], 'bad')['status']===419,'user edits require CSRF protection');
    $listed=request('GET','/api/users');
    check($listed['status']===200 && !str_contains($listed['body'],'password_hash'),'admin list includes public data only');
    $adminRow=array_values(array_filter($listed['json']['users'],fn($u)=>(int)$u['id']===1))[0];
    check((int)$adminRow['login_count']===1 && $adminRow['last_login_at']===$time,'admin list shows last login and count');
    check(request('PUT','/api/users/3','admin',['email'=>'ADMIN@example.com'])['status']===409,'duplicate email is rejected');
    check(request('PUT','/api/users/999','admin',['name'=>'Missing'])['status']===404,'editing a missing user returns 404');
    foreach (['short',str_repeat('é',37),"password\0invalid"] as $password) check(request('PUT','/api/users/3','admin',['password'=>$password])['status']===422,'invalid reset password is rejected');
    check(request('PUT','/api/users/1','admin',['role'=>'employee'])['status']===422 && request('PUT','/api/users/1','admin',['is_active'=>false])['status']===422,'administrator self-lockout is blocked');
    check(request('PUT','/api/users/3','admin',['is_active'=>'false'])['status']===422,'active status rejects misleading string values');
    $updated=request('PUT','/api/users/3','admin',['name'=>'Renamed worker','email'=>'RENAMED@example.com','password'=>'NewTestOnly123!','role'=>'employee','is_active'=>true]);
    check($updated['status']===200 && row(3)['email']==='renamed@example.com' && row(3)['name']==='Renamed worker' && password_verify('NewTestOnly123!',row(3)['password_hash']),'admin profile and password changes save together');
    check(!isset($updated['json']['user']['password_hash']),'saved settings never return the password hash');
    check(request('GET','/api/auth/me','worker')['status']===401,'password reset invalidates existing sessions');
    check(login('worker','renamed@example.com','TestOnly123!')['status']===401 && login('worker','renamed@example.com','NewTestOnly123!')['status']===200,'new email/password works and old password fails');
    check(request('PUT','/api/users/4','admin',['viewer_target_ids'=>[1,2,2]])['status']===200,'viewer access can be replaced with multiple accounts');
    check(count(request('GET','/api/users/4/viewer-targets')['json']['targets'])===2,'duplicate target IDs are de-duplicated');
    check(count(request('GET','/api/viewer-assignments/mine','viewer')['json']['targets'])===2,'viewer sees the updated assignments immediately');
    check(request('GET','/api/users/3','viewer')['status']===403 && request('GET','/api/users/1','viewer')['status']===200,'read access is limited to selected accounts');
    foreach ([[4],[5],[6],[999],['1']] as $targets) check(in_array(request('PUT','/api/users/4','admin',['name'=>'Should not save','viewer_target_ids'=>$targets])['status'],[422,404],true) && row(4)['name']==='Viewer','invalid target prevents all profile changes');
    check(request('PUT','/api/users/3','admin',['viewer_target_ids'=>[1]])['status']===422,'non-viewers cannot receive viewer permissions');
    check(request('PUT','/api/users/4','admin',['viewer_target_ids'=>[]])['status']===200 && count(request('GET','/api/viewer-assignments/mine','viewer')['json']['targets'])===0,'all viewer access can be revoked');
    check(request('POST','/api/viewer-assignments','admin',['viewer_id'=>4,'target_user_id'=>5])['status']===422,'legacy grant endpoint rejects viewer targets');
    check(request('POST','/api/viewer-assignments','admin',['viewer_id'=>4,'target_user_id'=>3])['status']===201,'legacy access section can still grant valid targets');
    check(request('PUT','/api/users/3','admin',['role'=>'viewer','viewer_target_ids'=>[1]])['status']===200 && count(request('GET','/api/users/3/viewers')['json']['viewers'])===0,'switching to viewer removes incompatible incoming grants');
    check(request('PUT','/api/users/3','admin',['role'=>'employee'])['status']===200 && count(request('GET','/api/users/3/viewer-targets')['json']['targets'])===0,'switching away from viewer removes outgoing grants');
    $before=row(4);
    $pdo->exec("CREATE TRIGGER fail_assignment BEFORE INSERT ON viewer_assignments WHEN NEW.target_user_id=2 BEGIN SELECT RAISE(ABORT,'test failure'); END;");
    check(request('PUT','/api/users/4','admin',['name'=>'Rollback','password'=>'Rollback123!','viewer_target_ids'=>[1,2]])['status']===500 && row(4)['name']===$before['name'] && row(4)['password_hash']===$before['password_hash'] && count(request('GET','/api/users/4/viewer-targets')['json']['targets'])===0,'database failure rolls back profile, password, and permissions');
    $pdo->exec('DROP TRIGGER fail_assignment');
    check(login('admin_old','admin@example.com')['status']===200,'second administrator session starts');
    check(request('PUT','/api/users/1','admin',['password'=>'AdminReset123!'])['status']===200 && request('GET','/api/auth/me','admin')['status']===200 && request('GET','/api/auth/me','admin_old')['status']===401,'self reset retains the current session and revokes other sessions');
    check(login('legacy','admin@example.com','AdminReset123!')['status']===200 && request('GET','/api/auth/me','legacy',null,null,true)['status']===401,'legacy sessions without credential tracking must reauthenticate');
    $insertLogin=$pdo->prepare('INSERT INTO user_login_events(user_id,logged_in_at) VALUES (1,?)');
    for ($i=0;$i<105;$i++) $insertLogin->execute(['2026-10-01 12:00:00']);
    $seen=[]; $cursor=null; $pages=0;
    do { $page=request('GET','/api/users/1/logins'.($cursor?'?before='.$cursor:''))['json']; check(count($page['logins'])<=50,'history page is bounded to 50 records'); foreach ($page['logins'] as $entry) $seen[]=(int)$entry['id']; $cursor=$page['next_cursor']; $pages++; } while($cursor && $pages<10);
    $sorted=$seen; rsort($sorted);
    check(count($seen)===loginCount(1) && count(array_unique($seen))===count($seen) && $sorted===$seen,'history pagination includes every login once, newest first');
    check(request('GET','/api/users/1/logins?before=0')['status']===422 && request('GET','/api/users/999/logins')['status']===404,'invalid cursor and missing login-history user are rejected');
    check(request('DELETE','/api/users/2')['status']===200 && (int)row(2)['is_active']===0 && request('DELETE','/api/users/1')['status']===422,'deactivation works without allowing self-lockout');
    echo "All $checks isolated user administration checks passed.\n";
} finally {
    if (is_resource($server)) { proc_terminate($server); proc_close($server); }
    foreach (glob($testDirectory.'/sessions/*') as $file) unlink($file);
    rmdir($testDirectory.'/sessions');
    foreach (glob($testDirectory.'/*') as $file) unlink($file);
    rmdir($testDirectory);
}
