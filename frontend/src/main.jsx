import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { ThemeProvider, restoreAppearance } from './context/ThemeContext.jsx';
import { ConfirmProvider } from './components/ui/ConfirmDialog.jsx';
import { ToastProvider } from './components/ui/Toast.jsx';
import './fonts.js';
import './tokens.css';
import './index.css';

restoreAppearance();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ThemeProvider>
          <ToastProvider>
            <ConfirmProvider><App /></ConfirmProvider>
          </ToastProvider>
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
