<?php
require_once __DIR__ . '/../../php/layout.php';

$employee = require_panel_access('waiter_access');

render_head(restaurant_name() . ' · ' . t('Sala'), 'waiter', ['planner.css', 'waiter.css']);
?>
<body>
<div class="app">
    <?php render_topbar($employee, 'waiter', t('Panel kelnera')); ?>

    <main class="waiter" id="waiter">
        <!-- Ekran 1: sala -->
        <section class="screen screen-floor is-active" id="screen-floor" aria-label="<?= e(t('Sala')) ?>">
            <div class="floor-main">
                <div class="floor-head">
                    <div class="segmented floor-switch" id="floor-switch" role="tablist" aria-label="<?= e(t('Piętra')) ?>"></div>
                    <div class="legend" aria-hidden="true">
                        <span class="lg lg-free"><?= e(t('Wolny')) ?></span>
                        <span class="lg lg-waiting"><?= e(t('Czeka na zamówienie')) ?></span>
                        <span class="lg lg-occupied"><?= e(t('Zamówione')) ?></span>
                        <span class="lg lg-ready"><?= e(t('Do wydania')) ?></span>
                        <span class="lg lg-topay"><?= e(t('Do zapłaty')) ?></span>
                        <span class="lg lg-dirty"><?= e(t('Do posprzątania')) ?></span>
                        <span class="lg lg-reserved"><?= e(t('Rezerwacja')) ?></span>
                    </div>
                    <div class="floor-head-end">
                        <div class="segmented" id="view-switch" aria-label="<?= e(t('Widok sali')) ?>">
                            <button type="button" data-view="grid" title="<?= e(t('Siatka stolików')) ?>"><i class="fa-solid fa-table-cells-large"></i><span><?= e(t('Siatka')) ?></span></button>
                            <button type="button" data-view="plan" title="<?= e(t('Plan sali')) ?>"><i class="fa-solid fa-map"></i><span><?= e(t('Plan')) ?></span></button>
                        </div>
                        <button type="button" class="btn btn-subtle" id="btn-res"><i class="fa-solid fa-calendar-days"></i><span><?= e(t('Rezerwacje')) ?></span><span class="res-count" id="res-count" hidden></span></button>
                        <button type="button" class="btn btn-subtle" id="btn-history"><i class="fa-solid fa-clock-rotate-left"></i><span><?= e(t('Historia')) ?></span></button>
                        <button type="button" class="btn btn-subtle pass-toggle" id="btn-pass"><i class="fa-solid fa-bell-concierge"></i><span class="pass-count" id="pass-count">0</span></button>
                    </div>
                </div>
                <div class="floor-body" id="floor-body">
                    <div class="loading-row"><i class="fa-solid fa-circle-notch spin"></i> <?= e(t('Wczytuję salę…')) ?></div>
                </div>
            </div>

            <aside class="pass" id="pass" aria-label="<?= e(t('Wydawka i płatności')) ?>">
                <div class="pass-sec">
                    <div class="pass-title"><i class="fa-solid fa-bell-concierge"></i><h3><?= e(t('Do wydania')) ?></h3><span class="badge badge-ok" id="ready-total">0</span></div>
                    <div id="ready-list" class="pass-list"></div>
                </div>
                <div class="pass-sec">
                    <div class="pass-title"><i class="fa-solid fa-receipt"></i><h3><?= e(t('Do zapłaty')) ?></h3><span class="badge badge-warn" id="topay-total">0</span></div>
                    <div id="topay-list" class="pass-list"></div>
                </div>
                <div class="pass-stats" id="pass-stats"></div>
            </aside>
        </section>

        <!-- Ekran 3: rezerwacje -->
        <section class="screen screen-res" id="screen-res" aria-label="<?= e(t('Rezerwacje')) ?>">
            <div class="res-head">
                <button type="button" class="btn btn-ghost back-btn" id="btn-res-back"><i class="fa-solid fa-arrow-left"></i><span><?= e(t('Sala')) ?></span></button>
                <h1><?= e(t('Rezerwacje')) ?></h1>
                <div class="res-date">
                    <button type="button" class="icon-btn" id="res-prev" title="<?= e(t('Poprzedni dzień')) ?>"><i class="fa-solid fa-chevron-left"></i></button>
                    <input type="date" class="input" id="res-date">
                    <button type="button" class="icon-btn" id="res-next" title="<?= e(t('Następny dzień')) ?>"><i class="fa-solid fa-chevron-right"></i></button>
                    <button type="button" class="btn btn-subtle btn-sm" id="res-today"><?= e(t('Dziś')) ?></button>
                </div>
                <button type="button" class="btn btn-primary" id="res-new"><i class="fa-solid fa-plus"></i><span><?= e(t('Nowa rezerwacja')) ?></span></button>
            </div>
            <div class="res-body">
                <aside class="res-finder" id="res-finder"></aside>
                <div class="res-main">
                    <div class="timeline" id="timeline"></div>
                    <div class="res-list-wrap">
                        <div class="res-list-head">
                            <h3><?= e(t('Lista na ten dzień')) ?></h3>
                            <label class="input-icon res-search"><i class="fa-solid fa-magnifying-glass"></i><input class="input" type="search" id="res-search" placeholder="<?= e(t('Nazwisko lub telefon…')) ?>"></label>
                        </div>
                        <div class="res-list" id="res-list"></div>
                    </div>
                </div>
            </div>
        </section>

        <!-- Ekran 2: stolik -->
        <section class="screen screen-table" id="screen-table" aria-label="<?= e(t('Stolik')) ?>">
            <div class="table-head">
                <button type="button" class="btn btn-ghost back-btn" id="btn-back"><i class="fa-solid fa-arrow-left"></i><span><?= e(t('Sala')) ?></span></button>
                <div class="table-title">
                    <h1 id="t-title"><?= e(t('Stolik')) ?></h1>
                    <span class="muted" id="t-meta"></span>
                </div>
                <div class="bill-tabs" id="bill-tabs" role="tablist" aria-label="<?= e(t('Rachunki')) ?>"></div>
            </div>

            <div class="table-body">
                <div class="menu-pane">
                    <div class="menu-tools">
                        <label class="input-icon menu-search">
                            <i class="fa-solid fa-magnifying-glass"></i>
                            <input class="input" type="search" id="menu-search" placeholder="<?= e(t('Szukaj dania…')) ?>" autocomplete="off">
                        </label>
                    </div>
                    <div class="menu-cats" id="menu-cats"></div>
                    <div class="menu-grid" id="menu-grid"></div>
                </div>

                <div class="ticket" id="ticket"></div>
            </div>
        </section>
    </main>
</div>

<?php render_boot($employee); ?>
<script src="<?= e(asset_url('js/core.js')) ?>"></script>
<script src="<?= e(asset_url('js/floorplan.js')) ?>"></script>
<script src="<?= e(asset_url('js/reservations.js')) ?>"></script>
<script src="<?= e(asset_url('js/waiter.js')) ?>"></script>
</body>
</html>
