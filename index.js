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
    const SPECIMEN_TEXT = '织布鸟用草叶丈量风的形状。';
    const SPECIMEN_BASE_URL = new URL('./specimens/', import.meta.url).href;
    const WEAVER_AVATAR_URL = new URL('./assets/weaver-avatar.jpg', import.meta.url).href;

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
    const MODE_SUMMARY_LINE = '保护：不碰状态栏 · 自然：优先状态栏自带字体 · 覆盖：全部强换（保留图标与代码）';

    const MODE_ORDER = ['strict', 'gentle', 'force'];

    const CHAT_MODES = {
        strict: { label: '保护模式', shortLabel: '保护', icon: 'fa-shield-halved', shortDesc: MODE_SUMMARY_LINE },
        gentle: { label: '自然模式', shortLabel: '自然', icon: 'fa-feather', shortDesc: MODE_SUMMARY_LINE },
        force: { label: '覆盖模式', shortLabel: '覆盖', icon: 'fa-layer-group', shortDesc: MODE_SUMMARY_LINE },
    };

    const DEFAULT_SETTINGS = {
        version: 4,
        enabled: true,
        uiFontId: '',
        chatFontId: '',
        chatMode: 'strict',
        favorites: [],
        customFonts: [],
    };

    const state = {
        settings: cloneDefaults(),
        modalOpen: false,
        activeSlot: 'chat', // 'chat' | 'ui'
        activeCategory: 'all',
        onlyFavorites: false,
        searchQuery: '',
        trialUiId: '',
        trialChatId: '',
        trialChatMode: 'strict',
        adderOpen: false,
        adderMode: 'zeoseven', // 'zeoseven' | 'local'
        filteredIds: [],
        loadedCssUrls: new Set(),
        svgObserver: null,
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

    function getActiveSlotSavedId() {
        return state.activeSlot === 'ui' ? state.settings.uiFontId : state.settings.chatFontId;
    }

    function getActiveSlotTrialId() {
        return state.activeSlot === 'ui' ? state.trialUiId : state.trialChatId;
    }

    function setActiveSlotTrialId(fontId) {
        if (state.activeSlot === 'ui') state.trialUiId = fontId;
        else state.trialChatId = fontId;
    }

    function toggleFavorite(fontId) {
        if (!fontId) return;
        const idx = state.settings.favorites.indexOf(fontId);
        if (idx >= 0) state.settings.favorites.splice(idx, 1);
        else state.settings.favorites.unshift(fontId);
        saveSettings();
        syncDrawerSelects();
        renderSpecimenList();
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
    // Single <style> Injection Engine & On-Demand Online Font Loader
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
:where(body, button, input, select, textarea, .list-group-item, .drawer-content, .menu_button):not(.fa):not(.fa-solid):not(.fa-regular):not(.fa-brands):not([class*="fa-"]):not(#chat .mes_text):not(#chat .mes_text *):not(code):not(pre):not(.hljs):not(#fw_modal .fw_preview_ui_wrap):not(#fw_modal .fw_preview_ui_wrap *):not(#fw_modal .fw_preview_chat_wrap .mes_text):not(#fw_modal .fw_preview_chat_wrap .mes_text *) {
    font-family: ${uiStack};
}`);
        }

        if (chatStack) {
            chunks.push(`/* Font Weaver: Chat Prose Font (${state.settings.chatMode}) */` +
                buildChatRules('#chat .mes_text', chatStack, state.settings.chatMode));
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

    async function applyPreviewTrialFont() {
        const styleEl = getOrCreateStyleEl(PREVIEW_STYLE_ID);
        if (!state.modalOpen) {
            styleEl.textContent = '';
            return;
        }

        const loadingEl = document.getElementById('fw_preview_loading');
        const activeTrialFont = getFontById(getActiveSlotTrialId());

        if (activeTrialFont?.cssUrl && !state.loadedCssUrls.has(activeTrialFont.cssUrl)) {
            if (loadingEl) loadingEl.textContent = '载入中...';
            const ok = await ensureFontCssLoaded(activeTrialFont);
            if (loadingEl) loadingEl.textContent = ok ? '' : '加载失败';
        } else if (loadingEl) {
            loadingEl.textContent = '';
        }

        const chatFont = getFontById(state.trialChatId);
        const uiFont = getFontById(state.trialUiId);
        const chatStack = sanitizeFontFamily(chatFont);
        const uiStack = sanitizeFontFamily(uiFont);

        const chunks = [];

        // Chat preview: ONLY target .mes_text within the active protection scope;
        // .name_text, .timestamp, .mesIDDisplay, .mes_buttons keep current UI font.
        if (chatStack) {
            chunks.push(buildChatRules('#fw_modal .fw_preview_chat_wrap .mes_text', chatStack, state.trialChatMode));
        }

        // UI preview: apply trial UI font to native UI replica while preserving icons & code
        if (uiStack) {
            chunks.push(`#fw_modal .fw_preview_ui_wrap,
#fw_modal .fw_preview_ui_wrap :not(i):not(.fa):not(.fa-solid):not(.fa-regular):not(.fa-brands):not([class*="fa-"]):not(code):not(pre) {
    font-family: ${uiStack};
}`);
        }

        styleEl.textContent = chunks.join('\n');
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

        const parts = [`<option value="" ${!selectedId ? 'selected' : ''}>酒馆默认</option>`];

        if (favFonts.length) {
            parts.push('<optgroup label="★ 已收藏">');
            for (const f of favFonts) {
                parts.push(`<option value="${escapeHtml(f.id)}" ${f.id === selectedId ? 'selected' : ''}>★ ${escapeHtml(f.name)}</option>`);
            }
            parts.push('</optgroup>');
        }

        for (const cat of CATEGORIES.filter((c) => c.key !== 'all')) {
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
                    <div class="inline-drawer-content">
                        <div class="fw_drawer_body">
                            <label class="checkbox_label fw_enable_row" for="fw_enabled_toggle">
                                <input type="checkbox" id="fw_enabled_toggle" />
                                <span>启用自定义字体</span>
                            </label>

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

                            <button type="button" class="menu_button fw_open_lib_btn" id="fw_open_modal_btn">
                                <i class="fa-solid fa-swatchbook"></i>
                                <span>打开字体库</span>
                            </button>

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
            state.trialChatMode = mode;
            saveSettings();
            applyGlobalFonts();
            syncDrawerState();
            if (state.modalOpen) {
                renderPreviewBar();
                applyPreviewTrialFont();
            }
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
    // Static Native Replica Templates (built once, never rebuilt on font switch)
    // =========================================================================

    function buildStaticChatReplicaHtml() {
        return `
            <div class="fw_preview_chat_wrap fw_preview_static_inner" id="fw_preview_chat_wrap">
                <div class="mes" mesid="0" ch_name="织布鸟" is_user="false" is_system="false">
                    <div class="mesAvatarWrapper">
                        <div class="avatar"><img src="${WEAVER_AVATAR_URL}" alt="织布鸟" /></div>
                        <div class="mesIDDisplay">#0</div>
                    </div>
                    <div class="mes_block">
                        <div class="ch_name flex-container justifySpaceBetween">
                            <div class="flex-container flex1 alignitemscenter">
                                <div class="flex-container alignItemsBaseline">
                                    <span class="name_text">织布鸟</span>
                                    <small class="timestamp">16:32</small>
                                </div>
                            </div>
                            <div class="mes_buttons">
                                <div class="mes_button fa-solid fa-ellipsis"></div>
                                <div class="mes_button fa-solid fa-pencil"></div>
                            </div>
                        </div>
                        <div class="mes_text">
                            <p>织布鸟衔着一根比夏天更长的草茎，落在窗台上。它偏了偏脑袋，打量着你摊在桌上的那本书。</p>
                            <p><q>“你们人类真奇怪。把树砍倒，做成纸，再在纸上写满关于森林的诗。”</q></p>
                            <p><em>它似乎对自己的发现颇为满意，蓬松的胸脯微微挺了起来。</em></p>
                            <p>窗外第三根横枝上悬着一座尚未完工的巢。织布鸟扑棱着翅膀飞了回去，将草茎穿过细密的经纬，时而俯身，时而倒悬，像一枚轻巧的梭子。</p>
                            <p><q>“至于我嘛，我在给风留一扇门。”</q></p>
                            <p>它用喙牵紧最后一道松散的纤维。</p>
                            <p><q>“太密了，夏天会很热；太疏了，雨水又会漏进来。<strong>一座好房子，应当知道什么时候让风进来。</strong>”</q></p>
                            <p><em>说到这里，它意味深长地望了一眼你那扇紧闭的玻璃窗。</em></p>
                            <p><q>“当然，这件事你们大概很难理解。”</q></p>
                            <details class="sample-status" open>
                                <summary>FIELD NOTES · 织布鸟观察手记</summary>
                                <div class="status-content">
                                    <div class="status-meta">
                                        <span>六月十七日　16:35</span>
                                        <span>晴　西南风 2 级</span>
                                    </div>
                                    <div class="status-location">
                                        栖息地 · 窗外第三根横枝
                                    </div>
                                    <div class="status-row">
                                        <span>筑巢进度</span>
                                        <div class="status-track">
                                            <div class="status-progress" style="width: 72%"></div>
                                        </div>
                                        <span>72%</span>
                                    </div>
                                    <div class="status-thought">
                                        今日收集：细草茎 17 根，柔软的羽毛 2 枚。<br>
                                        尚缺一根足够柔韧的长叶，以及一位懂得欣赏建筑的邻居。
                                    </div>
                                </div>
                            </details>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    function buildStaticUiReplicaHtml() {
        return `
            <div class="fw_preview_ui_wrap fw_preview_static_inner fw_hidden" id="fw_preview_ui_wrap">
                <div class="fw_ui_header_row">
                    <h3>
                        <span>用户设置</span>
                        <span class="fa-solid fa-circle-question" style="opacity:0.6;font-size:0.85em;"></span>
                    </h3>
                    <div class="flex-container alignItemsBaseline" style="gap:6px;">
                        <span style="font-size:0.85em;opacity:0.8;">界面语言</span>
                        <select class="text_pole margin0" style="width:auto;height:28px;padding:0 8px;">
                            <option selected>简体中文</option>
                        </select>
                    </div>
                </div>

                <div class="fw_ui_toolbar">
                    <div class="menu_button menu_button_icon">
                        <i class="fa-fw fa-solid fa-user-shield"></i>
                        <span>账号</span>
                    </div>
                    <div class="menu_button menu_button_icon">
                        <i class="fa-fw fa-solid fa-palette"></i>
                        <span>主题</span>
                    </div>
                    <textarea class="textarea_compact text_pole" rows="1" readonly placeholder="搜索设置项..."></textarea>
                </div>

                <div class="fw_ui_grid">
                    <div class="fw_ui_card">
                        <h4 class="title_restorable">
                            <span>外观与排版</span>
                            <i class="fa-solid fa-rotate-left" style="opacity:0.55;font-size:0.85em;"></i>
                        </h4>
                        <div class="fw_ui_field">
                            <label>当前界面主题</label>
                            <select class="text_pole">
                                <option selected>清风浅色 · 磨砂玻璃</option>
                            </select>
                        </div>
                        <div class="fw_ui_field">
                            <label>消息显示样式</label>
                            <select class="text_pole">
                                <option selected>默认平坦样式</option>
                            </select>
                        </div>
                        <div class="fw_ui_hint">调整字号、背景模糊与配色时，将立即同步到当前会话界面。</div>
                    </div>

                    <div class="fw_ui_card">
                        <h4 class="title_restorable">
                            <span>阅读与交互选项</span>
                            <i class="fa-solid fa-sliders" style="opacity:0.55;font-size:0.85em;"></i>
                        </h4>
                        <div class="fw_ui_checks">
                            <label class="checkbox_label">
                                <input type="checkbox" checked readonly />
                                <span>流式输出回复内容</span>
                            </label>
                            <label class="checkbox_label">
                                <input type="checkbox" checked readonly />
                                <span>自动滚动至最新消息</span>
                            </label>
                            <label class="checkbox_label">
                                <input type="checkbox" readonly />
                                <span>始终展开扩展设置抽屉</span>
                            </label>
                        </div>
                        <div class="fw_ui_field">
                            <label>快捷指令前缀</label>
                            <input type="text" class="text_pole" value="/help" readonly />
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    // =========================================================================
    // Main Panel Modal (3-Section Vertical Typography Picker)
    // =========================================================================

    function ensureSvgObserver() {
        if (state.svgObserver) return state.svgObserver;
        const rootEl = document.getElementById('fw_specimen_list');
        state.svgObserver = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    if (!entry.isIntersecting) continue;
                    const el = entry.target;
                    const svgUrl = el.dataset.svgUrl;
                    if (svgUrl) {
                        el.style.webkitMaskImage = `url("${svgUrl}")`;
                        el.style.maskImage = `url("${svgUrl}")`;
                        el.classList.remove('fw_svg_pending');
                        delete el.dataset.svgUrl;
                    }
                    state.svgObserver.unobserve(el);
                }
            },
            { root: rootEl, rootMargin: '120px 0px' },
        );
        return state.svgObserver;
    }

    function ensureModalDom() {
        let backdrop = document.getElementById(MODAL_BACKDROP_ID);
        if (backdrop) return backdrop;

        backdrop = document.createElement('div');
        backdrop.id = MODAL_BACKDROP_ID;
        backdrop.className = 'fw_hidden';
        backdrop.innerHTML = `
            <div id="fw_modal" role="dialog" aria-modal="true" aria-label="织布鸟字体 (Font Weaver)">
                <!-- Section 1: Top Header & Two Target Tabs -->
                <div class="fw_top">
                    <div class="fw_title_bar">
                        <div class="fw_brand">
                            <i class="fa-solid fa-feather-pointed"></i>
                            <span>织布鸟字体 (Font Weaver)</span>
                        </div>
                        <button type="button" class="fw_close_btn" id="fw_close_modal_btn" title="关闭并放弃试用 (ESC)">
                            <i class="fa-solid fa-xmark"></i>
                        </button>
                    </div>
                    <div class="fw_target_tabs" id="fw_target_tabs">
                        <button type="button" class="fw_target_tab" data-slot="chat">
                            <span>聊天正文</span>
                            <span class="fw_tab_current" id="fw_tab_chat_cur"></span>
                        </button>
                        <button type="button" class="fw_target_tab" data-slot="ui">
                            <span>酒馆界面</span>
                            <span class="fw_tab_current" id="fw_tab_ui_cur"></span>
                        </button>
                    </div>
                </div>

                <!-- Section 2: Middle Native Static Replica Preview (35%–45%) -->
                <div class="fw_preview_section">
                    <div class="fw_preview_viewport" id="fw_preview_viewport">
                        ${buildStaticChatReplicaHtml()}
                        ${buildStaticUiReplicaHtml()}
                    </div>

                    <div class="fw_preview_bar">
                        <div class="fw_preview_info">
                            <span class="fw_status_badge" id="fw_status_badge">使用中</span>
                            <span class="fw_preview_font_name" id="fw_preview_font_name">酒馆默认</span>
                            <span class="fw_preview_loading" id="fw_preview_loading"></span>
                        </div>
                        <div class="fw_preview_actions">
                            <button type="button" class="menu_button fw_btn_mode" id="fw_mode_cycle_btn" title="文内组件字体保护（点击切换：保护 / 自然 / 覆盖）"></button>
                            <button type="button" class="menu_button fw_btn_reset" id="fw_reset_slot_btn">还原默认</button>
                            <button type="button" class="menu_button fw_btn_apply" id="fw_apply_btn">
                                <i class="fa-solid fa-check"></i> 应用
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Section 3: Bottom Single-Column Font Specimen Selector -->
                <div class="fw_selector_section">
                    <div class="fw_toolbar">
                        <input type="text" class="text_pole fw_search_input" id="fw_search_input" placeholder="搜索字体名 / 作者 / ZeoSeven ID..." />
                        <button type="button" class="menu_button fw_tool_btn" id="fw_fav_filter_btn" title="仅看收藏">
                            <i class="fa-solid fa-star"></i>
                        </button>
                        <button type="button" class="menu_button fw_tool_btn" id="fw_toggle_adder_btn" title="添加自定义字体">
                            <i class="fa-solid fa-plus"></i> 添加
                        </button>
                    </div>

                    <div class="fw_adder fw_hidden" id="fw_adder_panel">
                        <div class="fw_adder_row" style="justify-content:space-between;">
                            <div class="fw_segmented" id="fw_adder_mode_group" style="grid-template-columns:1fr 1fr;width:230px;">
                                <button type="button" class="fw_seg_btn fw_active" data-adder="zeoseven">ZeoSeven / 链接</button>
                                <button type="button" class="fw_seg_btn" data-adder="local">本机系统字体</button>
                            </div>
                            <button type="button" class="menu_button fw_tool_btn" id="fw_adder_cancel_btn" style="height:26px;min-height:26px;">收起</button>
                        </div>

                        <div class="fw_adder_row" id="fw_adder_zs_row">
                            <input type="text" class="text_pole" id="fw_adder_url" style="flex:1" placeholder="粘贴 ZeoSeven ID（如 292）、详情页或 CSS 链接" />
                            <button type="button" class="menu_button fw_tool_btn" id="fw_adder_parse_btn" style="height:28px;min-height:28px;">解析</button>
                        </div>

                        <div class="fw_adder_grid">
                            <input type="text" class="text_pole" id="fw_adder_name" placeholder="显示名称（如：朱雀仿宋）" />
                            <input type="text" class="text_pole" id="fw_adder_family" placeholder="CSS font-family（解析后自动填入）" />
                        </div>

                        <div class="fw_adder_row">
                            <select class="text_pole" id="fw_adder_cat" style="width:auto;min-width:118px;">
                                <option value="serif">衬线 / 宋体</option>
                                <option value="sans">无衬线 / 黑体</option>
                                <option value="rounded">圆体</option>
                                <option value="kai">楷体 / 书法</option>
                                <option value="handwriting">手写 / 特色</option>
                                <option value="mono_pixel">等宽 / 像素</option>
                                <option value="local">系统本地</option>
                            </select>
                            <span class="fw_adder_hint" id="fw_adder_hint">支持 ZeoSeven ID 或 CSS 链接</span>
                            <button type="button" class="menu_button fw_tool_btn" id="fw_adder_save_btn" style="height:28px;min-height:28px;">加入</button>
                        </div>
                    </div>

                    <div class="fw_cat_strip" id="fw_cat_bar"></div>
                    <div class="fw_specimen_list" id="fw_specimen_list"></div>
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
                stepTrialFont(e.key === 'ArrowDown' ? 1 : -1);
            } else if (e.key === 'Enter') {
                e.preventDefault();
                commitTrialToGlobal();
            }
        });

        backdrop.querySelector('#fw_close_modal_btn')?.addEventListener('click', closeModal);

        // Switch between 聊天正文 and 酒馆界面 tabs
        backdrop.querySelector('#fw_target_tabs')?.addEventListener('click', (e) => {
            const tab = e.target.closest('.fw_target_tab');
            if (!tab) return;
            state.activeSlot = tab.dataset.slot === 'ui' ? 'ui' : 'chat';
            renderTopTabs();
            renderPreviewSceneVisibility();
            renderPreviewBar();
            renderSpecimenSelection();
            applyPreviewTrialFont();
        });

        // Cycle component protection mode in preview (chat tab only)
        backdrop.querySelector('#fw_mode_cycle_btn')?.addEventListener('click', () => {
            const idx = MODE_ORDER.indexOf(state.trialChatMode);
            state.trialChatMode = MODE_ORDER[(idx + 1) % MODE_ORDER.length];
            renderPreviewBar();
            applyPreviewTrialFont();
        });

        // Apply & Reset
        backdrop.querySelector('#fw_apply_btn')?.addEventListener('click', commitTrialToGlobal);
        backdrop.querySelector('#fw_reset_slot_btn')?.addEventListener('click', () => {
            setActiveSlotTrialId('');
            if (state.activeSlot === 'ui') state.settings.uiFontId = '';
            else state.settings.chatFontId = '';
            saveSettings();
            applyGlobalFonts();
            syncDrawerState();
            renderTopTabs();
            renderPreviewBar();
            renderSpecimenList();
            applyPreviewTrialFont();
        });

        // Search & Favorites filter
        backdrop.querySelector('#fw_search_input')?.addEventListener('input', (e) => {
            state.searchQuery = e.target.value.trim().toLowerCase();
            renderSpecimenList();
        });

        backdrop.querySelector('#fw_fav_filter_btn')?.addEventListener('click', () => {
            state.onlyFavorites = !state.onlyFavorites;
            backdrop.querySelector('#fw_fav_filter_btn')?.classList.toggle('fw_active', state.onlyFavorites);
            renderSpecimenList();
        });

        // Category strip (click + mouse wheel horizontal scroll)
        const catBar = backdrop.querySelector('#fw_cat_bar');
        catBar?.addEventListener('click', (e) => {
            const pill = e.target.closest('.fw_cat_pill');
            if (!pill) return;
            state.activeCategory = pill.dataset.cat;
            renderCategoryBar();
            renderSpecimenList();
            const activePill = catBar.querySelector(`.fw_cat_pill[data-cat="${CSS.escape(state.activeCategory)}"]`);
            activePill?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: 'smooth' });
        });
        catBar?.addEventListener('wheel', (e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                e.preventDefault();
                catBar.scrollLeft += e.deltaY;
            }
        }, { passive: false });

        // Single-column specimen list click -> start trial in preview (preserves preview scroll!)
        const listEl = backdrop.querySelector('#fw_specimen_list');
        listEl?.addEventListener('click', (e) => {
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
            const row = e.target.closest('.fw_row_item');
            if (!row) return;
            startTrialFont(row.dataset.fontId);
        });

        // Custom Font Adder inside font library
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

    function startTrialFont(fontId) {
        setActiveSlotTrialId(fontId);
        renderPreviewBar();
        renderSpecimenSelection();
        applyPreviewTrialFont();
    }

    function stepTrialFont(delta) {
        if (!state.filteredIds.length) return;
        const cur = getActiveSlotTrialId();
        const idx = state.filteredIds.indexOf(cur);
        const nextIdx = idx < 0
            ? (delta > 0 ? 0 : state.filteredIds.length - 1)
            : (idx + delta + state.filteredIds.length) % state.filteredIds.length;
        const nextId = state.filteredIds[nextIdx];
        startTrialFont(nextId);
        const row = document.querySelector(`#fw_specimen_list .fw_row_item[data-font-id="${CSS.escape(nextId)}"]`);
        row?.scrollIntoView({ block: 'nearest' });
    }

    function commitTrialToGlobal() {
        const trialId = getActiveSlotTrialId();
        const savedId = getActiveSlotSavedId();
        const modeChanged = state.activeSlot === 'chat' && state.trialChatMode !== state.settings.chatMode;
        if (trialId === savedId && !modeChanged) return;

        if (state.activeSlot === 'ui') {
            state.settings.uiFontId = trialId;
        } else {
            state.settings.chatFontId = trialId;
            state.settings.chatMode = state.trialChatMode;
        }
        state.settings.enabled = true;

        saveSettings();
        applyGlobalFonts();
        syncDrawerState();
        renderTopTabs();
        renderPreviewBar();
        renderSpecimenList();

        if (window.toastr) {
            const target = state.activeSlot === 'ui' ? '酒馆界面' : '聊天正文';
            const font = getFontById(trialId);
            window.toastr.success(`已将「${font ? font.name : '酒馆默认'}」应用到${target}`, '织布鸟字体');
        }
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
                ? '本机字体名（如 Microsoft YaHei / PingFang SC）'
                : 'CSS font-family（点解析自动填入）';
        }

        document.querySelectorAll('#fw_adder_mode_group .fw_seg_btn').forEach((btn) => {
            btn.classList.toggle('fw_active', btn.dataset.adder === state.adderMode);
        });

        setAdderHint(isLocal ? '填写本机已安装字体名即可，零网络加载' : '支持粘贴 ZeoSeven 数字 ID、详情页或 CSS 链接');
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

        setAdderHint('正在解析...');
        try {
            const family = await fetchFontFamilyFromCss(parsed.cssUrl);
            if (familyInput) familyInput.value = family;
            if (nameInput && !nameInput.value.trim()) nameInput.value = family;
            setAdderHint(`解析成功：${family}`, 'ok');
        } catch (err) {
            setAdderHint(`解析失败（${err.message}），可手动填写 font-family`, 'err');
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
            authors: [source === 'zeoseven' ? `ZeoSeven #${zeosevenId}` : source === 'local' ? '本机系统' : '外部链接'],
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

        setActiveSlotTrialId(newFont.id);
        renderTopTabs();
        renderPreviewBar();
        renderCategoryBar();
        renderSpecimenList();
        applyPreviewTrialFont();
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
        if (state.trialUiId === fontId) state.trialUiId = '';
        if (state.trialChatId === fontId) state.trialChatId = '';

        saveSettings();
        if (changedGlobal) applyGlobalFonts();
        syncDrawerState();
        renderModalAll();
        applyPreviewTrialFont();
    }

    function openModal(initialSlot = 'chat') {
        ensureModalDom();
        state.modalOpen = true;
        state.activeSlot = initialSlot === 'ui' ? 'ui' : 'chat';
        state.trialUiId = state.settings.uiFontId;
        state.trialChatId = state.settings.chatFontId;
        state.trialChatMode = state.settings.chatMode;

        const backdrop = document.getElementById(MODAL_BACKDROP_ID);
        backdrop?.classList.remove('fw_hidden');

        syncAdderVisibility();
        renderModalAll();
        ensureFontCssLoaded(getFontById('zs_161'));
        applyPreviewTrialFont();
    }

    function closeModal() {
        state.modalOpen = false;
        state.trialUiId = state.settings.uiFontId;
        state.trialChatId = state.settings.chatFontId;
        state.trialChatMode = state.settings.chatMode;
        const backdrop = document.getElementById(MODAL_BACKDROP_ID);
        backdrop?.classList.add('fw_hidden');
        const previewStyle = document.getElementById(PREVIEW_STYLE_ID);
        if (previewStyle) previewStyle.textContent = '';
    }

    function renderModalAll() {
        renderTopTabs();
        renderPreviewSceneVisibility();
        renderPreviewBar();
        renderCategoryBar();
        renderSpecimenList();
    }

    function renderTopTabs() {
        const chatFont = getFontById(state.settings.chatFontId);
        const uiFont = getFontById(state.settings.uiFontId);

        const chatCur = document.getElementById('fw_tab_chat_cur');
        const uiCur = document.getElementById('fw_tab_ui_cur');
        if (chatCur) chatCur.textContent = chatFont ? chatFont.name : '默认';
        if (uiCur) uiCur.textContent = uiFont ? uiFont.name : '默认';

        document.querySelectorAll('#fw_target_tabs .fw_target_tab').forEach((tab) => {
            tab.classList.toggle('fw_active', tab.dataset.slot === state.activeSlot);
        });
    }

    function renderPreviewSceneVisibility() {
        const chatScene = document.getElementById('fw_preview_chat_wrap');
        const uiScene = document.getElementById('fw_preview_ui_wrap');
        const isUi = state.activeSlot === 'ui';
        chatScene?.classList.toggle('fw_hidden', isUi);
        uiScene?.classList.toggle('fw_hidden', !isUi);
    }

    function renderPreviewBar() {
        const trialId = getActiveSlotTrialId();
        const savedId = getActiveSlotSavedId();
        const modeChanged = state.activeSlot === 'chat' && state.trialChatMode !== state.settings.chatMode;
        const isTrying = trialId !== savedId || modeChanged;
        const font = getFontById(trialId);

        const badgeEl = document.getElementById('fw_status_badge');
        const nameEl = document.getElementById('fw_preview_font_name');
        const modeBtn = document.getElementById('fw_mode_cycle_btn');
        const applyBtn = document.getElementById('fw_apply_btn');
        const resetBtn = document.getElementById('fw_reset_slot_btn');

        if (badgeEl) {
            badgeEl.textContent = isTrying ? '试用中' : '使用中';
            badgeEl.classList.toggle('fw_trying', isTrying);
        }
        if (nameEl) {
            nameEl.textContent = font ? font.name : '酒馆默认';
        }
        if (modeBtn) {
            const isChat = state.activeSlot === 'chat';
            modeBtn.style.display = isChat ? '' : 'none';
            if (isChat) {
                const cfg = CHAT_MODES[state.trialChatMode] || CHAT_MODES.strict;
                modeBtn.innerHTML = `<i class="fa-solid ${cfg.icon}"></i><span>${cfg.shortLabel}</span>`;
                modeBtn.title = `当前：${cfg.label}（点击切换：保护 / 自然 / 覆盖）`;
            }
        }
        if (applyBtn) {
            applyBtn.disabled = !isTrying;
        }
        if (resetBtn) {
            resetBtn.style.display = (savedId || trialId) ? '' : 'none';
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

    function renderSpecimenSelection() {
        const trialId = getActiveSlotTrialId();
        const savedId = getActiveSlotSavedId();
        document.querySelectorAll('#fw_specimen_list .fw_row_item').forEach((row) => {
            row.classList.toggle('fw_selected', row.dataset.fontId === trialId);
            const badge = row.querySelector('.fw_badge_active');
            if (badge) badge.style.display = row.dataset.fontId === savedId ? '' : 'none';
        });
    }

    function renderSpecimenList() {
        const listEl = document.getElementById('fw_specimen_list');
        if (!listEl) return;

        if (state.svgObserver) {
            state.svgObserver.disconnect();
        }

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

        list.sort((a, b) => (favSet.has(b.id) ? 1 : 0) - (favSet.has(a.id) ? 1 : 0));
        state.filteredIds = list.map((f) => f.id);

        if (!list.length) {
            listEl.innerHTML = '<div class="fw_empty">没有匹配的字体，可切换分类或点「+ 添加」扩充字体库。</div>';
            return;
        }

        const trialId = getActiveSlotTrialId();
        const savedId = getActiveSlotSavedId();

        listEl.innerHTML = list.map((font) => {
            const isSelected = font.id === trialId;
            const isActive = font.id === savedId;
            const isFav = favSet.has(font.id);
            const hasStaticSvg = !font.isCustom && font.source === 'zeoseven';
            const authorText = Array.isArray(font.authors) && font.authors.length ? font.authors[0] : '';

            let specimenHtml = '';
            if (hasStaticSvg) {
                const svgUrl = `${SPECIMEN_BASE_URL}${encodeURIComponent(font.id)}.svg`;
                specimenHtml = `<div class="fw_specimen_svg fw_svg_pending" data-svg-url="${escapeHtml(svgUrl)}" aria-label="${escapeHtml(SPECIMEN_TEXT)}"></div>`;
            } else if (font.source === 'local') {
                const stack = sanitizeFontFamily(font);
                specimenHtml = `<div class="fw_specimen_text" style="font-family:${escapeHtml(stack)}">${escapeHtml(SPECIMEN_TEXT)}</div>`;
            } else {
                specimenHtml = `<div class="fw_specimen_text">${escapeHtml(SPECIMEN_TEXT)}</div>`;
            }

            return `
                <div class="fw_row_item ${isSelected ? 'fw_selected' : ''}" data-font-id="${escapeHtml(font.id)}">
                    <div class="fw_row_main">
                        ${specimenHtml}
                        <div class="fw_row_sub">
                            <span class="fw_row_name">${escapeHtml(font.name)}</span>
                            <span>· ${escapeHtml(CATEGORY_LABELS[font.category] || '字体')}</span>
                            ${authorText ? `<span>· ${escapeHtml(authorText)}</span>` : ''}
                            <span class="fw_row_badge fw_badge_active" style="${isActive ? '' : 'display:none'}">使用中</span>
                        </div>
                    </div>
                    <div class="fw_row_right">
                        ${font.isCustom ? `<button type="button" class="fw_del_btn" data-del-id="${escapeHtml(font.id)}" title="删除自定义字体"><i class="fa-solid fa-trash-can"></i></button>` : ''}
                        <button type="button" class="fw_star_btn ${isFav ? 'fw_fav' : ''}" data-fav-id="${escapeHtml(font.id)}" title="${isFav ? '取消收藏' : '收藏'}">
                            <i class="fa-solid fa-star"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');

        const observer = ensureSvgObserver();
        listEl.querySelectorAll('.fw_specimen_svg[data-svg-url]').forEach((el) => observer.observe(el));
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
