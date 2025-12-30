/**
 * PDF Editor Backend Server (Node.js)
 * Uses pdf-lib for PDF manipulation
 */

const express = require('express');
const multer = require('multer');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');
const { PDFDocument, rgb, StandardFonts } = require('pdf-lib');

const app = express();
const PORT = 8080;

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadDir = path.join(__dirname, 'uploads');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const docId = uuidv4();
        cb(null, `${docId}.pdf`);
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
    fileFilter: (req, file, cb) => {
        if (file.mimetype === 'application/pdf') {
            cb(null, true);
        } else {
            cb(new Error('Only PDF files are allowed'));
        }
    }
});

// Middleware
app.use(cors({
    origin: ['http://localhost:3000', 'http://127.0.0.1:3000'],
    credentials: true
}));
app.use(express.json());

// In-memory document store
const documentStore = new Map();

/**
 * Health check endpoint
 */
app.get('/api/pdf/health', (req, res) => {
    res.send('PDF Editor Backend is running');
});

/**
 * Upload PDF and extract text
 */
app.post('/api/pdf/upload', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                success: false,
                errorMessage: 'No file provided'
            });
        }

        const documentId = path.basename(req.file.filename, '.pdf');
        const filePath = req.file.path;

        // Read and parse PDF
        const pdfBytes = fs.readFileSync(filePath);
        const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });

        const pageCount = pdfDoc.getPageCount();
        const warnings = [];

        // Extract basic text info (pdf-lib has limited text extraction)
        // We'll send page dimensions for the frontend to use PDF.js for rendering
        const pageInfo = {};
        for (let i = 0; i < pageCount; i++) {
            const page = pdfDoc.getPage(i);
            const { width, height } = page.getSize();
            pageInfo[i + 1] = {
                width,
                height,
                textElements: [] // Frontend will use PDF.js for text extraction
            };
        }

        // Store document info
        documentStore.set(documentId, {
            filePath,
            fileName: req.file.originalname,
            pageCount,
            uploadTime: Date.now()
        });

        // Note: pdf-lib doesn't have built-in text extraction
        // The frontend uses PDF.js for text layer rendering
        warnings.push('Text selection powered by PDF.js on the frontend.');

        res.json({
            success: true,
            documentId,
            fileName: req.file.originalname,
            pageCount,
            textElements: pageInfo,
            warnings
        });

    } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({
            success: false,
            errorMessage: error.message || 'Failed to process PDF'
        });
    }
});

/**
 * Apply text edits to PDF
 */
app.post('/api/pdf/edit', async (req, res) => {
    try {
        const { documentId, edits } = req.body;

        if (!documentId || !documentStore.has(documentId)) {
            return res.status(404).json({ error: 'Document not found' });
        }

        const docInfo = documentStore.get(documentId);
        const pdfBytes = fs.readFileSync(docInfo.filePath);
        const pdfDoc = await PDFDocument.load(pdfBytes);

        // Embed a standard font
        const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

        // Apply each edit as an overlay
        for (const edit of edits) {
            const pageIndex = edit.page - 1;
            if (pageIndex < 0 || pageIndex >= pdfDoc.getPageCount()) continue;

            const page = pdfDoc.getPage(pageIndex);
            const { height } = page.getSize();

            // PDF coordinates are from bottom-left
            const fontSize = edit.fontSize || 12;
            const pdfY = height - edit.y;

            // Draw white rectangle to cover old text
            page.drawRectangle({
                x: edit.x - 2,
                y: pdfY - fontSize * 0.3,
                width: (edit.width || 100) + 4,
                height: fontSize * 1.4,
                color: rgb(1, 1, 1) // White
            });

            // Draw new text
            page.drawText(edit.newText, {
                x: edit.x,
                y: pdfY,
                size: fontSize,
                font: font,
                color: rgb(0, 0, 0) // Black
            });
        }

        // Save modified PDF
        const modifiedPdfBytes = await pdfDoc.save();

        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'attachment; filename="edited_document.pdf"');
        res.send(Buffer.from(modifiedPdfBytes));

    } catch (error) {
        console.error('Edit error:', error);
        res.status(500).json({ error: 'Failed to apply edits' });
    }
});

/**
 * Download original PDF
 */
app.get('/api/pdf/download/:documentId', (req, res) => {
    const { documentId } = req.params;

    if (!documentStore.has(documentId)) {
        return res.status(404).json({ error: 'Document not found' });
    }

    const docInfo = documentStore.get(documentId);
    res.download(docInfo.filePath, docInfo.fileName);
});

/**
 * Delete document
 */
app.delete('/api/pdf/:documentId', (req, res) => {
    const { documentId } = req.params;

    if (documentStore.has(documentId)) {
        const docInfo = documentStore.get(documentId);
        try {
            fs.unlinkSync(docInfo.filePath);
        } catch (e) {
            // Ignore deletion errors
        }
        documentStore.delete(documentId);
    }

    res.status(204).send();
});

// Error handling middleware
app.use((error, req, res, next) => {
    console.error('Server error:', error);
    res.status(500).json({
        error: 'Internal server error',
        message: error.message
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`\n🚀 PDF Editor Backend running at http://localhost:${PORT}`);
    console.log(`   Health check: http://localhost:${PORT}/api/pdf/health\n`);
});
