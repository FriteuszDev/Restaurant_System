<?php
require_once __DIR__ . '/auth.php';

require_ajax_post();
require_json_access('edit_tables');

$id = post_int('floor_id');

$stmt = db()->prepare(
    "SELECT COUNT(*) FROM table_sessions ts
     JOIN restaurant_tables t ON t.table_id = ts.table_id
     WHERE t.floor_id = :id AND ts.status IN ('open', 'to_pay')"
);
$stmt->execute([':id' => $id]);
if ((int) $stmt->fetchColumn() > 0) {
    json_fail('Na tym piętrze są otwarte rachunki. Zamknij je przed usunięciem piętra.', 409);
}

$stmt = db()->prepare(
    "SELECT COUNT(*) FROM reservations r JOIN restaurant_tables t ON t.table_id = r.table_id
     WHERE t.floor_id = :id AND r.status IN ('booked', 'seated') AND r.ends_at > NOW()"
);
$stmt->execute([':id' => $id]);
if ((int) $stmt->fetchColumn() > 0) {
    json_fail('Na tym piętrze są nadchodzące rezerwacje. Przenieś je lub usuń przed usunięciem piętra.', 409);
}

db()->prepare('DELETE FROM floors WHERE floor_id = :id')->execute([':id' => $id]);

bump_sync('layout', 'orders');
json_out(['success' => true, 'message' => 'Usunięto piętro razem ze stolikami.']);
