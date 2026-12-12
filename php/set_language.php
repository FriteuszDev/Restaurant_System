<?php
/**
 * Własny język pracownika (klik w swoje imię w górnym pasku).
 * Pusta wartość = język domyślny restauracji.
 */
require_once __DIR__ . '/auth.php';

require_ajax_post();
$me = require_login();

$code = post_str('language');
if ($code !== '' && !language_exists($code)) {
    json_fail('Nieznany język.');
}

db()->prepare('UPDATE employees SET language = :l WHERE employee_id = :id')
    ->execute([':l' => $code === '' ? null : $code, ':id' => $me['employee_id']]);
bump_sync('staff');

json_out(['success' => true, 'language' => $code]);
