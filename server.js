/**
 * Oneda Studio - Standalone Web & Upload Server (Zero Dependencies)
 * Serves dashboard assets and handles multipart image uploads directly.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const https = require('https');

const PORT = process.env.PORT || 8086;
const APP_DIR = __dirname;
const IMAGES_DIR = path.join(APP_DIR, 'images');

// Ensure images directory exists
if (!fs.existsSync(IMAGES_DIR)) {
    fs.mkdirSync(IMAGES_DIR, { recursive: true });
}

// MIME types
const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.JPG': 'image/jpeg',
    '.png': 'image/png',
    '.PNG': 'image/png',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
    '.ttf': 'font/ttf'
};

// Helper to rebuild image map
function updateImageMap() {
    try {
        const files = fs.readdirSync(IMAGES_DIR);
        const imageMap = {};
        files.forEach(f => {
            const ext = path.extname(f);
            const base = path.basename(f, ext).trim().toUpperCase();
            imageMap[base] = f;
            const stripped = base.replace(/[A-Z]+$/, '').trim();
            if (stripped && !imageMap[stripped]) {
                imageMap[stripped] = f;
            }
        });

        fs.writeFileSync(path.join(APP_DIR, 'image_map.json'), JSON.stringify(imageMap, null, 2), 'utf-8');

        // Update data.js if exists
        const productsJsonPath = path.join(APP_DIR, 'products.json');
        if (fs.existsSync(productsJsonPath)) {
            const products = JSON.parse(fs.readFileSync(productsJsonPath, 'utf-8'));
            products.forEach(p => {
                const codeU = p.code ? p.code.toUpperCase() : '';
                const baseU = p.baseCode ? p.baseCode.toUpperCase() : '';
                const match = imageMap[codeU] || imageMap[baseU];
                if (match) {
                    p.image = `images/${match}`;
                    p.hasImage = true;
                }
            });
            fs.writeFileSync(path.join(APP_DIR, 'data.js'), `const IMAGE_MAP = ${JSON.stringify(imageMap, null, 2)};\n\nconst PRODUCTS_DATA = ${JSON.stringify(products, null, 2)};\n`, 'utf-8');
        }

        console.log(`[ImageMap] Atualizado com ${Object.keys(imageMap).length} chaves.`);
        return imageMap;
    } catch (e) {
        console.error('[ImageMap Error]', e);
        return {};
    }
}

// Multipart Form Parser
function parseMultipart(buffer, boundary) {
    const boundaryBuffer = Buffer.from('--' + boundary);
    const parts = [];
    let start = 0;

    while (start < buffer.length) {
        const boundaryIdx = buffer.indexOf(boundaryBuffer, start);
        if (boundaryIdx === -1) break;

        const nextBoundaryIdx = buffer.indexOf(boundaryBuffer, boundaryIdx + boundaryBuffer.length);
        if (nextBoundaryIdx === -1) break;

        const partBuffer = buffer.slice(boundaryIdx + boundaryBuffer.length, nextBoundaryIdx);
        start = nextBoundaryIdx;

        // Find header end (\r\n\r\n)
        const headerEnd = partBuffer.indexOf('\r\n\r\n');
        if (headerEnd === -1) continue;

        const headerStr = partBuffer.slice(0, headerEnd).toString('utf-8');
        let body = partBuffer.slice(headerEnd + 4);

        // Strip trailing \r\n
        if (body.length >= 2 && body[body.length - 2] === 13 && body[body.length - 1] === 10) {
            body = body.slice(0, body.length - 2);
        }

        const match = headerStr.match(/name="([^"]+)"(?:;\s*filename="([^"]+)")?/);
        if (match) {
            parts.push({
                name: match[1],
                filename: match[2] || null,
                data: body
            });
        }
    }

    return parts;
}

const server = http.createServer((req, res) => {
    // Enable CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }

    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    let pathname = decodeURIComponent(parsedUrl.pathname);

    // API: Upload Images
    if (req.method === 'POST' && pathname === '/api/upload-images') {
        const contentType = req.headers['content-type'] || '';
        if (!contentType.includes('multipart/form-data')) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Content-Type deve ser multipart/form-data' }));
            return;
        }

        const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
        if (!boundaryMatch) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Boundary de multipart ausente' }));
            return;
        }
        const boundary = boundaryMatch[1] || boundaryMatch[2];

        const chunks = [];
        req.on('data', chunk => chunks.push(chunk));
        req.on('end', () => {
            const buffer = Buffer.concat(chunks);
            const parts = parseMultipart(buffer, boundary);
            const savedFiles = [];

            parts.forEach(part => {
                if (part.filename && part.data && part.data.length > 0) {
                    const cleanFilename = path.basename(part.filename).replace(/[^a-zA-Z0-9._-]/g, '_');
                    const targetPath = path.join(IMAGES_DIR, cleanFilename);
                    fs.writeFileSync(targetPath, part.data);
                    savedFiles.push({
                        name: cleanFilename,
                        size: part.data.length,
                        url: `images/${cleanFilename}`
                    });
                    console.log(`[Upload] Imagem salva: ${cleanFilename} (${part.data.length} bytes)`);
                }
            });

            if (savedFiles.length > 0) {
                updateImageMap();
            }

            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
                success: true,
                message: `${savedFiles.length} imagem(ns) enviada(s) com sucesso!`,
                files: savedFiles
            }));
        });
        return;
    }

    // Serve Static Files
    if (pathname === '/' || pathname === '') {
        pathname = '/index.html';
    }

    const filePath = path.join(APP_DIR, pathname);

    // Security check: ensure path is within APP_DIR
    if (!filePath.startsWith(APP_DIR)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('403 Forbidden');
        return;
    }

    fs.stat(filePath, (err, stats) => {
        if (err || !stats.isFile()) {
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end('404 Not Found');
            return;
        }

        const ext = path.extname(filePath);
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';

        res.writeHead(200, {
            'Content-Type': contentType,
            'Content-Length': stats.size,
            'Cache-Control': ext.match(/\.(jpg|jpeg|png|gif|webp)$/i) ? 'public, max-age=86400' : 'no-cache'
        });

        const stream = fs.createReadStream(filePath);
        stream.pipe(res);
    });
});

server.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`  Oneda Studio Server rodando em http://localhost:${PORT}`);
    console.log(`  Upload de imagens ativo em POST /api/upload-images`);
    console.log(`=======================================================`);
    updateImageMap();
});
