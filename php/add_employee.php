<?php
require_once __DIR__ . '/auth.php';

require_ajax_post();
$me = require_json_access('add_employees');

$name = clean_text(post_str('employee_name'), 50);
$surname = clean_text(post_str('employee_surname'), 50);
$password = (string) ($_POST['password'] ?? '');
$gradeId = post_int('grade_id');
$language = post_str('language'); // '' = domyślny restauracji

if (!valid_person_name($name)) {
    json_fail('Imię: 2-50 liter (dozwolone spacja, myślnik i apostrof).');
}
if (!valid_person_name($surname)) {
    json_fail('Nazwisko: 2-50 liter (dozwolone spacja, myślnik i apostrof).');
}
if (!valid_password($password)) {
    json_fail('Hasło musi mieć od 4 do 72 znaków.');
}

if ($language !== '' && !language_exists($language)) {
    json_fail('Nieznany język.');
}

$grade = grade_row($gradeId);
if (!$grade) {
    json_fail('Wybierz stanowisko.');
}
if (!grade_within($grade, $me)) {
    json_fail('Nie możesz przypisać stanowiska z uprawnieniami, których sam nie masz.', 403);
}

db()->prepare(
    'INSERT INTO employees (employee_name, employee_surname, employee_password, grade_id, language) VALUES (:n, :s, :p, :g, :l)'
)->execute([':n' => $name, ':s' => $surname, ':p' => password_hash($password, PASSWORD_DEFAULT), ':g' => $gradeId, ':l' => $language === '' ? null : $language]);
$newId = (int) db()->lastInsertId();

bump_sync('staff');
json_out(['success' => true, 'message' => 'Dodano pracownika.', 'employee_id' => $newId]);
