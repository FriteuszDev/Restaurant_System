<?php
/**
 * Wysyła koszyk do kuchni. Gdy session_id = 0, a podano table_id,
 * rachunek zakładany jest automatycznie.
 */
require_once __DIR__ . '/auth.php';

require_ajax_post();
$employee = require_json_access('waiter_access');

$sessionId = post_int('session_id');
$tableId = post_int('table_id');
$items = json_decode((string) ($_POST['items'] ?? ''), true);

if (!is_array($items) || count($items) === 0) {
    json_fail('Koszyk jest pusty.');
}
if (count($items) > 50) {
    json_fail('Za dużo pozycji w jednym zamówieniu (max 50).');
}

$dishIds = [];
foreach ($items as $item) {
    $dishId = (int) ($item['dish_id'] ?? 0);
    $qty = (int) ($item['quantity'] ?? 0);
    $note = clean_text((string) ($item['note'] ?? ''), 255);
    if ($dishId <= 0 || $qty < 1 || $qty > 99) {
        json_fail('Nieprawidłowa pozycja zamówienia.');
    }
    $dishIds[] = $dishId;
}
$dishIds = array_values(array_unique($dishIds));
$ph = implode(',', array_fill(0, count($dishIds), '?'));
$stmt = db()->prepare(
    "SELECT m.dish_id, m.dish_name, m.dish_price, c.category_name
     FROM menu m LEFT JOIN menu_categories c ON c.category_id = m.category_id
     WHERE m.dish_id IN ($ph)"
);
$stmt->execute($dishIds);
$dishes = [];
foreach ($stmt->fetchAll() as $row) {
    $dishes[(int) $row['dish_id']] = $row;
}
foreach ($dishIds as $id) {
    if (!isset($dishes[$id])) {
        json_fail('Jedno z dań zostało w międzyczasie usunięte z menu.', 409);
    }
}

$pdo = db();
$pdo->beginTransaction();

try {
    if ($sessionId > 0) {
        $session = find_session($sessionId);
        if (!$session) {
            throw new RuntimeException('Rachunek nie istnieje (mógł zostać zamknięty).');
        }
        if ($session['status'] !== 'open') {
            throw new RuntimeException('Ten rachunek czeka na płatność - otwórz go ponownie, aby dodać zamówienie.');
        }
        $tableId = (int) $session['table_id'];
    } else {
        ensure_table_can_order($tableId);
        $sessionId = create_session($tableId, (int) $employee['employee_id']);
    }

    $pdo->prepare('INSERT INTO orders (session_id, waiter_id, created_at) VALUES (:s, :w, NOW())')
        ->execute([':s' => $sessionId, ':w' => $employee['employee_id']]);
    $orderId = (int) $pdo->lastInsertId();

    $insert = $pdo->prepare(
        "INSERT INTO order_items (order_id, dish_id, dish_name, dish_price, category_name, quantity, note, item_status)
         VALUES (:order_id, :dish_id, :dish_name, :dish_price, :category_name, :quantity, :note, 'new')"
    );
    foreach ($items as $item) {
        $dishId = (int) $item['dish_id'];
        $note = clean_text((string) ($item['note'] ?? ''), 255);
        $insert->execute([
            ':order_id' => $orderId,
            ':dish_id' => $dishId,
            ':dish_name' => $dishes[$dishId]['dish_name'],
            ':dish_price' => $dishes[$dishId]['dish_price'],
            ':category_name' => $dishes[$dishId]['category_name'],
            ':quantity' => (int) $item['quantity'],
            ':note' => $note === '' ? null : $note,
        ]);
    }

    $pdo->commit();
} catch (RuntimeException $e) {
    $pdo->rollBack();
    json_fail($e->getMessage(), 409);
} catch (Throwable $e) {
    $pdo->rollBack();
    json_fail('Błąd zapisu zamówienia.', 500);
}

refresh_table_status($tableId);
bump_sync('orders');

json_out(['success' => true, 'message' => 'Zamówienie wysłane do kuchni.', 'session_id' => $sessionId, 'order_id' => $orderId]);
