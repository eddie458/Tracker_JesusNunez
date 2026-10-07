<?php
declare(strict_types=1);
require __DIR__.'/../core/ApiException.php';
require __DIR__.'/../helpers/validation.php';
require __DIR__.'/../models/Attachment.php';
// Real multipart/HTTP tests against a disposable SQLite database, not api/.env.
$testDirectory = sys_get_temp_dir().'/tracker-evidence-test-'.bin2hex(random_bytes(8));
mkdir($testDirectory,0700);
$testDatabase = $testDirectory.'/fixture.sqlite';
$testPdo = new PDO('sqlite:'.$testDatabase);
$testPdo->setAttribute(PDO::ATTR_ERRMODE,PDO::ERRMODE_EXCEPTION);
$testPdo->exec('PRAGMA foreign_keys=ON;
 CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, email TEXT, role TEXT, is_active INTEGER);
 CREATE TABLE projects (id INTEGER PRIMARY KEY, name TEXT, color TEXT);
 CREATE TABLE tasks (id INTEGER PRIMARY KEY, user_id INTEGER, project_id INTEGER, name TEXT);
 CREATE TABLE viewer_assignments (viewer_id INTEGER, target_user_id INTEGER);
 CREATE TABLE task_attachments (id INTEGER PRIMARY KEY AUTOINCREMENT, task_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE, uploaded_by INTEGER REFERENCES users(id), original_name TEXT, mime_type TEXT, size_bytes INTEGER, content BLOB, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
 INSERT INTO users VALUES (1,"Employee","one@example.com","employee",1),(2,"Other employee","two@example.com","employee",1),(3,"Assigned viewer","viewer@example.com","viewer",1),(4,"Other viewer","other@example.com","viewer",1),(5,"Admin","admin@example.com","admin",1);
 INSERT INTO tasks VALUES (1,1,NULL,"Evidence test"),(2,2,NULL,"Other task");
 INSERT INTO viewer_assignments VALUES (3,1);');
$testPdo->exec("ALTER TABLE users ADD COLUMN password_hash TEXT DEFAULT 'fixture'");
$photo = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lAAAAABJRU5ErkJggg==');
file_put_contents($testDirectory.'/photo.png',$photo);
file_put_contents($testDirectory.'/notes.txt',"Evidence notes, Unicode: diseño\nSecond line.");
file_put_contents($testDirectory.'/report.pdf',"%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n");
file_put_contents($testDirectory.'/spoof.pdf','<?php echo "not a PDF";');
file_put_contents($testDirectory.'/script.php','<?php echo "unsafe";');
file_put_contents($testDirectory.'/empty.txt','');
file_put_contents($testDirectory.'/large.txt',str_repeat('a',11*1024*1024));
foreach (['valid','invalid','macro'] as $kind) {
    $zip=new ZipArchive(); $zip->open($testDirectory."/$kind.docx",ZipArchive::CREATE);
    if ($kind!=='invalid') $zip->addFromString('[Content_Types].xml','<?xml version="1.0"?><Types><Override ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    $zip->addFromString('word/document.xml','<document/>');
    if ($kind==='macro') $zip->addFromString('word/vbaProject.bin','macro');
    $zip->close();
}
$socket=stream_socket_server('tcp://127.0.0.1:0',$errno,$errstr);
if (!$socket) throw new RuntimeException($errstr);
$port=(int)substr(strrchr(stream_socket_get_name($socket,false),':'),1); fclose($socket);
$token=bin2hex(random_bytes(24));
$environment=array_merge(getenv(),['TRACKER_EVIDENCE_TEST_DB'=>$testDatabase,'TRACKER_EVIDENCE_TEST_TOKEN'=>$token]);
$server=proc_open([PHP_BINARY,'-d','upload_max_filesize=10M','-d','post_max_size=12M','-S',"127.0.0.1:$port",__DIR__.'/attachment_fixture.php'],[['pipe','r'],['file',$testDirectory.'/server.log','a'],['file',$testDirectory.'/server.log','a']],$pipes,__DIR__,$environment);
function check(bool $condition,string $message):void { if (!$condition) throw new RuntimeException($message); echo "PASS: $message\n"; }
function request(string $method,string $path,int $user=1,?string $file=null,?string $filename=null,?string $csrf=null):array {
    global $port,$token,$testDirectory;
    $curl=curl_init("http://127.0.0.1:$port$path");
    curl_setopt_array($curl,[CURLOPT_CUSTOMREQUEST=>$method,CURLOPT_RETURNTRANSFER=>true,CURLOPT_HEADER=>true,CURLOPT_TIMEOUT=>15,CURLOPT_HTTPHEADER=>["X-Test-Token: $token","X-Test-User: $user",'X-CSRF-Token: '.($csrf??$token)]]);
    if ($file) curl_setopt($curl,CURLOPT_POSTFIELDS,['file'=>new CURLFile($testDirectory.'/'.$file,'application/octet-stream',$filename??$file)]);
    $raw=curl_exec($curl);
    if ($raw===false) throw new RuntimeException(curl_error($curl));
    $length=curl_getinfo($curl,CURLINFO_HEADER_SIZE); $status=curl_getinfo($curl,CURLINFO_RESPONSE_CODE);
    $body=substr($raw,$length); $curl=null;
    return ['status'=>$status,'headers'=>substr($raw,0,$length),'body'=>$body,'json'=>json_decode($body,true)];
}
try {
    for ($i=0;$i<50;$i++) { $ready=@fsockopen('127.0.0.1',$port); if ($ready) { fclose($ready); break; } usleep(100000); }
    check(request('GET','/api/attachments/limits')['json']['max_file_bytes']===10*1024*1024,'server reports the 10 MB file limit');
    $uploaded=request('POST','/api/tasks/1/attachments',1,'photo.png');
    check($uploaded['status']===201 && $uploaded['json']['attachment']['is_image']===true,'real multipart photo upload succeeds');
    $id=$uploaded['json']['attachment']['id'];
    check(!isset($uploaded['json']['attachment']['content']),'upload response never exposes blob data');
    $download=request('GET',"/api/attachments/$id/download");
    check($download['status']===200 && $download['body']===$photo,'download preserves the exact original photo bytes');
    check(stripos($download['headers'],'Content-Disposition: attachment')!==false && stripos($download['headers'],'X-Content-Type-Options: nosniff')!==false,'downloads are forced attachments with nosniff');
    check(request('GET',"/api/attachments/$id/preview")['body']===$photo,'photo preview works');
    check(request('GET',"/api/attachments/$id/download",2)['status']===403,'other employees cannot download evidence');
    check(request('GET','/api/tasks/1/attachments',2)['status']===403,'other employees cannot list evidence');
    check(request('POST','/api/tasks/1/attachments',2,'notes.txt')['status']===403,'other employees cannot upload evidence');
    check(request('GET',"/api/attachments/$id/download",3)['status']===200,'assigned viewers can download evidence');
    check(request('POST','/api/tasks/1/attachments',3,'notes.txt')['status']===403,'viewers cannot upload evidence');
    check(request('DELETE',"/api/attachments/$id",3)['status']===403,'viewers cannot remove evidence');
    check(request('GET',"/api/attachments/$id/download",4)['status']===403,'unassigned viewers cannot download evidence');
    check(request('GET',"/api/attachments/$id/download",0)['status']===401,'anonymous downloads are forbidden');
    check(request('POST','/api/tasks/1/attachments',1,'notes.txt',null,'bad-token')['status']===419,'uploads require CSRF protection');
    foreach (['notes.txt','report.pdf','valid.docx'] as $file) check(request('POST','/api/tasks/1/attachments',1,$file)['status']===201,"accepts $file with content validation");
    $pdfRow=request('GET','/api/tasks/1/attachments')['json']['attachments'][2];
    check(request('GET','/api/attachments/'.$pdfRow['id'].'/preview')['status']===422,'documents cannot execute/render inline');
    foreach (['spoof.pdf','script.php','empty.txt','invalid.docx','macro.docx'] as $file) check(request('POST','/api/tasks/1/attachments',1,$file)['status']===422,"rejects $file");
    check(request('POST','/api/tasks/1/attachments',1,'notes.txt','bad:name.txt')['status']===422,'rejects unsafe filenames');
    try { Attachment::validateFile("bad\r\nname.txt",$testDirectory.'/notes.txt'); check(false,'unsafe filename rejected'); }
    catch(ApiException $e) { check($e->status===422,'validator rejects header-injection filenames'); }
    check(request('POST','/api/tasks/1/attachments',1,'large.txt')['status']===413,'PHP and API reject oversized uploads');
    check(request('DELETE',"/api/attachments/$id",2)['status']===403,'other employees cannot delete evidence');
    check(request('DELETE',"/api/attachments/$id",1,null,null,'bad-token')['status']===419,'removal requires CSRF protection');
    check(request('DELETE',"/api/attachments/$id",5)['status']===204,'administrator can remove evidence');
    check(request('GET',"/api/attachments/$id/download")['status']===404,'removed evidence is no longer accessible');
    $testPdo->exec("INSERT INTO task_attachments (task_id,uploaded_by,original_name,mime_type,size_bytes,content) VALUES (1,1,'quota.txt','text/plain',104857600,'x')");
    check(request('POST','/api/tasks/1/attachments',1,'notes.txt')['status']===422,'per-task storage budget is enforced');
    check(request('DELETE','/api/tasks/1',1)['status']===204 && (int)$testPdo->query('SELECT COUNT(*) FROM task_attachments')->fetchColumn()===0,'deleting a task removes its evidence bytes and metadata atomically');
    echo "All isolated attachment HTTP tests passed.\n";
} finally {
    proc_terminate($server); proc_close($server); $testPdo=null;
    // Only this script's exact generated fixture files are removed, never app data.
    foreach (scandir($testDirectory) as $name) if ($name!=='.' && $name!=='..') unlink($testDirectory.'/'.$name);
    rmdir($testDirectory);
}
