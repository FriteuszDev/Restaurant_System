<?php
/**
 * Wspólny szkielet stron: <head>, motyw, górny pasek, dane startowe dla JS.
 */

require_once __DIR__ . '/auth.php';

function asset_url(string $path): string
{
    $file = dirname(__DIR__) . '/client/assets/' . $path;
    $v = is_file($file) ? filemtime($file) : 1;

    return project_url('client/assets/' . $path) . '?v=' . $v;
}

function e(?string $s): string
{
    return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
}

function initials(string $text): string
{
    $parts = preg_split('/\s+/u', trim($text)) ?: [];
    $out = '';
    foreach (array_slice($parts, 0, 2) as $p) {
        $out .= mb_strtoupper(mb_substr($p, 0, 1));
    }

    return $out !== '' ? $out : 'R';
}

/**
 * @param string $title  tytuł karty
 * @param string $panel  login|waiter|chef|config
 * @param array  $css    dodatkowe pliki z client/assets/css
 */
function render_head(string $title, string $panel, array $css = []): void
{
    $theme = current_theme();
    $logo = logo_url();
    if (!headers_sent()) {
        // Skrypty tylko z własnego serwera (+ skrypt startowy z jednorazowym kluczem).
        header("Content-Security-Policy: default-src 'self'; "
            . "script-src 'self' 'nonce-" . csp_nonce() . "'; "
            . "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com; "
            . "font-src 'self' data: https://fonts.gstatic.com https://cdnjs.cloudflare.com; "
            . "img-src 'self' data: blob:; connect-src 'self'; "
            . "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'");
    }
    ?>
<!DOCTYPE html>
<html lang="pl" data-theme="<?= e($theme) ?>" data-panel="<?= e($panel) ?>">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="color-scheme" content="light dark">
    <title><?= e($title) ?></title>
    <?php if ($logo): ?>
    <link rel="icon" href="<?= e($logo) ?>">
    <?php endif; ?>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link id="theme-font" rel="stylesheet" href="<?= e(theme_font_url($theme)) ?>">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css">
    <link rel="stylesheet" href="<?= e(asset_url('css/themes.css')) ?>">
    <link rel="stylesheet" href="<?= e(asset_url('css/base.css')) ?>">
    <?php foreach ($css as $file): ?>
    <link rel="stylesheet" href="<?= e(asset_url('css/' . $file)) ?>">
    <?php endforeach; ?>
</head>
    <?php
}

/** Znak restauracji: logo albo monogram z nazwy. */
function render_brand_mark(string $class = 'brand-mark'): void
{
    $logo = logo_url();
    $name = restaurant_name();
    if ($logo) {
        echo '<img class="' . e($class) . '" src="' . e($logo) . '" alt="">';
    } else {
        echo '<span class="' . e($class) . ' is-mono" aria-hidden="true">' . e(initials($name)) . '</span>';
    }
}

function render_topbar(array $employee, string $active, string $subtitle = ''): void
{
    $links = [
        'waiter' => ['flag' => 'waiter_access', 'href' => 'client/waiter_panel/waiter_panel.php', 'icon' => 'fa-bell-concierge', 'label' => 'Sala'],
        'chef' => ['flag' => 'chef_access', 'href' => 'client/chef_panel/chef_panel.php', 'icon' => 'fa-fire-burner', 'label' => 'Kuchnia'],
        'config' => ['flag' => 'config_access', 'href' => 'client/config_panel/config_panel.php', 'icon' => 'fa-sliders', 'label' => 'Konfiguracja'],
    ];
    $name = employee_full_name($employee);
    ?>
    <header class="topbar">
        <div class="topbar-brand">
            <?php render_brand_mark(); ?>
            <div class="brand-text">
                <span class="brand-name" data-live="restaurant-name"><?= e(restaurant_name()) ?></span>
                <?php if ($subtitle !== ''): ?>
                <span class="brand-sub"><?= e($subtitle) ?></span>
                <?php endif; ?>
            </div>
        </div>

        <nav class="topbar-nav" aria-label="Panele">
            <?php foreach ($links as $key => $l): ?>
                <?php if (!empty($employee[$l['flag']])): ?>
                <a class="nav-link<?= $key === $active ? ' is-active' : '' ?>" href="<?= e(project_url($l['href'])) ?>">
                    <i class="fa-solid <?= e($l['icon']) ?>"></i><span><?= e($l['label']) ?></span>
                </a>
                <?php endif; ?>
            <?php endforeach; ?>
        </nav>

        <div class="topbar-end">
            <span class="live-dot" id="live-dot" title="Połączono - zmiany pojawiają się na żywo"><i></i><span>Na żywo</span></span>
            <span id="clock" class="topbar-clock" aria-hidden="true"></span>
            <div class="user-chip" title="<?= e($name) ?>">
                <span class="avatar"><?= e(initials($name)) ?></span>
                <span class="user-meta">
                    <span class="user-name"><?= e($name) ?></span>
                    <span class="user-role"><?= e($employee['grade_name'] ?? '') ?></span>
                </span>
            </div>
            <a class="icon-btn" href="<?= e(project_url('php/logout.php')) ?>" title="Wyloguj" aria-label="Wyloguj">
                <i class="fa-solid fa-arrow-right-from-bracket"></i>
            </a>
        </div>
    </header>
    <?php
}

/** Dane startowe dla JS - wszystko przez json_encode z flagami HEX (bez XSS). */
function render_boot(array $employee, array $extra = []): void
{
    $can = [];
    foreach (grade_permission_flags() as $flag) {
        $can[$flag] = !empty($employee[$flag]);
    }
    $data = array_merge([
        'base' => project_url(''),
        'api' => project_url('php/'),
        'theme' => current_theme(),
        'perm' => permission_fingerprint($employee),
        'me' => [
            'id' => (int) $employee['employee_id'],
            'name' => employee_full_name($employee),
            'grade' => $employee['grade_name'] ?? '',
        ],
        'can' => $can,
        'restaurant' => restaurant_name(),
        'fonts' => array_column(theme_list_for_js(), 'font_url', 'id'),
    ], $extra);

    echo '<script nonce="' . e(csp_nonce()) . '">window.APP = ' . json_encode($data, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) . ';</script>' . "\n";
}
