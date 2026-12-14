import { useEffect, useState } from 'react';
import { boardPage } from '../discovery/missions.js';
export function BoardPager({
  page,
  onPage,
  total,
  label,
  noun
}) {
  if (page.pages <= 1) return null;
  return <nav className="board-pager" aria-label={label}>
      <button type="button" onClick={() => onPage(page.current - 1)} disabled={page.current === 0}>Anterior</button>
      <span>{noun} {page.start + 1}–{page.start + page.items.length} de {total} · página {page.current + 1} de {page.pages}</span>
      <button type="button" onClick={() => onPage(page.current + 1)} disabled={page.current >= page.pages - 1}>Siguiente</button>
    </nav>;
}
export default function GuildBoard({
  title,
  items,
  resetKey,
  renderItem,
  carved = true,
  noun = 'Encargos'
}) {
  const [pageIndex, setPageIndex] = useState(0);
  useEffect(() => {
    setPageIndex(0);
  }, [resetKey]);
  const page = boardPage(items, pageIndex);
  const id = `board-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  return <section className={`mission-board${carved ? '' : ' mission-board--plain'}`} aria-labelledby={id}>
      <div className="mission-board__head" aria-hidden="true"><span /><span /><span /></div>
      <div className="mission-board__body">
        <h2 id={id} className={carved ? 'mission-board__title visually-hidden' : 'mission-board__title'}>{title}</h2>
        <BoardPager page={page} onPage={setPageIndex} total={items.length} noun={noun} label={`Páginas de ${title.toLowerCase()} (arriba)`} />
        <div className="mission-grid">{page.items.map((item, i) => renderItem(item, page.start + i))}</div>
        <BoardPager page={page} onPage={setPageIndex} total={items.length} noun={noun} label={`Páginas de ${title.toLowerCase()} (abajo)`} />
      </div>
      <div className="mission-board__foot" aria-hidden="true"><span /><span /><span /></div>
    </section>;
}
