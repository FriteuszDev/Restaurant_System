<?php
require_once __DIR__ . '/auth.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Location: ' . project_url('client/index.php'));
    exit();
}
require_ajax_post();

const LOGIN_MAX_FAILS = 5;      // nieudane próby...
const LOGIN_WINDOW_MIN = 10;    // ...w ciągu tylu minut blokują logowanie

$employeeId = post_str('employee_id');
$password = (string) ($_POST['password'] ?? '');
$ip = substr((string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'), 0, 45);

if ($employeeId === '' || $password === '') {
    json_fail('Wybierz pracownika i wpisz hasło.');
}
if (!ctype_digit($employeeId) || strlen($password) > 200) {
    json_fail('Nieprawidłowe dane logowania.');
}

// Ochrona przed zgadywaniem haseł: limit nieudanych prób z jednego adresu na konto.
db()->exec('DELETE FROM login_attempts WHERE attempted_at < NOW() - INTERVAL 1 DAY');
$stmt = db()->prepare(
    'SELECT COUNT(*) FROM login_attempts
     WHERE ip = :ip AND employee_id = :e AND attempted_at > NOW() - INTERVAL ' . LOGIN_WINDOW_MIN . ' MINUTE'
);
$stmt->execute([':ip' => $ip, ':e' => (int) $employeeId]);
if ((int) $stmt->fetchColumn() >= LOGIN_MAX_FAILS) {
    json_fail(t('Za dużo nieudanych prób. Spróbuj ponownie za {0} minut.', [LOGIN_WINDOW_MIN]), 429);
}

$stmt = db()->prepare(
    'SELECT e.employee_id, e.employee_password, ' . grade_permission_sql('g') . '
     FROM employees e
     LEFT JOIN grades g ON g.grade_id = e.grade_id
     WHERE e.employee_id = :employee_id'
);
$stmt->execute([':employee_id' => $employeeId]);
$employee = $stmt->fetch();

if (!$employee || !password_verify($password, (string) $employee['employee_password'])) {
    db()->prepare('INSERT INTO login_attempts (ip, employee_id) VALUES (:ip, :e)')
        ->execute([':ip' => $ip, ':e' => (int) $employeeId]);
    usleep(400000);
    json_fail('Nieprawidłowe hasło.', 401);
}

db()->prepare('DELETE FROM login_attempts WHERE ip = :ip AND employee_id = :e')
    ->execute([':ip' => $ip, ':e' => (int) $employee['employee_id']]);

// Starsze hashe przelicz na aktualny algorytm.
if (password_needs_rehash((string) $employee['employee_password'], PASSWORD_DEFAULT)) {
    db()->prepare('UPDATE employees SET employee_password = :p WHERE employee_id = :id')
        ->execute([':p' => password_hash($password, PASSWORD_DEFAULT), ':id' => $employee['employee_id']]);
}

session_regenerate_id(true);
$_SESSION['employee_id'] = (int) $employee['employee_id'];

json_out([
    'success' => true,
    'message' => 'Zalogowano.',
    'redirect' => project_url(default_panel_url($employee)),
]);
