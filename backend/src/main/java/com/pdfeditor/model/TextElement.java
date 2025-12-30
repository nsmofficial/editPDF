package com.pdfeditor.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Represents a text element extracted from a PDF page.
 * Contains position, font, and content information.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TextElement {
    
    private String id;
    private int pageNumber;
    private String text;
    private float x;
    private float y;
    private float width;
    private float height;
    private String fontName;
    private float fontSize;
    private String fontEncoding;
    
    // For tracking edit state
    private boolean isEditable;
    private String originalText;
}
