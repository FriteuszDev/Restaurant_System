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
  - [Języki](#języki)
  - [Waluta](#waluta)
  - [Statystyki](#statystyki)
- [Jak to działa](#jak-to-działa)
- [Instalacja](#instalacja)
- [Struktura projektu](#struktura-projektu)

---

## Panele

| Panel | Dla kogo | Najważniejsze |
|---|---|---|
| **Sala** | kelner | stoliki (siatka albo plan sali), rachunki, zamówienia, wydawka, rezerwacje, historia płatności |
| **Kuchnia** | kucharz | kolejka zamówień z czasem oczekiwania, „biorę” / „gotowe”, dania czekające na kelnera, historia |
| **Konfiguracja** | kierownik | menu, kategorie, projektant sali, pracownicy, stanowiska i uprawnienia, motywy, nazwa i logo, statystyki |

Po zalogowaniu każdy trafia do panelu, do którego ma dostęp. Kto ma dostęp do konfiguracji (np. pierwsze konto administratora), zaczyna od **Konfiguracji**, a nie od sali czy kuchni. Osoba z kilkoma uprawnieniami przełącza panele w górnym pasku.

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
  | różowy w ukośne paski | **do posprzątania**: goście zapłacili i wyszli, stolika nie można zająć, dopóki ktoś go nie posprząta |
  | kolor akcentu, przerywana ramka | rezerwacja w ciągu 2 godzin (pulsuje 15 min przed) |

- Na stoliku widać czas od zajęcia, sumę rachunków, liczbę rachunków i najbliższą rezerwację. Na planie sali stolik bez zamówienia pokazuje, ile już czeka (np. „czeka 7 min”), więc od razu widać, do kogo trzeba podejść.
- Kliknięcie stolika otwiera **małe menu obok niego**:
  - wolny: *Zajmij stolik*, *Zarezerwuj*,
  - zajęty: *Dodaj zamówienie* / *Rachunki*, *Zwolnij stolik*,
  - do posprzątania: *Posprzątane* (stolik wraca do wolnych), *Zarezerwuj*,
  - z rezerwacją: dane gościa, *Goście przyszli — usadź* lub *Przyszli wcześniej — usadź*.
- Panel **Wydawka** po prawej: gotowe dania pogrupowane po stolikach (wydaje się je jednym kliknięciem), rachunki do zapłaty i podsumowanie sali (zajęte stoliki, stoliki czekające na zamówienie, stoliki do posprzątania, otwarte rachunki, pozycje w kuchni).

### Rachunki i zamówienia

- **Kilka rachunków na jednym stoliku**, każdy z własną nazwą (np. „Pan przy oknie”, „Firma ABC”) i osobną płatnością.
- **Przenoszenie pozycji** między rachunkami, także części (np. 1 z 3 piw albo na nowy rachunek).
- Menu podzielone na kategorie, z wyszukiwarką i zdjęciami dań. Kliknięcie dania dodaje je do koszyka.
- W koszyku: ilość, **uwaga dla kuchni** przy każdej pozycji, suma. Wysłanie zamówienia otwiera rachunek automatycznie.
- Uwagę zawsze wpisuje się samemu, bez podpowiedzi. Przycisk ✕ czyści całą uwagę.
- Na rachunku widać status każdej pozycji: *Nowe*, *W kuchni* (z imieniem kucharza), *Gotowe*, *Wydane*.
- *Podsumuj* zamyka rachunek do zapłaty, *Domów* otwiera go z powrotem, *Zapłacono* zamyka go na stałe, *Anuluj* usuwa bez płatności.
- Po opłaceniu ostatniego rachunku stolik zmienia się w **Do posprzątania**. Dopóki ktoś nie kliknie *Posprzątane*, nie da się na nim usadzić gości, otworzyć rachunku ani przyjąć zamówienia (także z rezerwacji). Blokadę sprawdza serwer, więc obowiązuje na wszystkich urządzeniach.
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
- **Stanowiska**: 16 uprawnień pogrupowanych w karty (dostęp do paneli, menu, pracownicy, stanowiska, sala, ustawienia, statystyki).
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

Całą aplikację da się obsłużyć palcem, bez myszy i klawiatury. Klawiatura ekranowa jest potrzebna tylko do wpisania hasła, nazw, danych gościa i uwag do zamówienia.

- Na ekranie dotykowym przyciski, pola i przełączniki są większe, a pola tekstowe mają 16 px, więc iPad nie powiększa strony przy wpisywaniu.
- Wszystko, co na komputerze pojawia się po najechaniu myszą (np. „Przenieś” przy pozycji rachunku, „Zmień zdjęcie”), na tablecie jest widoczne cały czas.
- Pola wyszukiwania mają przycisk ✕ do wyczyszczenia.
- Projektant sali: przesuwanie widoku dwoma palcami lub narzędziem *Przesuń widok*, przybliżanie gestem rozsunięcia palców, większy uchwyt zmiany rozmiaru, strzałki zamiast klawiszy, *Usuń*, *Obróć* i *Duplikuj* jako przyciski. Wskazówki w projektancie same podmieniają skróty klawiszowe na gesty.
- W koszyku *Dodaj uwagę* od razu otwiera klawiaturę ekranową. Uwagę wpisuje się samemu, bez podpowiedzi.
- Usuwanie pozycji z koszyka: przycisk z koszem przy ilości 1, *Wyczyść* dla całego koszyka.

### Języki

System jest przetłumaczony na **21 języków**: polski oraz 20 najpopularniejszych języków świata.

| | | | |
|---|---|---|---|
| Polski | English | 中文（简体） | हिन्दी |
| Español | العربية | Français | বাংলা |
| Português | Русский | اردو | Bahasa Indonesia |
| Deutsch | 日本語 | Kiswahili | मराठी |
| తెలుగు | Türkçe | தமிழ் | Tiếng Việt |
| 한국어 | | | |

- **Język restauracji** ustawia się w *Konfiguracja → Ustawienia → Język*. Obowiązuje wszystkich, którzy nie wybrali własnego, także ekran logowania. Otwarte strony przełączają się same po kilku sekundach.
- **Własny język** każdy pracownik wybiera, klikając swoje imię w górnym pasku (obok widać skrót języka, np. `EN`). Kierownik może go też ustawić w *Konfiguracja → Pracownicy*. Wybór jest zapisany przy koncie, więc działa na każdym urządzeniu.
- Kelner z niewysłanym koszykiem nie straci zamówienia: strona przełączy język dopiero, gdy koszyk będzie pusty.
- Tłumaczone jest wszystko, co pisze aplikacja: przyciski, okna, podpowiedzi, komunikaty błędów z serwera, opisy motywów. Dane wpisane przez Was (nazwy dań, kategorie, piętra, stanowiska, nazwa restauracji) zostają tak, jak je wpisano.
- Godziny, daty i kwoty są formatowane zgodnie z językiem. Cyfry są zawsze arabskie (0–9). Waluta jest opisana niżej.
- Arabski i urdu wyświetlają się od prawej do lewej. Plan sali, numery telefonów i strzałki do przesuwania zostają w układzie od lewej.
- Tłumaczenia przygotowano starannie, ale nie sprawdzał ich native speaker. W razie potrzeby można je poprawić w pliku języka.

**Pliki języków** leżą w folderze `lang/`:

```
lang/
├── languages.json     lista języków widocznych w aplikacji
├── pl.json            polski: wzorzec, każdy tekst przetłumaczony sam na siebie
├── en.json            "Polski tekst": "tłumaczenie"
└── …                  pozostałe języki
```

Każdy plik ma nagłówek (`code`, `name`, `native`, `dir`, `locale`) i słownik `strings`. Kluczem jest polski tekst, a `{0}`, `{1}` to miejsca na liczby i nazwy. Formy liczby mnogiej zapisuje się jako `forma1|forma2|forma3`. Jeśli w pliku brakuje jakiegoś tekstu, wyświetla się wersja polska.

Żeby **poprawić tłumaczenie**, wystarczy zmienić wartość w pliku `lang/<kod>.json` i odświeżyć stronę. Żeby **dodać nowy język**, skopiuj `pl.json` jako np. `it.json`, zmień nagłówek, przetłumacz wartości i dopisz język do `languages.json`.

### Waluta

Waluta ustawia się w *Konfiguracja → Ustawienia → Waluta* i obowiązuje w całym systemie: na kartach dań, w koszyku, na rachunkach, w historii, w statystykach i w eksporcie CSV.

- **Automatycznie** (domyślnie): waluta kraju, z którego jest język restauracji. Polski → złoty (PLN), English → dolar amerykański (USD), Español, Deutsch, Français → euro (EUR), 日本語 → jen (JPY), Português → real (BRL), العربية → funt egipski (EGP) itd. Zmiana języka restauracji od razu zmienia walutę.
- **Dowolna z listy**: wszystkie obowiązujące waluty świata (ISO 4217, ok. 160). Nazwy i symbole pokazują się w języku pracownika.
- Waluta jest jedna dla całej restauracji. Pracownik z własnym językiem widzi te same kwoty w tej samej walucie, tylko zapisane po swojemu (np. `12,50 zł` albo `zł 12.50`).
- Zmiana waluty **nie przelicza cen**: zmienia tylko oznaczenie. Po zmianie waluty trzeba samemu poprawić ceny w menu.
- Liczba miejsc po przecinku zależy od waluty (jen i won bez groszy, dinar kuwejcki z trzema).
- Ceny mogą mieć do 9 999 999,99, więc działają też waluty z dużymi nominałami (dong, rupia, won). Przedziały na wykresie wartości rachunków dopasowują się do średniego rachunku.
- Zmianę może zapisać tylko stanowisko z uprawnieniem *Ustawienia i wygląd*. Otwarte strony przełączają się same.

### Statystyki

Zakładka *Konfiguracja → Statystyki*. Liczy wszystko z opłaconych rachunków i odświeża się na żywo, gdy kelnerzy przyjmują płatności.

**Okres:** *Dziś*, *7 dni*, *30 dni*, *Ten miesiąc*, *Poprzedni miesiąc*, *Ten rok*, *Wszystko* albo dowolne daty od–do. Każda liczba jest porównana z poprzednim okresem tej samej długości (np. ostatnie 30 dni z 30 dniami wcześniej), a strzałka pokazuje wzrost lub spadek w procentach.

| Zakładka | Co pokazuje |
|---|---|
| **Przegląd** | przychód, liczba płatności (opłaconych rachunków), średni i najwyższy rachunek, sprzedane pozycje, średni czas wizyty i średni czas kuchni; wykres przychodu dzień po dniu (przy okresie dłuższym niż 3 miesiące: miesiąc po miesiącu) z zaznaczonym najlepszym dniem; wykres kołowy sprzedaży wg kategorii; rozkład wartości rachunków; top 5 dań i top 5 kelnerów |
| **Personel** | wyróżnienia (najwyższy przychód, najwięcej przyjętych płatności, najwięcej przygotowanych dań, najszybsza kuchnia); ranking kelnerów (przychód, rachunki, płatności, pozycje) z wykresem udziału; ranking kucharzy z liczbą dań i średnim czasem od zamówienia do wydania; tabele do sortowania |
| **Menu** | ranking dań wg ilości albo przychodu, kategorie na dwóch wykresach kołowych (przychód i sztuki), pełna tabela sprzedanych dań z udziałem w przychodzie |
| **Sala i godziny** | wykres godzin, o których przychodzą goście, przychód wg dni tygodnia, mapa ruchu (dzień tygodnia × godzina), ranking i tabela stolików |
| **Historia** | lista opłaconych rachunków z wyszukiwarką (numer rachunku, stolik, piętro, kelner, kucharz, danie), szczegóły każdego rachunku (pozycje, uwagi, kucharz, godziny), usuwanie pojedynczego rachunku albo całego wybranego okresu |

- Wykresy mają kolory aktualnego motywu i po najechaniu (albo dotknięciu) pokazują dokładne wartości. Tabele sortuje się kliknięciem w nagłówek kolumny.
- **Eksport CSV** pobiera historię wybranego okresu (każda pozycja w osobnym wierszu) do Excela albo Arkuszy Google.
- Kelner to osoba, która otworzyła rachunek; *przyjęte płatności* to rachunki, które dana osoba oznaczyła jako zapłacone. Kucharz to osoba, która wzięła danie albo oznaczyła je jako gotowe.
- Dwa nowe uprawnienia stanowisk: **Podgląd statystyk** i **Usuwanie historii** (usuwanie wymaga podglądu). Po aktualizacji dostają je stanowiska, które mają *Ustawienia i wygląd*. Pozostali nie widzą zakładki, a serwer odrzuca ich zapytania.
- Usunięcie rachunku z historii wymaga potwierdzenia i usuwa też jego wpisy w historii kuchni. Przy usuwaniu całego okresu serwer sprawdza, czy w międzyczasie nie doszły nowe rachunki. Usuwać można tylko opłacone rachunki, otwartych nie.
- Historia nie znika, gdy usuniesz stolik, piętro, pracownika albo danie: przy płatności zapisywany jest numer stolika, piętro i nazwiska, a przy zamówieniu kategoria dania.

---

## Jak to działa

**Tłumaczenia.** Polski tekst w kodzie jest jednocześnie kluczem (`_t('Zajmij stolik')` w JS, `t('...')` w PHP). Serwer wybiera język (własny pracownika albo restauracji) i wstawia słownik do strony. Komunikaty zwracane przez endpointy są tłumaczone automatycznie w `json_out()`.

**Odświeżanie na żywo.** Każda zmiana w bazie podbija licznik w tabeli `sync_state` dla swojego obszaru: zamówienia, menu, sala, pracownicy, ustawienia. Przeglądarka co ok. 1,5 s pyta `php/sync.php` o liczniki i pobiera tylko to, co się zmieniło. Gdy karta jest w tle, pyta rzadziej. Karty otwarte w tej samej przeglądarce budzą się nawzajem od razu. Rozwiązanie działa na zwykłym XAMPP, bez WebSocketów i dodatkowych serwerów.

**Budowa.** Strony PHP zwracają tylko szkielet i dane startowe. Resztę rysuje JavaScript, który rozmawia z endpointami w folderze `php/` (odpowiedzi w JSON). Wspólne narzędzia (zapytania, okna dialogowe, powiadomienia, synchronizacja, motywy) są w `core.js`, a plan sali w `floorplan.js`.

**Baza aktualizuje się sama.** Przy pierwszym żądaniu `php/db.php` sprawdza wersję schematu i dodaje brakujące tabele oraz kolumny. Stara baza z poprzedniej wersji nie wymaga ręcznej migracji.

**Cykl życia stolika i zamówienia:**

```
stolik:   wolny → czeka na zamówienie (zajęty ręcznie lub z rezerwacji) → zamówione → ostatni rachunek opłacony → do posprzątania → wolny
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
- Statystyki widzi tylko stanowisko z uprawnieniem *Podgląd statystyk*, a usuwać historię może tylko *Usuwanie historii*. Eksport CSV zabezpiecza komórki zaczynające się od `=`, `+`, `-`, `@` przed uruchomieniem jako formuła w Excelu.
- Operacje, których nie da się łatwo odwrócić, wymagają potwierdzenia: usuwanie (dań, kategorii, pracowników, stanowisk, pięter, rezerwacji, rachunków, historii płatności), zwolnienie stolika, „nie przyszli”, wyczyszczenie koszyka, oznaczenie całego zamówienia jako gotowe, zmiana motywu, nazwy restauracji i domyślnego widoku sali, zapis planu, który usuwa stoliki, oraz zmniejszenie obszaru rysowania. Zamknięcie okna z wpisanymi danymi pyta, czy je odrzucić.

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
   - **Instalator:** otwórz `http://localhost/Restaurant_System/install.php`, wybierz język restauracji (kafelki z flagami, waluta ustawi się sama według kraju języka) i kliknij *Zbuduj / napraw bazę*. Instalator utworzy bazę albo naprawi istniejącą (tabele, kolumny, kodowanie, niespójne dane, brak administratora), zapisze wybrany język jako domyślny z walutą „automatycznie” i pokaże raport. Po wybraniu języka cały instalator (ekran budowy, raport, komunikaty) mówi już w tym języku, a domyślna nazwa restauracji „Moja restauracja” ustawia się w wybranym języku (np. *My restaurant*, *Mein Restaurant*). Własnej, wcześniej zmienionej nazwy instalator nie rusza. Strona blokady pokazuje się w języku przeglądarki.
   - **Ręcznie:** utwórz w phpMyAdmin bazę `Restaurant_System` (`utf8mb4_general_ci`) i zaimportuj `installation/restaurant_system.sql`.
4. Otwórz `http://localhost/Restaurant_System/client/index.php`.
5. Pierwsze logowanie: **Admin Admin**, hasło **admin**. System od razu przenosi do *Konfiguracja → Pracownicy* i otwiera okno zmiany hasła z podświetlonym polem nowego hasła. Okna nie da się zamknąć, a serwer blokuje wszystkie inne akcje, dopóki hasło nie zostanie zmienione (nie może zostać „admin” ani poprzednie hasło). To samo dotyczy konta utworzonego przez instalator.

### Blokada instalatora

Po udanej instalacji instalator **blokuje się sam**:

- tworzy plik `install.lock`, który zatrzymuje instalator, nawet jeśli ktoś przywróci jego nazwę,
- zmienia swoją nazwę na `install.php.lock`, więc serwer nie wykona go jako PHP (a `.htaccess` nie pozwala go pobrać).

Poza tym instalator działa tylko z tego samego komputera, na którym stoi serwer (`localhost`), a formularz jest chroniony jednorazowym tokenem: instalacja rusza tylko po kliknięciu przycisku, a odświeżenie strony z wynikiem, „Wstecz” albo stara karta przeglądarki wracają do wyboru języka. Kod języka jest sprawdzany z listą `lang/languages.json`. Jeśli instalacja zakończy się błędem, blokada się nie włącza, żeby można było poprawić problem i spróbować jeszcze raz.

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
│   │   ├── css/                   base, themes (20 motywów), waiter, chef, config, planner, login, stats, install (instalator)
│   │   └── js/                    i18n, core, floorplan, planner-ui, waiter, reservations, chef, config, stats (wykresy SVG)
│   └── images/                    logo, click4code.png, flags/ (flagi języków w instalatorze, flag-icons MIT)
├── lang/                          tłumaczenia: languages.json + 21 plików <kod>.json
├── php/                           endpointy JSON, sesja, uprawnienia, tłumaczenia (i18n.php), waluta (currency.php), statystyki (get_stats, eksport CSV), migracja bazy
├── uploads/                       logo i zdjęcia dań
├── installation/                  restaurant_system.sql
├── install.php                    instalator (po użyciu sam zmienia nazwę na install.php.lock)
└── README.md
```

---

## <img src="client/images/uk.png" height="20" style="vertical-align: middle;" /> English

Restaurant System is a browser-based restaurant app with three panels: **Floor** (waiters), **Kitchen** (chefs) and **Configuration** (managers). The interface is available in 21 languages (Polish plus the 20 most widely spoken languages).

**Floor**
- Tables shown as a grid or as a drawn floor plan, colour-coded by status: free, **waiting for an order** (seated, nothing sent to the kitchen yet; pulses after 10 min), ordered (in kitchen / served), dish ready, waiting for payment, **needs cleaning**, reserved.
- After the last bill is paid the table is marked **needs cleaning**. Nobody can be seated there (and no bill or order can be opened, even from a reservation) until someone taps *Cleaned*. The server enforces this.
- Clicking a table opens a small menu next to it: seat guests, free the table, reserve, add an order.
- Several bills per table, each with its own name. Items (or part of an item) can be moved between bills.
- Menu with categories, search and photos; notes for the kitchen per item (always typed by hand, no suggestions).
- Pickup list of ready dishes and bills waiting for payment; sound notification when a dish is ready.
- Payment history with filters.

**Tablets**
- Fully usable by touch: larger touch targets on coarse pointers, hover-only actions always visible, clear buttons in search fields, on-screen arrows / rotate / duplicate / delete buttons in the floor plan designer, two-finger pan and pinch zoom.

**Currency**
- Configuration → Settings → Currency. *Automatic* (default) uses the currency of the country of the restaurant language (Polish → PLN, English → USD, Spanish/German/French → EUR, Japanese → JPY…); any current ISO 4217 currency can also be picked from the list. One currency for the whole restaurant.
- Changing the currency only changes the label, prices are not converted. Decimal places follow the currency; prices up to 9 999 999.99.

**Languages**
- Polish, English, Chinese, Hindi, Spanish, Arabic, French, Bengali, Portuguese, Russian, Urdu, Indonesian, German, Japanese, Swahili, Marathi, Telugu, Turkish, Tamil, Vietnamese and Korean.
- The restaurant default is set in Configuration → Settings; every employee can pick their own language by clicking their name in the top bar (stored per account). Pages switch live.
- Translations live in `lang/<code>.json` (key = Polish source text, `{0}` placeholders, plural forms separated by `|`). Copy `pl.json` to add a new language. Arabic and Urdu are rendered right-to-left.
- The translations were not reviewed by native speakers.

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
- Employees and positions with 16 permissions. Permission changes are drafted and saved explicitly, with undo and a warning when you change your own access.
- 20 themes, restaurant name and logo.

**Statistics** (Configuration → Statistics, requires the *View statistics* permission)
- Period presets (today, 7/30 days, this/last month, this year, all) or a custom date range, each compared with the previous period of the same length.
- Overview: revenue, paid bills, average/highest bill, items sold, average visit and kitchen time, revenue line chart, sales by category (donut), bill value distribution, top dishes and waiters.
- Staff: waiter and cook rankings, shares and sortable tables. Menu: dish ranking and category charts. Room and hours: arrivals by hour, weekdays, a weekday × hour heat map and tables.
- History: searchable list of paid bills with details; single bills or a whole period can be deleted (*Delete history* permission). CSV export for Excel / Google Sheets.
- Charts are drawn with plain SVG (no external libraries, CSP-friendly) and follow the active theme. Table numbers, floor and staff names are stored with each paid bill, so history survives deleting a table, floor, employee or dish.

**How it works**
- Every change bumps a counter in `sync_state`; browsers poll `php/sync.php` every ~1.5 s and fetch only what changed. No WebSockets needed, so it runs on plain XAMPP.
- The database schema upgrades itself on first request.
- Passwords are hashed and all queries use PDO with parameters.
- State-changing requests require POST with an AJAX header (CSRF protection), and permissions are checked server-side.
- Inputs are validated in the browser and again on the server (e.g. phone numbers must have exactly 9 digits). Login attempts are rate-limited, a CSP with nonces is sent, and destructive actions ask for confirmation.

**Installation**
1. Copy the folder to `htdocs`.
2. Either run `install.php` (pick the restaurant language from the flag tiles; from then on the installer speaks that language, the currency follows automatically and the default restaurant name “My restaurant” is set in that language; it locks itself afterwards: creates `install.lock` and renames itself to `install.php.lock`; it only runs from localhost) or import `installation/restaurant_system.sql` into a database named `Restaurant_System`.
3. Open `http://localhost/Restaurant_System/client/index.php` and log in as **Admin Admin** / **admin**. On first login the system opens Configuration → Staff with a password dialog that cannot be closed; everything else is blocked server-side until a new password is set.

---

## Autor / Credits

Stworzone przez **Click4Code**, kontakt: [click4code.pl@gmail.com](mailto:click4code.pl@gmail.com). Informacja z logo jest dyskretnie na dole menu w *Konfiguracji* (na telefonie na końcu *Ustawień*) i na dole instalatora, więc nie przeszkadza w pracy.

Created by **Click4Code**, contact: [click4code.pl@gmail.com](mailto:click4code.pl@gmail.com).

## Licencja / License

<img src="client/images/FriteuszDEV_logo.png" height="20" style="vertical-align: middle;" /> Projekt do portfolio. Copyright © 2026 FriteuszDEV. Wszelkie prawa zastrzeżone. / Portfolio project. Copyright © 2026 FriteuszDEV. All rights reserved.

Kod można przeglądać i uruchomić lokalnie wyłącznie w celu oceny umiejętności autora. Kopiowanie, modyfikowanie, udostępnianie do pobrania, sprzedaż, użycie komercyjne oraz przedstawianie projektu jako własnego są zabronione bez zgody autora wyrażonej na piśmie lub e-mailem. Pełna treść licencji znajduje się w pliku [LICENSE.md](LICENSE.md). Kontakt w sprawie zgody: friteuszdev@gmail.com.

The code may be viewed and run locally solely to evaluate the author's skills. Copying, modifying, making available for download, selling, commercial use and presenting the project as one's own are prohibited without the author's permission given in writing or by e-mail. The full license text is in [LICENSE.md](LICENSE.md). To request permission, contact friteuszdev@gmail.com.
