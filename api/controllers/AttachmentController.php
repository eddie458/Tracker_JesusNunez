<?php
declare(strict_types=1);

class AttachmentController {
    public function limits(Request $req): void {
        Auth::require();
        Response::json(['max_file_bytes'=>Attachment::maxBytes(), 'max_task_bytes'=>Attachment::MAX_TASK_BYTES]);
    }

    public function index(Request $req): void {
        $rows = Attachment::listFor(Auth::require(), v_int($req->params['id'], 'task_id'));
        Response::json(['attachments'=>array_map([$this,'shape'], $rows)]);
    }

    public function store(Request $req): void {
        $user = Auth::requireRole(['admin','employee']);
        $taskId = v_int($req->params['id'], 'task_id');
        Attachment::taskFor($user, $taskId, true);
        $file = $_FILES['file'] ?? null;
        if (!$file || !is_array($file) || is_array($file['name'] ?? null)) throw new ApiException('Choose one file to upload', 422);
        $error = $file['error'] ?? UPLOAD_ERR_NO_FILE;
        if (in_array($error, [UPLOAD_ERR_INI_SIZE,UPLOAD_ERR_FORM_SIZE], true)) throw new ApiException('The file exceeds the server upload size limit', 413);
        if ($error !== UPLOAD_ERR_OK) throw new ApiException('The file could not be uploaded. Please select it again.', 422);
        if (!is_uploaded_file($file['tmp_name'])) throw new ApiException('Invalid upload', 422);
        if (filesize($file['tmp_name']) > Attachment::maxBytes()) throw new ApiException('The file exceeds the server upload size limit', 413);
        $metadata = Attachment::validateFile($file['name'], $file['tmp_name']);
        $content = file_get_contents($file['tmp_name']);
        if ($content === false) throw new ApiException('Could not read the uploaded file', 500);
        $row = Attachment::create($user, $taskId, $metadata, $content);
        Response::json(['attachment'=>$this->shape($row)], 201);
    }

    public function download(Request $req): void { $this->send($req, false); }
    public function preview(Request $req): void { $this->send($req, true); }
    private function send(Request $req, bool $inline): void {
        $row = Attachment::getFor(Auth::require(), v_int($req->params['id'], 'attachment_id'), false, true);
        if ($inline && !in_array($row['mime_type'], ['image/jpeg','image/png','image/gif','image/webp'], true)) throw new ApiException('Only photos can be previewed. Download this file to view it.', 422);
        $fallback = preg_replace('/[^a-zA-Z0-9._ -]/', '_', $row['original_name']);
        header('Content-Type: ' . ($inline ? $row['mime_type'] : 'application/octet-stream'));
        header('Content-Disposition: ' . ($inline ? 'inline' : 'attachment') . '; filename="' . $fallback . '"; filename*=UTF-8\'\'' . rawurlencode($row['original_name']));
        header('Content-Length: ' . strlen($row['content']));
        header('X-Content-Type-Options: nosniff');
        header("Content-Security-Policy: default-src 'none'; sandbox");
        header('Cache-Control: private, no-store');
        header('Cross-Origin-Resource-Policy: same-origin');
        session_write_close();
        echo $row['content']; exit;
    }

    public function destroy(Request $req): void {
        $user = Auth::requireRole(['admin','employee']);
        Attachment::remove($user, v_int($req->params['id'], 'attachment_id'));
        Response::noContent();
    }

    private function shape(array $row): array {
        return ['id'=>(int)$row['id'], 'task_id'=>(int)$row['task_id'], 'name'=>$row['original_name'],
            'mime_type'=>$row['mime_type'], 'size_bytes'=>(int)$row['size_bytes'], 'created_at'=>$row['created_at'],
            'is_image'=>in_array($row['mime_type'], ['image/jpeg','image/png','image/gif','image/webp'], true),
            'download_url'=>'/api/attachments/' . $row['id'] . '/download', 'preview_url'=>'/api/attachments/' . $row['id'] . '/preview'];
    }
}
