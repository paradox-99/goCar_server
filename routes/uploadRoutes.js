const express = require('express');
const jwt = require('jsonwebtoken');
const Router = express.Router();
const { uploadFile } = require('../controllers/uploadController');
const { verifyFirebaseIdToken } = require('../config/firebaseAdmin');

/**
 * Allow uploads from anyone who is signed in: either with the server session
 * cookie, or with a Firebase ID token (Authorization: Bearer <idToken>).
 * The ID token is needed during sign-up, where the profile photo is uploaded
 * before the account exists in the database and so before any session.
 */
const verifyUploader = async (req, res, next) => {
    const sessionToken = req.cookies?.accessToken;
    if (sessionToken) {
        try {
            req.user = jwt.verify(sessionToken, process.env.ACCESS_TOKEN_SECRET);
            return next();
        } catch {
            // fall through to the Firebase ID token
        }
    }

    const match = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    if (match) {
        try {
            const decoded = await verifyFirebaseIdToken(match[1]);
            req.user = { email: decoded.email, uid: decoded.uid };
            return next();
        } catch {
            // invalid or expired token
        }
    }

    return res.status(401).json({ message: 'Please sign in to upload images.' });
};

// Server-proxied upload: browser sends raw binary → server uploads it to ImgBB
// express.raw() parses the request body as a Buffer regardless of Content-Type
Router.post(
    '/upload',
    verifyUploader,
    express.raw({ type: '*/*', limit: '10mb' }),
    uploadFile
);

module.exports = Router;
