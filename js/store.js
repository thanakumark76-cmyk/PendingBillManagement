(function () {
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDSbuPg7JNPOAS28RoZLXOoW0zeKY7cxHg',
  authDomain: 'peddingbill.firebaseapp.com',
  projectId: 'peddingbill',
  storageBucket: 'peddingbill.firebasestorage.app',
  messagingSenderId: '283334585528',
  appId: '1:283334585528:web:5e93215ca9be546cfb984d',
  measurementId: 'G-2PK05XZ3VF'
};
const FIRESTORE_DOCUMENT = ['pendingBillApp', 'data'];
const STATUS_LABELS = {
  PENDING: 'Pending',
  READY_FOR_DELIVERY: 'Ready for Delivery',
  DELIVERED_WAITING_CONFIRMATION: 'Waiting for Manager Confirmation',
  DELIVERY_REJECTED: 'Delivery Rejected',
  COMPLETED: 'Completed'
};

const seed = {
  accounts: [
    { id: 'u-admin', fullName: 'System Administrator', username: 'admin', phone: '', role: 'admin', isActive: true, password: 'Admin@123', companyId: null }
  ],
  companies: [],
  invoices: [],
  deliveryUpdates: [],
  activityLogs: []
};

let cachedData = null;
let firebasePromise = null;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

async function hashPassword(password, salt) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Secure password hashing is unavailable in this Chrome context. Open this folder through VS Code Live Server or a local web server.');
  }
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    salt: encoder.encode(salt),
    iterations: 100000,
    hash: 'SHA-256'
  }, key, 256);
  return Array.from(new Uint8Array(bits)).map(byte => byte.toString(16).padStart(2, '0')).join('');
}

async function initStore() {
  const { db, firestore } = await getFirebase();
  const ref = firestore.doc(db, ...FIRESTORE_DOCUMENT);
  let snapshot;
  try {
    snapshot = await firestore.getDoc(ref);
  } catch (error) {
    throw new Error(`Could not load the shared database: ${error.message}`);
  }

  let data;
  if (!snapshot.exists()) {
    data = await createSeed();
    try {
      await firestore.setDoc(ref, { data });
    } catch (error) {
      throw new Error(`Could not create the shared database: ${error.message}`);
    }
  } else {
    data = snapshot.data()?.data;
  }

  validateData(data);
  cachedData = clone(data);
  return clone(cachedData);
}

function getStore() {
  return clone(cachedData || seed);
}

async function saveStore(data) {
  validateData(data);
  const { db, firestore } = await getFirebase();
  const ref = firestore.doc(db, ...FIRESTORE_DOCUMENT);
  try {
    await firestore.setDoc(ref, { data: clone(data) });
  } catch (error) {
    throw new Error(`Could not save to the shared database: ${error.message}`);
  }
  cachedData = clone(data);
}

async function authenticate(username, password) {
  const data = getStore();
  const account = data.accounts.find(item =>
    item.username.toLowerCase() === username.trim().toLowerCase()
  );
  if (!account) throw new Error('No account has that username. Check the spelling or use the initial username: admin.');
  if (!account.isActive) throw new Error('This account is inactive. Ask the administrator to reactivate it.');
  if (!account.salt || !account.passwordHash) {
    throw new Error('This account is missing saved password information. Reset the shared app data to restore the initial admin account.');
  }
  const hash = await hashPassword(password, account.salt);
  if (hash !== account.passwordHash) throw new Error('Incorrect password. Use Show to check what you entered.');
  return account;
}

async function changePassword(accountId, password) {
  const data = getStore();
  const account = data.accounts.find(item => item.id === accountId);
  if (!account) throw new Error('Account not found.');
  account.salt = makeId();
  account.passwordHash = await hashPassword(password, account.salt);
  await saveStore(data);
}

function setSession(account) {
  sessionStorage.setItem('pendingBillSession', account.id);
}

function getSession() {
  const id = sessionStorage.getItem('pendingBillSession');
  return getStore().accounts.find(account => account.id === id && account.isActive) || null;
}

function clearSession() {
  sessionStorage.removeItem('pendingBillSession');
}

function uid(prefix) {
  return `${prefix}-${makeId()}`;
}

function makeId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  if (globalThis.crypto?.getRandomValues) {
    return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)))
      .map(value => value.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function resetStore() {
  const data = await createSeed();
  const { db, firestore } = await getFirebase();
  const ref = firestore.doc(db, ...FIRESTORE_DOCUMENT);
  try {
    sessionStorage.removeItem('pendingBillSession');
    await firestore.setDoc(ref, { data });
    cachedData = clone(data);
  } catch (error) {
    throw new Error(`Could not reset the shared database: ${error.message}`);
  }
}

async function getFirebase() {
  if (!firebasePromise) {
    firebasePromise = (async () => {
      const [appModule, firestoreModule, authModule] = await Promise.all([
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js'),
        import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js')
      ]);
      const app = appModule.getApps().length
        ? appModule.getApp()
        : appModule.initializeApp(FIREBASE_CONFIG);
      const auth = authModule.getAuth(app);
      if (!auth.currentUser) {
        await authModule.signInAnonymously(auth);
      }
      return {
        db: firestoreModule.getFirestore(app),
        firestore: firestoreModule
      };
    })();
  }
  return firebasePromise;
}

async function createSeed() {
  const data = clone(seed);
  for (const account of data.accounts) {
    account.salt = makeId();
    account.passwordHash = await hashPassword(account.password, account.salt);
    delete account.password;
  }
  return data;
}

function validateData(data) {
  if (!data || !Array.isArray(data.accounts) || !Array.isArray(data.companies) ||
      !Array.isArray(data.invoices) || !Array.isArray(data.deliveryUpdates) ||
      !Array.isArray(data.activityLogs)) {
    throw new Error('The shared database has an invalid format. Reset the app data to restore the initial account.');
  }
}

function logActivity(data, accountId, action, recordId = null, details = {}) {
  data.activityLogs.unshift({
    id: uid('activity'),
    userId: accountId,
    action,
    recordId,
    details,
    createdAt: new Date().toISOString()
  });
}

function formatCurrency(value) {
  return `Rs. ${Number(value || 0).toLocaleString('en-LK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
}

function formatDate(value) {
  if (!value) return '-';
  return new Intl.DateTimeFormat('en-LK', { dateStyle: 'medium' }).format(new Date(value));
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
  })[char]);
}

function exportJson(filename, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function exportCsv(filename, rows) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const csv = [keys.join(','), ...rows.map(row =>
    keys.map(key => `"${String(row[key] ?? '').replaceAll('"', '""')}"`).join(',')
  )].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function printHtml(title, html) {
  const win = window.open('', '_blank');
  win.document.write(`<html><head><title>${escapeHtml(title)}</title><style>body{font-family:Arial;padding:20px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ccc;padding:8px;text-align:left}</style></head><body><h1>${escapeHtml(title)}</h1>${html}</body></html>`);
  win.document.close();
  win.print();
}

window.PendingBillStore = {
  STATUS_LABELS,
  initStore,
  resetStore,
  getStore,
  saveStore,
  authenticate,
  changePassword,
  setSession,
  getSession,
  clearSession,
  uid,
  logActivity,
  formatCurrency,
  formatDate,
  escapeHtml,
  exportJson,
  exportCsv,
  printHtml
};
})();
