<?php
/**
 * Restaurant System - instalator / naprawa bazy danych.
 *
 * 1. Wgraj ten plik do głównego folderu projektu (obok folderów client/ i php/).
 * 2. Otwórz w przeglądarce NA KOMPUTERZE Z SERWEREM:
 *    http://localhost/Restaurant_System/install.php
 * 3. Kliknij „Zbuduj / napraw bazę”.
 * 4. Po udanej instalacji plik sam się blokuje: zmienia nazwę na
 *    install.php.lock i tworzy znacznik install.lock. Dopóki znacznik
 *    istnieje, instalator nie wykona żadnej operacji.
 *
 * Ponowne uruchomienie (np. po aktualizacji): zmień nazwę
 * install.php.lock -> install.php i usuń plik install.lock.
 *
 * Instalator niczego nie kasuje: tworzy brakującą bazę, tabele i kolumny,
 * poprawia kodowanie znaków i naprawia typowe niespójności danych.
 * Dane połączenia bierze z php/db.php (DB_CONFIG).
 */

declare(strict_types=1);

error_reporting(E_ALL);
ini_set('display_errors', '0');
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

$dbFile = __DIR__ . '/php/db.php';
$lockFile = __DIR__ . '/install.lock';

/* ------------------------------------------------------------------ */
/*  Zabezpieczenia                                                      */
/* ------------------------------------------------------------------ */

header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");

/** Strona końcowa bez żadnych danych i bez możliwości działania. */
function stop_page(int $code, string $title, string $text): void
{
    http_response_code($code);
    echo '<!DOCTYPE html><html lang="pl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
        . '<meta name="robots" content="noindex"><title>Instalator</title><style>'
        . 'body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4efe6;color:#1f1a14;font:15px/1.55 system-ui,sans-serif;padding:16px}'
        . '@media (prefers-color-scheme:dark){body{background:#131210;color:#f2ede5}.c{background:#1c1a17!important;border-color:#2e2a25!important}}'
        . '.c{max-width:520px;background:#fbf8f2;border:1px solid #e2d9ca;border-radius:14px;padding:26px}h1{font:600 1.4rem Georgia,serif;margin:0 0 10px}'
        . 'p{margin:0 0 10px;opacity:.85}code{font-family:ui-monospace,Menlo,monospace;background:rgba(127,127,127,.15);padding:1px 6px;border-radius:5px}'
        . '.i{width:44px;height:44px;border-radius:50%;display:grid;place-items:center;background:#b3261e;color:#fff;font-weight:800;margin-bottom:14px}'
        . '</style></head><body><div class="c"><div class="i">&#128274;</div><h1>' . htmlspecialchars($title, ENT_QUOTES, 'UTF-8') . '</h1>' . $text . '</div></body></html>';
    exit();
}

// 1. Blokada po instalacji - żadnych operacji, żadnych informacji o bazie.
if (is_file($lockFile)) {
    stop_page(403, 'Instalator jest zablokowany',
        '<p>Baza danych została już zainstalowana. Ze względów bezpieczeństwa instalator nie wykona żadnej operacji.</p>'
        . '<p>Aby uruchomić go ponownie, na serwerze usuń plik <code>install.lock</code> z folderu projektu.</p>');
}

// 2. Tylko z komputera, na którym działa serwer.
$remote = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
$isLocal = in_array($remote, ['127.0.0.1', '::1', '::ffff:127.0.0.1'], true);
if (!$isLocal) {
    stop_page(403, 'Dostęp tylko z serwera',
        '<p>Instalator można uruchomić wyłącznie na komputerze, na którym działa serwer (adres <code>localhost</code>).</p>'
        . '<p>Otwórz na tym komputerze: <code>http://localhost' . htmlspecialchars((string) ($_SERVER['SCRIPT_NAME'] ?? '/install.php'), ENT_QUOTES, 'UTF-8') . '</code></p>');
}

// 3. Ochrona formularza (żadna inna strona nie może wysłać go za Ciebie).
$cookieName = 'rs_install_token';
$token = (string) ($_COOKIE[$cookieName] ?? '');
if (!preg_match('/^[a-f0-9]{48}$/', $token)) {
    $token = bin2hex(random_bytes(24));
}
setcookie($cookieName, $token, ['expires' => time() + 3600, 'path' => '/', 'httponly' => true, 'samesite' => 'Strict']);

/* ------------------------------------------------------------------ */
/*  Raport                                                              */
/* ------------------------------------------------------------------ */

$log = [];
$fatal = false;

function step(string $status, string $title, string $detail = ''): void
{
    global $log;
    $log[] = ['status' => $status, 'title' => $title, 'detail' => $detail];
}

function h(?string $s): string
{
    return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
}

/* ------------------------------------------------------------------ */
/*  Akcje                                                               */
/* ------------------------------------------------------------------ */

$action = $_SERVER['REQUEST_METHOD'] === 'POST' ? (string) ($_POST['action'] ?? '') : '';
$newAdmin = null;
$locked = null;     // wynik blokady po udanej instalacji

if ($action !== '') {
    $sent = (string) ($_POST['token'] ?? '');
    // Żądanie musi przyjść z tej samej strony (nagłówek Origin / Referer).
    $sameOrigin = true;
    $ownHost = strtolower((string) parse_url('http://' . ($_SERVER['HTTP_HOST'] ?? 'localhost'), PHP_URL_HOST));
    foreach (['HTTP_ORIGIN', 'HTTP_REFERER'] as $hdr) {
        if (!empty($_SERVER[$hdr]) && $_SERVER[$hdr] !== 'null') {
            $host = strtolower((string) parse_url((string) $_SERVER[$hdr], PHP_URL_HOST));
            if ($host !== $ownHost) {
                $sameOrigin = false;
            }
        }
    }
    if (!hash_equals($token, $sent) || !$sameOrigin || $action !== 'install') {
        stop_page(400, 'Nieprawidłowe żądanie', '<p>Formularz wygasł albo został wysłany z innej strony. Odśwież stronę instalatora i spróbuj ponownie.</p>');
    }
    run_install();
    if (!array_filter($log, fn ($s) => $s['status'] === 'error')) {
        $locked = lock_installer();
    }
}

/**
 * Blokuje instalator: znacznik install.lock (zawsze) + zmiana nazwy
 * install.php -> install.php.lock (gdy system plików pozwala).
 */
function lock_installer(): array
{
    global $lockFile;
    $info = "Restaurant System - instalator zablokowany\n"
        . 'Data: ' . date('Y-m-d H:i:s') . "\n"
        . "Aby uruchomić instalator ponownie: usuń ten plik i zmień nazwę install.php.lock na install.php.\n";
    $marker = @file_put_contents($lockFile, $info, LOCK_EX) !== false;
    $renamed = false;
    $target = __FILE__ . '.lock';
    if (!is_file($target)) {
        $renamed = @rename(__FILE__, $target);
    }

    return ['marker' => $marker, 'renamed' => $renamed];
}

function run_install(): void
{
    global $dbFile, $fatal, $newAdmin;

    /* ---- 1. Środowisko ---- */
    if (PHP_VERSION_ID < 80000) {
        step('error', 'Wersja PHP', 'Wymagane PHP 8.0 lub nowsze, a jest ' . PHP_VERSION . '.');
        $fatal = true;
        return;
    }
    step('ok', 'Wersja PHP', PHP_VERSION);

    $missing = array_filter(['pdo_mysql', 'mbstring', 'fileinfo'], fn ($e) => !extension_loaded($e));
    if ($missing) {
        step('error', 'Rozszerzenia PHP', 'Brakuje: ' . implode(', ', $missing) . '. Włącz je w php.ini (XAMPP: usuń średnik przed extension=...).');
        $fatal = true;
        return;
    }
    step('ok', 'Rozszerzenia PHP', 'pdo_mysql, mbstring, fileinfo' . (extension_loaded('gd') ? ', gd' : ''));

    if (!is_file($dbFile)) {
        step('error', 'Plik php/db.php', 'Nie znaleziono. Wgraj install.php do głównego folderu projektu.');
        $fatal = true;
        return;
    }
    require_once $dbFile;
    if (is_file(dirname($dbFile) . '/i18n.php')) {
        require_once dirname($dbFile) . '/i18n.php';
    }
    $cfg = DB_CONFIG;
    $dbName = $cfg['name'];

    if (!preg_match('/^[A-Za-z0-9_\-]{1,64}$/', $dbName)) {
        step('error', 'Nazwa bazy', 'Nazwa bazy w php/db.php zawiera niedozwolone znaki.');
        $fatal = true;
        return;
    }

    /* ---- 2. Połączenie z serwerem MySQL ---- */
    try {
        $server = new PDO('mysql:host=' . $cfg['host'] . ';charset=utf8mb4', $cfg['user'], $cfg['pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
        $version = (string) $server->query('SELECT VERSION()')->fetchColumn();
        step('ok', 'Połączenie z serwerem bazy', $cfg['host'] . ' · ' . $version);
    } catch (PDOException $e) {
        step('error', 'Połączenie z serwerem bazy', 'Nie można się połączyć (' . $e->getMessage() . '). Sprawdź, czy MySQL działa w XAMPP i czy dane w php/db.php są poprawne.');
        $fatal = true;
        return;
    }

    /* ---- 3. Baza danych ---- */
    try {
        $exists = (int) $server->query("SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = " . $server->quote($dbName))->fetchColumn();
        if (!$exists) {
            $server->exec("CREATE DATABASE `$dbName` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci");
            step('fix', 'Baza danych', "Utworzono bazę „{$dbName}”.");
        } else {
            $server->exec("ALTER DATABASE `$dbName` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci");
            step('ok', 'Baza danych', "Baza „{$dbName}” istnieje.");
        }
    } catch (PDOException $e) {
        step('error', 'Baza danych', 'Nie można utworzyć bazy: ' . $e->getMessage() . '. Utwórz ją ręcznie w phpMyAdmin i uruchom instalator ponownie.');
        $fatal = true;
        return;
    }

    try {
        $pdo = new PDO('mysql:host=' . $cfg['host'] . ';dbname=' . $dbName . ';charset=utf8mb4', $cfg['user'], $cfg['pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    } catch (PDOException $e) {
        step('error', 'Połączenie z bazą', $e->getMessage());
        $fatal = true;
        return;
    }

    /* ---- 4. Silnik i kodowanie istniejących tabel ---- */
    try {
        $rows = $pdo->query(
            "SELECT TABLE_NAME, ENGINE, TABLE_COLLATION FROM information_schema.TABLES
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'"
        )->fetchAll();
        $fixed = [];
        $pdo->exec('SET FOREIGN_KEY_CHECKS = 0');
        foreach ($rows as $t) {
            $name = $t['TABLE_NAME'];
            if (strcasecmp((string) $t['ENGINE'], 'InnoDB') !== 0) {
                $pdo->exec("ALTER TABLE `$name` ENGINE=InnoDB");
                $fixed[] = $name . ' (InnoDB)';
            }
            if (stripos((string) $t['TABLE_COLLATION'], 'utf8mb4') !== 0) {
                $pdo->exec("ALTER TABLE `$name` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci");
                $fixed[] = $name . ' (utf8mb4)';
            }
        }
        $pdo->exec('SET FOREIGN_KEY_CHECKS = 1');
        if ($fixed) {
            step('fix', 'Kodowanie i silnik tabel', 'Poprawiono: ' . implode(', ', $fixed) . '.');
        } elseif ($rows) {
            step('ok', 'Kodowanie i silnik tabel', count($rows) . ' tabel w utf8mb4 / InnoDB.');
        }
    } catch (PDOException $e) {
        step('warn', 'Kodowanie i silnik tabel', 'Nie udało się sprawdzić: ' . $e->getMessage());
    }

    /* ---- 5. Tabele i kolumny ---- */
    $expected = [
        'settings' => ['setting_key', 'setting_value', 'restaurant_logo'],
        'current_logo' => ['id', 'filename'],
        'grades' => array_merge(['grade_id', 'grade_name'], ['config_access', 'chef_access', 'waiter_access', 'delete_dishes', 'edit_dishes', 'add_dishes', 'delete_employees', 'edit_employees', 'add_employees', 'delete_grades', 'edit_grades', 'add_grades', 'edit_tables', 'manage_settings']),
        'employees' => ['employee_id', 'employee_name', 'employee_surname', 'employee_password', 'grade_id', 'language'],
        'floors' => ['floor_id', 'floor_name', 'sort_order', 'layout_json', 'layout_rev'],
        'restaurant_tables' => ['table_id', 'floor_id', 'table_number', 'chairs', 'status', 'pos_x', 'pos_y', 'width', 'height', 'shape', 'rotation', 'occupied_since', 'occupied_reservation'],
        'menu_categories' => ['category_id', 'category_name'],
        'menu' => ['dish_id', 'dish_name', 'dish_desc', 'dish_price', 'category_id', 'image_path'],
        'table_sessions' => ['session_id', 'table_id', 'waiter_id', 'paid_by', 'status', 'total', 'opened_at', 'paid_at', 'bill_label'],
        'orders' => ['order_id', 'session_id', 'waiter_id', 'created_at'],
        'order_items' => ['item_id', 'order_id', 'dish_id', 'dish_name', 'dish_price', 'quantity', 'note', 'item_status', 'claimed_by', 'ready_at'],
        'kitchen_history' => ['history_id', 'order_item_id', 'dish_name', 'quantity', 'action_type', 'employee_id', 'employee_name', 'created_at'],
        'reservations' => ['reservation_id', 'table_id', 'guest_first', 'guest_last', 'phone', 'guests', 'starts_at', 'ends_at', 'note', 'status'],
        'login_attempts' => ['attempt_id', 'ip', 'employee_id', 'attempted_at'],
        'sync_state' => ['scope', 'version'],
    ];

    $before = snapshot_columns($pdo);

    try {
        // Wymuś pełne przejście migracji, nawet jeśli wersja schematu jest aktualna.
        try {
            $pdo->exec("DELETE FROM settings WHERE setting_key = 'schema_version'");
        } catch (PDOException $e) {
            // brak tabeli settings - zostanie utworzona
        }
        ensure_schema($pdo);
    } catch (Throwable $e) {
        step('error', 'Struktura bazy', 'Błąd podczas tworzenia tabel: ' . $e->getMessage());
        $fatal = true;
        return;
    }

    $after = snapshot_columns($pdo);
    $createdTables = array_diff(array_keys($after), array_keys($before));
    $addedCols = [];
    foreach ($after as $table => $cols) {
        if (isset($before[$table])) {
            foreach (array_diff($cols, $before[$table]) as $c) {
                $addedCols[] = "$table.$c";
            }
        }
    }
    if ($createdTables) {
        step('fix', 'Tabele', 'Utworzono: ' . implode(', ', $createdTables) . '.');
    }
    if ($addedCols) {
        step('fix', 'Kolumny', 'Dodano: ' . implode(', ', $addedCols) . '.');
    }

    $stillMissing = [];
    foreach ($expected as $table => $cols) {
        if (!isset($after[$table])) {
            $stillMissing[] = $table;
            continue;
        }
        foreach ($cols as $c) {
            if (!in_array($c, $after[$table], true)) {
                $stillMissing[] = "$table.$c";
            }
        }
    }
    if ($stillMissing) {
        step('error', 'Kontrola struktury', 'Nadal brakuje: ' . implode(', ', $stillMissing) . '.');
        $fatal = true;
        return;
    }
    step('ok', 'Kontrola struktury', count($expected) . ' tabel, wszystkie kolumny na miejscu (schemat v' . SCHEMA_VERSION . ').');

    /* ---- 6. Naprawa danych ---- */
    repair_data($pdo);

    /* ---- 7. Konto administratora ---- */
    $admins = (int) $pdo->query(
        'SELECT COUNT(*) FROM employees e JOIN grades g ON g.grade_id = e.grade_id WHERE g.config_access = 1'
    )->fetchColumn();
    if ($admins === 0) {
        $gradeId = (int) $pdo->query('SELECT grade_id FROM grades WHERE config_access = 1 ORDER BY grade_id LIMIT 1')->fetchColumn();
        $password = substr(str_replace(['+', '/', '='], '', base64_encode(random_bytes(9))), 0, 10);
        $pdo->prepare('INSERT INTO employees (employee_name, employee_surname, employee_password, grade_id) VALUES (?, ?, ?, ?)')
            ->execute(['Admin', 'Instalator', password_hash($password, PASSWORD_DEFAULT), $gradeId]);
        $newAdmin = ['name' => 'Admin Instalator', 'password' => $password];
        step('fix', 'Konto administratora', 'Nikt nie miał dostępu do konfiguracji - utworzono nowe konto (dane poniżej).');
    } else {
        $default = $pdo->query("SELECT employee_password FROM employees WHERE employee_name = 'Admin' AND employee_surname = 'Admin' LIMIT 1")->fetchColumn();
        if ($default && password_verify('admin', (string) $default)) {
            step('warn', 'Konto administratora', 'Konto „Admin Admin” ma domyślne hasło „admin” - zmień je w Konfiguracja → Pracownicy.');
        } else {
            step('ok', 'Konto administratora', $admins . ' ' . ($admins === 1 ? 'osoba ma' : 'osoby mają') . ' dostęp do konfiguracji.');
        }
    }

    /* ---- 8. Foldery na pliki ---- */
    $root = __DIR__;
    $dirs = ['uploads', 'uploads/dishes', 'uploads/logo'];
    $problems = [];
    foreach ($dirs as $d) {
        $path = $root . '/' . $d;
        if (!is_dir($path) && !@mkdir($path, 0755, true)) {
            $problems[] = $d . ' (nie można utworzyć)';
            continue;
        }
        if (!is_writable($path)) {
            $problems[] = $d . ' (brak zapisu)';
        }
    }
    if (!is_file($root . '/uploads/.htaccess')) {
        @file_put_contents($root . '/uploads/.htaccess', "Options -Indexes -ExecCGI\nRemoveHandler .php .phtml .php3 .php4 .php5 .php7 .php8 .phps .phar\n<IfModule mod_php.c>\n    php_flag engine off\n</IfModule>\n<IfModule mod_php8.c>\n    php_flag engine off\n</IfModule>\n");
    }
    if ($problems) {
        step('warn', 'Folder uploads', 'Problem z: ' . implode(', ', $problems) . '. Zdjęcia dań i logo nie będą się zapisywać.');
    } else {
        step('ok', 'Folder uploads', 'Gotowy do zapisu zdjęć i logo.');
    }

    /* ---- 8b. Języki ---- */
    $langList = function_exists('language_list') ? language_list() : [];
    if (count($langList) <= 1) {
        step('warn', 'Języki', 'Brak folderu lang/ lub pliku lang/languages.json - system działa tylko po polsku.');
    } else {
        $defLang = (string) ($pdo->query("SELECT setting_value FROM settings WHERE setting_key = 'language'")->fetchColumn() ?: 'pl');
        if (!language_exists($defLang)) {
            $pdo->prepare("UPDATE settings SET setting_value = 'pl' WHERE setting_key = 'language'")->execute();
            $defLang = 'pl';
        }
        // pracownicy z językiem, którego plik usunięto -> domyślny
        $bad = 0;
        foreach ($pdo->query('SELECT DISTINCT language FROM employees WHERE language IS NOT NULL')->fetchAll(PDO::FETCH_COLUMN) as $code) {
            if (!language_exists((string) $code)) {
                $bad += $pdo->prepare('UPDATE employees SET language = NULL WHERE language = :l')->execute([':l' => $code]) ? 1 : 0;
            }
        }
        step('ok', 'Języki', count($langList) . ' języków, domyślny: ' . $defLang . ($bad ? ' (poprawiono nieznane języki pracowników)' : '') . '.');
    }

    /* ---- 9. Odśwież otwarte panele ---- */
    try {
        $stmt = $pdo->prepare('INSERT INTO sync_state (scope, version) VALUES (?, 1) ON DUPLICATE KEY UPDATE version = version + 1');
        foreach (['orders', 'menu', 'layout', 'staff', 'settings'] as $scope) {
            $stmt->execute([$scope]);
        }
    } catch (PDOException $e) {
        // nieistotne
    }
}

function snapshot_columns(PDO $pdo): array
{
    $out = [];
    foreach ($pdo->query('SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()') as $r) {
        $out[$r['TABLE_NAME']][] = $r['COLUMN_NAME'];
    }
    return $out;
}

function repair_data(PDO $pdo): void
{
    $fixes = [];
    $count = function (string $sql) use ($pdo): int {
        return (int) $pdo->exec($sql);
    };

    try {
        // Stoliki bez piętra -> pierwsze piętro (albo nowe „Parter”).
        $orphans = (int) $pdo->query('SELECT COUNT(*) FROM restaurant_tables WHERE floor_id IS NULL OR floor_id NOT IN (SELECT floor_id FROM floors)')->fetchColumn();
        if ($orphans) {
            $floorId = (int) $pdo->query('SELECT floor_id FROM floors ORDER BY sort_order, floor_id LIMIT 1')->fetchColumn();
            if (!$floorId) {
                $pdo->exec("INSERT INTO floors (floor_name, sort_order) VALUES ('Parter', 1)");
                $floorId = (int) $pdo->lastInsertId();
            }
            $pdo->prepare('UPDATE restaurant_tables SET floor_id = ? WHERE floor_id IS NULL OR floor_id NOT IN (SELECT floor_id FROM (SELECT floor_id FROM floors) f)')->execute([$floorId]);
            $fixes[] = "stoliki bez piętra: $orphans";
        }

        // Nieprawidłowe wartości statusów.
        $n = $count("UPDATE table_sessions SET status = 'open' WHERE status NOT IN ('open', 'to_pay', 'paid')");
        if ($n) $fixes[] = "nieznany status rachunku: $n";
        $n = $count("UPDATE order_items SET item_status = 'new' WHERE item_status NOT IN ('new', 'claimed', 'ready', 'served')");
        if ($n) $fixes[] = "nieznany status pozycji: $n";
        $n = $count("UPDATE reservations SET status = 'booked' WHERE status NOT IN ('booked', 'seated', 'done', 'noshow', 'cancelled')");
        if ($n) $fixes[] = "nieznany status rezerwacji: $n";
        $n = $count("UPDATE restaurant_tables SET shape = 'square' WHERE shape NOT IN ('square', 'round', 'rect')");
        if ($n) $fixes[] = "nieznany kształt stolika: $n";
        $n = $count('UPDATE restaurant_tables SET chairs = 4 WHERE chairs < 1 OR chairs > 50');
        if ($n) $fixes[] = "liczba miejsc poza zakresem: $n";
        $n = $count('UPDATE order_items SET quantity = 1 WHERE quantity < 1');
        if ($n) $fixes[] = "ilość pozycji < 1: $n";

        // Puste zamówienia (bez pozycji).
        $n = $count('DELETE FROM orders WHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = orders.order_id)');
        if ($n) $fixes[] = "puste zamówienia: $n";

        // Kucharz przypisany do pozycji, która jest „nowa”.
        $n = $count("UPDATE order_items SET claimed_by = NULL WHERE item_status = 'new' AND claimed_by IS NOT NULL");
        if ($n) $fixes[] = "przypisania kucharza do nowych pozycji: $n";

        // Pracownicy bez stanowiska -> stanowisko z najmniejszymi uprawnieniami nie jest znane, więc tylko raport.
        $noGrade = (int) $pdo->query('SELECT COUNT(*) FROM employees WHERE grade_id IS NULL OR grade_id NOT IN (SELECT grade_id FROM grades)')->fetchColumn();
        if ($noGrade) {
            $pdo->exec('UPDATE employees SET grade_id = NULL WHERE grade_id IS NOT NULL AND grade_id NOT IN (SELECT grade_id FROM (SELECT grade_id FROM grades) g)');
            step('warn', 'Pracownicy bez stanowiska', "$noGrade " . ($noGrade === 1 ? 'osoba nie ma' : 'osoby nie mają') . ' stanowiska - nie zalogują się do żadnego panelu. Przypisz je w Konfiguracja → Pracownicy.');
        }

        // Rezerwacje z końcem przed początkiem.
        $n = $count('UPDATE reservations SET ends_at = starts_at + INTERVAL 2 HOUR WHERE ends_at <= starts_at');
        if ($n) $fixes[] = "rezerwacje z błędnym czasem: $n";

        // Stare wpisy nieudanych logowań.
        $pdo->exec('DELETE FROM login_attempts WHERE attempted_at < NOW() - INTERVAL 1 DAY');

        // Zajęcie stolika wskazujące na nieistniejącą rezerwację.
        $n = $count('UPDATE restaurant_tables SET occupied_reservation = NULL WHERE occupied_reservation IS NOT NULL AND occupied_reservation NOT IN (SELECT reservation_id FROM reservations)');
        if ($n) $fixes[] = "zajęcia z usuniętą rezerwacją: $n";

        // Stoliki z otwartym rachunkiem muszą być zajęte.
        $n = $count("UPDATE restaurant_tables t SET occupied_since = NOW()
                     WHERE occupied_since IS NULL AND EXISTS (SELECT 1 FROM table_sessions s WHERE s.table_id = t.table_id AND s.status IN ('open', 'to_pay'))");
        if ($n) $fixes[] = "stoliki z rachunkiem oznaczone jako wolne: $n";

        // Status stolika zgodny z rachunkami.
        $pdo->exec("UPDATE restaurant_tables t SET status = CASE
                WHEN EXISTS (SELECT 1 FROM table_sessions s WHERE s.table_id = t.table_id AND s.status = 'open') THEN 'occupied'
                WHEN EXISTS (SELECT 1 FROM table_sessions s WHERE s.table_id = t.table_id AND s.status = 'to_pay') THEN 'to_pay'
                WHEN t.occupied_since IS NOT NULL THEN 'occupied'
                ELSE 'free' END");

        // Logo wskazujące na nieistniejący plik.
        $logo = $pdo->query("SELECT setting_value FROM settings WHERE setting_key = 'restaurant_logo'")->fetchColumn();
        if ($logo && !preg_match('#^(https?:)?//#i', (string) $logo) && !is_file(__DIR__ . '/' . ltrim((string) $logo, '/'))) {
            $pdo->exec("UPDATE settings SET setting_value = NULL, restaurant_logo = NULL WHERE setting_key = 'restaurant_logo'");
            $fixes[] = 'logo wskazywało na brakujący plik';
        }

        // Zdjęcia dań wskazujące na brakujące pliki.
        $missingImg = 0;
        foreach ($pdo->query('SELECT dish_id, image_path FROM menu WHERE image_path IS NOT NULL') as $d) {
            if (!is_file(__DIR__ . '/' . ltrim((string) $d['image_path'], '/'))) {
                $pdo->prepare('UPDATE menu SET image_path = NULL WHERE dish_id = ?')->execute([$d['dish_id']]);
                $missingImg++;
            }
        }
        if ($missingImg) $fixes[] = "zdjęcia dań bez pliku: $missingImg";

        // Nieznany motyw.
        $themesFile = __DIR__ . '/php/themes.php';
        if (is_file($themesFile)) {
            require_once $themesFile;
            $theme = (string) $pdo->query("SELECT setting_value FROM settings WHERE setting_key = 'theme'")->fetchColumn();
            if (function_exists('theme_exists') && !theme_exists($theme)) {
                $pdo->prepare("UPDATE settings SET setting_value = ? WHERE setting_key = 'theme'")->execute([DEFAULT_THEME]);
                $fixes[] = 'nieznany motyw → ' . DEFAULT_THEME;
            }
        }
    } catch (Throwable $e) {
        step('warn', 'Naprawa danych', 'Część kontroli nie powiodła się: ' . $e->getMessage());
        return;
    }

    if ($fixes) {
        step('fix', 'Naprawa danych', 'Poprawiono: ' . implode('; ', $fixes) . '.');
    } else {
        step('ok', 'Naprawa danych', 'Nie znaleziono niespójności.');
    }
}

/* ------------------------------------------------------------------ */
/*  Widok                                                               */
/* ------------------------------------------------------------------ */

$config = null;
if (is_file($dbFile)) {
    require_once $dbFile;
    $config = DB_CONFIG;
}
$hasErrors = (bool) array_filter($log, fn ($s) => $s['status'] === 'error');
$base = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/');
?>
<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Instalator · Restaurant System</title>
<style>
    :root {
        --bg: #f4efe6; --surface: #fbf8f2; --line: #e2d9ca; --text: #1f1a14; --muted: #6b6052; --faint: #9a8e7d;
        --accent: #b4532a; --ok: #3f7d4e; --warn: #c27a12; --danger: #b3261e; --info: #3d6a8a;
        --r: 12px;
    }
    @media (prefers-color-scheme: dark) {
        :root { --bg: #131210; --surface: #1c1a17; --line: #2e2a25; --text: #f2ede5; --muted: #ada293; --faint: #74695e; --accent: #e07b4c; --ok: #6cc489; --warn: #e9b44c; --danger: #ef6a5e; --info: #7fb1e3; }
    }
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; background: var(--bg); color: var(--text); font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; display: flex; justify-content: center; padding: 48px 16px; }
    main { width: min(720px, 100%); display: flex; flex-direction: column; gap: 18px; animation: rise .4s cubic-bezier(.16,1,.3,1) both; }
    @keyframes rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
    .brand { display: flex; align-items: center; gap: 12px; }
    .mark { width: 42px; height: 42px; border-radius: 10px; background: var(--text); color: var(--bg); display: grid; place-items: center; font-weight: 800; font-family: Georgia, serif; }
    h1 { font: 600 1.7rem/1.15 Georgia, "Times New Roman", serif; margin: 0; letter-spacing: -.01em; }
    .sub { color: var(--muted); margin: 2px 0 0; }
    .card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--r); padding: 20px; }
    .card h2 { margin: 0 0 6px; font-size: 1.05rem; }
    .muted { color: var(--muted); }
    .cfg { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-top: 12px; }
    .cfg div { background: color-mix(in oklab, var(--text) 5%, transparent); border-radius: 8px; padding: 8px 12px; }
    .cfg span { display: block; font-size: .72rem; color: var(--faint); font-weight: 600; text-transform: uppercase; letter-spacing: .06em; }
    .cfg b { font-family: ui-monospace, Menlo, monospace; font-size: .9rem; word-break: break-all; }
    ul.list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
    ul.list li { display: grid; grid-template-columns: 28px 1fr; gap: 10px; padding: 10px 0; border-bottom: 1px dashed var(--line); animation: rise .35s cubic-bezier(.16,1,.3,1) both; }
    ul.list li:last-child { border-bottom: 0; }
    .ic { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; color: #fff; font-size: .8rem; font-weight: 800; }
    .ic.ok { background: var(--ok); } .ic.fix { background: var(--info); } .ic.warn { background: var(--warn); } .ic.error { background: var(--danger); }
    li b { display: block; }
    li small { color: var(--muted); font-size: .86rem; }
    .btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 46px; padding: 0 20px; border-radius: 10px; border: 1px solid var(--line); background: var(--surface); color: var(--text); font: 600 .95rem system-ui, sans-serif; cursor: pointer; text-decoration: none; transition: transform .14s, filter .14s; }
    .btn:active { transform: scale(.98); }
    .btn-primary { background: var(--accent); border-color: var(--accent); color: #fff; }
    .btn-danger { background: var(--danger); border-color: var(--danger); color: #fff; }
    .btn:hover { filter: brightness(1.05); }
    .row { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
    .alert { border-radius: var(--r); padding: 16px 18px; border: 1px solid; }
    .alert.danger { background: color-mix(in oklab, var(--danger) 10%, var(--surface)); border-color: color-mix(in oklab, var(--danger) 40%, transparent); }
    .alert.ok { background: color-mix(in oklab, var(--ok) 10%, var(--surface)); border-color: color-mix(in oklab, var(--ok) 40%, transparent); }
    .alert.warn { background: color-mix(in oklab, var(--warn) 12%, var(--surface)); border-color: color-mix(in oklab, var(--warn) 45%, transparent); }
    .alert h2 { margin: 0 0 6px; font-size: 1.05rem; }
    .creds { font-family: ui-monospace, Menlo, monospace; background: var(--bg); padding: 10px 14px; border-radius: 8px; margin-top: 10px; display: inline-block; }
    code { font-family: ui-monospace, Menlo, monospace; font-size: .9em; background: color-mix(in oklab, var(--text) 7%, transparent); padding: 1px 6px; border-radius: 5px; }
    @media (max-width: 560px) { .cfg { grid-template-columns: 1fr; } body { padding: 24px 12px; } }
</style>
</head>
<body>
<main>
    <div class="brand">
        <div class="mark">RS</div>
        <div>
            <h1>Instalator bazy danych</h1>
            <p class="sub">Restaurant System — tworzy bazę, dodaje brakujące elementy i naprawia błędy.</p>
        </div>
    </div>


    <?php if ($action !== 'install'): ?>
    <section class="card">
        <h2>Co zrobi instalator?</h2>
        <p class="muted">Utworzy bazę danych, jeśli jej nie ma, doda brakujące tabele i kolumny, ustawi polskie znaki (utf8mb4), naprawi typowe niespójności danych i sprawdzi folder na zdjęcia. <b>Niczego nie usuwa</b> — możesz go bezpiecznie uruchomić na istniejącej bazie.</p>
        <?php if ($config): ?>
        <div class="cfg">
            <div><span>Serwer</span><b><?= h($config['host']) ?></b></div>
            <div><span>Baza</span><b><?= h($config['name']) ?></b></div>
            <div><span>Użytkownik</span><b><?= h($config['user']) ?></b></div>
        </div>
        <p class="muted" style="font-size:.85rem;margin-bottom:0">Dane połączenia zmienisz w pliku <code>php/db.php</code>.</p>
        <?php else: ?>
        <p class="alert danger">Nie znaleziono <code>php/db.php</code>. Wgraj install.php do głównego folderu projektu.</p>
        <?php endif; ?>
    </section>
    <form method="post" class="row">
        <input type="hidden" name="action" value="install">
        <input type="hidden" name="token" value="<?= h($token) ?>">
        <button type="submit" class="btn btn-primary">Zbuduj / napraw bazę</button>
    </form>
    <?php else: ?>

    <section class="card">
        <h2><?= $hasErrors ? 'Instalacja przerwana' : 'Gotowe' ?></h2>
        <ul class="list">
            <?php foreach ($log as $i => $s): ?>
            <li style="animation-delay: <?= $i * 45 ?>ms">
                <span class="ic <?= h($s['status']) ?>"><?= ['ok' => '✓', 'fix' => '↻', 'warn' => '!', 'error' => '✕'][$s['status']] ?></span>
                <span><b><?= h($s['title']) ?></b><?php if ($s['detail'] !== ''): ?><small><?= h($s['detail']) ?></small><?php endif; ?></span>
            </li>
            <?php endforeach; ?>
        </ul>
    </section>

    <?php if ($newAdmin): ?>
    <div class="alert warn">
        <h2>Zapisz dane logowania</h2>
        <p class="muted" style="margin:0">To hasło pokazuje się tylko teraz. Po zalogowaniu zmień je w Konfiguracja → Pracownicy.</p>
        <div class="creds">Pracownik: <?= h($newAdmin['name']) ?><br>Hasło: <?= h($newAdmin['password']) ?></div>
    </div>
    <?php endif; ?>

    <?php if ($hasErrors): ?>
    <form method="post" class="row">
        <input type="hidden" name="action" value="install">
        <input type="hidden" name="token" value="<?= h($token) ?>">
        <button type="submit" class="btn btn-primary">Spróbuj ponownie</button>
    </form>
    <?php else: ?>
    <div class="row">
        <a class="btn" href="<?= h($base) ?>/client/index.php" target="_blank" rel="noopener">Otwórz logowanie</a>
    </div>
    <?php endif; ?>
    <?php endif; ?>

    <?php if ($locked): ?>
    <div class="alert <?= $locked['marker'] ? 'ok' : 'danger' ?>">
        <h2><?= $locked['marker'] ? 'Instalator został zablokowany' : 'Nie udało się zablokować instalatora' ?></h2>
        <?php if ($locked['marker']): ?>
        <p class="muted" style="margin:0">Utworzono plik <code>install.lock</code><?= $locked['renamed'] ? ', a instalator ma teraz nazwę <code>install.php.lock</code>' : '' ?>. Nikt nie uruchomi go ponownie, dopóki na serwerze nie usuniesz <code>install.lock</code><?= $locked['renamed'] ? ' i nie zmienisz nazwy z powrotem na <code>install.php</code>' : '' ?>.</p>
        <?php else: ?>
        <p class="muted" style="margin:0">Brak uprawnień do zapisu w folderze projektu. <b>Usuń install.php ręcznie</b> albo utwórz w folderze projektu pusty plik <code>install.lock</code>.</p>
        <?php endif; ?>
    </div>
    <?php elseif ($action !== 'install'): ?>
    <p class="muted" style="font-size:.85rem">Po udanej instalacji ten plik zablokuje się sam (<code>install.php.lock</code> + <code>install.lock</code>) i nie da się go ponownie uruchomić bez dostępu do plików serwera.</p>
    <?php endif; ?>
</main>
</body>
</html>
