<?php
require_once __DIR__ . '/../php/layout.php';

$employee = current_employee();
if ($employee) {
    $panel = default_panel_url($employee);
    if ($panel !== 'client/index.php') {
        header('Location: ' . project_url($panel));
        exit();
    }
}

$denied = isset($_GET['denied']);
$employees = db()->query(
    'SELECT e.employee_id, e.employee_name, e.employee_surname, e.employee_password, g.grade_name
     FROM employees e LEFT JOIN grades g ON g.grade_id = e.grade_id
     ORDER BY e.employee_name, e.employee_surname'
)->fetchAll();

// Podpowiedź przy pierwszym uruchomieniu (konto Admin z domyślnym hasłem).
$firstRun = count($employees) === 1
    && $employees[0]['employee_name'] === 'Admin'
    && password_verify('admin', (string) $employees[0]['employee_password']);

render_head(restaurant_name() . ' · Logowanie', 'login', ['login.css']);
?>
<body>
<main class="login">
    <section class="login-brand">
        <div class="lb-top">
            <?php render_brand_mark('brand-mark lb-mark'); ?>
        </div>
        <div class="lb-center">
            <p class="eyebrow">System restauracji</p>
            <h1 class="lb-name"><?= e(restaurant_name()) ?></h1>
            <p class="lb-time"><span id="lb-clock"></span><span id="lb-date" class="muted"></span></p>
        </div>
        <div class="lb-foot muted">Sala · Kuchnia · Konfiguracja</div>
    </section>

    <section class="login-panel">
        <div class="lp-inner">
            <?php if ($employee): ?>
                <div class="lp-head">
                    <h2>Brak dostępu</h2>
                    <p class="muted">Jesteś zalogowany jako <b><?= e(employee_full_name($employee)) ?></b>, ale Twoje stanowisko nie ma dostępu do żadnego panelu. Poproś kierownika o uprawnienia.</p>
                </div>
                <a class="btn btn-primary btn-lg" href="../php/logout.php"><i class="fa-solid fa-arrow-right-from-bracket"></i> Wyloguj</a>
            <?php else: ?>
                <div class="lp-head">
                    <h2>Kto zaczyna zmianę?</h2>
                    <p class="muted">Wybierz siebie z listy i wpisz hasło.</p>
                </div>

                <?php if ($denied): ?>
                <div class="lp-alert"><i class="fa-solid fa-lock"></i> Nie masz dostępu do tej sekcji.</div>
                <?php endif; ?>
                <?php if ($firstRun): ?>
                <div class="lp-alert is-info"><i class="fa-solid fa-circle-info"></i> <span>Pierwsze uruchomienie: zaloguj się jako <b>Admin</b> hasłem <b>admin</b>, a potem zmień hasło w Konfiguracji → Pracownicy.</span></div>
                <?php endif; ?>

                <?php if (count($employees) > 8): ?>
                <label class="input-icon lp-search">
                    <i class="fa-solid fa-magnifying-glass"></i>
                    <input class="input" type="search" id="emp-search" placeholder="Szukaj pracownika…" autocomplete="off">
                </label>
                <?php endif; ?>

                <div class="emp-grid" id="emp-grid" role="listbox" aria-label="Pracownicy">
                    <?php foreach ($employees as $i => $row): $name = trim($row['employee_name'] . ' ' . $row['employee_surname']); ?>
                    <button type="button" class="emp anim-pop" role="option" style="--i: <?= min($i, 16) ?>"
                            data-id="<?= (int) $row['employee_id'] ?>" data-name="<?= e($name) ?>">
                        <span class="avatar"><?= e(initials($name)) ?></span>
                        <span class="emp-text">
                            <span class="emp-name"><?= e($name) ?></span>
                            <span class="emp-role"><?= e($row['grade_name'] ?? 'bez stanowiska') ?></span>
                        </span>
                        <i class="fa-solid fa-check emp-check"></i>
                    </button>
                    <?php endforeach; ?>
                </div>

                <form id="login-form" class="lp-form" autocomplete="off" hidden>
                    <input type="hidden" name="employee_id" id="employee_id">
                    <div class="field">
                        <label for="password">Hasło dla <b id="who"></b></label>
                        <div class="pw">
                            <input class="input" type="password" id="password" name="password" required autocomplete="current-password">
                            <button type="button" class="icon-btn icon-btn-sm" id="pw-toggle" aria-label="Pokaż hasło"><i class="fa-solid fa-eye"></i></button>
                        </div>
                    </div>
                    <div class="lp-error" id="login-error" hidden></div>
                    <button type="submit" class="btn btn-primary btn-lg btn-block" id="login-btn">
                        <span>Zaloguj</span><i class="fa-solid fa-arrow-right"></i>
                    </button>
                </form>
            <?php endif; ?>
        </div>
    </section>
</main>
<script src="<?= e(asset_url('../index.js')) ?>"></script>
</body>
</html>
