import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/manrope/wght.css';
import '@fontsource-variable/geist/wght.css';
import './theme/tokens.css';
import './theme/base.css';
import './theme/controls.css';
import './theme/shell.css';
import './theme/modules.css';
import './theme/pages.css';
import './theme/lab.css';
import { App, Guard } from './App.tsx';
import { startTheme } from './ui/Theme.tsx';

startTheme();
const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
createRoot(root).render(<StrictMode><Guard><App /></Guard></StrictMode>);
