import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCWpAWd5BvEsMtE5SB-7z7H5T2ycawVGi4",
  authDomain: "taxi-tracker-pro.firebaseapp.com",
  projectId: "taxi-tracker-pro",
  storageBucket: "taxi-tracker-pro.firebasestorage.app",
  messagingSenderId: "434444066111",
  appId: "1:434444066111:web:93b395ac82d72d137b478a",
  measurementId: "G-D109DDC21M"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// Offline-first: data is cached on the device and writes made without signal
// are queued and synced when the connection comes back.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
