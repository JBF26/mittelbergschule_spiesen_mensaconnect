// v1.2 – Browseradapter (noch nicht in produktive Bridge eingebunden).
// Übergabe: dieselbe benannte App mensa-checkout mit App Check und Session-Persistenz.
// SDK-Funktionen werden von der Bridge aus Firebase 11.10.0 übergeben.
// Kein eigener Passwortspeicher, keine Tokens/Einladungen in URL, Storage oder Log.
export function createMensaParentClient({auth,functions,sdk}) {
  if(auth?.app?.name!=='mensa-checkout'||functions?.app?.name!==auth.app.name||functions.app!==auth.app)throw new Error('Separate Eltern-App erforderlich.');
  const {createUserWithEmailAndPassword,signInWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,signOut,reload,getIdToken,httpsCallable}=sdk;
  const mail=value=>{const e=typeof value==='string'?value.trim():'';if(!e||e.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))throw new Error('Bitte gültige E-Mail-Adresse eingeben.');return e;};
  const user=()=>{const u=auth.currentUser;if(!u||u.isAnonymous)throw new Error('Bitte mit Elternkonto anmelden.');return u;};
  const unchanged=u=>{if(auth.currentUser!==u)throw new Error('Anmeldesitzung geändert.');};
  const codeValid=code=>typeof code==='string'&&/^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(code);
  async function verified(){const u=user();await reload(u);unchanged(u);if(!u.emailVerified)throw new Error('Bitte E-Mail-Adresse bestätigen.');await getIdToken(u,true);unchanged(u);return u;}
  async function call(name,data){const u=await verified();const result=await httpsCallable(functions,name)(data);unchanged(u);return result.data;}
  // UI muss vor Registrierung Code und autorisierten Kontakt erklären. Firebase Auth allein gewährt keine Kindrechte.
  async function register(email,password,invitationCode){
    if(!codeValid(invitationCode))throw new Error('Einladungscode erforderlich.');
    if(typeof password!=='string'||password.length<12)throw new Error('Passwort mit mindestens 12 Zeichen erforderlich.');
    if(auth.currentUser&&!auth.currentUser.isAnonymous)throw new Error('Bitte erst vom bestehenden Elternkonto abmelden.');
    if(auth.currentUser?.isAnonymous)await signOut(auth);
    const {user:u}=await createUserWithEmailAndPassword(auth,mail(email),password);unchanged(u);
    auth.languageCode='de';await sendEmailVerification(u);unchanged(u);return {emailVerified:false};
  }
  async function login(email,password){
    if(auth.currentUser&&!auth.currentUser.isAnonymous)throw new Error('Bitte erst vom bestehenden Elternkonto abmelden.');
    if(auth.currentUser?.isAnonymous)await signOut(auth);
    const {user:u}=await signInWithEmailAndPassword(auth,mail(email),password);unchanged(u);return {emailVerified:u.emailVerified};
  }
  async function resendVerification(){const u=user();await reload(u);unchanged(u);if(u.emailVerified)return {emailVerified:true};auth.languageCode='de';await sendEmailVerification(u);unchanged(u);return {emailVerified:false};}
  async function resetPassword(email){auth.languageCode='de';try{await sendPasswordResetEmail(auth,mail(email));}catch(e){if(!['auth/user-not-found','auth/invalid-credential'].includes(e?.code))throw e;}return {requested:true};}
  return Object.freeze({register,login,resendVerification,resetPassword,logout:()=>signOut(auth),async refreshVerification(){const u=user();await reload(u);unchanged(u);if(u.emailVerified){await getIdToken(u,true);unchanged(u);}return {emailVerified:u.emailVerified};},async redeemInvite(code){if(!codeValid(code))throw new Error('Ungültiger Einladungscode.');return call('mensaRedeemParentInvite',{code});},listChildren:(cursor=null)=>call('mensaListMyChildren',{cursor})});
}
