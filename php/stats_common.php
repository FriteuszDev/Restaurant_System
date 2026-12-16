<?php
/**
 * Wspólne funkcje statystyk: zakres dat i nazwy w historii.
 * Statystyki liczą się tylko z opłaconych rachunków (status = 'paid').
 */
require_once __DIR__ . '/auth.php';

/** Najdłuższy zakres, jaki można wybrać (10 lat). */
const STATS_MAX_DAYS = 3660;

function stats_parse_date(string $value): ?DateTimeImmutable
{
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
        return null;
    }
    $d = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
    if (!$d || $d->format('Y-m-d') !== $value) {
        return null;
    }
    $year = (int) $d->format('Y');

    return ($year >= 2000 && $year <= 2100) ? $d : null;
}

/**
 * Zakres z parametrów from / to (włącznie, YYYY-MM-DD).
 * Zwraca [od, do_wyłącznie, liczba_dni]. Brak parametrów = ostatnie 30 dni.
 */
function stats_range(array $src): array
{
    $today = new DateTimeImmutable('today');
    $fromRaw = trim((string) ($src['from'] ?? ''));
    $toRaw = trim((string) ($src['to'] ?? ''));

    $from = $fromRaw === '' ? $today->modify('-29 days') : stats_parse_date($fromRaw);
    $to = $toRaw === '' ? $today : stats_parse_date($toRaw);
    if (!$from || !$to) {
        json_fail('Nieprawidłowa data.');
    }
    if ($from > $to) {
        json_fail('Data początkowa nie może być późniejsza niż końcowa.');
    }
    $days = (int) $from->diff($to)->days + 1;
    if ($days > STATS_MAX_DAYS) {
        json_fail('Wybierz krótszy okres (najwyżej 10 lat).');
    }

    return [$from, $to->modify('+1 day'), $days];
}

/** Warunek SQL: opłacone rachunki w zakresie. Wymaga aliasu ts. */
function stats_where(): string
{
    return "ts.status = 'paid' AND ts.paid_at >= :f AND ts.paid_at < :t";
}

function stats_params(DateTimeImmutable $from, DateTimeImmutable $toExcl): array
{
    return [':f' => $from->format('Y-m-d 00:00:00'), ':t' => $toExcl->format('Y-m-d 00:00:00')];
}

/** Wyrażenia SQL z nazwami zapamiętanymi przy płatności (z zapasem na stare dane). */
function stats_waiter_sql(): string
{
    return "COALESCE(ts.waiter_label, CONCAT(w.employee_name, ' ', w.employee_surname))";
}

function stats_cashier_sql(): string
{
    return "COALESCE(ts.paid_by_label, CONCAT(p.employee_name, ' ', p.employee_surname))";
}

function stats_table_sql(): string
{
    return 'COALESCE(ts.table_label, t.table_number)';
}

function stats_floor_sql(): string
{
    return 'COALESCE(ts.floor_label, f.floor_name)';
}

function stats_joins(): string
{
    return 'LEFT JOIN employees w ON w.employee_id = ts.waiter_id
            LEFT JOIN employees p ON p.employee_id = ts.paid_by
            LEFT JOIN restaurant_tables t ON t.table_id = ts.table_id
            LEFT JOIN floors f ON f.floor_id = t.floor_id';
}

function stats_money($v): string
{
    return number_format((float) $v, 2, '.', '');
}
