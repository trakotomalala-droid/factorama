import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import Compagnon from './compagnon/Compagnon.jsx';
import './compagnon/compagnon.css';
import './styles-v24.css';
import { watchSearch } from './lib/searchWatch.js';
import '@fontsource/poppins/latin-300.css';
import '@fontsource/poppins/latin-400.css';
import '@fontsource/poppins/latin-500.css';
import '@fontsource/poppins/latin-600.css';
import './styles.css';
import './styles-v19.css';
import './styles-v20.css';
import './styles-v23.css';

// « /?compagnon » : Brio seul, pour l'application de bureau (dossier bureau/).
const compagnon = new URLSearchParams(window.location.search).has('compagnon');
if (compagnon) document.documentElement.classList.add('compagnon');
else watchSearch();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {compagnon ? <Compagnon /> : <App />}
  </StrictMode>,
);
