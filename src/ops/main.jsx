import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import '../shared/fonts.js';
import '../index.css';
import OpsApp from './OpsApp.jsx';
import { AppErrorBoundary } from '../components/ui/AppErrorBoundary.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AppErrorBoundary>
      <BrowserRouter>
        <OpsApp />
      </BrowserRouter>
    </AppErrorBoundary>
  </StrictMode>
);
