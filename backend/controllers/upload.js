const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const multer = require('multer');

const MAX_FILES = 8;
const MAX_SIZE = 5 * 1024 * 1024; // 5 MB por imagem
const FOLDERS = ['products', 'stores', 'avatars'];
const ROOT = path.join(__dirname, '..', 'public', 'uploads');

// Ficheiros ficam em memória até confirmarmos que são mesmo imagens
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_SIZE, files: MAX_FILES },
}).array('images', MAX_FILES);

/** Detecta o tipo real pelos primeiros bytes (não confiar no nome nem no mimetype enviado). */
function sniff(buf) {
    if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
    if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
    if (buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
    return null;
}

// POST /uploads/:folder  (multipart, campo "images")
exports.uploadImages = (req, res) => {
    const folder = req.params.folder;
    if (!FOLDERS.includes(folder)) return res.status(400).json({ message: 'Destino inválido.' });

    upload(req, res, async (err) => {
        if (err) {
            const message = err.code === 'LIMIT_FILE_SIZE' ? 'Cada imagem pode ter no máximo 5 MB.'
                : err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE' ? `Máximo de ${MAX_FILES} imagens de cada vez.`
                : 'Erro ao receber as imagens.';
            return res.status(400).json({ message });
        }
        const files = req.files || [];
        if (!files.length) return res.status(400).json({ message: 'Nenhuma imagem enviada.' });

        const typed = files.map((f) => ({ f, ext: sniff(f.buffer) }));
        const bad = typed.find((t) => !t.ext);
        if (bad) return res.status(400).json({ message: `"${bad.f.originalname}" não é uma imagem JPG, PNG ou WebP.` });

        try {
            const dir = path.join(ROOT, folder);
            await fs.mkdir(dir, { recursive: true });
            const urls = [];
            for (const { f, ext } of typed) {
                const name = `${req.user.id}-${Date.now().toString(36)}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
                await fs.writeFile(path.join(dir, name), f.buffer);
                urls.push(`/uploads/${folder}/${name}`);
            }
            res.status(201).json({ urls });
        } catch (e) {
            console.error('Erro ao guardar imagens:', e);
            res.status(500).json({ message: 'Erro ao guardar as imagens.' });
        }
    });
};
