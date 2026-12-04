const express = require('express');
const { generateToken } = require('../config/jwt');
const Router = express.Router();
const pool = require('../config/db');
const { verifyFirebaseIdToken } = require('../config/firebaseAdmin');

/**
 * POST /api/authorization/jwt
 * Body: { idToken } — a Firebase ID token from the signed-in client
 *       (firebase `user.getIdToken()`).
 *
 * The email is taken from the verified Firebase token, never from the request
 * body, so a session can only be created by someone who actually signed in.
 */
Router.post("/jwt", async (req, res) => {
    const { idToken } = req.body || {};
    if (typeof idToken !== 'string' || !idToken) {
        return res.status(401).json({ message: 'Firebase ID token is required.' });
    }

    let email;
    let emailVerified;
    try {
        const decoded = await verifyFirebaseIdToken(idToken);
        email = decoded.email;
        emailVerified = decoded.email_verified === true;
    } catch (error) {
        if (/FIREBASE_PROJECT_ID/.test(error.message)) {
            console.error('authorization/jwt:', error.message);
            return res.status(500).json({ message: 'Authentication is not configured on the server.' });
        }
        return res.status(401).json({ message: 'Invalid or expired sign-in. Please sign in again.' });
    }
    if (!email) {
        return res.status(401).json({ message: 'This sign-in has no email address.' });
    }
    if (!emailVerified) {
        return res.status(403).json({
            code: 'EMAIL_NOT_VERIFIED',
            message: 'Please verify your email address before signing in.',
        });
    }

    // Customers/agencies/admins (users) take precedence over drivers
    const query = `
        SELECT id, userrole, email FROM (
            SELECT user_id AS id, userrole::text AS userrole, email, 0 AS priority
            FROM users
            WHERE LOWER(email) = LOWER($1)
            UNION ALL
            SELECT driver_id AS id, 'driver' AS userrole, email, 1 AS priority
            FROM driver_info
            WHERE LOWER(email) = LOWER($1)
        ) accounts
        ORDER BY priority
        LIMIT 1`;

    try {
        const result = await pool.query(query, [email]);

        if (result.rowCount !== 0) {
            const token = generateToken(result.rows[0]);

            res.cookie('accessToken', token, {
                httpOnly: true,
                secure: process.env.NODE_ENV === "production",
                sameSite: process.env.NODE_ENV === "production" ? "none" : "strict",
                maxAge: 15 * 24 * 60 * 60 * 1000
            })
                .send({ success: true });
        }
        else {
            res.json({ success: false, message: "User not found" });
        }
    } catch (error) {
        console.error('authorization/jwt:', error);
        res.status(500).json({ message: 'Could not create a session.' });
    }
})

Router.post("/logout", (req, res) => {
    res.clearCookie('accessToken', {
        maxAge: 0,
        secure: process.env.NODE_ENV === "production",
        sameSite: process.env.NODE_ENV === "production" ? "none" : "strict",
    }).send({ success: true, message: 'Logged out successfully' });
})

module.exports = Router;