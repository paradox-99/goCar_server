/**
 * Ownership checks for damage-report endpoints.
 *
 * All checks use the identity from the verified JWT (req.user.id / req.user.role),
 * never IDs supplied in the request body. Admins are always allowed.
 */
const pool = require('../config/db');

const isAdmin = (req) => req.user?.role === 'admin';

/** True if `userId` owns agency `agencyId`. */
const ownsAgency = async (userId, agencyId) => {
    if (!userId || !agencyId) return false;
    const { rowCount } = await pool.query(
        'SELECT 1 FROM agencies WHERE agency_id = $1 AND owner_id = $2',
        [agencyId, userId]
    );
    return rowCount > 0;
};

/** True if every damage report in `damageIds` belongs to a vehicle of an agency owned by `userId`. */
const ownsAllDamageReports = async (userId, damageIds) => {
    const ids = [...new Set(damageIds.filter(Boolean).map(String))];
    if (!userId || ids.length === 0) return false;
    const { rows } = await pool.query(
        `SELECT COUNT(DISTINCT dr.damage_id)::int AS n
         FROM damage_reports dr
         LEFT JOIN cars c  ON dr.car_id  = c.car_id
         LEFT JOIN bikes b ON dr.bike_id = b.bike_id
         JOIN agencies ag  ON ag.agency_id = COALESCE(c.agency_id, b.agency_id)
         WHERE dr.damage_id = ANY($1::text[]) AND ag.owner_id = $2`,
        [ids, userId]
    );
    return rows[0].n === ids.length;
};

/** Middleware: the agency in req.params[param] must be owned by the caller. */
const requireAgencyOwner = (param = 'agencyId') => async (req, res, next) => {
    try {
        if (isAdmin(req) || await ownsAgency(req.user?.id, req.params[param])) return next();
        return res.status(403).json({ message: 'You do not have access to this agency.' });
    } catch (err) {
        console.error('requireAgencyOwner:', err);
        return res.status(500).json({ message: 'Authorization check failed.' });
    }
};

/**
 * Middleware: every damage report returned by getIds(req) must belong to
 * an agency owned by the caller.
 */
const requireDamageOwner = (getIds) => async (req, res, next) => {
    try {
        if (isAdmin(req)) return next();
        const ids = [].concat(getIds(req) || []);
        if (ids.length === 0) return res.status(400).json({ message: 'No damage report specified.' });
        if (await ownsAllDamageReports(req.user?.id, ids)) return next();
        return res.status(403).json({ message: 'You do not have access to this damage report.' });
    } catch (err) {
        console.error('requireDamageOwner:', err);
        return res.status(500).json({ message: 'Authorization check failed.' });
    }
};

/** Middleware: req.params[param] must be the caller's own user id. */
const requireSelf = (param = 'userId') => (req, res, next) => {
    if (isAdmin(req) || (req.user?.id && req.params[param] === req.user.id)) return next();
    return res.status(403).json({ message: 'You can only access your own reports.' });
};

module.exports = { isAdmin, ownsAgency, ownsAllDamageReports, requireAgencyOwner, requireDamageOwner, requireSelf };
