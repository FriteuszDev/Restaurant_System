<?php
/** Zwolnij stolik. Nie da się, gdy są rachunki z pozycjami - trzeba je rozliczyć. */
require_once __DIR__ . '/auth.php';

require_ajax_post();
require_json_access('waiter_access');

$tableId = post_int('table_id');

$stmt = db()->prepare(
    "SELECT COUNT(DISTINCT s.session_id) AS bills, COUNT(oi.item_id) AS items
     FROM table_sessions s
     LEFT JOIN orders o ON o.session_id = s.session_id
     LEFT JOIN order_items oi ON oi.order_id = o.order_id
     WHERE s.table_id = :id AND s.status IN ('open', 'to_pay')"
);
$stmt->execute([':id' => $tableId]);
$row = $stmt->fetch();
if ((int) $row['items'] > 0) {
    json_fail('Na stoliku są rachunki z zamówieniami. Najpierw je opłać albo anuluj.', 409);
}

// Puste rachunki można bezpiecznie usunąć.
db()->prepare("DELETE FROM table_sessions WHERE table_id = :id AND status IN ('open', 'to_pay')")->execute([':id' => $tableId]);
release_table($tableId);
bump_sync('orders');

json_out(['success' => true, 'message' => 'Stolik wolny.']);
