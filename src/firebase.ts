import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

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
export const db = getFirestore(app);
