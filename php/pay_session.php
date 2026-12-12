<?php
/** Zapłacono - rachunek trafia do historii. */
require_once __DIR__ . '/auth.php';

require_ajax_post();
$employee = require_json_access('waiter_access');

$session = find_session(post_int('session_id'));
if (!$session) {
    json_fail('Rachunek nie istnieje.', 404);
}
if (!in_array($session['status'], ['open', 'to_pay'], true)) {
    json_fail('Ten rachunek został już opłacony.', 409);
}

$summary = session_totals((int) $session['session_id']);
if ($summary['items_count'] === 0) {
    json_fail('Nie można opłacić pustego rachunku.', 409);
}

$upd = db()->prepare(
    "UPDATE table_sessions SET status = 'paid', total = :t, paid_at = NOW(), paid_by = :e
     WHERE session_id = :id AND status IN ('open', 'to_pay')"
);
$upd->execute([':t' => $summary['total'], ':e' => $employee['employee_id'], ':id' => $session['session_id']]);
if ($upd->rowCount() === 0) {
    json_fail('Ten rachunek został już opłacony przez kogoś innego.', 409);
}

// Ostatni rachunek opłacony - goście wychodzą, stolik wolny.
$stmt = db()->prepare("SELECT COUNT(*) FROM table_sessions WHERE table_id = :id AND status IN ('open', 'to_pay')");
$stmt->execute([':id' => $session['table_id']]);
$tableFreed = (int) $stmt->fetchColumn() === 0;
if ($tableFreed) {
    release_table((int) $session['table_id']);
} else {
    refresh_table_status((int) $session['table_id']);
}
bump_sync('orders');

json_out(['success' => true, 'message' => 'Rachunek opłacony.', 'summary' => $summary, 'table_freed' => $tableFreed]);
