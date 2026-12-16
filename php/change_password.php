<?php
require_once __DIR__ . '/auth.php';

require_ajax_post();
$me = require_login();

$password = (string) ($_POST['password'] ?? '');
$repeat = (string) ($_POST['password_repeat'] ?? '');

if (!valid_password($password)) {
    json_fail('Nowe hasło musi mieć od 4 do 72 znaków.');
}
if (!hash_equals($password, $repeat)) {
    json_fail('Hasła nie są takie same.');
}
if (strtolower($password) === 'admin') {
    json_fail('To hasło jest zbyt proste. Wybierz inne.');
}

$stmt = db()->prepare('SELECT employee_password FROM employees WHERE employee_id = :id');
$stmt->execute([':id' => $me['employee_id']]);
if (password_verify($password, (string) $stmt->fetchColumn())) {
    json_fail('Nowe hasło musi być inne niż obecne.');
}

db()->prepare('UPDATE employees SET employee_password = :p, must_change_password = 0 WHERE employee_id = :id')
    ->execute([':p' => password_hash($password, PASSWORD_DEFAULT), ':id' => $me['employee_id']]);

bump_sync('staff');
json_out(['success' => true, 'message' => 'Hasło zostało zmienione.']);
