<?php
require_once __DIR__ . '/auth.php';

require_ajax_post();
$me = require_json_access('delete_grades');

$id = post_int('grade_id');
if ($id === (int) $me['grade_id']) {
    json_fail('Nie możesz usunąć własnego stanowiska.', 409);
}

$grade = grade_row($id);
if (!$grade) {
    json_fail('Stanowisko nie istnieje.', 404);
}
if (!grade_within($grade, $me)) {
    json_fail('To stanowisko ma uprawnienia, których nie masz - nie możesz go usunąć.', 403);
}
if ((int) $grade['config_access'] === 1 && (int) db()->query('SELECT COUNT(*) FROM grades WHERE config_access = 1')->fetchColumn() <= 1) {
    json_fail('Co najmniej jedno stanowisko musi mieć dostęp do konfiguracji.', 409);
}

$stmt = db()->prepare('SELECT COUNT(*) FROM employees WHERE grade_id = :id');
$stmt->execute([':id' => $id]);
if ((int) $stmt->fetchColumn() > 0) {
    json_fail('Najpierw przenieś pracowników z tego stanowiska na inne.', 409);
}

db()->prepare('DELETE FROM grades WHERE grade_id = :id')->execute([':id' => $id]);

bump_sync('staff');
json_out(['success' => true, 'message' => 'Usunięto stanowisko.']);
