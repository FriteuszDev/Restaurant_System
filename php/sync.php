<?php
/**
 * Lekki endpoint odpytywany co ~1,5 s przez wszystkie panele.
 * Zwraca liczniki zmian - przeglądarka pobiera tylko to, co się zmieniło.
 */
require_once __DIR__ . '/auth.php';

$employee = require_login();

json_out([
    'success' => true,
    'versions' => sync_versions(),
    'theme' => current_theme(),
    'lang' => current_language(),
    'currency' => current_currency(),
    'perm' => permission_fingerprint($employee),
    'restaurant' => restaurant_name(),
    'logo' => get_logo_path(),
    // Czas bazy danych - wszystkie znaczniki czasu (otwarcie, zamówienie) pochodzą z NOW() bazy.
    'server_time' => db()->query('SELECT NOW()')->fetchColumn(),
]);
