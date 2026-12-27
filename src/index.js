import { getFirebaseAuth, onAuthStateChanged } from './services/firebase';
import { selectProfile, isProfileActive, isDeletingProfile } from './utils/profileStorage';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';
import * as serviceWorkerRegistration from './serviceWorkerRegistration';

const root = ReactDOM.createRoot(document.getElementById('root'));

let mounted = false;
function mountProfile(user) {
  if (mounted) {
    if (!isProfileActive(user?.uid) && !isDeletingProfile()) window.location.reload();
    return;
  }
  try {
    selectProfile(user?.uid);
  } catch {
    document.getElementById('root').textContent = 'Cannot open your learning profile. Check browser storage and reload.';
    return;
  }
  mounted = true;
  root.render(
    <BrowserRouter basename={process.env.PUBLIC_URL || ''}>
      <App />
    </BrowserRouter>
  );
}
const auth = getFirebaseAuth();
if (auth) {
  const timer = setTimeout(() => { if (!mounted) mountProfile(null); }, 5000);
  onAuthStateChanged(auth, user => {
    clearTimeout(timer);
    mountProfile(user);
  }, () => { if (!mounted) mountProfile(null); });
} else mountProfile(null);

// Register Progressive Web App service worker for offline resilience
serviceWorkerRegistration.register();
