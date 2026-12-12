<?php
/** Nazwa rachunku, np. "Pan przy oknie" albo "Firma XYZ". */
require_once __DIR__ . '/auth.php';

require_ajax_post();
require_json_access('waiter_access');

$session = find_session(post_int('session_id'));
if (!$session || !in_array($session['status'], ['open', 'to_pay'], true)) {
    json_fail('Rachunek nie istnieje.', 404);
}

$label = str_replace(['<', '>'], '', clean_text(post_str('label'), 40));
db()->prepare('UPDATE table_sessions SET bill_label = :l WHERE session_id = :id')
    ->execute([':l' => $label === '' ? null : $label, ':id' => $session['session_id']]);
bump_sync('orders');

json_out(['success' => true, 'message' => 'Zmieniono nazwę rachunku.']);
