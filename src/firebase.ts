import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCp40hSmP344F4-rWegIIfd3RuAILP0w2E",
  authDomain: "taxi-tracker-pro-8b5a6.firebaseapp.com",
  projectId: "taxi-tracker-pro-8b5a6",
  storageBucket: "taxi-tracker-pro-8b5a6.firebasestorage.app",
  messagingSenderId: "558789964730",
  appId: "1:558789964730:web:acfc82bcbb98f2651d2383",
  measurementId: "G-1RQRYEFLB7"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Offline-first: data is cached on the device and writes made without signal
// are queued and synced when the connection comes back.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
