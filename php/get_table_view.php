<?php
/** Wszystkie otwarte rachunki jednego stolika ze szczegółami. */
require_once __DIR__ . '/auth.php';

require_json_access('waiter_access');

$tableId = (int) ($_GET['table_id'] ?? $_POST['table_id'] ?? 0);
if ($tableId <= 0) {
    json_fail('Nieprawidłowy stolik.');
}

$stmt = db()->prepare(
    'SELECT t.table_id, t.table_number, t.chairs, f.floor_id, f.floor_name
     FROM restaurant_tables t
     JOIN floors f ON f.floor_id = t.floor_id
     WHERE t.table_id = :id'
);
$stmt->execute([':id' => $tableId]);
$table = $stmt->fetch();
if (!$table) {
    json_fail('Stolik nie istnieje.', 404);
}

$stmt = db()->prepare(
    "SELECT ts.session_id, ts.status, ts.opened_at, ts.bill_label,
            CONCAT(w.employee_name, ' ', w.employee_surname) AS waiter_name
     FROM table_sessions ts
     LEFT JOIN employees w ON w.employee_id = ts.waiter_id
     WHERE ts.table_id = :id AND ts.status IN ('open', 'to_pay')
     ORDER BY ts.session_id"
);
$stmt->execute([':id' => $tableId]);
$bills = [];
foreach ($stmt->fetchAll() as $s) {
    $bills[(int) $s['session_id']] = [
        'session_id' => (int) $s['session_id'],
        'status' => $s['status'],
        'opened_at' => $s['opened_at'],
        'bill_label' => $s['bill_label'],
        'waiter_name' => $s['waiter_name'],
        'items' => [],
        'total' => 0.0,
        'count' => 0,
    ];
}

if ($bills) {
    $ids = array_keys($bills);
    $ph = implode(',', array_fill(0, count($ids), '?'));
    $stmt = db()->prepare(
        "SELECT o.session_id, o.order_id, o.created_at,
                oi.item_id, oi.dish_name, oi.dish_price, oi.quantity, oi.note, oi.item_status, oi.ready_at,
                CONCAT(e.employee_name, ' ', e.employee_surname) AS claimed_by_name
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.order_id
         LEFT JOIN employees e ON e.employee_id = oi.claimed_by
         WHERE o.session_id IN ($ph)
         ORDER BY o.order_id, oi.item_id"
    );
    $stmt->execute($ids);
    foreach ($stmt->fetchAll() as $r) {
        $sid = (int) $r['session_id'];
        $bills[$sid]['items'][] = [
            'item_id' => (int) $r['item_id'],
            'order_id' => (int) $r['order_id'],
            'created_at' => $r['created_at'],
            'dish_name' => $r['dish_name'],
            'dish_price' => number_format((float) $r['dish_price'], 2, '.', ''),
            'quantity' => (int) $r['quantity'],
            'note' => $r['note'],
            'item_status' => $r['item_status'],
            'claimed_by_name' => $r['claimed_by_name'],
            'ready_at' => $r['ready_at'],
        ];
        $bills[$sid]['total'] += (float) $r['dish_price'] * (int) $r['quantity'];
        $bills[$sid]['count'] += (int) $r['quantity'];
    }
}

foreach ($bills as &$b) {
    $b['total'] = number_format($b['total'], 2, '.', '');
}
unset($b);

json_out([
    'success' => true,
    'table' => [
        'table_id' => (int) $table['table_id'],
        'table_number' => (string) $table['table_number'],
        'chairs' => (int) $table['chairs'],
        'floor_id' => (int) $table['floor_id'],
        'floor_name' => $table['floor_name'],
    ],
    'bills' => array_values($bills),
]);
