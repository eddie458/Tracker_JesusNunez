<?php
declare(strict_types=1);

class StatsController {
    // GET /api/stats/summary?user_id=&from=&to=&project_id=&group_by=day|week|project
    // The filters narrow the rows and the stacked data. The cards ignore them: today, this week and
    // this month always count every project, and the top project counts all time.
    public function summary(Request $req): void {
        $user = Auth::require();
        $allowed = Auth::allowedUserIds($user);

        // Resolve target user.
        $targetUser = $req->queryParam('user_id') !== null
            ? v_int($req->queryParam('user_id'), 'user_id')
            : ($user['role'] === 'admin' ? null : (int) $user['id']);

        if ($targetUser !== null) {
            Auth::assertCanRead($user, $targetUser);
        }

        $from = $req->queryParam('from') ? v_date($req->queryParam('from'), 'from') : null;
        $to   = $req->queryParam('to')   ? v_date($req->queryParam('to'), 'to') : null;
        $groupBy = $req->queryParam('group_by', 'day');
        if (!in_array($groupBy, ['day', 'week', 'project'], true)) {
            throw new ApiException('group_by must be day, week or project', 422);
        }
        $projectId = $req->queryParam('project_id') !== null
            ? v_int($req->queryParam('project_id'), 'project_id') : null;

        $where = []; $params = [];
        if ($targetUser !== null) { $where[] = 'tdh.user_id = ?'; $params[] = $targetUser; }
        elseif ($allowed !== 'any') {
            if (empty($allowed)) { Response::json(['group_by' => $groupBy, 'rows' => [], 'stacked' => [], 'cards' => $this->cards([], null, [])]); }
            $ph = implode(',', array_fill(0, count($allowed), '?'));
            $where[] = "tdh.user_id IN ($ph)";
            $params = array_merge($params, $allowed);
        }
        if ($projectId !== null) { $where[] = 'tdh.project_id = ?'; $params[] = $projectId; }
        if ($from) { $where[] = 'tdh.work_date >= ?'; $params[] = $from; }
        if ($to)   { $where[] = 'tdh.work_date <= ?'; $params[] = $to; }
        $whereSql = $where ? 'WHERE ' . implode(' AND ', $where) : '';

        if ($groupBy === 'project') {
            $sql = "SELECT p.id AS project_id, COALESCE(p.name,'(none)') AS label,
                           COALESCE(p.color,'#94a3b8') AS color, SUM(tdh.minutes) AS minutes
                      FROM task_day_hours tdh
                      LEFT JOIN projects p ON p.id = tdh.project_id
                      $whereSql
                     GROUP BY p.id, label, color
                     ORDER BY minutes DESC";
        } elseif ($groupBy === 'week') {
            $sql = "SELECT YEARWEEK(tdh.work_date, 3) AS bucket,
                           MIN(tdh.work_date) AS label, SUM(tdh.minutes) AS minutes
                      FROM task_day_hours tdh
                      $whereSql
                     GROUP BY bucket
                     ORDER BY bucket";
        } else { // day
            $sql = "SELECT tdh.work_date AS label, SUM(tdh.minutes) AS minutes
                      FROM task_day_hours tdh
                      $whereSql
                     GROUP BY tdh.work_date
                     ORDER BY tdh.work_date";
        }
        $rows = array_map(function ($r) {
            $r['minutes'] = (int) $r['minutes'];
            $r['hours'] = round($r['minutes'] / 60, 2);
            return $r;
        }, Database::all($sql, $params));

        // Stacked per-day-by-project data for the stacked bar chart.
        $stacked = [];
        if ($groupBy === 'day') {
            $stacked = Database::all(
                "SELECT tdh.work_date AS label, COALESCE(p.name,'(none)') AS project,
                        COALESCE(p.color,'#94a3b8') AS color, SUM(tdh.minutes) AS minutes
                   FROM task_day_hours tdh
                   LEFT JOIN projects p ON p.id = tdh.project_id
                   $whereSql
                  GROUP BY tdh.work_date, project, color
                  ORDER BY tdh.work_date", $params
            );
            foreach ($stacked as &$s) { $s['minutes'] = (int) $s['minutes']; $s['hours'] = round($s['minutes']/60, 2); }
        }

        Response::json([
            'group_by' => $groupBy,
            'rows' => $rows,
            'stacked' => $stacked,
            'cards' => $this->cards($params, $targetUser, $allowed),
        ]);
    }

    // Summary cards: today, this week, this month, top project.
    private function cards(array $unused, ?int $targetUser, $allowed = 'any'): array {
        $scope = []; $params = [];
        if ($targetUser !== null) { $scope[] = 'user_id = ?'; $params[] = $targetUser; }
        elseif ($allowed !== 'any' && $allowed !== []) {
            $ph = implode(',', array_fill(0, count($allowed), '?'));
            $scope[] = "user_id IN ($ph)";
            $params = array_merge($params, $allowed);
        } elseif ($allowed === []) {
            return ['today' => 0, 'week' => 0, 'month' => 0, 'top_project' => null];
        }
        $scopeSql = $scope ? ' AND ' . implode(' AND ', $scope) : '';

        $today = (int) (Database::one(
            "SELECT COALESCE(SUM(minutes),0) m FROM task_day_hours WHERE work_date = CURDATE() $scopeSql", $params
        )['m'] ?? 0);
        $week = (int) (Database::one(
            "SELECT COALESCE(SUM(minutes),0) m FROM task_day_hours
              WHERE YEARWEEK(work_date,3) = YEARWEEK(CURDATE(),3) $scopeSql", $params
        )['m'] ?? 0);
        $month = (int) (Database::one(
            "SELECT COALESCE(SUM(minutes),0) m FROM task_day_hours
              WHERE YEAR(work_date)=YEAR(CURDATE()) AND MONTH(work_date)=MONTH(CURDATE()) $scopeSql", $params
        )['m'] ?? 0);
        $top = Database::one(
            "SELECT p.name label, SUM(tdh.minutes) m FROM task_day_hours tdh
                JOIN projects p ON p.id = tdh.project_id
              WHERE 1=1 $scopeSql GROUP BY p.id, p.name ORDER BY m DESC LIMIT 1", $params
        );

        return [
            'today' => round($today / 60, 2),
            'week'  => round($week / 60, 2),
            'month' => round($month / 60, 2),
            'top_project' => $top ? ['name' => $top['label'], 'hours' => round(((int)$top['m'])/60, 2)] : null,
        ];
    }
}
