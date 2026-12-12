<?php
/**
 * Bezpieczny zapis przesłanego obrazka. Typ sprawdzany po zawartości pliku,
 * nazwa losowa, rozszerzenie nadawane przez serwer.
 * Zwraca ścieżkę względną od katalogu projektu albo kończy żądanie błędem.
 */
function store_uploaded_image(string $field, string $subdir, int $maxBytes = 5242880): ?string
{
    if (!isset($_FILES[$field]) || !is_array($_FILES[$field])) {
        return null;
    }
    $file = $_FILES[$field];
    if ((int) $file['error'] === UPLOAD_ERR_NO_FILE) {
        return null;
    }
    if ((int) $file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
        json_fail('Nie udało się przesłać pliku.');
    }
    if ((int) $file['size'] <= 0 || (int) $file['size'] > $maxBytes) {
        json_fail(t('Plik jest pusty albo za duży (max {0} MB).', [round($maxBytes / 1048576)]));
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = (string) $finfo->file($file['tmp_name']);
    $extByMime = ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/webp' => 'webp', 'image/gif' => 'gif'];
    if (!isset($extByMime[$mime])) {
        json_fail('Dozwolone formaty: PNG, JPG, WEBP, GIF.');
    }
    if (@getimagesize($file['tmp_name']) === false) {
        json_fail('Plik nie jest prawidłowym obrazem.');
    }

    $root = dirname(__DIR__);
    $dir = $root . '/uploads/' . trim($subdir, '/');
    if (!is_dir($dir) && !mkdir($dir, 0755, true)) {
        json_fail('Brak uprawnień do zapisu w katalogu uploads.', 500);
    }

    $name = bin2hex(random_bytes(10)) . '.' . $extByMime[$mime];
    if (!move_uploaded_file($file['tmp_name'], $dir . '/' . $name)) {
        json_fail('Nie udało się zapisać pliku.', 500);
    }

    return 'uploads/' . trim($subdir, '/') . '/' . $name;
}

function delete_uploaded_file(?string $relative): void
{
    if (!$relative || !str_starts_with($relative, 'uploads/') || str_contains($relative, '..')) {
        return;
    }
    $path = dirname(__DIR__) . '/' . $relative;
    if (is_file($path)) {
        @unlink($path);
    }
}
