/**
 * PDF Viewer module using PDF.js
 */
import { CONFIG, state } from './config.js';

// PDF.js library reference
let pdfjsLib = null;

/**
 * Initialize PDF.js library.
 */
export async function initPdfJs() {
    // Import PDF.js
    pdfjsLib = await import('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.0.379/pdf.min.mjs');
    pdfjsLib.GlobalWorkerOptions.workerSrc = CONFIG.PDFJS_WORKER_URL;
    console.log('PDF.js initialized');
}

/**
 * Load a PDF document from file.
 * @param {File} file - PDF file to load
 * @returns {Promise<PDFDocumentProxy>}
 */
export async function loadPdfFromFile(file) {
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdfDocument = await loadingTask.promise;
    return pdfDocument;
}

/**
 * Load a PDF document from blob.
 * @param {Blob} blob - PDF blob
 * @returns {Promise<PDFDocumentProxy>}
 */
export async function loadPdfFromBlob(blob) {
    const arrayBuffer = await blob.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdfDocument = await loadingTask.promise;
    return pdfDocument;
}

/**
 * Extract text content from a PDF page using PDF.js
 * @param {PDFPageProxy} page - PDF.js page object
 * @param {number} pageNumber - Page number (1-based)
 * @returns {Promise<Array>} - Array of text elements with positions
 */
export async function extractTextFromPage(page, pageNumber) {
    const textContent = await page.getTextContent();
    const viewport = page.getViewport({ scale: 1.0 });
    const textElements = [];

    textContent.items.forEach((item, index) => {
        if (item.str && item.str.trim()) {
            // Get transform matrix
            const tx = item.transform;

            // Calculate position (PDF coordinates are from bottom-left)
            const x = tx[4];
            const y = tx[5];
            const fontSize = Math.sqrt(tx[0] * tx[0] + tx[1] * tx[1]);

            // Estimate width based on text length and font size
            const width = item.width || (item.str.length * fontSize * 0.6);
            const height = item.height || fontSize;

            textElements.push({
                id: `text-${pageNumber}-${index}`,
                pageNumber: pageNumber,
                text: item.str,
                x: x,
                y: y,
                width: width,
                height: height,
                fontName: item.fontName || 'unknown',
                fontSize: fontSize,
                originalText: item.str
            });
        }
    });

    return textElements;
}

/**
 * Render a specific page to the viewer.
 * @param {PDFDocumentProxy} pdfDocument - The PDF document
 * @param {number} pageNumber - Page number (1-based)
 * @param {number} scale - Zoom scale
 * @param {HTMLElement} container - Container element
 * @returns {Promise<Object>} - Page dimensions, canvas, and text elements
 */
export async function renderPage(pdfDocument, pageNumber, scale, container) {
    const page = await pdfDocument.getPage(pageNumber);

    // Calculate viewport
    const viewport = page.getViewport({ scale: scale });

    // Create page container
    const pageContainer = document.createElement('div');
    pageContainer.className = 'pdf-page-container';
    pageContainer.dataset.pageNumber = pageNumber;
    pageContainer.style.width = `${viewport.width}px`;
    pageContainer.style.height = `${viewport.height}px`;

    // Create canvas for rendering
    const canvas = document.createElement('canvas');
    canvas.className = 'pdf-canvas';
    canvas.width = viewport.width;
    canvas.height = viewport.height;

    const context = canvas.getContext('2d');

    // Render page to canvas
    await page.render({
        canvasContext: context,
        viewport: viewport
    }).promise;

    pageContainer.appendChild(canvas);

    // Create text layer container
    const textLayerDiv = document.createElement('div');
    textLayerDiv.className = 'text-layer';
    textLayerDiv.style.width = `${viewport.width}px`;
    textLayerDiv.style.height = `${viewport.height}px`;
    pageContainer.appendChild(textLayerDiv);

    container.appendChild(pageContainer);

    // Extract text elements from this page
    const textElements = await extractTextFromPage(page, pageNumber);

    return {
        pageNumber,
        width: viewport.width,
        height: viewport.height,
        canvas,
        textLayerDiv,
        viewport,
        textElements  // Include extracted text elements
    };
}

/**
 * Render all pages of the PDF.
 * @param {PDFDocumentProxy} pdfDocument - The PDF document
 * @param {number} scale - Zoom scale
 * @param {HTMLElement} container - Container element
 * @returns {Promise<Array>} - Array of page render info with text elements
 */
export async function renderAllPages(pdfDocument, scale, container) {
    // Clear container
    container.innerHTML = '';

    const pageCount = pdfDocument.numPages;
    const pages = [];

    for (let i = 1; i <= pageCount; i++) {
        const pageInfo = await renderPage(pdfDocument, i, scale, container);
        pages.push(pageInfo);
    }

    return pages;
}

/**
 * Create text overlay elements for a page.
 * @param {Array} textElements - Array of text element objects
 * @param {HTMLElement} textLayerDiv - Text layer container
 * @param {Object} viewport - PDF.js viewport
 * @param {Function} onClick - Click handler for text elements
 */
export function createTextOverlay(textElements, textLayerDiv, viewport, onClick) {
    textLayerDiv.innerHTML = '';

    textElements.forEach((element, index) => {
        const div = document.createElement('div');
        div.className = 'text-element';
        div.dataset.elementId = element.id;
        div.dataset.index = index;

        // Position the element
        // PDF coordinates are from bottom-left, screen coords are from top-left
        const pageHeight = viewport.height / viewport.scale;

        // Convert PDF coordinates to screen coordinates
        const x = element.x * viewport.scale;
        const y = (pageHeight - element.y) * viewport.scale;
        const width = element.width * viewport.scale;
        const height = element.fontSize * viewport.scale * 1.2;

        div.style.left = `${x}px`;
        div.style.top = `${y - height}px`;
        div.style.width = `${width}px`;
        div.style.height = `${height}px`;
        div.style.fontSize = `${element.fontSize * viewport.scale}px`;

        // Store original data
        div.dataset.originalText = element.text;
        div.dataset.x = element.x;
        div.dataset.y = element.y;
        div.dataset.font = element.fontName;
        div.dataset.fontSize = element.fontSize;
        div.dataset.width = element.width;
        div.dataset.height = element.height;

        div.title = element.text;

        div.addEventListener('click', () => onClick(element, div));

        textLayerDiv.appendChild(div);
    });
}

/**
 * Scroll to a specific page.
 * @param {HTMLElement} container - Viewer container
 * @param {number} pageNumber - Page number to scroll to
 */
export function scrollToPage(container, pageNumber) {
    const pageElement = container.querySelector(`[data-page-number="${pageNumber}"]`);
    if (pageElement) {
        pageElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}

/**
 * Get current visible page number based on scroll position.
 * @param {HTMLElement} container - Viewer container
 * @returns {number} - Current page number
 */
export function getCurrentVisiblePage(container) {
    const pages = container.querySelectorAll('.pdf-page-container');
    const containerRect = container.getBoundingClientRect();
    const containerCenter = containerRect.top + containerRect.height / 2;

    let closestPage = 1;
    let closestDistance = Infinity;

    pages.forEach((page) => {
        const pageRect = page.getBoundingClientRect();
        const pageCenter = pageRect.top + pageRect.height / 2;
        const distance = Math.abs(containerCenter - pageCenter);

        if (distance < closestDistance) {
            closestDistance = distance;
            closestPage = parseInt(page.dataset.pageNumber);
        }
    });

    return closestPage;
}

/**
 * Mark a text element as edited.
 * @param {string} elementId - Element ID
 */
export function markElementAsEdited(elementId) {
    const element = document.querySelector(`[data-element-id="${elementId}"]`);
    if (element) {
        element.classList.add('edited');
    }
}

/**
 * Unmark a text element as edited.
 * @param {string} elementId - Element ID
 */
export function unmarkElementAsEdited(elementId) {
    const element = document.querySelector(`[data-element-id="${elementId}"]`);
    if (element) {
        element.classList.remove('edited');
    }
}

/**
 * Clear all edit markers.
 */
export function clearAllEditMarkers() {
    document.querySelectorAll('.text-element.edited').forEach(el => {
        el.classList.remove('edited');
    });
}
