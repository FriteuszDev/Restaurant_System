<?php
/** Anuluje rachunek bez płatności (usuwa go razem z zamówieniami). */
require_once __DIR__ . '/auth.php';

require_ajax_post();
require_json_access('waiter_access');

$session = find_session(post_int('session_id'));
if (!$session) {
    json_fail('Rachunek nie istnieje.', 404);
}
if (!in_array($session['status'], ['open', 'to_pay'], true)) {
    json_fail('Ten rachunek jest już zamknięty.', 409);
}

// orders i order_items usuwają się kaskadowo (ON DELETE CASCADE).
db()->prepare("DELETE FROM table_sessions WHERE session_id = :id AND status IN ('open', 'to_pay')")->execute([':id' => $session['session_id']]);
refresh_table_status((int) $session['table_id']);
bump_sync('orders');

json_out(['success' => true, 'message' => 'Rachunek anulowany.']);
