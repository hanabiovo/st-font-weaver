import { BUILTIN_FONTS } from './fonts.js';

(() => {
    'use strict';

    const EXT_KEY = 'st_font_weaver';
    const STORAGE_BACKUP_KEY = 'st_font_weaver_backup_v1';
    const MAIN_STYLE_ID = 'fw_injected_style';
    const PREVIEW_STYLE_ID = 'fw_preview_stage_style';
    const DRAWER_ROOT_ID = 'fw_settings_root';
    const WAND_BTN_ID = 'fw_wand_btn';
    const MODAL_BACKDROP_ID = 'fw_modal_backdrop';

    const DEFAULT_SAMPLE_TEXT = '窗外细雨未停，檐下铜铃轻轻晃了一声。闵玧其田柾国——落霞与孤鹜齐飞，The quick brown fox 0123456789。';

    const CATEGORIES = [
        { key: 'all', label: '全部' },
        { key: 'serif', label: '衬线 / 宋体' },
        { key: 'sans', label: '无衬线 / 黑体' },
        { key: 'rounded', label: '圆体' },
        { key: 'kai', label: '楷体 / 书法' },
        { key: 'handwriting', label: '手写 / 特色' },
        { key: 'mono_pixel', label: '等宽 / 像素' },
        { key: 'local', label: '系统本地' },
        { key: 'custom', label: '我的自定义' },
    ];

    const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.key, c.label]));

    const CHAT_MODES = {
        strict: {
            label: '保护模式',
            shortDesc: '保护：只换正文段落，状态栏与卡片保持原样；自然：状态栏自带字体时优先保留；覆盖：正文与状态栏全部强换（仅留图标/代码）。',
            detail: '只替换正文段落，状态栏和内嵌组件完全保持原样。',
        },
        gentle: {
            label: '自然模式',
            shortDesc: '保护：只换正文段落，状态栏与卡片保持原样；自然：状态栏自带字体时优先保留；覆盖：正文与状态栏全部强换（仅留图标/代码）。',
            detail: '正文区域统一换字；若状态栏自己指定了字体，优先保留状态栏字体。',
        },
        force: {
            label: '覆盖模式',
            shortDesc: '保护：只换正文段落，状态栏与卡片保持原样；自然：状态栏自带字体时优先保留；覆盖：正文与状态栏全部强换（仅留图标/代码）。',
            detail: '强制统一正文与状态栏字体，仅保护图标与代码块不被破坏。',
        },
    };

    const DEFAULT_SETTINGS = {
        version: 2,
        enabled: true,
        uiFontId: '',
        chatFontId: '',
        chatMode: 'strict', // 'strict' (保护模式) | 'gentle' (自然模式) | 'force' (覆盖模式)
        favorites: [],
        customFonts: [],
        sampleText: DEFAULT_SAMPLE_TEXT,
    };

    const state = {
        settings: cloneDefaults(),
        modalOpen: false,
        activeSlot: 'chat', // 'chat' | 'ui'
        activeCategory: 'all',
        onlyFavorites: false,
        searchQuery: '',
        previewUiId: '',
        previewChatId: '',
        previewChatMode: 'strict',
        adderOpen: false,
        adderMode: 'zeoseven', // 'zeoseven' | 'local'
        sampleEditing: false,
        mobileCompactPreview: true,
        filteredIds: [],
        loadedCssUrls: new Set(),
    };

    function cloneDefaults() {
        return {
            version: DEFAULT_SETTINGS.version,
            enabled: DEFAULT_SETTINGS.enabled,
            uiFontId: DEFAULT_SETTINGS.uiFontId,
            chatFontId: DEFAULT_SETTINGS.chatFontId,
            chatMode: DEFAULT_SETTINGS.chatMode,
            favorites: [],
            customFonts: [],
            sampleText: DEFAULT_SAMPLE_TEXT,
        };
    }

    function getContext() {
        return window.SillyTavern?.getContext?.() ?? null;
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function sanitizeFontFamily(font) {
        if (!font || !font.family) return '';
        const raw = String(font.family).trim();
        if (!raw) return '';
        if (font.isRawStack || raw.includes(',')) {
            return raw.replace(/[;{}<>]/g, '');
        }
        const safeName = raw.replace(/["\\;{}<>]/g, '');
        const fb = font.fallback || 'sans-serif';
        return `"${safeName}", ${fb}`;
    }

    function getAllFonts() {
        const custom = Array.isArray(state.settings.customFonts) ? state.settings.customFonts : [];
        return [...BUILTIN_FONTS, ...custom];
    }

    function getFontById(id) {
        if (!id) return null;
        return getAllFonts().find((f) => f.id === id) || null;
    }

    function isFavorite(fontId) {
        return state.settings.favorites.includes(fontId);
    }

    function toggleFavorite(fontId) {
        if (!fontId) return;
        const idx = state.settings.favorites.indexOf(fontId);
        if (idx >= 0) {
            state.settings.favorites.splice(idx, 1);
        } else {
            state.settings.favorites.unshift(fontId);
        }
        saveSettings();
        syncDrawerSelects();
        renderModalState();
    }

    // =========================================================================
    // Settings Persistence
    // =========================================================================

    function normalizeSettings(raw) {
        const merged = cloneDefaults();
        if (!raw || typeof raw !== 'object') return merged;

        merged.enabled = typeof raw.enabled === 'boolean' ? raw.enabled : true;
        merged.uiFontId = typeof raw.uiFontId === 'string' ? raw.uiFontId : '';
        merged.chatFontId = typeof raw.chatFontId === 'string' ? raw.chatFontId : '';
        merged.chatMode = CHAT_MODES[raw.chatMode] ? raw.chatMode : 'strict';
        merged.favorites = Array.isArray(raw.favorites)
            ? [...new Set(raw.favorites.filter((x) => typeof x === 'string'))]
            : [];
        merged.customFonts = Array.isArray(raw.customFonts)
            ? raw.customFonts.filter((f) => f && typeof f.id === 'string' && typeof f.family === 'string')
            : [];
        merged.sampleText = typeof raw.sampleText === 'string' && raw.sampleText.trim()
            ? raw.sampleText.trim()
            : DEFAULT_SAMPLE_TEXT;
        return merged;
    }

    function loadSettings() {
        const ctx = getContext();
        let saved = ctx?.extensionSettings?.[EXT_KEY];
        if (!saved) {
            try {
                const backup = localStorage.getItem(STORAGE_BACKUP_KEY);
                if (backup) saved = JSON.parse(backup);
            } catch {
                // ignore storage errors
            }
        }
        state.settings = normalizeSettings(saved);
        if (ctx?.extensionSettings) {
            ctx.extensionSettings[EXT_KEY] = state.settings;
        }
    }

    function saveSettings() {
        const ctx = getContext();
        if (ctx?.extensionSettings) {
            ctx.extensionSettings[EXT_KEY] = state.settings;
            ctx.saveSettingsDebounced?.();
        }
        try {
            localStorage.setItem(STORAGE_BACKUP_KEY, JSON.stringify(state.settings));
        } catch {
            // ignore storage errors
        }
    }

    // =========================================================================
    // Single <style> Injection Engine & On-Demand Font CSS Loader
    // =========================================================================

    function ensureFontCssLoaded(font) {
        if (!font || !font.cssUrl) return Promise.resolve(true);
        const url = String(font.cssUrl).trim();
        if (!url || state.loadedCssUrls.has(url)) return Promise.resolve(true);

        return new Promise((resolve) => {
            const existing = document.querySelector(`link[data-fw-font-url="${CSS.escape(url)}"]`);
            if (existing) {
                state.loadedCssUrls.add(url);
                resolve(true);
                return;
            }
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = url;
            link.dataset.fwFontUrl = url;
            link.onload = () => {
                state.loadedCssUrls.add(url);
                resolve(true);
            };
            link.onerror = () => resolve(false);
            document.head.appendChild(link);
        });
    }

    function getOrCreateStyleEl(id) {
        let el = document.getElementById(id);
        if (!el) {
            el = document.createElement('style');
            el.id = id;
            document.head.appendChild(el);
        }
        return el;
    }

    function buildChatRules(scopeSelector, chatStack, mode) {
        if (!chatStack) return '';
        if (mode === 'force') {
            return `
${scopeSelector},
${scopeSelector} :not(i):not(.fa):not(.fa-solid):not(.fa-regular):not(.fa-brands):not([class*="fa-"]):not(code):not(pre):not(.hljs):not(kbd):not(samp) {
    font-family: ${chatStack} !important;
}`;
        }
        if (mode === 'gentle') {
            return `
:where(${scopeSelector}) {
    font-family: ${chatStack};
}`;
        }
        // 'strict' (保护模式): zero-specificity prose-only targeting
        return `
:where(${scopeSelector} > p, ${scopeSelector} > blockquote, ${scopeSelector} > ul, ${scopeSelector} > ol, ${scopeSelector} > h1, ${scopeSelector} > h2, ${scopeSelector} > h3, ${scopeSelector} > h4, ${scopeSelector} > q) {
    font-family: ${chatStack};
}`;
    }

    function buildGlobalCss() {
        if (!state.settings.enabled) return '';

        const uiFont = getFontById(state.settings.uiFontId);
        const chatFont = getFontById(state.settings.chatFontId);
        const uiStack = sanitizeFontFamily(uiFont);
        const chatStack = sanitizeFontFamily(chatFont);
        const chunks = [];

        if (uiStack) {
            chunks.push(`/* Font Weaver: Native UI Font */
:root {
    --mainFontFamily: ${uiStack};
}
:where(body, button, input, select, textarea, .list-group-item, .drawer-content, .menu_button):not(.fa):not(.fa-solid):not(.fa-regular):not(.fa-brands):not([class*="fa-"]):not(.mes_text):not(.mes_text *):not(code):not(pre):not(.hljs):not(#fw_modal .fw_preview_stage):not(#fw_modal .fw_preview_stage *) {
    font-family: ${uiStack};
}`);
        }

        if (chatStack) {
            chunks.push(`/* Font Weaver: Chat Prose Font (${state.settings.chatMode}) */` +
                buildChatRules('.mes_text', chatStack, state.settings.chatMode));
        }

        return chunks.join('\n\n');
    }

    function applyGlobalFonts() {
        const styleEl = getOrCreateStyleEl(MAIN_STYLE_ID);
        if (!state.settings.enabled) {
            styleEl.textContent = '';
            return;
        }
        const uiFont = getFontById(state.settings.uiFontId);
        const chatFont = getFontById(state.settings.chatFontId);
        if (uiFont) ensureFontCssLoaded(uiFont);
        if (chatFont) ensureFontCssLoaded(chatFont);

        styleEl.textContent = buildGlobalCss();
    }

    async function applyPreviewStageFonts() {
        const styleEl = getOrCreateStyleEl(PREVIEW_STYLE_ID);
        if (!state.modalOpen) {
            styleEl.textContent = '';
            return;
        }

        const statusEl = document.getElementById('fw_preview_status');
        const uiFont = getFontById(state.previewUiId);
        const chatFont = getFontById(state.previewChatId);

        if (statusEl) {
            statusEl.textContent = (uiFont?.cssUrl || chatFont?.cssUrl) ? '加载预览...' : '预览就绪';
        }

        const results = await Promise.all([
            ensureFontCssLoaded(uiFont),
            ensureFontCssLoaded(chatFont),
        ]);

        const uiStack = sanitizeFontFamily(uiFont);
        const chatStack = sanitizeFontFamily(chatFont);
        const chunks = [];

        if (uiStack) {
            chunks.push(`#fw_modal .fw_preview_stage .fw_mock_ui,
#fw_modal .fw_preview_stage .fw_mock_ui button,
#fw_modal .fw_preview_stage .fw_mock_name {
    font-family: ${uiStack};
}`);
        }

        if (chatStack) {
            chunks.push(buildChatRules('#fw_modal .fw_mock_mes_text', chatStack, state.previewChatMode));
        }

        styleEl.textContent = chunks.join('\n');

        if (statusEl) {
            statusEl.textContent = results.some((ok) => !ok) ? '加载失败，请检查网络' : '预览已同步';
        }
    }

    // =========================================================================
    // ZeoSeven URL / ID Parser
    // =========================================================================

    function normalizeZeoSevenInput(rawInput) {
        const input = String(rawInput ?? '').trim();
        if (!input) return null;

        if (/^\d+$/.test(input)) {
            return {
                zeosevenId: input,
                cssUrl: `https://fontsapi.zeoseven.com/${input}/main/result.css`,
                source: 'zeoseven',
            };
        }

        const itemMatch = input.match(/zeoseven\.com\/items\/(\d+)/i);
        if (itemMatch) {
            return {
                zeosevenId: itemMatch[1],
                cssUrl: `https://fontsapi.zeoseven.com/${itemMatch[1]}/main/result.css`,
                source: 'zeoseven',
            };
        }

        const apiMatch = input.match(/fontsapi\.zeoseven\.com\/([^/\s]+)\//i);
        if (apiMatch && /^https?:\/\//i.test(input)) {
            return {
                zeosevenId: apiMatch[1],
                cssUrl: input,
                source: 'zeoseven',
            };
        }

        if (/^https?:\/\//i.test(input)) {
            return {
                zeosevenId: '',
                cssUrl: input,
                source: 'custom_url',
            };
        }

        return null;
    }

    async function fetchFontFamilyFromCss(cssUrl) {
        const resp = await fetch(cssUrl, { mode: 'cors' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const cssText = await resp.text();
        const match = cssText.match(/font-family\s*:\s*["']([^"']+)["']/i);
        if (!match || !match[1]) throw new Error('未解析到 font-family');
        return match[1].trim();
    }

    // =========================================================================
    // Entry 1: Extensions Settings Drawer (Collapsed by default)
    // =========================================================================

    function buildSelectOptionsHtml(selectedId) {
        const all = getAllFonts();
        const favIds = new Set(state.settings.favorites);
        const favFonts = all.filter((f) => favIds.has(f.id));

        const parts = [
            `<option value="" ${!selectedId ? 'selected' : ''}>酒馆默认</option>`,
        ];

        if (favFonts.length) {
            parts.push('<optgroup label="★ 已收藏">');
            for (const f of favFonts) {
                parts.push(`<option value="${escapeHtml(f.id)}" ${f.id === selectedId ? 'selected' : ''}>★ ${escapeHtml(f.name)}</option>`);
            }
            parts.push('</optgroup>');
        }

        const groups = CATEGORIES.filter((c) => c.key !== 'all');
        for (const cat of groups) {
            const items = all.filter((f) => (cat.key === 'custom' ? f.isCustom : !f.isCustom && f.category === cat.key));
            if (!items.length) continue;
            parts.push(`<optgroup label="${escapeHtml(cat.label)}">`);
            for (const f of items) {
                parts.push(`<option value="${escapeHtml(f.id)}" ${f.id === selectedId ? 'selected' : ''}>${escapeHtml(f.name)}</option>`);
            }
            parts.push('</optgroup>');
        }

        return parts.join('');
    }

    function renderDrawer() {
        const container = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
        if (!container) return false;

        let root = document.getElementById(DRAWER_ROOT_ID);
        if (!root) {
            root = document.createElement('div');
            root.id = DRAWER_ROOT_ID;
            root.className = 'extension_container';
            root.innerHTML = `
                <div class="inline-drawer">
                    <div class="inline-drawer-toggle inline-drawer-header">
                        <b><i class="fa-solid fa-feather-pointed"></i> 织布鸟字体 (Font Weaver)</b>
                        <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
                    </div>
                    <div class="inline-drawer-content fw_drawer_body">
                        <!-- 1. Enable Toggle -->
                        <label class="checkbox_label" for="fw_enabled_toggle">
                            <input type="checkbox" id="fw_enabled_toggle" />
                            <span>启用自定义字体</span>
                        </label>

                        <!-- 2. Quick Font Dropdowns + Reset -->
                        <div class="fw_block">
                            <div class="fw_block_title">字体设置</div>
                            <div class="fw_select_row">
                                <span class="fw_select_label">聊天正文</span>
                                <select id="fw_select_chat" class="text_pole fw_select"></select>
                                <button type="button" class="menu_button fw_reset_mini" id="fw_reset_chat_btn" title="还原聊天正文字体">还原</button>
                            </div>
                            <div class="fw_select_row">
                                <span class="fw_select_label">酒馆 UI</span>
                                <select id="fw_select_ui" class="text_pole fw_select"></select>
                                <button type="button" class="menu_button fw_reset_mini" id="fw_reset_ui_btn" title="还原酒馆 UI 字体">还原</button>
                            </div>
                        </div>

                        <!-- 3. Open Font Library Button -->
                        <button type="button" class="menu_button fw_open_lib_btn" id="fw_open_modal_btn">
                            <i class="fa-solid fa-swatchbook"></i>
                            <span>打开字体库</span>
                        </button>

                        <!-- 4. Component Font Protection Mode -->
                        <div class="fw_block">
                            <div class="fw_block_title">文内组件字体保护</div>
                            <div class="fw_segmented" id="fw_drawer_mode_group">
                                <button type="button" class="fw_seg_btn" data-mode="strict">保护模式</button>
                                <button type="button" class="fw_seg_btn" data-mode="gentle">自然模式</button>
                                <button type="button" class="fw_seg_btn" data-mode="force">覆盖模式</button>
                            </div>
                            <div class="fw_mode_desc" id="fw_drawer_mode_desc"></div>
                        </div>
                    </div>
                </div>
            `;
            container.appendChild(root);
            bindDrawerEvents(root);
        }

        syncDrawerState();
        return true;
    }

    function bindDrawerEvents(root) {
        const enabledToggle = root.querySelector('#fw_enabled_toggle');
        enabledToggle?.addEventListener('change', () => {
            state.settings.enabled = Boolean(enabledToggle.checked);
            saveSettings();
            applyGlobalFonts();
        });

        const chatSelect = root.querySelector('#fw_select_chat');
        chatSelect?.addEventListener('change', () => {
            state.settings.chatFontId = chatSelect.value;
            saveSettings();
            applyGlobalFonts();
        });

        const uiSelect = root.querySelector('#fw_select_ui');
        uiSelect?.addEventListener('change', () => {
            state.settings.uiFontId = uiSelect.value;
            saveSettings();
            applyGlobalFonts();
        });

        root.querySelector('#fw_reset_chat_btn')?.addEventListener('click', () => {
            state.settings.chatFontId = '';
            saveSettings();
            applyGlobalFonts();
            syncDrawerState();
        });

        root.querySelector('#fw_reset_ui_btn')?.addEventListener('click', () => {
            state.settings.uiFontId = '';
            saveSettings();
            applyGlobalFonts();
            syncDrawerState();
        });

        root.querySelector('#fw_open_modal_btn')?.addEventListener('click', () => openModal('chat'));

        root.querySelector('#fw_drawer_mode_group')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.fw_seg_btn');
            if (!btn) return;
            const mode = btn.dataset.mode;
            if (!CHAT_MODES[mode]) return;
            state.settings.chatMode = mode;
            state.previewChatMode = mode;
            saveSettings();
            applyGlobalFonts();
            syncDrawerState();
        });
    }

    function syncDrawerSelects() {
        const root = document.getElementById(DRAWER_ROOT_ID);
        if (!root) return;
        const chatSelect = root.querySelector('#fw_select_chat');
        const uiSelect = root.querySelector('#fw_select_ui');
        if (chatSelect) chatSelect.innerHTML = buildSelectOptionsHtml(state.settings.chatFontId);
        if (uiSelect) uiSelect.innerHTML = buildSelectOptionsHtml(state.settings.uiFontId);
    }

    function syncDrawerState() {
        const root = document.getElementById(DRAWER_ROOT_ID);
        if (!root) return;

        const enabledToggle = root.querySelector('#fw_enabled_toggle');
        if (enabledToggle) enabledToggle.checked = state.settings.enabled;

        syncDrawerSelects();

        root.querySelectorAll('#fw_drawer_mode_group .fw_seg_btn').forEach((btn) => {
            btn.classList.toggle('fw_active', btn.dataset.mode === state.settings.chatMode);
        });

        const descEl = root.querySelector('#fw_drawer_mode_desc');
        if (descEl) {
            descEl.textContent = CHAT_MODES[state.settings.chatMode]?.shortDesc || '';
        }
    }

    // =========================================================================
    // Entry 2: Magic Wand Menu (#extensionsMenu)
    // =========================================================================

    function mountWandMenuButton() {
        if (document.getElementById(WAND_BTN_ID)) return true;
        const menu = document.getElementById('extensionsMenu');
        if (!menu) return false;

        const btn = document.createElement('div');
        btn.id = WAND_BTN_ID;
        btn.className = 'list-group-item flex-container flexGap5 interactable';
        btn.tabIndex = 0;
        btn.innerHTML = `
            <div class="fa-solid fa-feather-pointed extensionsMenuExtensionButton"></div>
            <span>织布鸟字体</span>
        `;
        btn.addEventListener('click', () => {
            // Close the magic wand popover if open
            const wandTrigger = document.getElementById('extensionsMenuButton');
            if (menu.style.display !== 'none' && wandTrigger) {
                wandTrigger.click();
            }
            openModal('chat');
        });
        menu.appendChild(btn);
        return true;
    }

    // =========================================================================
    // Main Panel Modal (Minimalist Native UI + Template Preview + Font Shelf)
    // =========================================================================

    function ensureModalDom() {
        let backdrop = document.getElementById(MODAL_BACKDROP_ID);
        if (backdrop) return backdrop;

        backdrop = document.createElement('div');
        backdrop.id = MODAL_BACKDROP_ID;
        backdrop.className = 'fw_hidden';
        backdrop.innerHTML = `
            <div id="fw_modal" role="dialog" aria-modal="true" aria-label="织布鸟字体库">
                <!-- Minimalist Header -->
                <div class="fw_header">
                    <div class="fw_brand">
                        <i class="fa-solid fa-feather-pointed"></i>
                        <span>织布鸟字体</span>
                    </div>

                    <div class="fw_slot_switch" id="fw_slot_tabs">
                        <button type="button" class="fw_slot_btn" data-slot="chat">
                            <i class="fa-solid fa-pen-nib"></i>
                            <span>聊天正文</span>
                            <span class="fw_slot_btn_sub" id="fw_tab_chat_sub"></span>
                        </button>
                        <button type="button" class="fw_slot_btn" data-slot="ui">
                            <i class="fa-solid fa-window-maximize"></i>
                            <span>酒馆 UI</span>
                            <span class="fw_slot_btn_sub" id="fw_tab_ui_sub"></span>
                        </button>
                    </div>

                    <div class="fw_header_right">
                        <button type="button" class="menu_button fw_icon_btn" id="fw_toggle_adder_btn">
                            <i class="fa-solid fa-plus"></i>
                            <span>添加字体</span>
                        </button>
                        <button type="button" class="fw_close_btn" id="fw_close_modal_btn" title="关闭 (ESC)">
                            <i class="fa-solid fa-xmark"></i>
                        </button>
                    </div>
                </div>

                <!-- Main Split Body -->
                <div class="fw_body">
                    <!-- Left: Preview Stage -->
                    <div class="fw_preview_col fw_mobile_compact" id="fw_preview_col">
                        <div class="fw_preview_bar">
                            <span class="fw_preview_title">
                                <span>模板预览</span>
                                <span id="fw_preview_status" style="font-weight:400;opacity:0.7;"></span>
                            </span>
                            <div class="fw_preview_bar_actions">
                                <button type="button" class="fw_tiny_btn" id="fw_edit_sample_btn" title="自定义预览样句">
                                    <i class="fa-solid fa-pen"></i> 样句
                                </button>
                                <button type="button" class="fw_tiny_btn fw_mobile_only" id="fw_mobile_expand_btn">
                                    <i class="fa-solid fa-chevron-down"></i> 展开
                                </button>
                            </div>
                        </div>

                        <div class="fw_sample_editor fw_hidden" id="fw_sample_editor">
                            <input type="text" class="text_pole fw_sample_input" id="fw_sample_input" placeholder="输入想测试的预览文字（含生僻字/符号）" />
                            <button type="button" class="fw_tiny_btn" id="fw_sample_reset_btn" title="恢复默认样句">默认</button>
                        </div>

                        <div class="fw_preview_stage">
                            <div class="fw_mock_ui">
                                <span class="fw_mock_ui_left">
                                    <i class="fa-solid fa-wand-magic-sparkles"></i>
                                    <span>酒馆原生 UI · 角色设置</span>
                                </span>
                                <button type="button" class="fw_mock_ui_pill">保存</button>
                            </div>
                            <div class="fw_mock_mes">
                                <div class="fw_mock_name">Weaver</div>
                                <div class="fw_mock_mes_text">
                                    <p id="fw_sample_p"></p>
                                    <blockquote>“字体应当像旧纸上的墨，安静地托住文字本身。”</blockquote>
                                    <div class="fw_mock_statusbar">
                                        <div class="fw_mock_statusbar_head"><i class="fa-solid fa-shield-halved"></i> 状态栏组件（自带独立字体）</div>
                                        <div>地点：钟楼 · 心情：平静 · HP 96/100</div>
                                    </div>
                                    <div class="fw_mock_plain">普通内嵌组件（无独立字体声明）</div>
                                    <p class="fw_mock_code_p">代码保护：<code class="fw_mock_code">const safe = true;</code> 与图标 <i class="fa-solid fa-star"></i></p>
                                </div>
                            </div>
                        </div>

                        <div class="fw_protection_panel">
                            <div class="fw_segmented" id="fw_modal_mode_group">
                                <button type="button" class="fw_seg_btn" data-mode="strict">保护模式</button>
                                <button type="button" class="fw_seg_btn" data-mode="gentle">自然模式</button>
                                <button type="button" class="fw_seg_btn" data-mode="force">覆盖模式</button>
                            </div>
                            <div class="fw_mode_desc" id="fw_modal_mode_desc"></div>
                        </div>

                        <div class="fw_preview_footer">
                            <div class="fw_selected_info">
                                <div class="fw_selected_text">
                                    <span class="fw_selected_name" id="fw_preview_meta_name">酒馆默认</span>
                                    <span class="fw_selected_sub" id="fw_preview_meta_sub">点击右侧字体在模板试看</span>
                                </div>
                                <button type="button" class="fw_star_btn" id="fw_preview_fav_btn" title="收藏当前试看字体">
                                    <i class="fa-solid fa-star"></i>
                                </button>
                            </div>
                            <div class="fw_apply_row">
                                <button type="button" class="menu_button fw_apply_btn" id="fw_apply_slot_btn">
                                    <i class="fa-solid fa-check"></i> 应用到聊天正文
                                </button>
                                <button type="button" class="menu_button fw_clear_btn" id="fw_clear_slot_btn">
                                    还原默认
                                </button>
                            </div>
                        </div>
                    </div>

                    <!-- Right: Font Shelf -->
                    <div class="fw_library_col">
                        <div class="fw_search_bar">
                            <input type="text" class="text_pole fw_search_input" id="fw_search_input" placeholder="搜索字体名 / family / 作者 / ZeoSeven ID..." />
                            <button type="button" class="menu_button fw_fav_filter_btn" id="fw_fav_filter_btn" title="仅显示已收藏的字体">
                                <i class="fa-solid fa-star"></i>
                                <span>收藏</span>
                            </button>
                        </div>

                        <div class="fw_adder fw_hidden" id="fw_adder_panel">
                            <div class="fw_adder_row" style="justify-content:space-between;">
                                <div class="fw_segmented" id="fw_adder_mode_group" style="grid-template-columns:1fr 1fr;width:240px;">
                                    <button type="button" class="fw_seg_btn fw_active" data-adder="zeoseven">ZeoSeven / 链接</button>
                                    <button type="button" class="fw_seg_btn" data-adder="local">本机系统字体</button>
                                </div>
                                <button type="button" class="fw_tiny_btn" id="fw_adder_cancel_btn">收起</button>
                            </div>

                            <div class="fw_adder_row" id="fw_adder_zs_row">
                                <input type="text" class="text_pole" id="fw_adder_url" style="flex:1" placeholder="粘贴 ZeoSeven ID（如 292）、字体页链接或 CSS 链接" />
                                <button type="button" class="menu_button fw_icon_btn" id="fw_adder_parse_btn">
                                    <i class="fa-solid fa-magnifying-glass"></i> 解析
                                </button>
                            </div>

                            <div class="fw_adder_grid">
                                <input type="text" class="text_pole" id="fw_adder_name" placeholder="显示名称（如：朱雀仿宋）" />
                                <input type="text" class="text_pole" id="fw_adder_family" placeholder="CSS font-family（解析后自动填入）" />
                            </div>

                            <div class="fw_adder_row">
                                <select class="text_pole" id="fw_adder_cat" style="width:auto;min-width:128px;">
                                    <option value="serif">衬线 / 宋体</option>
                                    <option value="sans">无衬线 / 黑体</option>
                                    <option value="rounded">圆体</option>
                                    <option value="kai">楷体 / 书法</option>
                                    <option value="handwriting">手写 / 特色</option>
                                    <option value="mono_pixel">等宽 / 像素</option>
                                    <option value="local">系统本地</option>
                                </select>
                                <span class="fw_adder_hint" id="fw_adder_hint">支持 ZeoSeven ID 或 CSS 链接</span>
                                <button type="button" class="menu_button fw_icon_btn" id="fw_adder_save_btn">加入字体库</button>
                            </div>
                        </div>

                        <div class="fw_cat_strip" id="fw_cat_bar"></div>
                        <div class="fw_grid" id="fw_card_grid"></div>
                        <div class="fw_status_line">
                            <span id="fw_count_label"></span>
                            <span class="fw_kbd_hint">↑↓ 切换试看 · Enter 应用 · 双击卡片直接应用</span>
                        </div>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(backdrop);
        bindModalEvents(backdrop);
        return backdrop;
    }

    function bindModalEvents(backdrop) {
        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) closeModal();
        });

        document.addEventListener('keydown', (e) => {
            if (!state.modalOpen) return;
            const tag = document.activeElement?.tagName;
            const inInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

            if (e.key === 'Escape') {
                closeModal();
                return;
            }
            if (inInput) return;

            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                stepPreviewFont(e.key === 'ArrowDown' ? 1 : -1);
            } else if (e.key === 'Enter') {
                e.preventDefault();
                applyCurrentPreviewSlot();
            }
        });

        backdrop.querySelector('#fw_close_modal_btn')?.addEventListener('click', closeModal);

        // Slot tabs
        backdrop.querySelector('#fw_slot_tabs')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.fw_slot_btn');
            if (!btn) return;
            state.activeSlot = btn.dataset.slot === 'ui' ? 'ui' : 'chat';
            renderModalState();
        });

        // Mobile compact preview toggle
        backdrop.querySelector('#fw_mobile_expand_btn')?.addEventListener('click', () => {
            state.mobileCompactPreview = !state.mobileCompactPreview;
            syncMobilePreviewToggle();
        });

        // Sample text editor
        backdrop.querySelector('#fw_edit_sample_btn')?.addEventListener('click', () => {
            state.sampleEditing = !state.sampleEditing;
            const editor = document.getElementById('fw_sample_editor');
            const input = document.getElementById('fw_sample_input');
            editor?.classList.toggle('fw_hidden', !state.sampleEditing);
            if (state.sampleEditing && input) {
                input.value = state.settings.sampleText;
                input.focus();
            }
        });

        backdrop.querySelector('#fw_sample_input')?.addEventListener('input', (e) => {
            const val = e.target.value.trim();
            state.settings.sampleText = val || DEFAULT_SAMPLE_TEXT;
            saveSettings();
            syncSampleText();
        });

        backdrop.querySelector('#fw_sample_reset_btn')?.addEventListener('click', () => {
            state.settings.sampleText = DEFAULT_SAMPLE_TEXT;
            saveSettings();
            const input = document.getElementById('fw_sample_input');
            if (input) input.value = DEFAULT_SAMPLE_TEXT;
            syncSampleText();
        });

        // Protection mode inside modal
        backdrop.querySelector('#fw_modal_mode_group')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.fw_seg_btn');
            if (!btn) return;
            const mode = btn.dataset.mode;
            if (!CHAT_MODES[mode]) return;
            state.previewChatMode = mode;
            renderModalMode();
            applyPreviewStageFonts();
        });

        // Favorite current previewed font
        backdrop.querySelector('#fw_preview_fav_btn')?.addEventListener('click', () => {
            const id = state.activeSlot === 'ui' ? state.previewUiId : state.previewChatId;
            if (id) toggleFavorite(id);
        });

        // Apply & Clear buttons
        backdrop.querySelector('#fw_apply_slot_btn')?.addEventListener('click', applyCurrentPreviewSlot);
        backdrop.querySelector('#fw_clear_slot_btn')?.addEventListener('click', () => {
            if (state.activeSlot === 'ui') {
                state.previewUiId = '';
                state.settings.uiFontId = '';
            } else {
                state.previewChatId = '';
                state.settings.chatFontId = '';
            }
            saveSettings();
            applyGlobalFonts();
            syncDrawerState();
            renderModalState();
            applyPreviewStageFonts();
        });

        // Search & Favorites filter
        backdrop.querySelector('#fw_search_input')?.addEventListener('input', (e) => {
            state.searchQuery = e.target.value.trim().toLowerCase();
            renderModalCards();
        });

        backdrop.querySelector('#fw_fav_filter_btn')?.addEventListener('click', () => {
            state.onlyFavorites = !state.onlyFavorites;
            backdrop.querySelector('#fw_fav_filter_btn')?.classList.toggle('fw_active', state.onlyFavorites);
            renderModalCards();
        });

        // Category strip
        backdrop.querySelector('#fw_cat_bar')?.addEventListener('click', (e) => {
            const pill = e.target.closest('.fw_cat_pill');
            if (!pill) return;
            state.activeCategory = pill.dataset.cat;
            renderCategoryBar();
            renderModalCards();
        });

        // Font cards
        const grid = backdrop.querySelector('#fw_card_grid');
        grid?.addEventListener('click', (e) => {
            const starBtn = e.target.closest('.fw_star_btn');
            if (starBtn) {
                e.stopPropagation();
                toggleFavorite(starBtn.dataset.favId);
                return;
            }
            const delBtn = e.target.closest('.fw_del_btn');
            if (delBtn) {
                e.stopPropagation();
                deleteCustomFont(delBtn.dataset.delId);
                return;
            }
            const card = e.target.closest('.fw_card');
            if (!card) return;
            selectPreviewFont(card.dataset.fontId);
        });

        grid?.addEventListener('dblclick', (e) => {
            const card = e.target.closest('.fw_card');
            if (!card) return;
            selectPreviewFont(card.dataset.fontId);
            applyCurrentPreviewSlot();
        });

        // Custom Font Adder
        backdrop.querySelector('#fw_toggle_adder_btn')?.addEventListener('click', () => {
            state.adderOpen = !state.adderOpen;
            syncAdderVisibility();
        });

        backdrop.querySelector('#fw_adder_cancel_btn')?.addEventListener('click', () => {
            state.adderOpen = false;
            syncAdderVisibility();
        });

        backdrop.querySelector('#fw_adder_mode_group')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.fw_seg_btn');
            if (!btn) return;
            state.adderMode = btn.dataset.adder === 'local' ? 'local' : 'zeoseven';
            syncAdderVisibility();
        });

        backdrop.querySelector('#fw_adder_parse_btn')?.addEventListener('click', handleParseZeoSeven);
        backdrop.querySelector('#fw_adder_save_btn')?.addEventListener('click', handleSaveCustomFont);
    }

    function selectPreviewFont(fontId) {
        if (state.activeSlot === 'ui') {
            state.previewUiId = fontId;
        } else {
            state.previewChatId = fontId;
        }
        renderModalMeta();
        renderModalCards();
        applyPreviewStageFonts();
    }

    function stepPreviewFont(delta) {
        if (!state.filteredIds.length) return;
        const currentId = state.activeSlot === 'ui' ? state.previewUiId : state.previewChatId;
        const idx = state.filteredIds.indexOf(currentId);
        const nextIdx = idx < 0
            ? (delta > 0 ? 0 : state.filteredIds.length - 1)
            : (idx + delta + state.filteredIds.length) % state.filteredIds.length;
        const nextId = state.filteredIds[nextIdx];
        selectPreviewFont(nextId);
        const card = document.querySelector(`#fw_card_grid .fw_card[data-font-id="${CSS.escape(nextId)}"]`);
        card?.scrollIntoView({ block: 'nearest' });
    }

    function applyCurrentPreviewSlot() {
        if (state.activeSlot === 'ui') {
            state.settings.uiFontId = state.previewUiId;
        } else {
            state.settings.chatFontId = state.previewChatId;
        }
        state.settings.chatMode = state.previewChatMode;
        state.settings.enabled = true;
        saveSettings();
        applyGlobalFonts();
        syncDrawerState();
        renderModalState();

        if (window.toastr) {
            const targetName = state.activeSlot === 'ui' ? '酒馆 UI' : '聊天正文';
            const font = getFontById(state.activeSlot === 'ui' ? state.settings.uiFontId : state.settings.chatFontId);
            window.toastr.success(`已将「${font ? font.name : '酒馆默认'}」应用到${targetName}`, 'Font Weaver');
        }
    }

    function syncMobilePreviewToggle() {
        const col = document.getElementById('fw_preview_col');
        const btn = document.getElementById('fw_mobile_expand_btn');
        col?.classList.toggle('fw_mobile_compact', state.mobileCompactPreview);
        if (btn) {
            btn.innerHTML = state.mobileCompactPreview
                ? '<i class="fa-solid fa-chevron-down"></i> 展开'
                : '<i class="fa-solid fa-chevron-up"></i> 收起';
        }
    }

    function syncSampleText() {
        const p = document.getElementById('fw_sample_p');
        if (p) p.textContent = state.settings.sampleText || DEFAULT_SAMPLE_TEXT;
    }

    function setAdderHint(text, type = '') {
        const el = document.getElementById('fw_adder_hint');
        if (!el) return;
        el.textContent = text;
        el.className = `fw_adder_hint ${type ? `fw_${type}` : ''}`;
    }

    function syncAdderVisibility() {
        const panel = document.getElementById('fw_adder_panel');
        if (!panel) return;
        panel.classList.toggle('fw_hidden', !state.adderOpen);

        const isLocal = state.adderMode === 'local';
        const zsRow = document.getElementById('fw_adder_zs_row');
        if (zsRow) zsRow.style.display = isLocal ? 'none' : 'flex';

        const catSelect = document.getElementById('fw_adder_cat');
        if (catSelect && isLocal) catSelect.value = 'local';

        const familyInput = document.getElementById('fw_adder_family');
        if (familyInput) {
            familyInput.placeholder = isLocal
                ? '本机字体名（如 Microsoft YaHei / LXGW WenKai）'
                : 'CSS font-family（点解析自动填入）';
        }

        document.querySelectorAll('#fw_adder_mode_group .fw_seg_btn').forEach((btn) => {
            btn.classList.toggle('fw_active', btn.dataset.adder === state.adderMode);
        });

        setAdderHint(isLocal ? '填写本机已安装字体名即可，零网络延迟' : '支持粘贴 ZeoSeven 数字 ID、字体页链接或 result.css');
    }

    async function handleParseZeoSeven() {
        const urlInput = document.getElementById('fw_adder_url');
        const nameInput = document.getElementById('fw_adder_name');
        const familyInput = document.getElementById('fw_adder_family');
        const parsed = normalizeZeoSevenInput(urlInput?.value);

        if (!parsed) {
            setAdderHint('请输入有效的 ZeoSeven ID 或 https:// 链接', 'err');
            return;
        }

        setAdderHint('正在解析 CSS...');
        try {
            const family = await fetchFontFamilyFromCss(parsed.cssUrl);
            if (familyInput) familyInput.value = family;
            if (nameInput && !nameInput.value.trim()) nameInput.value = family;
            setAdderHint(`解析成功：${family}`, 'ok');
        } catch (err) {
            setAdderHint(`解析失败（${err.message}），可手动填入 font-family`, 'err');
        }
    }

    function handleSaveCustomFont() {
        const urlInput = document.getElementById('fw_adder_url');
        const nameInput = document.getElementById('fw_adder_name');
        const familyInput = document.getElementById('fw_adder_family');
        const catSelect = document.getElementById('fw_adder_cat');

        const displayName = (nameInput?.value || '').trim();
        const family = (familyInput?.value || '').trim();
        const category = catSelect?.value || (state.adderMode === 'local' ? 'local' : 'serif');

        if (!family) {
            setAdderHint('请先填写或解析出 font-family', 'err');
            return;
        }

        let cssUrl = '';
        let source = 'local';
        let zeosevenId = '';

        if (state.adderMode === 'zeoseven') {
            const parsed = normalizeZeoSevenInput(urlInput?.value);
            if (!parsed) {
                setAdderHint('请填写有效的 ZeoSeven ID 或 CSS 链接', 'err');
                return;
            }
            cssUrl = parsed.cssUrl;
            source = parsed.source;
            zeosevenId = parsed.zeosevenId;
        }

        const fallbackMap = { serif: 'serif', kai: 'serif', mono_pixel: 'monospace' };
        const newFont = {
            id: `custom_${Date.now().toString(36)}`,
            name: displayName || family,
            family,
            fallback: fallbackMap[category] || 'sans-serif',
            category,
            group: 'Custom',
            styles: [CATEGORY_LABELS[category] || '自定义'],
            authors: [source === 'zeoseven' ? `ZeoSeven #${zeosevenId}` : source === 'local' ? '本机系统' : '外部链接'],
            weights: 1,
            variable: false,
            source,
            zeosevenId,
            cssUrl,
            isCustom: true,
        };

        state.settings.customFonts.unshift(newFont);
        saveSettings();
        syncDrawerSelects();

        if (urlInput) urlInput.value = '';
        if (nameInput) nameInput.value = '';
        if (familyInput) familyInput.value = '';
        state.adderOpen = false;
        syncAdderVisibility();

        selectPreviewFont(newFont.id);
        renderCategoryBar();
        if (window.toastr) {
            window.toastr.success(`已添加「${newFont.name}」并载入预览`, 'Font Weaver');
        }
    }

    function deleteCustomFont(fontId) {
        if (!fontId) return;
        state.settings.customFonts = state.settings.customFonts.filter((f) => f.id !== fontId);
        state.settings.favorites = state.settings.favorites.filter((id) => id !== fontId);

        let changedGlobal = false;
        if (state.settings.uiFontId === fontId) {
            state.settings.uiFontId = '';
            changedGlobal = true;
        }
        if (state.settings.chatFontId === fontId) {
            state.settings.chatFontId = '';
            changedGlobal = true;
        }
        if (state.previewUiId === fontId) state.previewUiId = '';
        if (state.previewChatId === fontId) state.previewChatId = '';

        saveSettings();
        if (changedGlobal) applyGlobalFonts();
        syncDrawerState();
        renderModalState();
        applyPreviewStageFonts();
    }

    function openModal(initialSlot = 'chat') {
        ensureModalDom();
        state.modalOpen = true;
        state.activeSlot = initialSlot === 'ui' ? 'ui' : 'chat';
        state.previewUiId = state.settings.uiFontId;
        state.previewChatId = state.settings.chatFontId;
        state.previewChatMode = state.settings.chatMode;

        const backdrop = document.getElementById(MODAL_BACKDROP_ID);
        backdrop?.classList.remove('fw_hidden');

        syncMobilePreviewToggle();
        syncSampleText();
        syncAdderVisibility();
        renderModalState();
        applyPreviewStageFonts();
    }

    function closeModal() {
        state.modalOpen = false;
        const backdrop = document.getElementById(MODAL_BACKDROP_ID);
        backdrop?.classList.add('fw_hidden');
        const previewStyle = document.getElementById(PREVIEW_STYLE_ID);
        if (previewStyle) previewStyle.textContent = '';
    }

    function renderModalState() {
        const chatFont = getFontById(state.settings.chatFontId);
        const uiFont = getFontById(state.settings.uiFontId);
        const chatSub = document.getElementById('fw_tab_chat_sub');
        const uiSub = document.getElementById('fw_tab_ui_sub');
        if (chatSub) chatSub.textContent = chatFont ? chatFont.name : '默认';
        if (uiSub) uiSub.textContent = uiFont ? uiFont.name : '默认';

        document.querySelectorAll('#fw_slot_tabs .fw_slot_btn').forEach((btn) => {
            btn.classList.toggle('fw_active', btn.dataset.slot === state.activeSlot);
        });

        renderModalMode();
        renderModalMeta();
        renderCategoryBar();
        renderModalCards();
    }

    function renderModalMode() {
        document.querySelectorAll('#fw_modal_mode_group .fw_seg_btn').forEach((btn) => {
            btn.classList.toggle('fw_active', btn.dataset.mode === state.previewChatMode);
        });
        const descEl = document.getElementById('fw_modal_mode_desc');
        if (descEl) {
            descEl.textContent = CHAT_MODES[state.previewChatMode]?.detail || '';
        }
    }

    function renderModalMeta() {
        const previewId = state.activeSlot === 'ui' ? state.previewUiId : state.previewChatId;
        const font = getFontById(previewId);
        const nameEl = document.getElementById('fw_preview_meta_name');
        const subEl = document.getElementById('fw_preview_meta_sub');
        const applyBtn = document.getElementById('fw_apply_slot_btn');
        const favBtn = document.getElementById('fw_preview_fav_btn');

        const slotLabel = state.activeSlot === 'ui' ? '酒馆 UI' : '聊天正文';
        if (applyBtn) {
            applyBtn.innerHTML = `<i class="fa-solid fa-check"></i> 应用到${slotLabel}`;
        }

        if (!font) {
            if (nameEl) nameEl.textContent = `${slotLabel}：酒馆默认`;
            if (subEl) subEl.textContent = '点击右侧任意字体在模板试看效果';
            if (favBtn) {
                favBtn.style.visibility = 'hidden';
                favBtn.classList.remove('fw_fav');
            }
            return;
        }

        const metaBits = [font.family];
        if (font.weights > 1) metaBits.push(`${font.weights}字重`);
        if (font.variable) metaBits.push('可变');
        if (font.zeosevenId) metaBits.push(`ZS #${font.zeosevenId}`);

        if (nameEl) nameEl.textContent = font.name;
        if (subEl) subEl.textContent = metaBits.join(' · ');
        if (favBtn) {
            favBtn.style.visibility = 'visible';
            favBtn.classList.toggle('fw_fav', isFavorite(font.id));
        }
    }

    function renderCategoryBar() {
        const bar = document.getElementById('fw_cat_bar');
        if (!bar) return;
        const all = getAllFonts();

        bar.innerHTML = CATEGORIES.map((cat) => {
            let count = 0;
            if (cat.key === 'all') count = all.length;
            else if (cat.key === 'custom') count = all.filter((f) => f.isCustom).length;
            else count = all.filter((f) => !f.isCustom && f.category === cat.key).length;

            return `
                <button type="button" class="fw_cat_pill ${state.activeCategory === cat.key ? 'fw_active' : ''}" data-cat="${cat.key}">
                    ${escapeHtml(cat.label)}<span class="fw_cat_count">${count}</span>
                </button>
            `;
        }).join('');
    }

    function renderModalCards() {
        const grid = document.getElementById('fw_card_grid');
        const countEl = document.getElementById('fw_count_label');
        if (!grid) return;

        const q = state.searchQuery;
        const favSet = new Set(state.settings.favorites);

        const list = getAllFonts().filter((font) => {
            if (state.onlyFavorites && !favSet.has(font.id)) return false;
            if (state.activeCategory === 'custom' && !font.isCustom) return false;
            if (state.activeCategory !== 'all' && state.activeCategory !== 'custom' && font.category !== state.activeCategory) {
                return false;
            }
            if (!q) return true;
            const hay = `${font.name} ${font.family} ${(font.authors || []).join(' ')} ${(font.styles || []).join(' ')} ${font.zeosevenId || ''}`.toLowerCase();
            return hay.includes(q);
        });

        // Float favorited fonts to the top within the current view
        list.sort((a, b) => {
            const af = favSet.has(a.id) ? 1 : 0;
            const bf = favSet.has(b.id) ? 1 : 0;
            return bf - af;
        });

        state.filteredIds = list.map((f) => f.id);
        if (countEl) {
            countEl.textContent = `共 ${list.length} 款字体${state.onlyFavorites ? '（仅看收藏）' : ''}`;
        }

        if (!list.length) {
            grid.innerHTML = '<div class="fw_empty">没有匹配的字体，可切换分类或点右上角「添加字体」。</div>';
            return;
        }

        const currentPreviewId = state.activeSlot === 'ui' ? state.previewUiId : state.previewChatId;

        grid.innerHTML = list.map((font) => {
            const isSelected = font.id === currentPreviewId;
            const isFav = favSet.has(font.id);
            const isChatActive = font.id === state.settings.chatFontId;
            const isUiActive = font.id === state.settings.uiFontId;
            const authorText = Array.isArray(font.authors) && font.authors.length ? font.authors[0] : font.family;
            const weightTag = font.variable ? '可变' : font.weights > 1 ? `${font.weights}字重` : '';

            return `
                <div class="fw_card ${isSelected ? 'fw_selected' : ''}" data-font-id="${escapeHtml(font.id)}">
                    <div class="fw_card_head">
                        <span class="fw_card_name" title="${escapeHtml(font.name)}">${escapeHtml(font.name)}</span>
                        <span class="fw_card_tools">
                            <button type="button" class="fw_star_btn ${isFav ? 'fw_fav' : ''}" data-fav-id="${escapeHtml(font.id)}" title="${isFav ? '取消收藏' : '收藏'}">
                                <i class="fa-solid fa-star"></i>
                            </button>
                            ${font.isCustom ? `<button type="button" class="fw_del_btn" data-del-id="${escapeHtml(font.id)}" title="删除"><i class="fa-solid fa-trash-can"></i></button>` : ''}
                        </span>
                    </div>
                    <div class="fw_card_meta">
                        <span class="fw_card_author">${escapeHtml(authorText)}</span>
                        ${font.zeosevenId ? `<span>#${escapeHtml(font.zeosevenId)}</span>` : ''}
                    </div>
                    <div class="fw_card_tags">
                        <span class="fw_tag">${escapeHtml(CATEGORY_LABELS[font.category] || '字体')}</span>
                        ${weightTag ? `<span class="fw_tag">${escapeHtml(weightTag)}</span>` : ''}
                        ${isChatActive ? '<span class="fw_tag fw_tag_chat">正文</span>' : ''}
                        ${isUiActive ? '<span class="fw_tag fw_tag_ui">UI</span>' : ''}
                    </div>
                </div>
            `;
        }).join('');
    }

    // =========================================================================
    // Bootstrap
    // =========================================================================

    function init() {
        loadSettings();
        applyGlobalFonts();

        let drawerMounted = renderDrawer();
        let wandMounted = mountWandMenuButton();
        if (drawerMounted && wandMounted) return;

        let retries = 0;
        const timer = setInterval(() => {
            retries += 1;
            if (!drawerMounted) drawerMounted = renderDrawer();
            if (!wandMounted) wandMounted = mountWandMenuButton();
            if ((drawerMounted && wandMounted) || retries > 40) {
                clearInterval(timer);
            }
        }, 250);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
