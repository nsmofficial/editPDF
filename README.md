# PDF Editor - Getting Started

## Prerequisites

- **Java 17+** (for backend)
- **Maven** (for backend build)
- **Node.js** (for frontend server)

## Quick Start

### 1. Start the Backend

```powershell
cd backend
mvn spring-boot:run
```

The backend will start on `http://localhost:8080`

### 2. Start the Frontend

```powershell
cd frontend
npx -y serve -l 3000
```

The frontend will be available at `http://localhost:3000`

### 3. Use the Application

1. Open `http://localhost:3000` in your browser
2. Upload a PDF file (drag-drop or click to browse)
3. Click on any text to edit it
4. Confirm your edits
5. Click "Apply Edits" to download the modified PDF

## Project Structure

```
crimson-satellite/
├── backend/                   # Java Spring Boot backend
│   ├── src/main/java/com/pdfeditor/
│   │   ├── controller/       # REST endpoints
│   │   ├── service/          # PDF manipulation logic
│   │   ├── model/            # Data models
│   │   └── config/           # CORS configuration
│   └── pom.xml               # Maven dependencies
│
└── frontend/                  # HTML/CSS/JS frontend
    ├── index.html            # Main HTML
    ├── styles.css            # Styling
    └── js/                   # JavaScript modules
        ├── app.js            # Main app logic
        ├── pdfViewer.js      # PDF.js integration
        ├── api.js            # Backend API calls
        ├── ui.js             # UI utilities
        └── config.js         # Configuration
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/pdf/upload` | Upload PDF and extract text |
| POST | `/api/pdf/edit` | Apply edits and get modified PDF |
| GET | `/api/pdf/download/{id}` | Download original PDF |
| DELETE | `/api/pdf/{id}` | Delete document from storage |
| GET | `/api/pdf/health` | Health check |

## Limitations

- Works best on digitally-created PDFs (Word → PDF)
- Some embedded fonts may not render correctly after editing
- Text overlays are used as fallback when direct editing fails
- Complex layouts may have minor shifts
