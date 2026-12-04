const express = require('express');
const Router = express.Router();
const { verifyToken, verifyAgency } = require('../config/jwt');
const { requireAgencyOwner, requireDamageOwner } = require('../utils/damageAccess');
const {
    getAgencyDamageStats,
    getAgencyDamageList,
    getAgencyDamageDetail,
    updateAgencyDamageReport,
    bulkUpdateDamageStatus,
    recordDamageCharge,
    getRepeatOffenderVehicles,
    getAgencyDamageFilterOptions
} = require('../controllers/agencyDamageController');

// The agency in :agencyId must belong to the logged-in agency owner
const ownAgency = requireAgencyOwner('agencyId');
// The damage report(s) must belong to one of the logged-in owner's vehicles
const ownDamage = requireDamageOwner(req => req.params.damageId);
const ownDamageBulk = requireDamageOwner(req => Array.isArray(req.body?.damageIds) ? req.body.damageIds : []);

Router.get('/stats/:agencyId', verifyToken, verifyAgency, ownAgency, getAgencyDamageStats);
Router.get('/list/:agencyId', verifyToken, verifyAgency, ownAgency, getAgencyDamageList);
Router.get('/detail/:damageId', verifyToken, verifyAgency, ownDamage, getAgencyDamageDetail);
Router.patch('/update/:damageId', verifyToken, verifyAgency, ownDamage, updateAgencyDamageReport);
Router.patch('/bulk-update', verifyToken, verifyAgency, ownDamageBulk, bulkUpdateDamageStatus);
Router.post('/charge/:damageId', verifyToken, verifyAgency, ownDamage, recordDamageCharge);
Router.get('/repeat-vehicles/:agencyId', verifyToken, verifyAgency, ownAgency, getRepeatOffenderVehicles);
Router.get('/filter-options/:agencyId', verifyToken, verifyAgency, ownAgency, getAgencyDamageFilterOptions);

module.exports = Router;
