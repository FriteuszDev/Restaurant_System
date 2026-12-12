<?php
/** Goście usiedli przy stoliku (bez rezerwacji albo z rezerwacją). */
require_once __DIR__ . '/auth.php';

require_ajax_post();
require_json_access('waiter_access');

$tableId = post_int('table_id');
$resId = post_int('reservation_id');

$stmt = db()->prepare('SELECT table_id FROM restaurant_tables WHERE table_id = :id');
$stmt->execute([':id' => $tableId]);
if (!$stmt->fetch()) {
    json_fail('Stolik nie istnieje.', 404);
}

if ($resId > 0) {
    $stmt = db()->prepare("SELECT table_id, status FROM reservations WHERE reservation_id = :r");
    $stmt->execute([':r' => $resId]);
    $r = $stmt->fetch();
    if (!$r || (int) $r['table_id'] !== $tableId || $r['status'] !== 'booked') {
        json_fail('Ta rezerwacja nie jest już aktualna.', 409);
    }
}

seat_table($tableId, $resId > 0 ? $resId : null);
bump_sync('orders');

json_out(['success' => true, 'message' => $resId ? 'Goście z rezerwacji usadzeni.' : 'Stolik zajęty.']);
