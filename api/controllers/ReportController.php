<?php
declare(strict_types=1);

class ReportController {
    // GET /api/reports/weekly?user_id=&week_start=YYYY-MM-DD  -> text/plain download
    public function weekly(Request $req): void {
        $user = Auth::require();

        $targetUser = $req->queryParam('user_id') !== null
            ? v_int($req->queryParam('user_id'), 'user_id')
            : (int) $user['id'];
        Auth::assertCanRead($user, $targetUser);

        $weekStart = $req->queryParam('week_start')
            ? v_date($req->queryParam('week_start'), 'week_start')
            : (new DateTime('monday this week'))->format('Y-m-d');

        // Normalise to the Monday of that week.
        $start = new DateTime($weekStart);
        $start->modify('monday this week');
        $end = (clone $start)->modify('+6 days');
        $startStr = $start->format('Y-m-d');
        $endStr   = $end->format('Y-m-d');

        $target = User::find($targetUser);
        if (!$target) throw new ApiException('User not found', 404);

        // Per-day line items from task_day_hours joined back to the task.
        $rows = Database::all(
            "SELECT tdh.work_date, tdh.minutes,
                    t.name AS task_name, t.start_datetime, t.end_datetime,
                    COALESCE(p.name,'(none)') AS project
               FROM task_day_hours tdh
               JOIN tasks t ON t.id = tdh.task_id
               LEFT JOIN projects p ON p.id = tdh.project_id
              WHERE tdh.user_id = ? AND tdh.work_date BETWEEN ? AND ?
              ORDER BY tdh.work_date, t.start_datetime",
            [$targetUser, $startStr, $endStr]
        );

        $body = $this->render($target['name'], $startStr, $endStr, $rows);

        $isoWeek = $start->format('o-\WW');
        Response::text($body, 200, [
            'Content-Disposition' => 'attachment; filename="report-' . $isoWeek . '.txt"',
        ]);
    }

    private function render(string $userName, string $startStr, string $endStr, array $rows): string {
        $lines = [];
        $lines[] = 'WEEKLY TIME REPORT';
        $lines[] = 'User: ' . $userName;
        $lines[] = "Week: $startStr  ->  $endStr";
        $lines[] = '';

        $dayTotals = [];
        $projTotals = [];
        $grand = 0;

        foreach ($rows as $r) {
            $date = new DateTime($r['work_date']);
            $dow = $date->format('D');
            $md  = $date->format('m-d');
            $start = new DateTime($r['start_datetime']);
            $end   = new DateTime($r['end_datetime']);
            $minutes = (int) $r['minutes'];
            $hours = $minutes / 60;

            // The portion of the task on this calendar day.
            $segStart = ($start->format('Y-m-d') === $r['work_date']) ? $start->format('H:i') : '00:00';
            $segEndDt = (clone $start);
            // Compute this day's segment end for display.
            if ($end->format('Y-m-d') === $r['work_date']) {
                $segEnd = $end->format('H:i');
            } else {
                $segEnd = '00:00';
            }

            $note = '';
            if ($start->format('Y-m-d') !== $end->format('Y-m-d')) {
                if ($r['work_date'] === $start->format('Y-m-d')) {
                    $note = '   (task ends ' . $end->format('H:i') . ' ' . $end->format('M j') . ')';
                } else {
                    $note = '   (started ' . $start->format('H:i') . ' ' . $start->format('M j') . ')';
                }
            }

            $lines[] = sprintf('%s %s   %-18s [%-8s] %s-%s   %.2fh%s',
                $dow, $md,
                $this->truncate($r['task_name'], 18),
                $this->truncate($r['project'], 8),
                $segStart, $segEnd, $hours, $note);

            $key = "$dow $md";
            $dayTotals[$key] = ($dayTotals[$key] ?? 0) + $minutes;
            $projTotals[$r['project']] = ($projTotals[$r['project']] ?? 0) + $minutes;
            $grand += $minutes;
        }

        if (!$rows) {
            $lines[] = '(no time logged this week)';
        }

        $lines[] = '';
        $lines[] = str_repeat('-', 60);
        $lines[] = sprintf('%-24s%s', 'Daily totals', 'Totals by project/category');

        $dayKeys = array_keys($dayTotals);
        $projKeys = array_keys($projTotals);
        $max = max(count($dayKeys), count($projKeys), 0);
        for ($i = 0; $i < $max; $i++) {
            $left = '';
            if (isset($dayKeys[$i])) {
                $left = sprintf('  %s %s %.2fh',
                    $dayKeys[$i],
                    str_repeat('.', max(1, 12 - strlen($dayKeys[$i]))),
                    $dayTotals[$dayKeys[$i]] / 60);
            }
            $right = '';
            if (isset($projKeys[$i])) {
                $name = $this->truncate($projKeys[$i], 14);
                $right = sprintf('%s %s %.2fh',
                    $name,
                    str_repeat('.', max(1, 16 - strlen($name))),
                    $projTotals[$projKeys[$i]] / 60);
            }
            $lines[] = sprintf('%-24s%s', $left, $right);
        }

        $lines[] = str_repeat('-', 60);
        $lines[] = sprintf('TOTAL: %.2fh', $grand / 60);
        $lines[] = '';
        return implode("\n", $lines);
    }

    private function truncate(string $s, int $len): string {
        return mb_strlen($s) > $len ? mb_substr($s, 0, $len - 1) . '…' : $s;
    }
}
