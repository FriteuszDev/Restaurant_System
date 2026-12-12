<?php
/** Gość jednak coś domawia - rachunek wraca ze stanu "do zapłaty" do otwartego. */
require_once __DIR__ . '/auth.php';

require_ajax_post();
require_json_access('waiter_access');

$session = find_session(post_int('session_id'));
if (!$session) {
    json_fail('Rachunek nie istnieje.', 404);
}
if ($session['status'] !== 'to_pay') {
    json_fail('Ten rachunek jest już otwarty.', 409);
}

db()->prepare("UPDATE table_sessions SET status = 'open' WHERE session_id = :id AND status = 'to_pay'")->execute([':id' => $session['session_id']]);
refresh_table_status((int) $session['table_id']);
bump_sync('orders');

json_out(['success' => true, 'message' => 'Rachunek otwarty ponownie.']);
