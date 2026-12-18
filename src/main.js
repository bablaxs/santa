// Świąteczny Skok – punkt wejścia.
import { Game } from './game/game.js';

const game = new Game();
game.boot().catch((e) => {
  console.error(e);
  const l = document.getElementById('loading');
  if (l) l.innerHTML = '<p style="color:#ff9aa5">Nie udało się uruchomić gry: ' + (e && e.message ? e.message : e) + '<br>Sprawdź, czy przeglądarka obsługuje WebGL2.</p>';
});
