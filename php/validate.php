<?php
/**
 * Walidacja i czyszczenie danych z formularzy.
 * Te same zasady sprawdza przeglądarka (core.js -> UI.check), ale decyduje serwer.
 */

/** Usuwa znaki sterujące (zostawia zwykłe spacje), przycina i skraca. */
function clean_text(string $s, int $max): string
{
    $s = preg_replace('/[\x00-\x1F\x7F]/u', ' ', $s) ?? '';
    $s = preg_replace('/\s{2,}/u', ' ', $s) ?? '';

    return mb_substr(trim($s), 0, $max);
}

/** Imię / nazwisko: litery (także polskie), spacja, myślnik, apostrof, kropka. 2-50 znaków. */
function valid_person_name(string $s): bool
{
    return (bool) preg_match("/^\\p{L}[\\p{L} '\\-.]{1,49}$/u", $s);
}

/**
 * Telefon: dokładnie 9 cyfr (polski numer). Dozwolone spacje i myślniki
 * oraz prefiks +48 / 0048, który jest usuwany. Zwraca "600 100 200" albo null.
 */
function normalize_phone(string $s): ?string
{
    $s = trim($s);
    if (!preg_match('/^[0-9 +\-()]{9,20}$/', $s)) {
        return null;
    }
    $digits = preg_replace('/\D/', '', $s);
    if (str_starts_with($s, '+48') || str_starts_with($s, '0048')) {
        $digits = substr($digits, str_starts_with($s, '+48') ? 2 : 4);
    }
    if (!preg_match('/^\d{9}$/', $digits)) {
        return null;
    }

    return substr($digits, 0, 3) . ' ' . substr($digits, 3, 3) . ' ' . substr($digits, 6, 3);
}

/** Cena: 0-9 999 999,99 (w walucie restauracji), maksymalnie 2 miejsca po przecinku. Zwraca float albo null. */
function parse_price(string $s): ?float
{
    $s = str_replace([' ', ','], ['', '.'], trim($s));
    if (!preg_match('/^\d{1,7}(\.\d{1,2})?$/', $s)) {
        return null;
    }

    return round((float) $s, 2);
}

/** Numer stolika: 1-10 znaków, litery, cyfry, myślnik, ukośnik (np. 12, 4A, T-3). */
function valid_table_number(string $s): bool
{
    return (bool) preg_match('/^[\p{L}\d][\p{L}\d\-\/]{0,9}$/u', $s);
}

/** Nazwa (danie, kategoria, piętro, stanowisko) - bez znaków sterujących i < >. */
function valid_label(string $s, int $min, int $max): bool
{
    $len = mb_strlen($s);

    return $len >= $min && $len <= $max && !preg_match('/[<>]/', $s);
}

/** Hasło: 4-72 znaki (bcrypt i tak ucina resztę). */
function valid_password(string $s): bool
{
    $len = strlen($s);

    return $len >= 4 && $len <= 72;
}

/** Data i godzina "YYYY-MM-DD HH:MM" -> "YYYY-MM-DD HH:MM:00" albo null, gdy nieprawidłowa. */
function parse_datetime(string $s): ?string
{
    $s = str_replace('T', ' ', trim($s));
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})(:\d{2})?$/', $s, $m)) {
        return null;
    }
    if (!checkdate((int) $m[2], (int) $m[3], (int) $m[1]) || (int) $m[4] > 23 || (int) $m[5] > 59) {
        return null;
    }

    return sprintf('%s-%s-%s %s:%s:00', $m[1], $m[2], $m[3], $m[4], $m[5]);
}
