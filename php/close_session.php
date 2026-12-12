<?php
/** Podsumowanie rachunku - przechodzi w stan "do zapłaty". Pusty rachunek jest usuwany. */
require_once __DIR__ . '/auth.php';

require_ajax_post();
require_json_access('waiter_access');

$session = find_session(post_int('session_id'));
if (!$session) {
    json_fail('Rachunek nie istnieje.', 404);
}
if ($session['status'] !== 'open') {
    json_fail('Ten rachunek jest już podsumowany.', 409);
}

$tableId = (int) $session['table_id'];
$summary = session_totals((int) $session['session_id']);

if ($summary['items_count'] === 0) {
    db()->prepare('DELETE FROM table_sessions WHERE session_id = :id')->execute([':id' => $session['session_id']]);
    refresh_table_status($tableId);
    bump_sync('orders');
    json_out(['success' => true, 'message' => 'Pusty rachunek został usunięty.', 'cancelled' => true, 'summary' => $summary]);
}

$upd = db()->prepare("UPDATE table_sessions SET status = 'to_pay', total = :t WHERE session_id = :id AND status = 'open'");
$upd->execute([':t' => $summary['total'], ':id' => $session['session_id']]);
if ($upd->rowCount() === 0) {
    json_fail('Ten rachunek został już podsumowany.', 409);
}
refresh_table_status($tableId);
bump_sync('orders');

json_out(['success' => true, 'message' => 'Rachunek czeka na płatność.', 'cancelled' => false, 'summary' => $summary]);
