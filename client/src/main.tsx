import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { startServiceWorkerUpdates } from './pwaUpdate';
import './index.css';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

// The service worker makes the app installable and keeps the app shell available
// offline. In dev it is a pass-through worker; production precaches the build.
// It also checks for new builds and offers a reload when one is ready.
startServiceWorkerUpdates();
