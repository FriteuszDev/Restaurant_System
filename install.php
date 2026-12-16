<?php
/**
 * Restaurant System - instalator / naprawa bazy danych.
 *
 * 1. Wgraj ten plik do głównego folderu projektu (obok folderów client/ i php/).
 * 2. Otwórz w przeglądarce NA KOMPUTERZE Z SERWEREM:
 *    http://localhost/Restaurant_System/install.php
 * 3. Wybierz język restauracji (waluta ustawi się sama), potem kliknij „Zbuduj / napraw bazę”.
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

// Język instalatora

// Tłumaczenia z lang/*.json (bez połączenia z bazą). Instalator mówi w języku wybranym
// w kroku 1; zanim język zostanie wybrany - w języku przeglądarki.
if (is_file(__DIR__ . '/php/i18n.php')) {
    require_once __DIR__ . '/php/i18n.php';
}
$UI_LANG = 'pl';

/** Tłumaczy polski wzorzec na język instalatora; {0}, {1} = $args (tekst, bez HTML). */
function it(string $key, array $args = []): string
{
    global $UI_LANG;
    $out = $key;
    if ($UI_LANG !== 'pl' && function_exists('language_data')) {
        $tr = language_data($UI_LANG)['strings'][$key] ?? '';
        if (is_string($tr) && $tr !== '') {
            $out = $tr;
        }
    }
    if ($args) {
        $out = (string) preg_replace_callback('/\{(\d+)\}/', fn ($m) => (string) ($args[(int) $m[1]] ?? ''), $out);
    }

    return $out;
}

/** Jak it(), ale zwraca bezpieczny HTML: tekst jest escapowany, a {0}, {1} = gotowe fragmenty HTML. */
function ith(string $key, array $html = []): string
{
    $safe = htmlspecialchars(it($key), ENT_QUOTES, 'UTF-8');

    return (string) preg_replace_callback('/\{(\d+)\}/', fn ($m) => (string) ($html[(int) $m[1]] ?? ''), $safe);
}

/** Kierunek pisma języka instalatora (arabski, urdu: rtl). */
function it_dir(): string
{
    global $UI_LANG;
    $l = install_language($UI_LANG);

    return ($l['dir'] ?? 'ltr') === 'rtl' ? 'rtl' : 'ltr';
}

/** Najlepiej pasujący język z nagłówka Accept-Language przeglądarki (spośród dostępnych). */
function browser_language(): string
{
    $header = (string) ($_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? '');
    if ($header === '') {
        return 'pl';
    }
    $codes = array_column(install_languages(), 'code');
    foreach (explode(',', substr($header, 0, 300)) as $part) {
        $tag = strtolower(trim(explode(';', $part)[0]));
        $primary = explode('-', $tag)[0];
        if (in_array($primary, $codes, true)) {
            return $primary;
        }
    }

    return in_array('en', $codes, true) ? 'en' : 'pl';
}

$UI_LANG = browser_language();

// Zabezpieczenia

header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");

$base = rtrim(str_replace('\\', '/', dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '/'))), '/');

/** Link do arkusza stylów instalatora (client/assets/css/install.css). */
function install_css(): string
{
    global $base;
    $file = __DIR__ . '/client/assets/css/install.css';
    $ver = is_file($file) ? (string) filemtime($file) : '0';
    return '<link rel="stylesheet" href="' . htmlspecialchars($base . '/client/assets/css/install.css?v=' . $ver, ENT_QUOTES, 'UTF-8') . '">';
}

/** Stopka z autorem (logo Click4Code + kontakt). */
function install_credit(): string
{
    $mail = 'click4code.pl@gmail.com';

    return '<footer class="credit"><a href="mailto:' . $mail . '" title="' . htmlspecialchars(it('Kontakt'), ENT_QUOTES, 'UTF-8') . ': ' . $mail . '">'
        . '<span class="credit-by">' . htmlspecialchars(it('Stworzone przez'), ENT_QUOTES, 'UTF-8') . '</span>'
        . '<span class="c4c-logo" role="img" aria-label="Click4Code"></span>'
        . '<span class="credit-mail">' . $mail . '</span></a></footer>';
}

/**
 * Strona końcowa bez żadnych danych i bez możliwości działania.
 * $title i $stamp to zwykły tekst, $html - gotowe akapity (z ith()).
 */
function stop_page(int $code, string $title, string $html, string $stamp): void
{
    global $UI_LANG;
    http_response_code($code);
    echo '<!DOCTYPE html><html lang="' . htmlspecialchars($UI_LANG, ENT_QUOTES, 'UTF-8') . '" dir="' . it_dir() . '"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
        . '<meta name="robots" content="noindex"><title>' . htmlspecialchars(it('Instalator'), ENT_QUOTES, 'UTF-8') . ' · Restaurant System</title>' . install_css() . '</head>'
        . '<body class="is-stop"><main class="stop"><p class="brand">Restaurant System</p>'
        . '<div class="ticket-wrap"><div class="rail" aria-hidden="true"></div><article class="ticket">'
        . '<p class="stamp">' . htmlspecialchars($stamp, ENT_QUOTES, 'UTF-8') . '</p>'
        . '<h1>' . htmlspecialchars($title, ENT_QUOTES, 'UTF-8') . '</h1>' . $html
        . '</article></div>' . install_credit() . '</main></body></html>';
    exit();
}

// 1. Blokada po instalacji - żadnych operacji, żadnych informacji o bazie.
if (is_file($lockFile)) {
    stop_page(403, it('Instalator jest zablokowany'),
        '<p>' . ith('Baza danych została już zainstalowana. Ze względów bezpieczeństwa instalator nie wykona żadnej operacji.') . '</p>'
        . '<p>' . ith('Aby uruchomić go ponownie, na serwerze usuń plik {0} z folderu projektu.', ['<code>install.lock</code>']) . '</p>',
        it('Zablokowany'));
}

// 2. Tylko z komputera, na którym działa serwer.
$remote = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
$isLocal = in_array($remote, ['127.0.0.1', '::1', '::ffff:127.0.0.1'], true);
if (!$isLocal) {
    stop_page(403, it('Dostęp tylko z serwera'),
        '<p>' . ith('Instalator można uruchomić wyłącznie na komputerze, na którym działa serwer (adres {0}).', ['<code>localhost</code>']) . '</p>'
        . '<p>' . ith('Otwórz na tym komputerze: {0}', ['<code>http://localhost' . htmlspecialchars((string) ($_SERVER['SCRIPT_NAME'] ?? '/install.php'), ENT_QUOTES, 'UTF-8') . '</code>']) . '</p>',
        it('Tylko localhost'));
}

// 3. Ochrona formularza: jednorazowy klucz - użyty od razu traci ważność. Instalator rusza
//    tylko po kliknięciu przycisku. Odświeżenie strony z wynikiem (F5), „Wstecz” albo stara
//    karta przeglądarki wracają do strony startowej, a inna strona nie wyśle formularza za Ciebie.
$cookieName = 'rs_install_token';
$cookieToken = (string) ($_COOKIE[$cookieName] ?? '');

/** Wydaje nowy klucz formularza (ciasteczko + wartość do ukrytego pola). */
function issue_token(): string
{
    global $cookieName;
    $t = bin2hex(random_bytes(24));
    setcookie($cookieName, $t, ['expires' => time() + 3600, 'path' => '/', 'httponly' => true, 'samesite' => 'Strict']);

    return $t;
}

$token = preg_match('/^[a-f0-9]{48}$/', $cookieToken) ? $cookieToken : issue_token();

// Raport

$log = [];
$fatal = false;

/**
 * Wpis raportu. Tytuł i opis to polskie wzorce tłumaczone na język instalacji ({0}, {1} = $args).
 * $raw = opis już gotowy (np. komunikat błędu bazy) - bez tłumaczenia.
 */
function step(string $status, string $title, string $detail = '', array $args = [], bool $raw = false): void
{
    global $log;
    $log[] = ['status' => $status, 'title' => it($title), 'detail' => $raw ? $detail : ($detail === '' ? '' : it($detail, $args))];
}

function h(?string $s): string
{
    return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
}

// Akcje

if (is_file($dbFile)) {
    require_once $dbFile;
}

/** Języki do wyboru: [{code, name, native, dir, locale}]. */
function install_languages(): array
{
    return function_exists('language_list')
        ? language_list()
        : [['code' => 'pl', 'name' => 'Polish', 'native' => 'Polski', 'dir' => 'ltr', 'locale' => 'pl-PL']];
}

/** Dane wybranego języka albo null, jeśli kodu nie ma na liście. */
function install_language(string $code): ?array
{
    foreach (install_languages() as $l) {
        if (($l['code'] ?? '') === $code) {
            return $l;
        }
    }

    return null;
}

/** Waluta, która ustawi się automatycznie dla języka. */
function install_currency(string $code): string
{
    return function_exists('currency_for_language') ? currency_for_language($code) : 'PLN';
}

/** Flaga kraju języka (client/images/flags/<kraj>.svg) albo '' gdy brak pliku. */
function install_flag(array $l): string
{
    global $base;
    if (!preg_match('/^[a-z]{2,3}[-_]([A-Za-z]{2})\b/', (string) ($l['locale'] ?? ''), $m)) {
        return '';
    }
    $cc = strtolower($m[1]);

    return is_file(__DIR__ . '/client/images/flags/' . $cc . '.svg') ? $base . '/client/images/flags/' . $cc . '.svg' : '';
}

// Krok 1: wybrany język (GET z ekranu wyboru, POST z formularza budowy). Tylko kody z listy.
$rawLang = $_SERVER['REQUEST_METHOD'] === 'POST' ? ($_POST['lang'] ?? '') : ($_GET['lang'] ?? '');
$installLang = is_string($rawLang) && install_language($rawLang) !== null ? $rawLang : '';
if ($installLang !== '') {
    $UI_LANG = $installLang;
}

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
    if (!$sameOrigin || $action !== 'install') {
        stop_page(400, it('Nieprawidłowe żądanie'), '<p>' . ith('Formularz został wysłany z innej strony. Otwórz instalator bezpośrednio na tym komputerze.') . '</p>', it('Odrzucono'));
    }
    if (!preg_match('/^[a-f0-9]{48}$/', $cookieToken) || !hash_equals($cookieToken, $sent)) {
        // Stary albo ponownie wysłany formularz - nic nie robimy, wracamy do strony startowej.
        header('Location: ' . ($_SERVER['SCRIPT_NAME'] ?? 'install.php'), true, 303);
        exit();
    }
    if ($installLang === '') {
        // Bez poprawnie wybranego języka - wróć do ekranu wyboru.
        header('Location: ' . ($_SERVER['SCRIPT_NAME'] ?? 'install.php'), true, 303);
        exit();
    }
    $token = issue_token(); // ten formularz został zużyty
    run_install($installLang);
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

function run_install(string $lang): void
{
    global $dbFile, $fatal, $newAdmin;

    /* 1. Środowisko */
    if (PHP_VERSION_ID < 80000) {
        step('error', 'Wersja PHP', 'Wymagane PHP 8.0 lub nowsze, a jest {0}.', [PHP_VERSION]);
        $fatal = true;
        return;
    }
    step('ok', 'Wersja PHP', PHP_VERSION, [], true);

    $missing = array_filter(['pdo_mysql', 'mbstring', 'fileinfo'], fn ($e) => !extension_loaded($e));
    if ($missing) {
        step('error', 'Rozszerzenia PHP', 'Brakuje: {0}. Włącz je w php.ini (XAMPP: usuń średnik przed extension=...).', [implode(', ', $missing)]);
        $fatal = true;
        return;
    }
    step('ok', 'Rozszerzenia PHP', 'pdo_mysql, mbstring, fileinfo' . (extension_loaded('gd') ? ', gd' : ''), [], true);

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

    /* 2. Połączenie z serwerem MySQL */
    try {
        $server = new PDO('mysql:host=' . $cfg['host'] . ';charset=utf8mb4', $cfg['user'], $cfg['pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
        $version = (string) $server->query('SELECT VERSION()')->fetchColumn();
        step('ok', 'Połączenie z serwerem bazy', $cfg['host'] . ' · ' . $version, [], true);
    } catch (PDOException $e) {
        step('error', 'Połączenie z serwerem bazy', 'Nie można się połączyć ({0}). Sprawdź, czy MySQL działa w XAMPP i czy dane w php/db.php są poprawne.', [$e->getMessage()]);
        $fatal = true;
        return;
    }

    /* 3. Baza danych */
    try {
        $exists = (int) $server->query("SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = " . $server->quote($dbName))->fetchColumn();
        if (!$exists) {
            $server->exec("CREATE DATABASE `$dbName` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci");
            step('fix', 'Baza danych', 'Utworzono bazę „{0}”.', [$dbName]);
        } else {
            $server->exec("ALTER DATABASE `$dbName` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci");
            step('ok', 'Baza danych', 'Baza „{0}” istnieje.', [$dbName]);
        }
    } catch (PDOException $e) {
        step('error', 'Baza danych', 'Nie można utworzyć bazy: {0}. Utwórz ją ręcznie w phpMyAdmin i uruchom instalator jeszcze raz.', [$e->getMessage()]);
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
        step('error', 'Połączenie z bazą', $e->getMessage(), [], true);
        $fatal = true;
        return;
    }

    /* 4. Silnik i kodowanie istniejących tabel */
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
            step('fix', 'Kodowanie i silnik tabel', 'Poprawiono: {0}.', [implode(', ', $fixed)]);
        } elseif ($rows) {
            step('ok', 'Kodowanie i silnik tabel', 'Tabele w utf8mb4 / InnoDB: {0}.', [count($rows)]);
        }
    } catch (PDOException $e) {
        step('warn', 'Kodowanie i silnik tabel', 'Nie udało się sprawdzić: {0}', [$e->getMessage()]);
    }

    /* 5. Tabele i kolumny */
    $expected = [
        'settings' => ['setting_key', 'setting_value', 'restaurant_logo'],
        'current_logo' => ['id', 'filename'],
        'grades' => array_merge(['grade_id', 'grade_name'], ['config_access', 'chef_access', 'waiter_access', 'delete_dishes', 'edit_dishes', 'add_dishes', 'delete_employees', 'edit_employees', 'add_employees', 'delete_grades', 'edit_grades', 'add_grades', 'edit_tables', 'manage_settings', 'view_stats', 'delete_stats']),
        'employees' => ['employee_id', 'employee_name', 'employee_surname', 'employee_password', 'grade_id', 'language', 'must_change_password'],
        'floors' => ['floor_id', 'floor_name', 'sort_order', 'layout_json', 'layout_rev'],
        'restaurant_tables' => ['table_id', 'floor_id', 'table_number', 'chairs', 'status', 'pos_x', 'pos_y', 'width', 'height', 'shape', 'rotation', 'occupied_since', 'occupied_reservation', 'dirty_since'],
        'menu_categories' => ['category_id', 'category_name'],
        'menu' => ['dish_id', 'dish_name', 'dish_desc', 'dish_price', 'category_id', 'image_path'],
        'table_sessions' => ['session_id', 'table_id', 'waiter_id', 'paid_by', 'status', 'total', 'opened_at', 'paid_at', 'bill_label', 'table_label', 'floor_label', 'waiter_label', 'paid_by_label'],
        'orders' => ['order_id', 'session_id', 'waiter_id', 'created_at'],
        'order_items' => ['item_id', 'order_id', 'dish_id', 'dish_name', 'dish_price', 'quantity', 'note', 'item_status', 'claimed_by', 'ready_at', 'category_name', 'chef_name'],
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
        step('error', 'Struktura bazy', 'Błąd podczas tworzenia tabel: {0}', [$e->getMessage()]);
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
        step('fix', 'Tabele', 'Utworzono: {0}.', [implode(', ', $createdTables)]);
    }
    if ($addedCols) {
        step('fix', 'Kolumny', 'Dodano: {0}.', [implode(', ', $addedCols)]);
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
        step('error', 'Kontrola struktury', 'Nadal brakuje: {0}.', [implode(', ', $stillMissing)]);
        $fatal = true;
        return;
    }
    step('ok', 'Kontrola struktury', 'Wszystkie tabele ({0}) i kolumny są na miejscu, schemat v{1}.', [count($expected), SCHEMA_VERSION]);

    /* 6. Naprawa danych */
    repair_data($pdo);

    /* 7. Konto administratora */
    $admins = (int) $pdo->query(
        'SELECT COUNT(*) FROM employees e JOIN grades g ON g.grade_id = e.grade_id WHERE g.config_access = 1'
    )->fetchColumn();
    if ($admins === 0) {
        $gradeId = (int) $pdo->query('SELECT grade_id FROM grades WHERE config_access = 1 ORDER BY grade_id LIMIT 1')->fetchColumn();
        $password = substr(str_replace(['+', '/', '='], '', base64_encode(random_bytes(9))), 0, 10);
        $pdo->prepare('INSERT INTO employees (employee_name, employee_surname, employee_password, grade_id, must_change_password) VALUES (?, ?, ?, ?, 1)')
            ->execute(['Admin', 'Instalator', password_hash($password, PASSWORD_DEFAULT), $gradeId]);
        $newAdmin = ['name' => 'Admin Instalator', 'password' => $password];
        step('fix', 'Konto administratora', 'Nikt nie miał dostępu do konfiguracji - utworzono nowe konto (dane logowania na tej stronie).');
    } else {
        $default = $pdo->query("SELECT employee_id, employee_password FROM employees WHERE employee_name = 'Admin' AND employee_surname = 'Admin' LIMIT 1")->fetch();
        if ($default && password_verify('admin', (string) $default['employee_password'])) {
            $pdo->prepare('UPDATE employees SET must_change_password = 1 WHERE employee_id = ?')->execute([$default['employee_id']]);
            step('ok', 'Konto administratora', 'Zaloguj się jako „Admin Admin” z hasłem „admin” - przy pierwszym logowaniu system od razu poprosi o nowe hasło.');
        } else {
            step('ok', 'Konto administratora', 'Liczba osób z dostępem do konfiguracji: {0}.', [$admins]);
        }
    }

    /* 8. Foldery na pliki */
    $root = __DIR__;
    $dirs = ['uploads', 'uploads/dishes', 'uploads/logo'];
    $problems = [];
    foreach ($dirs as $d) {
        $path = $root . '/' . $d;
        if (!is_dir($path) && !@mkdir($path, 0755, true)) {
            $problems[] = it('{0} (nie można utworzyć)', [$d]);
            continue;
        }
        if (!is_writable($path)) {
            $problems[] = it('{0} (brak zapisu)', [$d]);
        }
    }
    if (!is_file($root . '/uploads/.htaccess')) {
        @file_put_contents($root . '/uploads/.htaccess', "Options -Indexes -ExecCGI\nRemoveHandler .php .phtml .php3 .php4 .php5 .php7 .php8 .phps .phar\n<IfModule mod_php.c>\n    php_flag engine off\n</IfModule>\n<IfModule mod_php8.c>\n    php_flag engine off\n</IfModule>\n");
    }
    if ($problems) {
        step('warn', 'Folder uploads', 'Problem z: {0}. Zdjęcia dań i logo nie będą się zapisywać.', [implode(', ', $problems)]);
    } else {
        step('ok', 'Folder uploads', 'Gotowy do zapisu zdjęć i logo.');
    }

    /* 8b. Język i waluta restauracji (wybrane na początku instalacji) */
    $langList = install_languages();
    $chosen = install_language($lang) ?? ['code' => 'pl', 'native' => 'Polski'];
    try {
        $set = $pdo->prepare('INSERT INTO settings (setting_key, setting_value) VALUES (:k, :v)
                              ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)');
        $set->execute([':k' => 'language', ':v' => $chosen['code']]);
        $set->execute([':k' => 'currency', ':v' => 'auto']);

        // Domyślna nazwa restauracji w wybranym języku - tylko jeśli nikt jej jeszcze nie zmienił.
        $trName = function (string $code, string $key = 'Moja restauracja'): string {
            $tr = function_exists('language_data') ? (language_data($code)['strings'][$key] ?? '') : '';

            return is_string($tr) && $tr !== '' ? $tr : $key;
        };
        $defaults = ['', 'Restauracja', 'Moja restauracja'];
        $gradeDefaults = ['Szef'];
        foreach ($langList as $l) {
            $defaults[] = $trName((string) $l['code']);
            $gradeDefaults[] = $trName((string) $l['code'], 'Szef');
        }
        // Domyślne stanowisko z instalacji („Szef”) też w wybranym języku.
        $rename = $pdo->prepare('UPDATE grades SET grade_name = ? WHERE grade_id = ?');
        foreach ($pdo->query('SELECT grade_id, grade_name FROM grades WHERE config_access = 1')->fetchAll() as $g) {
            if (in_array($g['grade_name'], $gradeDefaults, true)) {
                $rename->execute([$trName($chosen['code'], 'Szef'), $g['grade_id']]);
            }
        }
        $currentName = trim((string) $pdo->query("SELECT setting_value FROM settings WHERE setting_key = 'restaurant_name'")->fetchColumn());
        if (in_array($currentName, $defaults, true)) {
            $name = $trName($chosen['code']);
            $set->execute([':k' => 'restaurant_name', ':v' => $name]);
            step('ok', 'Nazwa restauracji', '„{0}”. Zmienisz ją w Konfiguracja → Ustawienia.', [$name]);
        } else {
            step('ok', 'Nazwa restauracji', '„{0}” - zostaje nazwa ustawiona wcześniej.', [$currentName]);
        }

        // Pracownicy z językiem, którego plik usunięto -> domyślny restauracji.
        $bad = 0;
        foreach ($pdo->query('SELECT DISTINCT language FROM employees WHERE language IS NOT NULL')->fetchAll(PDO::FETCH_COLUMN) as $code) {
            if (install_language((string) $code) === null) {
                $pdo->prepare('UPDATE employees SET language = NULL WHERE language = :l')->execute([':l' => $code]);
                $bad++;
            }
        }
        step('ok', 'Język i waluta', $bad ? '{0}, waluta {1} (automatycznie). Poprawiono nieznane języki pracowników.' : '{0}, waluta {1} (automatycznie).',
            [$chosen['native'], install_currency($chosen['code'])]);
    } catch (PDOException $e) {
        step('warn', 'Język i waluta', 'Nie udało się zapisać: {0}', [$e->getMessage()]);
    }
    if (count($langList) <= 1) {
        step('warn', 'Pliki językowe', 'Brak folderu lang/ lub pliku lang/languages.json - system działa tylko po polsku.');
    } else {
        step('ok', 'Pliki językowe', 'Języki do wyboru dla pracowników: {0}.', [count($langList)]);
    }

    /* 9. Odśwież otwarte panele */
    try {
        $stmt = $pdo->prepare('INSERT INTO sync_state (scope, version) VALUES (?, 1) ON DUPLICATE KEY UPDATE version = version + 1');
        foreach (['orders', 'menu', 'layout', 'staff', 'settings'] as $scope) {
            $stmt->execute([$scope]);
        }
    } catch (PDOException $e) {
        // licznik odświeżania nie jest krytyczny dla instalacji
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
                $pdo->prepare('INSERT INTO floors (floor_name, sort_order) VALUES (?, 1)')->execute([it('Parter')]);
                $floorId = (int) $pdo->lastInsertId();
            }
            $pdo->prepare('UPDATE restaurant_tables SET floor_id = ? WHERE floor_id IS NULL OR floor_id NOT IN (SELECT floor_id FROM (SELECT floor_id FROM floors) f)')->execute([$floorId]);
            $fixes[] = it('stoliki bez piętra: {0}', [$orphans]);
        }

        // Nieprawidłowe wartości statusów.
        $n = $count("UPDATE table_sessions SET status = 'open' WHERE status NOT IN ('open', 'to_pay', 'paid')");
        if ($n) $fixes[] = it('nieznany status rachunku: {0}', [$n]);
        $n = $count("UPDATE order_items SET item_status = 'new' WHERE item_status NOT IN ('new', 'claimed', 'ready', 'served')");
        if ($n) $fixes[] = it('nieznany status pozycji: {0}', [$n]);
        $n = $count("UPDATE reservations SET status = 'booked' WHERE status NOT IN ('booked', 'seated', 'done', 'noshow', 'cancelled')");
        if ($n) $fixes[] = it('nieznany status rezerwacji: {0}', [$n]);
        $n = $count("UPDATE restaurant_tables SET shape = 'square' WHERE shape NOT IN ('square', 'round', 'rect')");
        if ($n) $fixes[] = it('nieznany kształt stolika: {0}', [$n]);
        $n = $count('UPDATE restaurant_tables SET chairs = 4 WHERE chairs < 1 OR chairs > 50');
        if ($n) $fixes[] = it('liczba miejsc poza zakresem: {0}', [$n]);
        $n = $count('UPDATE order_items SET quantity = 1 WHERE quantity < 1');
        if ($n) $fixes[] = it('pozycje z ilością mniejszą niż 1: {0}', [$n]);

        $n = $count('DELETE FROM orders WHERE NOT EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = orders.order_id)');
        if ($n) $fixes[] = it('puste zamówienia: {0}', [$n]);

        // Kucharz przypisany do pozycji, która jest „nowa”.
        $n = $count("UPDATE order_items SET claimed_by = NULL WHERE item_status = 'new' AND claimed_by IS NOT NULL");
        if ($n) $fixes[] = it('przypisania kucharza do nowych pozycji: {0}', [$n]);

        // Pracownicy bez stanowiska -> stanowisko z najmniejszymi uprawnieniami nie jest znane, więc tylko raport.
        $noGrade = (int) $pdo->query('SELECT COUNT(*) FROM employees WHERE grade_id IS NULL OR grade_id NOT IN (SELECT grade_id FROM grades)')->fetchColumn();
        if ($noGrade) {
            $pdo->exec('UPDATE employees SET grade_id = NULL WHERE grade_id IS NOT NULL AND grade_id NOT IN (SELECT grade_id FROM (SELECT grade_id FROM grades) g)');
            step('warn', 'Pracownicy bez stanowiska', 'Liczba osób bez stanowiska: {0}. Nie zalogują się do żadnego panelu - przypisz stanowisko w Konfiguracja → Pracownicy.', [$noGrade]);
        }

        // Rezerwacje z końcem przed początkiem.
        $n = $count('UPDATE reservations SET ends_at = starts_at + INTERVAL 2 HOUR WHERE ends_at <= starts_at');
        if ($n) $fixes[] = it('rezerwacje z błędnym czasem: {0}', [$n]);

        $pdo->exec('DELETE FROM login_attempts WHERE attempted_at < NOW() - INTERVAL 1 DAY');

        // Zajęcie stolika wskazujące na nieistniejącą rezerwację.
        $n = $count('UPDATE restaurant_tables SET occupied_reservation = NULL WHERE occupied_reservation IS NOT NULL AND occupied_reservation NOT IN (SELECT reservation_id FROM reservations)');
        if ($n) $fixes[] = it('stoliki zajęte przez usuniętą rezerwację: {0}', [$n]);

        // Stoliki z otwartym rachunkiem muszą być zajęte.
        $n = $count("UPDATE restaurant_tables t SET occupied_since = NOW()
                     WHERE occupied_since IS NULL AND EXISTS (SELECT 1 FROM table_sessions s WHERE s.table_id = t.table_id AND s.status IN ('open', 'to_pay'))");
        if ($n) $fixes[] = it('stoliki z rachunkiem oznaczone jako wolne: {0}', [$n]);

        // Zajęty stolik nie może jednocześnie czekać na posprzątanie.
        $n = $count('UPDATE restaurant_tables SET dirty_since = NULL WHERE dirty_since IS NOT NULL AND occupied_since IS NOT NULL');
        if ($n) $fixes[] = it('zajęte stoliki oznaczone do posprzątania: {0}', [$n]);

        // Status stolika zgodny z rachunkami.
        $pdo->exec("UPDATE restaurant_tables t SET status = CASE
                WHEN EXISTS (SELECT 1 FROM table_sessions s WHERE s.table_id = t.table_id AND s.status = 'open') THEN 'occupied'
                WHEN EXISTS (SELECT 1 FROM table_sessions s WHERE s.table_id = t.table_id AND s.status = 'to_pay') THEN 'to_pay'
                WHEN t.occupied_since IS NOT NULL THEN 'occupied'
                WHEN t.dirty_since IS NOT NULL THEN 'dirty'
                ELSE 'free' END");

        // Opłacony rachunek bez zapamiętanej sumy (stare dane) - policz z pozycji.
        $n = $count("UPDATE table_sessions ts SET ts.total = (
                        SELECT COALESCE(SUM(oi.quantity * oi.dish_price), 0) FROM orders o JOIN order_items oi ON oi.order_id = o.order_id
                        WHERE o.session_id = ts.session_id)
                     WHERE ts.status = 'paid' AND ts.total = 0");
        if ($n) $fixes[] = it('opłacone rachunki bez sumy: {0}', [$n]);
        $n = $count("UPDATE table_sessions SET paid_at = opened_at WHERE status = 'paid' AND paid_at IS NULL");
        if ($n) $fixes[] = it('opłacone rachunki bez daty płatności: {0}', [$n]);

        // Ktoś z dostępem do konfiguracji musi widzieć statystyki.
        $statsGrades = (int) $pdo->query('SELECT COUNT(*) FROM grades WHERE view_stats = 1')->fetchColumn();
        if ($statsGrades === 0) {
            $n = $count('UPDATE grades SET view_stats = 1, delete_stats = 1 WHERE config_access = 1 AND manage_settings = 1');
            if ($n) $fixes[] = it('statystyki nadane stanowiskom z dostępem do ustawień: {0}', [$n]);
        }

        // Logo wskazujące na nieistniejący plik.
        $logo = $pdo->query("SELECT setting_value FROM settings WHERE setting_key = 'restaurant_logo'")->fetchColumn();
        if ($logo && !preg_match('#^(https?:)?//#i', (string) $logo) && !is_file(__DIR__ . '/' . ltrim((string) $logo, '/'))) {
            $pdo->exec("UPDATE settings SET setting_value = NULL, restaurant_logo = NULL WHERE setting_key = 'restaurant_logo'");
            $fixes[] = it('logo wskazywało na brakujący plik');
        }

        // Zdjęcia dań wskazujące na brakujące pliki.
        $missingImg = 0;
        foreach ($pdo->query('SELECT dish_id, image_path FROM menu WHERE image_path IS NOT NULL') as $d) {
            if (!is_file(__DIR__ . '/' . ltrim((string) $d['image_path'], '/'))) {
                $pdo->prepare('UPDATE menu SET image_path = NULL WHERE dish_id = ?')->execute([$d['dish_id']]);
                $missingImg++;
            }
        }
        if ($missingImg) $fixes[] = it('zdjęcia dań bez pliku: {0}', [$missingImg]);

        $themesFile = __DIR__ . '/php/themes.php';
        if (is_file($themesFile)) {
            require_once $themesFile;
            $theme = (string) $pdo->query("SELECT setting_value FROM settings WHERE setting_key = 'theme'")->fetchColumn();
            if (function_exists('theme_exists') && !theme_exists($theme)) {
                $pdo->prepare("UPDATE settings SET setting_value = ? WHERE setting_key = 'theme'")->execute([DEFAULT_THEME]);
                $fixes[] = it('nieznany motyw → {0}', [DEFAULT_THEME]);
            }
        }

        // Nieznana waluta -> automatyczna (z języka restauracji).
        if (function_exists('currency_exists')) {
            $cur = (string) $pdo->query("SELECT setting_value FROM settings WHERE setting_key = 'currency'")->fetchColumn();
            if ($cur !== 'auto' && !currency_exists($cur)) {
                $pdo->exec("UPDATE settings SET setting_value = 'auto' WHERE setting_key = 'currency'");
                $fixes[] = it('nieznana waluta → automatyczna');
            }
        }
    } catch (Throwable $e) {
        step('warn', 'Naprawa danych', 'Część kontroli nie powiodła się: {0}', [$e->getMessage()]);
        return;
    }

    if ($fixes) {
        step('fix', 'Naprawa danych', 'Poprawiono: {0}.', [implode('; ', $fixes)]);
    } else {
        step('ok', 'Naprawa danych', 'Nie znaleziono niespójności.');
    }
}


// Widok

$config = null;
if (is_file($dbFile)) {
    require_once $dbFile;
    $config = DB_CONFIG;
}
$hasErrors = (bool) array_filter($log, fn ($s) => $s['status'] === 'error');
$done = $action === 'install';
$picking = !$done && $installLang === '';
$chosen = $installLang !== '' ? install_language($installLang) : null;
$self = (string) ($_SERVER['SCRIPT_NAME'] ?? 'install.php');

$statusWord = ['ok' => it('OK'), 'fix' => it('Poprawiono'), 'warn' => it('Uwaga'), 'error' => it('Błąd')];
$counts = array_count_values(array_column($log, 'status'));
$summary = [];
foreach (['ok' => '{0} w porządku', 'fix' => '{0} poprawione', 'warn' => '{0} do sprawdzenia', 'error' => '{0} z błędem'] as $k => $pattern) {
    if (!empty($counts[$k])) {
        $summary[] = it($pattern, [$counts[$k]]);
    }
}
$code = fn (string $s): string => '<code>' . h($s) . '</code>';
?>
<!DOCTYPE html>
<html lang="<?= h($UI_LANG) ?>" dir="<?= it_dir() ?>">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title><?= h(it('Instalator')) ?> · Restaurant System</title>
<?= install_css() ?>
</head>
<body>
<?php if ($picking): ?>
<main class="pick">
    <p class="brand">Restaurant System</p>
    <h1><?= h(it('Wybierz język restauracji')) ?></h1>
    <?php if ($UI_LANG !== 'en'): ?><p class="lead" lang="en" dir="ltr">Choose the restaurant language</p><?php endif; ?>

    <ul class="langs">
        <?php foreach (install_languages() as $l): $flag = install_flag($l); ?>
        <li>
            <a class="lang" href="<?= h($self) ?>?lang=<?= h(rawurlencode((string) $l['code'])) ?>" hreflang="<?= h((string) $l['code']) ?>">
                <?php if ($flag !== ''): ?><img class="flag" src="<?= h($flag) ?>" alt="" width="36" height="27"><?php else: ?><span class="flag" aria-hidden="true"></span><?php endif; ?>
                <span class="l-text">
                    <b lang="<?= h((string) $l['code']) ?>" dir="<?= ($l['dir'] ?? 'ltr') === 'rtl' ? 'rtl' : 'ltr' ?>"><?= h((string) ($l['native'] ?? $l['code'])) ?></b>
                    <?php if (($l['name'] ?? '') !== ($l['native'] ?? '')): ?><small lang="en" dir="ltr"><?= h((string) $l['name']) ?></small><?php endif; ?>
                </span>
                <span class="l-cur" title="<?= h(it('Waluta')) ?>"><?= h(install_currency((string) $l['code'])) ?></span>
            </a>
        </li>
        <?php endforeach; ?>
    </ul>

    <p class="aside"><?= h(it('Waluta ustawi się sama według kraju języka. Język i walutę zmienisz później w Konfiguracja → Ustawienia, a każdy pracownik może wybrać własny język.')) ?></p>
    <?= install_credit() ?>
</main>
<?php else: ?>
<main class="page">

    <section class="intro">
        <p class="brand">Restaurant System</p>

        <?php if (!$done): ?>
        <h1><?= h(it('Instalacja bazy danych')) ?></h1>
        <p class="lead"><?= h(it('Instalator tworzy bazę, dodaje brakujące tabele i kolumny oraz naprawia typowe błędy w danych. Niczego nie usuwa, więc można go uruchomić także na bazie, która już działa.')) ?></p>

        <?php if ($config): ?>
        <form method="post" class="actions">
            <input type="hidden" name="action" value="install">
            <input type="hidden" name="lang" value="<?= h($installLang) ?>">
            <input type="hidden" name="token" value="<?= h($token) ?>">
            <button type="submit" class="btn"><?= h(it('Zbuduj / napraw bazę')) ?></button>
            <a class="btn btn-ghost" href="<?= h($self) ?>"><?= h(it('Zmień język')) ?></a>
        </form>
        <?php else: ?>
        <div class="note is-error">
            <h2><?= h(it('Brak pliku php/db.php')) ?></h2>
            <p><?= ith('Instalator musi leżeć w głównym folderze projektu, obok folderów {0} i {1}.', [$code('client'), $code('php')]) ?></p>
        </div>
        <?php endif; ?>

        <p class="aside"><?= h(it('Po udanej instalacji ten plik zablokuje się sam. Żeby uruchomić go ponownie, trzeba mieć dostęp do plików na serwerze.')) ?></p>

        <?php else: ?>
        <h1><?= h($hasErrors ? it('Instalacja przerwana') : it('Baza jest gotowa')) ?></h1>
        <p class="lead"><?= h($hasErrors
            ? it('Jeden z kroków się nie udał. Opis błędu jest na wydruku. Popraw przyczynę i uruchom instalator jeszcze raz.')
            : it('Wszystkie kroki zakończyły się poprawnie. Możesz zalogować się do systemu.')) ?></p>

        <?php if ($newAdmin): ?>
        <div class="note is-warn">
            <h2><?= h(it('Zapisz dane logowania')) ?></h2>
            <p><?= h(it('Nikt nie miał dostępu do konfiguracji, więc instalator utworzył nowe konto. Hasło widać tylko teraz. Po zalogowaniu zmień je w Konfiguracja → Pracownicy.')) ?></p>
            <dl class="creds">
                <dt><?= h(it('Pracownik')) ?></dt><dd><?= h($newAdmin['name']) ?></dd>
                <dt><?= h(it('Hasło')) ?></dt><dd><?= h($newAdmin['password']) ?></dd>
            </dl>
        </div>
        <?php endif; ?>

        <?php if ($hasErrors): ?>
        <form method="post" class="actions">
            <input type="hidden" name="action" value="install">
            <input type="hidden" name="lang" value="<?= h($installLang) ?>">
            <input type="hidden" name="token" value="<?= h($token) ?>">
            <button type="submit" class="btn"><?= h(it('Spróbuj ponownie')) ?></button>
        </form>
        <?php else: ?>
        <div class="actions">
            <a class="btn" href="<?= h($base) ?>/client/index.php" target="_blank" rel="noopener"><?= h(it('Otwórz logowanie')) ?></a>
        </div>
        <?php endif; ?>

        <?php if ($locked): ?>
        <div class="note <?= $locked['marker'] ? 'is-ok' : 'is-error' ?>">
            <?php if ($locked['marker']): ?>
            <h2><?= h(it('Instalator jest zablokowany')) ?></h2>
            <p><?= $locked['renamed']
                ? ith('Utworzono plik {0}, a instalator nazywa się teraz {1}. Nikt go nie uruchomi, dopóki na serwerze nie usuniesz {0} i nie przywrócisz nazwy {2}.', [$code('install.lock'), $code('install.php.lock'), $code('install.php')])
                : ith('Utworzono plik {0}. Nikt nie uruchomi instalatora, dopóki na serwerze nie usuniesz tego pliku.', [$code('install.lock')]) ?></p>
            <?php else: ?>
            <h2><?= h(it('Nie udało się zablokować instalatora')) ?></h2>
            <p><?= ith('Brak prawa zapisu w folderze projektu. Usuń {0} ręcznie albo utwórz w folderze projektu pusty plik {1}.', [$code('install.php'), $code('install.lock')]) ?></p>
            <?php endif; ?>
        </div>
        <?php endif; ?>
        <?php endif; ?>
    </section>

    <div class="ticket-wrap">
        <div class="rail" aria-hidden="true"></div>
        <?php if (!$done): ?>
        <article class="ticket" aria-label="<?= h(it('Plan instalacji')) ?>">
            <header class="t-head">
                <b>Restaurant System</b>
                <span><?= h(it('Plan instalacji')) ?></span>
            </header>

            <h2 class="t-title"><?= h(it('Restauracja')) ?></h2>
            <dl class="t-rows">
                <div class="t-row"><dt><?= h(it('Język')) ?></dt><dd lang="<?= h($installLang) ?>"><?= h((string) ($chosen['native'] ?? $installLang)) ?></dd></div>
                <div class="t-row"><dt><?= h(it('Waluta')) ?></dt><dd><?= h(install_currency($installLang)) ?></dd></div>
            </dl>
            <p class="t-small"><?= h(it('Waluta wynika z języka. Oba ustawienia zmienisz później w Konfiguracja → Ustawienia.')) ?></p>

            <hr class="t-cut">

            <h2 class="t-title"><?= h(it('Połączenie z bazą')) ?></h2>
            <?php if ($config): ?>
            <dl class="t-rows">
                <div class="t-row"><dt><?= h(it('Serwer')) ?></dt><dd dir="ltr"><?= h($config['host']) ?></dd></div>
                <div class="t-row"><dt><?= h(it('Baza')) ?></dt><dd dir="ltr"><?= h($config['name']) ?></dd></div>
                <div class="t-row"><dt><?= h(it('Użytkownik')) ?></dt><dd dir="ltr"><?= h($config['user']) ?></dd></div>
            </dl>
            <p class="t-small"><?= h(it('Te dane zmienisz w pliku php/db.php.')) ?></p>
            <?php else: ?>
            <p class="t-small is-error"><?= h(it('Brak pliku php/db.php')) ?></p>
            <?php endif; ?>

            <hr class="t-cut">

            <h2 class="t-title"><?= h(it('Kolejne kroki')) ?></h2>
            <ol class="t-steps">
                <li><?= h(it('Sprawdzenie wersji PHP i rozszerzeń')) ?></li>
                <li><?= h(it('Połączenie z serwerem MySQL')) ?></li>
                <li><?= h(it('Baza, tabele i kolumny (utf8mb4)')) ?></li>
                <li><?= h(it('Naprawa niespójnych danych')) ?></li>
                <li><?= h(it('Konto z dostępem do konfiguracji')) ?></li>
                <li><?= h(it('Folder na zdjęcia i logo')) ?></li>
                <li><?= h(it('Język, waluta i nazwa restauracji')) ?></li>
            </ol>
        </article>
        <?php else: ?>
        <article class="ticket is-printed" aria-label="<?= h(it('Wynik instalacji')) ?>">
            <header class="t-head">
                <b>Restaurant System</b>
                <span><?= h(it('Wynik instalacji')) ?></span>
                <time datetime="<?= h(date('c')) ?>" dir="ltr"><?= h(date('Y-m-d H:i')) ?></time>
            </header>

            <ul class="t-log">
                <?php foreach ($log as $s): ?>
                <li class="t-item is-<?= h($s['status']) ?>">
                    <div class="t-row">
                        <span class="t-name"><?= h($s['title']) ?></span>
                        <span class="t-status"><?= h($statusWord[$s['status']] ?? $s['status']) ?></span>
                    </div>
                    <?php if ($s['detail'] !== ''): ?><p class="t-detail"><?= h($s['detail']) ?></p><?php endif; ?>
                </li>
                <?php endforeach; ?>
            </ul>

            <div class="t-row t-total <?= $hasErrors ? 'is-error' : 'is-ok' ?>">
                <span class="t-name"><?= h(it('Wynik')) ?></span>
                <span class="t-status"><?= h($hasErrors ? it('Przerwano') : it('Gotowe')) ?></span>
            </div>
            <?php if ($summary): ?><p class="t-small t-center"><?= h(it('Kroki: {0}.', [implode(', ', $summary)])) ?></p><?php endif; ?>
        </article>
        <?php endif; ?>
    </div>

    <?= install_credit() ?>
</main>
<?php endif; ?>
</body>
</html>
