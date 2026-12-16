<?php
/**
 * Połączenie z bazą danych + automatyczna migracja schematu.
 *
 * Zmień dane w DB_CONFIG, jeśli Twoja baza ma inną nazwę / hasło.
 */

const DB_CONFIG = [
    'host' => 'localhost',
    'name' => 'Restaurant_System',
    'user' => 'root',
    'pass' => '',
];

/** Podbij, gdy dochodzą nowe migracje w ensure_schema(). */
const SCHEMA_VERSION = 9;

function db(): PDO
{
    static $pdo = null;

    if ($pdo !== null) {
        return $pdo;
    }

    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', DB_CONFIG['host'], DB_CONFIG['name']);

    try {
        $pdo = new PDO($dsn, DB_CONFIG['user'], DB_CONFIG['pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_STRINGIFY_FETCHES => false,
        ]);
    } catch (PDOException $e) {
        http_response_code(500);
        $isAjax = strtolower($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') === 'xmlhttprequest';
        if ($isAjax) {
            header('Content-Type: application/json; charset=utf-8');
            echo json_encode(['success' => false, 'message' => 'Brak połączenia z bazą danych.']);
        } else {
            echo 'Brak połączenia z bazą danych. Sprawdź ustawienia w php/db.php.';
        }
        exit();
    }

    ensure_schema($pdo);

    return $pdo;
}

function column_exists(PDO $pdo, string $table, string $column): bool
{
    $stmt = $pdo->prepare(
        'SELECT COUNT(*) FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :t AND COLUMN_NAME = :c'
    );
    $stmt->execute([':t' => $table, ':c' => $column]);

    return (int) $stmt->fetchColumn() > 0;
}

function add_column_if_missing(PDO $pdo, string $table, string $column, string $definition): void
{
    if (!column_exists($pdo, $table, $column)) {
        $pdo->exec("ALTER TABLE `$table` ADD COLUMN `$column` $definition");
    }
}

/**
 * Tworzy brakujące tabele / kolumny. Wykonuje się tylko raz na wersję schematu,
 * więc w normalnym działaniu kosztuje jedno zapytanie na żądanie.
 */
function ensure_schema(PDO $pdo): void
{
    try {
        $stmt = $pdo->query("SELECT setting_value FROM settings WHERE setting_key = 'schema_version'");
        $current = (int) $stmt->fetchColumn();
        if ($current >= SCHEMA_VERSION) {
            return;
        }
    } catch (PDOException $e) {
        // Tabela settings nie istnieje - pusta baza, tworzymy wszystko.
    }

    $tables = [
        "CREATE TABLE IF NOT EXISTS `settings` (
            `setting_key` varchar(50) NOT NULL,
            `setting_value` text DEFAULT NULL,
            `restaurant_logo` varchar(255) DEFAULT NULL,
            PRIMARY KEY (`setting_key`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci",

        "CREATE TABLE IF NOT EXISTS `current_logo` (
            `id` int(11) NOT NULL AUTO_INCREMENT,
            `filename` varchar(255) NOT NULL,
            `original_name` varchar(255) NOT NULL,
            `upload_date` timestamp NOT NULL DEFAULT current_timestamp(),
            `file_size` int(10) UNSIGNED DEFAULT NULL,
            `mime_type` varchar(100) DEFAULT NULL,
            `settings_key` varchar(50) DEFAULT 'restaurant_logo',
            PRIMARY KEY (`id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci",

        "CREATE TABLE IF NOT EXISTS `grades` (
            `grade_id` int(11) NOT NULL AUTO_INCREMENT,
            `grade_name` varchar(50) NOT NULL,
            `config_access` tinyint(4) DEFAULT 0,
            `chef_access` tinyint(4) DEFAULT 0,
            `waiter_access` tinyint(4) DEFAULT 0,
            `delete_dishes` tinyint(1) DEFAULT 0,
            `edit_dishes` tinyint(1) DEFAULT 0,
            `add_dishes` tinyint(1) DEFAULT 0,
            `delete_employees` tinyint(1) DEFAULT 0,
            `edit_employees` tinyint(1) DEFAULT 0,
            `add_employees` tinyint(1) DEFAULT 0,
            `delete_grades` tinyint(1) DEFAULT 0,
            `edit_grades` tinyint(1) DEFAULT 0,
            `add_grades` tinyint(1) DEFAULT 0,
            `edit_tables` tinyint(1) DEFAULT 0,
            `manage_settings` tinyint(1) DEFAULT 0,
            `view_stats` tinyint(1) DEFAULT 0,
            `delete_stats` tinyint(1) DEFAULT 0,
            PRIMARY KEY (`grade_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci",

        "CREATE TABLE IF NOT EXISTS `employees` (
            `employee_id` int(11) NOT NULL AUTO_INCREMENT,
            `employee_name` varchar(50) NOT NULL,
            `employee_surname` varchar(50) NOT NULL,
            `employee_password` varchar(255) DEFAULT NULL,
            `grade_id` int(11) DEFAULT NULL,
            PRIMARY KEY (`employee_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci",

        "CREATE TABLE IF NOT EXISTS `floors` (
            `floor_id` int(11) NOT NULL AUTO_INCREMENT,
            `floor_name` varchar(50) NOT NULL,
            PRIMARY KEY (`floor_id`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci",

        "CREATE TABLE IF NOT EXISTS `restaurant_tables` (
            `table_id` int(11) NOT NULL AUTO_INCREMENT,
            `floor_id` int(11) DEFAULT NULL,
            `table_number` varchar(10) NOT NULL,
            `chairs` int(11) NOT NULL DEFAULT 4,
            `status` varchar(20) NOT NULL DEFAULT 'free',
            PRIMARY KEY (`table_id`),
            KEY `floor_id` (`floor_id`),
            CONSTRAINT `restaurant_tables_ibfk_1` FOREIGN KEY (`floor_id`) REFERENCES `floors` (`floor_id`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci",

        "CREATE TABLE IF NOT EXISTS `menu_categories` (
            `category_id` int(11) NOT NULL AUTO_INCREMENT,
            `category_name` varchar(50) NOT NULL,
            PRIMARY KEY (`category_id`),
            UNIQUE KEY `category_name` (`category_name`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci",

        "CREATE TABLE IF NOT EXISTS `menu` (
            `dish_id` int(11) NOT NULL AUTO_INCREMENT,
            `dish_name` varchar(100) NOT NULL,
            `dish_desc` text DEFAULT NULL,
            `dish_price` decimal(14,2) NOT NULL,
            `category_id` int(11) DEFAULT NULL,
            PRIMARY KEY (`dish_id`),
            KEY `category_id` (`category_id`),
            CONSTRAINT `menu_category_fk` FOREIGN KEY (`category_id`) REFERENCES `menu_categories` (`category_id`) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci",

        "CREATE TABLE IF NOT EXISTS `table_sessions` (
            `session_id` int(11) NOT NULL AUTO_INCREMENT,
            `table_id` int(11) DEFAULT NULL,
            `waiter_id` int(11) DEFAULT NULL,
            `paid_by` int(11) DEFAULT NULL,
            `status` varchar(20) NOT NULL DEFAULT 'open',
            `total` decimal(14,2) NOT NULL DEFAULT 0.00,
            `opened_at` datetime NOT NULL DEFAULT current_timestamp(),
            `paid_at` datetime DEFAULT NULL,
            PRIMARY KEY (`session_id`),
            KEY `table_id` (`table_id`),
            KEY `waiter_id` (`waiter_id`),
            KEY `paid_by` (`paid_by`),
            CONSTRAINT `table_sessions_ibfk_1` FOREIGN KEY (`table_id`) REFERENCES `restaurant_tables` (`table_id`) ON DELETE SET NULL,
            CONSTRAINT `table_sessions_ibfk_2` FOREIGN KEY (`waiter_id`) REFERENCES `employees` (`employee_id`) ON DELETE SET NULL,
            CONSTRAINT `table_sessions_ibfk_3` FOREIGN KEY (`paid_by`) REFERENCES `employees` (`employee_id`) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci",

        "CREATE TABLE IF NOT EXISTS `orders` (
            `order_id` int(11) NOT NULL AUTO_INCREMENT,
            `session_id` int(11) NOT NULL,
            `waiter_id` int(11) DEFAULT NULL,
            `created_at` datetime NOT NULL DEFAULT current_timestamp(),
            PRIMARY KEY (`order_id`),
            KEY `session_id` (`session_id`),
            KEY `waiter_id` (`waiter_id`),
            CONSTRAINT `orders_ibfk_1` FOREIGN KEY (`session_id`) REFERENCES `table_sessions` (`session_id`) ON DELETE CASCADE,
            CONSTRAINT `orders_ibfk_2` FOREIGN KEY (`waiter_id`) REFERENCES `employees` (`employee_id`) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci",

        "CREATE TABLE IF NOT EXISTS `order_items` (
            `item_id` int(11) NOT NULL AUTO_INCREMENT,
            `order_id` int(11) NOT NULL,
            `dish_id` int(11) DEFAULT NULL,
            `dish_name` varchar(100) NOT NULL,
            `dish_price` decimal(14,2) NOT NULL DEFAULT 0.00,
            `quantity` int(11) NOT NULL DEFAULT 1,
            `note` varchar(255) DEFAULT NULL,
            `item_status` varchar(20) NOT NULL DEFAULT 'new',
            `claimed_by` int(11) DEFAULT NULL,
            `ready_at` datetime DEFAULT NULL,
            PRIMARY KEY (`item_id`),
            KEY `order_id` (`order_id`),
            KEY `dish_id` (`dish_id`),
            KEY `claimed_by` (`claimed_by`),
            CONSTRAINT `order_items_ibfk_1` FOREIGN KEY (`order_id`) REFERENCES `orders` (`order_id`) ON DELETE CASCADE,
            CONSTRAINT `order_items_ibfk_2` FOREIGN KEY (`dish_id`) REFERENCES `menu` (`dish_id`) ON DELETE SET NULL,
            CONSTRAINT `order_items_ibfk_3` FOREIGN KEY (`claimed_by`) REFERENCES `employees` (`employee_id`) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci",

        "CREATE TABLE IF NOT EXISTS `kitchen_history` (
            `history_id` int(11) NOT NULL AUTO_INCREMENT,
            `order_item_id` int(11) DEFAULT NULL,
            `dish_name` varchar(100) NOT NULL,
            `quantity` int(11) NOT NULL DEFAULT 1,
            `action_type` varchar(20) NOT NULL,
            `employee_id` int(11) DEFAULT NULL,
            `employee_name` varchar(100) DEFAULT NULL,
            `created_at` datetime NOT NULL DEFAULT current_timestamp(),
            PRIMARY KEY (`history_id`),
            KEY `order_item_id` (`order_item_id`),
            KEY `employee_id` (`employee_id`),
            KEY `created_at` (`created_at`),
            CONSTRAINT `kitchen_history_ibfk_1` FOREIGN KEY (`order_item_id`) REFERENCES `order_items` (`item_id`) ON DELETE SET NULL,
            CONSTRAINT `kitchen_history_ibfk_2` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`employee_id`) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci",

        "CREATE TABLE IF NOT EXISTS `reservations` (
            `reservation_id` int(11) NOT NULL AUTO_INCREMENT,
            `table_id` int(11) NOT NULL,
            `guest_first` varchar(50) NOT NULL,
            `guest_last` varchar(50) NOT NULL,
            `phone` varchar(25) NOT NULL,
            `guests` int(11) NOT NULL DEFAULT 2,
            `starts_at` datetime NOT NULL,
            `ends_at` datetime NOT NULL,
            `note` varchar(255) DEFAULT NULL,
            `status` varchar(12) NOT NULL DEFAULT 'booked',
            `created_by` int(11) DEFAULT NULL,
            `created_at` datetime NOT NULL DEFAULT current_timestamp(),
            PRIMARY KEY (`reservation_id`),
            KEY `table_time` (`table_id`, `starts_at`),
            KEY `starts_at` (`starts_at`),
            CONSTRAINT `reservations_table_fk` FOREIGN KEY (`table_id`) REFERENCES `restaurant_tables` (`table_id`) ON DELETE CASCADE,
            CONSTRAINT `reservations_emp_fk` FOREIGN KEY (`created_by`) REFERENCES `employees` (`employee_id`) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci",

        "CREATE TABLE IF NOT EXISTS `login_attempts` (
            `attempt_id` int(11) NOT NULL AUTO_INCREMENT,
            `ip` varchar(45) NOT NULL,
            `employee_id` int(11) DEFAULT NULL,
            `attempted_at` datetime NOT NULL DEFAULT current_timestamp(),
            PRIMARY KEY (`attempt_id`),
            KEY `ip_time` (`ip`, `attempted_at`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci",

        "CREATE TABLE IF NOT EXISTS `sync_state` (
            `scope` varchar(20) NOT NULL,
            `version` bigint(20) NOT NULL DEFAULT 0,
            `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
            PRIMARY KEY (`scope`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci",
    ];

    foreach ($tables as $sql) {
        $pdo->exec($sql);
    }

    // Plan sali: pozycja i kształt stolików.
    add_column_if_missing($pdo, 'restaurant_tables', 'pos_x', 'DECIMAL(6,2) NULL DEFAULT NULL');
    add_column_if_missing($pdo, 'restaurant_tables', 'pos_y', 'DECIMAL(6,2) NULL DEFAULT NULL');
    add_column_if_missing($pdo, 'restaurant_tables', 'width', 'DECIMAL(5,2) NOT NULL DEFAULT 2');
    add_column_if_missing($pdo, 'restaurant_tables', 'height', 'DECIMAL(5,2) NOT NULL DEFAULT 2');
    add_column_if_missing($pdo, 'restaurant_tables', 'shape', "VARCHAR(10) NOT NULL DEFAULT 'square'");
    add_column_if_missing($pdo, 'restaurant_tables', 'rotation', 'SMALLINT NOT NULL DEFAULT 0');

    // Piętra: kolejność + kształt budynku i elementy (kuchnia, wejście...).
    add_column_if_missing($pdo, 'floors', 'sort_order', 'INT NOT NULL DEFAULT 0');
    add_column_if_missing($pdo, 'floors', 'layout_json', 'MEDIUMTEXT NULL DEFAULT NULL');
    add_column_if_missing($pdo, 'floors', 'layout_rev', 'INT NOT NULL DEFAULT 0');

    // Stolik zajęty (goście usiedli), nawet jeśli nie ma jeszcze rachunku.
    add_column_if_missing($pdo, 'restaurant_tables', 'occupied_since', 'DATETIME NULL DEFAULT NULL');
    add_column_if_missing($pdo, 'restaurant_tables', 'occupied_reservation', 'INT NULL DEFAULT NULL');
    // Stoliki z otwartym rachunkiem z poprzedniej wersji traktuj jako zajęte.
    $pdo->exec("UPDATE restaurant_tables t SET occupied_since = COALESCE(occupied_since, NOW())
                WHERE EXISTS (SELECT 1 FROM table_sessions s WHERE s.table_id = t.table_id AND s.status IN ('open', 'to_pay'))");

    // Kilka rachunków na stolik.
    add_column_if_missing($pdo, 'table_sessions', 'bill_label', 'VARCHAR(40) NULL DEFAULT NULL');

    // Zdjęcie dania (wcześniej plik był zapisywany, ale ścieżka ginęła).
    add_column_if_missing($pdo, 'menu', 'image_path', 'VARCHAR(255) NULL DEFAULT NULL');

    // v6: język pracownika (NULL = domyślny restauracji)
    add_column_if_missing($pdo, 'employees', 'language', 'VARCHAR(10) NULL DEFAULT NULL');

    // v9: wymuszona zmiana hasła przy pierwszym logowaniu. Konto „Admin Admin”
    // z fabrycznym hasłem „admin” dostaje ją od razu.
    if (!column_exists($pdo, 'employees', 'must_change_password')) {
        $pdo->exec('ALTER TABLE `employees` ADD COLUMN `must_change_password` TINYINT(1) NOT NULL DEFAULT 0');
        $rows = $pdo->query("SELECT employee_id, employee_password FROM employees WHERE employee_name = 'Admin' AND employee_surname = 'Admin'")->fetchAll();
        $flag = $pdo->prepare('UPDATE employees SET must_change_password = 1 WHERE employee_id = :id');
        foreach ($rows as $r) {
            if (password_verify('admin', (string) $r['employee_password'])) {
                $flag->execute([':id' => $r['employee_id']]);
            }
        }
    }

    // v7: stolik do posprzątania po opłaceniu ostatniego rachunku.
    add_column_if_missing($pdo, 'restaurant_tables', 'dirty_since', 'DATETIME NULL DEFAULT NULL');

    // v7: statystyki - dwa nowe uprawnienia. Przy pierwszej migracji dostają je
    // stanowiska, które zarządzają ustawieniami (np. Szef).
    $hadStats = column_exists($pdo, 'grades', 'view_stats');
    add_column_if_missing($pdo, 'grades', 'view_stats', 'TINYINT(1) DEFAULT 0');
    add_column_if_missing($pdo, 'grades', 'delete_stats', 'TINYINT(1) DEFAULT 0');
    if (!$hadStats) {
        $pdo->exec('UPDATE grades SET view_stats = 1, delete_stats = 1 WHERE manage_settings = 1');
    }

    // v7: dane zapamiętane w chwili płatności, żeby historia i statystyki
    // przetrwały usunięcie stolika, piętra, pracownika albo dania.
    add_column_if_missing($pdo, 'table_sessions', 'table_label', 'VARCHAR(10) NULL DEFAULT NULL');
    add_column_if_missing($pdo, 'table_sessions', 'floor_label', 'VARCHAR(50) NULL DEFAULT NULL');
    add_column_if_missing($pdo, 'table_sessions', 'waiter_label', 'VARCHAR(101) NULL DEFAULT NULL');
    add_column_if_missing($pdo, 'table_sessions', 'paid_by_label', 'VARCHAR(101) NULL DEFAULT NULL');
    add_column_if_missing($pdo, 'order_items', 'category_name', 'VARCHAR(50) NULL DEFAULT NULL');
    add_column_if_missing($pdo, 'order_items', 'chef_name', 'VARCHAR(101) NULL DEFAULT NULL');

    $pdo->exec("UPDATE table_sessions ts JOIN restaurant_tables t ON t.table_id = ts.table_id
                LEFT JOIN floors f ON f.floor_id = t.floor_id
                SET ts.table_label = COALESCE(ts.table_label, t.table_number),
                    ts.floor_label = COALESCE(ts.floor_label, f.floor_name)
                WHERE ts.status = 'paid'");
    $pdo->exec("UPDATE table_sessions ts JOIN employees e ON e.employee_id = ts.waiter_id
                SET ts.waiter_label = CONCAT(e.employee_name, ' ', e.employee_surname)
                WHERE ts.status = 'paid' AND ts.waiter_label IS NULL");
    $pdo->exec("UPDATE table_sessions ts JOIN employees e ON e.employee_id = ts.paid_by
                SET ts.paid_by_label = CONCAT(e.employee_name, ' ', e.employee_surname)
                WHERE ts.status = 'paid' AND ts.paid_by_label IS NULL");
    $pdo->exec('UPDATE order_items oi JOIN menu m ON m.dish_id = oi.dish_id
                JOIN menu_categories c ON c.category_id = m.category_id
                SET oi.category_name = c.category_name
                WHERE oi.category_name IS NULL');
    $pdo->exec("UPDATE order_items oi JOIN employees e ON e.employee_id = oi.claimed_by
                SET oi.chef_name = CONCAT(e.employee_name, ' ', e.employee_surname)
                WHERE oi.chef_name IS NULL AND oi.ready_at IS NOT NULL");

    // v7: usunięcie stolika nie kasuje już opłaconych rachunków (wcześniej CASCADE).
    $fk = $pdo->query(
        "SELECT rc.CONSTRAINT_NAME, rc.DELETE_RULE
         FROM information_schema.REFERENTIAL_CONSTRAINTS rc
         JOIN information_schema.KEY_COLUMN_USAGE k
           ON k.CONSTRAINT_SCHEMA = rc.CONSTRAINT_SCHEMA AND k.CONSTRAINT_NAME = rc.CONSTRAINT_NAME AND k.TABLE_NAME = rc.TABLE_NAME
         WHERE rc.CONSTRAINT_SCHEMA = DATABASE() AND rc.TABLE_NAME = 'table_sessions'
           AND k.COLUMN_NAME = 'table_id' AND rc.REFERENCED_TABLE_NAME = 'restaurant_tables'"
    )->fetch();
    if (!$fk || $fk['DELETE_RULE'] !== 'SET NULL') {
        if ($fk) {
            $pdo->exec('ALTER TABLE `table_sessions` DROP FOREIGN KEY `' . str_replace('`', '', $fk['CONSTRAINT_NAME']) . '`');
        }
        $pdo->exec('ALTER TABLE `table_sessions` MODIFY `table_id` INT(11) NULL DEFAULT NULL');
        $pdo->exec('ALTER TABLE `table_sessions` ADD CONSTRAINT `table_sessions_ibfk_1`
                    FOREIGN KEY (`table_id`) REFERENCES `restaurant_tables` (`table_id`) ON DELETE SET NULL');
    }

    // v7: szybkie zapytania statystyk po dacie płatności.
    $hasIdx = (int) $pdo->query(
        "SELECT COUNT(*) FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'table_sessions' AND INDEX_NAME = 'status_paid'"
    )->fetchColumn();
    if ($hasIdx === 0) {
        $pdo->exec('ALTER TABLE `table_sessions` ADD KEY `status_paid` (`status`, `paid_at`)');
    }

    // Nazwa dania w historii kuchni była za krótka (30 znaków przy 100 w menu).
    $pdo->exec('ALTER TABLE `kitchen_history` MODIFY `dish_name` VARCHAR(100) NOT NULL');

    // v8: kwoty do 999 999 999 999,99 - waluty z dużymi nominałami (VND, IDR, KRW...).
    $money = [
        ['menu', 'dish_price', 'DECIMAL(14,2) NOT NULL'],
        ['order_items', 'dish_price', 'DECIMAL(14,2) NOT NULL DEFAULT 0.00'],
        ['table_sessions', 'total', 'DECIMAL(14,2) NOT NULL DEFAULT 0.00'],
    ];
    $prec = $pdo->prepare('SELECT NUMERIC_PRECISION FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :t AND COLUMN_NAME = :c');
    foreach ($money as [$t, $c, $def]) {
        $prec->execute([':t' => $t, ':c' => $c]);
        $p = (int) $prec->fetchColumn();
        if ($p > 0 && $p < 14) {
            $pdo->exec("ALTER TABLE `$t` MODIFY `$c` $def");
        }
    }

    $defaults = [
        'restaurant_name' => 'Moja restauracja',
        'theme' => 'atelier',
        'floor_view' => 'grid',
        'language' => 'pl',
        'currency' => 'auto',
    ];
    $ins = $pdo->prepare('INSERT IGNORE INTO settings (setting_key, setting_value) VALUES (:k, :v)');
    foreach ($defaults as $k => $v) {
        $ins->execute([':k' => $k, ':v' => $v]);
    }

    // Pierwsze uruchomienie: bez konta nie da się zalogować, więc tworzymy szefa.
    $hasAdmin = (int) $pdo->query('SELECT COUNT(*) FROM grades WHERE config_access = 1')->fetchColumn();
    if ($hasAdmin === 0) {
        $pdo->exec(
            "INSERT INTO grades (grade_name, config_access, chef_access, waiter_access, delete_dishes, edit_dishes,
                add_dishes, delete_employees, edit_employees, add_employees, delete_grades, edit_grades, add_grades,
                edit_tables, manage_settings, view_stats, delete_stats)
             VALUES ('Szef', 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1)"
        );
    }
    $employees = (int) $pdo->query('SELECT COUNT(*) FROM employees')->fetchColumn();
    if ($employees === 0) {
        $gradeId = (int) $pdo->query('SELECT grade_id FROM grades WHERE config_access = 1 ORDER BY grade_id LIMIT 1')->fetchColumn();
        $stmt = $pdo->prepare(
            'INSERT INTO employees (employee_name, employee_surname, employee_password, grade_id, must_change_password)
             VALUES (:n, :s, :p, :g, 1)'
        );
        $stmt->execute([':n' => 'Admin', ':s' => 'Admin', ':p' => password_hash('admin', PASSWORD_DEFAULT), ':g' => $gradeId]);
    }

    $stmt = $pdo->prepare(
        "INSERT INTO settings (setting_key, setting_value) VALUES ('schema_version', :v)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)"
    );
    $stmt->execute([':v' => (string) SCHEMA_VERSION]);
}
