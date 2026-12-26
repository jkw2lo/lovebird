import { createRoot } from 'react-dom/client';
import '@fontsource/fraunces/400.css';
import '@fontsource/fraunces/500.css';
import '@fontsource/fraunces/400-italic.css';
import '@fontsource-variable/inter';
import './styles.css';
import App from './App.jsx';
import { Crash, CrashGuard } from './components/Crash.jsx';
import { boot } from './lib/store.js';

const root = createRoot(document.getElementById('root'));
boot().then(
  () => root.render(<CrashGuard><App /></CrashGuard>),
  (error) => { console.error(error); root.render(<Crash error={error} started={false} />); },
);
