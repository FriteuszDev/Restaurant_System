<?php
require_once __DIR__ . '/stats_common.php';

require_json_access('view_stats');

[$from, $toExcl, $days] = stats_range($_GET);
$pdo = db();
$where = stats_where();
$params = stats_params($from, $toExcl);
$joins = stats_joins();
$unknown = t('Nieznany pracownik');

$q = function (string $sql, array $p = null) use ($pdo, $params) {
    $stmt = $pdo->prepare($sql);
    $stmt->execute($p ?? $params);

    return $stmt->fetchAll();
};

/* Podsumowanie i porównanie z poprzednim okresem */

$summaryFor = function (array $p) use ($q, $where) {
    $s = $q(
        "SELECT COUNT(*) AS bills, COALESCE(SUM(ts.total), 0) AS revenue,
                AVG(TIMESTAMPDIFF(MINUTE, ts.opened_at, ts.paid_at)) AS visit_min,
                MAX(ts.total) AS max_bill
         FROM table_sessions ts WHERE $where",
        $p
    )[0];
    $i = $q(
        "SELECT COALESCE(SUM(oi.quantity), 0) AS qty,
                AVG(CASE WHEN oi.ready_at IS NOT NULL THEN TIMESTAMPDIFF(SECOND, o.created_at, oi.ready_at) END) AS kitchen_sec
         FROM order_items oi
         JOIN orders o ON o.order_id = oi.order_id
         JOIN table_sessions ts ON ts.session_id = o.session_id
         WHERE $where",
        $p
    )[0];
    $bills = (int) $s['bills'];
    $revenue = (float) $s['revenue'];

    return [
        'bills' => $bills,
        'revenue' => stats_money($revenue),
        'avg_bill' => stats_money($bills ? $revenue / $bills : 0),
        'max_bill' => stats_money($s['max_bill'] ?? 0),
        'items' => (int) $i['qty'],
        'items_per_bill' => $bills ? round((int) $i['qty'] / $bills, 1) : 0,
        'visit_min' => $s['visit_min'] === null ? null : (int) round((float) $s['visit_min']),
        'kitchen_min' => $i['kitchen_sec'] === null ? null : round((float) $i['kitchen_sec'] / 60, 1),
    ];
};

$summary = $summaryFor($params);
$prevFrom = $from->modify('-' . $days . ' days');
$previous = $summaryFor([':f' => $prevFrom->format('Y-m-d 00:00:00'), ':t' => $from->format('Y-m-d 00:00:00')]);

/* Przychód w czasie (dni, a przy długim okresie miesiące) */

$byMonth = $days > 92;
$bucketSql = $byMonth ? "DATE_FORMAT(ts.paid_at, '%Y-%m-01')" : 'DATE(ts.paid_at)';
$rows = $q("SELECT $bucketSql AS d, COUNT(*) AS bills, SUM(ts.total) AS revenue FROM table_sessions ts WHERE $where GROUP BY d");
$map = [];
foreach ($rows as $r) {
    $map[(string) $r['d']] = $r;
}
$timeline = [];
$cursor = $byMonth ? $from->modify('first day of this month') : $from;
$step = $byMonth ? '+1 month' : '+1 day';
$best = null;
while ($cursor < $toExcl) {
    $k = $cursor->format('Y-m-d');
    $r = $map[$k] ?? null;
    $point = ['date' => $k, 'bills' => $r ? (int) $r['bills'] : 0, 'revenue' => stats_money($r['revenue'] ?? 0)];
    $timeline[] = $point;
    if ($r && (!$best || (float) $point['revenue'] > (float) $best['revenue'])) {
        $best = $point;
    }
    $cursor = $cursor->modify($step);
}

/* Kiedy przychodzą goście (godzina otwarcia rachunku) */

$hours = array_fill(0, 24, ['bills' => 0, 'revenue' => '0.00']);
foreach ($q("SELECT HOUR(ts.opened_at) AS h, COUNT(*) AS bills, SUM(ts.total) AS revenue FROM table_sessions ts WHERE $where GROUP BY h") as $r) {
    $hours[(int) $r['h']] = ['bills' => (int) $r['bills'], 'revenue' => stats_money($r['revenue'])];
}

$weekdays = array_fill(0, 7, ['bills' => 0, 'revenue' => '0.00']);
foreach ($q("SELECT WEEKDAY(ts.opened_at) AS wd, COUNT(*) AS bills, SUM(ts.total) AS revenue FROM table_sessions ts WHERE $where GROUP BY wd") as $r) {
    $weekdays[(int) $r['wd']] = ['bills' => (int) $r['bills'], 'revenue' => stats_money($r['revenue'])];
}

$heat = array_fill(0, 7, array_fill(0, 24, 0));
foreach ($q("SELECT WEEKDAY(ts.opened_at) AS wd, HOUR(ts.opened_at) AS h, COUNT(*) AS n FROM table_sessions ts WHERE $where GROUP BY wd, h") as $r) {
    $heat[(int) $r['wd']][(int) $r['h']] = (int) $r['n'];
}

/* Rozkład wartości rachunków */

// Progi dobierane do średniego rachunku (okrągłe 1/2/5 x 10^n), więc pasują do każdej waluty:
// przy średniej ~90 zł wychodzi 50 / 100 / 200 / 400, przy ~500 000 VND - 200 000 / 400 000 / ...
$avgBill = (float) $summary['avg_bill'];
$step = 50.0;
if ($avgBill > 0) {
    $half = $avgBill / 2;
    $pow = 10 ** floor(log10($half));
    $nice = $pow;
    foreach ([1, 2, 5, 10] as $m) {
        if (abs($m * $pow - $half) < abs($nice - $half)) {
            $nice = $m * $pow;
        }
    }
    $step = max(0.01, $nice);
}
$bucketEdges = [$step, $step * 2, $step * 4, $step * 8];
$case = [];
foreach ($bucketEdges as $i => $e) {
    $case[] = 'WHEN ts.total < ' . sprintf('%.2F', $e) . ' THEN ' . $i;
}
$sizes = array_fill(0, count($bucketEdges) + 1, 0);
foreach ($q(
    'SELECT CASE ' . implode(' ', $case) . ' ELSE ' . count($bucketEdges) . " END AS b, COUNT(*) AS n
     FROM table_sessions ts WHERE $where GROUP BY b"
) as $r) {
    $sizes[(int) $r['b']] = (int) $r['n'];
}

/* Kelnerzy */

$staff = [];
foreach ($q(
    'SELECT ' . stats_waiter_sql() . " AS name, COUNT(*) AS bills, SUM(ts.total) AS revenue,
            AVG(TIMESTAMPDIFF(MINUTE, ts.opened_at, ts.paid_at)) AS visit_min
     FROM table_sessions ts $joins WHERE $where GROUP BY name"
) as $r) {
    $name = $r['name'] ?: $unknown;
    $staff[$name] = [
        'name' => $name,
        'bills' => (int) $r['bills'],
        'revenue' => stats_money($r['revenue']),
        'avg_bill' => stats_money((int) $r['bills'] ? (float) $r['revenue'] / (int) $r['bills'] : 0),
        'visit_min' => $r['visit_min'] === null ? null : (int) round((float) $r['visit_min']),
        'payments' => 0,
        'items' => 0,
    ];
}
foreach ($q('SELECT ' . stats_cashier_sql() . " AS name, COUNT(*) AS n FROM table_sessions ts $joins WHERE $where GROUP BY name") as $r) {
    $name = $r['name'] ?: $unknown;
    if (!isset($staff[$name])) {
        $staff[$name] = ['name' => $name, 'bills' => 0, 'revenue' => '0.00', 'avg_bill' => '0.00', 'visit_min' => null, 'payments' => 0, 'items' => 0];
    }
    $staff[$name]['payments'] = (int) $r['n'];
}
foreach ($q(
    'SELECT ' . stats_waiter_sql() . " AS name, SUM(oi.quantity) AS qty
     FROM order_items oi
     JOIN orders o ON o.order_id = oi.order_id
     JOIN table_sessions ts ON ts.session_id = o.session_id
     $joins WHERE $where GROUP BY name"
) as $r) {
    $name = $r['name'] ?: $unknown;
    if (isset($staff[$name])) {
        $staff[$name]['items'] = (int) $r['qty'];
    }
}
$waiters = array_values($staff);
usort($waiters, fn ($a, $b) => (float) $b['revenue'] <=> (float) $a['revenue'] ?: $b['payments'] <=> $a['payments']);

/* Kuchnia */

$chefs = [];
foreach ($q(
    "SELECT COALESCE(oi.chef_name, CONCAT(e.employee_name, ' ', e.employee_surname)) AS name,
            SUM(oi.quantity) AS qty, COUNT(*) AS line_count,
            AVG(TIMESTAMPDIFF(SECOND, o.created_at, oi.ready_at)) AS avg_sec
     FROM order_items oi
     JOIN orders o ON o.order_id = oi.order_id
     JOIN table_sessions ts ON ts.session_id = o.session_id
     LEFT JOIN employees e ON e.employee_id = oi.claimed_by
     WHERE $where AND oi.ready_at IS NOT NULL
     GROUP BY name
     ORDER BY qty DESC"
) as $r) {
    $chefs[] = [
        'name' => $r['name'] ?: $unknown,
        'dishes' => (int) $r['qty'],
        'lines' => (int) $r['line_count'],
        'avg_min' => $r['avg_sec'] === null ? null : round((float) $r['avg_sec'] / 60, 1),
    ];
}

/* Dania, kategorie, stoliki */

$dishes = [];
foreach ($q(
    "SELECT oi.dish_name AS name, MAX(oi.category_name) AS category,
            SUM(oi.quantity) AS qty, SUM(oi.quantity * oi.dish_price) AS revenue,
            COUNT(DISTINCT ts.session_id) AS bills
     FROM order_items oi
     JOIN orders o ON o.order_id = oi.order_id
     JOIN table_sessions ts ON ts.session_id = o.session_id
     WHERE $where
     GROUP BY oi.dish_name
     ORDER BY qty DESC, revenue DESC
     LIMIT 200"
) as $r) {
    $dishes[] = [
        'name' => $r['name'],
        'category' => $r['category'],
        'qty' => (int) $r['qty'],
        'revenue' => stats_money($r['revenue']),
        'bills' => (int) $r['bills'],
    ];
}

$categories = [];
foreach ($q(
    "SELECT oi.category_name AS name, SUM(oi.quantity) AS qty, SUM(oi.quantity * oi.dish_price) AS revenue
     FROM order_items oi
     JOIN orders o ON o.order_id = oi.order_id
     JOIN table_sessions ts ON ts.session_id = o.session_id
     WHERE $where
     GROUP BY oi.category_name
     ORDER BY revenue DESC"
) as $r) {
    $categories[] = ['name' => $r['name'], 'qty' => (int) $r['qty'], 'revenue' => stats_money($r['revenue'])];
}

$tables = [];
foreach ($q(
    'SELECT ' . stats_table_sql() . ' AS tbl, ' . stats_floor_sql() . " AS floor,
            COUNT(*) AS bills, SUM(ts.total) AS revenue,
            AVG(TIMESTAMPDIFF(MINUTE, ts.opened_at, ts.paid_at)) AS visit_min
     FROM table_sessions ts $joins WHERE $where
     GROUP BY tbl, floor
     ORDER BY revenue DESC
     LIMIT 60"
) as $r) {
    $tables[] = [
        'table' => (string) ($r['tbl'] ?? '?'),
        'floor' => (string) ($r['floor'] ?? ''),
        'bills' => (int) $r['bills'],
        'revenue' => stats_money($r['revenue']),
        'visit_min' => $r['visit_min'] === null ? null : (int) round((float) $r['visit_min']),
    ];
}

$first = $pdo->query("SELECT DATE(MIN(paid_at)) FROM table_sessions WHERE status = 'paid'")->fetchColumn();

json_out([
    'success' => true,
    'range' => [
        'from' => $from->format('Y-m-d'),
        'to' => $toExcl->modify('-1 day')->format('Y-m-d'),
        'days' => $days,
        'prev_from' => $prevFrom->format('Y-m-d'),
        'prev_to' => $from->modify('-1 day')->format('Y-m-d'),
        'bucket' => $byMonth ? 'month' : 'day',
        'first_paid' => $first ?: null,
    ],
    'summary' => $summary,
    'previous' => $previous,
    'best' => $best,
    'timeline' => $timeline,
    'hours' => $hours,
    'weekdays' => $weekdays,
    'heat' => $heat,
    'sizes' => ['edges' => array_map(fn ($e) => round($e, 2), $bucketEdges), 'counts' => $sizes],
    'waiters' => $waiters,
    'chefs' => $chefs,
    'dishes' => $dishes,
    'categories' => $categories,
    'tables' => $tables,
]);
