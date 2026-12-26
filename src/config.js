// The address of your PIN service (see "Sharing with a PIN" in the README), for example
// 'https://lovebird-share.yourname.workers.dev'. While it's empty, sharing stays hidden.
// It isn't a secret: only your sharing key can publish, and only a PIN can open a share.
const PIN_SERVICE = '';

export const SHARE_API = (import.meta.env.VITE_SHARE_API || PIN_SERVICE).replace(/\/+$/, '');

// Your Firebase project, for signing in with Google and saving online (see "Google sign-in"
// in the README). Paste the firebaseConfig object from the Firebase console. While it's null,
// sign-in stays hidden. These values aren't secret: firestore.rules decides who can see what.
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyA3V5RTW9vyM_HeX2xN1q3vEthnxHA1Jpw',
  authDomain: 'github-projects-5d4e4.firebaseapp.com',
  projectId: 'github-projects-5d4e4',
  storageBucket: 'github-projects-5d4e4.firebasestorage.app',
  messagingSenderId: '745706177240',
  appId: '1:745706177240:web:09f7c0a62b7a3401444dad',
};

const fromEnv = import.meta.env.VITE_FIREBASE_CONFIG;
export const FIREBASE = fromEnv ? JSON.parse(fromEnv) : FIREBASE_CONFIG;

// Where the people you share with open Lovebird.
export const SITE_URL = 'https://jkw2lo.github.io/lovebird/';
