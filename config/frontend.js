require('dotenv').config();

/**
 * Public URL of the GoCar frontend (Firebase Hosting), used for payment
 * redirects and links in emails. Override with FRONTEND_URL in the environment.
 */
const FRONTEND_URL = (process.env.FRONTEND_URL || 'https://gocar-99.web.app').replace(/\/+$/, '');

module.exports = { FRONTEND_URL };
