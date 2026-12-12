<?php
require_once __DIR__ . '/auth.php';

require_ajax_post();
require_json_access('delete_dishes');

$id = post_int('category_id');
// Dania zostają - trafiają do "Bez kategorii" (ON DELETE SET NULL).
db()->prepare('DELETE FROM menu_categories WHERE category_id = :id')->execute([':id' => $id]);

bump_sync('menu');
json_out(['success' => true, 'message' => 'Usunięto kategorię. Jej dania są teraz bez kategorii.']);
