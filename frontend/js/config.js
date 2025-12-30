/**
 * Configuration constants for the PDF Editor application.
 */
export const CONFIG = {
    API_BASE_URL: 'http://localhost:8080/api/pdf',

    // PDF.js configuration
    PDFJS_WORKER_URL: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.379/pdf.worker.min.mjs',

    // Default zoom settings
    DEFAULT_ZOOM: 1.0,
    MIN_ZOOM: 0.5,
    MAX_ZOOM: 3.0,
    ZOOM_STEP: 0.25,

    // Toast notification duration (ms)
    TOAST_DURATION: 4000,

    // Text length change threshold for warning (%)
    LENGTH_WARNING_THRESHOLD: 20
};

/**
 * Application state management.
 */
export const state = {
    documentId: null,
    fileName: null,
    pdfDocument: null,
    pageCount: 0,
    currentPage: 1,
    zoom: CONFIG.DEFAULT_ZOOM,
    textElements: new Map(), // page -> elements
    pendingEdits: [],        // list of edit objects
    isLoading: false
};

/**
 * Reset application state.
 */
export function resetState() {
    state.documentId = null;
    state.fileName = null;
    state.pdfDocument = null;
    state.pageCount = 0;
    state.currentPage = 1;
    state.zoom = CONFIG.DEFAULT_ZOOM;
    state.textElements.clear();
    state.pendingEdits = [];
    state.isLoading = false;
}
