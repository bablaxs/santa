# Świąteczny Skok

Przeglądarkowa gra 3D (Three.js) o nieuczciwym Mikołaju, który kradnie prezenty, ucieka przed policją, siedzi w więzieniu i tyje w barze McSanta.

## Uruchomienie
- **Najprościej:** otwórz `index.html` w Chrome, Edge lub Firefox. Gra jest już zbudowana w `dist/game.js` i działa także z pliku.
- **Przez serwer lokalny:** w katalogu gry uruchom `python3 -m http.server 8000`, a potem otwórz http://localhost:8000
- **Przebudowa ze źródeł:** `npm install`, a następnie `npx esbuild src/main.js --bundle --format=iife --outfile=dist/game.js`

## Sterowanie
**Sanie**
- WASD – lot
- mysz – kamera
- Spacja / Ctrl – w górę / w dół
- Shift – dopalacz
- E – lądowanie

**Pieszo**
- WASD – ruch
- Ctrl – skradanie
- Shift – bieg
- Spacja – skok
- E – interakcja (przytrzymaj, żeby ukraść)
- F – chowanie się
- Q – rzut odwracający uwagę
- R – gwizdnięcie na sanie
- Tab – worek

**W więzieniu**
- T – kradzież kieszonkowa

**Ogólne**
- Esc – pauza
- M – mapa
- F11 – pełny ekran

Ustawienia jakości (niska–ultra) znajdziesz w menu. Gra zapisuje się automatycznie (localStorage), a grę wznawia przycisk „Kontynuuj”.
