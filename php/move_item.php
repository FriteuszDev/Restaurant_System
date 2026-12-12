<?php
/**
 * Przenosi pozycję (lub jej część) na inny rachunek tego samego stolika.
 * target_session_id = 0 -> tworzy nowy rachunek.
 */
require_once __DIR__ . '/auth.php';

require_ajax_post();
$employee = require_json_access('waiter_access');

$itemId = post_int('item_id');
$targetId = post_int('target_session_id');
$qty = post_int('quantity');

$pdo = db();
$stmt = $pdo->prepare(
    'SELECT oi.*, o.session_id, o.created_at AS order_created_at, ts.table_id, ts.status AS session_status
     FROM order_items oi
     JOIN orders o ON o.order_id = oi.order_id
     JOIN table_sessions ts ON ts.session_id = o.session_id
     WHERE oi.item_id = :id'
);
$stmt->execute([':id' => $itemId]);
$item = $stmt->fetch();

if (!$item || !in_array($item['session_status'], ['open', 'to_pay'], true)) {
    json_fail('Pozycja nie istnieje.', 404);
}
if ($qty < 1 || $qty > (int) $item['quantity']) {
    $qty = (int) $item['quantity'];
}
if ($targetId === (int) $item['session_id']) {
    json_fail('To ten sam rachunek.');
}

$pdo->beginTransaction();
try {
    if ($targetId > 0) {
        $target = find_session($targetId);
        if (!$target || (int) $target['table_id'] !== (int) $item['table_id'] || !in_array($target['status'], ['open', 'to_pay'], true)) {
            throw new RuntimeException('Docelowy rachunek nie istnieje.');
        }
    } else {
        $targetId = create_session((int) $item['table_id'], (int) $employee['employee_id']);
    }

    // Zachowaj czas pierwotnego zamówienia - kuchnia widzi prawdziwy czas oczekiwania.
    $pdo->prepare('INSERT INTO orders (session_id, waiter_id, created_at) VALUES (:s, :w, :c)')
        ->execute([':s' => $targetId, ':w' => $employee['employee_id'], ':c' => $item['order_created_at']]);
    $newOrderId = (int) $pdo->lastInsertId();

    if ($qty === (int) $item['quantity']) {
        $pdo->prepare('UPDATE order_items SET order_id = :o WHERE item_id = :id')
            ->execute([':o' => $newOrderId, ':id' => $itemId]);
    } else {
        $pdo->prepare('UPDATE order_items SET quantity = quantity - :q WHERE item_id = :id')
            ->execute([':q' => $qty, ':id' => $itemId]);
        $pdo->prepare(
            'INSERT INTO order_items (order_id, dish_id, dish_name, dish_price, quantity, note, item_status, claimed_by, ready_at)
             VALUES (:o, :d, :n, :p, :q, :note, :st, :cb, :ra)'
        )->execute([
            ':o' => $newOrderId,
            ':d' => $item['dish_id'],
            ':n' => $item['dish_name'],
            ':p' => $item['dish_price'],
            ':q' => $qty,
            ':note' => $item['note'],
            ':st' => $item['item_status'],
            ':cb' => $item['claimed_by'],
            ':ra' => $item['ready_at'],
        ]);
    }

    // Usuń puste zamówienie po przeniesieniu.
    $pdo->prepare('DELETE FROM orders WHERE order_id = :o AND NOT EXISTS (SELECT 1 FROM order_items WHERE order_id = :o2)')
        ->execute([':o' => $item['order_id'], ':o2' => $item['order_id']]);

    $pdo->commit();
} catch (RuntimeException $e) {
    $pdo->rollBack();
    json_fail($e->getMessage(), 409);
} catch (Throwable $e) {
    $pdo->rollBack();
    json_fail('Nie udało się przenieść pozycji.', 500);
}

refresh_table_status((int) $item['table_id']);
bump_sync('orders');

json_out(['success' => true, 'message' => 'Przeniesiono pozycję.', 'target_session_id' => $targetId]);
