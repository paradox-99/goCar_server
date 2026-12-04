/**
 * ImgBB image upload helper.
 *
 * Uploads an image Buffer to ImgBB (https://api.imgbb.com) from the server,
 * so the API key never reaches the browser.
 *
 * Requires IMGBB_API_KEY in the environment.
 */

const IMGBB_UPLOAD_URL = 'https://api.imgbb.com/1/upload';

/**
 * Upload an image Buffer to ImgBB.
 *
 * @param {Buffer} buffer - Raw image bytes
 * @param {string} [name] - Optional file name (without extension) stored on ImgBB
 * @returns {Promise<string>} Resolves to the public image URL
 */
async function uploadBufferToImgbb(buffer, name) {
    const apiKey = process.env.IMGBB_API_KEY;
    if (!apiKey) {
        throw new Error('IMGBB_API_KEY is not configured on the server.');
    }

    const body = new URLSearchParams();
    body.append('image', buffer.toString('base64'));
    if (name) body.append('name', name);

    const res = await fetch(`${IMGBB_UPLOAD_URL}?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        body,
    });

    let json;
    try {
        json = await res.json();
    } catch {
        throw new Error(`ImgBB returned an invalid response (HTTP ${res.status}).`);
    }

    if (!res.ok || !json?.success) {
        const reason = json?.error?.message || `HTTP ${res.status}`;
        throw new Error(`ImgBB upload failed: ${reason}`);
    }

    return json.data.url;
}

module.exports = { uploadBufferToImgbb };
