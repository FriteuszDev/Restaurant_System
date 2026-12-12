# <img src="client/images/FriteuszDEV_logo.png" height="22" style="vertical-align: middle;" /> Restaurant System

System do obsługi restauracji w przeglądarce: sala, kuchnia, rezerwacje i konfiguracja w jednym miejscu. Wszystkie ekrany odświeżają się same, więc kelner, kucharz i kierownik widzą te same dane w tym samym momencie.

Restaurant management web app: floor, kitchen, reservations and configuration. Every screen updates live. [English version below](#-english).

PHP 8 · MySQL / MariaDB · czysty JavaScript (bez frameworków) · XAMPP

---

## <img src="client/images/pl.png" height="20" style="vertical-align: middle;" /> Spis treści

- [Panele](#panele)
- [Funkcje](#funkcje)
  - [Sala i stoliki](#sala-i-stoliki)
  - [Rachunki i zamówienia](#rachunki-i-zamówienia)
  - [Rezerwacje](#rezerwacje)
  - [Kuchnia](#kuchnia)
  - [Projektant sali](#projektant-sali)
  - [Menu, pracownicy, stanowiska](#menu-pracownicy-stanowiska)
  - [Wygląd i ustawienia](#wygląd-i-ustawienia)
  - [Tablet i ekran dotykowy](#tablet-i-ekran-dotykowy)
- [Jak to działa](#jak-to-działa)
- [Instalacja](#instalacja)
- [Struktura projektu](#struktura-projektu)

---

## Panele

| Panel | Dla kogo | Najważniejsze |
|---|---|---|
| **Sala** | kelner | stoliki (siatka albo plan sali), rachunki, zamówienia, wydawka, rezerwacje, historia płatności |
| **Kuchnia** | kucharz | kolejka zamówień z czasem oczekiwania, „biorę” / „gotowe”, dania czekające na kelnera, historia |
| **Konfiguracja** | kierownik | menu, kategorie, projektant sali, pracownicy, stanowiska i uprawnienia, motywy, nazwa i logo |

Po zalogowaniu każdy trafia do panelu, do którego ma dostęp. Osoba z kilkoma uprawnieniami przełącza panele w górnym pasku.

Logowanie jest proste: wybierasz siebie z listy pracowników i wpisujesz hasło. Ostatnio zalogowana osoba jest zaznaczona automatycznie.

---

## Funkcje

### Sala i stoliki

- Dwa widoki sali: **siatka** kart stolików albo **plan** narysowany w projektancie. Kierownik ustawia domyślny widok, kelner może go zmienić u siebie.
- Kilka pięter lub sal (np. Parter, Piętro 1, Ogródek) przełączanych zakładkami.
- W widoku planu inne piętra prześwitują lekko pod aktualnym, żeby było wiadomo, gdzie jest się w budynku.
- Kolor stolika mówi, co się przy nim dzieje:

  | Kolor | Znaczenie |
  |---|---|
  | neutralny | wolny |
  | fioletowy | **czeka na zamówienie**: goście siedzą, ale nic jeszcze nie poszło do kuchni (po 10 minutach kropka zaczyna pulsować) |
  | niebieski | **zamówione**: *W kuchni*, a gdy wszystko wydane, *Obsłużony* |
  | zielony, pulsuje | danie gotowe do wydania |
  | pomarańczowy | rachunek czeka na płatność |
  | kolor akcentu, przerywana ramka | rezerwacja w ciągu 2 godzin (pulsuje 15 min przed) |

- Na stoliku widać czas od zajęcia, sumę rachunków, liczbę rachunków i najbliższą rezerwację. Na planie sali stolik bez zamówienia pokazuje, ile już czeka (np. „czeka 7 min”), więc od razu widać, do kogo trzeba podejść.
- Kliknięcie stolika otwiera **małe menu obok niego**:
  - wolny: *Zajmij stolik*, *Zarezerwuj*,
  - zajęty: *Dodaj zamówienie* / *Rachunki*, *Zwolnij stolik*,
  - z rezerwacją: dane gościa, *Goście przyszli — usadź* lub *Przyszli wcześniej — usadź*.
- Panel **Wydawka** po prawej: gotowe dania pogrupowane po stolikach (wydaje się je jednym kliknięciem), rachunki do zapłaty i podsumowanie sali (zajęte stoliki, stoliki czekające na zamówienie, otwarte rachunki, pozycje w kuchni).

### Rachunki i zamówienia

- **Kilka rachunków na jednym stoliku**, każdy z własną nazwą (np. „Pan przy oknie”, „Firma ABC”) i osobną płatnością.
- **Przenoszenie pozycji** między rachunkami, także części (np. 1 z 3 piw albo na nowy rachunek).
- Menu podzielone na kategorie, z wyszukiwarką i zdjęciami dań. Kliknięcie dania dodaje je do koszyka.
- W koszyku: ilość, **uwaga dla kuchni** przy każdej pozycji, suma. Wysłanie zamówienia otwiera rachunek automatycznie.
- Uwagę można wpisać albo wybrać dotknięciem z gotowych: *Bez cebuli*, *Bez glutenu*, *Bez laktozy*, *Ostre*, *Łagodne*, *Sos osobno*, *Na wynos*, *Dla dziecka*. Ponowne dotknięcie usuwa ją z uwagi, a ✕ czyści całą.
- Na rachunku widać status każdej pozycji: *Nowe*, *W kuchni* (z imieniem kucharza), *Gotowe*, *Wydane*.
- *Podsumuj* zamyka rachunek do zapłaty, *Domów* otwiera go z powrotem, *Zapłacono* zamyka go na stałe, *Anuluj* usuwa bez płatności.
- Po opłaceniu ostatniego rachunku stolik zwalnia się sam.
- Gdy danie jest gotowe, kelner dostaje powiadomienie z dźwiękiem: „Stolik 5 — gotowe: Pierogi ×2”.
- **Historia rachunków** z filtrami: zakres dat, osoba, która przyjęła płatność, wyszukiwanie po daniu, stoliku lub nazwie rachunku. Na górze suma z wybranego okresu.

### Rezerwacje

- Rezerwacja zawiera imię, nazwisko, telefon, liczbę osób, dzień, godzinę, czas trwania, stolik i uwagi.
- Telefon to dokładnie 9 cyfr (prefiks +48 jest dozwolony i usuwany), zapisywany jako `600 100 200`. Imię i nazwisko przyjmują tylko litery, spację, myślnik i apostrof. Rezerwacja: 1–40 osób, od 15 minut do 12 godzin, najwyżej rok do przodu.
- **Oś czasu** dla wszystkich stolików na wybrany dzień, z linią aktualnej godziny. Kliknięcie pustego miejsca tworzy rezerwację na tę godzinę, kliknięcie rezerwacji otwiera szczegóły.
- **Wyszukiwarka wolnego stolika**: podajesz liczbę osób, godzinę i czas, a dostajesz listę stolików od najlepiej pasującego. Jeśli nie ma stolika dla 3 osób, system pokaże 4-osobowy jako „większy”. Gdy wszystko jest zajęte, zaproponuje najbliższe godziny, o których coś się zwolni.
- System nie pozwala zarezerwować tego samego stolika dwa razy w tym samym czasie.
- **Zamówienia można przyjmować dopiero, gdy stolik jest zajęty albo 15 minut przed rezerwacją.** Jeśli goście przyjdą wcześniej, kelner klika *Usadź teraz* i stolik od razu przyjmuje zamówienia.
- Z rezerwacji można zrobić *Edytuj*, *Nie przyszli* albo *Usuń*. Telefon gościa da się kliknąć, żeby zadzwonić.
- Lista rezerwacji na dzień z wyszukiwaniem po nazwisku i numerze telefonu.

### Kuchnia

- Zamówienia jako **bilety** (jak w kuchennych systemach KDS): numer stolika, piętro, kelner, godzina zamówienia, pozycje z uwagami.
- Kolor biletu pokazuje czas oczekiwania: po 10 minutach żółty, po 20 minutach czerwony i migający.
- *Biorę* przypisuje danie do kucharza (inni widzą, kto je robi), *Gotowe* wysyła powiadomienie do kelnera. Przy kilku pozycjach dochodzi *Całe zamówienie gotowe*.
- Filtry *Wszystko / Nowe / Moje*.
- Kolumna **Czeka na kelnera** z gotowymi daniami, których jeszcze nikt nie odebrał.
- Dźwięk przy nowym zamówieniu (można wyłączyć).
- **Historia kuchni**: kto wziął, przygotował i wydał każde danie, z filtrami po dacie, akcji, osobie i daniu.

### Projektant sali

Kształt budynku, pomieszczenia i stoliki ustawia się w trzech krokach, bez znajomości programów graficznych.

1. **Kształt sali** — rysowanie podłogi po kratkach (1 kratka = 50 cm), ściany pojawiają się same. Można też wstawić gotowy kształt (prostokąt, L, U, T) i wpisać wymiary w metrach. Gumka wycina fragmenty, np. podwórko.
2. **Pomieszczenia** — kuchnia, wydawka, bar, wejście, toaleta, schody, kasa, zaplecze, okno, ścianka, filar, roślina, dowolny napis.
3. **Stoliki** — gotowe typy na 2, 4, 6 i 8 osób (kwadratowe, okrągłe, prostokątne). Numer, liczbę miejsc, kształt i wymiary zmienia się w panelu po prawej. Krzesła rysują się same.

- Elementy klika się albo przeciąga z palety na plan. Złapany element można przesunąć, rozciągnąć za róg, obrócić (stoliki kwadratowe i okrągłe co 45°, reszta co 90°) albo zduplikować.
- Panel zaznaczonego elementu ma przyciski do wszystkiego, co robią skróty: *Obróć*, *Duplikuj*, *Usuń*, *Gotowe* (odznacz) i strzałki *Przesuń dokładnie* (co 25 cm).
- Stoliki nachodzące na siebie podświetlają się na czerwono.
- Cofanie i ponawianie zmian, przybliżanie kółkiem myszy, gest dwoma palcami na tablecie.
- Kilka pięter. Nowe piętro może skopiować kształt budynku z poprzedniego.
- Podczas rysowania piętra pozostałe piętra są widoczne w tle jako blady kształt i przerywane ściany (przełącznik *Inne piętra*), więc łatwo trafić schodami i ścianami w to samo miejsce. Ten sam lekki podgląd widzi kelner w widoku planu.
- Numeracja stolików jest wspólna dla całej restauracji.
- Nie da się usunąć stolika z otwartym rachunkiem ani z nadchodzącą rezerwacją.
- Gdy ktoś inny zapisze plan w tym samym czasie, edytor ostrzeże przed nadpisaniem.

### Menu, pracownicy, stanowiska

- **Menu**: dania z ceną, opisem, kategorią i zdjęciem (PNG, JPG, WEBP, GIF do 5 MB), wyszukiwarka i filtr po kategorii. Usunięcie dania nie zmienia rachunków, na których już jest.
- **Kategorie**: dodawanie, zmiana nazwy, usuwanie (dania trafiają wtedy do „Bez kategorii”).
- **Pracownicy**: imię, nazwisko, stanowisko, hasło. Hasło można zmienić przy edycji, a własnego konta nie da się usunąć.
- **Stanowiska**: 14 uprawnień pogrupowanych w karty (dostęp do paneli, menu, pracownicy, stanowiska, sala, ustawienia).
  - Przełączniki działają jak szkic: zmiany zapisują się dopiero po kliknięciu *Zapisz zmiany*. Do tego czasu można je cofać i ponawiać.
  - Wyjście z zakładki z niezapisanymi zmianami wymaga decyzji: zapisz albo odrzuć.
  - Po zapisie jest przycisk *Cofnij ostatni zapis*.
  - Zmiana uprawnień własnego stanowiska wymaga potwierdzenia, z listą tego, co się traci.
  - Nie można nadać uprawnienia, którego samemu się nie ma, ani odebrać sobie dostępu do konfiguracji.
  - Zalogowani pracownicy dostają nowe uprawnienia od razu (ich strona przeładowuje się sama).

### Wygląd i ustawienia

- **20 motywów** do wyboru z podglądem: Atelier, Grafit, Nordic, Bistro, Espresso, Porcelana, Laguna, Sakura, Terminal, Beton, Oliwka, Bordo, Łupek, Piaskowiec, Kontrast, Mono, Żar, Len, Miedź, Diner.
- Każdy motyw ma własne kolory, czcionki i kształty. Są jasne, ciemne i jeden o wysokim kontraście dla lepszej czytelności.
- Wybrany motyw zmienia się od razu na wszystkich urządzeniach w restauracji.
- **Nazwa i logo** restauracji widoczne w każdym panelu i na ekranie logowania. Bez logo wyświetla się monogram z nazwy.
- Układ działa na komputerze, tablecie i telefonie (na telefonie koszyk ma pływający przycisk).

### Tablet i ekran dotykowy

Całą aplikację da się obsłużyć palcem, bez myszy i klawiatury. Klawiatura ekranowa jest potrzebna tylko do wpisania hasła, nazw i danych gościa.

- Na ekranie dotykowym przyciski, pola i przełączniki są większe, a pola tekstowe mają 16 px, więc iPad nie powiększa strony przy wpisywaniu.
- Wszystko, co na komputerze pojawia się po najechaniu myszą (np. „Przenieś” przy pozycji rachunku, „Zmień zdjęcie”), na tablecie jest widoczne cały czas.
- Pola wyszukiwania mają przycisk ✕ do wyczyszczenia.
- Projektant sali: przesuwanie widoku dwoma palcami lub narzędziem *Przesuń widok*, przybliżanie gestem rozsunięcia palców, większy uchwyt zmiany rozmiaru, strzałki zamiast klawiszy, *Usuń*, *Obróć* i *Duplikuj* jako przyciski. Wskazówki w projektancie same podmieniają skróty klawiszowe na gesty.
- W koszyku *Dodaj uwagę* nie otwiera od razu klawiatury, tylko pokazuje gotowe uwagi do wybrania.
- Usuwanie pozycji z koszyka: przycisk z koszem przy ilości 1, *Wyczyść* dla całego koszyka.

---

## Jak to działa

**Odświeżanie na żywo.** Każda zmiana w bazie podbija licznik w tabeli `sync_state` dla swojego obszaru: zamówienia, menu, sala, pracownicy, ustawienia. Przeglądarka co ok. 1,5 s pyta `php/sync.php` o liczniki i pobiera tylko to, co się zmieniło. Gdy karta jest w tle, pyta rzadziej. Karty otwarte w tej samej przeglądarce budzą się nawzajem od razu. Rozwiązanie działa na zwykłym XAMPP, bez WebSocketów i dodatkowych serwerów.

**Budowa.** Strony PHP zwracają tylko szkielet i dane startowe. Resztę rysuje JavaScript, który rozmawia z endpointami w folderze `php/` (odpowiedzi w JSON). Wspólne narzędzia (zapytania, okna dialogowe, powiadomienia, synchronizacja, motywy) są w `core.js`, a plan sali w `floorplan.js`.

**Baza aktualizuje się sama.** Przy pierwszym żądaniu `php/db.php` sprawdza wersję schematu i dodaje brakujące tabele oraz kolumny. Stara baza z poprzedniej wersji nie wymaga ręcznej migracji.

**Cykl życia stolika i zamówienia:**

```
stolik:   wolny → czeka na zamówienie (zajęty ręcznie lub z rezerwacji) → zamówione → ostatni rachunek opłacony → wolny
pozycja:  nowe → w kuchni (kucharz wziął) → gotowe (powiadomienie) → wydane
rachunek: otwarty ⇄ do zapłaty → opłacony (historia)   |   anulowany (usunięty)
```

**Bezpieczeństwo.**
- Hasła przechowywane jako hash (`password_hash`).
- Wszystkie zapytania przez PDO z parametrami.
- Operacje zmieniające dane wymagają POST z nagłówkiem AJAX (ochrona przed CSRF).
- Uprawnienia sprawdzane po stronie serwera przy każdej operacji.
- Typ przesłanych obrazów sprawdzany po zawartości pliku, nazwy plików losowe.
- W folderze `uploads/` wyłączone wykonywanie skryptów.
- Pliki pomocnicze PHP, folder `installation/`, pliki `.lock`, `.sql`, `.log`, kopie zapasowe i pliki ukryte niedostępne z przeglądarki.
- Logowanie: po 5 błędnych hasłach w ciągu 10 minut konto z danego adresu jest blokowane na 10 minut. Stare hashe haseł są automatycznie odświeżane.
- Hierarchia stanowisk: nie można edytować ani usunąć osoby z wyższym stanowiskiem, nadać uprawnień, których samemu się nie ma, ani usunąć ostatniego administratora.
- Każdy formularz jest sprawdzany dwa razy: w przeglądarce (od razu, z podpowiedzią przy polu) i na serwerze (ceny do 2 miejsc po przecinku, numery stolików, nazwy bez znaczników HTML, hasła 4–72 znaki).
- Nagłówki bezpieczeństwa: Content-Security-Policy z nonce, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`. Błędy serwera są logowane, a użytkownik widzi tylko ogólny komunikat.
- Operacje, których nie da się łatwo odwrócić, wymagają potwierdzenia: usuwanie (dań, kategorii, pracowników, stanowisk, pięter, rezerwacji, rachunków), zwolnienie stolika, „nie przyszli”, wyczyszczenie koszyka, oznaczenie całego zamówienia jako gotowe, zmiana motywu, nazwy restauracji i domyślnego widoku sali, zapis planu, który usuwa stoliki, oraz zmniejszenie obszaru rysowania. Zamknięcie okna z wpisanymi danymi pyta, czy je odrzucić.

**Skróty klawiszowe**

| Gdzie | Skrót | Działanie |
|---|---|---|
| Projektant sali | `Ctrl+Z` / `Ctrl+Y` | cofnij / ponów |
| | `R` | obróć zaznaczony element |
| | `Ctrl+D` | duplikuj |
| | `Delete` | usuń |
| | strzałki / `Shift`+strzałki | przesuń o 25 cm / 1 m |
| | `Spacja` + przeciągnięcie | przesuwanie widoku |
| Stanowiska | `Ctrl+Z` / `Ctrl+Y` / `Ctrl+S` | cofnij / ponów / zapisz |
| Sala | `/` | szukaj w menu |
| Wszędzie | `Esc` | zamknij okno lub menu |

Na tablecie każdy skrót ma swój przycisk na ekranie.

---

## Instalacja

**Wymagania:** PHP 8.0+ z rozszerzeniami `pdo_mysql`, `mbstring`, `fileinfo`; MySQL 5.7+ lub MariaDB 10.3+; Apache (np. XAMPP). Czcionki i ikony ładują się z Google Fonts i cdnjs, więc potrzebny jest internet.

1. Skopiuj folder `Restaurant_System` do `htdocs`.
2. Jeśli Twoja baza ma inną nazwę, użytkownika albo hasło, ustaw je w `php/db.php` (`DB_CONFIG`).
3. Przygotuj bazę jednym z dwóch sposobów:
   - **Instalator:** otwórz `http://localhost/Restaurant_System/install.php` i kliknij *Zbuduj / napraw bazę*. Instalator utworzy bazę albo naprawi istniejącą (tabele, kolumny, kodowanie, niespójne dane, brak administratora) i pokaże raport.
   - **Ręcznie:** utwórz w phpMyAdmin bazę `Restaurant_System` (`utf8mb4_general_ci`) i zaimportuj `installation/restaurant_system.sql`.
4. Otwórz `http://localhost/Restaurant_System/client/index.php`.
5. Pierwsze logowanie: **Admin Admin**, hasło **admin**. Zmień hasło w *Konfiguracja → Pracownicy*.

### Blokada instalatora

Po udanej instalacji instalator **blokuje się sam**:

- tworzy plik `install.lock`, który zatrzymuje instalator, nawet jeśli ktoś przywróci jego nazwę,
- zmienia swoją nazwę na `install.php.lock`, więc serwer nie wykona go jako PHP (a `.htaccess` nie pozwala go pobrać).

Poza tym instalator działa tylko z tego samego komputera, na którym stoi serwer (`localhost`), a formularz jest chroniony tokenem. Jeśli instalacja zakończy się błędem, blokada się nie włącza, żeby można było poprawić problem i spróbować jeszcze raz.

Żeby uruchomić instalator ponownie (np. po awarii bazy): na serwerze usuń `install.lock` i zmień nazwę `install.php.lock` z powrotem na `install.php`.

Aktualizujesz z poprzedniej wersji? Podmień pliki i otwórz dowolną stronę systemu albo uruchom instalator. Dane zostają, brakujące elementy dodadzą się same.

---

## Struktura projektu

```
Restaurant_System/
├── client/
│   ├── index.php, index.js        logowanie
│   ├── waiter_panel/              panel sali
│   ├── chef_panel/                panel kuchni
│   ├── config_panel/              panel konfiguracji
│   ├── assets/
│   │   ├── css/                   base, themes (20 motywów), waiter, chef, config, planner, login
│   │   └── js/                    core, floorplan, planner-ui, waiter, reservations, chef, config
│   └── images/
├── php/                           endpointy JSON, sesja, uprawnienia, migracja bazy
├── uploads/                       logo i zdjęcia dań
├── installation/                  restaurant_system.sql
├── install.php                    instalator (po użyciu sam zmienia nazwę na install.php.lock)
└── README.md
```

---

## <img src="client/images/uk.png" height="20" style="vertical-align: middle;" /> English

Restaurant System is a browser-based restaurant app with three panels: **Floor** (waiters), **Kitchen** (chefs) and **Configuration** (managers). The interface is in Polish.

**Floor**
- Tables shown as a grid or as a drawn floor plan, colour-coded by status: free, **waiting for an order** (seated, nothing sent to the kitchen yet; pulses after 10 min), ordered (in kitchen / served), dish ready, waiting for payment, reserved.
- Clicking a table opens a small menu next to it: seat guests, free the table, reserve, add an order.
- Several bills per table, each with its own name. Items (or part of an item) can be moved between bills.
- Menu with categories, search and photos; notes for the kitchen per item, typed or picked from one-tap presets.
- Pickup list of ready dishes and bills waiting for payment; sound notification when a dish is ready.
- Payment history with filters.

**Tablets**
- Fully usable by touch: larger touch targets on coarse pointers, hover-only actions always visible, clear buttons in search fields, on-screen arrows / rotate / duplicate / delete buttons in the floor plan designer, two-finger pan and pinch zoom.

**Reservations**
- Guest name, phone, party size and time.
- Timeline of all tables for a chosen day.
- Free-table finder: suggests a larger table when no exact fit exists, and nearby times when everything is booked.
- Double bookings are blocked.
- Orders are accepted only when the table is occupied or 15 minutes before a reservation; early guests can be seated sooner.

**Kitchen**
- Order tickets with waiting time (yellow after 10 min, red after 20 min).
- Claim / ready / whole order ready, plus a list of dishes waiting for pickup.
- New-order sound and kitchen history.

**Configuration**
- 3-step floor plan designer: building shape drawn on a 50 cm grid or picked from presets, rooms and fixtures, tables. Supports drag & drop, resize, rotation, undo and multiple floors.
- Menu and categories.
- Employees and positions with 14 permissions. Permission changes are drafted and saved explicitly, with undo and a warning when you change your own access.
- 20 themes, restaurant name and logo.

**How it works**
- Every change bumps a counter in `sync_state`; browsers poll `php/sync.php` every ~1.5 s and fetch only what changed. No WebSockets needed, so it runs on plain XAMPP.
- The database schema upgrades itself on first request.
- Passwords are hashed and all queries use PDO with parameters.
- State-changing requests require POST with an AJAX header (CSRF protection), and permissions are checked server-side.
- Inputs are validated in the browser and again on the server (e.g. phone numbers must have exactly 9 digits). Login attempts are rate-limited, a CSP with nonces is sent, and destructive actions ask for confirmation.

**Installation**
1. Copy the folder to `htdocs`.
2. Either run `install.php` (it locks itself afterwards: creates `install.lock` and renames itself to `install.php.lock`; it only runs from localhost) or import `installation/restaurant_system.sql` into a database named `Restaurant_System`.
3. Open `http://localhost/Restaurant_System/client/index.php` and log in as **Admin Admin** / **admin**.

---

## Licencja / License

<img src="client/images/FriteuszDEV_logo.png" height="20" style="vertical-align: middle;" /> Projekt do portfolio. / Portfolio project.
