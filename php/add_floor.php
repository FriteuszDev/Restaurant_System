<?php
/** Nowe piętro / sala. Opcjonalnie kopiuje kształt budynku z innego piętra. */
require_once __DIR__ . '/auth.php';

require_ajax_post();
require_json_access('edit_tables');

$name = clean_text(post_str('floor_name'), 50);
$copyFrom = post_int('copy_from');

if (!valid_label($name, 1, 50)) {
    json_fail('Nazwa piętra: od 1 do 50 znaków (bez znaków < >).');
}
$stmt = db()->prepare('SELECT floor_id FROM floors WHERE floor_name = :n');
$stmt->execute([':n' => $name]);
if ($stmt->fetch()) {
    json_fail('Piętro o tej nazwie już istnieje.', 409);
}

$layout = null;
if ($copyFrom > 0) {
    $stmt = db()->prepare('SELECT layout_json FROM floors WHERE floor_id = :id');
    $stmt->execute([':id' => $copyFrom]);
    $src = json_decode((string) $stmt->fetchColumn(), true);
    if (is_array($src)) {
        // Kopiujemy tylko obrys budynku i stałe elementy (bez stolików).
        $layout = json_encode([
            'v' => 1,
            'cols' => $src['cols'] ?? 40,
            'rows' => $src['rows'] ?? 28,
            'cells' => $src['cells'] ?? [],
            'items' => array_values(array_filter($src['items'] ?? [], fn ($i) => in_array($i['type'] ?? '', ['stairs', 'window', 'pillar', 'wall'], true))),
        ], JSON_UNESCAPED_UNICODE);
    }
}

$order = (int) db()->query('SELECT COALESCE(MAX(sort_order), 0) + 1 FROM floors')->fetchColumn();
db()->prepare('INSERT INTO floors (floor_name, sort_order, layout_json) VALUES (:n, :o, :l)')
    ->execute([':n' => $name, ':o' => $order, ':l' => $layout]);
$newId = (int) db()->lastInsertId();

bump_sync('layout');
json_out(['success' => true, 'message' => 'Dodano piętro.', 'floor_id' => $newId]);
