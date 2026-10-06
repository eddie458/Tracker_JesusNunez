<?php
declare(strict_types=1);

// Shared server-side validation for preview and atomic import.
class TaskImport {
    public static function validateRow(array $row): array {
        $allowed = ['name', 'date', 'start_time', 'end_time', 'project', 'notes', 'user_email', 'project_color', 'project_owner_email'];
        foreach ($row as $field => $value) {
            if (!in_array($field, $allowed, true)) throw new ApiException("Unknown field: $field", 422);
            if ($value !== null && !is_string($value)) throw new ApiException("$field must be a string", 422);
        }
        $name = v_string($row['name'] ?? null, 'name', 1, 200);
        $date = v_date($row['date'] ?? '', 'date');
        $start = v_time($row['start_time'] ?? '', 'start_time');
        $end = v_time($row['end_time'] ?? '', 'end_time');
        $notes = $row['notes'] ?? null;
        $notes = ($notes === null || $notes === '') ? null : v_string($notes, 'notes', 1, 5000);
        $project = $row['project'] ?? '';
        $project = ($project === null || $project === '') ? '' : v_string($project, 'project', 1, 120);
        $email = $row['user_email'] ?? '';
        $email = ($email === null || $email === '') ? '' : v_email($email);
        $projectEmail = $row['project_owner_email'] ?? '';
        $projectEmail = ($projectEmail === null || $projectEmail === '') ? '' : v_email($projectEmail);
        if ($project === '' && $projectEmail !== '') throw new ApiException('project_owner_email requires a project name', 422);
        $color = $row['project_color'] ?? '';
        $color = $color === '' ? '#0f766e' : v_color($color);
        $times = Task::buildDatetimes($date, $start, $end);
        return array_merge($times, ['name' => $name, 'date' => $date, 'start_time' => $start,
            'end_time' => $end, 'notes' => $notes, 'project' => $project, 'project_color' => $color, 'user_email' => $email, 'project_owner_email' => $projectEmail]);
    }

    public static function plan(array $user, $input): array {
        if (!in_array($user['role'], ['admin', 'employee'], true)) throw new ApiException('Forbidden', 403);
        if (!is_array($input) || count($input) < 1 || array_keys($input) !== range(0, count($input) - 1)) {
            throw new ApiException('Import a list containing at least one task', 422);
        }
        $plan = ['rows' => [], 'errors' => 0, 'duplicates' => 0, 'ready' => 0, 'new_projects' => []];
        $owners = []; $projects = []; $seen = [];
        foreach ($input as $index => $raw) {
            $row = ['row' => $index + 1, 'name' => is_array($raw) && is_string($raw['name'] ?? null) ? $raw['name'] : '', 'status' => 'ready'];
            try {
                if (!is_array($raw)) throw new ApiException('Task must be an object', 422);
                $task = self::validateRow($raw);
                $email = $task['user_email'] ?: strtolower($user['email']);
                if ($user['role'] !== 'admin' && $email !== strtolower($user['email'])) throw new ApiException('You can only import tasks for your own account', 403);
                if (!array_key_exists($email, $owners)) {
                    $owners[$email] = Database::one('SELECT id, name, email, role, is_active FROM users WHERE email = ?', [$email]);
                }
                $owner = $owners[$email];
                if (!$owner || !(int) $owner['is_active'] || $owner['role'] === 'viewer') throw new ApiException('Task owner must be an active employee or administrator', 422);
                $task['user_id'] = (int) $owner['id'];
                $task['user_email'] = $owner['email'];
                Auth::assertCanWrite($user, $task['user_id']);
                $projectOwner = $owner;
                if ($task['project_owner_email'] !== '') {
                    $projectEmail = $task['project_owner_email'];
                    if ($user['role'] !== 'admin' && $projectEmail !== strtolower($user['email'])) throw new ApiException('You can only import projects for your own account', 403);
                    if (!array_key_exists($projectEmail, $owners)) $owners[$projectEmail] = Database::one('SELECT id, name, email, role, is_active FROM users WHERE email = ?', [$projectEmail]);
                    $projectOwner = $owners[$projectEmail];
                    if (!$projectOwner || !(int) $projectOwner['is_active'] || $projectOwner['role'] === 'viewer') throw new ApiException('Project owner must be an active employee or administrator', 422);
                }
                $task['project_owner_id'] = (int) $projectOwner['id'];
                $projectKey = $task['project_owner_id'] . ':' . mb_strtolower($task['project']);
                $project = null;
                if ($task['project'] !== '') {
                    if (!array_key_exists($projectKey, $projects)) {
                        $projects[$projectKey] = Database::one('SELECT id FROM projects WHERE created_by = ? AND name = ?', [$task['project_owner_id'], $task['project']]);
                    }
                    $project = $projects[$projectKey];
                }
                $pid = $project ? (int) $project['id'] : null;
                // Compare the entry's content, not database IDs from an export.
                $fingerprint = json_encode([$task['user_id'], $task['name'], $task['start'], $task['end'],
                    $task['project'] === '' ? null : ($pid ?? $projectKey), $task['notes']]);
                $duplicate = isset($seen[$fingerprint]);
                if (!$duplicate && ($task['project'] === '' || $pid !== null)) {
                    $duplicate = (bool) Database::one(
                        'SELECT id FROM tasks WHERE user_id = ? AND name = ? AND start_datetime = ? AND end_datetime = ? AND (project_id = ? OR (project_id IS NULL AND ? IS NULL)) AND (notes = ? OR (notes IS NULL AND ? IS NULL)) LIMIT 1',
                        [$task['user_id'], $task['name'], $task['start'], $task['end'], $pid, $pid, $task['notes'], $task['notes']]
                    );
                }
                $seen[$fingerprint] = true;
                $isNewProject = $task['project'] !== '' && $pid === null;
                $row += ['date' => $task['date'], 'start_time' => $task['start_time'], 'end_time' => $task['end_time'],
                    'project' => $task['project'], 'owner' => $owner['name'], 'user_email' => $owner['email'],
                    '_task' => $task, '_project_id' => $pid, '_new_project' => $isNewProject];
                $row['name'] = $task['name'];
                if ($duplicate) {
                    $row['status'] = 'duplicate'; $plan['duplicates']++;
                } else {
                    $plan['ready']++;
                    if ($isNewProject) $plan['new_projects'][$projectKey] = ['name' => $task['project'], 'owner' => $projectOwner['name']];
                }
            } catch (ApiException $e) {
                $row['status'] = 'error'; $row['error'] = $e->getMessage(); $plan['errors']++;
            }
            $plan['rows'][] = $row;
        }
        $plan['new_projects'] = array_values($plan['new_projects']);
        return $plan;
    }

    public static function save(array $user, $input): array {
        return Database::transaction(function () use ($user, $input) {
            // Recheck the full file at save time; the preview is never trusted.
            $plan = self::plan($user, $input);
            if ($plan['errors']) return ['invalid' => self::summary($plan)];
            $created = 0; $projectsCreated = 0; $newProjects = [];
            foreach ($plan['rows'] as $row) {
                if ($row['status'] === 'duplicate') continue;
                $task = $row['_task'];
                $projectId = $row['_project_id'];
                if ($row['_new_project']) {
                    $key = $task['project_owner_id'] . ':' . mb_strtolower($task['project']);
                    if (!isset($newProjects[$key])) {
                        $existing = Database::one('SELECT id FROM projects WHERE created_by = ? AND name = ?', [$task['project_owner_id'], $task['project']]);
                        if ($existing) $newProjects[$key] = (int) $existing['id'];
                        else {
                            $newProjects[$key] = Project::create($task['project_owner_id'], $task['project'], $task['project_color']);
                            $projectsCreated++;
                        }
                    }
                    $projectId = $newProjects[$key];
                }
                Task::create($task['user_id'], $projectId, $task['name'], $task['start'], $task['end'], $task['minutes'], $task['notes']);
                $created++;
            }
            return ['imported' => $created, 'skipped' => $plan['duplicates'], 'projects_created' => $projectsCreated];
        });
    }

    public static function summary(array $plan): array {
        $plan['rows'] = array_map(function ($row) {
            unset($row['_task'], $row['_project_id'], $row['_new_project']);
            return $row;
        }, $plan['rows']);
        return $plan;
    }
}
