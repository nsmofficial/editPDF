package com.pdfeditor.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.Map;

/**
 * Response containing extracted PDF data for frontend rendering.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PdfExtractionResponse {
    
    private String documentId;
    private String fileName;
    private int pageCount;
    private Map<Integer, List<TextElement>> textElements; // page -> text elements
    private List<String> warnings;
    private boolean success;
    private String errorMessage;
}
