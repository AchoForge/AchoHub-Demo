/**
 * Demo version of the Alina Clover button: same markup, classes and Gremio picture as AchoHub, but it opens the
 * «Simulate Alina activity» panel instead of ChatGPT. Nothing leaves the browser.
 */
import { useSyncExternalStore } from 'react';
import { useAlinaLauncher } from '@app/alinaLauncher.js';
import { useIsGremio } from '@app/useTheme.js';
import reception from '@app/assets/gremio/alina-reception.webp';
import { t } from '@demo/demo/lang.js';

const WIDE_QUERY = '(min-width: 1100px)';
const subscribeWide = (onChange) => {
  const media = window.matchMedia?.(WIDE_QUERY);
  media?.addEventListener?.('change', onChange);
  return () => media?.removeEventListener?.('change', onChange);
};
const isWide = () => Boolean(window.matchMedia?.(WIDE_QUERY).matches);
export const OPEN_SIMULATION_EVENT = 'achohub-demo:open-simulation';

export default function AlinaButton() {
  const isGremio = useIsGremio();
  const [launcher] = useAlinaLauncher();
  const wide = useSyncExternalStore(subscribeWide, isWide);
  const visual = isGremio && launcher === 'visual';
  const onClick = () => window.dispatchEvent(new Event(OPEN_SIMULATION_EVENT));
  return <aside className={visual ? 'alina alina--visual' : 'alina'} aria-label="Alina Clover">
      <button type="button" className="alina-button" onClick={onClick} title={t({ en: 'Simulate Alina activity (scripted, no AI)', es: 'Simular la actividad de Alina (guion, sin IA)' })}>
        {visual && wide && <img className="alina-reception" src={reception} alt="" width="640" height="488" loading="lazy" decoding="async" />}
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
        </svg>
        <span className="alina-name">Alina Clover</span>
        <span className="demo-sim-tag" aria-hidden="true">{t({ en: 'Simulate', es: 'Simular' })}</span>
        <span className="visually-hidden">{t({ en: ': open the simulated activity panel', es: ': abre el panel de actividad simulada' })}</span>
      </button>
    </aside>;
}
