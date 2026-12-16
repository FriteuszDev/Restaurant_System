<?php
require_once __DIR__ . '/auth.php';

require_ajax_post();
$employee = require_json_access('chef_access');

$itemId = post_int('item_id');
$stmt = db()->prepare('SELECT item_id, item_status FROM order_items WHERE item_id = :id');
$stmt->execute([':id' => $itemId]);
$item = $stmt->fetch();

if (!$item) {
    json_fail('Pozycja nie istnieje.', 404);
}
if (!in_array($item['item_status'], ['new', 'claimed'], true)) {
    json_fail('To danie jest już oznaczone jako gotowe.', 409);
}

$stmt = db()->prepare(
    "UPDATE order_items
     SET item_status = 'ready', ready_at = NOW(), claimed_by = COALESCE(claimed_by, :e)
     WHERE item_id = :id AND item_status IN ('new', 'claimed')"
);
$stmt->execute([':e' => $employee['employee_id'], ':id' => $itemId]);
if ($stmt->rowCount() === 0) {
    json_fail('To danie zostało już oznaczone.', 409);
}

// Kto przygotował danie - zapamiętane do statystyk (przetrwa usunięcie konta).
db()->prepare(
    "UPDATE order_items oi
     LEFT JOIN employees e ON e.employee_id = oi.claimed_by
     SET oi.chef_name = COALESCE(CONCAT(e.employee_name, ' ', e.employee_surname), :me)
     WHERE oi.item_id = :id"
)->execute([':me' => employee_full_name($employee), ':id' => $itemId]);

log_kitchen($itemId, 'ready', $employee);
bump_sync('orders');

json_out(['success' => true, 'message' => 'Gotowe - kelner został powiadomiony.', 'item_id' => $itemId]);
