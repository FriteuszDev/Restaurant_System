<?php
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/upload.php';

require_ajax_post();
require_json_access('edit_dishes');

$dishId = post_int('dish_id');
$name = clean_text(post_str('dish_name'), 100);
$desc = clean_text(post_str('dish_desc'), 500);
$price = parse_price(post_str('dish_price'));
$categoryId = post_int('category_id');
$removeImage = post_str('remove_image') === '1';

$stmt = db()->prepare('SELECT dish_id, image_path FROM menu WHERE dish_id = :id');
$stmt->execute([':id' => $dishId]);
$dish = $stmt->fetch();
if (!$dish) {
    json_fail('Danie nie istnieje.', 404);
}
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

$image = $dish['image_path'];
$newImage = store_uploaded_image('image', 'dishes');
if ($newImage !== null) {
    delete_uploaded_file($image);
    $image = $newImage;
} elseif ($removeImage) {
    delete_uploaded_file($image);
    $image = null;
}

db()->prepare(
    'UPDATE menu SET dish_name = :n, dish_desc = :d, dish_price = :p, category_id = :c, image_path = :i WHERE dish_id = :id'
)->execute([
    ':n' => $name,
    ':d' => $desc,
    ':p' => $price,
    ':c' => $categoryId > 0 ? $categoryId : null,
    ':i' => $image,
    ':id' => $dishId,
]);

bump_sync('menu');
json_out(['success' => true, 'message' => 'Zapisano danie.']);
