<?php
/** Kucharz bierze danie do przygotowania. */
require_once __DIR__ . '/auth.php';

require_ajax_post();
$employee = require_json_access('chef_access');

$itemId = post_int('item_id');
$stmt = db()->prepare('SELECT item_id, item_status, claimed_by FROM order_items WHERE item_id = :id');
$stmt->execute([':id' => $itemId]);
$item = $stmt->fetch();

if (!$item) {
    json_fail('Pozycja nie istnieje.', 404);
}
if ($item['item_status'] === 'claimed') {
    $who = employee_full_name_by_id((int) $item['claimed_by']) ?? t('inny kucharz');
    json_fail(t('To danie przygotowuje już: {0}.', [$who]), 409);
}
if ($item['item_status'] !== 'new') {
    json_fail('To danie jest już gotowe.', 409);
}

$stmt = db()->prepare("UPDATE order_items SET item_status = 'claimed', claimed_by = :e WHERE item_id = :id AND item_status = 'new'");
$stmt->execute([':e' => $employee['employee_id'], ':id' => $itemId]);
if ($stmt->rowCount() === 0) {
    json_fail('Ktoś inny właśnie wziął to danie.', 409);
}

log_kitchen($itemId, 'claim', $employee);
bump_sync('orders');

json_out(['success' => true, 'message' => 'Wziąłeś danie do przygotowania.', 'item_id' => $itemId]);
