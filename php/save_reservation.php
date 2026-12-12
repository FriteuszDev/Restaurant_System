<?php
/** Nowa rezerwacja albo edycja istniejącej. */
require_once __DIR__ . '/auth.php';

require_ajax_post();
$employee = require_json_access('waiter_access');

$id = post_int('reservation_id');
$tableId = post_int('table_id');
$first = clean_text(post_str('guest_first'), 50);
$last = clean_text(post_str('guest_last'), 50);
$phone = normalize_phone(post_str('phone'));
$guests = post_int('guests');
$start = parse_datetime(post_str('starts_at'));
$end = parse_datetime(post_str('ends_at'));
$note = str_replace(['<', '>'], '', clean_text(post_str('note'), 255));

if (!valid_person_name($first)) {
    json_fail('Imię gościa: 2-50 liter (dozwolone spacja, myślnik i apostrof).');
}
if (!valid_person_name($last)) {
    json_fail('Nazwisko gościa: 2-50 liter (dozwolone spacja, myślnik i apostrof).');
}
if ($phone === null) {
    json_fail('Numer telefonu musi mieć dokładnie 9 cyfr (np. 600 100 200, można dodać +48).');
}
if ($guests < 1 || $guests > 40) {
    json_fail('Liczba osób: od 1 do 40.');
}
if ($start === null || $end === null) {
    json_fail('Nieprawidłowa data lub godzina.');
}
if (strtotime($end) <= strtotime($start)) {
    json_fail('Godzina końca musi być po godzinie rozpoczęcia.');
}
if (strtotime($end) - strtotime($start) < 15 * 60 || strtotime($end) - strtotime($start) > 12 * 3600) {
    json_fail('Rezerwacja może trwać od 15 minut do 12 godzin.');
}
$nowDb = (string) db()->query('SELECT NOW()')->fetchColumn();
if (strtotime($start) > strtotime($nowDb) + 366 * 86400) {
    json_fail('Rezerwację można przyjąć najwyżej rok do przodu.');
}

$stmt = db()->prepare('SELECT table_id, table_number, chairs FROM restaurant_tables WHERE table_id = :id');
$stmt->execute([':id' => $tableId]);
$table = $stmt->fetch();
if (!$table) {
    json_fail('Wybierz stolik.');
}

if ($id > 0) {
    $stmt = db()->prepare('SELECT status FROM reservations WHERE reservation_id = :id');
    $stmt->execute([':id' => $id]);
    $cur = $stmt->fetchColumn();
    if ($cur === false) {
        json_fail('Rezerwacja nie istnieje.', 404);
    }
} else {
    if (strtotime($end) <= strtotime($nowDb)) {
        json_fail('Nie można zarezerwować stolika w przeszłości.');
    }
}

$stmt = db()->prepare(
    "SELECT guest_first, guest_last, starts_at, ends_at FROM reservations
     WHERE table_id = :t AND reservation_id <> :id AND status IN ('booked', 'seated')
       AND starts_at < :e AND ends_at > :s
     LIMIT 1"
);
$stmt->execute([':t' => $tableId, ':id' => $id, ':e' => $end, ':s' => $start]);
if ($c = $stmt->fetch()) {
    json_fail(t(
        'Stolik {0} jest już zarezerwowany {1}–{2} ({3} {4}).',
        [$table['table_number'], substr($c['starts_at'], 11, 5), substr($c['ends_at'], 11, 5), $c['guest_first'], $c['guest_last']]
    ), 409);
}

$params = [
    ':t' => $tableId, ':f' => $first, ':l' => $last, ':p' => $phone, ':g' => $guests,
    ':s' => $start, ':e' => $end, ':n' => $note === '' ? null : $note,
];
if ($id > 0) {
    db()->prepare(
        'UPDATE reservations SET table_id = :t, guest_first = :f, guest_last = :l, phone = :p, guests = :g,
                starts_at = :s, ends_at = :e, note = :n WHERE reservation_id = :id'
    )->execute($params + [':id' => $id]);
} else {
    db()->prepare(
        "INSERT INTO reservations (table_id, guest_first, guest_last, phone, guests, starts_at, ends_at, note, status, created_by)
         VALUES (:t, :f, :l, :p, :g, :s, :e, :n, 'booked', :by)"
    )->execute($params + [':by' => $employee['employee_id']]);
    $id = (int) db()->lastInsertId();
}

bump_sync('orders');

$msg = $guests > (int) $table['chairs']
    ? t('Zapisano rezerwację. Uwaga: stolik ma tylko {0} miejsc.', [$table['chairs']])
    : t('Zapisano rezerwację.');
json_out(['success' => true, 'message' => $msg, 'reservation_id' => $id]);
