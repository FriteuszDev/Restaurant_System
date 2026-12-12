<?php
/** Rezerwacje na wybrany dzień (domyślnie dziś). */
require_once __DIR__ . '/auth.php';

require_json_access('waiter_access');

$date = (string) ($_GET['date'] ?? '');
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
    $date = (string) db()->query('SELECT CURDATE()')->fetchColumn();
}

$stmt = db()->prepare(
    "SELECT r.*, t.table_number, t.chairs, f.floor_name, f.floor_id,
            CONCAT(e.employee_name, ' ', e.employee_surname) AS created_by_name
     FROM reservations r
     JOIN restaurant_tables t ON t.table_id = r.table_id
     JOIN floors f ON f.floor_id = t.floor_id
     LEFT JOIN employees e ON e.employee_id = r.created_by
     WHERE r.status <> 'cancelled'
       AND r.starts_at < :d2 + INTERVAL 1 DAY AND r.ends_at > :d1
     ORDER BY r.starts_at"
);
$stmt->execute([':d1' => $date, ':d2' => $date]);

json_out([
    'success' => true,
    'date' => $date,
    'reservations' => array_map('reservation_out', $stmt->fetchAll()),
    'now' => db()->query('SELECT NOW()')->fetchColumn(),
]);

function reservation_out(array $r): array
{
    return [
        'reservation_id' => (int) $r['reservation_id'],
        'table_id' => (int) $r['table_id'],
        'table_number' => (string) $r['table_number'],
        'chairs' => (int) $r['chairs'],
        'floor_id' => (int) $r['floor_id'],
        'floor_name' => $r['floor_name'],
        'guest_first' => $r['guest_first'],
        'guest_last' => $r['guest_last'],
        'phone' => $r['phone'],
        'guests' => (int) $r['guests'],
        'starts_at' => $r['starts_at'],
        'ends_at' => $r['ends_at'],
        'note' => $r['note'],
        'status' => $r['status'],
        'created_by_name' => $r['created_by_name'],
    ];
}
