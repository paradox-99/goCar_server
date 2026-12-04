const pool = require('../config/db');
const { verifyFirebaseIdToken } = require('../config/firebaseAdmin');
const { createUserId, createAddressId, createAgencyId } = require('./createIDs');

const PHONE_RE = /^01\d{9}$/;              // Bangladeshi mobile: 11 digits starting with 01
const DATE_RE  = /^\d{4}-\d{2}-\d{2}$/;

const str = (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : String(v).trim());

/** Turn the Address component's value + free-text area into an address row. */
const toAddressRow = (address, area) => {
     const city      = address?.district || address?.city || null;
     const locality  = address?.upazilla || address?.area || str(area) || null;
     const keyArea   = address?.area && address?.upazilla ? address.area : null;
     const display   = [str(area), keyArea, address?.upazilla, city].filter(Boolean).join(', ') || 'Unknown';
     return {
          city: city ? String(city).slice(0, 30) : null,
          area: locality ? String(locality).slice(0, 150) : null,
          postcode: address?.postcode ? String(address.postcode).slice(0, 20) : null,
          latitude: Number(address?.lat || address?.latitude || 0),
          longitude: Number(address?.lon || address?.longitude || 0),
          display_name: display.slice(0, 250),
     };
};

/** Returns a list of human-readable problems with the submitted data. */
const validate = (owner, agency) => {
     const errors = [];
     const need = (cond, msg) => { if (!cond) errors.push(msg); };

     need(str(owner.name) && str(owner.name).length <= 30, 'Owner name is required (max 30 characters).');
     need(PHONE_RE.test(str(owner.phone)), 'Owner phone must be an 11-digit number starting with 01.');
     need(['male', 'female', 'other'].includes(str(owner.gender).toLowerCase()), 'Owner gender must be male, female or other.');
     need(/^\d{10,16}$/.test(str(owner.nid)), 'Owner NID must be 10–16 digits.');
     need(DATE_RE.test(str(owner.birthdate)), 'Owner date of birth is required.');
     need(owner.address && owner.address.district, 'Owner address (district) is required.');
     need(!owner.profilePicture || (typeof owner.profilePicture === 'string' && owner.profilePicture.length <= 250), 'Owner photo URL is too long.');

     need(str(agency.agencyName) && str(agency.agencyName).length <= 50, 'Agency name is required (max 50 characters).');
     need(PHONE_RE.test(str(agency.agencyPhone)), 'Agency phone must be an 11-digit number starting with 01.');
     need(!str(agency.agencyEmail) || (/^\S+@\S+\.\S+$/.test(str(agency.agencyEmail)) && str(agency.agencyEmail).length <= 70), 'Agency email is invalid.');
     need(str(agency.tradeLicense) && str(agency.tradeLicense).length <= 30, 'Trade license number is required (max 30 characters).');
     need(DATE_RE.test(str(agency.tradeLicenseExpiry)), 'Trade license expiry date is required.');
     if (DATE_RE.test(str(agency.tradeLicenseExpiry))) {
          need(new Date(agency.tradeLicenseExpiry) > new Date(), 'Trade license has already expired.');
     }
     need(/^\d{10,15}$/.test(str(agency.tin)), 'TIN must be 10–15 digits.');
     need(!str(agency.insuranceNumber) || str(agency.insuranceNumber).length <= 20, 'Insurance number is too long (max 20 characters).');
     need(agency.agencyAddress && agency.agencyAddress.district, 'Agency address (district) is required.');

     return errors;
};

/**
 * POST /api/agencyRoutes/createAgency
 * Body: { idToken, owner: {...}, agency: {...} }
 *
 * Creates the agency owner (role "agency") and the agency in one transaction.
 * The owner's email comes from the verified Firebase ID token, so nobody can
 * register an agency under someone else's email. New agencies start
 * unverified and inactive until an admin approves them.
 */
const createAgency = async (req, res) => {
     const { idToken, owner = {}, agency = {} } = req.body || {};

     if (typeof idToken !== 'string' || !idToken) {
          return res.status(401).json({ message: 'Please sign in again before submitting.' });
     }

     let email;
     try {
          const decoded = await verifyFirebaseIdToken(idToken);
          if (decoded.email_verified !== true) {
               return res.status(403).json({ code: 'EMAIL_NOT_VERIFIED', message: 'Please verify your email address first.' });
          }
          email = str(decoded.email).toLowerCase();
     } catch (error) {
          if (/FIREBASE_PROJECT_ID/.test(error.message)) {
               console.error('createAgency:', error.message);
               return res.status(500).json({ message: 'Authentication is not configured on the server.' });
          }
          return res.status(401).json({ message: 'Your sign-in has expired. Please sign in again.' });
     }
     if (!email) return res.status(401).json({ message: 'This sign-in has no email address.' });

     const errors = validate(owner, agency);
     if (errors.length) {
          return res.status(400).json({ message: errors[0], errors });
     }

     const client = await pool.connect();
     try {
          // One account per email across customers, agency owners, admins and drivers
          const existing = await client.query(
               `SELECT 1 FROM users WHERE LOWER(email) = $1
                UNION ALL SELECT 1 FROM driver_info WHERE LOWER(email) = $1
                LIMIT 1`,
               [email]
          );
          if (existing.rowCount > 0) {
               return res.status(409).json({ message: 'An account with this email already exists. Please sign in instead.' });
          }

          const agencyEmail = str(agency.agencyEmail).toLowerCase() || email;
          const dup = await client.query(
               `SELECT 1 FROM agencies WHERE LOWER(email) = $1 OR phone_number = $2 OR license = $3 OR tin = $4 LIMIT 1`,
               [agencyEmail, str(agency.agencyPhone), str(agency.tradeLicense), str(agency.tin)]
          );
          if (dup.rowCount > 0) {
               return res.status(409).json({ message: 'An agency with this email, phone, trade license or TIN is already registered.' });
          }

          const ownerId = createUserId();
          const agencyId = createAgencyId();
          const ownerAddressId = createAddressId();
          const agencyAddressId = createAddressId() + 'A'; // distinct even when generated in the same millisecond
          const ownerAddr = toAddressRow(owner.address, owner.area);
          const agencyAddr = toAddressRow(agency.agencyAddress, agency.agencyArea);

          await client.query('BEGIN');

          const addressSql = `INSERT INTO address (address_id, city, area, postcode, latitude, longitude, display_name)
                              VALUES ($1, $2, $3, $4, $5, $6, $7)`;
          await client.query(addressSql, [ownerAddressId, ownerAddr.city, ownerAddr.area, ownerAddr.postcode, ownerAddr.latitude, ownerAddr.longitude, ownerAddr.display_name]);
          await client.query(addressSql, [agencyAddressId, agencyAddr.city, agencyAddr.area, agencyAddr.postcode, agencyAddr.latitude, agencyAddr.longitude, agencyAddr.display_name]);

          await client.query(
               `INSERT INTO users (user_id, address_id, name, email, phone, gender, nid, dob, photo, userrole, verified, accountstatus, created_at)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'agency', false, 'Active', now())`,
               [ownerId, ownerAddressId, str(owner.name), email, str(owner.phone), str(owner.gender).toLowerCase(), str(owner.nid), owner.birthdate, owner.profilePicture || null]
          );

          await client.query(
               `INSERT INTO agencies (agency_id, address_id, owner_id, agency_name, phone_number, email, cars, bikes,
                                      license, tin, insurancenumber, tradelicenseexpire, status, verified, created_at)
                VALUES ($1, $2, $3, $4, $5, $6, 0, 0, $7, $8, $9, $10, 'Inactive', false, now())`,
               [agencyId, agencyAddressId, ownerId, str(agency.agencyName), str(agency.agencyPhone), agencyEmail,
                str(agency.tradeLicense), str(agency.tin), str(agency.insuranceNumber) || null, agency.tradeLicenseExpiry]
          );

          await client.query('COMMIT');
          return res.status(201).json({
               message: 'Agency registered. An admin will review your documents before the agency goes live.',
               agency_id: agencyId,
               owner_id: ownerId,
          });
     } catch (error) {
          await client.query('ROLLBACK').catch(() => {});
          console.error('createAgency:', error);
          return res.status(500).json({ message: 'Could not register the agency. Please try again.' });
     } finally {
          client.release();
     }
};

module.exports = { createAgency };
