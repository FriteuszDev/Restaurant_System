<?php
/** Otwiera nowy rachunek na stoliku (stolik może mieć ich kilka). */
require_once __DIR__ . '/auth.php';

require_ajax_post();
$employee = require_json_access('waiter_access');

$tableId = post_int('table_id');
$label = str_replace(['<', '>'], '', clean_text(post_str('label'), 40));

$stmt = db()->prepare('SELECT table_id FROM restaurant_tables WHERE table_id = :id');
$stmt->execute([':id' => $tableId]);
if (!$stmt->fetch()) {
    json_fail('Stolik nie istnieje.', 404);
}

$stmt = db()->prepare("SELECT COUNT(*) FROM table_sessions WHERE table_id = :id AND status IN ('open', 'to_pay')");
$stmt->execute([':id' => $tableId]);
if ((int) $stmt->fetchColumn() >= 20) {
    json_fail('Ten stolik ma już 20 otwartych rachunków.', 409);
}

try {
    ensure_table_can_order($tableId);
} catch (RuntimeException $e) {
    json_fail($e->getMessage(), 409);
}

$sessionId = create_session($tableId, (int) $employee['employee_id'], $label === '' ? null : $label);
refresh_table_status($tableId);
bump_sync('orders');

json_out(['success' => true, 'message' => 'Otwarto nowy rachunek.', 'session_id' => $sessionId]);
