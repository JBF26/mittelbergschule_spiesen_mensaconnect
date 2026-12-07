import {
  getAuth,
  signInWithEmailAndPassword,
  signInAnonymously,
  setPersistence,
  browserSessionPersistence,
  signOut
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app-check.js";
import {
  getFirestore,
  doc,
  getDoc,
  onSnapshot, setDoc, collection, query, where } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-functions.js";

const firebaseConfig = {
  apiKey: "AIzaSyDZyzV1FfeV_5V6VIaeFDluPOSpKjVMsJE",
  authDomain: "mensa-mittelbergschule.firebaseapp.com",
  projectId: "mensa-mittelbergschule",
  storageBucket: "mensa-mittelbergschule.firebasestorage.app",
  messagingSenderId: "66867389897",
  appId: "1:66867389897:web:5d6730d8e24ce3a2293418"
};

// App Check: oeffentlicher Websiteschluessel; Durchsetzung bleibt serverseitig getrennt.
function initMensaAppCheck(firebaseApp) {
  return initializeAppCheck(firebaseApp, {
    provider: new ReCaptchaEnterpriseProvider("6Ldob0EuAAAAAOB06PfIgh90y93hXcWNbUk5iVDV"),
    isTokenAutoRefreshEnabled: true
  });
}

const app = initializeApp(firebaseConfig);
initMensaAppCheck(app);
const db = getFirestore(app);

const auth = getAuth(app);

const functions = getFunctions(app, "europe-west1");

// Separate Firebase-App: Eltern-Checkout verändert keine Admin-Anmeldung.
let mensaCheckout = null;
let mensaCheckoutInit = null;
async function getMensaCheckout() {
  if (!mensaCheckoutInit) {
    mensaCheckoutInit = (async () => {
      const checkoutApp = initializeApp(firebaseConfig, "mensa-checkout");
      initMensaAppCheck(checkoutApp);
      const checkoutAuth = getAuth(checkoutApp);
      await setPersistence(checkoutAuth, browserSessionPersistence);
      await checkoutAuth.authStateReady();
      mensaCheckout = {auth: checkoutAuth, functions: getFunctions(checkoutApp, "europe-west1")};
      return mensaCheckout;
    })();
  }
  return mensaCheckoutInit;
}
let sessionPromise = null;
async function ensureMensaCheckoutSession() {
  if (!sessionPromise) sessionPromise = (async () => {
    const c = await getMensaCheckout();
    if (!c.auth.currentUser) await signInAnonymously(c.auth);
    if (!c.auth.currentUser?.isAnonymous) throw new Error("Bestellsitzung nicht verfügbar.");
    return c.auth.currentUser.uid;
  })().finally(() => { sessionPromise = null; });
  return sessionPromise;
}
async function checkoutCall(name, data, expectedUid) {
  const c = await getMensaCheckout();
  if (!expectedUid || c.auth.currentUser?.uid !== expectedUid || !c.auth.currentUser.isAnonymous) throw new Error("Bestellsitzung geändert.");
  return httpsCallable(c.functions, name)(data);
}
const createPayPalOrder = (data, uid) => checkoutCall("createPayPalOrder", data, uid);
const capturePayPalOrder = (data, uid) => checkoutCall("capturePayPalOrder", data, uid);
const getMensaPaymentStatus = httpsCallable(functions, "getMensaPaymentStatus");
const getMensaReleaseAdminState = httpsCallable(functions, "getMensaReleaseAdminState");
const setMensaPaymentMode = httpsCallable(functions, "setMensaPaymentMode");
const prepareMensaPaymentRelease = httpsCallable(functions, "prepareMensaPaymentRelease");

window.mensaFirebase = { setDoc, 
  createPayPalOrder,
  capturePayPalOrder,
  ensureMensaCheckoutSession,
  getMensaPaymentStatus,
  getMensaReleaseAdminState,
  setMensaPaymentMode,
  prepareMensaPaymentRelease,
  auth,
  signInWithEmailAndPassword,
  signOut,
  db,
  doc,
  getDoc,
  onSnapshot,
  collection,
  query,
  where
};

console.log("MensaConnect: Firebase vorbereitet.");
