package com.pdfeditor.service;

import com.pdfeditor.model.*;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.pdfparser.PDFStreamParser;
import org.apache.pdfbox.pdfwriter.ContentStreamWriter;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDStream;
import org.apache.pdfbox.pdmodel.font.PDFont;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.pdfbox.contentstream.operator.Operator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import jakarta.annotation.PostConstruct;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Core service for PDF manipulation including upload, text extraction, and editing.
 */
@Service
public class PdfService {
    
    private static final Logger logger = LoggerFactory.getLogger(PdfService.class);
    
    @Value("${pdf.storage.temp-dir}")
    private String tempDir;
    
    private final TextExtractor textExtractor;
    private final Map<String, Path> documentStore = new ConcurrentHashMap<>();
    private final Map<String, PdfExtractionResponse> extractionCache = new ConcurrentHashMap<>();
    
    public PdfService(TextExtractor textExtractor) {
        this.textExtractor = textExtractor;
    }
    
    @PostConstruct
    public void init() throws IOException {
        Path storagePath = Paths.get(tempDir);
        if (!Files.exists(storagePath)) {
            Files.createDirectories(storagePath);
            logger.info("Created PDF storage directory: {}", storagePath);
        }
    }
    
    /**
     * Upload a PDF and extract its text content.
     */
    public PdfExtractionResponse uploadAndExtract(MultipartFile file) throws IOException {
        String documentId = UUID.randomUUID().toString();
        String originalFileName = file.getOriginalFilename();
        
        // Save file to temp storage
        Path filePath = Paths.get(tempDir, documentId + ".pdf");
        Files.copy(file.getInputStream(), filePath, StandardCopyOption.REPLACE_EXISTING);
        documentStore.put(documentId, filePath);
        
        logger.info("Uploaded PDF: {} -> {}", originalFileName, documentId);
        
        List<String> warnings = new ArrayList<>();
        
        try (PDDocument document = Loader.loadPDF(filePath.toFile())) {
            // Check if document is encrypted
            if (document.isEncrypted()) {
                return PdfExtractionResponse.builder()
                        .success(false)
                        .errorMessage("Cannot edit encrypted PDFs. Please remove password protection first.")
                        .build();
            }
            
            // Extract text elements with positions
            Map<Integer, List<TextElement>> textElements = textExtractor.extractTextElements(document);
            
            // Check for potential issues
            if (textElements.isEmpty() || textElements.values().stream().allMatch(List::isEmpty)) {
                warnings.add("No selectable text found. This might be a scanned PDF.");
            }
            
            // Check for complex fonts
            for (int i = 1; i <= document.getNumberOfPages(); i++) {
                PDPage page = document.getPage(i - 1);
                if (page.getResources() != null && page.getResources().getFontNames() != null) {
                    for (COSName fontName : page.getResources().getFontNames()) {
                        try {
                            PDFont font = page.getResources().getFont(fontName);
                            if (font != null && !isEditableFont(font)) {
                                warnings.add("Page " + i + " contains embedded fonts that may not render correctly after editing.");
                                break;
                            }
                        } catch (Exception e) {
                            logger.warn("Could not analyze font: {}", fontName);
                        }
                    }
                }
            }
            
            PdfExtractionResponse response = PdfExtractionResponse.builder()
                    .documentId(documentId)
                    .fileName(originalFileName)
                    .pageCount(document.getNumberOfPages())
                    .textElements(textElements)
                    .warnings(warnings)
                    .success(true)
                    .build();
            
            extractionCache.put(documentId, response);
            return response;
            
        } catch (Exception e) {
            logger.error("Failed to process PDF: {}", originalFileName, e);
            // Clean up on failure
            Files.deleteIfExists(filePath);
            documentStore.remove(documentId);
            
            return PdfExtractionResponse.builder()
                    .success(false)
                    .errorMessage("Failed to process PDF: " + e.getMessage())
                    .build();
        }
    }
    
    /**
     * Apply text edits to a PDF document.
     */
    public byte[] applyEdits(BatchEditRequest batchRequest) throws IOException {
        String documentId = batchRequest.getDocumentId();
        Path originalPath = documentStore.get(documentId);
        
        if (originalPath == null || !Files.exists(originalPath)) {
            throw new IllegalArgumentException("Document not found: " + documentId);
        }
        
        logger.info("Applying {} edits to document: {}", batchRequest.getEdits().size(), documentId);
        
        try (PDDocument document = Loader.loadPDF(originalPath.toFile())) {
            for (EditRequest edit : batchRequest.getEdits()) {
                applyTextEdit(document, edit);
            }
            
            // Save to byte array
            ByteArrayOutputStream outputStream = new ByteArrayOutputStream();
            document.save(outputStream);
            return outputStream.toByteArray();
        }
    }
    
    /**
     * Apply a single text edit to the document.
     */
    private void applyTextEdit(PDDocument document, EditRequest edit) throws IOException {
        int pageIndex = edit.getPage() - 1; // Convert to 0-based index
        
        if (pageIndex < 0 || pageIndex >= document.getNumberOfPages()) {
            logger.warn("Invalid page number: {}", edit.getPage());
            return;
        }
        
        PDPage page = document.getPage(pageIndex);
        
        try {
            // Parse existing content stream
            PDFStreamParser parser = new PDFStreamParser(page);
            List<Object> tokens = parser.parse();
            
            // Find and replace text
            boolean found = replaceTextInTokens(tokens, edit);
            
            if (found) {
                // Write modified content stream back
                PDStream newStream = new PDStream(document);
                try (OutputStream out = newStream.createOutputStream()) {
                    ContentStreamWriter writer = new ContentStreamWriter(out);
                    writer.writeTokens(tokens);
                }
                page.setContents(newStream);
                logger.debug("Replaced '{}' with '{}' on page {}", 
                        edit.getOldText(), edit.getNewText(), edit.getPage());
            } else {
                // Fallback: Add text overlay at specified position
                logger.warn("Could not find exact text match. Using overlay method.");
                addTextOverlay(document, page, edit);
            }
            
        } catch (Exception e) {
            logger.error("Failed to apply edit on page {}: {}", edit.getPage(), e.getMessage());
            // Fallback to overlay
            addTextOverlay(document, page, edit);
        }
    }
    
    /**
     * Search and replace text in content stream tokens.
     */
    private boolean replaceTextInTokens(List<Object> tokens, EditRequest edit) {
        boolean found = false;
        
        for (int i = 0; i < tokens.size(); i++) {
            Object token = tokens.get(i);
            
            if (token instanceof Operator) {
                Operator op = (Operator) token;
                String opName = op.getName();
                
                // Text showing operators: Tj, TJ, ', "
                if ("Tj".equals(opName) || "'".equals(opName) || "\"".equals(opName)) {
                    // Previous token should be the string
                    if (i > 0 && tokens.get(i - 1) instanceof String) {
                        String text = (String) tokens.get(i - 1);
                        if (text.contains(edit.getOldText())) {
                            tokens.set(i - 1, text.replace(edit.getOldText(), edit.getNewText()));
                            found = true;
                        }
                    }
                } else if ("TJ".equals(opName)) {
                    // TJ takes an array of strings and positioning
                    if (i > 0 && tokens.get(i - 1) instanceof List) {
                        @SuppressWarnings("unchecked")
                        List<Object> array = (List<Object>) tokens.get(i - 1);
                        StringBuilder combinedText = new StringBuilder();
                        
                        // Combine all strings in the array
                        for (Object item : array) {
                            if (item instanceof String) {
                                combinedText.append((String) item);
                            }
                        }
                        
                        if (combinedText.toString().contains(edit.getOldText())) {
                            // Replace in individual strings
                            for (int j = 0; j < array.size(); j++) {
                                if (array.get(j) instanceof String) {
                                    String s = (String) array.get(j);
                                    if (s.contains(edit.getOldText())) {
                                        array.set(j, s.replace(edit.getOldText(), edit.getNewText()));
                                        found = true;
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        
        return found;
    }
    
    /**
     * Add a text overlay when direct replacement fails.
     * This covers the old text with a white rectangle and adds new text.
     */
    private void addTextOverlay(PDDocument document, PDPage page, EditRequest edit) throws IOException {
        try (PDPageContentStream contentStream = new PDPageContentStream(
                document, page, PDPageContentStream.AppendMode.APPEND, true, true)) {
            
            // Get page height for coordinate conversion (PDF uses bottom-left origin)
            float pageHeight = page.getMediaBox().getHeight();
            float pdfY = pageHeight - edit.getY();
            
            // Draw white rectangle to cover old text
            contentStream.setNonStrokingColor(1f, 1f, 1f); // White
            contentStream.addRect(edit.getX() - 2, pdfY - edit.getFontSize() * 0.3f, 
                    edit.getWidth() + 4, edit.getFontSize() * 1.2f);
            contentStream.fill();
            
            // Add new text
            contentStream.beginText();
            
            // Use a standard font (fallback)
            PDFont font = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
            contentStream.setFont(font, edit.getFontSize());
            contentStream.setNonStrokingColor(0f, 0f, 0f); // Black
            
            contentStream.newLineAtOffset(edit.getX(), pdfY);
            contentStream.showText(edit.getNewText());
            contentStream.endText();
        }
    }
    
    /**
     * Get raw PDF bytes for download.
     */
    public byte[] getPdfBytes(String documentId) throws IOException {
        Path filePath = documentStore.get(documentId);
        if (filePath == null || !Files.exists(filePath)) {
            throw new IllegalArgumentException("Document not found: " + documentId);
        }
        return Files.readAllBytes(filePath);
    }
    
    /**
     * Get cached extraction response.
     */
    public PdfExtractionResponse getExtraction(String documentId) {
        return extractionCache.get(documentId);
    }
    
    /**
     * Clean up document from storage.
     */
    public void deleteDocument(String documentId) {
        Path filePath = documentStore.remove(documentId);
        extractionCache.remove(documentId);
        
        if (filePath != null) {
            try {
                Files.deleteIfExists(filePath);
                logger.info("Deleted document: {}", documentId);
            } catch (IOException e) {
                logger.error("Failed to delete document: {}", documentId, e);
            }
        }
    }
    
    /**
     * Check if a font can be used for text editing.
     */
    private boolean isEditableFont(PDFont font) {
        // Standard 14 fonts are always editable
        if (font instanceof PDType1Font) {
            return true;
        }
        // TrueType fonts with embedded subset may have issues
        String fontName = font.getName();
        return fontName != null && !fontName.contains("+"); // Subset fonts have "+" in name
    }
}
