/**
 * Main Application Entry Point
 * Wires together all modules and handles the application flow.
 */
import { CONFIG, state, resetState } from './config.js';
import * as api from './api.js';
import * as ui from './ui.js';
import * as pdfViewer from './pdfViewer.js';

/**
 * Initialize the application.
 */
async function init() {
    console.log('PDF Editor initializing...');

    // Initialize PDF.js
    await pdfViewer.initPdfJs();

    // Setup event listeners
    setupEventListeners();

    // Check backend health (optional)
    checkBackendHealth();

    console.log('PDF Editor ready');
}

/**
 * Setup all event listeners.
 */
function setupEventListeners() {
    // File upload
    const fileInput = ui.getElement('file-input');
    if (fileInput) {
        fileInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (file) await handleFileUpload(file);
        });
    }

    // Drag and drop
    const uploadContainer = document.querySelector('.upload-container');
    if (uploadContainer) {
        ui.setupDragDrop(uploadContainer, handleFileUpload);
    }

    // Zoom controls
    ui.getElement('zoom-in-btn')?.addEventListener('click', () => handleZoom(true));
    ui.getElement('zoom-out-btn')?.addEventListener('click', () => handleZoom(false));

    // Page navigation
    ui.getElement('prev-page-btn')?.addEventListener('click', () => handlePageNav(-1));
    ui.getElement('next-page-btn')?.addEventListener('click', () => handlePageNav(1));

    // Apply edits
    ui.getElement('apply-edits-btn')?.addEventListener('click', handleApplyEdits);

    // Download
    ui.getElement('download-btn')?.addEventListener('click', handleDownload);

    // Clear edits
    ui.getElement('clear-edits-btn')?.addEventListener('click', handleClearEdits);

    // Close document
    ui.getElement('close-btn')?.addEventListener('click', handleCloseDocument);

    // Scroll tracking for current page
    const viewer = ui.getElement('pdf-viewer');
    if (viewer) {
        viewer.addEventListener('scroll', () => {
            const currentPage = pdfViewer.getCurrentVisiblePage(viewer);
            if (currentPage !== state.currentPage) {
                state.currentPage = currentPage;
                ui.updatePageInfo(currentPage, state.pageCount);
            }
        });
    }
}

/**
 * Check if backend is available.
 */
async function checkBackendHealth() {
    const isHealthy = await api.checkHealth();
    if (!isHealthy) {
        ui.showToast('Backend server not responding. Please start the backend.', 'warning');
    }
}

/**
 * Handle file upload.
 */
async function handleFileUpload(file) {
    if (!file) return;

    // Validate file type
    if (file.type !== 'application/pdf') {
        ui.showToast('Please select a PDF file', 'error');
        return;
    }

    // Validate file size
    if (file.size > 50 * 1024 * 1024) {
        ui.showToast('File is too large. Maximum size is 50MB.', 'error');
        return;
    }

    ui.showLoading('Uploading and analyzing PDF...');
    state.isLoading = true;

    try {
        // Upload to backend and get text extraction
        const response = await api.uploadPdf(file);

        if (!response.success) {
            throw new Error(response.errorMessage || 'Failed to process PDF');
        }

        // Store state
        state.documentId = response.documentId;
        state.fileName = response.fileName || file.name;
        state.pageCount = response.pageCount;

        // Store text elements per page
        if (response.textElements) {
            Object.entries(response.textElements).forEach(([page, elements]) => {
                state.textElements.set(parseInt(page), elements);
            });
        }

        // Show warnings if any
        if (response.warnings && response.warnings.length > 0) {
            response.warnings.forEach(warning => {
                ui.showToast(warning, 'warning');
            });
        }

        // Load PDF for viewing
        ui.showLoading('Rendering PDF...');
        state.pdfDocument = await pdfViewer.loadPdfFromFile(file);

        // Render pages
        await renderDocument();

        // Switch to editor view
        ui.showEditorScreen();
        ui.updateDocumentName(state.fileName);
        ui.updatePageInfo(1, state.pageCount);
        ui.setDownloadEnabled(true);

        ui.showToast('PDF loaded successfully!', 'success');

    } catch (error) {
        console.error('Upload failed:', error);
        ui.showToast(error.message || 'Failed to upload PDF', 'error');
    } finally {
        ui.hideLoading();
        state.isLoading = false;
    }
}

/**
 * Render the PDF document with text overlays.
 */
async function renderDocument() {
    const viewer = ui.getElement('pdf-viewer');
    if (!viewer || !state.pdfDocument) return;

    // Render all pages
    const pages = await pdfViewer.renderAllPages(
        state.pdfDocument,
        state.zoom,
        viewer
    );

    // Add text overlays for each page using PDF.js extracted text
    pages.forEach(pageInfo => {
        // Use text elements extracted by PDF.js (from pageInfo)
        const textElements = pageInfo.textElements || [];

        // Store in state for later use
        state.textElements.set(pageInfo.pageNumber, textElements);

        pdfViewer.createTextOverlay(
            textElements,
            pageInfo.textLayerDiv,
            pageInfo.viewport,
            handleTextClick
        );
    });

    // Re-apply edit markers
    state.pendingEdits.forEach(edit => {
        if (edit.elementId) {
            pdfViewer.markElementAsEdited(edit.elementId);
        }
    });
}

/**
 * Handle text element click.
 */
function handleTextClick(element, domElement) {
    // Show edit modal
    ui.showTextEditorModal(element.text, (newText) => {
        if (newText === element.text) return;

        // Create edit object
        const edit = {
            elementId: element.id,
            page: element.pageNumber,
            oldText: element.text,
            newText: newText,
            x: element.x,
            y: element.y,
            font: element.fontName,
            fontSize: element.fontSize,
            width: element.width,
            height: element.height
        };

        // Check if we already have an edit for this element
        const existingIndex = state.pendingEdits.findIndex(e => e.elementId === element.id);
        if (existingIndex >= 0) {
            // Update existing edit
            if (newText === element.originalText || newText === element.text) {
                // Revert to original - remove edit
                state.pendingEdits.splice(existingIndex, 1);
                pdfViewer.unmarkElementAsEdited(element.id);
            } else {
                state.pendingEdits[existingIndex] = edit;
            }
        } else {
            // Add new edit
            state.pendingEdits.push(edit);
            pdfViewer.markElementAsEdited(element.id);
        }

        // Update UI
        updateEditsUI();
    });
}

/**
 * Update edits UI.
 */
function updateEditsUI() {
    ui.updateEditCount(state.pendingEdits.length);
    ui.renderEditsList(state.pendingEdits, handleRemoveEdit);
}

/**
 * Handle removing an edit.
 */
function handleRemoveEdit(index) {
    const edit = state.pendingEdits[index];
    if (edit && edit.elementId) {
        pdfViewer.unmarkElementAsEdited(edit.elementId);
    }
    state.pendingEdits.splice(index, 1);
    updateEditsUI();
}

/**
 * Handle clearing all edits.
 */
function handleClearEdits() {
    pdfViewer.clearAllEditMarkers();
    state.pendingEdits = [];
    updateEditsUI();
    ui.showToast('All edits cleared', 'info');
}

/**
 * Handle zoom.
 */
async function handleZoom(zoomIn) {
    const step = zoomIn ? CONFIG.ZOOM_STEP : -CONFIG.ZOOM_STEP;
    const newZoom = Math.min(CONFIG.MAX_ZOOM, Math.max(CONFIG.MIN_ZOOM, state.zoom + step));

    if (newZoom !== state.zoom) {
        state.zoom = newZoom;
        ui.updateZoomDisplay(state.zoom);

        // Re-render at new zoom
        await renderDocument();
    }
}

/**
 * Handle page navigation.
 */
function handlePageNav(delta) {
    const newPage = Math.min(state.pageCount, Math.max(1, state.currentPage + delta));

    if (newPage !== state.currentPage) {
        state.currentPage = newPage;
        ui.updatePageInfo(newPage, state.pageCount);

        const viewer = ui.getElement('pdf-viewer');
        if (viewer) {
            pdfViewer.scrollToPage(viewer, newPage);
        }
    }
}

/**
 * Handle applying edits.
 */
async function handleApplyEdits() {
    if (state.pendingEdits.length === 0) {
        ui.showToast('No edits to apply', 'info');
        return;
    }

    ui.showLoading('Applying edits to PDF...');

    try {
        const modifiedPdf = await api.applyEdits(state.documentId, state.pendingEdits);

        // Trigger download
        const filename = state.fileName.replace('.pdf', '_edited.pdf');
        ui.downloadBlob(modifiedPdf, filename);

        ui.showToast(`Edits applied! Downloading ${filename}`, 'success');

        // Clear edits after successful apply
        handleClearEdits();

    } catch (error) {
        console.error('Failed to apply edits:', error);
        ui.showToast('Failed to apply edits. Please try again.', 'error');
    } finally {
        ui.hideLoading();
    }
}

/**
 * Handle download (original or if no edits).
 */
async function handleDownload() {
    if (state.pendingEdits.length > 0) {
        // If there are pending edits, apply them first
        await handleApplyEdits();
    } else {
        // Download original
        ui.showLoading('Preparing download...');

        try {
            const pdf = await api.downloadOriginal(state.documentId);
            ui.downloadBlob(pdf, state.fileName);
            ui.showToast('Download started!', 'success');
        } catch (error) {
            console.error('Download failed:', error);
            ui.showToast('Failed to download PDF', 'error');
        } finally {
            ui.hideLoading();
        }
    }
}

/**
 * Handle closing the document.
 */
async function handleCloseDocument() {
    // Confirm if there are pending edits
    if (state.pendingEdits.length > 0) {
        if (!confirm('You have unsaved edits. Are you sure you want to close?')) {
            return;
        }
    }

    // Clean up on server
    if (state.documentId) {
        try {
            await api.deleteDocument(state.documentId);
        } catch (e) {
            // Ignore cleanup errors
        }
    }

    // Reset state
    resetState();

    // Clear viewer
    const viewer = ui.getElement('pdf-viewer');
    if (viewer) viewer.innerHTML = '';

    // Reset file input
    const fileInput = ui.getElement('file-input');
    if (fileInput) fileInput.value = '';

    // Update UI
    ui.showUploadScreen();
    ui.updateDocumentName('');
    ui.updateEditCount(0);
    ui.updateZoomDisplay(CONFIG.DEFAULT_ZOOM);
    ui.setDownloadEnabled(false);
    ui.renderEditsList([], () => { });
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
