import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import './index.css';
import App from './App.tsx';
import { AppProvider } from './state/AppProvider.tsx';
import { createApiStore } from './storage/apiStore.ts';
import { applyTextSize, readTextSize } from './ui/textSize.ts';

// Large text is a per-phone setting; apply it before the first render so the page doesn't jump.
applyTextSize(readTextSize());

const store = createApiStore();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider store={store}>
        <App />
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
);
