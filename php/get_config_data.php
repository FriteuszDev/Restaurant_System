<?php
/** Wszystko, czego potrzebuje panel konfiguracji (bez haseł!). */
require_once __DIR__ . '/auth.php';

$me = require_json_access('config_access');

$categories = [];
foreach (db()->query('SELECT category_id, category_name FROM menu_categories ORDER BY category_name') as $c) {
    $categories[] = ['category_id' => (int) $c['category_id'], 'category_name' => $c['category_name']];
}

$dishes = [];
foreach (db()->query(
    'SELECT m.dish_id, m.dish_name, m.dish_desc, m.dish_price, m.category_id, m.image_path, mc.category_name
     FROM menu m LEFT JOIN menu_categories mc ON mc.category_id = m.category_id
     ORDER BY mc.category_name, m.dish_name'
) as $d) {
    $dishes[] = [
        'dish_id' => (int) $d['dish_id'],
        'dish_name' => $d['dish_name'],
        'dish_desc' => (string) ($d['dish_desc'] ?? ''),
        'dish_price' => number_format((float) $d['dish_price'], 2, '.', ''),
        'category_id' => $d['category_id'] === null ? null : (int) $d['category_id'],
        'category_name' => $d['category_name'],
        'image' => $d['image_path'],
    ];
}

$grades = [];
foreach (db()->query('SELECT * FROM grades ORDER BY grade_id') as $g) {
    $row = ['grade_id' => (int) $g['grade_id'], 'grade_name' => $g['grade_name'], 'flags' => []];
    foreach (grade_permission_flags() as $flag) {
        $row['flags'][$flag] = (int) $g[$flag] === 1;
    }
    $grades[] = $row;
}

$employees = [];
foreach (db()->query(
    'SELECT e.employee_id, e.employee_name, e.employee_surname, e.grade_id, e.language, g.grade_name
     FROM employees e LEFT JOIN grades g ON g.grade_id = e.grade_id
     ORDER BY e.employee_name, e.employee_surname'
) as $e) {
    $employees[] = [
        'employee_id' => (int) $e['employee_id'],
        'employee_name' => $e['employee_name'],
        'employee_surname' => $e['employee_surname'],
        'language' => (string) ($e['language'] ?? ''),
        'grade_id' => $e['grade_id'] === null ? null : (int) $e['grade_id'],
        'grade_name' => $e['grade_name'],
    ];
}

json_out([
    'success' => true,
    'categories' => $categories,
    'dishes' => $dishes,
    'grades' => $grades,
    'employees' => $employees,
    'settings' => [
        'restaurant_name' => restaurant_name(),
        'theme' => current_theme(),
        'floor_view' => get_setting('floor_view') === 'plan' ? 'plan' : 'grid',
        'language' => default_language(),
        'currency' => currency_setting(),
        'currency_auto' => currency_auto(),
        'currencies' => currency_list(),
        'logo' => get_logo_path(),
    ],
    'me' => (int) $me['employee_id'],
]);
