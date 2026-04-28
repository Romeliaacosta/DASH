import { initializeApp } from "firebase/app";
import { getFirestore} from "firebase/firestore";
import { getAuth } from "firebase/auth";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyAjFPXzcbLwjt39xDavMCa5l173yjSLxwA",
  authDomain: "dash-utep26.firebaseapp.com",
  projectId: "dash-utep26",
  storageBucket: "dash-utep26.firebasestorage.app",
  messagingSenderId: "680405763826",
  appId: "1:680405763826:web:cf5917a553fc5d406bf26b",
  measurementId: "G-E1L2KYHZKS"
};

//initialize app and database
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);
