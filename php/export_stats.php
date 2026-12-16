<?php
require_once __DIR__ . '/stats_common.php';

$employee = current_employee();
if (!$employee || empty($employee['view_stats'])) {
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    echo t('Brak uprawnień do tej operacji.');
    exit();
}
session_write_close();

$src = $_GET;
$today = new DateTimeImmutable('today');
$from = stats_parse_date((string) ($src['from'] ?? '')) ?? $today->modify('-29 days');
$to = stats_parse_date((string) ($src['to'] ?? '')) ?? $today;
if ($from > $to || (int) $from->diff($to)->days + 1 > STATS_MAX_DAYS) {
    http_response_code(400);
    header('Content-Type: text/plain; charset=utf-8');
    echo t('Nieprawidłowa data.');
    exit();
}
$toExcl = $to->modify('+1 day');

$stmt = db()->prepare(
    'SELECT ts.session_id, ts.opened_at, ts.paid_at, ts.total, ts.bill_label,
            ' . stats_table_sql() . ' AS tbl, ' . stats_floor_sql() . ' AS floor,
            ' . stats_waiter_sql() . ' AS waiter, ' . stats_cashier_sql() . " AS cashier,
            oi.dish_name, oi.category_name, oi.quantity, oi.dish_price, oi.note,
            COALESCE(oi.chef_name, CONCAT(e.employee_name, ' ', e.employee_surname)) AS chef
     FROM table_sessions ts " . stats_joins() . '
     JOIN orders o ON o.session_id = ts.session_id
     JOIN order_items oi ON oi.order_id = o.order_id
     LEFT JOIN employees e ON e.employee_id = oi.claimed_by
     WHERE ' . stats_where() . '
     ORDER BY ts.paid_at, ts.session_id, oi.item_id'
);
$stmt->execute(stats_params($from, $toExcl));

/** Komórka CSV zaczynająca się od =, +, - lub @ mogłaby zostać uruchomiona jako formuła. */
function csv_cell($v): string
{
    $s = (string) ($v ?? '');
    if ($s !== '' && strpbrk($s[0], "=+-@\t\r") !== false) {
        $s = "'" . $s;
    }

    return $s;
}

$name = 'statystyki_' . $from->format('Y-m-d') . '_' . $to->format('Y-m-d') . '.csv';
header('Content-Type: text/csv; charset=utf-8');
header('Content-Disposition: attachment; filename="' . $name . '"');
header('Cache-Control: no-store');

$out = fopen('php://output', 'w');
fwrite($out, "\xEF\xBB\xBF"); // BOM - Excel poprawnie pokaże polskie znaki
$sep = ';';
$cur = ' (' . current_currency() . ')';
fputcsv($out, [
    t('Rachunek'), t('Opłacony'), t('Otwarty'), t('Stolik'), t('Piętro'), t('Nazwa rachunku'), t('Kelner'), t('Przyjął płatność'),
    t('Danie'), t('Kategoria'), t('Ilość'), t('Cena') . $cur, t('Wartość') . $cur, t('Kucharz'), t('Uwagi'), t('Suma rachunku') . $cur,
], $sep);
$unknown = t('Nieznany pracownik');
while ($r = $stmt->fetch()) {
    fputcsv($out, array_map('csv_cell', [
        $r['session_id'], $r['paid_at'], $r['opened_at'], $r['tbl'], $r['floor'], $r['bill_label'],
        $r['waiter'] ?: $unknown, $r['cashier'] ?: $unknown,
        $r['dish_name'], $r['category_name'], $r['quantity'],
        number_format((float) $r['dish_price'], 2, ',', ''),
        number_format((float) $r['dish_price'] * (int) $r['quantity'], 2, ',', ''),
        $r['chef'], $r['note'],
        number_format((float) $r['total'], 2, ',', ''),
    ]), $sep);
}
fclose($out);
