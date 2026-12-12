<?php
/** Kelner odebrał gotowe danie z wydawki. */
require_once __DIR__ . '/auth.php';

require_ajax_post();
$employee = require_json_access('waiter_access');

$itemId = post_int('item_id');

$stmt = db()->prepare(
    'SELECT oi.item_id, oi.item_status, ts.status AS session_status
     FROM order_items oi
     JOIN orders o ON o.order_id = oi.order_id
     JOIN table_sessions ts ON ts.session_id = o.session_id
     WHERE oi.item_id = :id'
);
$stmt->execute([':id' => $itemId]);
$item = $stmt->fetch();

if (!$item) {
    json_fail('Pozycja nie istnieje.', 404);
}
if ($item['item_status'] !== 'ready') {
    json_fail('Można wydać tylko gotowe danie.', 409);
}
if (!in_array($item['session_status'], ['open', 'to_pay'], true)) {
    json_fail('Rachunek jest już zamknięty.', 409);
}

$stmt = db()->prepare("UPDATE order_items SET item_status = 'served' WHERE item_id = :id AND item_status = 'ready'");
$stmt->execute([':id' => $itemId]);
if ($stmt->rowCount() === 0) {
    json_fail('Ktoś już wydał to danie.', 409);
}

log_kitchen($itemId, 'serve', $employee);
bump_sync('orders');

json_out(['success' => true, 'message' => 'Danie wydane.', 'item_id' => $itemId]);
