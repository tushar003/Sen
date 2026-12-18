import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import './index.css';
import App from './App.tsx';
import { AppProvider } from './state/AppProvider.tsx';
import { createLocalStore } from './storage/localStore.ts';

const store = createLocalStore();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider store={store}>
        <App />
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
);
