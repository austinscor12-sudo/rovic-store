/* ============================================================
   ROVIC® | CONFIGURACIÓN (único archivo donde pegás credenciales)
   ============================================================ */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

/* ---------- 1) FIREBASE ----------
   Consola de Firebase > Configuración del proyecto > Tus apps > App web (</>)
   Copiá el objeto firebaseConfig y reemplazá los valores PEGA_AQUI. */
export const firebaseConfig = {
  apiKey: "AIzaSyDgVsnqCkfJwvhVwpBxzzssXJNVe1EQfi4",
  authDomain: "rovic-store.firebaseapp.com",
  projectId: "rovic-store",
  storageBucket: "rovic-store.firebasestorage.app",
  messagingSenderId: "693278916779",
  appId: "1:693278916779:web:3f1fccaaa5ab63f6a737ee"
};


/* ---------- 2) EMAIL DEL DUEÑO ----------
   Solo esta cuenta de Google puede entrar a admin.html. */
export const ADMIN_EMAIL = 'ezemedagus12@gmail.com';

/* ---------- 3) CLOUDINARY (fotos) ----------
   Dashboard de Cloudinary > Settings > Upload > Upload presets > Add upload preset
   con "Signing mode: Unsigned". El Cloud name está arriba a la izquierda del Dashboard. */
export const CLOUDINARY_CLOUD_NAME = 'pr6crvgp';
export const CLOUDINARY_UPLOAD_PRESET = 'rovic_preset';

/* ---------- 4) WHATSAPP ----------
   Formato internacional, sin + ni espacios ni guiones.
   Argentina celular: 549 + código de área (sin 0) + número (sin 15). Ej. Corrientes: 5493794123456 */
export const WHATSAPP_NUMBER = '5493794292914';

/* ============================================================
   REGLAS DE FIRESTORE (pegalas en Firestore > Reglas y publicá)
   Lectura pública de productos; escritura solo del dueño.

   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /products/{id} {
         allow read: if true;
         allow write: if request.auth != null
                      && request.auth.token.email == 'TU_EMAIL@gmail.com'
                      && request.auth.token.email_verified == true;
       }
     }
   }

   Además: Authentication > Sign-in method > activá "Google", y en
   Authentication > Settings > Authorized domains agregá tu dominio
   de Cloudflare Pages (ej. rovic.pages.dev) y tu dominio propio.
   ============================================================ */

export const FIREBASE_READY = !firebaseConfig.apiKey.startsWith('PEGA_AQUI');
export const CLOUDINARY_READY = !CLOUDINARY_CLOUD_NAME.startsWith('PEGA_AQUI');

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
