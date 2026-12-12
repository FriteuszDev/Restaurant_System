<?php
require_once __DIR__ . '/auth.php';

require_ajax_post();
require_json_access('add_dishes');

$name = clean_text(post_str('category_name'), 50);
if (!valid_label($name, 2, 50)) {
    json_fail('Nazwa kategorii: od 2 do 50 znaków.');
}

try {
    db()->prepare('INSERT INTO menu_categories (category_name) VALUES (:n)')->execute([':n' => $name]);
} catch (PDOException $e) {
    json_fail('Taka kategoria już istnieje.', 409);
}

$newId = (int) db()->lastInsertId();
bump_sync('menu');
json_out(['success' => true, 'message' => 'Dodano kategorię.', 'category_id' => $newId]);
