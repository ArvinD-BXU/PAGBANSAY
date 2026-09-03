import { announceToScreenReader } from '../utils/helpers.js';

/**
 * AppearanceEngine
 * Responsible for managing global UI customization, CSS variables injection,
 * and persistence.
 */
export const AppearanceEngine = {
    // Current state in memory
    state: {
        fontScale: 100,
        primaryColor: '#146C6C',
        headerColor: '#0B2E33',
        bgColor: '#FAF9F6',
        dyslexicFont: false,
        reduceMotion: false,
        colorMode: 'light'
    },

    /**
     * Initializes the engine. 
     * Applies saved settings from localStorage on application startup.
     */
    init() {
        this.loadSettings();

        // Listen for system theme changes
        const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
        systemDark.addEventListener('change', () => {
            if (this.state.colorMode === 'system') {
                this.applyAll();
                this.syncUI();
            }
        });

        this.applyAll();
    },

    /**
     * Binds UI events to the "Visual Lab & Accessibility Functions" section.
     * Called by settings.js when the settings view is initialized.
     */
    bindUI() {
        // 1. Text Scaling
        const scaleSlider = document.getElementById('range-font-scale');
        const scaleValueDisplay = document.getElementById('val-font-scale');
        if (scaleSlider) {
            scaleSlider.addEventListener('input', (e) => {
                const val = parseInt(e.target.value);
                this.state.fontScale = val;
                if (scaleValueDisplay) scaleValueDisplay.textContent = `${val}%`;
                this.applyScaling(val);
            });

            scaleSlider.addEventListener('change', () => {
                this.saveSettings();
                announceToScreenReader(`Font scale set to ${this.state.fontScale} percent`);
            });
        }

        // 2. Color Pickers
        this.bindColorPicker('color-primary-picker', 'hex-primary', '--color-primary', 'primaryColor');
        this.bindColorPicker('color-header-picker', 'hex-header', '--color-header-bg', 'headerColor');
        this.bindColorPicker('color-bg-picker', 'hex-bg', '--color-page-bg', 'bgColor');

        // 3. Color mode: the choices are mutually exclusive by design.
        document.querySelectorAll('input[name="color-mode"]').forEach((radio) => {
            radio.addEventListener('change', (event) => {
                if (!event.target.checked) return;
                this.state.colorMode = event.target.value;
                this.applyAll();
                this.syncUI();
                announceToScreenReader(`Color mode set to ${event.target.labels?.[0]?.querySelector('strong')?.textContent || event.target.value}.`);
                this.saveSettings();
            });
        });

        this.bindCheckbox('pref-dyslexic-font', 'dyslexicFont', (checked) => {
            document.documentElement.classList.toggle('font-dyslexic', checked);
            announceToScreenReader(`Easier-to-read font ${checked ? 'enabled' : 'disabled'}`);
        });

        this.bindCheckbox('pref-reduce-motion', 'reduceMotion', (checked) => {
            this.applyMotionReduction(checked);
            announceToScreenReader(`Animation and motion reduction ${checked ? 'enabled' : 'disabled'}`);
        });

        // 4. Reset Button
        const resetBtn = document.getElementById('btn-reset-appearance');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => {
                if (confirm("Are you sure you want to restore all visual settings to factory defaults?")) {
                    this.reset();
                }
            });
        }

        // 5. Initial UI Value Sync & Lock Check
        this.syncUI();
    },

    /**
     * Synchronizes all UI controls (sliders, pickers, checkboxes) to match the internal state.
     * Use this instead of re-binding listeners.
     */
    syncUI() {
        // Sliders
        const scaleSlider = document.getElementById('range-font-scale');
        const scaleValueDisplay = document.getElementById('val-font-scale');
        if (scaleSlider) {
            scaleSlider.value = this.state.fontScale;
            if (scaleValueDisplay) scaleValueDisplay.textContent = `${this.state.fontScale}%`;
        }

        // Color Pickers & Hex Displays
        this.syncColor('color-primary-picker', 'hex-primary', 'primaryColor');
        this.syncColor('color-header-picker', 'hex-header', 'headerColor');
        this.syncColor('color-bg-picker', 'hex-bg', 'bgColor');

        // Checkboxes
        const selectedMode = document.querySelector(`input[name="color-mode"][value="${this.state.colorMode}"]`);
        if (selectedMode) selectedMode.checked = true;
        this.syncCheckbox('pref-dyslexic-font', 'dyslexicFont');
        this.syncCheckbox('pref-reduce-motion', 'reduceMotion');

        // Locks
        this.syncUILocks();
    },

    syncColor(pickerId, hexId, stateKey) {
        const picker = document.getElementById(pickerId);
        const hexInput = document.getElementById(hexId);
        if (picker) picker.value = this.state[stateKey];
        if (hexInput) hexInput.value = this.state[stateKey].toUpperCase();
    },

    syncCheckbox(id, stateKey) {
        const cb = document.getElementById(id);
        if (cb) cb.checked = this.state[stateKey];
    },

    /**
     * Synchronizes the disabled state of manual controls based on active presets.
     */
    syncUILocks() {
        const isHighContrast = this.state.colorMode === 'high-contrast';
        const isDark = this.state.colorMode === 'dark' || (this.state.colorMode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
        const isColorLocked = isHighContrast || isDark;
        const colorPickers = [
            'color-primary-picker',
            'color-header-picker',
            'color-bg-picker',
            'hex-primary',
            'hex-header',
            'hex-bg'
        ];

        colorPickers.forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.disabled = isColorLocked;
                el.parentElement.style.opacity = isColorLocked ? '0.5' : '1';
                el.parentElement.style.pointerEvents = 'auto';
            }
        });

        const note = document.getElementById('custom-colors-note');
        if (note) {
            note.textContent = isHighContrast
                ? 'Custom colors are unavailable while High Contrast is active, so the protected black, white, and yellow palette remains readable.'
                : isDark
                    ? 'Custom colors are unavailable in Dark mode, which uses a tested navy and slate palette for reliable readability.'
                    : 'Custom colors are available in Light mode. Each accepted color is checked for readable text.';
        }
    },

    /**
     * Helper to bind a color picker to a state variable and CSS variable.
     */
    bindColorPicker(pickerId, hexId, cssVar, stateKey) {
        const picker = document.getElementById(pickerId);
        const hexInput = document.getElementById(hexId);

        if (picker && hexInput) {
            // Function to handle color updates
            const updateColor = (val, source) => {
                const color = this.normalizeHex(val);
                if (!color) {
                    if (source === 'text' && val.length >= 4) this.setAccessibilityStatus('Enter a valid hexadecimal color, such as #146C6C.', true);
                    return false;
                }

                if (stateKey === 'bgColor' && !this.isSafePageBackground(color)) {
                    this.setAccessibilityStatus('That background color would make standard text hard to read. Choose a lighter color, or use Dark or High Contrast mode.', true);
                    return false;
                }

                this.state[stateKey] = color;
                this.applyAll();

                if (source === 'picker') hexInput.value = color.toUpperCase();
                if (source === 'text') picker.value = color;
                this.setAccessibilityStatus(`${stateKey === 'primaryColor' ? 'Primary' : stateKey === 'headerColor' ? 'Header' : 'Background'} color updated. The app selected readable text colors automatically.`);
                return true;
            };

            // 1. Visual Picker Event
            picker.addEventListener('input', (e) => updateColor(e.target.value, 'picker'));
            picker.addEventListener('change', () => {
                if (this.normalizeHex(picker.value) === this.state[stateKey]) {
                    this.saveSettings();
                    announceToScreenReader(`${stateKey} updated visually to ${this.state[stateKey]}`);
                } else {
                    this.syncColor(pickerId, hexId, stateKey);
                }
            });

            // 2. Manual Text Input Event (Handles typing)
            hexInput.addEventListener('input', (e) => {
                const val = e.target.value;
                if (val.length >= 4) { // Allow #FFF or #FFFFFF
                    updateColor(val, 'text');
                }
            });

            hexInput.addEventListener('change', () => {
                if (this.normalizeHex(hexInput.value) === this.state[stateKey]) {
                    this.saveSettings();
                    announceToScreenReader(`${stateKey} updated manually to ${this.state[stateKey]}`);
                } else {
                    this.syncColor(pickerId, hexId, stateKey);
                }
            });
        }
    },

    /**
     * Helper to bind a checkbox to a state variable and perform an action.
     */
    bindCheckbox(id, stateKey, onAction) {
        const cb = document.getElementById(id);
        if (cb) {
            cb.addEventListener('change', (e) => {
                const checked = e.target.checked;
                this.state[stateKey] = checked;
                onAction(checked);
                this.saveSettings();
            });
        }
    },

    /**
     * Applies scaling factor to the CSS variable.
     */
    applyScaling(percent) {
        const multiplier = percent / 100;
        document.documentElement.style.setProperty('--font-scale-multiplier', multiplier);
    },

    /**
     * Applies motion reduction factor to the CSS variable.
     */
    applyMotionReduction(reduced) {
        // 1 for normal motion, 0 for reduced motion
        document.documentElement.style.setProperty('--motion-reduction', reduced ? 0 : 1);
    },

    /**
     * Applies all current state variables to the DOM.
     */
    applyAll() {
        this.applyScaling(this.state.fontScale);
        this.applyMotionReduction(this.state.reduceMotion);

        const root = document.documentElement;
        const isHighContrast = this.state.colorMode === 'high-contrast';
        const isDark = this.state.colorMode === 'dark' || (this.state.colorMode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);

        if (isHighContrast) root.setAttribute('data-high-contrast', 'true');
        else root.removeAttribute('data-high-contrast');
        if (isHighContrast) {
            root.removeAttribute('data-theme');
            ['--color-primary', '--color-header-bg', '--color-page-bg', '--color-header-text-w', '--color-on-primary'].forEach(property => root.style.removeProperty(property));
        } else {
            if (isDark) root.setAttribute('data-theme', 'dark');
            else root.removeAttribute('data-theme');

            // The tested dark palette must remain intact. Custom colors are applied in Light mode.
            if (isDark) {
                ['--color-primary', '--color-header-bg', '--color-page-bg', '--color-header-text-w', '--color-on-primary'].forEach(property => root.style.removeProperty(property));
            } else {
                root.style.setProperty('--color-primary', this.state.primaryColor);
                root.style.setProperty('--color-header-bg', this.state.headerColor);
                root.style.setProperty('--color-page-bg', this.state.bgColor);
                root.style.setProperty('--color-header-text-w', this.pickReadableText(this.state.headerColor));
                root.style.setProperty('--color-on-primary', this.pickReadableText(this.state.primaryColor));
            }
        }

        root.classList.toggle('font-dyslexic', this.state.dyslexicFont);

        // Ensure UI state matches when entering settings view
        this.syncUILocks();
    },

    /**
     * Saves the current customization state to localStorage.
     */
    saveSettings() {
        localStorage.setItem('visual_lab_settings', JSON.stringify(this.state));
    },

    /**
     * Loads settings from localStorage.
     */
    loadSettings() {
        const saved = localStorage.getItem('visual_lab_settings');
        if (saved) {
            try {
                const parsed = JSON.parse(saved);
                this.state = { ...this.state, ...parsed };
                if (!parsed.colorMode) {
                    this.state.colorMode = parsed.highContrast ? 'high-contrast' : parsed.followSystem ? 'system' : parsed.darkMode ? 'dark' : 'light';
                }
            } catch (e) {
                console.error("Failed to parse saved appearance settings", e);
            }
        }
    },

    /**
     * Resets all settings to factory defaults.
     */
    reset() {
        this.state = {
            fontScale: 100,
            primaryColor: '#146C6C',
            headerColor: '#0B2E33',
            bgColor: '#FAF9F6',
            dyslexicFont: false,
            reduceMotion: false,
            colorMode: 'light'
        };
        this.applyAll();
        this.saveSettings();
        this.syncUI(); // Correctly update input values without duplicating listeners
        announceToScreenReader("Visual settings have been reset to factory defaults.");
    },

    normalizeHex(value) {
        const candidate = value.trim().startsWith('#') ? value.trim() : `#${value.trim()}`;
        if (/^#[0-9a-fA-F]{3}$/.test(candidate)) {
            return `#${candidate.slice(1).split('').map(char => char + char).join('')}`.toUpperCase();
        }
        return /^#[0-9a-fA-F]{6}$/.test(candidate) ? candidate.toUpperCase() : null;
    },

    relativeLuminance(hex) {
        const channels = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
            .map(channel => channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
        return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    },

    contrastRatio(first, second) {
        const firstLuminance = this.relativeLuminance(first);
        const secondLuminance = this.relativeLuminance(second);
        return (Math.max(firstLuminance, secondLuminance) + 0.05) / (Math.min(firstLuminance, secondLuminance) + 0.05);
    },

    pickReadableText(background) {
        return this.contrastRatio(background, '#000000') >= this.contrastRatio(background, '#FFFFFF') ? '#000000' : '#FFFFFF';
    },

    isSafePageBackground(background) {
        return this.contrastRatio(background, '#2A2622') >= 4.5 && this.contrastRatio(background, '#0B2E33') >= 4.5;
    },

    setAccessibilityStatus(message, isError = false) {
        const status = document.getElementById('appearance-accessibility-status');
        if (!status) return;
        status.textContent = message;
        status.style.color = isError ? 'var(--color-danger-text)' : 'var(--color-text-body)';
    }
};
