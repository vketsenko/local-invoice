# LocalInvoice

A privacy-focused, client-side invoice generator. All data stays in your browser - nothing is sent to any server.

## Features

- **100% Client-Side**: All data stored in localStorage, no server required
- **Live Preview**: Edit directly on the invoice or use the side panel
- **Templates**: Save and load invoice templates
- **PDF Export**:
  - Browser print (`Ctrl+P`) for vector PDF with smaller file size
  - Export PDF button for consistent output across browsers (uses html2pdf.js, lazy-loaded from CDN)
- **Customizable**:
  - Multiple currency formats with proper symbol positioning
  - Date format options
  - Logo upload with drag-and-drop
  - Adjustable logo position
  - Custom fonts and styling
- **Line Items**: Add, edit, remove items with automatic calculations
- **Adjustments**: Discount (fixed or %), tax (fixed or %), shipping
- **Keyboard Shortcuts**:
  - `Ctrl+P` - Print/Save as PDF
  - `Ctrl+S` - Save as template
  - `Ctrl+N` - New invoice
  - `Tab` in line items - Auto-add new row when on last item
  - `Escape` - Close toolbar/blur current field

## Usage

### Development

Open `index.html` directly in a browser. No build step required for development.

### Production Build

Creates a single minified HTML file with all JS and CSS inlined:

```bash
npm install
npm run build
```

Output: `dist/index.html`

## Tech Stack

- Vanilla JavaScript (no frameworks)
- CSS3 with CSS variables
- HTML5

Build tools (dev dependencies only):
- [terser](https://github.com/terser/terser) - JavaScript minification
- [csso](https://github.com/css/csso) - CSS minification

## Privacy

LocalInvoice stores all data in your browser's localStorage:
- Invoice data
- Company information
- Saved templates
- Font preferences

Nothing is transmitted to any server. Your data never leaves your device.

## License

MIT
