<?php
/** Kolejka kuchni: do zrobienia + gotowe czekające na odbiór. */
require_once __DIR__ . '/auth.php';

require_json_access('chef_access');

// Uwaga: rachunki "do zapłaty" też - inaczej danie znikało z kuchni,
// gdy kelner podsumował stolik przed wydaniem.
$rows = db()->query(
    "SELECT oi.item_id, oi.order_id, o.session_id, ts.bill_label,
            t.table_id, t.table_number, f.floor_name,
            oi.dish_name, oi.quantity, oi.note, oi.item_status, oi.ready_at,
            CONCAT(e.employee_name, ' ', e.employee_surname) AS claimed_by_name,
            CONCAT(w.employee_name, ' ', w.employee_surname) AS waiter_name,
            o.created_at
     FROM order_items oi
     JOIN orders o ON o.order_id = oi.order_id
     JOIN table_sessions ts ON ts.session_id = o.session_id
     JOIN restaurant_tables t ON t.table_id = ts.table_id
     JOIN floors f ON f.floor_id = t.floor_id
     LEFT JOIN employees e ON e.employee_id = oi.claimed_by
     LEFT JOIN employees w ON w.employee_id = o.waiter_id
     WHERE ts.status IN ('open', 'to_pay')
       AND oi.item_status IN ('new', 'claimed', 'ready')
     ORDER BY o.created_at, o.order_id, oi.item_id"
);

$toCook = [];
$ready = [];
foreach ($rows as $r) {
    $item = [
        'item_id' => (int) $r['item_id'],
        'order_id' => (int) $r['order_id'],
        'session_id' => (int) $r['session_id'],
        'bill_label' => $r['bill_label'],
        'table_id' => (int) $r['table_id'],
        'table_number' => (string) $r['table_number'],
        'floor_name' => $r['floor_name'],
        'dish_name' => $r['dish_name'],
        'quantity' => (int) $r['quantity'],
        'note' => $r['note'],
        'item_status' => $r['item_status'],
        'claimed_by_name' => $r['claimed_by_name'],
        'waiter_name' => $r['waiter_name'],
        'created_at' => $r['created_at'],
        'ready_at' => $r['ready_at'],
    ];
    if ($item['item_status'] === 'ready') {
        $ready[] = $item;
    } else {
        $toCook[] = $item;
    }
}

json_out([
    'success' => true,
    'to_cook' => $toCook,
    'ready_for_pickup' => $ready,
    'server_time' => date('Y-m-d H:i:s'),
]);
