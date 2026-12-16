<?php
/**
 * Waluta wyświetlania cen i kwot.
 *
 * Ustawienie `currency`:
 *   'auto'  - waluta kraju, z którego jest język restauracji (np. pl-PL -> PLN, ja-JP -> JPY),
 *   'XXX'   - wybrany kod ISO 4217.
 * Kwoty w bazie się nie zmieniają - waluta to tylko oznaczenie (bez przeliczania kursów).
 * Nazwy i symbole walut tłumaczy przeglądarka (Intl), więc lista działa w każdym języku.
 */

declare(strict_types=1);

const DEFAULT_CURRENCY = 'PLN';

/** Obowiązujące waluty ISO 4217 (bez kodów funduszy i metali) => liczba miejsc po przecinku. */
function currency_list(): array
{
    static $list = null;
    if ($list !== null) {
        return $list;
    }
    $zero = ['BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW', 'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF'];
    $three = ['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND'];
    $codes = [
        'AED', 'AFN', 'ALL', 'AMD', 'AOA', 'ARS', 'AUD', 'AWG', 'AZN', 'BAM', 'BBD', 'BDT', 'BHD', 'BIF', 'BMD', 'BND',
        'BOB', 'BRL', 'BSD', 'BTN', 'BWP', 'BYN', 'BZD', 'CAD', 'CDF', 'CHF', 'CLP', 'CNY', 'COP', 'CRC', 'CUP', 'CVE',
        'CZK', 'DJF', 'DKK', 'DOP', 'DZD', 'EGP', 'ERN', 'ETB', 'EUR', 'FJD', 'FKP', 'GBP', 'GEL', 'GHS', 'GIP', 'GMD',
        'GNF', 'GTQ', 'GYD', 'HKD', 'HNL', 'HTG', 'HUF', 'IDR', 'ILS', 'INR', 'IQD', 'IRR', 'ISK', 'JMD', 'JOD', 'JPY',
        'KES', 'KGS', 'KHR', 'KMF', 'KPW', 'KRW', 'KWD', 'KYD', 'KZT', 'LAK', 'LBP', 'LKR', 'LRD', 'LSL', 'LYD', 'MAD',
        'MDL', 'MGA', 'MKD', 'MMK', 'MNT', 'MOP', 'MRU', 'MUR', 'MVR', 'MWK', 'MXN', 'MYR', 'MZN', 'NAD', 'NGN', 'NIO',
        'NOK', 'NPR', 'NZD', 'OMR', 'PAB', 'PEN', 'PGK', 'PHP', 'PKR', 'PLN', 'PYG', 'QAR', 'RON', 'RSD', 'RUB', 'RWF',
        'SAR', 'SBD', 'SCR', 'SDG', 'SEK', 'SGD', 'SHP', 'SLE', 'SOS', 'SRD', 'SSP', 'STN', 'SVC', 'SYP', 'SZL', 'THB',
        'TJS', 'TMT', 'TND', 'TOP', 'TRY', 'TTD', 'TWD', 'TZS', 'UAH', 'UGX', 'USD', 'UYU', 'UZS', 'VES', 'VND', 'VUV',
        'WST', 'XAF', 'XCD', 'XCG', 'XOF', 'XPF', 'YER', 'ZAR', 'ZMW', 'ZWG',
    ];
    $list = [];
    foreach ($codes as $c) {
        $list[$c] = in_array($c, $zero, true) ? 0 : (in_array($c, $three, true) ? 3 : 2);
    }

    return $list;
}

function currency_exists(string $code): bool
{
    return isset(currency_list()[$code]);
}

/** Waluta kraju (kod regionu z locale, np. "PL" z "pl-PL"). */
function currency_for_region(string $region): ?string
{
    static $map = [
        'PL' => 'PLN', 'DE' => 'EUR', 'FR' => 'EUR', 'ES' => 'EUR', 'IT' => 'EUR', 'PT' => 'EUR', 'NL' => 'EUR', 'BE' => 'EUR',
        'AT' => 'EUR', 'IE' => 'EUR', 'FI' => 'EUR', 'GR' => 'EUR', 'SK' => 'EUR', 'SI' => 'EUR', 'EE' => 'EUR', 'LV' => 'EUR',
        'LT' => 'EUR', 'LU' => 'EUR', 'MT' => 'EUR', 'CY' => 'EUR', 'HR' => 'EUR', 'BG' => 'EUR', 'MC' => 'EUR', 'SM' => 'EUR',
        'VA' => 'EUR', 'AD' => 'EUR', 'ME' => 'EUR', 'XK' => 'EUR', 'GB' => 'GBP', 'CH' => 'CHF', 'LI' => 'CHF', 'NO' => 'NOK',
        'SE' => 'SEK', 'DK' => 'DKK', 'IS' => 'ISK', 'CZ' => 'CZK', 'HU' => 'HUF', 'RO' => 'RON', 'MD' => 'MDL', 'UA' => 'UAH',
        'BY' => 'BYN', 'RU' => 'RUB', 'RS' => 'RSD', 'BA' => 'BAM', 'MK' => 'MKD', 'AL' => 'ALL', 'GE' => 'GEL', 'AM' => 'AMD',
        'AZ' => 'AZN', 'TR' => 'TRY',
        'US' => 'USD', 'CA' => 'CAD', 'MX' => 'MXN', 'BR' => 'BRL', 'AR' => 'ARS', 'CL' => 'CLP', 'CO' => 'COP', 'PE' => 'PEN',
        'VE' => 'VES', 'UY' => 'UYU', 'PY' => 'PYG', 'BO' => 'BOB', 'EC' => 'USD', 'PA' => 'PAB', 'CR' => 'CRC', 'GT' => 'GTQ',
        'HN' => 'HNL', 'NI' => 'NIO', 'SV' => 'USD', 'DO' => 'DOP', 'CU' => 'CUP', 'JM' => 'JMD', 'HT' => 'HTG', 'TT' => 'TTD',
        'PR' => 'USD',
        'CN' => 'CNY', 'JP' => 'JPY', 'KR' => 'KRW', 'KP' => 'KPW', 'TW' => 'TWD', 'HK' => 'HKD', 'MO' => 'MOP', 'IN' => 'INR',
        'PK' => 'PKR', 'BD' => 'BDT', 'LK' => 'LKR', 'NP' => 'NPR', 'BT' => 'BTN', 'MV' => 'MVR', 'AF' => 'AFN', 'ID' => 'IDR',
        'MY' => 'MYR', 'SG' => 'SGD', 'TH' => 'THB', 'VN' => 'VND', 'PH' => 'PHP', 'KH' => 'KHR', 'LA' => 'LAK', 'MM' => 'MMK',
        'MN' => 'MNT', 'KZ' => 'KZT', 'UZ' => 'UZS', 'KG' => 'KGS', 'TJ' => 'TJS', 'TM' => 'TMT', 'IR' => 'IRR', 'IQ' => 'IQD',
        'SA' => 'SAR', 'AE' => 'AED', 'QA' => 'QAR', 'KW' => 'KWD', 'BH' => 'BHD', 'OM' => 'OMR', 'YE' => 'YER', 'JO' => 'JOD',
        'LB' => 'LBP', 'SY' => 'SYP', 'IL' => 'ILS', 'PS' => 'ILS', 'AU' => 'AUD', 'NZ' => 'NZD', 'FJ' => 'FJD', 'PG' => 'PGK',
        'EG' => 'EGP', 'MA' => 'MAD', 'DZ' => 'DZD', 'TN' => 'TND', 'LY' => 'LYD', 'SD' => 'SDG', 'NG' => 'NGN', 'GH' => 'GHS',
        'KE' => 'KES', 'TZ' => 'TZS', 'UG' => 'UGX', 'RW' => 'RWF', 'ET' => 'ETB', 'SO' => 'SOS', 'ZA' => 'ZAR', 'NA' => 'NAD',
        'BW' => 'BWP', 'ZM' => 'ZMW', 'ZW' => 'ZWG', 'MZ' => 'MZN', 'AO' => 'AOA', 'CD' => 'CDF', 'MG' => 'MGA', 'MU' => 'MUR',
        'SN' => 'XOF', 'CI' => 'XOF', 'ML' => 'XOF', 'BF' => 'XOF', 'NE' => 'XOF', 'TG' => 'XOF', 'BJ' => 'XOF', 'CM' => 'XAF',
        'GA' => 'XAF', 'CG' => 'XAF', 'TD' => 'XAF', 'CF' => 'XAF', 'GQ' => 'XAF',
    ];

    return $map[strtoupper($region)] ?? null;
}

/** Waluta kraju języka (z pola locale w lang/<kod>.json, np. "es-ES-u-nu-latn" -> EUR). */
function currency_for_language(string $lang): string
{
    $locale = '';
    if (function_exists('language_data')) {
        $locale = (string) (language_data($lang)['locale'] ?? '');
    }
    if (preg_match('/^[a-z]{2,3}[-_]([A-Za-z]{2})\b/', $locale, $m)) {
        $code = currency_for_region($m[1]);
        if ($code !== null && currency_exists($code)) {
            return $code;
        }
    }

    return $lang === 'pl' ? DEFAULT_CURRENCY : 'EUR';
}

/** Zapisane ustawienie: 'auto' albo kod waluty. */
function currency_setting(): string
{
    try {
        $v = strtoupper((string) (get_setting('currency') ?? 'auto'));
    } catch (Throwable $e) {
        $v = 'AUTO';
    }

    return currency_exists($v) ? $v : 'auto';
}

/** Waluta automatyczna - z języka restauracji. */
function currency_auto(): string
{
    return currency_for_language(function_exists('default_language') ? default_language() : 'pl');
}

/** Waluta używana teraz w całym systemie (jedna dla wszystkich pracowników). */
function current_currency(): string
{
    $s = currency_setting();

    return $s === 'auto' ? currency_auto() : $s;
}

function currency_boot(): array
{
    $code = current_currency();

    return ['code' => $code, 'digits' => currency_list()[$code] ?? 2, 'auto' => currency_setting() === 'auto'];
}
