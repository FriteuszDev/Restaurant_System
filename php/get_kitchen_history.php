<?php
require_once __DIR__ . '/auth.php';

require_json_access('chef_access');

$rows = db()->query(
    'SELECT history_id, order_item_id, dish_name, quantity, action_type, employee_id, employee_name, created_at
     FROM kitchen_history
     ORDER BY created_at DESC, history_id DESC
     LIMIT 500'
);

$history = [];
foreach ($rows as $r) {
    $history[] = [
        'history_id' => (int) $r['history_id'],
        'dish_name' => $r['dish_name'],
        'quantity' => (int) $r['quantity'],
        'action_type' => $r['action_type'],
        'employee_id' => $r['employee_id'] === null ? null : (int) $r['employee_id'],
        'employee_name' => $r['employee_name'],
        'created_at' => $r['created_at'],
    ];
}

json_out(['success' => true, 'history' => $history]);
