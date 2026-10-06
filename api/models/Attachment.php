<?php
declare(strict_types=1);

class Attachment {
    public const MAX_BYTES = 10 * 1024 * 1024;
    public const MAX_TASK_BYTES = 100 * 1024 * 1024;
    private const METADATA = 'id, task_id, uploaded_by, original_name, mime_type, size_bytes, created_at';
    private const IMAGES = ['jpg'=>'image/jpeg', 'jpeg'=>'image/jpeg', 'png'=>'image/png', 'gif'=>'image/gif', 'webp'=>'image/webp'];
    private const OFFICE = ['docx'=>['word/document.xml','application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
        'xlsx'=>['xl/workbook.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
        'pptx'=>['ppt/presentation.xml','application/vnd.openxmlformats-officedocument.presentationml.presentation']];

    public static function maxBytes(): int {
        $limits = [self::MAX_BYTES];
        foreach (['upload_max_filesize', 'post_max_size'] as $setting) {
            $value = trim((string) ini_get($setting));
            $bytes = (float) $value;
            $suffix = strtolower(substr($value, -1));
            if ($suffix === 'g') $bytes *= 1024 ** 3;
            elseif ($suffix === 'm') $bytes *= 1024 ** 2;
            elseif ($suffix === 'k') $bytes *= 1024;
            if ($bytes > 0) $limits[] = (int) $bytes - ($setting === 'post_max_size' ? 65536 : 0);
        }
        return max(0, min($limits));
    }

    public static function taskFor(array $user, int $taskId, bool $write = false): array {
        $task = Task::find($taskId);
        if (!$task) throw new ApiException('Task not found', 404);
        if ($write) Auth::assertCanWrite($user, (int) $task['user_id']);
        else Auth::assertCanRead($user, (int) $task['user_id']);
        return $task;
    }

    public static function listFor(array $user, int $taskId): array {
        self::taskFor($user, $taskId);
        return Database::all('SELECT ' . self::METADATA . ' FROM task_attachments WHERE task_id = ? ORDER BY created_at, id', [$taskId]);
    }

    // Inspect actual bytes, never the MIME type supplied by the browser.
    public static function validateFile(string $filename, string $path): array {
        $filename = basename(str_replace('\\', '/', $filename));
        if (!mb_check_encoding($filename, 'UTF-8')) throw new ApiException('The filename must use UTF-8 text', 422);
        if (preg_match('/[\x00-\x1f\x7f:]/u', $filename)) throw new ApiException('The filename contains unsupported characters', 422);
        $filename = v_string($filename, 'filename', 1, 200);
        $size = filesize($path);
        if ($size === false || $size < 1) throw new ApiException('Empty files cannot be attached', 422);
        if ($size > self::MAX_BYTES) throw new ApiException('Each attachment must be 10 MB or smaller', 413);
        $ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($path);
        $valid = false;
        if (isset(self::IMAGES[$ext])) {
            $image = @getimagesize($path);
            $valid = $mime === self::IMAGES[$ext] && $image && ($image['mime'] ?? '') === $mime;
            if ($valid && ($image[0] * $image[1] > 40000000)) throw new ApiException('Photos must be 40 megapixels or smaller', 422);
        } elseif ($ext === 'pdf') {
            $handle = fopen($path, 'rb');
            $magic = fread($handle, 5); fclose($handle);
            $valid = $mime === 'application/pdf' && $magic === '%PDF-';
        } elseif (in_array($ext, ['txt', 'csv', 'md'], true)) {
            $text = file_get_contents($path);
            // Text evidence can legitimately contain code/HTML excerpts. It is
            // always downloaded as a file, never interpreted inline.
            $valid = strpos($text, "\0") === false && mb_check_encoding($text, 'UTF-8');
            if ($valid) $mime = 'text/plain';
        } elseif ($ext === 'rtf') {
            $handle = fopen($path, 'rb'); $magic = fread($handle, 5); fclose($handle);
            $valid = $magic === '{\\rtf' && in_array($mime, ['text/rtf','application/rtf','text/plain'], true);
            if ($valid) $mime = 'application/rtf';
        } elseif (in_array($ext, ['doc','xls','ppt'], true)) {
            $handle = fopen($path, 'rb'); $magic = fread($handle, 8); fclose($handle);
            $valid = $magic === hex2bin('d0cf11e0a1b11ae1') && in_array($mime, ['application/msword','application/vnd.ms-excel','application/vnd.ms-powerpoint','application/x-ole-storage','application/CDFV2','application/vnd.ms-office'], true);
            if ($valid) $mime = ['doc'=>'application/msword','xls'=>'application/vnd.ms-excel','ppt'=>'application/vnd.ms-powerpoint'][$ext];
        } elseif (isset(self::OFFICE[$ext]) || in_array($ext, ['odt','ods','odp'], true)) {
            $mime = self::validateOffice($path, $ext);
            $valid = true;
        }
        if (!$valid) throw new ApiException('Unsupported file or contents do not match the extension. Use JPG, PNG, GIF, WebP, PDF, TXT, CSV, MD, RTF, or Office documents.', 422);
        return ['original_name'=>$filename, 'mime_type'=>$mime, 'size_bytes'=>(int) $size];
    }

    private static function validateOffice(string $path, string $ext): string {
        if (!class_exists('ZipArchive')) throw new ApiException('Office uploads require the server PHP ZIP extension', 503);
        $zip = new ZipArchive();
        if ($zip->open($path) !== true) throw new ApiException('This is not a valid Office document', 422);
        try {
            if ($zip->numFiles > 4096) throw new ApiException('The document package is too complex', 422);
            $total = 0;
            for ($i=0; $i<$zip->numFiles; $i++) {
                $entry = $zip->statIndex($i); $name = $entry['name']; $total += $entry['size'];
                if ($total > 100 * 1024 * 1024 || preg_match('~(^[/\\\\]|(^|[/\\\\])\.\.([/\\\\]|$)|vbaProject\.bin$)~i', $name)) throw new ApiException('Unsafe or oversized Office document package', 422);
            }
            if (isset(self::OFFICE[$ext])) {
                [$entryName, $mime] = self::OFFICE[$ext];
                $types = $zip->statName('[Content_Types].xml');
                if (!$types || $types['size'] > 65536 || $zip->locateName($entryName) === false) throw new ApiException('Office contents do not match the file extension', 422);
                $xml = $zip->getFromName('[Content_Types].xml');
                if (stripos($xml, 'macroEnabled') !== false || stripos($xml, 'vbaProject') !== false || strpos($xml, $mime . '.main+xml') === false) throw new ApiException('Macro-enabled or mismatched Office documents are not supported', 422);
                return $mime;
            }
            $mime = ['odt'=>'application/vnd.oasis.opendocument.text', 'ods'=>'application/vnd.oasis.opendocument.spreadsheet', 'odp'=>'application/vnd.oasis.opendocument.presentation'][$ext];
            $info = $zip->statName('mimetype');
            if (!$info || $info['size'] > 100 || $zip->getFromName('mimetype') !== $mime || $zip->locateName('content.xml') === false) throw new ApiException('OpenDocument contents do not match the file extension', 422);
            return $mime;
        } finally { $zip->close(); }
    }

    public static function create(array $user, int $taskId, array $metadata, string $content): array {
        self::taskFor($user, $taskId, true);
        if (strlen($content) !== $metadata['size_bytes'] || strlen($content) > self::MAX_BYTES) throw new ApiException('Invalid attachment size', 422);
        $id = Database::transaction(function () use ($user, $taskId, $metadata, $content) {
            // Serialize uploads for a task so concurrent files cannot bypass its storage budget.
            Database::one('SELECT id FROM tasks WHERE id = ?' . (db()->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? ' FOR UPDATE' : ''), [$taskId]);
            $used = (int) Database::one('SELECT COALESCE(SUM(size_bytes), 0) AS bytes FROM task_attachments WHERE task_id = ?', [$taskId])['bytes'];
            if ($used + $metadata['size_bytes'] > self::MAX_TASK_BYTES) throw new ApiException('This task has reached its 100 MB evidence storage limit. Remove an attachment before adding more.', 422);
            return Database::insert('INSERT INTO task_attachments (task_id, uploaded_by, original_name, mime_type, size_bytes, content) VALUES (?, ?, ?, ?, ?, ?)',
                [$taskId, (int)$user['id'], $metadata['original_name'], $metadata['mime_type'], $metadata['size_bytes'], $content]);
        });
        return Database::one('SELECT ' . self::METADATA . ' FROM task_attachments WHERE id = ?', [$id]);
    }

    public static function getFor(array $user, int $id, bool $write = false, bool $content = false): array {
        $row = Database::one('SELECT ' . self::METADATA . ' FROM task_attachments WHERE id = ?', [$id]);
        if (!$row) throw new ApiException('Attachment not found', 404);
        self::taskFor($user, (int)$row['task_id'], $write);
        if ($content) $row['content'] = Database::one('SELECT content FROM task_attachments WHERE id = ?', [$id])['content'];
        return $row;
    }

    public static function remove(array $user, int $id): void {
        self::getFor($user, $id, true);
        Database::exec('DELETE FROM task_attachments WHERE id = ?', [$id]);
    }
}
