<?php
require_once __DIR__ . '/auth.php';

require_ajax_post();
$me = require_json_access('delete_employees');

$id = post_int('employee_id');
if ($id === (int) $me['employee_id']) {
    json_fail('Nie możesz usunąć własnego konta.', 409);
}

$stmt = db()->prepare('SELECT grade_id FROM employees WHERE employee_id = :id');
$stmt->execute([':id' => $id]);
$target = $stmt->fetch();
if (!$target) {
    json_fail('Pracownik nie istnieje.', 404);
}
$grade = grade_row($target['grade_id'] === null ? null : (int) $target['grade_id']);
if ($grade && !grade_within($grade, $me)) {
    json_fail('Ta osoba ma uprawnienia, których nie masz - nie możesz jej usunąć.', 403);
}

// Ostatnia osoba z dostępem do konfiguracji nie może zniknąć.
if ($grade && (int) $grade['config_access'] === 1) {
    $admins = (int) db()->query(
        'SELECT COUNT(*) FROM employees e JOIN grades g ON g.grade_id = e.grade_id WHERE g.config_access = 1'
    )->fetchColumn();
    if ($admins <= 1) {
        json_fail('To ostatnia osoba z dostępem do konfiguracji.', 409);
    }
}

db()->prepare('DELETE FROM employees WHERE employee_id = :id')->execute([':id' => $id]);

bump_sync('staff');
json_out(['success' => true, 'message' => 'Usunięto pracownika.']);
