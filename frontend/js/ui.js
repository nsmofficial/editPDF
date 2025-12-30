/**
 * UI utility functions.
 */
import { CONFIG } from './config.js';

// DOM element cache
const elements = {};

/**
 * Get cached DOM element.
 */
export function getElement(id) {
    if (!elements[id]) {
        elements[id] = document.getElementById(id);
    }
    return elements[id];
}

/**
 * Show loading overlay.
 */
export function showLoading(message = 'Processing...') {
    const overlay = getElement('loading-overlay');
    const messageEl = getElement('loading-message');
    if (overlay) {
        overlay.style.display = 'flex';
        if (messageEl) messageEl.textContent = message;
    }
}

/**
 * Hide loading overlay.
 */
export function hideLoading() {
    const overlay = getElement('loading-overlay');
    if (overlay) {
        overlay.style.display = 'none';
    }
}

/**
 * Show upload screen, hide editor.
 */
export function showUploadScreen() {
    const uploadScreen = getElement('upload-screen');
    const editorScreen = getElement('editor-screen');
    if (uploadScreen) uploadScreen.style.display = 'flex';
    if (editorScreen) editorScreen.style.display = 'none';
}

/**
 * Show editor screen, hide upload.
 */
export function showEditorScreen() {
    const uploadScreen = getElement('upload-screen');
    const editorScreen = getElement('editor-screen');
    if (uploadScreen) uploadScreen.style.display = 'none';
    if (editorScreen) editorScreen.style.display = 'flex';
}

/**
 * Update document name display.
 */
export function updateDocumentName(name) {
    const el = getElement('document-name');
    if (el) el.textContent = name || '';
}

/**
 * Update page info display.
 */
export function updatePageInfo(current, total) {
    const currentEl = getElement('current-page');
    const totalEl = getElement('total-pages');
    if (currentEl) currentEl.textContent = current;
    if (totalEl) totalEl.textContent = total;
}

/**
 * Update zoom level display.
 */
export function updateZoomDisplay(zoom) {
    const el = getElement('zoom-level');
    if (el) el.textContent = `${Math.round(zoom * 100)}%`;
}

/**
 * Update edit count display.
 */
export function updateEditCount(count) {
    const el = getElement('edit-count');
    if (el) el.textContent = `${count} edit${count !== 1 ? 's' : ''}`;

    const applyBtn = getElement('apply-edits-btn');
    if (applyBtn) applyBtn.disabled = count === 0;
}

/**
 * Enable/disable download button.
 */
export function setDownloadEnabled(enabled) {
    const btn = getElement('download-btn');
    if (btn) btn.disabled = !enabled;
}

/**
 * Show toast notification.
 */
export function showToast(message, type = 'info') {
    const container = getElement('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <span class="toast-message">${message}</span>
        <button class="toast-close">&times;</button>
    `;

    const closeBtn = toast.querySelector('.toast-close');
    closeBtn.addEventListener('click', () => {
        toast.remove();
    });

    container.appendChild(toast);

    // Auto-remove after duration
    setTimeout(() => {
        toast.style.animation = 'slideInRight 0.3s ease reverse';
        setTimeout(() => toast.remove(), 300);
    }, CONFIG.TOAST_DURATION);
}

/**
 * Show the text editor modal.
 */
export function showTextEditorModal(originalText, onConfirm) {
    const modal = getElement('text-editor-modal');
    const originalDisplay = getElement('original-text-display');
    const newTextInput = getElement('new-text-input');
    const lengthWarning = getElement('length-warning');
    const confirmBtn = getElement('confirm-edit-btn');
    const cancelBtn = getElement('cancel-edit-btn');
    const closeBtn = getElement('close-modal-btn');

    if (!modal) return;

    // Set up modal content
    originalDisplay.textContent = originalText;
    newTextInput.value = originalText;
    lengthWarning.style.display = 'none';

    modal.style.display = 'flex';
    newTextInput.focus();
    newTextInput.select();

    // Length change warning
    const checkLength = () => {
        const originalLen = originalText.length;
        const newLen = newTextInput.value.length;
        const percentChange = Math.abs(((newLen - originalLen) / originalLen) * 100);
        lengthWarning.style.display = percentChange > CONFIG.LENGTH_WARNING_THRESHOLD ? 'block' : 'none';
    };

    newTextInput.addEventListener('input', checkLength);

    // Close handlers
    const closeModal = () => {
        modal.style.display = 'none';
        newTextInput.removeEventListener('input', checkLength);
    };

    cancelBtn.onclick = closeModal;
    closeBtn.onclick = closeModal;

    modal.onclick = (e) => {
        if (e.target === modal) closeModal();
    };

    // Confirm handler
    confirmBtn.onclick = () => {
        const newText = newTextInput.value;
        if (newText !== originalText) {
            onConfirm(newText);
        }
        closeModal();
    };

    // Enter key to confirm
    newTextInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            confirmBtn.click();
        }
    });
}

/**
 * Render the pending edits list in sidebar.
 */
export function renderEditsList(edits, onRemove) {
    const container = getElement('edits-list');
    if (!container) return;

    if (edits.length === 0) {
        container.innerHTML = '<p class="no-edits">No edits yet. Click on text to edit.</p>';
        return;
    }

    container.innerHTML = edits.map((edit, index) => `
        <div class="edit-item" data-index="${index}">
            <div class="edit-item-header">
                <span class="edit-item-page">Page ${edit.page}</span>
                <button class="edit-item-remove" title="Remove edit">&times;</button>
            </div>
            <div class="edit-item-original">${escapeHtml(edit.oldText)}</div>
            <div class="edit-item-new">${escapeHtml(edit.newText)}</div>
        </div>
    `).join('');

    // Add remove handlers
    container.querySelectorAll('.edit-item-remove').forEach((btn) => {
        btn.addEventListener('click', (e) => {
            const index = parseInt(e.target.closest('.edit-item').dataset.index);
            onRemove(index);
        });
    });
}

/**
 * Escape HTML entities.
 */
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * Trigger file download.
 */
export function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

/**
 * Setup drag and drop for file upload.
 */
export function setupDragDrop(container, onFile) {
    container.addEventListener('dragover', (e) => {
        e.preventDefault();
        container.classList.add('drag-over');
    });

    container.addEventListener('dragleave', () => {
        container.classList.remove('drag-over');
    });

    container.addEventListener('drop', (e) => {
        e.preventDefault();
        container.classList.remove('drag-over');

        const files = e.dataTransfer.files;
        if (files.length > 0) {
            onFile(files[0]);
        }
    });
}
