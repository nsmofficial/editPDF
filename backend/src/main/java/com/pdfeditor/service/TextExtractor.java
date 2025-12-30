package com.pdfeditor.service;

import com.pdfeditor.model.TextElement;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.pdfbox.text.TextPosition;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.util.*;

/**
 * Custom text stripper that extracts text with position and font information.
 */
@Component
public class TextExtractor extends PDFTextStripper {
    
    private static final Logger logger = LoggerFactory.getLogger(TextExtractor.class);
    
    private List<TextElement> textElements;
    private int currentPage;
    private Map<String, TextElement> wordAccumulator;
    
    public TextExtractor() throws IOException {
        super();
        this.textElements = new ArrayList<>();
        this.wordAccumulator = new LinkedHashMap<>();
    }
    
    /**
     * Extract all text elements from a PDF document with their positions.
     */
    public Map<Integer, List<TextElement>> extractTextElements(PDDocument document) throws IOException {
        Map<Integer, List<TextElement>> pageTextMap = new HashMap<>();
        
        for (int pageNum = 1; pageNum <= document.getNumberOfPages(); pageNum++) {
            this.textElements = new ArrayList<>();
            this.wordAccumulator = new LinkedHashMap<>();
            this.currentPage = pageNum;
            
            this.setStartPage(pageNum);
            this.setEndPage(pageNum);
            
            // This triggers processTextPosition for each character
            this.getText(document);
            
            // Flush any remaining accumulated text
            flushAccumulatedWords();
            
            // Group characters into words/phrases
            List<TextElement> groupedElements = groupTextElements(textElements);
            pageTextMap.put(pageNum, groupedElements);
            
            logger.debug("Extracted {} text elements from page {}", groupedElements.size(), pageNum);
        }
        
        return pageTextMap;
    }
    
    @Override
    protected void processTextPosition(TextPosition text) {
        super.processTextPosition(text);
        
        String character = text.getUnicode();
        if (character == null || character.trim().isEmpty()) {
            // Whitespace - flush current word
            flushCurrentWord();
            return;
        }
        
        String fontName = text.getFont().getName();
        float fontSize = text.getFontSize();
        float x = text.getXDirAdj();
        float y = text.getYDirAdj();
        float width = text.getWidthDirAdj();
        float height = text.getHeightDir();
        
        // Create a key for grouping characters into words
        String wordKey = String.format("%d_%.0f_%.0f_%s_%.1f", 
                currentPage, y, fontSize, fontName, fontSize);
        
        TextElement existing = wordAccumulator.get(wordKey);
        
        if (existing != null) {
            // Check if this character is adjacent to the existing text
            float expectedX = existing.getX() + existing.getWidth();
            float gap = x - expectedX;
            
            if (gap < fontSize * 0.5 && gap > -fontSize * 0.1) {
                // Continue the same word/phrase
                existing.setText(existing.getText() + character);
                existing.setWidth(x + width - existing.getX());
            } else {
                // Start a new word
                flushCurrentWord();
                createNewTextElement(character, x, y, width, height, fontName, fontSize);
            }
        } else {
            createNewTextElement(character, x, y, width, height, fontName, fontSize);
        }
    }
    
    private void createNewTextElement(String character, float x, float y, 
            float width, float height, String fontName, float fontSize) {
        String wordKey = String.format("%d_%.0f_%.0f_%s_%.1f", 
                currentPage, y, fontSize, fontName, fontSize);
        
        TextElement element = TextElement.builder()
                .id(UUID.randomUUID().toString())
                .pageNumber(currentPage)
                .text(character)
                .x(x)
                .y(y)
                .width(width)
                .height(height)
                .fontName(fontName)
                .fontSize(fontSize)
                .isEditable(true)
                .build();
        
        wordAccumulator.put(wordKey, element);
    }
    
    private void flushCurrentWord() {
        flushAccumulatedWords();
    }
    
    private void flushAccumulatedWords() {
        for (TextElement element : wordAccumulator.values()) {
            if (element.getText() != null && !element.getText().trim().isEmpty()) {
                element.setOriginalText(element.getText());
                textElements.add(element);
            }
        }
        wordAccumulator.clear();
    }
    
    /**
     * Group individual text elements into logical text blocks (lines, paragraphs).
     */
    private List<TextElement> groupTextElements(List<TextElement> elements) {
        if (elements.isEmpty()) {
            return elements;
        }
        
        // Sort by Y position (top to bottom), then X position (left to right)
        elements.sort((a, b) -> {
            int yCompare = Float.compare(a.getY(), b.getY());
            if (Math.abs(a.getY() - b.getY()) < 3) {
                return Float.compare(a.getX(), b.getX());
            }
            return yCompare;
        });
        
        List<TextElement> grouped = new ArrayList<>();
        TextElement current = null;
        
        for (TextElement element : elements) {
            if (current == null) {
                current = cloneElement(element);
                continue;
            }
            
            // Check if elements are on the same line and close together
            boolean sameLine = Math.abs(current.getY() - element.getY()) < 3;
            boolean sameFont = current.getFontName().equals(element.getFontName()) 
                    && Math.abs(current.getFontSize() - element.getFontSize()) < 0.5;
            float gap = element.getX() - (current.getX() + current.getWidth());
            boolean adjacent = gap < current.getFontSize() * 2 && gap > -1;
            
            if (sameLine && sameFont && adjacent) {
                // Merge elements
                String separator = gap > current.getFontSize() * 0.3 ? " " : "";
                current.setText(current.getText() + separator + element.getText());
                current.setWidth(element.getX() + element.getWidth() - current.getX());
            } else {
                // Start new group
                if (current.getText() != null && !current.getText().trim().isEmpty()) {
                    grouped.add(current);
                }
                current = cloneElement(element);
            }
        }
        
        if (current != null && current.getText() != null && !current.getText().trim().isEmpty()) {
            grouped.add(current);
        }
        
        return grouped;
    }
    
    private TextElement cloneElement(TextElement original) {
        return TextElement.builder()
                .id(UUID.randomUUID().toString())
                .pageNumber(original.getPageNumber())
                .text(original.getText())
                .x(original.getX())
                .y(original.getY())
                .width(original.getWidth())
                .height(original.getHeight())
                .fontName(original.getFontName())
                .fontSize(original.getFontSize())
                .fontEncoding(original.getFontEncoding())
                .isEditable(original.isEditable())
                .originalText(original.getText())
                .build();
    }
}
