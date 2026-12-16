<?php
require_once __DIR__ . '/auth.php';

require_json_access('waiter_access');

$sessions = [];
$rows = db()->query(
    "SELECT ts.session_id, ts.table_id, ts.status, ts.opened_at, ts.bill_label,
            CONCAT(w.employee_name, ' ', w.employee_surname) AS waiter_name,
            COALESCE(SUM(oi.quantity * oi.dish_price), 0) AS total,
            COUNT(oi.item_id) AS line_count
     FROM table_sessions ts
     LEFT JOIN employees w ON w.employee_id = ts.waiter_id
     LEFT JOIN orders o ON o.session_id = ts.session_id
     LEFT JOIN order_items oi ON oi.order_id = o.order_id
     WHERE ts.status IN ('open', 'to_pay')
     GROUP BY ts.session_id
     ORDER BY ts.session_id"
);
foreach ($rows as $r) {
    $sessions[] = [
        'session_id' => (int) $r['session_id'],
        'table_id' => (int) $r['table_id'],
        'status' => $r['status'],
        'opened_at' => $r['opened_at'],
        'bill_label' => $r['bill_label'],
        'waiter_name' => $r['waiter_name'],
        'total' => number_format((float) $r['total'], 2, '.', ''),
        'lines' => (int) $r['line_count'],
    ];
}

$items = [];
$rows = db()->query(
    "SELECT oi.item_id, o.session_id, ts.table_id, oi.dish_name, oi.quantity, oi.item_status
     FROM order_items oi
     JOIN orders o ON o.order_id = oi.order_id
     JOIN table_sessions ts ON ts.session_id = o.session_id
     WHERE ts.status IN ('open', 'to_pay') AND oi.item_status IN ('new', 'claimed', 'ready')
     ORDER BY oi.item_id"
);
foreach ($rows as $r) {
    $items[] = [
        'item_id' => (int) $r['item_id'],
        'session_id' => (int) $r['session_id'],
        'table_id' => (int) $r['table_id'],
        'dish_name' => $r['dish_name'],
        'quantity' => (int) $r['quantity'],
        'item_status' => $r['item_status'],
    ];
}

$occupied = [];
foreach (db()->query('SELECT table_id, occupied_since, occupied_reservation FROM restaurant_tables WHERE occupied_since IS NOT NULL') as $r) {
    $occupied[] = [
        'table_id' => (int) $r['table_id'],
        'since' => $r['occupied_since'],
        'reservation_id' => $r['occupied_reservation'] === null ? null : (int) $r['occupied_reservation'],
    ];
}

$dirty = [];
foreach (db()->query('SELECT table_id, dirty_since FROM restaurant_tables WHERE dirty_since IS NOT NULL') as $r) {
    $dirty[] = ['table_id' => (int) $r['table_id'], 'since' => $r['dirty_since']];
}

// Rezerwacje: trwające i dzisiejsze nadchodzące (do kolorowania stolików).
$reservations = [];
foreach (db()->query(
    "SELECT reservation_id, table_id, guest_first, guest_last, phone, guests, starts_at, ends_at, note, status
     FROM reservations
     WHERE status IN ('booked', 'seated') AND ends_at > NOW() AND starts_at < CURDATE() + INTERVAL 1 DAY
     ORDER BY starts_at"
) as $r) {
    $reservations[] = [
        'reservation_id' => (int) $r['reservation_id'],
        'table_id' => (int) $r['table_id'],
        'guest_first' => $r['guest_first'],
        'guest_last' => $r['guest_last'],
        'phone' => $r['phone'],
        'guests' => (int) $r['guests'],
        'starts_at' => $r['starts_at'],
        'ends_at' => $r['ends_at'],
        'note' => $r['note'],
        'status' => $r['status'],
    ];
}

json_out([
    'success' => true,
    'occupied' => $occupied,
    'dirty' => $dirty,
    'reservations' => $reservations,
    'lead_minutes' => RESERVATION_LEAD_MIN,
    'sessions' => $sessions,
    'items' => $items,
    'server_time' => date('Y-m-d H:i:s'),
]);
