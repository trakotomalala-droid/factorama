/*
 * « Un petit coup d'échecs ? » : Brio propose un mat en un coup. On clique la pièce, puis la case.
 * Les positions ont été vérifiées avec un moteur d'échecs : chaque solution donne bien échec et mat.
 */
import { useMemo, useState } from 'react';

export const PUZZLES = [
  { fen: '6k1/5ppp/8/8/8/8/8/R5K1', nom: 'Le couloir du fond', sol: ['a1a8'] },
  { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR', nom: 'Le coup du berger', sol: ['f3f7'] },
  { fen: '7k/6pp/8/8/8/8/1Q6/6K1', nom: 'La grande diagonale', sol: ['b2b8'] },
  { fen: 'k7/8/1K6/8/8/8/8/7R', nom: 'Le roi coincé', sol: ['h1h8'] },
  { fen: '6rk/6pp/8/6N1/8/8/8/6K1', nom: 'Le mat à l’étouffée', sol: ['g5f7'] },
  { fen: 'rnbqkbnr/ppppp2p/5p2/6p1/4P3/8/PPPP1PPP/RNBQKBNR', nom: 'Le mat du lendemain de fête', sol: ['d1h5'] },
  { fen: '6k1/5p1p/5PpQ/8/8/8/6PP/6K1', nom: 'Le baiser de la dame', sol: ['h6g7'] },
  { fen: '3rk3/8/4K3/8/8/8/8/7R', nom: 'L’opposition', sol: ['h1h8'] },
];
const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const FILES = 'abcdefgh';

function parse(fen) {
  const rows = fen.split(' ')[0].split('/');
  const board = {};
  rows.forEach((row, r) => {
    let c = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) c += Number(ch);
      else { board[`${FILES[c]}${8 - r}`] = { t: ch.toLowerCase(), white: ch === ch.toUpperCase() }; c += 1; }
    }
  });
  return board;
}
export const randomPuzzle = (not) => { const l = PUZZLES.filter((p) => p !== not); return l[Math.floor(Math.random() * l.length)]; };

/** Le plateau. onWin : mat trouvé ; onMiss : mauvais coup ; onClose : fermer. */
export default function BrioChess({ puzzle, onWin, onMiss, onClose }) {
  const start = useMemo(() => parse(puzzle.fen), [puzzle]);
  const [board, setBoard] = useState(start);
  const [sel, setSel] = useState(null);
  const [state, setState] = useState('play'); // play | win | miss | show
  const sq = (f, r) => `${FILES[f]}${r}`;
  const click = (s) => {
    if (state === 'win' || state === 'show') return;
    const p = board[s];
    if (p?.white) { setSel(s); setState('play'); return; }
    if (!sel) return;
    const move = `${sel}${s}`;
    if (puzzle.sol.includes(move)) {
      const nb = { ...board, [s]: board[sel] }; delete nb[sel]; setBoard(nb); setSel(null); setState('win'); onWin?.();
    } else { setSel(null); setState('miss'); onMiss?.(); }
  };
  const show = () => { const m = puzzle.sol[0]; const a = m.slice(0, 2); const b = m.slice(2, 4); const nb = { ...start, [b]: start[a] }; delete nb[a]; setBoard(nb); setState('show'); };
  const last = state === 'win' || state === 'show' ? puzzle.sol[0] : '';
  return (
    <div className="bchess">
      <b className="bchess-t">{state === 'win' ? 'Échec et mat ! Bravo 🏆' : state === 'show' ? 'La solution : la voilà !' : state === 'miss' ? 'Pas tout à fait… réessaie !' : `Mat en 1 coup · ${puzzle.nom}`}</b>
      <span className="bchess-sub">{state === 'play' || state === 'miss' ? 'Les blancs jouent : clique une pièce blanche, puis sa case.' : ' '}</span>
      <div className="bchess-board" role="grid" aria-label="Échiquier">
        {[8, 7, 6, 5, 4, 3, 2, 1].map((r) => [0, 1, 2, 3, 4, 5, 6, 7].map((f) => {
          const s = sq(f, r); const p = board[s];
          const dark = (f + r) % 2 === 0;
          return (
            <button key={s} type="button" role="gridcell" aria-label={s} onClick={() => click(s)}
              className={`bchess-sq ${dark ? 'dark' : ''} ${sel === s ? 'sel' : ''} ${last && (last.slice(0, 2) === s || last.slice(2, 4) === s) ? 'last' : ''}`}>
              {p && <span className={`bchess-p ${p.white ? 'w' : 'b'}`}>{GLYPH[p.t]}</span>}
            </button>
          );
        }))}
      </div>
      <span className="bchess-actions">
        {state !== 'win' && state !== 'show' && <button type="button" className="cp-btn" onClick={show}>Voir la solution</button>}
        <button type="button" className="cp-btn" onClick={() => onClose?.()}>{state === 'win' || state === 'show' ? 'Fermer' : 'Pas maintenant'}</button>
      </span>
    </div>
  );
}
