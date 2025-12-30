package com.pdfeditor.controller;

import com.pdfeditor.model.*;
import com.pdfeditor.service.PdfService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

/**
 * REST API controller for PDF editing operations.
 */
@RestController
@RequestMapping("/api/pdf")
public class PdfController {
    
    private static final Logger logger = LoggerFactory.getLogger(PdfController.class);
    
    private final PdfService pdfService;
    
    public PdfController(PdfService pdfService) {
        this.pdfService = pdfService;
    }
    
    /**
     * Upload a PDF and extract text elements with positions.
     */
    @PostMapping("/upload")
    public ResponseEntity<PdfExtractionResponse> uploadPdf(@RequestParam("file") MultipartFile file) {
        logger.info("Received PDF upload: {} ({} bytes)", file.getOriginalFilename(), file.getSize());
        
        if (file.isEmpty()) {
            return ResponseEntity.badRequest().body(
                    PdfExtractionResponse.builder()
                            .success(false)
                            .errorMessage("No file provided")
                            .build()
            );
        }
        
        String contentType = file.getContentType();
        if (contentType == null || !contentType.equals("application/pdf")) {
            return ResponseEntity.badRequest().body(
                    PdfExtractionResponse.builder()
                            .success(false)
                            .errorMessage("Invalid file type. Please upload a PDF file.")
                            .build()
            );
        }
        
        try {
            PdfExtractionResponse response = pdfService.uploadAndExtract(file);
            return ResponseEntity.ok(response);
        } catch (IOException e) {
            logger.error("Failed to process PDF upload", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(
                    PdfExtractionResponse.builder()
                            .success(false)
                            .errorMessage("Failed to process PDF: " + e.getMessage())
                            .build()
            );
        }
    }
    
    /**
     * Get extraction data for an already-uploaded document.
     */
    @GetMapping("/extraction/{documentId}")
    public ResponseEntity<PdfExtractionResponse> getExtraction(@PathVariable String documentId) {
        PdfExtractionResponse response = pdfService.getExtraction(documentId);
        
        if (response == null) {
            return ResponseEntity.notFound().build();
        }
        
        return ResponseEntity.ok(response);
    }
    
    /**
     * Apply text edits and return modified PDF.
     */
    @PostMapping("/edit")
    public ResponseEntity<byte[]> applyEdits(@RequestBody BatchEditRequest request) {
        logger.info("Applying {} edits to document: {}", 
                request.getEdits().size(), request.getDocumentId());
        
        try {
            byte[] modifiedPdf = pdfService.applyEdits(request);
            
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_PDF);
            headers.setContentDisposition(ContentDisposition.builder("attachment")
                    .filename("edited_document.pdf")
                    .build());
            
            return new ResponseEntity<>(modifiedPdf, headers, HttpStatus.OK);
            
        } catch (IllegalArgumentException e) {
            logger.warn("Invalid edit request: {}", e.getMessage());
            return ResponseEntity.badRequest().build();
        } catch (IOException e) {
            logger.error("Failed to apply edits", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }
    
    /**
     * Download original PDF.
     */
    @GetMapping("/download/{documentId}")
    public ResponseEntity<byte[]> downloadPdf(@PathVariable String documentId) {
        try {
            byte[] pdfBytes = pdfService.getPdfBytes(documentId);
            
            PdfExtractionResponse extraction = pdfService.getExtraction(documentId);
            String filename = extraction != null ? extraction.getFileName() : "document.pdf";
            
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_PDF);
            headers.setContentDisposition(ContentDisposition.builder("attachment")
                    .filename(filename)
                    .build());
            
            return new ResponseEntity<>(pdfBytes, headers, HttpStatus.OK);
            
        } catch (IllegalArgumentException e) {
            logger.warn("Document not found: {}", documentId);
            return ResponseEntity.notFound().build();
        } catch (IOException e) {
            logger.error("Failed to download PDF", e);
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }
    
    /**
     * Delete document from storage.
     */
    @DeleteMapping("/{documentId}")
    public ResponseEntity<Void> deleteDocument(@PathVariable String documentId) {
        pdfService.deleteDocument(documentId);
        return ResponseEntity.noContent().build();
    }
    
    /**
     * Health check endpoint.
     */
    @GetMapping("/health")
    public ResponseEntity<String> health() {
        return ResponseEntity.ok("PDF Editor Backend is running");
    }
}
