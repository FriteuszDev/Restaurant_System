<?php
/**
 * Zapis całego planu piętra: nazwa, obrys budynku, elementy stałe i stoliki.
 * Stoliki, których nie ma w przesłanej liście, są usuwane (o ile nie mają
 * otwartego rachunku).
 */
require_once __DIR__ . '/auth.php';

require_ajax_post();
require_json_access('edit_tables');

const ITEM_TYPES = ['kitchen', 'pass', 'bar', 'entrance', 'wc', 'stairs', 'window', 'plant', 'cashier', 'pillar', 'wall', 'storage', 'label'];
const TABLE_SHAPES = ['square', 'round', 'rect'];
const MAX_COLS = 120;
const MAX_ROWS = 120;

$floorId = post_int('floor_id');
$floorName = clean_text(post_str('floor_name'), 50);
$baseRev = post_int('base_rev');
$force = post_str('force') === '1';
$layoutIn = json_decode((string) ($_POST['layout'] ?? ''), true);
$tablesIn = json_decode((string) ($_POST['tables'] ?? ''), true);

$stmt = db()->prepare('SELECT floor_id, layout_rev FROM floors WHERE floor_id = :id');
$stmt->execute([':id' => $floorId]);
$floor = $stmt->fetch();
if (!$floor) {
    json_fail('Piętro nie istnieje (mogło zostać usunięte).', 404);
}
if (!$force && (int) $floor['layout_rev'] !== $baseRev) {
    json_fail('Ktoś inny zmienił w międzyczasie plan tego piętra.', 409, ['conflict' => true]);
}
if (!valid_label($floorName, 1, 50)) {
    json_fail('Nazwa piętra: od 1 do 50 znaków (bez znaków < >).');
}
$stmt = db()->prepare('SELECT floor_id FROM floors WHERE floor_name = :n AND floor_id != :id');
$stmt->execute([':n' => $floorName, ':id' => $floorId]);
if ($stmt->fetch()) {
    json_fail('Inne piętro ma już tę nazwę.', 409);
}

if (!is_array($layoutIn) || !is_array($tablesIn)) {
    json_fail('Nieprawidłowe dane planu.');
}

/* ---- Obrys i elementy ---- */
$cols = max(10, min(MAX_COLS, (int) ($layoutIn['cols'] ?? 40)));
$rows = max(10, min(MAX_ROWS, (int) ($layoutIn['rows'] ?? 28)));

$cells = [];
$rawCells = is_array($layoutIn['cells'] ?? null) ? $layoutIn['cells'] : [];
for ($r = 0; $r < $rows; $r++) {
    $line = (string) ($rawCells[$r] ?? '');
    $line = preg_replace('/[^01]/', '0', $line);
    $cells[] = str_pad(substr($line, 0, $cols), $cols, '0');
}

$clampNum = fn ($v, $min, $max) => max($min, min($max, round((float) $v, 2)));
$clampRot = fn ($v) => ((int) $v % 45 === 0) ? (((int) $v % 360) + 360) % 360 : 0;

$items = [];
foreach (array_slice(is_array($layoutIn['items'] ?? null) ? $layoutIn['items'] : [], 0, 400) as $it) {
    $type = (string) ($it['type'] ?? '');
    if (!in_array($type, ITEM_TYPES, true)) {
        continue;
    }
    $items[] = [
        'id' => substr(preg_replace('/[^a-zA-Z0-9_-]/', '', (string) ($it['id'] ?? '')), 0, 24) ?: bin2hex(random_bytes(4)),
        'type' => $type,
        'x' => $clampNum($it['x'] ?? 0, 0, $cols),
        'y' => $clampNum($it['y'] ?? 0, 0, $rows),
        'w' => $clampNum($it['w'] ?? 1, 0.5, $cols),
        'h' => $clampNum($it['h'] ?? 1, 0.5, $rows),
        'rot' => $clampRot($it['rot'] ?? 0),
        'label' => str_replace(['<', '>'], '', clean_text((string) ($it['label'] ?? ''), 40)),
    ];
}

$layoutJson = json_encode(['v' => 1, 'cols' => $cols, 'rows' => $rows, 'cells' => $cells, 'items' => $items], JSON_UNESCAPED_UNICODE);

/* ---- Stoliki ---- */
if (count($tablesIn) > 400) {
    json_fail('Za dużo stolików na jednym piętrze (max 400).');
}

$existing = [];
$stmt = db()->prepare('SELECT table_id, table_number FROM restaurant_tables WHERE floor_id = :id');
$stmt->execute([':id' => $floorId]);
foreach ($stmt->fetchAll() as $t) {
    $existing[(int) $t['table_id']] = $t['table_number'];
}

$numbers = [];
$tables = [];
foreach ($tablesIn as $t) {
    $number = trim((string) ($t['table_number'] ?? ''));
    if (!valid_table_number($number)) {
        json_fail(t('Numer stolika „{0}”: 1-10 znaków, tylko litery, cyfry, myślnik lub ukośnik.', [mb_substr($number, 0, 12)]));
    }
    $key = mb_strtolower($number);
    if (isset($numbers[$key])) {
        json_fail(t('Numer stolika „{0}” powtarza się na tym piętrze.', [$number]), 409);
    }
    $numbers[$key] = true;

    $chairs = (int) ($t['chairs'] ?? 4);
    if ($chairs < 1 || $chairs > 24) {
        json_fail(t('Stolik {0}: liczba miejsc od 1 do 24.', [$number]));
    }

    $id = (int) ($t['table_id'] ?? 0);
    if ($id > 0 && !isset($existing[$id])) {
        $id = 0; // stolik z innego piętra / usunięty - potraktuj jako nowy
    }

    $hasPos = isset($t['x'], $t['y']) && $t['x'] !== null && $t['y'] !== null;
    $tables[] = [
        'table_id' => $id,
        'key' => substr((string) ($t['key'] ?? ''), 0, 40),
        'table_number' => $number,
        'chairs' => $chairs,
        'shape' => in_array($t['shape'] ?? '', TABLE_SHAPES, true) ? $t['shape'] : 'square',
        'x' => $hasPos ? $clampNum($t['x'], 0, $cols) : null,
        'y' => $hasPos ? $clampNum($t['y'], 0, $rows) : null,
        'w' => $clampNum($t['w'] ?? 2, 1, 20),
        'h' => $clampNum($t['h'] ?? 2, 1, 20),
        'rot' => $clampRot($t['rot'] ?? 0),
    ];
}

$keepIds = array_filter(array_column($tables, 'table_id'));
$toDelete = array_diff(array_keys($existing), $keepIds);

if ($toDelete) {
    $ph = implode(',', array_fill(0, count($toDelete), '?'));
    $stmt = db()->prepare(
        "SELECT DISTINCT t.table_number FROM table_sessions ts
         JOIN restaurant_tables t ON t.table_id = ts.table_id
         WHERE ts.table_id IN ($ph) AND ts.status IN ('open', 'to_pay')"
    );
    $stmt->execute(array_values($toDelete));
    $busy = $stmt->fetchAll(PDO::FETCH_COLUMN);
    if ($busy) {
        json_fail(t('Nie można usunąć stolików z otwartym rachunkiem: {0}.', [implode(', ', $busy)]), 409);
    }
    $stmt = db()->prepare(
        "SELECT DISTINCT t.table_number FROM reservations r
         JOIN restaurant_tables t ON t.table_id = r.table_id
         WHERE r.table_id IN ($ph) AND r.status IN ('booked', 'seated') AND r.ends_at > NOW()"
    );
    $stmt->execute(array_values($toDelete));
    $reserved = $stmt->fetchAll(PDO::FETCH_COLUMN);
    if ($reserved) {
        json_fail(t('Te stoliki mają nadchodzące rezerwacje: {0}. Najpierw przenieś lub usuń rezerwacje.', [implode(', ', $reserved)]), 409);
    }
}

$pdo = db();
$pdo->beginTransaction();
$idMap = [];

try {
    $pdo->prepare('UPDATE floors SET floor_name = :n, layout_json = :l, layout_rev = layout_rev + 1 WHERE floor_id = :id')
        ->execute([':n' => $floorName, ':l' => $layoutJson, ':id' => $floorId]);

    if ($toDelete) {
        $ph = implode(',', array_fill(0, count($toDelete), '?'));
        $pdo->prepare("DELETE FROM restaurant_tables WHERE table_id IN ($ph)")->execute(array_values($toDelete));
    }

    $update = $pdo->prepare(
        'UPDATE restaurant_tables SET table_number = :n, chairs = :c, shape = :s, pos_x = :x, pos_y = :y,
                width = :w, height = :h, rotation = :r WHERE table_id = :id'
    );
    $insert = $pdo->prepare(
        "INSERT INTO restaurant_tables (floor_id, table_number, chairs, status, shape, pos_x, pos_y, width, height, rotation)
         VALUES (:f, :n, :c, 'free', :s, :x, :y, :w, :h, :r)"
    );

    foreach ($tables as $t) {
        $params = [
            ':n' => $t['table_number'], ':c' => $t['chairs'], ':s' => $t['shape'],
            ':x' => $t['x'], ':y' => $t['y'], ':w' => $t['w'], ':h' => $t['h'], ':r' => $t['rot'],
        ];
        if ($t['table_id'] > 0) {
            $update->execute($params + [':id' => $t['table_id']]);
            $idMap[$t['key']] = $t['table_id'];
        } else {
            $insert->execute($params + [':f' => $floorId]);
            $idMap[$t['key']] = (int) $pdo->lastInsertId();
        }
    }

    $pdo->commit();
} catch (Throwable $e) {
    $pdo->rollBack();
    json_fail('Nie udało się zapisać planu.', 500);
}

bump_sync('layout');

$stmt = db()->prepare('SELECT layout_rev FROM floors WHERE floor_id = :id');
$stmt->execute([':id' => $floorId]);

json_out([
    'success' => true,
    'message' => 'Plan zapisany.',
    'layout_rev' => (int) $stmt->fetchColumn(),
    'id_map' => $idMap,
]);
