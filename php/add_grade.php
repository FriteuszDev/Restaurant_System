<?php
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/grade_common.php';

require_ajax_post();
$me = require_json_access('add_grades');

$name = clean_text(post_str('grade_name'), 50);
if (!valid_label($name, 2, 50)) {
    json_fail('Nazwa stanowiska: od 2 do 50 znaków.');
}

$flags = read_grade_flags($me);
assert_can_grant($me, $flags);

$stmt = db()->prepare('SELECT grade_id FROM grades WHERE grade_name = :n');
$stmt->execute([':n' => $name]);
if ($stmt->fetch()) {
    json_fail('Stanowisko o tej nazwie już istnieje.', 409);
}

$cols = array_merge(['grade_name'], array_keys($flags));
$params = [':grade_name' => $name];
foreach ($flags as $f => $v) {
    $params[':' . $f] = $v;
}
db()->prepare(
    'INSERT INTO grades (' . implode(', ', $cols) . ') VALUES (' . implode(', ', array_map(fn ($c) => ':' . $c, $cols)) . ')'
)->execute($params);
$newId = (int) db()->lastInsertId();

bump_sync('staff');
json_out(['success' => true, 'message' => 'Dodano stanowisko.', 'grade_id' => $newId]);
