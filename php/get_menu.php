<?php
/** Menu i kategorie. */
require_once __DIR__ . '/auth.php';

require_login();

$categories = db()->query('SELECT category_id, category_name FROM menu_categories ORDER BY category_name')->fetchAll();

$dishes = [];
$rows = db()->query(
    'SELECT m.dish_id, m.dish_name, m.dish_desc, m.dish_price, m.category_id, m.image_path, mc.category_name
     FROM menu m
     LEFT JOIN menu_categories mc ON mc.category_id = m.category_id
     ORDER BY mc.category_name, m.dish_name'
);
foreach ($rows as $r) {
    $dishes[] = [
        'dish_id' => (int) $r['dish_id'],
        'dish_name' => $r['dish_name'],
        'dish_desc' => (string) ($r['dish_desc'] ?? ''),
        'dish_price' => number_format((float) $r['dish_price'], 2, '.', ''),
        'category_id' => $r['category_id'] === null ? null : (int) $r['category_id'],
        'category_name' => $r['category_name'],
        'image' => $r['image_path'] ? $r['image_path'] : null,
    ];
}

json_out([
    'success' => true,
    'categories' => array_map(fn ($c) => ['category_id' => (int) $c['category_id'], 'category_name' => $c['category_name']], $categories),
    'dishes' => $dishes,
]);
