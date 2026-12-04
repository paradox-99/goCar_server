/**
 * Firebase Admin — used only to verify Firebase ID tokens sent by the frontend.
 *
 * Verifying ID tokens needs just the Firebase project ID (Google's public
 * signing keys are fetched automatically), so no service-account secret is
 * required. Set FIREBASE_PROJECT_ID in the environment.
 */
require('dotenv').config();
const { initializeApp, getApps } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');

let auth;

const getFirebaseAuth = () => {
    if (auth) return auth;
    const projectId = process.env.FIREBASE_PROJECT_ID;
    if (!projectId) {
        throw new Error('FIREBASE_PROJECT_ID is not configured on the server.');
    }
    const app = getApps()[0] || initializeApp({ projectId });
    auth = getAuth(app);
    return auth;
};

/**
 * Verify a Firebase ID token and return its decoded claims
 * (uid, email, email_verified, ...). Throws if the token is invalid or expired.
 */
const verifyFirebaseIdToken = (idToken) => getFirebaseAuth().verifyIdToken(idToken);

module.exports = { verifyFirebaseIdToken };
