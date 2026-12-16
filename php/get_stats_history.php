<?php
require_once __DIR__ . '/stats_common.php';

require_json_access('view_stats');

[$from, $toExcl] = stats_range($_GET);
$page = max(1, min(10000, (int) ($_GET['page'] ?? 1)));
$perPage = 25;
$search = clean_text((string) ($_GET['q'] ?? ''), 60);

$where = stats_where();
$params = stats_params($from, $toExcl);
$joins = stats_joins();

if ($search !== '') {
    // Szukaj po numerze rachunku, stoliku, piętrze, kelnerze, kucharzu albo daniu.
    $like = '%' . addcslashes($search, '%_\\') . '%';
    $where .= ' AND (CAST(ts.session_id AS CHAR) = :exact
                OR ' . stats_table_sql() . ' LIKE :q1
                OR ' . stats_floor_sql() . ' LIKE :q2
                OR ' . stats_waiter_sql() . ' LIKE :q3
                OR ' . stats_cashier_sql() . ' LIKE :q4
                OR ts.bill_label LIKE :q5
                OR EXISTS (SELECT 1 FROM orders so JOIN order_items si ON si.order_id = so.order_id
                           WHERE so.session_id = ts.session_id AND (si.dish_name LIKE :q6 OR si.chef_name LIKE :q7)))';
    $params[':exact'] = ltrim($search, '#');
    foreach ([':q1', ':q2', ':q3', ':q4', ':q5', ':q6', ':q7'] as $k) {
        $params[$k] = $like;
    }
}

$stmt = db()->prepare("SELECT COUNT(*) AS n, COALESCE(SUM(ts.total), 0) AS s FROM table_sessions ts $joins WHERE $where");
$stmt->execute($params);
$agg = $stmt->fetch();
$total = (int) $agg['n'];

$offset = ($page - 1) * $perPage;
$stmt = db()->prepare(
    'SELECT ts.session_id, ts.opened_at, ts.paid_at, ts.total, ts.bill_label,
            ' . stats_table_sql() . ' AS table_number, ' . stats_floor_sql() . ' AS floor_name,
            ' . stats_waiter_sql() . ' AS waiter_name, ' . stats_cashier_sql() . " AS paid_by_name
     FROM table_sessions ts $joins
     WHERE $where
     ORDER BY ts.paid_at DESC, ts.session_id DESC
     LIMIT $perPage OFFSET $offset"
);
$stmt->execute($params);

$unknown = t('Nieznany pracownik');
$bills = [];
foreach ($stmt->fetchAll() as $r) {
    $bills[(int) $r['session_id']] = [
        'session_id' => (int) $r['session_id'],
        'opened_at' => $r['opened_at'],
        'paid_at' => $r['paid_at'],
        'total' => stats_money($r['total']),
        'bill_label' => $r['bill_label'],
        'table_number' => (string) ($r['table_number'] ?? '?'),
        'floor_name' => (string) ($r['floor_name'] ?? ''),
        'waiter_name' => $r['waiter_name'] ?: $unknown,
        'paid_by_name' => $r['paid_by_name'] ?: $unknown,
        'items' => [],
    ];
}

if ($bills) {
    $ids = array_keys($bills);
    $ph = implode(',', array_fill(0, count($ids), '?'));
    $stmt = db()->prepare(
        "SELECT o.session_id, o.created_at, oi.dish_name, oi.category_name, oi.quantity, oi.dish_price, oi.note, oi.ready_at,
                COALESCE(oi.chef_name, CONCAT(e.employee_name, ' ', e.employee_surname)) AS chef_name
         FROM order_items oi
         JOIN orders o ON o.order_id = oi.order_id
         LEFT JOIN employees e ON e.employee_id = oi.claimed_by
         WHERE o.session_id IN ($ph)
         ORDER BY o.session_id, oi.item_id"
    );
    $stmt->execute($ids);
    foreach ($stmt->fetchAll() as $r) {
        $bills[(int) $r['session_id']]['items'][] = [
            'dish_name' => $r['dish_name'],
            'category' => $r['category_name'],
            'quantity' => (int) $r['quantity'],
            'dish_price' => stats_money($r['dish_price']),
            'note' => $r['note'],
            'chef_name' => $r['chef_name'],
            'ordered_at' => $r['created_at'],
            'ready_at' => $r['ready_at'],
        ];
    }
}

json_out([
    'success' => true,
    'bills' => array_values($bills),
    'total' => $total,
    'sum' => stats_money($agg['s']),
    'page' => $page,
    'pages' => max(1, (int) ceil($total / $perPage)),
    'per_page' => $perPage,
]);
