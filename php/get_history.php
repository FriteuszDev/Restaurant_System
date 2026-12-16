<?php
require_once __DIR__ . '/auth.php';

require_json_access('waiter_access');

$rows = db()->query(
    "SELECT ts.session_id, ts.opened_at, ts.paid_at, ts.total, ts.bill_label, ts.paid_by,
            COALESCE(ts.table_label, t.table_number) AS table_number,
            COALESCE(ts.floor_label, f.floor_name) AS floor_name,
            COALESCE(ts.waiter_label, CONCAT(w.employee_name, ' ', w.employee_surname)) AS waiter_name,
            COALESCE(ts.paid_by_label, CONCAT(p.employee_name, ' ', p.employee_surname)) AS paid_by_name
     FROM table_sessions ts
     LEFT JOIN restaurant_tables t ON t.table_id = ts.table_id
     LEFT JOIN floors f ON f.floor_id = t.floor_id
     LEFT JOIN employees w ON w.employee_id = ts.waiter_id
     LEFT JOIN employees p ON p.employee_id = ts.paid_by
     WHERE ts.status = 'paid'
     ORDER BY ts.paid_at DESC, ts.session_id DESC
     LIMIT 300"
);

$sessions = [];
foreach ($rows as $r) {
    $sessions[(int) $r['session_id']] = [
        'session_id' => (int) $r['session_id'],
        'opened_at' => $r['opened_at'],
        'paid_at' => $r['paid_at'],
        'total' => number_format((float) $r['total'], 2, '.', ''),
        'bill_label' => $r['bill_label'],
        'table_number' => (string) ($r['table_number'] ?? '?'),
        'floor_name' => (string) ($r['floor_name'] ?? ''),
        'waiter_name' => $r['waiter_name'],
        'paid_by' => $r['paid_by'] === null ? null : (int) $r['paid_by'],
        'paid_by_name' => $r['paid_by_name'],
        'items' => [],
    ];
}

if ($sessions) {
    $ids = array_keys($sessions);
    $ph = implode(',', array_fill(0, count($ids), '?'));
    $stmt = db()->prepare(
        "SELECT o.session_id, oi.dish_name, oi.quantity, oi.note, oi.dish_price
         FROM order_items oi
         JOIN orders o ON o.order_id = oi.order_id
         WHERE o.session_id IN ($ph)
         ORDER BY o.session_id, oi.item_id"
    );
    $stmt->execute($ids);
    foreach ($stmt->fetchAll() as $r) {
        $sessions[(int) $r['session_id']]['items'][] = [
            'dish_name' => $r['dish_name'],
            'quantity' => (int) $r['quantity'],
            'note' => $r['note'],
            'dish_price' => number_format((float) $r['dish_price'], 2, '.', ''),
        ];
    }
}

json_out(['success' => true, 'history' => array_values($sessions)]);
