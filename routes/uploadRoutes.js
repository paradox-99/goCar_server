const express = require('express');
const Router = express.Router();
const { verifyToken } = require('../config/jwt');
const { uploadFile } = require('../controllers/uploadController');

// Server-proxied upload: browser sends raw binary → server uploads it to ImgBB
// express.raw() parses the request body as a Buffer regardless of Content-Type
Router.post(
    '/upload',
    verifyToken,
    express.raw({ type: '*/*', limit: '10mb' }),
    uploadFile
);

module.exports = Router;
