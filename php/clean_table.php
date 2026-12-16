<?php
require_once __DIR__ . '/auth.php';

require_ajax_post();
require_json_access('waiter_access');

$tableId = post_int('table_id');

$stmt = db()->prepare('SELECT table_id FROM restaurant_tables WHERE table_id = :id');
$stmt->execute([':id' => $tableId]);
if (!$stmt->fetch()) {
    json_fail('Stolik nie istnieje.', 404);
}

$upd = db()->prepare('UPDATE restaurant_tables SET dirty_since = NULL WHERE table_id = :id AND dirty_since IS NOT NULL');
$upd->execute([':id' => $tableId]);
refresh_table_status($tableId);
bump_sync('orders');

json_out(['success' => true, 'message' => $upd->rowCount() > 0 ? 'Stolik posprzątany.' : 'Stolik był już posprzątany.']);
