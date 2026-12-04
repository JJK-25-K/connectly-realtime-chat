
import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAKtHkMjYdpPbxiKwWYJtSCeLICVdjFSI8",
  authDomain: "realtime-chat-app-a6388.firebaseapp.com",
  projectId: "realtime-chat-app-a6388",
  storageBucket: "realtime-chat-app-a6388.firebasestorage.app",
  messagingSenderId: "977714636648",
  appId: "1:977714636648:web:589e5cc70d813f967a18dd"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
