<?php
/**
 * Sesja, uprawnienia, odpowiedzi JSON i wspólne helpery.
 */

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/themes.php';
require_once __DIR__ . '/validate.php';
require_once __DIR__ . '/i18n.php';

// Błędy i nagłówki bezpieczeństwa

// Nigdy nie pokazuj użytkownikowi szczegółów błędów (ścieżek, zapytań SQL).
ini_set('display_errors', '0');
ini_set('log_errors', '1');

set_exception_handler(function (Throwable $e): void {
    error_log('[Restaurant_System] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    if (!headers_sent()) {
        http_response_code(500);
    }
    $ajax = strtolower($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') === 'xmlhttprequest';
    if ($ajax) {
        if (!headers_sent()) {
            header('Content-Type: application/json; charset=utf-8');
        }
        echo json_encode(['success' => false, 'message' => t('Wystąpił błąd serwera. Spróbuj ponownie.')], JSON_UNESCAPED_UNICODE);
    } else {
        echo htmlspecialchars(t('Wystąpił błąd serwera. Spróbuj odświeżyć stronę.'), ENT_QUOTES, 'UTF-8');
    }
    exit();
});

/** Losowy nonce dla skryptów inline na stronach HTML (Content-Security-Policy). */
function csp_nonce(): string
{
    static $nonce = null;
    if ($nonce === null) {
        $nonce = base64_encode(random_bytes(16));
    }

    return $nonce;
}

if (!headers_sent()) {
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: same-origin');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
}

$httpsOn = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['SERVER_PORT'] ?? '') === '443');
if ($httpsOn) {
    ini_set('session.cookie_secure', '1');
}

ini_set('session.cookie_httponly', '1');
ini_set('session.cookie_samesite', 'Lax');
ini_set('session.use_only_cookies', '1');
ini_set('session.use_strict_mode', '1');
session_cache_limiter('nocache');

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

// Odpowiedzi

function json_out(array $payload, int $code = 200): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    // Komunikaty dla użytkownika zawsze w jego języku.
    if (isset($payload['message']) && is_string($payload['message'])) {
        $payload['message'] = t($payload['message']);
    }
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit();
}

function json_fail(string $message, int $code = 400, array $extra = []): void
{
    json_out(array_merge(['success' => false, 'message' => $message], $extra), $code);
}

function is_ajax_request(): bool
{
    return strtolower($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') === 'xmlhttprequest';
}

/**
 * Każda operacja zmieniająca dane musi przyjść jako POST z nagłówkiem
 * X-Requested-With. Obca strona nie może go ustawić bez zgody CORS,
 * więc to prosta ochrona przed CSRF.
 */
function require_ajax_post(): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST' || !is_ajax_request()) {
        json_fail('Nieprawidłowe żądanie.', 405);
    }
}

function post_int(string $key, int $default = 0): int
{
    return (int) ($_POST[$key] ?? $default);
}

function post_str(string $key, string $default = ''): string
{
    return trim((string) ($_POST[$key] ?? $default));
}

// Pracownik i uprawnienia

function grade_permission_flags(): array
{
    return [
        'chef_access', 'waiter_access', 'config_access',
        'add_dishes', 'delete_dishes', 'edit_dishes',
        'add_employees', 'delete_employees', 'edit_employees',
        'add_grades', 'delete_grades', 'edit_grades',
        'edit_tables', 'manage_settings',
        'view_stats', 'delete_stats',
    ];
}

function grade_permission_labels(): array
{
    return [
        'waiter_access' => t('Panel kelnera'),
        'chef_access' => t('Panel kuchni'),
        'config_access' => t('Panel konfiguracji'),
        'add_dishes' => t('Dodawanie dań'),
        'edit_dishes' => t('Edycja dań'),
        'delete_dishes' => t('Usuwanie dań'),
        'add_employees' => t('Dodawanie pracowników'),
        'edit_employees' => t('Edycja pracowników'),
        'delete_employees' => t('Usuwanie pracowników'),
        'add_grades' => t('Dodawanie stanowisk'),
        'edit_grades' => t('Edycja stanowisk'),
        'delete_grades' => t('Usuwanie stanowisk'),
        'edit_tables' => t('Sala i stoliki'),
        'manage_settings' => t('Ustawienia i wygląd'),
        'view_stats' => t('Podgląd statystyk'),
        'delete_stats' => t('Usuwanie historii'),
    ];
}

function grade_permission_sql(string $alias = 'g'): string
{
    return implode(', ', array_map(fn ($f) => $alias . '.' . $f, grade_permission_flags()));
}

function current_employee(): ?array
{
    static $employee = null;
    static $loaded = false;

    if (empty($_SESSION['employee_id'])) {
        return null;
    }

    if (!$loaded) {
        $loaded = true;
        $stmt = db()->prepare(
            'SELECT e.employee_id, e.employee_name, e.employee_surname, e.grade_id, e.language, e.must_change_password,
                    g.grade_name, ' . grade_permission_sql('g') . '
             FROM employees e
             LEFT JOIN grades g ON g.grade_id = e.grade_id
             WHERE e.employee_id = :employee_id'
        );
        $stmt->execute([':employee_id' => $_SESSION['employee_id']]);
        $employee = $stmt->fetch() ?: null;
    }

    return $employee;
}

function employee_full_name(array $employee): string
{
    return trim($employee['employee_name'] . ' ' . $employee['employee_surname']);
}

function employee_full_name_by_id(?int $employeeId): ?string
{
    if (!$employeeId) {
        return null;
    }
    $stmt = db()->prepare('SELECT employee_name, employee_surname FROM employees WHERE employee_id = :id');
    $stmt->execute([':id' => $employeeId]);
    $row = $stmt->fetch();

    return $row ? trim($row['employee_name'] . ' ' . $row['employee_surname']) : null;
}

/** Odcisk uprawnień - gdy się zmieni, otwarte strony przeładowują się same. */
function permission_fingerprint(array $employee): string
{
    $parts = [$employee['grade_id'] ?? 0];
    foreach (grade_permission_flags() as $flag) {
        $parts[] = (int) !empty($employee[$flag]);
    }

    return substr(md5(implode('|', $parts)), 0, 12);
}

function can_grant_permission(array $employee, string $flag): bool
{
    return in_array($flag, grade_permission_flags(), true) && !empty($employee[$flag]);
}

function has_grade_management(array $employee): bool
{
    return !empty($employee['add_grades']) || !empty($employee['delete_grades']) || !empty($employee['edit_grades']);
}

function default_panel_url(array $employee): string
{
    if (must_change_password($employee)) {
        return 'client/config_panel/config_panel.php#employees';
    }
    // Kto ma dostęp do konfiguracji (np. pierwsze konto administratora), zaczyna od niej.
    if (!empty($employee['config_access'])) {
        return 'client/config_panel/config_panel.php';
    }
    if (!empty($employee['waiter_access'])) {
        return 'client/waiter_panel/waiter_panel.php';
    }
    if (!empty($employee['chef_access'])) {
        return 'client/chef_panel/chef_panel.php';
    }
    if (!empty($employee['config_access'])) {
        return 'client/config_panel/config_panel.php';
    }

    return 'client/index.php';
}

/** Konto musi zmienić hasło, zanim zrobi cokolwiek innego (np. fabryczne „admin”). */
function must_change_password(array $employee): bool
{
    return !empty($employee['must_change_password']) && !empty($employee['config_access']);
}

function require_login(): array
{
    $employee = current_employee();

    if (!$employee) {
        if (is_ajax_request()) {
            json_fail('Sesja wygasła. Zaloguj się ponownie.', 401);
        }
        header('Location: ' . project_url('client/index.php'));
        exit();
    }

    // Do czasu zmiany hasła serwer przepuszcza tylko to, co potrzebne do jej wykonania.
    if (must_change_password($employee)) {
        $script = basename((string) ($_SERVER['SCRIPT_NAME'] ?? ''));
        $allowed = ['config_panel.php', 'get_config_data.php', 'change_password.php', 'sync.php', 'set_language.php'];
        if (!in_array($script, $allowed, true)) {
            if (is_ajax_request()) {
                json_fail('Najpierw ustaw nowe hasło.', 403);
            }
            header('Location: ' . project_url('client/config_panel/config_panel.php') . '#employees');
            exit();
        }
    }

    // Zwolnij blokadę pliku sesji - inaczej równoległe żądania (odświeżanie
    // na żywo) czekałyby na siebie nawzajem.
    session_write_close();

    return $employee;
}

function require_panel_access(string $flag): array
{
    $employee = require_login();

    if (empty($employee[$flag])) {
        if (is_ajax_request()) {
            json_fail('Brak dostępu do tej sekcji.', 403);
        }
        header('Location: ' . project_url('client/index.php') . '?denied=1');
        exit();
    }

    return $employee;
}

function require_json_access(?string $flag = null): array
{
    $employee = require_login();

    if ($flag !== null && empty($employee[$flag])) {
        json_fail('Brak uprawnień do tej operacji.', 403);
    }

    return $employee;
}

function require_setting_access(): array
{
    return require_json_access('manage_settings');
}

// Ustawienia, logo, adresy

const LOGO_SETTING_KEY = 'restaurant_logo';

function get_setting(string $key): ?string
{
    $stmt = db()->prepare('SELECT setting_value FROM settings WHERE setting_key = :key');
    $stmt->execute([':key' => $key]);
    $row = $stmt->fetch();

    return $row ? $row['setting_value'] : null;
}

function save_setting(string $key, ?string $value): void
{
    $stmt = db()->prepare(
        'INSERT INTO settings (setting_key, setting_value) VALUES (:key, :value)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)'
    );
    $stmt->execute([':key' => $key, ':value' => $value]);
}

function save_logo_setting(?string $path): void
{
    $stmt = db()->prepare(
        'INSERT INTO settings (setting_key, setting_value, restaurant_logo) VALUES (:key, :value, :logo)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), restaurant_logo = VALUES(restaurant_logo)'
    );
    $stmt->execute([':key' => LOGO_SETTING_KEY, ':value' => $path, ':logo' => $path]);
}

function get_logo_path(): ?string
{
    $value = get_setting(LOGO_SETTING_KEY);
    if ($value === null || trim($value) === '') {
        return null;
    }
    $value = ltrim(str_replace('\\', '/', trim($value)), '/');

    // Wpis w bazie, a pliku brak (np. świeża instalacja z cudzego dumpa).
    if (!preg_match('#^(https?:)?//#i', $value) && !is_file(dirname(__DIR__) . '/' . $value)) {
        return null;
    }

    return $value;
}

function logo_url(?string $path = null): ?string
{
    $path = $path ?? get_logo_path();
    if ($path === null || $path === '') {
        return null;
    }
    if (preg_match('#^(https?:)?//#i', $path)) {
        return $path;
    }

    return project_url($path);
}

function log_current_logo(string $path, string $originalName, ?int $fileSize, ?string $mimeType): void
{
    $stmt = db()->prepare(
        'INSERT INTO current_logo (filename, original_name, file_size, mime_type, settings_key)
         VALUES (:filename, :original_name, :file_size, :mime_type, :settings_key)'
    );
    $stmt->execute([
        ':filename' => $path,
        ':original_name' => $originalName,
        ':file_size' => $fileSize,
        ':mime_type' => $mimeType,
        ':settings_key' => LOGO_SETTING_KEY,
    ]);
}

function current_theme(): string
{
    $theme = get_setting('theme') ?? DEFAULT_THEME;

    return theme_exists($theme) ? $theme : DEFAULT_THEME;
}

function restaurant_name(): string
{
    $name = get_setting('restaurant_name');

    return ($name === null || $name === '') ? t('Moja restauracja') : $name;
}

/**
 * Względna ścieżka od aktualnie wykonywanego skryptu do katalogu projektu.
 * Dzięki temu projekt działa w dowolnym podkatalogu serwera.
 */
function project_url(string $relative = ''): string
{
    $root = str_replace('\\', '/', realpath(dirname(__DIR__)));
    $script = str_replace('\\', '/', realpath($_SERVER['SCRIPT_FILENAME'] ?? '') ?: '');
    $scriptDir = $script !== '' ? dirname($script) : $root;

    $prefix = '';
    if ($scriptDir !== $root && str_starts_with($scriptDir, $root . '/')) {
        $depth = substr_count(substr($scriptDir, strlen($root) + 1), '/') + 1;
        $prefix = str_repeat('../', $depth);
    }

    return $prefix . ltrim($relative, '/');
}

// Odświeżanie na żywo

/**
 * Zakresy: orders, menu, layout, staff, settings.
 * Każda zmiana danych podbija licznik - przeglądarki odpytują sync.php
 * i pobierają tylko to, co się zmieniło.
 */
function bump_sync(string ...$scopes): void
{
    $stmt = db()->prepare(
        'INSERT INTO sync_state (scope, version) VALUES (:scope, 1)
         ON DUPLICATE KEY UPDATE version = version + 1'
    );
    foreach ($scopes as $scope) {
        $stmt->execute([':scope' => $scope]);
    }
}

function sync_versions(): array
{
    $out = ['orders' => 0, 'menu' => 0, 'layout' => 0, 'staff' => 0, 'settings' => 0];
    foreach (db()->query('SELECT scope, version FROM sync_state') as $row) {
        $out[$row['scope']] = (int) $row['version'];
    }

    return $out;
}

// Stoliki i rachunki

/** Status stolika wynika z jego otwartych rachunków. */
function refresh_table_status(int $tableId): void
{
    $stmt = db()->prepare(
        "SELECT
            SUM(status = 'open') AS open_count,
            SUM(status = 'to_pay') AS to_pay_count
         FROM table_sessions
         WHERE table_id = :id AND status IN ('open', 'to_pay')"
    );
    $stmt->execute([':id' => $tableId]);
    $row = $stmt->fetch();

    $occ = db()->prepare('SELECT occupied_since FROM restaurant_tables WHERE table_id = :id');
    $occ->execute([':id' => $tableId]);
    $occupied = $occ->fetchColumn();

    $dirty = db()->prepare('SELECT dirty_since FROM restaurant_tables WHERE table_id = :id');
    $dirty->execute([':id' => $tableId]);
    $isDirty = (bool) $dirty->fetchColumn();

    $status = $occupied ? 'occupied' : ($isDirty ? 'dirty' : 'free');
    if ((int) $row['open_count'] > 0) {
        $status = 'occupied';
    } elseif ((int) $row['to_pay_count'] > 0) {
        $status = 'to_pay';
    }

    db()->prepare('UPDATE restaurant_tables SET status = :s WHERE table_id = :id')
        ->execute([':s' => $status, ':id' => $tableId]);
}

function find_session(int $sessionId): ?array
{
    $stmt = db()->prepare('SELECT session_id, table_id, status, bill_label FROM table_sessions WHERE session_id = :id');
    $stmt->execute([':id' => $sessionId]);

    return $stmt->fetch() ?: null;
}

function create_session(int $tableId, int $waiterId, ?string $label = null): int
{
    $stmt = db()->prepare(
        "INSERT INTO table_sessions (table_id, waiter_id, status, opened_at, bill_label)
         VALUES (:table_id, :waiter_id, 'open', NOW(), :label)"
    );
    $stmt->execute([':table_id' => $tableId, ':waiter_id' => $waiterId, ':label' => $label]);

    return (int) db()->lastInsertId();
}

function session_totals(int $sessionId): array
{
    $stmt = db()->prepare(
        'SELECT COUNT(*) AS items_count, COALESCE(SUM(oi.quantity * oi.dish_price), 0) AS total
         FROM order_items oi
         JOIN orders o ON o.order_id = oi.order_id
         WHERE o.session_id = :id'
    );
    $stmt->execute([':id' => $sessionId]);
    $row = $stmt->fetch();

    return [
        'items_count' => (int) $row['items_count'],
        'total' => number_format((float) $row['total'], 2, '.', ''),
    ];
}

function log_kitchen(int $itemId, string $action, array $employee): void
{
    $stmt = db()->prepare('SELECT dish_name, quantity FROM order_items WHERE item_id = :id');
    $stmt->execute([':id' => $itemId]);
    $dish = $stmt->fetch();
    if (!$dish) {
        return;
    }

    db()->prepare(
        'INSERT INTO kitchen_history (order_item_id, dish_name, quantity, action_type, employee_id, employee_name)
         VALUES (:item_id, :dish_name, :quantity, :action, :employee_id, :employee_name)'
    )->execute([
        ':item_id' => $itemId,
        ':dish_name' => $dish['dish_name'],
        ':quantity' => (int) $dish['quantity'],
        ':action' => $action,
        ':employee_id' => $employee['employee_id'],
        ':employee_name' => employee_full_name($employee),
    ]);
}

// Zajęcie stolika i rezerwacje

/** Ile minut przed rezerwacją można już przyjmować zamówienia. */
const RESERVATION_LEAD_MIN = 15;

function seat_table(int $tableId, ?int $reservationId = null): void
{
    db()->prepare(
        'UPDATE restaurant_tables
         SET occupied_since = COALESCE(occupied_since, NOW()),
             occupied_reservation = COALESCE(:r, occupied_reservation)
         WHERE table_id = :id'
    )->execute([':r' => $reservationId, ':id' => $tableId]);
    if ($reservationId) {
        db()->prepare("UPDATE reservations SET status = 'seated' WHERE reservation_id = :r AND status = 'booked'")
            ->execute([':r' => $reservationId]);
    }
    refresh_table_status($tableId);
}

function release_table(int $tableId): void
{
    $stmt = db()->prepare('SELECT occupied_reservation FROM restaurant_tables WHERE table_id = :id');
    $stmt->execute([':id' => $tableId]);
    $resId = (int) $stmt->fetchColumn();
    if ($resId) {
        db()->prepare("UPDATE reservations SET status = 'done', ends_at = LEAST(ends_at, GREATEST(starts_at, NOW())) WHERE reservation_id = :r AND status = 'seated'")
            ->execute([':r' => $resId]);
    }
    db()->prepare('UPDATE restaurant_tables SET occupied_since = NULL, occupied_reservation = NULL WHERE table_id = :id')
        ->execute([':id' => $tableId]);
    refresh_table_status($tableId);
}

/**
 * Czy na stoliku można przyjąć zamówienie. Jeśli zaczyna się rezerwacja
 * (najwyżej 15 min do startu), goście są automatycznie usadzani.
 */
function ensure_table_can_order(int $tableId): void
{
    $stmt = db()->prepare(
        "SELECT t.occupied_since, t.dirty_since,
                (SELECT COUNT(*) FROM table_sessions s WHERE s.table_id = t.table_id AND s.status IN ('open', 'to_pay')) AS bills
         FROM restaurant_tables t WHERE t.table_id = :id"
    );
    $stmt->execute([':id' => $tableId]);
    $t = $stmt->fetch();
    if (!$t) {
        throw new RuntimeException('Stolik nie istnieje.');
    }
    if ($t['occupied_since'] || (int) $t['bills'] > 0) {
        if (!$t['occupied_since']) {
            seat_table($tableId);
        }
        return;
    }
    if ($t['dirty_since']) {
        throw new RuntimeException('Stolik czeka na posprzątanie. Oznacz go jako posprzątany, zanim usadzisz gości.');
    }

    $stmt = db()->prepare(
        "SELECT reservation_id FROM reservations
         WHERE table_id = :id AND status = 'booked'
           AND starts_at <= NOW() + INTERVAL " . RESERVATION_LEAD_MIN . " MINUTE AND ends_at > NOW()
         ORDER BY starts_at LIMIT 1"
    );
    $stmt->execute([':id' => $tableId]);
    $resId = $stmt->fetchColumn();
    if ($resId) {
        seat_table($tableId, (int) $resId);
        return;
    }

    throw new RuntimeException('Stolik jest wolny. Kliknij go na sali i wybierz „Zajmij stolik”.');
}

/** Czy stolik czeka na posprzątanie (po opłaceniu ostatniego rachunku). */
function table_is_dirty(int $tableId): bool
{
    $stmt = db()->prepare('SELECT dirty_since FROM restaurant_tables WHERE table_id = :id');
    $stmt->execute([':id' => $tableId]);

    return (bool) $stmt->fetchColumn();
}

// Hierarchia uprawnień

/**
 * Czy stanowisko ma wyłącznie uprawnienia, które posiada też $me.
 * Chroni przed „awansem”: nie da się nadać komuś (ani zmienić hasła osobie
 * z) większymi uprawnieniami niż własne.
 */
function grade_within(array $grade, array $me): bool
{
    foreach (grade_permission_flags() as $flag) {
        if (!empty($grade[$flag]) && empty($me[$flag])) {
            return false;
        }
    }

    return true;
}

function grade_row(?int $gradeId): ?array
{
    if (!$gradeId) {
        return null;
    }
    $stmt = db()->prepare('SELECT * FROM grades WHERE grade_id = :id');
    $stmt->execute([':id' => $gradeId]);

    return $stmt->fetch() ?: null;
}
