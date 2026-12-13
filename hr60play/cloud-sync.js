// Cliente Firebase (Auth + Firestore + Storage) + fila offline IndexedDB do HR60Play.
// Carrega a configuração pública dinamicamente de /__/firebase/init.json (Firebase Hosting)
// para nunca embutir chaves de API diretamente no repositório.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { startFaceGuide } from './face-guide.js';
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as fbSignOut,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  setDoc,
  query,
  where,
  onSnapshot,
  getDocs,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';
import {
  getStorage,
  ref,
  uploadBytes,
  uploadBytesResumable,
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-storage.js';

const IDB_NAME = 'hr60play-offline-db';
const IDB_STORE = 'pending-treinos';
const RED_FLAGS = new Set(['dor_no_peito', 'falta_de_ar', 'tontura', 'palpitacao']);

let fbApp = null;
let auth = null;
let db = null;
let storage = null;
let initPromise = null;
let currentUser = null;
const authListeners = new Set();

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const database = req.result;
      if (!database.objectStoreNames.contains(IDB_STORE)) {
        database.createObjectStore(IDB_STORE, { keyPath: 'sessionId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB error'));
  });
}

async function savePending(entry) {
  try {
    const database = await openDb();
    await new Promise((resolve, reject) => {
      const tx = database.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (_) {}
}

async function listPending() {
  try {
    const database = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = database.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
  } catch (_) {
    return [];
  }
}

async function deletePending(sessionId) {
  try {
    const database = await openDb();
    await new Promise((resolve, reject) => {
      const tx = database.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(sessionId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (_) {}
}

async function ensureInit() {
  if (fbApp) return true;
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const resp = await fetch('/__/firebase/init.json', { cache: 'no-store' });
    if (!resp.ok) throw new Error('Firebase config HTTP ' + resp.status);
    const cfg = await resp.json();
    if (!cfg || !cfg.apiKey || !cfg.projectId) throw new Error('Firebase init.json invalid');
    fbApp = initializeApp(cfg);
    auth = getAuth(fbApp);
    db = getFirestore(fbApp);
    storage = getStorage(fbApp);
    onAuthStateChanged(auth, (user) => {
      currentUser = user || null;
      for (const cb of authListeners) {
        try { cb(currentUser); } catch (_) {}
      }
    });
    return true;
  })();
  try {
    return await initPromise;
  } catch (e) {
    initPromise = null;
    throw e;
  }
}

async function signIn(email, password) {
  await ensureInit();
  const cred = await signInWithEmailAndPassword(auth, String(email || '').trim(), String(password || ''));
  return cred.user;
}

async function signUp(email, password) {
  await ensureInit();
  const cred = await createUserWithEmailAndPassword(auth, String(email || '').trim(), String(password || ''));
  return cred.user;
}

async function signOut() {
  await ensureInit();
  await fbSignOut(auth);
}

function onAuth(cb) {
  authListeners.add(cb);
  try { cb(currentUser); } catch (_) {}
  ensureInit().catch(() => {});
  return () => authListeners.delete(cb);
}

function getUser() {
  return currentUser;
}

function uploadBlobWithProgress(storageRef, blob, metadata, onPct) {
  return new Promise((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, blob, metadata);
    task.on(
      'state_changed',
      (snap) => {
        if (snap.totalBytes > 0 && typeof onPct === 'function') {
          onPct(Math.round((snap.bytesTransferred / snap.totalBytes) * 100));
        }
      },
      (err) => reject(err),
      () => resolve(task.snapshot),
    );
  });
}

async function uploadTreino({ sessionId, session, videoBlob, videoExt, onProgress }) {
  await ensureInit();
  if (!currentUser || !currentUser.uid) {
    throw new Error('AUTH_REQUIRED');
  }
  if (!videoBlob) {
    throw new Error('VIDEO_REQUIRED');
  }
  const safeExt = videoExt === 'webm' ? 'webm' : 'mp4';
  const safeBlob = videoBlob instanceof Blob
    ? videoBlob
    : new Blob([videoBlob], { type: safeExt === 'mp4' ? 'video/mp4' : 'video/webm' });
  const uid = currentUser.uid;
  const basePath = 'treinos/' + uid + '/' + sessionId;
  const videoPath = basePath + '/video.' + safeExt;
  const sessionPath = basePath + '/session.json';

  if (typeof onProgress === 'function') onProgress(2);
  await uploadBlobWithProgress(
    ref(storage, videoPath),
    safeBlob,
    { contentType: safeBlob.type || (safeExt === 'mp4' ? 'video/mp4' : 'video/webm') },
    (pct) => {
      if (typeof onProgress === 'function') onProgress(Math.min(90, Math.max(4, Math.round(pct * 0.9))));
    },
  );

  if (typeof onProgress === 'function') onProgress(93);
  const jsonBlob = new Blob([JSON.stringify(session, null, 2)], { type: 'application/json' });
  await uploadBytes(ref(storage, sessionPath), jsonBlob, { contentType: 'application/json' });

  if (typeof onProgress === 'function') onProgress(97);
  const nowIso = new Date().toISOString();
  const durationSec = session.startedAt && session.endedAt
    ? Math.max(0, Math.round((Date.parse(session.endedAt) - Date.parse(session.startedAt)) / 1000))
    : null;
  const syms = Array.isArray(session.symptoms) ? session.symptoms : [];

  await setDoc(doc(db, 'treinos', sessionId), {
    ownerUid: uid,
    sessionId,
    status: 'uploaded',
    activity: session.activity || null,
    startedAt: session.startedAt || null,
    endedAt: session.endedAt || null,
    durationSec,
    videoPath,
    sessionPath,
    videoFile: 'video.' + safeExt,
    gps: session.gps || { distanceKm: null, avgSpeedKmh: null, maxAltitudeM: null },
    weather: session.weather || { temperatureC: null, humidityPct: null, source: null },
    rpe: session.rpe ?? null,
    feeling: session.feeling || null,
    symptoms: syms,
    hasRedFlagSymptoms: syms.some((s) => RED_FLAGS.has(s)),
    createdAt: nowIso,
    updatedAt: nowIso,
    analyzedAt: null,
    errorReason: null,
    result: null,
  });

  await deletePending(sessionId);
  if (typeof onProgress === 'function') onProgress(100);
  return { sessionId, videoPath, sessionPath };
}

function subscribeTreino(sessionId, cb) {
  let unsub = null;
  let cancelled = false;
  ensureInit().then(() => {
    if (cancelled || !db || !sessionId) return;
    unsub = onSnapshot(doc(db, 'treinos', sessionId), (snap) => {
      if (snap.exists()) cb({ id: snap.id, ...snap.data() });
    }, () => {});
  }).catch(() => {});
  return () => {
    cancelled = true;
    if (typeof unsub === 'function') {
      try { unsub(); } catch (_) {}
    }
  };
}

async function listMyTreinos() {
  await ensureInit();
  if (!currentUser || !currentUser.uid) return [];
  const q = query(collection(db, 'treinos'), where('ownerUid', '==', currentUser.uid));
  const snap = await getDocs(q);
  const items = [];
  snap.forEach((d) => items.push({ id: d.id, ...d.data() }));
  items.sort((a, b) => String(b.createdAt || b.id || '').localeCompare(String(a.createdAt || a.id || '')));
  return items.slice(0, 20);
}

function subscribeMyTreinos(cb) {
  let unsub = null;
  let cancelled = false;
  ensureInit().then(() => {
    if (cancelled || !db || !currentUser || !currentUser.uid) return;
    const q = query(collection(db, 'treinos'), where('ownerUid', '==', currentUser.uid));
    unsub = onSnapshot(q, (snap) => {
      const items = [];
      snap.forEach((d) => items.push({ id: d.id, ...d.data() }));
      items.sort((a, b) => String(b.createdAt || b.id || '').localeCompare(String(a.createdAt || a.id || '')));
      cb(items.slice(0, 20));
    }, () => {});
  }).catch(() => {});
  return () => {
    cancelled = true;
    if (typeof unsub === 'function') {
      try { unsub(); } catch (_) {}
    }
  };
}

window.HR60PlayFaceGuide = { startFaceGuide };
window.HR60PlayCloud = {
  ensureInit,
  signIn,
  signUp,
  signOut,
  onAuth,
  getUser,
  savePending,
  listPending,
  deletePending,
  uploadTreino,
  subscribeTreino,
  subscribeMyTreinos,
  listMyTreinos,
};
window.dispatchEvent(new Event('hr60play-cloud-ready'));
