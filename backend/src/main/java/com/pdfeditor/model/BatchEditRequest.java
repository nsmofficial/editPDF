package com.pdfeditor.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

/**
 * Request payload containing multiple edits to apply to a PDF.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BatchEditRequest {
    
    private String documentId;
    private List<EditRequest> edits;
}
