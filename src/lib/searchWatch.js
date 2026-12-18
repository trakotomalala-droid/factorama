// Quand on tape dans une barre de recherche, Brio lévite avec une loupe à l'écran, jusqu'à la fin de la recherche.
// On prévient par deux événements simples (factorama:recherche-on / -off), que Brio du bureau écoute aussi.
let on = false;
const isSearch = (el) => el?.tagName === 'INPUT' && /^rechercher/i.test(el.getAttribute('aria-label') || '');
const set = (v) => { if (v === on) return; on = v; window.dispatchEvent(new Event(v ? 'factorama:recherche-on' : 'factorama:recherche-off')); };
let timer;
export function watchSearch() {
  document.addEventListener('input', (e) => {
    if (!isSearch(e.target)) return;
    set(!!e.target.value.trim());
    clearTimeout(timer); timer = setTimeout(() => set(false), 12000); // une recherche abandonnée
  }, true);
  document.addEventListener('focusout', (e) => { if (isSearch(e.target)) set(false); }, true);
  document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === 'Escape') && isSearch(e.target)) setTimeout(() => set(false), e.key === 'Enter' ? 600 : 0); }, true);
}
export const searching = () => on;
