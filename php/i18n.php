<?php
/**
 * Tłumaczenia interfejsu.
 *
 * Pliki: lang/<kod>.json  ->  {"code","name","native","dir","locale","strings":{"polski tekst":"tłumaczenie"}}
 * Lista języków: lang/languages.json
 *
 * Język domyślny: settings.language (Konfiguracja -> Ustawienia).
 * Każdy pracownik może mieć własny (employees.language, NULL = domyślny restauracji).
 */

const DEFAULT_LANGUAGE = 'pl';

function lang_dir(): string
{
    return dirname(__DIR__) . '/lang';
}

/** Czy kod jest bezpieczny i istnieje plik języka. */
function language_exists(string $code): bool
{
    return (bool) preg_match('/^[a-z]{2,3}(-[A-Za-z0-9]{2,4})?$/', $code) && is_file(lang_dir() . '/' . $code . '.json');
}

/** Lista języków: [{code, name, native, dir, locale}] (z lang/languages.json). */
function language_list(): array
{
    static $list = null;
    if ($list === null) {
        $raw = @file_get_contents(lang_dir() . '/languages.json');
        $list = $raw ? (json_decode($raw, true) ?: []) : [];
        $list = array_values(array_filter($list, fn ($l) => isset($l['code']) && language_exists((string) $l['code'])));
        if (!$list) {
            $list = [['code' => 'pl', 'name' => 'Polish', 'native' => 'Polski', 'dir' => 'ltr', 'locale' => 'pl-PL']];
        }
    }

    return $list;
}

/** Wczytany plik języka (z cache na czas żądania). */
function language_data(string $code): array
{
    static $cache = [];
    if (!isset($cache[$code])) {
        $data = [];
        if (language_exists($code)) {
            $data = json_decode((string) file_get_contents(lang_dir() . '/' . $code . '.json'), true) ?: [];
        }
        $data['strings'] = isset($data['strings']) && is_array($data['strings']) ? $data['strings'] : [];
        $data += ['code' => $code, 'dir' => 'ltr', 'locale' => 'pl-PL'];
        $cache[$code] = $data;
    }

    return $cache[$code];
}

require_once __DIR__ . '/currency.php';

function default_language(): string
{
    try {
        $code = (string) (get_setting('language') ?? DEFAULT_LANGUAGE);
    } catch (Throwable $e) {
        $code = DEFAULT_LANGUAGE;
    }

    return language_exists($code) ? $code : DEFAULT_LANGUAGE;
}

/** Język bieżącego użytkownika: własny albo domyślny restauracji. */
function current_language(): string
{
    static $lang = null;
    if ($lang !== null) {
        return $lang;
    }
    $lang = DEFAULT_LANGUAGE;
    try {
        $own = null;
        if (!empty($_SESSION['employee_id'])) {
            $emp = current_employee();
            $own = $emp['language'] ?? null;
        }
        $lang = ($own && language_exists((string) $own)) ? (string) $own : default_language();
    } catch (Throwable $e) {
        $lang = DEFAULT_LANGUAGE;
    }

    return $lang;
}

/**
 * t('Stolik {0} nie istnieje.', [$nr]) - tłumaczy tekst na język bieżącego użytkownika.
 * Białe znaki na początku/końcu zostają zachowane, brak tłumaczenia = tekst polski.
 */
function t(string $key, array $args = []): string
{
    preg_match('/^(\s*)(.*?)(\s*)$/su', $key, $m);
    $core = $m[2] ?? $key;
    $out = $core;
    $lang = current_language();
    if ($lang !== DEFAULT_LANGUAGE) {
        $tr = language_data($lang)['strings'][$core] ?? '';
        if (is_string($tr) && $tr !== '') {
            $out = $tr;
        }
    }
    $out = ($m[1] ?? '') . $out . ($m[3] ?? '');
    if ($args) {
        $out = preg_replace_callback('/\{(\d+)\}/', fn ($x) => (string) ($args[(int) $x[1]] ?? ''), $out);
    }

    return $out;
}

/** Dane dla przeglądarki (window.I18N). */
function i18n_boot(): array
{
    $lang = current_language();
    $d = language_data($lang);

    return [
        'lang' => $lang,
        'default' => default_language(),
        'locale' => (string) ($d['locale'] ?? 'pl-PL'),
        'dir' => ($d['dir'] ?? 'ltr') === 'rtl' ? 'rtl' : 'ltr',
        'currency' => currency_boot(),
        'dict' => $lang === DEFAULT_LANGUAGE ? new stdClass() : ($d['strings'] ?: new stdClass()),
        'languages' => array_map(fn ($l) => [
            'code' => $l['code'], 'name' => $l['name'] ?? $l['code'], 'native' => $l['native'] ?? $l['code'],
        ], language_list()),
    ];
}
