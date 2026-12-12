<?php
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/upload.php';

require_ajax_post();
require_setting_access();

if (post_str('remove') === '1') {
    delete_uploaded_file(get_logo_path());
    save_logo_setting(null);
    bump_sync('settings');
    json_out(['success' => true, 'message' => 'Usunięto logo.']);
}

$path = store_uploaded_image('logo', 'logo', 2 * 1024 * 1024);
if ($path === null) {
    json_fail('Wybierz plik z logo.');
}

$old = get_logo_path();
save_logo_setting($path);
if ($old && $old !== $path) {
    delete_uploaded_file($old);
}

try {
    log_current_logo($path, (string) ($_FILES['logo']['name'] ?? ''), (int) filesize(dirname(__DIR__) . '/' . $path), mime_content_type(dirname(__DIR__) . '/' . $path) ?: null);
} catch (Throwable $e) {
    // log jest pomocniczy - brak tabeli nie blokuje zmiany logo
}

bump_sync('settings');
json_out(['success' => true, 'message' => 'Zapisano logo.', 'logo' => $path]);
