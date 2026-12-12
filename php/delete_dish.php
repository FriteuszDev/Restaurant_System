<?php
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/upload.php';

require_ajax_post();
require_json_access('delete_dishes');

$dishId = post_int('dish_id');
$stmt = db()->prepare('SELECT image_path FROM menu WHERE dish_id = :id');
$stmt->execute([':id' => $dishId]);
$dish = $stmt->fetch();
if (!$dish) {
    json_fail('Danie nie istnieje.', 404);
}

// Pozycje na rachunkach zachowują nazwę i cenę (kopiowane przy zamówieniu).
db()->prepare('DELETE FROM menu WHERE dish_id = :id')->execute([':id' => $dishId]);
delete_uploaded_file($dish['image_path']);

bump_sync('menu');
json_out(['success' => true, 'message' => 'Usunięto danie.']);
