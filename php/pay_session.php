<?php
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

// Stolik, piętro i nazwiska zapisujemy razem z rachunkiem - historia i statystyki
// zostają poprawne nawet po usunięciu stolika albo pracownika.
$upd = db()->prepare(
    "UPDATE table_sessions ts
     LEFT JOIN restaurant_tables t ON t.table_id = ts.table_id
     LEFT JOIN floors f ON f.floor_id = t.floor_id
     LEFT JOIN employees w ON w.employee_id = ts.waiter_id
     SET ts.status = 'paid', ts.total = :t, ts.paid_at = NOW(), ts.paid_by = :e,
         ts.table_label = t.table_number, ts.floor_label = f.floor_name,
         ts.waiter_label = CONCAT(w.employee_name, ' ', w.employee_surname),
         ts.paid_by_label = :pn
     WHERE ts.session_id = :id AND ts.status IN ('open', 'to_pay')"
);
$upd->execute([
    ':t' => $summary['total'],
    ':e' => $employee['employee_id'],
    ':pn' => employee_full_name($employee),
    ':id' => $session['session_id'],
]);
if ($upd->rowCount() === 0) {
    json_fail('Ten rachunek został już opłacony przez kogoś innego.', 409);
}

$stmt = db()->prepare("SELECT COUNT(*) FROM table_sessions WHERE table_id = :id AND status IN ('open', 'to_pay')");
$stmt->execute([':id' => $session['table_id']]);
$tableFreed = (int) $stmt->fetchColumn() === 0;
if ($tableFreed) {
    // Goście wyszli - stolik trzeba posprzątać, zanim usiądą kolejni.
    db()->prepare('UPDATE restaurant_tables SET dirty_since = NOW() WHERE table_id = :id')
        ->execute([':id' => $session['table_id']]);
    release_table((int) $session['table_id']);
} else {
    refresh_table_status((int) $session['table_id']);
}
bump_sync('orders');

json_out(['success' => true, 'message' => 'Rachunek opłacony.', 'summary' => $summary, 'table_freed' => $tableFreed]);
