const path = require('path');
const { uploadBufferToImgbb } = require('../config/imgbb');

const ALLOWED_MIME_TYPES = new Set([
    'image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif',
]);

/** Keep only characters that are safe in an ImgBB image name. */
const sanitize = (str) => String(str).replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');

/**
 * POST /api/uploadRoutes/upload
 * Body   : raw binary (the image file)
 * Headers: Content-Type (image MIME), X-File-Name, X-Folder (optional name prefix)
 * Returns: { fileUrl }
 *
 * The server receives the file and uploads it to ImgBB, so the ImgBB API key
 * stays on the server.
 */
const uploadFile = async (req, res) => {
    try {
        const contentType = (req.headers['content-type'] || '').split(';')[0].trim();
        // The browser sends the name URI-encoded (headers must be ASCII)
        let fileName = req.headers['x-file-name'] || 'upload';
        try { fileName = decodeURIComponent(fileName); } catch { /* keep as sent */ }
        const folder      = req.headers['x-folder']    || 'uploads';

        if (!ALLOWED_MIME_TYPES.has(contentType)) {
            return res.status(400).json({ message: 'Unsupported file type. Only JPEG, PNG, WebP and GIF are accepted.' });
        }

        const buffer = req.body; // Buffer provided by express.raw()
        if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
            return res.status(400).json({ message: 'Empty file body.' });
        }

        const baseName = sanitize(path.parse(fileName).name) || 'image';
        const name     = `${sanitize(folder) || 'uploads'}-${Date.now()}-${baseName}`.slice(0, 100);

        const fileUrl = await uploadBufferToImgbb(buffer, name);
        res.json({ fileUrl });
    } catch (err) {
        console.error('uploadFile:', err);
        res.status(500).json({ message: 'Upload failed: ' + err.message });
    }
};

module.exports = { uploadFile };
