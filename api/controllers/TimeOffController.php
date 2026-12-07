<?php
declare(strict_types=1);

// Time off: vacation balances from start dates, the official rest days, requests and their
// approval, and the details, rules, kinds of permission and days off administrators keep.
// TimeOff, TimeOffRequests and TimeOffRules do the work.
class TimeOffController {
    // GET /api/time-off/summary?user_id= — your own, or that of someone you may read.
    public function summary(Request $req): void {
        $user = Auth::require();
        $id = $req->queryParam('user_id') === null ? (int) $user['id'] : v_record_id($req->queryParam('user_id'), 'user_id');
        Auth::assertCanRead($user, $id);
        $full = $user['role'] === 'admin' || (int) $user['id'] === $id;
        Response::json(TimeOff::summary($id, TimeOffRules::today(), $full));
    }

    // GET /api/time-off/calendar?from=&to=&user_id= — the official rest days and the company's
    // days off between two dates, and the dates and time off of one person: yours unless you
    // name someone you may read. Viewers, who have no time off of their own, get only the days
    // off unless they name someone, and never the kinds of permission.
    public function calendar(Request $req): void {
        $user = Auth::require();
        [$from, $to] = $this->range($req, 24, 'two years');
        $id = $req->queryParam('user_id') !== null ? v_record_id($req->queryParam('user_id'), 'user_id')
            : (in_array($user['role'], TimeOff::ROLES, true) ? (int) $user['id'] : null);
        if ($id !== null) {
            Auth::assertCanRead($user, $id);
            TimeOff::person($id);
        }
        $full = $user['role'] === 'admin' || (int) $user['id'] === $id;
        Response::json([
            'from' => $from,
            'to' => $to,
            'rest_days' => TimeOffRules::restDaysBetween($from, $to),
            'days_off' => TimeOffRequests::daysOff($from, $to),
            'events' => $id === null ? [] : TimeOff::events($id, $from, $to, TimeOffRules::today()),
            'requests' => $id === null ? [] : array_map(fn($request) => TimeOffRequests::shown($request, $full), TimeOffRequests::holding([$id], $from, $to)),
        ]);
    }

    // GET /api/time-off/team?from=&to= — who's away, for up to three months: every active
    // administrator and employee, or the people assigned to a viewer.
    public function team(Request $req): void {
        $user = Auth::require();
        [$from, $to] = $this->range($req, 3, 'three months');
        Response::json([
            'from' => $from,
            'to' => $to,
            'rest_days' => TimeOffRules::restDaysBetween($from, $to),
            'days_off' => TimeOffRequests::daysOff($from, $to),
            'people' => TimeOffRequests::team($from, $to, $user),
        ]);
    }

    // GET /api/time-off/requests/preview?type=&kind_id=&start_date=&end_date=&start_time=&end_time=
    // — what a request of your own would use, what it leaves, and why it can't be sent, if it can't.
    public function preview(Request $req): void {
        $user = Auth::requireRole(TimeOff::ROLES);
        $input = [];
        foreach (['type', 'kind_id', 'start_date', 'end_date', 'start_time', 'end_time'] as $field) {
            $value = $req->queryParam($field);
            if ($value !== null && $value !== '') $input[$field] = $value;
        }
        $today = TimeOffRules::today();
        Response::json(TimeOffRequests::preview((int) $user['id'], v_time_off_request($input, $today), $today));
    }

    // POST /api/time-off/requests — a request for your own time off, which waits for approval.
    public function createRequest(Request $req): void {
        $user = Auth::requireRole(TimeOff::ROLES);
        $body = get_object_vars($req->jsonObject());
        v_allowed_fields($body, ['type', 'kind_id', 'start_date', 'end_date', 'start_time', 'end_time', 'note']);
        $today = TimeOffRules::today();
        Response::json(['request' => TimeOffRequests::create((int) $user['id'], v_time_off_request($body, $today), $today)], 201);
    }

    // GET /api/time-off/requests — what waits for an administrator's approval.
    public function waiting(Request $req): void {
        Auth::requireRole(['admin']);
        Response::json(['requests' => TimeOffRequests::waiting(TimeOffRules::today())]);
    }

    // POST /api/time-off/requests/{id}/cancel — yours until it starts, or anyone's for an administrator.
    public function cancel(Request $req): void {
        $user = Auth::requireRole(TimeOff::ROLES);
        Response::json(['request' => TimeOffRequests::cancel(v_record_id($req->params['id'] ?? null, 'id'), $user, TimeOffRules::now())]);
    }

    // POST /api/time-off/requests/{id}/approve
    public function approve(Request $req): void {
        $this->decide($req, 'approved');
    }

    // POST /api/time-off/requests/{id}/decline
    public function decline(Request $req): void {
        $this->decide($req, 'declined');
    }

    // GET /api/time-off/kinds — the kinds of permission on offer; with all=1, administrators
    // get the retired ones too.
    public function kinds(Request $req): void {
        $user = Auth::require();
        $all = $req->queryParam('all') === '1';
        if ($all && $user['role'] !== 'admin') throw new ApiException('Forbidden', 403);
        Response::json(['kinds' => TimeOffRequests::kinds($all)]);
    }

    // POST /api/time-off/kinds — a new kind of permission.
    public function createKind(Request $req): void {
        Auth::requireRole(['admin']);
        Response::json(['kind' => TimeOffRequests::saveKind(null, v_time_off_kind(get_object_vars($req->jsonObject())))], 201);
    }

    // PUT /api/time-off/kinds/{id} — a kind of permission, whole. Retire one with active false.
    public function updateKind(Request $req): void {
        Auth::requireRole(['admin']);
        $id = v_record_id($req->params['id'] ?? null, 'id');
        Response::json(['kind' => TimeOffRequests::saveKind($id, v_time_off_kind(get_object_vars($req->jsonObject())))]);
    }

    // GET /api/time-off/days-off?year= — the company's days off and election days in a year.
    public function daysOff(Request $req): void {
        Auth::require();
        $year = v_int($req->queryParam('year'), 'year');
        if ($year < 2000 || $year > 2100) throw new ApiException('year must be from 2000 to 2100', 422);
        Response::json(['year' => $year, 'days_off' => TimeOffRequests::daysOff("$year-01-01", "$year-12-31")]);
    }

    // POST /api/time-off/days-off — a day off, or up to 31 in a row, with a name: the company's
    // own, or an election day. Approved vacation on those dates gives the days back.
    public function addDaysOff(Request $req): void {
        $admin = Auth::requireRole(['admin']);
        $body = get_object_vars($req->jsonObject());
        v_allowed_fields($body, ['start_date', 'end_date', 'name', 'kind']);
        $from = v_date($body['start_date'] ?? null, 'start_date');
        $to = ($body['end_date'] ?? null) === null ? $from : v_date($body['end_date'], 'end_date');
        if ($to < $from) throw new ApiException('end_date must be on or after start_date', 422);
        if ($from < '2000-01-01' || $to > '2100-12-31') throw new ApiException('Days off can be from 2000 to 2100', 422);
        if (TimeOffRules::daysBetween($from, $to) > 31) throw new ApiException('Add at most 31 days off at a time', 422);
        $name = v_string($body['name'] ?? null, 'name', 1, 80);
        $kind = $body['kind'] ?? null;
        if (!in_array($kind, TimeOffRequests::DAY_OFF_KINDS, true)) throw new ApiException('kind must be company or election', 422);
        Response::json(['days_off' => TimeOffRequests::addDaysOff($from, $to, $name, $kind, (int) $admin['id'])], 201);
    }

    // DELETE /api/time-off/days-off/{id}
    public function removeDayOff(Request $req): void {
        Auth::requireRole(['admin']);
        TimeOffRequests::removeDayOff(v_record_id($req->params['id'] ?? null, 'id'));
        Response::json(['ok' => true]);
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

    private function decide(Request $req, string $status): void {
        $admin = Auth::requireRole(['admin']);
        Response::json(['request' => TimeOffRequests::decide(v_record_id($req->params['id'] ?? null, 'id'), (int) $admin['id'], $status)]);
    }

    // The from and to dates of a query: at most $months apart, from 2000 to 2100.
    private function range(Request $req, int $months, string $most): array {
        $from = v_date($req->queryParam('from'), 'from');
        $to = v_date($req->queryParam('to'), 'to');
        if ($to < $from) throw new ApiException('to must be on or after from', 422);
        if ($from < '2000-01-01' || $to > '2100-12-31') throw new ApiException('The calendar covers 2000 to 2100', 422);
        if ($to > TimeOffRules::addMonths($from, $months)) throw new ApiException("Ask for at most $most at a time", 422);
        return [$from, $to];
    }
}
