<?php
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/upload.php';

require_ajax_post();
require_json_access('add_dishes');

$name = clean_text(post_str('dish_name'), 100);
$desc = clean_text(post_str('dish_desc'), 500);
$price = parse_price(post_str('dish_price'));
$categoryId = post_int('category_id');

if (!valid_label($name, 2, 100)) {
    json_fail('Nazwa dania: od 2 do 100 znaków.');
}
if ($price === null) {
    json_fail('Cena: od 0 do 99 999,99 zł, najwyżej 2 miejsca po przecinku (np. 24,50).');
}
if ($categoryId > 0) {
    $c = db()->prepare('SELECT 1 FROM menu_categories WHERE category_id = :id');
    $c->execute([':id' => $categoryId]);
    if (!$c->fetch()) {
        json_fail('Wybrana kategoria nie istnieje.');
    }
}

$image = store_uploaded_image('image', 'dishes');

try {
    db()->prepare(
        'INSERT INTO menu (dish_name, dish_desc, dish_price, category_id, image_path)
         VALUES (:n, :d, :p, :c, :i)'
    )->execute([
        ':n' => $name,
        ':d' => $desc,
        ':p' => $price,
        ':c' => $categoryId > 0 ? $categoryId : null,
        ':i' => $image,
    ]);
} catch (PDOException $e) {
    delete_uploaded_file($image);
    json_fail('Nie udało się zapisać dania.', 500);
}

$newId = (int) db()->lastInsertId();
bump_sync('menu');
json_out(['success' => true, 'message' => 'Dodano danie.', 'dish_id' => $newId]);
