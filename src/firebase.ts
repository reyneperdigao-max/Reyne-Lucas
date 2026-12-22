import { initializeApp } from 'firebase/app';
import { getAuth, setPersistence, browserSessionPersistence } from 'firebase/auth';
import { getFirestore, initializeFirestore, doc, getDocFromServer, type Firestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

let firestoreInstance: Firestore;
try {
  firestoreInstance = initializeFirestore(
    app,
    { experimentalAutoDetectLongPolling: true },
    firebaseConfig.firestoreDatabaseId
  );
} catch {
  firestoreInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = firestoreInstance;
export const auth = getAuth(app);

// Configura a persistência para ser apenas de sessão (a aba fechou, desloga).
setPersistence(auth, browserSessionPersistence).catch((error) => {
  console.error("Erro ao configurar persistência de sessão:", error);
});

// Teste leve e não-bloqueante de conectividade na inicialização
async function testConnection() {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    await Promise.race([
      getDocFromServer(doc(db, 'test', 'connection')),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('connection_check_timeout')), 5000);
      })
    ]);
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration.");
    }
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}
void testConnection();

