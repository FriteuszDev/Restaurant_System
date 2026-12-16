<?php
/**
 * Usuwa opłacone rachunki z historii (jeden albo wszystkie z wybranego okresu).
 * Otwartych rachunków nie da się tu usunąć.
 */
require_once __DIR__ . '/stats_common.php';

require_ajax_post();
require_json_access('delete_stats');

$mode = post_str('mode');
$pdo = db();

if ($mode === 'bill') {
    $ids = [post_int('session_id')];
    $stmt = $pdo->prepare("SELECT session_id FROM table_sessions WHERE session_id = :id AND status = 'paid'");
    $stmt->execute([':id' => $ids[0]]);
    if (!$stmt->fetch()) {
        json_fail('Ten rachunek nie istnieje albo został już usunięty.', 404);
    }
} elseif ($mode === 'range') {
    [$from, $toExcl] = stats_range($_POST);
    // Zabezpieczenie: klient musi podać, ile rachunków chce usunąć - gdy w międzyczasie
    // ktoś opłacił kolejny, usuwanie się nie wykona i trzeba potwierdzić jeszcze raz.
    $expected = post_int('expected', -1);
    $stmt = $pdo->prepare('SELECT ts.session_id FROM table_sessions ts WHERE ' . stats_where());
    $stmt->execute(stats_params($from, $toExcl));
    $ids = array_map('intval', $stmt->fetchAll(PDO::FETCH_COLUMN));
    if (!$ids) {
        json_fail('W tym okresie nie ma rachunków do usunięcia.', 404);
    }
    if ($expected !== count($ids)) {
        json_fail('Liczba rachunków w tym okresie się zmieniła. Sprawdź i potwierdź ponownie.', 409, ['count' => count($ids)]);
    }
} else {
    json_fail('Nieprawidłowe żądanie.');
}

$deleted = 0;
$pdo->beginTransaction();
try {
    foreach (array_chunk($ids, 500) as $chunk) {
        $ph = implode(',', array_fill(0, count($chunk), '?'));
        // Wpisy historii kuchni tych dań też znikają (inaczej zostałyby „sieroty”).
        $pdo->prepare(
            "DELETE kh FROM kitchen_history kh
             JOIN order_items oi ON oi.item_id = kh.order_item_id
             JOIN orders o ON o.order_id = oi.order_id
             WHERE o.session_id IN ($ph)"
        )->execute($chunk);
        // orders i order_items usuwają się kaskadowo.
        $del = $pdo->prepare("DELETE FROM table_sessions WHERE status = 'paid' AND session_id IN ($ph)");
        $del->execute($chunk);
        $deleted += $del->rowCount();
    }
    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    throw $e;
}

bump_sync('orders');

json_out([
    'success' => true,
    'deleted' => $deleted,
    'message' => t('Usunięto z historii: {0}.', [$deleted]),
]);
