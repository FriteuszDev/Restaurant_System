<?php
require_once __DIR__ . '/auth.php';

require_ajax_post();
require_json_access('edit_dishes');

$id = post_int('category_id');
$name = clean_text(post_str('category_name'), 50);
if (!valid_label($name, 2, 50)) {
    json_fail('Nazwa kategorii: od 2 do 50 znaków.');
}

try {
    $stmt = db()->prepare('UPDATE menu_categories SET category_name = :n WHERE category_id = :id');
    $stmt->execute([':n' => $name, ':id' => $id]);
} catch (PDOException $e) {
    json_fail('Taka kategoria już istnieje.', 409);
}

bump_sync('menu');
json_out(['success' => true, 'message' => 'Zapisano kategorię.']);
