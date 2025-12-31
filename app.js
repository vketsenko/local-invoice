/**
 * LocalInvoice - Private Invoice Generator
 * Zero servers. Zero data exposure. Your invoices stay yours.
 */

(function() {
    'use strict';

    // ===========================================
    // Constants
    // ===========================================

    const STORAGE_KEY = 'localinvoice_data';
    const TEMPLATES_KEY = 'localinvoice_templates';
    const UI_STATE_KEY = 'localinvoice_ui';   // UI preferences (e.g. collapsed panels)
    const MAX_TEMPLATES = 10;
    const SAVE_DEBOUNCE_MS = 500;

    // Field path constants to prevent typos
    const FIELDS = {
        COMPANY_LOGO: 'company.logo',
        COMPANY_NAME: 'company.name',
        COMPANY_INFO: 'company.info',
        CLIENT_NAME: 'client.name',
        CLIENT_INFO: 'client.info',
        INVOICE_NUMBER: 'invoice.number',
        INVOICE_DATE: 'invoice.date',
        INVOICE_DUE_DATE: 'invoice.dueDate',
        INVOICE_CURRENCY: 'invoice.currency',
        INVOICE_CURRENCY_POSITION: 'invoice.currencyPosition',
        INVOICE_SHOW_RATE_CURRENCY: 'invoice.showRateCurrency',
        INVOICE_SHOW_SUBTOTAL: 'invoice.showSubtotal',
        INVOICE_DATE_FORMAT: 'invoice.dateFormat',
        INVOICE_LOGO_POSITION: 'invoice.logoPosition',
        DISCOUNT_VALUE: 'adjustments.discountValue',
        DISCOUNT_TYPE: 'adjustments.discountType',
        TAX_VALUE: 'adjustments.taxValue',
        TAX_TYPE: 'adjustments.taxType',
        SHIPPING: 'adjustments.shipping',
        NOTES: 'notes',
        TERMS: 'terms',
        BANK_DETAILS: 'bankDetails'
    };

    // ===========================================
    // State
    // ===========================================

    // Fresh copy of the default font styles (each caller gets its own mutable object)
    function createDefaultFontStyles() {
        return {
            default: {
                fontFamily: 'Arial, sans-serif',
                fontSize: '12',
                bold: false,
                italic: false
            },
            // Per-element overrides (keyed by data-field value)
            elements: {}
        };
    }

    let state = {
        company: {
            logo: '',
            name: '',
            info: ''
        },
        client: {
            name: '',
            info: ''
        },
        invoice: {
            number: '',
            date: '',
            dueDate: '',
            currency: '$',
            currencyPosition: 'auto',   // 'auto' uses the currency's natural side; or 'before' / 'after'
            dateFormat: 'dd.MM.yyyy',
            logoPosition: 'left',
            showRateCurrency: true,     // show the currency symbol in the Rate column
            showSubtotal: true          // show the Subtotal row in the totals table
        },
        items: [],
        adjustments: {
            discountValue: 0,
            discountType: 'percent',
            taxValue: 0,
            taxType: 'percent',
            shipping: 0
        },
        notes: '',
        terms: '',
        bankDetails: '',
        fontStyles: createDefaultFontStyles()
    };

    // ===========================================
    // DOM References
    // ===========================================

    const elements = {
        // Buttons
        btnNew: document.getElementById('btn-new'),
        btnPrint: document.getElementById('btn-print'),
        btnExportPdf: document.getElementById('btn-export-pdf'),
        btnAddItem: document.getElementById('btn-add-item'),
        btnAddItemPreview: document.getElementById('btn-add-item-preview'),
        btnRemoveLogo: document.getElementById('btn-remove-logo'),

        // Company fields
        companyLogo: document.getElementById('company-logo'),
        companyName: document.getElementById('company-name'),
        companyInfo: document.getElementById('company-info'),

        // Client fields
        clientName: document.getElementById('client-name'),
        clientInfo: document.getElementById('client-info'),

        // Invoice fields
        invoiceNumber: document.getElementById('invoice-number'),
        btnResetInvoiceNumber: document.getElementById('btn-reset-invoice-number'),
        btnResetInvoiceDates: document.getElementById('btn-reset-invoice-dates'),
        btnResetInvoiceNumberPreview: document.getElementById('btn-reset-invoice-number-preview'),
        invoiceDate: document.getElementById('invoice-date'),
        invoiceDateDisplay: document.getElementById('invoice-date-display'),
        invoiceDueDate: document.getElementById('invoice-due-date'),
        invoiceDueDateDisplay: document.getElementById('invoice-due-date-display'),
        invoiceCurrency: document.getElementById('invoice-currency'),
        currencyPosition: document.getElementById('currency-position'),
        showRateCurrency: document.getElementById('show-rate-currency'),
        showSubtotal: document.getElementById('show-subtotal'),
        dateFormat: document.getElementById('date-format'),

        // Items
        lineItemsEditor: document.getElementById('line-items-editor'),

        // Adjustments
        discountValue: document.getElementById('discount-value'),
        discountType: document.getElementById('discount-type'),
        taxValue: document.getElementById('tax-value'),
        taxType: document.getElementById('tax-type'),
        shippingValue: document.getElementById('shipping-value'),

        // Notes & Bank Details
        invoiceNotes: document.getElementById('invoice-notes'),
        invoiceTerms: document.getElementById('invoice-terms'),
        invoiceBank: document.getElementById('invoice-bank'),

        // Preview elements
        previewLogo: document.getElementById('preview-logo'),
        previewCompanyName: document.getElementById('preview-company-name'),
        previewCompanyInfo: document.getElementById('preview-company-info'),
        previewClientName: document.getElementById('preview-client-name'),
        previewClientInfo: document.getElementById('preview-client-info'),
        previewInvoiceNumber: document.getElementById('preview-invoice-number'),
        previewBalanceDue: document.getElementById('preview-balance-due'),
        previewInvoiceDate: document.getElementById('preview-invoice-date'),
        previewInvoiceDueDate: document.getElementById('preview-invoice-due-date'),
        previewDatePicker: document.getElementById('preview-date-picker'),
        previewDueDatePicker: document.getElementById('preview-due-date-picker'),
        previewLineItems: document.getElementById('preview-line-items'),
        previewTotals: document.querySelector('.invoice-totals'),
        previewSubtotalRow: document.getElementById('preview-subtotal-row'),
        previewSubtotal: document.getElementById('preview-subtotal'),
        previewDiscountRow: document.getElementById('preview-discount-row'),
        previewDiscountLabel: document.getElementById('preview-discount-label'),
        previewDiscount: document.getElementById('preview-discount'),
        previewTaxRow: document.getElementById('preview-tax-row'),
        previewTaxLabel: document.getElementById('preview-tax-label'),
        previewTax: document.getElementById('preview-tax'),
        previewShippingRow: document.getElementById('preview-shipping-row'),
        previewShipping: document.getElementById('preview-shipping'),
        previewTotal: document.getElementById('preview-total'),
        previewNotesSection: document.getElementById('preview-notes-section'),
        previewNotes: document.getElementById('preview-notes'),
        previewTermsSection: document.getElementById('preview-terms-section'),
        previewTerms: document.getElementById('preview-terms'),
        previewBankSection: document.getElementById('preview-bank-section'),
        previewBank: document.getElementById('preview-bank'),
        previewInvoiceFooter: document.querySelector('.invoice-footer'),

        // Templates
        templateName: document.getElementById('template-name'),
        btnSaveTemplate: document.getElementById('btn-save-template'),
        templateList: document.getElementById('template-list'),
        templateStatus: document.getElementById('template-status'),
        btnExportTemplates: document.getElementById('btn-export-templates'),
        btnImportTemplates: document.getElementById('btn-import-templates'),
        importTemplatesFile: document.getElementById('import-templates-file'),

        // Font Settings
        defaultFontFamily: document.getElementById('default-font-family'),
        defaultFontSize: document.getElementById('default-font-size'),
        defaultBold: document.getElementById('default-bold'),
        defaultItalic: document.getElementById('default-italic'),

        // Font Toolbar
        fontToolbar: document.getElementById('font-toolbar'),
        toolbarFontFamily: document.getElementById('toolbar-font-family'),
        toolbarFontSize: document.getElementById('toolbar-font-size'),
        toolbarBold: document.getElementById('toolbar-bold'),
        toolbarItalic: document.getElementById('toolbar-italic'),
        toolbarUnderline: document.getElementById('toolbar-underline'),
        toolbarClear: document.getElementById('toolbar-clear'),

        // Logo remove button in preview
        btnRemoveLogoPreview: document.getElementById('btn-remove-logo-preview'),

        // Logo drop zone
        logoDropZone: document.getElementById('logo-drop-zone'),

        // Logo Position
        logoPosition: document.getElementById('logo-position'),

        // Invoice element for applying position classes
        invoice: document.getElementById('invoice'),

        // Collapsible side panels
        editorPanel: document.querySelector('.editor-panel'),
        templatesPanel: document.querySelector('.templates-panel')
    };

    // Track currently focused editable element for toolbar
    let currentEditableElement = null;

    // Track currently loaded template
    let activeTemplateId = null;

    // ===========================================
    // Utility Functions
    // ===========================================

    /**
     * Debounce function to limit how often a function is called
     */
    function debounce(fn, delay) {
        let timeoutId;
        return function(...args) {
            clearTimeout(timeoutId);
            timeoutId = setTimeout(() => fn.apply(this, args), delay);
        };
    }

    // Currency configuration: symbol position and spacing
    const CURRENCY_CONFIG = {
        '$': { position: 'before', space: false },      // $100.00
        '€': { position: 'after', space: true },        // 100.00 €
        '£': { position: 'before', space: false },      // £100.00
        '¥': { position: 'before', space: false },      // ¥100
        '₹': { position: 'before', space: false },      // ₹100.00
        '₽': { position: 'after', space: true },        // 100.00 ₽
        '₴': { position: 'after', space: true },        // 100.00 ₴
        'zł': { position: 'after', space: true },       // 100.00 zł
        'CHF': { position: 'before', space: true },     // CHF 100.00
        'A$': { position: 'before', space: false },     // A$100.00
        'C$': { position: 'before', space: false }      // C$100.00
    };

    function formatCurrency(amount) {
        const num = parseFloat(amount) || 0;
        const symbol = state.invoice.currency;
        const config = CURRENCY_CONFIG[symbol] || { position: 'before', space: false };
        const formatted = num.toFixed(2);

        // User can override which side the symbol sits on; 'auto' keeps the natural side.
        const override = state.invoice.currencyPosition;
        const position = (override && override !== 'auto') ? override : config.position;

        if (position === 'after') {
            return config.space ? `${formatted} ${symbol}` : `${formatted}${symbol}`;
        } else {
            return config.space ? `${symbol} ${formatted}` : `${symbol}${formatted}`;
        }
    }

    /**
     * Display value for the Rate column: with currency symbol when enabled, raw number otherwise.
     */
    function formatRate(rate) {
        return state.invoice.showRateCurrency ? formatCurrency(rate) : String(rate);
    }

    /**
     * Parse a money value that may carry the current currency symbol/spacing back to a number.
     */
    function parseMoney(value) {
        const symbol = state.invoice.currency;
        const stripped = String(value).split(symbol).join('').trim();
        return parseFloat(stripped) || 0;
    }

    function formatDate(dateStr) {
        if (!dateStr) return '';
        const date = new Date(dateStr + 'T00:00:00');
        const format = state.invoice.dateFormat || 'dd.MM.yyyy';

        const dd = String(date.getDate()).padStart(2, '0');
        const d = String(date.getDate());
        const MM = String(date.getMonth() + 1).padStart(2, '0');
        const yyyy = String(date.getFullYear());

        const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
                           'July', 'August', 'September', 'October', 'November', 'December'];
        const monthShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                           'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

        const MMMM = monthNames[date.getMonth()];
        const MMM = monthShort[date.getMonth()];

        return format
            .replace('dd', dd)
            .replace('d', d)
            .replace('MMMM', MMMM)
            .replace('MMM', MMM)
            .replace('MM', MM)
            .replace('yyyy', yyyy);
    }

    function generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substring(2);
    }

    /**
     * Safely open date picker with fallback for browsers without showPicker support
     */
    function openDatePicker(inputElement) {
        if (typeof inputElement.showPicker === 'function') {
            try {
                inputElement.showPicker();
            } catch (e) {
                // showPicker can throw in some contexts, fall back to focus
                inputElement.focus();
                inputElement.click();
            }
        } else {
            // Fallback for browsers without showPicker (older Firefox/Safari)
            inputElement.focus();
            inputElement.click();
        }
    }

    /**
     * Generate date string for invoice number (DDMMYY format)
     */
    function getDateString() {
        const now = new Date();
        const dd = String(now.getDate()).padStart(2, '0');
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const yy = String(now.getFullYear()).slice(-2);
        return `${dd}${mm}${yy}`;
    }

    /**
     * Today's date as an ISO date string (YYYY-MM-DD).
     */
    function todayISO() {
        return new Date().toISOString().split('T')[0];
    }

    /**
     * Add days to an ISO date string (YYYY-MM-DD), returning a new ISO date string.
     * Building block for getWorkdayDueDate().
     */
    function addDays(dateStr, days) {
        const d = new Date(dateStr);
        d.setUTCDate(d.getUTCDate() + days);
        return d.toISOString().split('T')[0];
    }

    /**
     * Default payment window (in days) used when deriving a due date.
     */
    const DUE_DATE_DAYS = 10;

    /**
     * Number of days around a Friday that still snaps to it.
     */
    const DUE_DATE_FRIDAY_PULL = 2;

    /**
     * Derive a due date that always lands on a working day.
     * Starts at date + DUE_DATE_DAYS, then snaps to the nearest Friday when that
     * day is within DUE_DATE_FRIDAY_PULL days of one. This pulls Sat/Sun back to
     * Friday and pushes Wed/Thu forward to it, while Mon/Tue stay put.
     */
    function getWorkdayDueDate(dateStr) {
        const target = addDays(dateStr, DUE_DATE_DAYS);
        const day = new Date(target).getUTCDay(); // 0 = Sunday ... 6 = Saturday
        const forward = (5 - day + 7) % 7;
        const backward = (day - 5 + 7) % 7;

        if (forward <= DUE_DATE_FRIDAY_PULL) {
            return addDays(target, forward);
        }
        if (backward <= DUE_DATE_FRIDAY_PULL) {
            return addDays(target, -backward);
        }
        return target;
    }

    /**
     * Generate default invoice number based on current date
     * Format: PREFIX-DDMMYY (e.g., INV-190126 for Jan 19, 2026)
     * Preserves prefix from current number if available
     */
    function getDefaultInvoiceNumber(currentNumber) {
        const dateStr = getDateString();

        // If we have a current number, try to extract and preserve the prefix
        if (currentNumber) {
            const match = currentNumber.match(/^(.*\D)(\d+)$/);
            if (match) {
                return match[1] + dateStr;
            }
        }

        return `INV-${dateStr}`;
    }

    /**
     * Check if invoice number uses date format (ends with 6 digits like DDMMYY)
     */
    function isDateBasedInvoiceNumber(number) {
        if (!number) return false;
        // Match pattern like INV-190126 (prefix + 6 digits)
        return /^.*\D\d{6}$/.test(number);
    }

    /**
     * Auto-increment invoice number
     * - For date-based format (INV-190126): generates new date-based number with same prefix
     * - For sequential format (INV-001): increments the number
     */
    function incrementInvoiceNumber(currentNumber) {
        if (!currentNumber) {
            return getDefaultInvoiceNumber();
        }

        // If date-based format, generate new date-based number preserving prefix
        if (isDateBasedInvoiceNumber(currentNumber)) {
            return getDefaultInvoiceNumber(currentNumber);
        }

        // Find the numeric part at the end and increment
        const match = currentNumber.match(/^(.*?)(\d+)$/);
        if (match) {
            const prefix = match[1];
            const num = parseInt(match[2], 10);
            const paddedNum = String(num + 1).padStart(match[2].length, '0');
            return prefix + paddedNum;
        }

        // No number found, append -001
        return currentNumber + '-001';
    }

    /**
     * Reset invoice number to date-based format (preserves prefix)
     */
    function resetInvoiceNumber() {
        const newNumber = getDefaultInvoiceNumber(state.invoice.number);
        state.invoice.number = newNumber;
        elements.invoiceNumber.value = newNumber;
        elements.previewInvoiceNumber.textContent = newNumber;
        saveToStorage();
    }

    /**
     * Reset invoice number *and* both dates to today: the invoice date becomes
     * today and the due date is derived via getWorkdayDueDate().
     */
    function resetInvoiceDates() {
        const today = todayISO();
        const newNumber = getDefaultInvoiceNumber(state.invoice.number);
        const dueDate = getWorkdayDueDate(today);

        state.invoice.number = newNumber;
        state.invoice.date = today;
        state.invoice.dueDate = dueDate;

        elements.invoiceNumber.value = newNumber;
        elements.invoiceDate.value = today;
        elements.invoiceDateDisplay.value = formatDate(today);
        elements.invoiceDueDate.value = dueDate;
        elements.invoiceDueDateDisplay.value = formatDate(dueDate);

        // Force the preview text (bypass the focus check in updateEditableText)
        elements.previewInvoiceNumber.textContent = newNumber;
        elements.previewInvoiceDate.textContent = formatDate(today);
        elements.previewInvoiceDueDate.textContent = formatDate(dueDate);

        saveToStorage();
    }

    /**
     * Set nested state value by path (e.g., "company.name", "adjustments.discountValue")
     * Supports any depth of nesting
     */
    function setStateByPath(path, value) {
        const parts = path.split('.');
        let current = state;
        for (let i = 0; i < parts.length - 1; i++) {
            if (current[parts[i]] === undefined) {
                current[parts[i]] = {};
            }
            current = current[parts[i]];
        }
        current[parts[parts.length - 1]] = value;
    }

    /**
     * Get nested state value by path
     * Supports any depth of nesting
     */
    function getStateByPath(path) {
        const parts = path.split('.');
        let current = state;
        for (const part of parts) {
            if (current === undefined || current === null) {
                return '';
            }
            current = current[part];
        }
        return current !== undefined ? current : '';
    }

    // Map state paths to form element IDs
    const fieldToFormElement = {
        [FIELDS.COMPANY_NAME]: 'companyName',
        [FIELDS.COMPANY_INFO]: 'companyInfo',
        [FIELDS.CLIENT_NAME]: 'clientName',
        [FIELDS.CLIENT_INFO]: 'clientInfo',
        [FIELDS.INVOICE_NUMBER]: 'invoiceNumber',
        [FIELDS.NOTES]: 'invoiceNotes',
        [FIELDS.TERMS]: 'invoiceTerms',
        [FIELDS.BANK_DETAILS]: 'invoiceBank'
    };

    // Map state paths to preview element IDs for targeted updates
    const fieldToPreviewElement = {
        [FIELDS.COMPANY_NAME]: 'previewCompanyName',
        [FIELDS.COMPANY_INFO]: 'previewCompanyInfo',
        [FIELDS.CLIENT_NAME]: 'previewClientName',
        [FIELDS.CLIENT_INFO]: 'previewClientInfo',
        [FIELDS.INVOICE_NUMBER]: 'previewInvoiceNumber',
        [FIELDS.INVOICE_DATE]: 'previewInvoiceDate',
        [FIELDS.INVOICE_DUE_DATE]: 'previewInvoiceDueDate',
        [FIELDS.NOTES]: 'previewNotes',
        [FIELDS.TERMS]: 'previewTerms',
        [FIELDS.BANK_DETAILS]: 'previewBank'
    };

    // ===========================================
    // Data Binding System
    // ===========================================

    /**
     * Unified handler for form input changes
     * Reduces code duplication in event listeners
     */
    function handleFieldChange(field, value, options = {}) {
        const {
            parseAsNumber = false,
            immediate = false,
            updateTarget = 'all' // 'all', 'preview', 'totals', 'none'
        } = options;

        // Parse value if needed
        const parsedValue = parseAsNumber ? (parseFloat(value) || 0) : value;

        // Update state
        setStateByPath(field, parsedValue);

        // Update UI based on target
        if (updateTarget === 'all') {
            updatePreviewField(field, parsedValue);
            updateTotalsDisplay();
        } else if (updateTarget === 'preview') {
            updatePreviewField(field, parsedValue);
        } else if (updateTarget === 'totals') {
            updateTotalsDisplay();
        }

        // Save state
        saveState(immediate);
    }

    /**
     * Update a specific preview field instead of re-rendering everything
     */
    function updatePreviewField(field, value) {
        const previewElementKey = fieldToPreviewElement[field];
        if (previewElementKey && elements[previewElementKey]) {
            const el = elements[previewElementKey];
            // Only update if not currently focused (user editing)
            if (document.activeElement !== el) {
                // Handle date fields specially
                if (field === FIELDS.INVOICE_DATE || field === FIELDS.INVOICE_DUE_DATE) {
                    el.textContent = formatDate(value);
                } else {
                    el.textContent = value || '';
                }
            }
        }

        // Handle special cases
        if (field === FIELDS.NOTES || field === FIELDS.TERMS || field === FIELDS.BANK_DETAILS) {
            updateEmptyStates();
        }
    }

    /**
     * Setup data binding for a form element
     */
    function bindFormElement(elementKey, field, options = {}) {
        const element = elements[elementKey];
        if (!element) return;

        const eventType = element.tagName === 'SELECT' ? 'change' : 'input';

        element.addEventListener(eventType, (e) => {
            handleFieldChange(field, e.target.value, options);
            // Call optional callback after change
            if (options.onAfterChange) {
                options.onAfterChange(e.target.value);
            }
        });
    }

    // ===========================================
    // Storage Functions
    // ===========================================

    function saveToStorage() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (e) {
            console.error('Failed to save to localStorage:', e);
        }
    }

    // Debounced version for frequent updates (typing)
    const debouncedSave = debounce(saveToStorage, SAVE_DEBOUNCE_MS);

    // Use immediate save for important actions, debounced for typing
    function saveState(immediate = false) {
        if (immediate) {
            saveToStorage();
        } else {
            debouncedSave();
        }
    }

    function loadFromStorage() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) {
                const parsed = JSON.parse(saved);
                // Merge with default state to handle any missing properties
                state = {
                    ...state,
                    ...parsed,
                    company: { ...state.company, ...parsed.company },
                    client: { ...state.client, ...parsed.client },
                    invoice: { ...state.invoice, ...parsed.invoice },
                    adjustments: { ...state.adjustments, ...parsed.adjustments }
                };
                return true;
            }
        } catch (e) {
            console.error('Failed to load from localStorage:', e);
        }
        return false;
    }

    // ===========================================
    // Line Items Management
    // ===========================================

    function createLineItem(item = {}) {
        return {
            id: item.id || generateId(),
            description: item.description || '',
            quantity: item.quantity ?? 1,
            rate: item.rate || 0
        };
    }

    function addLineItem() {
        const item = createLineItem();
        state.items.push(item);
        renderLineItemEditor(item);
        updatePreview();
        saveToStorage();
    }

    function removeLineItem(id) {
        state.items = state.items.filter(item => item.id !== id);
        const row = document.querySelector(`[data-item-id="${id}"]`);
        if (row) row.remove();
        updatePreview();
        saveToStorage();
    }

    function updateLineItem(id, field, value) {
        const item = state.items.find(item => item.id === id);
        if (item) {
            item[field] = field === 'description' ? value : parseFloat(value) || 0;
            updatePreview();
            saveState(); // Debounced - called on every keystroke
        }
    }

    function renderLineItemEditor(item) {
        const row = document.createElement('div');
        row.className = 'line-item-row';
        row.dataset.itemId = item.id;

        row.innerHTML = `
            <input type="text" placeholder="Item description" value="${escapeHtml(item.description)}" data-field="description" title="Item description">
            <input type="number" placeholder="Qty" value="${item.quantity}" min="0" step="1" data-field="quantity" title="Quantity">
            <input type="number" placeholder="Rate" value="${item.rate}" min="0" step="0.01" data-field="rate" title="Rate per unit">
            <button type="button" class="btn-remove-item" title="Remove item">&times;</button>
        `;

        // Event listeners
        row.querySelectorAll('input').forEach(input => {
            input.addEventListener('input', (e) => {
                updateLineItem(item.id, e.target.dataset.field, e.target.value);
            });
        });

        row.querySelector('.btn-remove-item').addEventListener('click', () => {
            removeLineItem(item.id);
        });

        elements.lineItemsEditor.appendChild(row);
    }

    function escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // ===========================================
    // Logo Handling
    // ===========================================

    function handleLogoUpload(file) {
        if (!file) return;

        // Validate file type
        if (!file.type.startsWith('image/')) {
            alert('Please select an image file.');
            return;
        }

        // Validate file size (max 2MB)
        if (file.size > 2 * 1024 * 1024) {
            alert('Image size should be less than 2MB.');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            // Compress image if needed
            compressImage(e.target.result, 200, 160, (compressedData) => {
                state.company.logo = compressedData;
                updateLogoDropZone();
                updatePreview();
                saveToStorage();
                elements.btnRemoveLogo.style.display = 'inline-block';
            });
        };
        reader.readAsDataURL(file);
    }

    function compressImage(dataUrl, maxWidth, maxHeight, callback) {
        const img = new Image();
        img.onload = () => {
            let { width, height } = img;

            // Calculate new dimensions
            if (width > maxWidth || height > maxHeight) {
                const ratio = Math.min(maxWidth / width, maxHeight / height);
                width *= ratio;
                height *= ratio;
            }

            // Draw to canvas
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);

            // Convert to data URL
            callback(canvas.toDataURL('image/png', 0.8));
        };
        img.src = dataUrl;
    }

    function removeLogo() {
        state.company.logo = '';
        elements.companyLogo.value = '';
        elements.btnRemoveLogo.style.display = 'none';
        updateLogoDropZone();
        updatePreview();
        saveToStorage();
    }

    /**
     * Setup drag and drop for logo upload
     */
    function setupLogoDragDrop() {
        const dropZone = elements.logoDropZone;
        if (!dropZone) return;

        // Prevent default drag behaviors
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            dropZone.addEventListener(eventName, (e) => {
                e.preventDefault();
                e.stopPropagation();
            });
        });

        // Highlight drop zone when dragging over
        ['dragenter', 'dragover'].forEach(eventName => {
            dropZone.addEventListener(eventName, () => {
                dropZone.classList.add('drag-over');
            });
        });

        ['dragleave', 'drop'].forEach(eventName => {
            dropZone.addEventListener(eventName, () => {
                dropZone.classList.remove('drag-over');
            });
        });

        // Handle dropped files
        dropZone.addEventListener('drop', (e) => {
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                handleLogoUpload(files[0]);
            }
        });

        // Allow keyboard activation
        dropZone.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                elements.companyLogo.click();
            }
        });
    }

    /**
     * Update the logo drop zone preview
     */
    function updateLogoDropZone() {
        const dropZone = elements.logoDropZone;
        if (!dropZone) return;

        // Remove existing preview if any
        const existingPreview = dropZone.querySelector('.logo-preview');
        if (existingPreview) {
            existingPreview.remove();
        }

        if (state.company.logo) {
            dropZone.classList.add('has-logo');
            const img = document.createElement('img');
            img.src = state.company.logo;
            img.className = 'logo-preview';
            img.alt = 'Company logo preview';
            dropZone.appendChild(img);
        } else {
            dropZone.classList.remove('has-logo');
        }
    }

    // ===========================================
    // Calculations
    // ===========================================

    function calculateTotals() {
        // Calculate subtotal
        const subtotal = state.items.reduce((sum, item) => {
            return sum + (item.quantity * item.rate);
        }, 0);

        // Calculate discount
        let discountAmount = 0;
        if (state.adjustments.discountValue > 0) {
            if (state.adjustments.discountType === 'percent') {
                discountAmount = subtotal * (state.adjustments.discountValue / 100);
            } else {
                discountAmount = state.adjustments.discountValue;
            }
        }

        const afterDiscount = subtotal - discountAmount;

        // Calculate tax
        let taxAmount = 0;
        if (state.adjustments.taxValue > 0) {
            if (state.adjustments.taxType === 'percent') {
                taxAmount = afterDiscount * (state.adjustments.taxValue / 100);
            } else {
                taxAmount = state.adjustments.taxValue;
            }
        }

        // Calculate total
        const shipping = state.adjustments.shipping || 0;
        const total = afterDiscount + taxAmount + shipping;

        return {
            subtotal,
            discountAmount,
            taxAmount,
            shipping,
            total
        };
    }

    // ===========================================
    // Preview Update
    // ===========================================

    // Helper to update editable element only if not focused
    function updateEditableText(el, value) {
        if (document.activeElement !== el) {
            el.textContent = value || '';
        }
    }

    function updatePreview() {
        // Company info
        if (state.company.logo) {
            elements.previewLogo.innerHTML = '';
            const logoImg = document.createElement('img');
            logoImg.src = state.company.logo;
            logoImg.alt = 'Logo';
            elements.previewLogo.appendChild(logoImg);
        } else {
            elements.previewLogo.innerHTML = '';
        }

        // Update editable fields only if not being edited
        updateEditableText(elements.previewCompanyName, state.company.name || 'Your Company Name');
        updateEditableText(elements.previewCompanyInfo, state.company.info);

        // Client info
        updateEditableText(elements.previewClientName, state.client.name);
        updateEditableText(elements.previewClientInfo, state.client.info);

        // Invoice details
        const invoiceNum = state.invoice.number || getDefaultInvoiceNumber();
        updateEditableText(elements.previewInvoiceNumber, invoiceNum);
        updateEditableText(elements.previewInvoiceDate, formatDate(state.invoice.date));
        updateEditableText(elements.previewInvoiceDueDate, formatDate(state.invoice.dueDate));

        // Line items
        renderPreviewLineItems();

        // Update totals
        updateTotalsDisplay();

        // Notes & Terms & Bank Details
        updateEditableText(elements.previewNotes, state.notes);
        updateEditableText(elements.previewTerms, state.terms);
        updateEditableText(elements.previewBank, state.bankDetails);

        // Update empty state classes for print hiding
        updateEmptyStates();
    }

    function updateEmptyStates() {
        // Toggle 'is-empty' class based on actual content
        const notesEmpty = !state.notes || state.notes.trim() === '';
        const termsEmpty = !state.terms || state.terms.trim() === '';
        const bankEmpty = !state.bankDetails || state.bankDetails.trim() === '';

        elements.previewNotesSection.classList.toggle('is-empty', notesEmpty);
        elements.previewTermsSection.classList.toggle('is-empty', termsEmpty);
        elements.previewBankSection.classList.toggle('is-empty', bankEmpty);

        // Also ensure the innerHTML is truly empty for CSS :empty selector
        if (notesEmpty) {
            elements.previewNotes.innerHTML = '';
        }
        if (termsEmpty) {
            elements.previewTerms.innerHTML = '';
        }
        if (bankEmpty) {
            elements.previewBank.innerHTML = '';
        }
    }

    /**
     * Create a single line item row element
     */
    function createPreviewLineItemRow(item) {
        const amount = item.quantity * item.rate;
        const row = document.createElement('tr');
        row.dataset.itemId = item.id;
        row.innerHTML = `
            <td class="item-description" contenteditable="true" data-field="description" role="textbox" aria-label="Item description">${escapeHtml(item.description) || ''}</td>
            <td class="item-quantity" contenteditable="true" data-field="quantity" role="textbox" aria-label="Quantity">${item.quantity}</td>
            <td class="item-rate" contenteditable="true" data-field="rate" role="textbox" aria-label="Rate">${formatRate(item.rate)}</td>
            <td class="item-amount">${formatCurrency(amount)}</td>
            <td class="item-remove no-print"><button type="button" class="btn-remove-row" title="Remove item" aria-label="Remove item">&times;</button></td>
        `;

        // Add event listeners for inline editing
        row.querySelectorAll('td[contenteditable]').forEach(cell => {
            cell.addEventListener('blur', (e) => handlePreviewItemEdit(e, item.id));
            cell.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    cell.blur();
                }
            });
        });

        // While editing the rate, show the raw number (without the currency symbol)
        const rateCell = row.querySelector('.item-rate');
        if (rateCell) {
            rateCell.addEventListener('focus', () => {
                rateCell.textContent = item.rate;
            });
        }

        // Add remove button listener
        row.querySelector('.btn-remove-row').addEventListener('click', () => {
            removeLineItem(item.id);
        });

        // Apply font styles to cells
        row.querySelectorAll('td[contenteditable]').forEach(cell => {
            applyFontStyleToElement(cell);
        });

        return row;
    }

    /**
     * Update a single line item row without rebuilding it
     */
    function updatePreviewLineItemRow(itemId) {
        const item = state.items.find(i => i.id === itemId);
        if (!item) return;

        const row = elements.previewLineItems.querySelector(`tr[data-item-id="${itemId}"]`);
        if (!row) return;

        // Only update cells that aren't being edited
        const descCell = row.querySelector('.item-description');
        const qtyCell = row.querySelector('.item-quantity');
        const rateCell = row.querySelector('.item-rate');
        const amountCell = row.querySelector('.item-amount');

        if (descCell && document.activeElement !== descCell) {
            descCell.textContent = item.description;
        }
        if (qtyCell && document.activeElement !== qtyCell) {
            qtyCell.textContent = item.quantity;
        }
        if (rateCell && document.activeElement !== rateCell) {
            rateCell.textContent = formatRate(item.rate);
        }
        if (amountCell) {
            amountCell.textContent = formatCurrency(item.quantity * item.rate);
        }
    }

    /**
     * Render preview line items - optimized to only rebuild when necessary
     */
    function renderPreviewLineItems(forceRebuild = false) {
        const existingRows = elements.previewLineItems.querySelectorAll('tr[data-item-id]');
        const existingIds = new Set(Array.from(existingRows).map(r => r.dataset.itemId));
        const stateIds = new Set(state.items.map(i => i.id));

        // Check if we need a full rebuild
        const needsRebuild = forceRebuild ||
            existingIds.size !== stateIds.size ||
            ![...existingIds].every(id => stateIds.has(id));

        if (state.items.length === 0) {
            elements.previewLineItems.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align: center; color: var(--text-muted); padding: 20px;">
                        No items added yet
                    </td>
                </tr>
            `;
            return;
        }

        if (needsRebuild) {
            // Full rebuild needed
            elements.previewLineItems.innerHTML = '';
            state.items.forEach(item => {
                const row = createPreviewLineItemRow(item);
                elements.previewLineItems.appendChild(row);
            });
        } else {
            // Just update existing rows
            state.items.forEach(item => {
                updatePreviewLineItemRow(item.id);
            });
        }
    }

    function handlePreviewItemEdit(e, itemId) {
        const cell = e.target;
        const field = cell.dataset.field;
        let value = cell.textContent.trim();

        const item = state.items.find(i => i.id === itemId);
        if (!item) return;

        if (field === 'description') {
            item.description = value;
        } else if (field === 'quantity') {
            item.quantity = parseFloat(value) || 0;
            cell.textContent = item.quantity; // Normalize display
        } else if (field === 'rate') {
            item.rate = parseMoney(value); // strip any currency symbol the user kept
            cell.textContent = formatRate(item.rate); // Normalize display
        }

        // Update the amount cell
        const row = cell.closest('tr');
        const amountCell = row.querySelector('.item-amount');
        if (amountCell) {
            amountCell.textContent = formatCurrency(item.quantity * item.rate);
        }

        // Sync to left panel editor
        syncLineItemToEditor(item);

        updateTotalsDisplay();
        saveToStorage();
    }

    function syncLineItemToEditor(item) {
        const editorRow = document.querySelector(`.line-item-row[data-item-id="${item.id}"]`);
        if (editorRow) {
            const descInput = editorRow.querySelector('input[data-field="description"]');
            const qtyInput = editorRow.querySelector('input[data-field="quantity"]');
            const rateInput = editorRow.querySelector('input[data-field="rate"]');

            if (descInput) descInput.value = item.description;
            if (qtyInput) qtyInput.value = item.quantity;
            if (rateInput) rateInput.value = item.rate;
        }
    }

    function updateLineItemAmounts() {
        const rows = elements.previewLineItems.querySelectorAll('tr');
        rows.forEach((row, index) => {
            if (state.items[index]) {
                const item = state.items[index];
                const amountCell = row.querySelector('.item-amount');
                if (amountCell) {
                    amountCell.textContent = formatCurrency(item.quantity * item.rate);
                }
                // Keep the Rate column's currency symbol in sync (e.g. after a currency change)
                const rateCell = row.querySelector('.item-rate');
                if (rateCell && document.activeElement !== rateCell) {
                    rateCell.textContent = formatRate(item.rate);
                }
            }
        });
    }

    function updateTotalsDisplay() {
        const totals = calculateTotals();

        // Update line item amounts (for currency changes)
        updateLineItemAmounts();

        elements.previewSubtotal.textContent = formatCurrency(totals.subtotal);
        const subtotalHidden = state.invoice.showSubtotal === false;
        elements.previewSubtotalRow.style.display = subtotalHidden ? 'none' : '';
        // Hide the divider line above the total when the subtotal row is hidden.
        elements.previewTotals.classList.toggle('no-subtotal', subtotalHidden);

        // Discount
        if (state.adjustments.discountValue > 0) {
            elements.previewDiscountRow.style.display = '';
            const discountLabel = state.adjustments.discountType === 'percent'
                ? `Discount (${state.adjustments.discountValue}%):`
                : 'Discount:';
            elements.previewDiscountLabel.textContent = discountLabel;
            elements.previewDiscount.textContent = '-' + formatCurrency(totals.discountAmount);
        } else {
            elements.previewDiscountRow.style.display = 'none';
        }

        // Tax
        if (state.adjustments.taxValue > 0) {
            elements.previewTaxRow.style.display = '';
            const taxLabel = state.adjustments.taxType === 'percent'
                ? `Tax (${state.adjustments.taxValue}%):`
                : 'Tax:';
            elements.previewTaxLabel.textContent = taxLabel;
            elements.previewTax.textContent = formatCurrency(totals.taxAmount);
        } else {
            elements.previewTaxRow.style.display = 'none';
        }

        // Shipping
        if (state.adjustments.shipping > 0) {
            elements.previewShippingRow.style.display = '';
            elements.previewShipping.textContent = formatCurrency(totals.shipping);
        } else {
            elements.previewShippingRow.style.display = 'none';
        }

        elements.previewTotal.textContent = formatCurrency(totals.total);
        elements.previewBalanceDue.textContent = formatCurrency(totals.total);
    }

    // ===========================================
    // Form Binding
    // ===========================================

    function bindFormToState() {
        // Company fields
        elements.companyName.value = state.company.name;
        elements.companyInfo.value = state.company.info;

        if (state.company.logo) {
            elements.btnRemoveLogo.style.display = 'inline-block';
        }

        // Client fields
        elements.clientName.value = state.client.name;
        elements.clientInfo.value = state.client.info;

        // Invoice fields
        elements.invoiceNumber.value = state.invoice.number;
        elements.invoiceDate.value = state.invoice.date;
        elements.invoiceDateDisplay.value = formatDate(state.invoice.date);
        elements.invoiceDueDate.value = state.invoice.dueDate;
        elements.invoiceDueDateDisplay.value = formatDate(state.invoice.dueDate);
        elements.invoiceCurrency.value = state.invoice.currency;
        elements.currencyPosition.value = state.invoice.currencyPosition || 'auto';
        elements.showRateCurrency.checked = state.invoice.showRateCurrency !== false;
        elements.showSubtotal.checked = state.invoice.showSubtotal !== false;
        elements.dateFormat.value = state.invoice.dateFormat;
        elements.logoPosition.value = state.invoice.logoPosition || 'left';

        // Adjustments
        elements.discountValue.value = state.adjustments.discountValue || '';
        elements.discountType.value = state.adjustments.discountType;
        elements.taxValue.value = state.adjustments.taxValue || '';
        elements.taxType.value = state.adjustments.taxType;
        elements.shippingValue.value = state.adjustments.shipping || '';

        // Notes & Bank Details
        elements.invoiceNotes.value = state.notes;
        elements.invoiceTerms.value = state.terms;
        elements.invoiceBank.value = state.bankDetails;

        // Line items
        elements.lineItemsEditor.innerHTML = '';
        state.items.forEach(item => renderLineItemEditor(item));
    }

    function setupEventListeners() {
        // Logo handlers (special cases)
        elements.companyLogo.addEventListener('change', (e) => {
            handleLogoUpload(e.target.files[0]);
        });
        elements.btnRemoveLogo.addEventListener('click', removeLogo);
        elements.btnRemoveLogoPreview.addEventListener('click', removeLogo);

        // Use data binding for text/textarea fields
        bindFormElement('companyName', FIELDS.COMPANY_NAME, { updateTarget: 'preview' });
        bindFormElement('companyInfo', FIELDS.COMPANY_INFO, { updateTarget: 'preview' });
        bindFormElement('clientName', FIELDS.CLIENT_NAME, { updateTarget: 'preview' });
        bindFormElement('clientInfo', FIELDS.CLIENT_INFO, { updateTarget: 'preview' });
        bindFormElement('invoiceNumber', FIELDS.INVOICE_NUMBER, { updateTarget: 'preview' });

        // Date fields - custom handling with formatted display
        setupLeftPanelDatePickers();

        // Currency and date format affect display of multiple elements
        bindFormElement('invoiceCurrency', FIELDS.INVOICE_CURRENCY, { updateTarget: 'totals', immediate: true });
        bindFormElement('dateFormat', FIELDS.INVOICE_DATE_FORMAT, {
            updateTarget: 'none',
            immediate: true,
            onAfterChange: () => {
                // Update both preview and left panel date displays
                updatePreview();
                elements.invoiceDateDisplay.value = formatDate(state.invoice.date);
                elements.invoiceDueDateDisplay.value = formatDate(state.invoice.dueDate);
            }
        });

        // Logo position (special handler)
        elements.logoPosition.addEventListener('change', (e) => {
            setStateByPath(FIELDS.INVOICE_LOGO_POSITION, e.target.value);
            applyLogoPosition();
            saveState(true);
        });

        // Currency symbol position (affects every formatted amount)
        elements.currencyPosition.addEventListener('change', (e) => {
            setStateByPath(FIELDS.INVOICE_CURRENCY_POSITION, e.target.value);
            updateTotalsDisplay();
            saveState(true);
        });

        // Toggle currency symbol in the Rate column
        elements.showRateCurrency.addEventListener('change', (e) => {
            setStateByPath(FIELDS.INVOICE_SHOW_RATE_CURRENCY, e.target.checked);
            updateTotalsDisplay();
            saveState(true);
        });

        // Toggle the Subtotal row in the totals table
        elements.showSubtotal.addEventListener('change', (e) => {
            setStateByPath(FIELDS.INVOICE_SHOW_SUBTOTAL, e.target.checked);
            updateTotalsDisplay();
            saveState(true);
        });

        // Adjustments - all affect totals
        bindFormElement('discountValue', FIELDS.DISCOUNT_VALUE, { parseAsNumber: true, updateTarget: 'totals' });
        bindFormElement('discountType', FIELDS.DISCOUNT_TYPE, { updateTarget: 'totals', immediate: true });
        bindFormElement('taxValue', FIELDS.TAX_VALUE, { parseAsNumber: true, updateTarget: 'totals' });
        bindFormElement('taxType', FIELDS.TAX_TYPE, { updateTarget: 'totals', immediate: true });
        bindFormElement('shippingValue', FIELDS.SHIPPING, { parseAsNumber: true, updateTarget: 'totals' });

        // Notes & Bank Details
        bindFormElement('invoiceNotes', FIELDS.NOTES, { updateTarget: 'preview' });
        bindFormElement('invoiceTerms', FIELDS.TERMS, { updateTarget: 'preview' });
        bindFormElement('invoiceBank', FIELDS.BANK_DETAILS, { updateTarget: 'preview' });

        // Buttons
        elements.btnAddItem.addEventListener('click', addLineItem);
        elements.btnAddItemPreview.addEventListener('click', addLineItem);
        elements.btnPrint.addEventListener('click', () => window.print());
        elements.btnExportPdf.addEventListener('click', exportToPdf);

        // The browser uses document.title as the default "Save as PDF" file name,
        // so swap in "Invoice <number>" while printing (covers both the Print
        // button and Ctrl+P), then restore the original title afterwards.
        let titleBeforePrint = null;
        window.addEventListener('beforeprint', () => {
            titleBeforePrint = document.title;
            document.title = getInvoiceFilename();
        });
        window.addEventListener('afterprint', () => {
            if (titleBeforePrint !== null) {
                document.title = titleBeforePrint;
                titleBeforePrint = null;
            }
        });
        elements.btnNew.addEventListener('click', resetInvoice);
        elements.btnResetInvoiceNumber.addEventListener('click', resetInvoiceNumber);
        elements.btnResetInvoiceDates.addEventListener('click', resetInvoiceDates);
        elements.btnResetInvoiceNumberPreview.addEventListener('click', resetInvoiceNumber);
        elements.btnSaveTemplate.addEventListener('click', saveAsTemplate);

        // Template import/export
        elements.btnExportTemplates.addEventListener('click', exportTemplates);
        elements.btnImportTemplates.addEventListener('click', () => {
            elements.importTemplatesFile.click();
        });
        elements.importTemplatesFile.addEventListener('change', (e) => {
            importTemplates(e.target.files[0]);
        });

        // Section remove buttons (Notes, Terms, Bank)
        document.querySelectorAll('.btn-remove-section').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const target = e.target.dataset.target;
                clearSection(target);
            });
        });

        // Setup inline editing on preview
        setupInlineEditing();
    }

    function clearSection(target) {
        if (target === 'notes') {
            state.notes = '';
            elements.invoiceNotes.value = '';
            elements.previewNotes.textContent = '';
            elements.previewNotes.innerHTML = '';
        } else if (target === 'terms') {
            state.terms = '';
            elements.invoiceTerms.value = '';
            elements.previewTerms.textContent = '';
            elements.previewTerms.innerHTML = '';
        } else if (target === 'bankDetails') {
            state.bankDetails = '';
            elements.invoiceBank.value = '';
            elements.previewBank.textContent = '';
            elements.previewBank.innerHTML = '';
        }
        updateEmptyStates();
        saveToStorage();
    }

    // ===========================================
    // Inline Editing
    // ===========================================

    function setupInlineEditing() {
        const editables = document.querySelectorAll('.editable[data-field]');

        editables.forEach(el => {
            // Skip date fields - they use date pickers
            if (el.classList.contains('editable-date')) {
                return;
            }

            // Handle input/blur to sync changes
            el.addEventListener('blur', handleInlineEdit);
            el.addEventListener('input', handleInlineEditInput);

            // Prevent Enter from creating new lines in single-line fields
            el.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && !el.matches('p[data-field="company.info"], p[data-field="client.info"], p[data-field="notes"], p[data-field="terms"], p[data-field="bankDetails"]')) {
                    e.preventDefault();
                    el.blur();
                }
            });
        });

        // Setup date picker interactions
        setupDatePickers();
    }

    function setupDatePickers() {
        // Invoice Date
        elements.previewInvoiceDate.addEventListener('click', () => {
            elements.previewDatePicker.value = state.invoice.date || '';
            openDatePicker(elements.previewDatePicker);
        });

        elements.previewDatePicker.addEventListener('change', (e) => {
            state.invoice.date = e.target.value;
            elements.invoiceDate.value = e.target.value;
            elements.invoiceDateDisplay.value = formatDate(e.target.value);
            // Force update the preview text (bypass focus check)
            elements.previewInvoiceDate.textContent = formatDate(e.target.value);
            saveToStorage();
        });

        // Due Date
        elements.previewInvoiceDueDate.addEventListener('click', () => {
            elements.previewDueDatePicker.value = state.invoice.dueDate || '';
            openDatePicker(elements.previewDueDatePicker);
        });

        elements.previewDueDatePicker.addEventListener('change', (e) => {
            state.invoice.dueDate = e.target.value;
            elements.invoiceDueDate.value = e.target.value;
            elements.invoiceDueDateDisplay.value = formatDate(e.target.value);
            // Force update the preview text (bypass focus check)
            elements.previewInvoiceDueDate.textContent = formatDate(e.target.value);
            saveToStorage();
        });
    }

    function setupLeftPanelDatePickers() {
        // Invoice Date
        elements.invoiceDateDisplay.addEventListener('click', () => {
            elements.invoiceDate.value = state.invoice.date || '';
            openDatePicker(elements.invoiceDate);
        });

        elements.invoiceDate.addEventListener('change', (e) => {
            state.invoice.date = e.target.value;
            elements.invoiceDateDisplay.value = formatDate(e.target.value);
            // Update preview
            elements.previewInvoiceDate.textContent = formatDate(e.target.value);
            saveState();
        });

        // Due Date
        elements.invoiceDueDateDisplay.addEventListener('click', () => {
            elements.invoiceDueDate.value = state.invoice.dueDate || '';
            openDatePicker(elements.invoiceDueDate);
        });

        elements.invoiceDueDate.addEventListener('change', (e) => {
            state.invoice.dueDate = e.target.value;
            elements.invoiceDueDateDisplay.value = formatDate(e.target.value);
            // Update preview
            elements.previewInvoiceDueDate.textContent = formatDate(e.target.value);
            saveState();
        });
    }

    function handleInlineEditInput(e) {
        const el = e.target;
        const field = el.dataset.field;

        // For date fields, store the raw text (user types formatted date)
        if (field === 'invoice.date' || field === 'invoice.dueDate') {
            // Don't update state on every keystroke for dates
            return;
        }

        const value = el.innerText.trim();
        setStateByPath(field, value);

        // Sync to form element
        syncToForm(field, value);

        // Update empty states for notes/terms/bank (controls print visibility)
        if (field === 'notes' || field === 'terms' || field === 'bankDetails') {
            updateEmptyStates();
        }

        saveState(); // Debounced - called on every keystroke
    }

    function handleInlineEdit(e) {
        const el = e.target;
        const field = el.dataset.field;
        const value = el.innerText.trim();

        // Handle date fields specially - try to parse and store as ISO date
        if (field === 'invoice.date' || field === 'invoice.dueDate') {
            const parsed = parseDateInput(value);
            if (parsed) {
                setStateByPath(field, parsed);
                // Update the form date input
                if (field === 'invoice.date') {
                    elements.invoiceDate.value = parsed;
                } else {
                    elements.invoiceDueDate.value = parsed;
                }
            }
        } else {
            setStateByPath(field, value);
            syncToForm(field, value);
        }

        // Update empty states for notes/terms/bank (controls print visibility)
        if (field === 'notes' || field === 'terms' || field === 'bankDetails') {
            updateEmptyStates();
        }

        saveToStorage();
        // Update totals display (in case currency affects display)
        updateTotalsDisplay();
    }

    function syncToForm(field, value) {
        const formElementKey = fieldToFormElement[field];
        if (formElementKey && elements[formElementKey]) {
            const formEl = elements[formElementKey];
            if (formEl.tagName === 'TEXTAREA') {
                formEl.value = value;
            } else {
                formEl.value = value;
            }
        }
    }

    function parseDateInput(text) {
        if (!text) return '';

        // Try to parse various date formats
        const date = new Date(text);
        if (!isNaN(date.getTime())) {
            return date.toISOString().split('T')[0];
        }

        // Try parsing common formats manually
        // e.g., "December 30, 2025" or "30 December 2025"
        const months = ['january', 'february', 'march', 'april', 'may', 'june',
                        'july', 'august', 'september', 'october', 'november', 'december'];

        const normalized = text.toLowerCase().replace(/,/g, '');
        const parts = normalized.split(/\s+/);

        if (parts.length >= 3) {
            let day, month, year;

            for (const part of parts) {
                const monthIndex = months.findIndex(m => m.startsWith(part) || part.startsWith(m.substring(0, 3)));
                if (monthIndex >= 0) {
                    month = monthIndex + 1;
                } else if (part.length === 4 && !isNaN(parseInt(part))) {
                    year = parseInt(part);
                } else if (!isNaN(parseInt(part))) {
                    day = parseInt(part);
                }
            }

            if (day && month && year) {
                return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            }
        }

        return '';
    }

    // ===========================================
    // Font Styling
    // ===========================================

    function setupFontSettings() {
        // Default font family
        elements.defaultFontFamily.addEventListener('change', (e) => {
            state.fontStyles.default.fontFamily = e.target.value;
            applyAllFontStyles();
            saveToStorage();
        });

        // Default font size
        elements.defaultFontSize.addEventListener('change', (e) => {
            state.fontStyles.default.fontSize = e.target.value;
            applyAllFontStyles();
            saveToStorage();
        });

        // Default bold
        elements.defaultBold.addEventListener('click', () => {
            state.fontStyles.default.bold = !state.fontStyles.default.bold;
            elements.defaultBold.classList.toggle('active', state.fontStyles.default.bold);
            applyAllFontStyles();
            saveToStorage();
        });

        // Default italic
        elements.defaultItalic.addEventListener('click', () => {
            state.fontStyles.default.italic = !state.fontStyles.default.italic;
            elements.defaultItalic.classList.toggle('active', state.fontStyles.default.italic);
            applyAllFontStyles();
            saveToStorage();
        });

        // Bind initial values
        elements.defaultFontFamily.value = state.fontStyles.default.fontFamily;
        elements.defaultFontSize.value = state.fontStyles.default.fontSize;
        elements.defaultBold.classList.toggle('active', state.fontStyles.default.bold);
        elements.defaultItalic.classList.toggle('active', state.fontStyles.default.italic);
    }

    function setupFontToolbar() {
        // Show toolbar on focus of editable elements
        document.addEventListener('focusin', (e) => {
            const el = e.target;
            if (el.matches('.editable[data-field], .invoice-items td[contenteditable]')) {
                currentEditableElement = el;
                showFontToolbar(el);
            }
        });

        // Hide toolbar when clicking outside
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.font-toolbar') &&
                !e.target.matches('.editable[data-field], .invoice-items td[contenteditable]')) {
                hideFontToolbar();
            }
        });

        // Toolbar font family change
        elements.toolbarFontFamily.addEventListener('change', (e) => {
            if (!currentEditableElement) return;
            const field = getElementField(currentEditableElement);
            if (!field) return;

            if (e.target.value === '') {
                // Reset to default
                delete state.fontStyles.elements[field]?.fontFamily;
                cleanupElementStyles(field);
            } else {
                ensureElementStyle(field);
                state.fontStyles.elements[field].fontFamily = e.target.value;
            }
            applyFontStyleToElement(currentEditableElement);
            saveToStorage();
        });

        // Toolbar font size change
        elements.toolbarFontSize.addEventListener('change', (e) => {
            if (!currentEditableElement) return;
            const field = getElementField(currentEditableElement);
            if (!field) return;

            if (e.target.value === '') {
                delete state.fontStyles.elements[field]?.fontSize;
                cleanupElementStyles(field);
            } else {
                ensureElementStyle(field);
                state.fontStyles.elements[field].fontSize = e.target.value;
            }
            applyFontStyleToElement(currentEditableElement);
            saveToStorage();
        });

        // Toolbar bold
        elements.toolbarBold.addEventListener('click', () => {
            if (!currentEditableElement) return;
            const field = getElementField(currentEditableElement);
            if (!field) return;

            ensureElementStyle(field);
            const current = state.fontStyles.elements[field].bold;
            if (current === undefined) {
                state.fontStyles.elements[field].bold = !state.fontStyles.default.bold;
            } else {
                state.fontStyles.elements[field].bold = !current;
            }
            elements.toolbarBold.classList.toggle('active', getEffectiveStyle(field, 'bold'));
            applyFontStyleToElement(currentEditableElement);
            saveToStorage();
        });

        // Toolbar italic
        elements.toolbarItalic.addEventListener('click', () => {
            if (!currentEditableElement) return;
            const field = getElementField(currentEditableElement);
            if (!field) return;

            ensureElementStyle(field);
            const current = state.fontStyles.elements[field].italic;
            if (current === undefined) {
                state.fontStyles.elements[field].italic = !state.fontStyles.default.italic;
            } else {
                state.fontStyles.elements[field].italic = !current;
            }
            elements.toolbarItalic.classList.toggle('active', getEffectiveStyle(field, 'italic'));
            applyFontStyleToElement(currentEditableElement);
            saveToStorage();
        });

        // Toolbar underline
        elements.toolbarUnderline.addEventListener('click', () => {
            if (!currentEditableElement) return;
            const field = getElementField(currentEditableElement);
            if (!field) return;

            ensureElementStyle(field);
            state.fontStyles.elements[field].underline = !state.fontStyles.elements[field].underline;
            elements.toolbarUnderline.classList.toggle('active', state.fontStyles.elements[field].underline);
            applyFontStyleToElement(currentEditableElement);
            saveToStorage();
        });

        // Toolbar clear - reset element to use global settings
        elements.toolbarClear.addEventListener('click', () => {
            if (!currentEditableElement) return;
            const field = getElementField(currentEditableElement);
            if (!field) return;

            // Remove element-specific styles
            delete state.fontStyles.elements[field];

            // Apply default styles to element
            applyFontStyleToElement(currentEditableElement);

            // Update toolbar to reflect defaults
            elements.toolbarFontFamily.value = '';
            elements.toolbarFontSize.value = '';
            elements.toolbarBold.classList.toggle('active', state.fontStyles.default.bold);
            elements.toolbarItalic.classList.toggle('active', state.fontStyles.default.italic);
            elements.toolbarUnderline.classList.remove('active');

            saveToStorage();
        });
    }

    function getElementField(el) {
        // For table cells, use a composite key
        if (el.matches('.invoice-items td[contenteditable]')) {
            return 'lineItem.' + el.dataset.field;
        }
        return el.dataset.field;
    }

    function ensureElementStyle(field) {
        if (!state.fontStyles.elements[field]) {
            state.fontStyles.elements[field] = {};
        }
    }

    function cleanupElementStyles(field) {
        if (state.fontStyles.elements[field] &&
            Object.keys(state.fontStyles.elements[field]).length === 0) {
            delete state.fontStyles.elements[field];
        }
    }

    function getEffectiveStyle(field, property) {
        const elementStyle = state.fontStyles.elements[field];
        if (elementStyle && elementStyle[property] !== undefined) {
            return elementStyle[property];
        }
        return state.fontStyles.default[property];
    }

    function showFontToolbar(el) {
        const field = getElementField(el);
        const rect = el.getBoundingClientRect();

        // Position toolbar above the element
        elements.fontToolbar.style.display = 'flex';
        elements.fontToolbar.style.left = rect.left + 'px';
        elements.fontToolbar.style.top = (rect.top - 40) + 'px';

        // If toolbar would go off-screen at top, show below
        if (rect.top - 40 < 10) {
            elements.fontToolbar.style.top = (rect.bottom + 5) + 'px';
        }

        // Update toolbar state
        const elementStyle = state.fontStyles.elements[field] || {};
        elements.toolbarFontFamily.value = elementStyle.fontFamily || '';
        elements.toolbarFontSize.value = elementStyle.fontSize || '';
        elements.toolbarBold.classList.toggle('active', getEffectiveStyle(field, 'bold'));
        elements.toolbarItalic.classList.toggle('active', getEffectiveStyle(field, 'italic'));
        elements.toolbarUnderline.classList.toggle('active', elementStyle.underline || false);
    }

    function hideFontToolbar() {
        elements.fontToolbar.style.display = 'none';
        currentEditableElement = null;
    }

    function applyFontStyleToElement(el) {
        if (!state.fontStyles || !state.fontStyles.default) return;

        const field = getElementField(el);
        const fontFamily = getEffectiveStyle(field, 'fontFamily');
        const fontSize = getEffectiveStyle(field, 'fontSize');
        const bold = getEffectiveStyle(field, 'bold');
        const italic = getEffectiveStyle(field, 'italic');
        const underline = state.fontStyles.elements?.[field]?.underline || false;

        el.style.fontFamily = fontFamily;
        el.style.fontSize = fontSize + 'px';
        el.style.fontWeight = bold ? 'bold' : 'normal';
        el.style.fontStyle = italic ? 'italic' : 'normal';
        el.style.textDecoration = underline ? 'underline' : 'none';
    }

    function applyAllFontStyles() {
        // Apply to all editable elements
        document.querySelectorAll('.editable[data-field]').forEach(el => {
            applyFontStyleToElement(el);
        });

        // Apply to line item cells
        document.querySelectorAll('.invoice-items td[contenteditable]').forEach(el => {
            applyFontStyleToElement(el);
        });

        // Apply default font to invoice body
        const invoice = document.querySelector('.invoice');
        if (invoice) {
            invoice.style.fontFamily = state.fontStyles.default.fontFamily;
        }
    }

    // ===========================================
    // Logo Position
    // ===========================================

    function applyLogoPosition() {
        // Remove all position classes
        elements.invoice.classList.remove('logo-left', 'logo-right', 'logo-top', 'logo-bottom');
        // Add current position class
        const position = state.invoice.logoPosition || 'left';
        elements.invoice.classList.add('logo-' + position);
    }

    // ===========================================
    // Template Management
    // ===========================================

    function getTemplates() {
        try {
            const saved = localStorage.getItem(TEMPLATES_KEY);
            return saved ? JSON.parse(saved) : [];
        } catch (e) {
            console.error('Failed to load templates:', e);
            return [];
        }
    }

    function saveTemplates(templates) {
        try {
            localStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates));
        } catch (e) {
            console.error('Failed to save templates:', e);
        }
    }

    function generateDefaultTemplateName() {
        const now = new Date();
        const yyyy = now.getFullYear();
        const MM = String(now.getMonth() + 1).padStart(2, '0');
        const dd = String(now.getDate()).padStart(2, '0');
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        return `Template ${yyyy}-${MM}-${dd} ${hh}:${mm}`;
    }

    function saveAsTemplate() {
        const name = elements.templateName.value.trim() || generateDefaultTemplateName();
        const templates = getTemplates();

        // Check limit
        if (templates.length >= MAX_TEMPLATES) {
            alert(`Maximum ${MAX_TEMPLATES} templates allowed. Please delete one first.`);
            return;
        }

        // Create template (copy of current state without dates)
        const template = {
            id: generateId(),
            name: name,
            createdAt: new Date().toISOString(),
            data: {
                company: { ...state.company },
                client: { ...state.client },
                invoice: {
                    number: state.invoice.number,
                    currency: state.invoice.currency,
                    currencyPosition: state.invoice.currencyPosition,
                    dateFormat: state.invoice.dateFormat,
                    logoPosition: state.invoice.logoPosition,
                    showRateCurrency: state.invoice.showRateCurrency,
                    showSubtotal: state.invoice.showSubtotal
                    // Don't save dates - they should be fresh for each invoice
                },
                items: state.items.map(item => ({ ...item, id: undefined })),
                adjustments: { ...state.adjustments },
                notes: state.notes,
                terms: state.terms,
                bankDetails: state.bankDetails,
                fontStyles: JSON.parse(JSON.stringify(state.fontStyles))
            }
        };

        templates.unshift(template);
        saveTemplates(templates);
        renderTemplateList();

        // Show status message and clear active template
        showTemplateStatus(`Template "${name}" saved`);
        clearActiveTemplate();
    }

    function showTemplateStatus(message) {
        elements.templateStatus.textContent = message;
        elements.templateStatus.classList.add('visible');
        setTimeout(() => {
            elements.templateStatus.classList.remove('visible');
        }, 3000);
    }

    function loadTemplate(templateId) {
        const templates = getTemplates();
        const template = templates.find(t => t.id === templateId);

        if (!template) return;

        const data = template.data || {};
        const inv = data.invoice || {};
        const adj = data.adjustments || {};

        // Rebuild state from scratch: whatever the template provides is loaded,
        // anything missing falls back to its default value (a clean slate).
        state = {
            company: {
                logo: data.company?.logo || '',
                name: data.company?.name || '',
                info: data.company?.info || ''
            },
            client: {
                name: data.client?.name || '',
                info: data.client?.info || ''
            },
            invoice: {
                number: inv.number || '',
                date: '',      // set fresh below
                dueDate: '',   // derived from date below
                currency: inv.currency || '$',
                currencyPosition: inv.currencyPosition || 'auto',
                dateFormat: inv.dateFormat || 'dd.MM.yyyy',
                logoPosition: inv.logoPosition || 'left',
                showRateCurrency: inv.showRateCurrency ?? true,
                showSubtotal: inv.showSubtotal ?? true
            },
            items: [],
            adjustments: {
                discountValue: adj.discountValue ?? 0,
                discountType: adj.discountType || 'percent',
                taxValue: adj.taxValue ?? 0,
                taxType: adj.taxType || 'percent',
                shipping: adj.shipping ?? 0
            },
            notes: data.notes || '',
            terms: data.terms || '',
            bankDetails: data.bankDetails || '',
            fontStyles: data.fontStyles
                ? JSON.parse(JSON.stringify(data.fontStyles))
                : createDefaultFontStyles()
        };

        // Line items from the template, or a single empty row if none
        const templateItems = Array.isArray(data.items) ? data.items : [];
        state.items = templateItems.map(item => createLineItem(item));
        if (state.items.length === 0) {
            state.items.push(createLineItem());
        }

        // Dates are always fresh when a template is opened
        state.invoice.date = todayISO();
        state.invoice.dueDate = getWorkdayDueDate(state.invoice.date);

        // Update UI
        bindFormToState();
        bindFontSettingsToUI();
        updatePreview();
        updateLogoDropZone();
        applyAllFontStyles();
        applyLogoPosition();
        saveToStorage();

        // Mark this template as active
        activeTemplateId = templateId;
        elements.templateName.value = template.name;
        updateActiveTemplateStyle();
    }

    function updateActiveTemplateStyle() {
        // Remove active class from all templates
        elements.templateList.querySelectorAll('.template-item').forEach(item => {
            item.classList.remove('active');
        });

        // Add active class to current template
        if (activeTemplateId) {
            const activeCheckbox = elements.templateList.querySelector(`.template-checkbox[data-template-id="${activeTemplateId}"]`);
            if (activeCheckbox) {
                activeCheckbox.closest('.template-item').classList.add('active');
            }
        }
    }

    function clearActiveTemplate() {
        activeTemplateId = null;
        elements.templateName.value = generateDefaultTemplateName();
        updateActiveTemplateStyle();
    }

    function bindFontSettingsToUI() {
        elements.defaultFontFamily.value = state.fontStyles.default.fontFamily;
        elements.defaultFontSize.value = state.fontStyles.default.fontSize;
        elements.defaultBold.classList.toggle('active', state.fontStyles.default.bold);
        elements.defaultItalic.classList.toggle('active', state.fontStyles.default.italic);
    }

    function deleteTemplate(templateId) {
        const templates = getTemplates();
        const filtered = templates.filter(t => t.id !== templateId);
        saveTemplates(filtered);
        renderTemplateList();
    }

    function exportTemplates() {
        const allTemplates = getTemplates();
        const selectedIds = getSelectedTemplateIds();

        // Export selected templates, or all if none selected
        let templatesToExport;
        if (selectedIds.length > 0) {
            templatesToExport = allTemplates.filter(t => selectedIds.includes(t.id));
        } else {
            templatesToExport = allTemplates;
        }

        if (templatesToExport.length === 0) {
            alert('No templates to export.');
            return;
        }

        const exportData = {
            version: 1,
            exportedAt: new Date().toISOString(),
            templates: templatesToExport
        };

        const json = JSON.stringify(exportData, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);

        const a = document.createElement('a');
        a.href = url;
        const suffix = selectedIds.length > 0 ? `-selected-${selectedIds.length}` : '';
        a.download = `localinvoice-templates${suffix}-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        // Clear selection after export
        if (selectedIds.length > 0) {
            elements.templateList.querySelectorAll('.template-checkbox:checked').forEach(cb => {
                cb.checked = false;
            });
            updateExportButtonState();
        }
    }

    function importTemplates(file) {
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target.result);

                // Validate structure
                if (!data.templates || !Array.isArray(data.templates)) {
                    alert('Invalid template file format.');
                    return;
                }

                // Validate each template has required fields
                const validTemplates = data.templates.filter(t =>
                    t.id && t.name && t.data &&
                    typeof t.data === 'object'
                );

                if (validTemplates.length === 0) {
                    alert('No valid templates found in the file.');
                    return;
                }

                const existingTemplates = getTemplates();
                const existingIds = new Set(existingTemplates.map(t => t.id));

                // Filter out duplicates and assign new IDs to avoid conflicts
                const newTemplates = validTemplates.map(t => {
                    if (existingIds.has(t.id)) {
                        return { ...t, id: generateId() };
                    }
                    return t;
                });

                // Check if we'll exceed the limit
                const totalAfterImport = existingTemplates.length + newTemplates.length;
                if (totalAfterImport > MAX_TEMPLATES) {
                    const canImport = MAX_TEMPLATES - existingTemplates.length;
                    if (canImport <= 0) {
                        alert(`Cannot import: You already have ${MAX_TEMPLATES} templates. Please delete some first.`);
                        return;
                    }
                    const proceed = confirm(
                        `You can only import ${canImport} of ${newTemplates.length} templates due to the ${MAX_TEMPLATES} template limit. Continue?`
                    );
                    if (!proceed) return;
                    newTemplates.splice(canImport);
                }

                // Merge templates (imported ones go to the end)
                const mergedTemplates = [...existingTemplates, ...newTemplates];
                saveTemplates(mergedTemplates);
                renderTemplateList();

                alert(`Successfully imported ${newTemplates.length} template(s).`);
            } catch (err) {
                console.error('Import error:', err);
                alert('Failed to parse template file. Please ensure it is a valid JSON file.');
            }
        };

        reader.onerror = () => {
            alert('Failed to read the file.');
        };

        reader.readAsText(file);

        // Reset file input so the same file can be imported again
        elements.importTemplatesFile.value = '';
    }

    function renderTemplateList() {
        const templates = getTemplates();
        elements.templateList.innerHTML = '';

        if (templates.length === 0) {
            elements.templateList.innerHTML = '<div class="template-empty">No saved templates</div>';
            updateExportButtonState();
            return;
        }

        templates.forEach(template => {
            const item = document.createElement('div');
            item.className = 'template-item';
            item.innerHTML = `
                <input type="checkbox" class="template-checkbox" data-template-id="${escapeHtml(template.id)}" title="Select for export">
                <span class="template-item-name" title="${escapeHtml(template.name)}">${escapeHtml(template.name)}</span>
                <button type="button" class="btn-remove-template" title="Delete template">&times;</button>
            `;

            // Update export button state when checkbox changes
            item.querySelector('.template-checkbox').addEventListener('change', updateExportButtonState);

            // Load on click (but not on delete button or checkbox)
            item.querySelector('.template-item-name').addEventListener('click', () => {
                loadTemplate(template.id);
            });

            item.querySelector('.btn-remove-template').addEventListener('click', (e) => {
                e.stopPropagation();
                if (confirm(`Delete template "${template.name}"?`)) {
                    deleteTemplate(template.id);
                }
            });

            elements.templateList.appendChild(item);
        });

        updateExportButtonState();
        updateActiveTemplateStyle();
    }

    function getSelectedTemplateIds() {
        const checkboxes = elements.templateList.querySelectorAll('.template-checkbox:checked');
        return Array.from(checkboxes).map(cb => cb.dataset.templateId);
    }

    function updateExportButtonState() {
        const selectedIds = getSelectedTemplateIds();
        const templates = getTemplates();

        if (selectedIds.length > 0) {
            elements.btnExportTemplates.textContent = `Export (${selectedIds.length})`;
        } else if (templates.length > 0) {
            elements.btnExportTemplates.textContent = 'Export All';
        } else {
            elements.btnExportTemplates.textContent = 'Export';
        }
    }

    // ===========================================
    // Reset / New Invoice
    // ===========================================

    function resetInvoice() {
        if (!confirm('Start a new invoice? This will clear all current data except your company information.')) {
            return;
        }

        // Keep company info, settings, and font styles; auto-increment invoice number
        const companyData = { ...state.company };
        const newInvoiceNumber = incrementInvoiceNumber(state.invoice.number);
        const currentFontStyles = state.fontStyles ? JSON.parse(JSON.stringify(state.fontStyles)) : createDefaultFontStyles();

        state = {
            company: companyData,
            client: {
                name: '',
                info: ''
            },
            invoice: {
                number: newInvoiceNumber,
                date: '',
                dueDate: '',
                currency: state.invoice.currency,
                currencyPosition: state.invoice.currencyPosition,
                dateFormat: state.invoice.dateFormat,
                logoPosition: state.invoice.logoPosition,
                showRateCurrency: state.invoice.showRateCurrency,
                showSubtotal: state.invoice.showSubtotal
            },
            items: [],
            adjustments: {
                discountValue: 0,
                discountType: 'percent',
                taxValue: 0,
                taxType: 'percent',
                shipping: 0
            },
            notes: '',
            terms: '',
            bankDetails: '',
            fontStyles: currentFontStyles
        };

        // Set today's date as default
        state.invoice.date = todayISO();

        // Set due date to invoice date + 10 days, snapped to a working day
        state.invoice.dueDate = getWorkdayDueDate(state.invoice.date);

        bindFormToState();
        updatePreview();
        saveToStorage();

        // Clear active template
        clearActiveTemplate();
    }

    // ===========================================
    // PDF Export
    // ===========================================

    let html2pdfLoaded = false;
    let html2pdfLoading = false;

    const HTML2PDF_LOCAL = 'html2pdf.bundle.min.js';
    const HTML2PDF_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';

    function loadHtml2Pdf() {
        return new Promise((resolve, reject) => {
            if (html2pdfLoaded && window.html2pdf) {
                resolve(window.html2pdf);
                return;
            }

            if (html2pdfLoading) {
                // Wait for existing load to complete
                const checkInterval = setInterval(() => {
                    if (html2pdfLoaded && window.html2pdf) {
                        clearInterval(checkInterval);
                        resolve(window.html2pdf);
                    } else if (!html2pdfLoading && !html2pdfLoaded) {
                        clearInterval(checkInterval);
                        reject(new Error('Failed to load PDF library. Please check your internet connection.'));
                    }
                }, 100);
                return;
            }

            html2pdfLoading = true;

            const loadScript = (src) => {
                return new Promise((res, rej) => {
                    const script = document.createElement('script');
                    script.src = src;
                    script.onload = () => res();
                    script.onerror = () => rej(new Error(`Failed to load ${src}`));
                    document.head.appendChild(script);
                });
            };

            // Try local first, then CDN
            loadScript(HTML2PDF_LOCAL)
                .then(() => {
                    html2pdfLoaded = true;
                    html2pdfLoading = false;
                    resolve(window.html2pdf);
                })
                .catch(() => {
                    console.log('Local html2pdf not found, trying CDN...');
                    return loadScript(HTML2PDF_CDN);
                })
                .then(() => {
                    if (!html2pdfLoaded) {
                        html2pdfLoaded = true;
                        html2pdfLoading = false;
                        resolve(window.html2pdf);
                    }
                })
                .catch(() => {
                    html2pdfLoading = false;
                    reject(new Error('Failed to load PDF library. Please check your internet connection.'));
                });
        });
    }

    /**
     * Build a human-friendly base file name for the invoice,
     * e.g. "Invoice INV-160626". Used both as the exported PDF name and
     * as the suggested name in the browser's print / "Save as PDF" dialog.
     * Characters that are illegal in file names are stripped.
     */
    function getInvoiceFilename() {
        // Fall back to the same default number shown on the invoice when the
        // user hasn't entered one, so the file name matches the document.
        const number = (state.invoice.number || getDefaultInvoiceNumber() || '').trim();
        const base = number ? `Invoice ${number}` : 'Invoice';
        return base.replace(/[\\/:*?"<>|]+/g, '').trim() || 'Invoice';
    }

    async function exportToPdf() {
        const btn = elements.btnExportPdf;
        const originalText = btn.textContent;

        try {
            // Show loading state
            btn.textContent = 'Loading...';
            btn.disabled = true;

            // Load library
            const html2pdf = await loadHtml2Pdf();

            btn.textContent = 'Generating...';

            // Get the invoice element
            const invoice = document.getElementById('invoice');

            // Generate filename from invoice number, e.g. "Invoice INV-160626.pdf"
            const filename = `${getInvoiceFilename()}.pdf`;

            // Save original styles
            const originalWidth = invoice.style.width;
            const originalBoxShadow = invoice.style.boxShadow;
            const originalMinHeight = invoice.style.minHeight;

            // Add PDF export class to hide buttons and empty sections
            invoice.classList.add('pdf-export');

            // Temporarily adjust invoice for PDF capture
            invoice.style.width = '200mm'; // A4 width (210mm) minus margins (5mm each side)
            invoice.style.boxShadow = 'none';
            invoice.style.minHeight = 'auto'; // Prevent extra blank page

            // Configure pdf options (5mm margins to match print output)
            const options = {
                margin: [5, 5, 5, 5], // top, left, bottom, right in mm
                filename: filename,
                image: { type: 'png', quality: 1 },
                html2canvas: {
                    scale: 2,
                    useCORS: true,
                    logging: false,
                    scrollX: 0,
                    scrollY: 0
                },
                jsPDF: {
                    unit: 'mm',
                    format: 'a4',
                    orientation: 'portrait'
                },
                pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
            };

            // Generate and download PDF
            await html2pdf().set(options).from(invoice).save();

            // Restore original styles and remove class
            invoice.classList.remove('pdf-export');
            invoice.style.width = originalWidth;
            invoice.style.boxShadow = originalBoxShadow;
            invoice.style.minHeight = originalMinHeight;

            btn.textContent = originalText;
            btn.disabled = false;
        } catch (err) {
            console.error('PDF export failed:', err);
            alert('Failed to export PDF: ' + err.message);
            btn.textContent = originalText;
            btn.disabled = false;
        }
    }

    // ===========================================
    // Initialize
    // ===========================================

    // ===========================================
    // Collapsible Side Panels
    // ===========================================

    function loadUiState() {
        try {
            const saved = localStorage.getItem(UI_STATE_KEY);
            return saved ? JSON.parse(saved) : {};
        } catch (e) {
            return {};
        }
    }

    function saveUiState(ui) {
        try {
            localStorage.setItem(UI_STATE_KEY, JSON.stringify(ui));
        } catch (e) {
            console.error('Failed to save UI state:', e);
        }
    }

    function setPanelCollapsed(panel, collapsed) {
        const aside = panel === 'editor' ? elements.editorPanel : elements.templatesPanel;
        if (!aside) return;
        const btn = aside.querySelector('.panel-toggle');
        aside.classList.toggle('collapsed', collapsed);
        if (btn) {
            const label = panel === 'editor' ? 'editor' : 'settings';
            btn.setAttribute('aria-expanded', String(!collapsed));
            btn.title = collapsed ? `Show ${label} panel` : `Hide ${label} panel`;
            btn.setAttribute('aria-label', btn.title);
        }
    }

    function setupPanelCollapse() {
        // Restore saved collapsed state
        const ui = loadUiState();
        setPanelCollapsed('editor', !!ui.editorCollapsed);
        setPanelCollapsed('templates', !!ui.templatesCollapsed);

        document.querySelectorAll('.panel-toggle').forEach(btn => {
            btn.addEventListener('click', () => {
                const panel = btn.dataset.panel;
                const aside = panel === 'editor' ? elements.editorPanel : elements.templatesPanel;
                const collapsed = !aside.classList.contains('collapsed');
                setPanelCollapsed(panel, collapsed);

                const uiState = loadUiState();
                if (panel === 'editor') {
                    uiState.editorCollapsed = collapsed;
                } else {
                    uiState.templatesCollapsed = collapsed;
                }
                saveUiState(uiState);
            });
        });
    }

    function init() {
        // Load saved data
        const hasData = loadFromStorage();

        // Set default date if no saved data (a previously entered date is kept)
        if (!hasData || !state.invoice.date) {
            state.invoice.date = todayISO();
        }

        // Set default due date (invoice date + 10 days, on a working day) if not already set
        if (!hasData || !state.invoice.dueDate) {
            state.invoice.dueDate = getWorkdayDueDate(state.invoice.date);
        }

        // Add a default line item if none exist
        if (state.items.length === 0) {
            state.items.push(createLineItem());
        }

        // Ensure fontStyles exists (for older saved data)
        if (!state.fontStyles) {
            state.fontStyles = createDefaultFontStyles();
        }

        // Setup UI
        bindFormToState();
        setupEventListeners();
        setupPanelCollapse();
        setupFontSettings();
        setupFontToolbar();
        setupKeyboardShortcuts();
        setupHelpPopups();
        setupLogoDragDrop();
        updateLogoDropZone();
        updatePreview();
        renderTemplateList();
        updateTemplateNameStub();
        applyAllFontStyles();
        applyLogoPosition();

        // Save initial state
        saveToStorage();
    }

    function updateTemplateNameStub() {
        // Set default template name as value so user sees the stub
        if (!elements.templateName.value) {
            elements.templateName.value = generateDefaultTemplateName();
        }
    }

    // ===========================================
    // Help Popups
    // ===========================================

    function setupHelpPopups() {
        const popups = document.querySelectorAll('.help-popup-overlay');

        // Open buttons
        document.getElementById('btn-help-about').addEventListener('click', () => {
            document.getElementById('help-popup-about').classList.add('visible');
        });
        document.getElementById('btn-help-templates').addEventListener('click', () => {
            document.getElementById('help-popup-templates').classList.add('visible');
        });

        // Close on X button, overlay click, or Escape
        popups.forEach(overlay => {
            overlay.querySelector('.help-popup-close').addEventListener('click', () => {
                overlay.classList.remove('visible');
            });
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) {
                    overlay.classList.remove('visible');
                }
            });
        });

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                popups.forEach(p => p.classList.remove('visible'));
            }
        });
    }

    // ===========================================
    // Keyboard Navigation & Shortcuts
    // ===========================================

    function setupKeyboardShortcuts() {
        document.addEventListener('keydown', (e) => {
            // Check for modifier key (Ctrl on Windows/Linux, Cmd on Mac)
            const isMod = e.ctrlKey || e.metaKey;

            if (isMod && !e.shiftKey) {
                switch (e.key.toLowerCase()) {
                    case 'p':
                        // Ctrl+P: Print
                        e.preventDefault();
                        window.print();
                        break;
                    case 's':
                        // Ctrl+S: Save template
                        e.preventDefault();
                        saveAsTemplate();
                        break;
                    case 'n':
                        // Ctrl+N: New invoice (only if not in an input)
                        if (!isInInput(e.target)) {
                            e.preventDefault();
                            resetInvoice();
                        }
                        break;
                }
            }

            // Tab navigation in line items
            if (e.key === 'Tab' && !e.shiftKey) {
                handleLineItemTabNavigation(e);
            }

            // Escape to blur current element
            if (e.key === 'Escape') {
                if (document.activeElement && document.activeElement.blur) {
                    document.activeElement.blur();
                }
                hideFontToolbar();
            }
        });

        // Enable keyboard activation for date fields
        setupDateFieldKeyboard();
    }

    function isInInput(element) {
        const tagName = element.tagName.toLowerCase();
        return tagName === 'input' || tagName === 'textarea' || element.isContentEditable;
    }

    function handleLineItemTabNavigation(e) {
        const activeEl = document.activeElement;

        // Check if we're in a line item cell
        if (!activeEl.matches('.invoice-items td[contenteditable]')) {
            return;
        }

        const row = activeEl.closest('tr');
        const cells = Array.from(row.querySelectorAll('td[contenteditable]'));
        const currentIndex = cells.indexOf(activeEl);

        // If on the last editable cell in the row
        if (currentIndex === cells.length - 1) {
            const allRows = Array.from(elements.previewLineItems.querySelectorAll('tr[data-item-id]'));
            const rowIndex = allRows.indexOf(row);

            // If on the last row, add a new item and focus it
            if (rowIndex === allRows.length - 1) {
                e.preventDefault();
                addLineItem();
                // Focus the first cell of the new row after a short delay
                setTimeout(() => {
                    const newRow = elements.previewLineItems.querySelector('tr:last-child');
                    if (newRow) {
                        const firstCell = newRow.querySelector('td[contenteditable]');
                        if (firstCell) {
                            firstCell.focus();
                        }
                    }
                }, 50);
            }
        }
    }

    function setupDateFieldKeyboard() {
        // Allow Enter and Space to activate date pickers
        elements.previewInvoiceDate.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openDatePicker(elements.previewDatePicker);
            }
        });

        elements.previewInvoiceDueDate.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openDatePicker(elements.previewDueDatePicker);
            }
        });
    }

    // Start the app when DOM is ready
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
