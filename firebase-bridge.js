import { createMensaParentClient } from "./mensa-parent-client.mjs";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, reload, getIdToken, onAuthStateChanged,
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

// Development checkpoint. Never turn on before explicit release approval.
// Separate release gates: legacy infrastructure and new parent/finance UI.
export const BASE_FIREBASE_ENABLED = true;
// Separate lokale Freigabestufen. Serverautorisierung bleibt massgeblich.
export const ADMIN_FRONTEND_ENABLED = false;
export const PARENT_FRONTEND_ENABLED = false;
export const ORDER_FRONTEND_ENABLED = false;
window.mensaFrontend = Object.freeze({enabled: false});
if (BASE_FIREBASE_ENABLED) {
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

if (ADMIN_FRONTEND_ENABLED || PARENT_FRONTEND_ENABLED) {
// Separate Firebase-App: Eltern-Checkout verändert keine Admin-Anmeldung.
let mensaCheckout = null;
let mensaCheckoutInit = null;
async function getMensaCheckout() {
  if (!PARENT_FRONTEND_ENABLED) throw new Error('Elternzugänge noch gesperrt.');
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
// Use only verified, non-anonymous parents, on the separate named Firebase app.
let parentClientPromise;
async function getParentClient() {
  const c = await getMensaCheckout();
  if (!parentClientPromise) parentClientPromise = createMensaParentClient({auth:c.auth,functions:c.functions,sdk:{createUserWithEmailAndPassword,signInWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,signOut,reload,getIdToken,httpsCallable}});
  return parentClientPromise;
}
async function parentIdentity() {
  const c=await getMensaCheckout(),u=c.auth.currentUser;
  if (!u||u.isAnonymous) throw new Error('Bitte mit Elternkonto anmelden.');
  await reload(u);
  if (c.auth.currentUser!==u||!u.emailVerified) throw new Error('Bitte E-Mail-Adresse bestätigen.');
  await getIdToken(u,true);
  if(c.auth.currentUser!==u) throw new Error('Anmeldesitzung geändert.');
  return {uid:u.uid,email:u.email};
}
const parentNames=new Set(['mensaGetPaymentResolution','mensaGetChildWallet','mensaQuoteWalletOrder','mensaConfirmWalletOrder','createPayPalOrder','capturePayPalOrder','mensaCreatePayPalTopup','mensaCapturePayPalTopup','mensaCancelPayPalPayment']);
const adminNames=new Set(['mensaPreviewReconciliationAdmin','mensaArchiveReconciliationAdmin','mensaReadReconciliationAdmin','mensaVerifyPayPalRefundAdmin','mensaVerifyPayPalDisputeAdmin','mensaInspectRefundCasesAdmin','mensaApplyTopupRefundAdmin','mensaApplyMealRefundAdmin','mensaReleaseReturnAdmin','mensaCloseChildAdmin','mensaListOpenFinanceCasesAdmin','mensaVoidWalletOrderAdmin','mensaReserveReturnAdmin','mensaRecordReturnAdmin','mensaOpenProviderReviewAdmin','mensaGetChildFinanceAdmin','mensaMonthlyReportAdmin','mensaCreateChild','mensaListChildrenAdmin','mensaGetChildAdmin','mensaUpdateChildAdmin','mensaIssueParentInvite','mensaRevokeParentInvite','mensaListChildParentsAdmin','mensaRevokeParentAccessAdmin','mensaBookBankCredit','mensaSetButApproval','mensaBookButCredit','mensaRecoverPayPalPayment','mensaRecoverPayPalCreate','mensaCancelPayPalPayment']);
async function parentCall(name,data,expectedUid) {
  if(!PARENT_FRONTEND_ENABLED) throw new Error('Elternzugänge noch gesperrt.');
  if(!parentNames.has(name)) throw new Error('Unbekannte Elternfunktion.');
  if(!ORDER_FRONTEND_ENABLED && !['mensaGetPaymentResolution','mensaGetChildWallet'].includes(name)) throw new Error('Bestellungen und Zahlungen noch gesperrt.');
  const c=await getMensaCheckout(),id=await parentIdentity();
  if(id.uid!==expectedUid) throw new Error('Anmeldesitzung geändert.');
  const result=await httpsCallable(c.functions,name)(data);
  if(c.auth.currentUser?.uid!==expectedUid) throw new Error('Anmeldesitzung geändert.');
  return result.data;
}
async function adminCall(name,data,expectedUid) {
  if(!ADMIN_FRONTEND_ENABLED) throw new Error('Neue Verwaltung noch gesperrt.');
  if(!adminNames.has(name)||!expectedUid||auth.currentUser?.uid!==expectedUid) throw new Error('Verwaltungssitzung geändert.');
  const u=auth.currentUser;await getIdToken(u,true);
  if(auth.currentUser!==u) throw new Error('Verwaltungssitzung geändert.');
  const result=await httpsCallable(functions,name)(data);
  if(auth.currentUser!==u) throw new Error('Verwaltungssitzung geändert.');
  return result.data;
}
window.mensaFrontend=Object.freeze({enabled:true,adminEnabled:ADMIN_FRONTEND_ENABLED,parentEnabled:PARENT_FRONTEND_ENABLED,orderEnabled:PARENT_FRONTEND_ENABLED&&ORDER_FRONTEND_ENABLED,getParentClient,parentIdentity,parentCall,adminCall,adminUid:()=>ADMIN_FRONTEND_ENABLED?(auth.currentUser?.uid??null):null,
  async watchParent(fn){const c=await getMensaCheckout();return onAuthStateChanged(c.auth,u=>fn(u&&!u.isAnonymous?{uid:u.uid,emailVerified:u.emailVerified}:null));},
  watchAdmin:fn=>{if(!ADMIN_FRONTEND_ENABLED)throw new Error("Neue Verwaltung noch gesperrt.");return onAuthStateChanged(auth,u=>fn(u?.uid??null));}});
} // end of new frontend gate
// Legacy unbound checkout is intentionally disabled, even if an old UI calls it.
const ensureMensaCheckoutSession=()=>Promise.reject(new Error('Alte Bestellsitzung deaktiviert.'));
const createPayPalOrder=ensureMensaCheckoutSession, capturePayPalOrder=ensureMensaCheckoutSession;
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

} // end of base Firebase gate
