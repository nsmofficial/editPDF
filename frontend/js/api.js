/**
 * API service for communicating with the PDF Editor backend.
 */
import { CONFIG } from './config.js';

/**
 * Upload a PDF file and get extracted text elements.
 * @param {File} file - The PDF file to upload
 * @returns {Promise<Object>} - Extraction response
 */
export async function uploadPdf(file) {
    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${CONFIG.API_BASE_URL}/upload`, {
        method: 'POST',
        body: formData
    });

    if (!response.ok) {
        const error = await response.json().catch(() => ({ message: 'Upload failed' }));
        throw new Error(error.message || 'Failed to upload PDF');
    }

    return response.json();
}

/**
 * Apply edits to a PDF document.
 * @param {string} documentId - The document ID
 * @param {Array} edits - Array of edit objects
 * @returns {Promise<Blob>} - Modified PDF as blob
 */
export async function applyEdits(documentId, edits) {
    const response = await fetch(`${CONFIG.API_BASE_URL}/edit`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            documentId: documentId,
            edits: edits
        })
    });

    if (!response.ok) {
        throw new Error('Failed to apply edits');
    }

    return response.blob();
}

/**
 * Download the original PDF.
 * @param {string} documentId - The document ID
 * @returns {Promise<Blob>} - PDF as blob
 */
export async function downloadOriginal(documentId) {
    const response = await fetch(`${CONFIG.API_BASE_URL}/download/${documentId}`);

    if (!response.ok) {
        throw new Error('Failed to download PDF');
    }

    return response.blob();
}

/**
 * Delete a document from the server.
 * @param {string} documentId - The document ID
 */
export async function deleteDocument(documentId) {
    await fetch(`${CONFIG.API_BASE_URL}/${documentId}`, {
        method: 'DELETE'
    });
}

/**
 * Check if backend is available.
 * @returns {Promise<boolean>}
 */
export async function checkHealth() {
    try {
        const response = await fetch(`${CONFIG.API_BASE_URL}/health`);
        return response.ok;
    } catch {
        return false;
    }
}
