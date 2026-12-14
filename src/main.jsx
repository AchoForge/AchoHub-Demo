import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import '@app/styles.css';
import '@app/themes/gremio.css';
import './demo/demo.css';
import { themeController } from '@app/theme.js';
import { startTranslation, translate } from './demo/i18n/index.js';
import { getLang } from './demo/lang.js';

themeController();
document.documentElement.lang = getLang();
if (getLang() === 'en') {
  startTranslation(document.getElementById('root'));
  // The original pages ask for confirmation with native dialogs; translate their text as well.
  for (const name of ['confirm', 'alert', 'prompt']) {
    const native = window[name].bind(window);
    window[name] = (message, ...rest) => native(typeof message === 'string' ? translate(message) : message, ...rest);
  }
}
createRoot(document.getElementById('root')).render(<StrictMode>
    <App />
  </StrictMode>);
