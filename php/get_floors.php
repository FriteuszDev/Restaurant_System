<?php
/** Piętra z planem sali i stolikami. */
require_once __DIR__ . '/auth.php';

require_login();

$floors = db()->query(
    'SELECT floor_id, floor_name, sort_order, layout_json, layout_rev
     FROM floors ORDER BY sort_order, floor_id'
)->fetchAll();

$tables = db()->query(
    'SELECT table_id, floor_id, table_number, chairs, shape, pos_x, pos_y, width, height, rotation
     FROM restaurant_tables
     ORDER BY CAST(table_number AS UNSIGNED), table_number'
)->fetchAll();

$byFloor = [];
foreach ($tables as $t) {
    $byFloor[(int) $t['floor_id']][] = [
        'table_id' => (int) $t['table_id'],
        'table_number' => (string) $t['table_number'],
        'chairs' => (int) $t['chairs'],
        'shape' => $t['shape'] ?: 'square',
        'x' => $t['pos_x'] === null ? null : (float) $t['pos_x'],
        'y' => $t['pos_y'] === null ? null : (float) $t['pos_y'],
        'w' => (float) $t['width'],
        'h' => (float) $t['height'],
        'rot' => (int) $t['rotation'],
    ];
}

$out = [];
foreach ($floors as $f) {
    $layout = null;
    if ($f['layout_json']) {
        $decoded = json_decode($f['layout_json'], true);
        $layout = is_array($decoded) ? $decoded : null;
    }
    $out[] = [
        'floor_id' => (int) $f['floor_id'],
        'floor_name' => $f['floor_name'],
        'layout' => $layout,
        'layout_rev' => (int) $f['layout_rev'],
        'tables' => $byFloor[(int) $f['floor_id']] ?? [],
    ];
}

json_out([
    'success' => true,
    'floors' => $out,
    'floor_view' => get_setting('floor_view') === 'plan' ? 'plan' : 'grid',
]);
