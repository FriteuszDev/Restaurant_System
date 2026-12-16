<?php
/**
 * Wspólna walidacja uprawnień stanowiska.
 * Uprawnienia "konfiguracyjne" wymagają dostępu do panelu konfiguracji.
 */
function config_sub_flags(): array
{
    return [
        'add_dishes', 'delete_dishes', 'edit_dishes',
        'add_employees', 'delete_employees', 'edit_employees',
        'add_grades', 'delete_grades', 'edit_grades',
        'edit_tables', 'manage_settings',
        'view_stats', 'delete_stats',
    ];
}

function read_grade_flags(array $me): array
{
    $raw = $_POST['flags'] ?? [];
    if (is_string($raw)) {
        $raw = json_decode($raw, true) ?: [];
    }

    $flags = [];
    foreach (grade_permission_flags() as $flag) {
        $flags[$flag] = !empty($raw[$flag]) ? 1 : 0;
    }

    // Usuwanie historii bez jej podglądu nie ma sensu.
    if ($flags['delete_stats'] === 1) {
        $flags['view_stats'] = 1;
    }
    if (array_sum(array_intersect_key($flags, array_flip(config_sub_flags()))) > 0) {
        $flags['config_access'] = 1;
    }
    if ($flags['config_access'] === 0) {
        foreach (config_sub_flags() as $f) {
            $flags[$f] = 0;
        }
    }

    return $flags;
}

/** Nie można nadać uprawnienia, którego samemu się nie ma. */
function assert_can_grant(array $me, array $flags, array $previous = []): void
{
    foreach ($flags as $flag => $value) {
        $wasOn = !empty($previous[$flag]);
        if ($value === 1 && !$wasOn && !can_grant_permission($me, $flag)) {
            $labels = grade_permission_labels();
            json_fail(t('Nie możesz nadać uprawnienia, którego sam nie masz: {0}.', [$labels[$flag] ?? $flag]), 403);
        }
    }
}
