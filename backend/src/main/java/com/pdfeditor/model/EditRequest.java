package com.pdfeditor.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Request payload for editing text in a PDF.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class EditRequest {
    
    private String documentId;
    private int page;
    private String oldText;
    private String newText;
    private float x;
    private float y;
    private String font;
    private float fontSize;
    
    // Optional: for more precise matching
    private float width;
    private float height;
}
