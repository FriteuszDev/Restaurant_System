<?php
require_once __DIR__ . '/auth.php';

require_ajax_post();
$me = require_login();

$key = post_str('key');
$value = clean_text(post_str('value'), 100);
if ($key === 'currency') {
    $value = strtoupper($value) === 'AUTO' ? 'auto' : strtoupper($value);
}

switch ($key) {
    case 'restaurant_name':
        if (empty($me['manage_settings'])) {
            json_fail('Brak uprawnień.', 403);
        }
        if (!valid_label($value, 2, 100)) {
            json_fail('Nazwa restauracji: od 2 do 100 znaków (bez znaków < >).');
        }
        break;

    case 'theme':
        if (empty($me['manage_settings'])) {
            json_fail('Brak uprawnień.', 403);
        }
        if (!theme_exists($value)) {
            json_fail('Nieznany motyw.');
        }
        break;

    case 'floor_view':
        if (empty($me['edit_tables']) && empty($me['manage_settings'])) {
            json_fail('Brak uprawnień.', 403);
        }
        if (!in_array($value, ['grid', 'plan'], true)) {
            json_fail('Nieprawidłowy widok.');
        }
        break;

    case 'language':
        if (empty($me['manage_settings'])) {
            json_fail('Brak uprawnień.', 403);
        }
        if (!language_exists($value)) {
            json_fail('Nieznany język.');
        }
        break;

    case 'currency':
        if (empty($me['manage_settings'])) {
            json_fail('Brak uprawnień.', 403);
        }
        if ($value !== 'auto' && !currency_exists($value)) {
            json_fail('Nieznana waluta.');
        }
        break;

    default:
        json_fail('Nieznane ustawienie.');
}

save_setting($key, $value);
bump_sync($key === 'floor_view' ? 'layout' : 'settings');

json_out(['success' => true, 'message' => 'Zapisano.', 'key' => $key, 'value' => $value]);
