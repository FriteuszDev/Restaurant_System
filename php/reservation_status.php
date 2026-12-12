<?php
/** Usunięcie rezerwacji albo oznaczenie „nie przyszli”. */
require_once __DIR__ . '/auth.php';

require_ajax_post();
require_json_access('waiter_access');

$id = post_int('reservation_id');
$action = post_str('action');

$stmt = db()->prepare('SELECT reservation_id, table_id, status FROM reservations WHERE reservation_id = :id');
$stmt->execute([':id' => $id]);
$r = $stmt->fetch();
if (!$r) {
    json_fail('Rezerwacja nie istnieje.', 404);
}

if ($action === 'delete') {
    if ($r['status'] === 'seated') {
        json_fail('Goście już siedzą przy stoliku. Zwolnij stolik zamiast usuwać rezerwację.', 409);
    }
    db()->prepare('DELETE FROM reservations WHERE reservation_id = :id')->execute([':id' => $id]);
    $msg = 'Usunięto rezerwację.';
} elseif ($action === 'noshow') {
    if ($r['status'] !== 'booked') {
        json_fail('Tę rezerwację można tylko usunąć.', 409);
    }
    db()->prepare("UPDATE reservations SET status = 'noshow' WHERE reservation_id = :id")->execute([':id' => $id]);
    $msg = 'Oznaczono: goście nie przyszli.';
} else {
    json_fail('Nieznana operacja.');
}

bump_sync('orders');
json_out(['success' => true, 'message' => $msg]);
