<?php
/** Zmiana nazwy i/lub uprawnień stanowiska. */
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/grade_common.php';

require_ajax_post();
$me = require_json_access('edit_grades');

$id = post_int('grade_id');
$name = clean_text(post_str('grade_name'), 50);

$stmt = db()->prepare('SELECT * FROM grades WHERE grade_id = :id');
$stmt->execute([':id' => $id]);
$previous = $stmt->fetch();
if (!$previous) {
    json_fail('Stanowisko nie istnieje.', 404);
}
if (!valid_label($name, 2, 50)) {
    json_fail('Nazwa stanowiska: od 2 do 50 znaków.');
}
// Cudzego stanowiska z większymi uprawnieniami nie wolno zmieniać.
if ($id !== (int) $me['grade_id'] && !grade_within($previous, $me)) {
    json_fail('To stanowisko ma uprawnienia, których nie masz - nie możesz go zmieniać.', 403);
}

$flags = read_grade_flags($me);
assert_can_grant($me, $flags, $previous);

if ($id === (int) $me['grade_id'] && $flags['config_access'] === 0) {
    json_fail('Nie możesz odebrać swojemu stanowisku dostępu do konfiguracji.', 409);
}
if ($flags['config_access'] === 0 && (int) $previous['config_access'] === 1) {
    $count = (int) db()->query('SELECT COUNT(*) FROM grades WHERE config_access = 1')->fetchColumn();
    if ($count <= 1) {
        json_fail('Co najmniej jedno stanowisko musi mieć dostęp do konfiguracji.', 409);
    }
}

$stmt = db()->prepare('SELECT grade_id FROM grades WHERE grade_name = :n AND grade_id != :id');
$stmt->execute([':n' => $name, ':id' => $id]);
if ($stmt->fetch()) {
    json_fail('Stanowisko o tej nazwie już istnieje.', 409);
}

$set = ['grade_name = :grade_name'];
$params = [':grade_name' => $name, ':id' => $id];
foreach ($flags as $f => $v) {
    $set[] = "$f = :$f";
    $params[':' . $f] = $v;
}
db()->prepare('UPDATE grades SET ' . implode(', ', $set) . ' WHERE grade_id = :id')->execute($params);

bump_sync('staff');
json_out(['success' => true, 'message' => 'Zapisano stanowisko.']);
