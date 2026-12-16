<?php
require_once __DIR__ . '/auth.php';

require_ajax_post();
$me = require_json_access('edit_employees');

$id = post_int('employee_id');
$name = clean_text(post_str('employee_name'), 50);
$surname = clean_text(post_str('employee_surname'), 50);
$gradeId = post_int('grade_id');
$language = post_str('language'); // '' = domyślny restauracji
$password = (string) ($_POST['password'] ?? '');
$isMe = $id === (int) $me['employee_id'];

$stmt = db()->prepare('SELECT employee_id, grade_id FROM employees WHERE employee_id = :id');
$stmt->execute([':id' => $id]);
$target = $stmt->fetch();
if (!$target) {
    json_fail('Pracownik nie istnieje.', 404);
}

// Nie wolno edytować (ani zmieniać hasła) osobie z większymi uprawnieniami.
$current = grade_row($target['grade_id'] === null ? null : (int) $target['grade_id']);
if (!$isMe && $current && !grade_within($current, $me)) {
    json_fail('Ta osoba ma uprawnienia, których nie masz - nie możesz jej edytować.', 403);
}

if (!valid_person_name($name)) {
    json_fail('Imię: 2-50 liter (dozwolone spacja, myślnik i apostrof).');
}
if (!valid_person_name($surname)) {
    json_fail('Nazwisko: 2-50 liter (dozwolone spacja, myślnik i apostrof).');
}
if ($password !== '' && !valid_password($password)) {
    json_fail('Nowe hasło musi mieć od 4 do 72 znaków.');
}

if ($language !== '' && !language_exists($language)) {
    json_fail('Nieznany język.');
}

$grade = grade_row($gradeId);
if (!$grade) {
    json_fail('Wybierz stanowisko.');
}
$gradeChanges = (int) $target['grade_id'] !== $gradeId;
if ($gradeChanges && !grade_within($grade, $me)) {
    json_fail('Nie możesz przypisać stanowiska z uprawnieniami, których sam nie masz.', 403);
}
if ($isMe && (int) $grade['config_access'] !== 1) {
    json_fail('Nie możesz odebrać sobie dostępu do konfiguracji.', 409);
}

$sql = 'UPDATE employees SET employee_name = :n, employee_surname = :s, grade_id = :g, language = :l';
$params = [':n' => $name, ':s' => $surname, ':g' => $gradeId, ':l' => $language === '' ? null : $language, ':id' => $id];
if ($password !== '') {
    $sql .= ', employee_password = :p' . ($isMe ? ', must_change_password = 0' : '');
    $params[':p'] = password_hash($password, PASSWORD_DEFAULT);
}
db()->prepare($sql . ' WHERE employee_id = :id')->execute($params);

bump_sync('staff');
json_out(['success' => true, 'message' => 'Zapisano pracownika.']);
