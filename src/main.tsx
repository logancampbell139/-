import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './redesign.css';
import './home-landing.css';
import './m3-refresh.css';
import './m2-m4-refresh.css';
import './typography.css';
import './museum-colors.css';
import './layout-refresh.css';
import './compact.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
