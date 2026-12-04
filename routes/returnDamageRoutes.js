const express = require('express');
const Router = express.Router();
const { verifyToken, verifyRole } = require('../config/jwt');
const { requireAgencyOwner, requireDamageOwner, requireSelf } = require('../utils/damageAccess');
const { createPickup, createReturn, reportDamage, createUserDamageReport, getUserDamageReports, getAgencyDamageReports, updateDamageStatus } = require('../controllers/returnDamageController');

Router.post('/pickup', verifyToken, createPickup);
Router.post('/return', verifyToken, createReturn);

// Driver / agency / admin report (controller checks they are tied to the booking)
Router.post('/damage', verifyToken, verifyRole(['driver', 'agency', 'admin']), reportDamage);
// Customer report for their own running booking
Router.post('/user-damage', verifyToken, verifyRole(['user']), createUserDamageReport);

Router.get('/user-reports/:userId', verifyToken, requireSelf('userId'), getUserDamageReports);
Router.get('/agency-reports/:agencyId', verifyToken, verifyRole(['agency', 'admin']), requireAgencyOwner('agencyId'), getAgencyDamageReports);
Router.patch(
    '/damage-status/:damageId',
    verifyToken,
    verifyRole(['agency', 'admin']),
    requireDamageOwner(req => req.params.damageId),
    updateDamageStatus
);

module.exports = Router;
