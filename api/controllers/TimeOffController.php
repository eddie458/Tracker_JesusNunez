<?php
declare(strict_types=1);

// Time off: vacation balances from start dates, the official rest days, and the details, rule
// and adjustments administrators keep. TimeOff and TimeOffRules do the work.
class TimeOffController {
    // GET /api/time-off/summary?user_id= — your own, or that of someone you may read.
    public function summary(Request $req): void {
        $user = Auth::require();
        $id = $req->queryParam('user_id') === null ? (int) $user['id'] : v_record_id($req->queryParam('user_id'), 'user_id');
        Auth::assertCanRead($user, $id);
        $full = $user['role'] === 'admin' || (int) $user['id'] === $id;
        Response::json(TimeOff::summary($id, TimeOffRules::today(), $full));
    }

    // GET /api/time-off/calendar?from=&to=&user_id= — the official rest days between two dates,
    // and the dates of one person: yours unless you name someone you may read. Viewers, who
    // have no time off of their own, get only the rest days unless they name someone.
    public function calendar(Request $req): void {
        $user = Auth::require();
        $from = v_date($req->queryParam('from'), 'from');
        $to = v_date($req->queryParam('to'), 'to');
        if ($to < $from) throw new ApiException('to must be on or after from', 422);
        if ($from < '2000-01-01' || $to > '2100-12-31') throw new ApiException('The calendar covers 2000 to 2100', 422);
        if ($to > TimeOffRules::addMonths($from, 24)) throw new ApiException('Ask for at most two years at a time', 422);
        $id = $req->queryParam('user_id') !== null ? v_record_id($req->queryParam('user_id'), 'user_id')
            : (in_array($user['role'], TimeOff::ROLES, true) ? (int) $user['id'] : null);
        if ($id !== null) {
            Auth::assertCanRead($user, $id);
            TimeOff::person($id);
        }
        Response::json([
            'from' => $from,
            'to' => $to,
            'rest_days' => TimeOffRules::restDaysBetween($from, $to),
            'events' => $id === null ? [] : TimeOff::events($id, $from, $to, TimeOffRules::today()),
        ]);
    }

    // GET /api/time-off/people — the company's rule and everyone's details and balance.
    public function people(Request $req): void {
        Auth::requireRole(['admin']);
        Response::json(TimeOff::people(TimeOffRules::today()));
    }

    // PUT /api/time-off/people/{id} — the start date, working days and the person's own rule,
    // or null to follow the company's.
    public function saveEmployment(Request $req): void {
        Auth::requireRole(['admin']);
        $id = v_record_id($req->params['id'] ?? null, 'id');
        $body = get_object_vars($req->jsonObject());
        v_allowed_fields($body, ['start_date', 'work_days', 'vacation_rule']);
        $today = TimeOffRules::today();
        $start = v_date($body['start_date'] ?? null, 'start_date');
        if ($start < '1950-01-01' || $start > TimeOffRules::addMonths($today, 12)) {
            throw new ApiException('start_date must be from 1950 to a year from today', 422);
        }
        $workDays = v_work_days($body['work_days'] ?? null);
        if (!array_key_exists('vacation_rule', $body)) {
            throw new ApiException('vacation_rule is required: after_year, from_start, or null for the company rule', 422);
        }
        $rule = $body['vacation_rule'] === null ? null : v_vacation_rule($body['vacation_rule']);
        TimeOff::saveEmployment($id, $start, $workDays, $rule);
        Response::json(TimeOff::summary($id, $today, true));
    }

    // POST /api/time-off/people/{id}/adjustments — days to add (positive) or take away
    // (negative), or the balance to set, with the date and a reason.
    public function adjust(Request $req): void {
        $admin = Auth::requireRole(['admin']);
        $id = v_record_id($req->params['id'] ?? null, 'id');
        $body = get_object_vars($req->jsonObject());
        v_allowed_fields($body, ['days', 'left', 'effective_date', 'reason']);
        if (array_key_exists('days', $body) === array_key_exists('left', $body)) {
            throw new ApiException('Send either days to add or take away, or left for the balance to set', 422);
        }
        $days = array_key_exists('days', $body) ? v_day_count($body['days'], 'days') : null;
        if ($days === 0) throw new ApiException('days cannot be 0', 422);
        $left = array_key_exists('left', $body) ? v_day_count($body['left'], 'left') : null;
        $today = TimeOffRules::today();
        $date = v_date($body['effective_date'] ?? null, 'effective_date');
        if ($date < '1950-01-01' || $date > $today) throw new ApiException('effective_date must be today or earlier', 422);
        $reason = v_string($body['reason'] ?? null, 'reason', 1, 200);
        $adjustment = TimeOff::adjust($id, (int) $admin['id'], $days, $left, $date, $reason, $today);
        Response::json(['adjustment' => $adjustment, 'summary' => TimeOff::summary($id, $today, true)], 201);
    }

    // PUT /api/time-off/policy — the company's rule for when vacation days start.
    public function savePolicy(Request $req): void {
        Auth::requireRole(['admin']);
        $body = get_object_vars($req->jsonObject());
        v_allowed_fields($body, ['vacation_rule']);
        $rule = v_vacation_rule($body['vacation_rule'] ?? null);
        TimeOff::setCompanyRule($rule);
        Response::json(['company_rule' => $rule]);
    }
}
