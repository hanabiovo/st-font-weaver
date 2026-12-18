(() => {
    'use strict';

    const EXT_KEY = 'st_font_weaver';
    const STORAGE_BACKUP_KEY = 'st_font_weaver_backup_v1';
    const MAIN_STYLE_ID = 'fw_injected_style';
    const PREVIEW_STYLE_ID = 'fw_preview_stage_style';
    const DRAWER_ROOT_ID = 'fw_settings_root';
    const MODAL_BACKDROP_ID = 'fw_modal_backdrop';

    const CATEGORIES = [
        { key: 'all', label: '全部' },
        { key: 'serif', label: '衬线 / 宋体' },
        { key: 'sans', label: '无衬线 / 黑体' },
        { key: 'script', label: '楷体 / 手写' },
        { key: 'display', label: '风格 / 特色' },
        { key: 'mono', label: '等宽 / 代码' },
        { key: 'local', label: '系统本地' },
        { key: 'custom', label: '我的自定义' },
    ];

    const CHAT_MODES = {
        strict: {
            label: '严格保护',
            hint: '仅替换正文段落（p / 引用 / 列表 / 标题），零权重 :where()，彻底绕开状态栏、内嵌 div 卡片、代码块和图标。',
        },
        gentle: {
            label: '温和继承',
            hint: '零权重作用于 .mes_text：无独立字体的纯文本与简单容器会继承正文字体，自带 font-family 的状态栏与组件仍受保护。',
        },
        force: {
            label: '硬覆盖',
            hint: '使用 !important 强制统一正文内绝大多数文本（含自带字体的状态栏），但依然保护 FontAwesome 图标与代码块。',
        },
    };

    /**
     * Built-in verified ZeoSeven FontsAPI + local system font library.
     * Every ZeoSeven entry has been verified against fontsapi.zeoseven.com/<id>/main/result.css.
     */
    const BUILTIN_FONTS = [
        // 衬线 / 宋体
        {
            id: 'zs_285',
            name: '思源宋体',
            enName: 'Noto Serif CJK',
            family: 'Noto Serif CJK',
            fallback: 'serif',
            category: 'serif',
            source: 'zeoseven',
            zeosevenId: '285',
            cssUrl: 'https://fontsapi.zeoseven.com/285/main/result.css',
            recommend: '正文',
            desc: '字形端庄均衡，长篇小说与现代/古典叙事皆宜。',
        },
        {
            id: 'zs_309',
            name: '京华老宋体',
            enName: 'KingHwaOldSong',
            family: 'KingHwaOldSong',
            fallback: 'serif',
            category: 'serif',
            source: 'zeoseven',
            zeosevenId: '309',
            cssUrl: 'https://fontsapi.zeoseven.com/309/main/result.css',
            recommend: '正文',
            desc: '复古民国铅印质感，氛围感极强。',
        },
        {
            id: 'zs_256',
            name: '汇文明朝体',
            enName: 'Huiwen-mincho',
            family: 'Huiwen-mincho',
            fallback: 'serif',
            category: 'serif',
            source: 'zeoseven',
            zeosevenId: '256',
            cssUrl: 'https://fontsapi.zeoseven.com/256/main/result.css',
            recommend: '正文',
            desc: '纸质古籍明朝体韵味，适合悬疑、历史与文学向。',
        },
        // 无衬线 / 黑体
        {
            id: 'zs_69',
            name: '思源黑体',
            enName: 'Noto Sans CJK',
            family: 'Noto Sans CJK',
            fallback: 'sans-serif',
            category: 'sans',
            source: 'zeoseven',
            zeosevenId: '69',
            cssUrl: 'https://fontsapi.zeoseven.com/69/main/result.css',
            recommend: 'UI / 通用',
            desc: '经典现代无衬线体，字重稳健，非常适合酒馆 UI。',
        },
        {
            id: 'zs_19',
            name: '霞鹜新晰黑',
            enName: 'LXGW Neo XiHei',
            family: 'LXGW Neo XiHei',
            fallback: 'sans-serif',
            category: 'sans',
            source: 'zeoseven',
            zeosevenId: '19',
            cssUrl: 'https://fontsapi.zeoseven.com/19/main/result.css',
            recommend: 'UI / 正文',
            desc: '清秀锐利、屏幕阅读友好，UI 与正文表现都很干净。',
        },
        // 楷体 / 手写
        {
            id: 'zs_292',
            name: '霞鹜文楷',
            enName: 'LXGW WenKai',
            family: 'LXGW WenKai',
            fallback: 'serif',
            category: 'script',
            source: 'zeoseven',
            zeosevenId: '292',
            cssUrl: 'https://fontsapi.zeoseven.com/292/main/result.css',
            recommend: '正文',
            desc: '温润耐看的教科书体楷书，中文长文阅读人气之选。',
        },
        {
            id: 'zs_36',
            name: '全字库正楷体',
            enName: 'TW-Kai',
            family: 'TW-Kai',
            fallback: 'serif',
            category: 'script',
            source: 'zeoseven',
            zeosevenId: '36',
            cssUrl: 'https://fontsapi.zeoseven.com/36/main/result.css',
            recommend: '正文',
            desc: '笔锋清雅的标准正楷，适合书信、古风与散文。',
        },
        {
            id: 'zs_128',
            name: 'Hachi Maru Pop',
            enName: 'Hachi Maru Pop',
            family: 'Hachi Maru Pop',
            fallback: 'sans-serif',
            category: 'script',
            source: 'zeoseven',
            zeosevenId: '128',
            cssUrl: 'https://fontsapi.zeoseven.com/128/main/result.css',
            recommend: '正文',
            desc: '轻松可爱的日系手写圆体，适合日常轻松向对话。',
        },
        // 风格 / 特色
        {
            id: 'zs_92',
            name: '得意黑',
            enName: 'Smiley Sans Oblique',
            family: 'Smiley Sans Oblique',
            fallback: 'sans-serif',
            category: 'display',
            source: 'zeoseven',
            zeosevenId: '92',
            cssUrl: 'https://fontsapi.zeoseven.com/92/main/result.css',
            recommend: '特色',
            desc: '现代人文窄斜体，利落有张力，适合都市与科幻题材。',
        },
        {
            id: 'zs_108',
            name: '目哉像素体',
            enName: 'MuzaiPixel',
            family: 'MuzaiPixel',
            fallback: 'monospace',
            category: 'display',
            source: 'zeoseven',
            zeosevenId: '108',
            cssUrl: 'https://fontsapi.zeoseven.com/108/main/result.css',
            recommend: '特色',
            desc: '复古像素点阵风格，适合 RPG 与跑团氛围。',
        },
        // 等宽 / 代码
        {
            id: 'zs_159',
            name: '更纱黑体 Mono',
            enName: 'Sarasa Mono SC',
            family: 'Sarasa Mono SC',
            fallback: 'monospace',
            category: 'mono',
            source: 'zeoseven',
            zeosevenId: '159',
            cssUrl: 'https://fontsapi.zeoseven.com/159/main/result.css',
            recommend: '等宽',
            desc: '中英 2:1 严格对齐的等宽黑体，终端与表格排版极佳。',
        },
        {
            id: 'zs_442',
            name: 'Maple Mono NF CN',
            enName: 'Maple Mono NF CN',
            family: 'Maple Mono NF CN',
            fallback: 'monospace',
            category: 'mono',
            source: 'zeoseven',
            zeosevenId: '442',
            cssUrl: 'https://fontsapi.zeoseven.com/442/main/result.css',
            recommend: '等宽',
            desc: '圆润柔和的中文等宽字体，兼顾代码感与阅读舒适度。',
        },
        // 系统本地（零网络延迟）
        {
            id: 'local_sans',
            name: '系统默认黑体',
            enName: 'PingFang / Microsoft YaHei',
            family: '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif',
            isRawStack: true,
            fallback: 'sans-serif',
            category: 'local',
            source: 'local',
            cssUrl: '',
            recommend: 'UI / 零延迟',
            desc: '直接调用本机苹方或微软雅黑，无需网络加载。',
        },
        {
            id: 'local_serif',
            name: '系统默认宋体',
            enName: 'Songti SC / SimSun',
            family: '"Songti SC", "STSong", "SimSun", serif',
            isRawStack: true,
            fallback: 'serif',
            category: 'local',
            source: 'local',
            cssUrl: '',
            recommend: '正文 / 零延迟',
            desc: '直接调用本机宋体，零网络开销。',
        },
        {
            id: 'local_kaiti',
            name: '系统默认楷体',
            enName: 'Kaiti SC / KaiTi',
            family: '"Kaiti SC", "STKaiti", "KaiTi", serif',
            isRawStack: true,
            fallback: 'serif',
            category: 'local',
            source: 'local',
            cssUrl: '',
            recommend: '正文 / 零延迟',
            desc: '直接调用本机楷体，适合轻度书卷感阅读。',
        },
    ];

    const DEFAULT_SETTINGS = {
        version: 1,
        enabled: true,
        uiFontId: '',
        chatFontId: '',
        chatMode: 'strict', // 'strict' | 'gentle' | 'force'
        customFonts: [],
    };

    const state = {
        settings: cloneDefaults(),
        modalOpen: false,
        activeSlot: 'chat', // 'chat' | 'ui'
        activeCategory: 'all',
        searchQuery: '',
        previewUiId: '',
        previewChatId: '',
        previewChatMode: 'strict',
        adderOpen: false,
        adderMode: 'zeoseven', // 'zeoseven' | 'local'
        loadedCssUrls: new Set(),
    };

    function cloneDefaults() {
        return {
            version: DEFAULT_SETTINGS.version,
            enabled: DEFAULT_SETTINGS.enabled,
            uiFontId: DEFAULT_SETTINGS.uiFontId,
            chatFontId: DEFAULT_SETTINGS.chatFontId,
            chatMode: DEFAULT_SETTINGS.chatMode,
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
    // Font Stylesheet Loader & Single <style> Injection Engine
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
            link.onerror = () => {
                resolve(false);
            };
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
        // Default: 'strict' (zero-specificity prose-only targeting)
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
            statusEl.textContent = (uiFont?.cssUrl || chatFont?.cssUrl) ? '加载字体预览中...' : '预览就绪';
        }

        const results = await Promise.all([
            ensureFontCssLoaded(uiFont),
            ensureFontCssLoaded(chatFont),
        ]);

        const uiStack = sanitizeFontFamily(uiFont);
        const chatStack = sanitizeFontFamily(chatFont);
        const chunks = [];

        if (uiStack) {
            chunks.push(`#fw_modal .fw_preview_stage .fw_mock_ui_bar,
#fw_modal .fw_preview_stage .fw_mock_ui_bar button,
#fw_modal .fw_preview_stage .fw_mock_mes_name {
    font-family: ${uiStack};
}`);
        }

        if (chatStack) {
            chunks.push(buildChatRules('#fw_modal .fw_mock_mes_text', chatStack, state.previewChatMode));
        }

        styleEl.textContent = chunks.join('\n');

        if (statusEl) {
            const anyFailed = results.some((ok) => !ok);
            statusEl.textContent = anyFailed ? '部分在线字体加载失败（请检查网络）' : '模板预览已更新';
        }
    }

    // =========================================================================
    // ZeoSeven URL / ID Parser
    // =========================================================================

    function normalizeZeoSevenInput(rawInput) {
        const input = String(rawInput ?? '').trim();
        if (!input) return null;

        // Pure numeric ID: "292"
        if (/^\d+$/.test(input)) {
            return {
                zeosevenId: input,
                cssUrl: `https://fontsapi.zeoseven.com/${input}/main/result.css`,
                source: 'zeoseven',
            };
        }

        // ZeoSeven item page: https://fonts.zeoseven.com/items/292/
        const itemMatch = input.match(/zeoseven\.com\/items\/(\d+)/i);
        if (itemMatch) {
            return {
                zeosevenId: itemMatch[1],
                cssUrl: `https://fontsapi.zeoseven.com/${itemMatch[1]}/main/result.css`,
                source: 'zeoseven',
            };
        }

        // Direct ZeoSeven FontsAPI URL
        const apiMatch = input.match(/fontsapi\.zeoseven\.com\/([^/\s]+)\//i);
        if (apiMatch && /^https?:\/\//i.test(input)) {
            return {
                zeosevenId: apiMatch[1],
                cssUrl: input,
                source: 'zeoseven',
            };
        }

        // Generic external CSS URL (e.g., Google Fonts)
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
        if (!resp.ok) {
            throw new Error(`HTTP ${resp.status}`);
        }
        const cssText = await resp.text();
        const match = cssText.match(/font-family\s*:\s*["']([^"']+)["']/i);
        if (!match || !match[1]) {
            throw new Error('CSS 中未解析到 font-family 声明');
        }
        return match[1].trim();
    }

    // =========================================================================
    // Extensions Settings Drawer UI
    // =========================================================================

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
                        <div class="fw_row">
                            <label class="fw_toggle_label">
                                <input type="checkbox" id="fw_enabled_toggle" />
                                <span>启用自定义字体</span>
                            </label>
                            <div class="fw_mode_group" id="fw_drawer_mode_group" title="正文内状态栏与组件渲染保护策略">
                                <button type="button" class="fw_mode_btn" data-mode="strict">严格保护</button>
                                <button type="button" class="fw_mode_btn" data-mode="gentle">温和继承</button>
                                <button type="button" class="fw_mode_btn" data-mode="force">硬覆盖</button>
                            </div>
                        </div>
                        <div class="fw_slot_summary">
                            <div class="fw_slot_chip" id="fw_chip_chat" title="点击打开字体工坊配置聊天正文">
                                <span class="fw_slot_chip_title"><span>聊天正文</span><i class="fa-solid fa-pen-nib"></i></span>
                                <span class="fw_slot_chip_val" id="fw_chip_chat_val">酒馆默认</span>
                            </div>
                            <div class="fw_slot_chip" id="fw_chip_ui" title="点击打开字体工坊配置酒馆原生 UI">
                                <span class="fw_slot_chip_title"><span>酒馆 UI</span><i class="fa-solid fa-window-maximize"></i></span>
                                <span class="fw_slot_chip_val" id="fw_chip_ui_val">酒馆默认</span>
                            </div>
                        </div>
                        <div class="fw_action_row">
                            <button type="button" class="fw_btn_primary" id="fw_open_modal_btn">
                                <i class="fa-solid fa-swatchbook"></i> 打开字体工坊（分类与预览）
                            </button>
                            <button type="button" class="fw_btn_ghost" id="fw_reset_all_btn" title="清空所有字体覆盖，立即恢复酒馆原样">
                                <i class="fa-solid fa-rotate-left"></i> 还原
                            </button>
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
            syncDrawerState();
        });

        root.querySelector('#fw_drawer_mode_group')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.fw_mode_btn');
            if (!btn) return;
            const mode = btn.dataset.mode;
            if (!CHAT_MODES[mode]) return;
            state.settings.chatMode = mode;
            state.previewChatMode = mode;
            saveSettings();
            applyGlobalFonts();
            syncDrawerState();
        });

        root.querySelector('#fw_chip_chat')?.addEventListener('click', () => openModal('chat'));
        root.querySelector('#fw_chip_ui')?.addEventListener('click', () => openModal('ui'));
        root.querySelector('#fw_open_modal_btn')?.addEventListener('click', () => openModal('chat'));

        root.querySelector('#fw_reset_all_btn')?.addEventListener('click', () => {
            state.settings.uiFontId = '';
            state.settings.chatFontId = '';
            state.settings.chatMode = 'strict';
            saveSettings();
            applyGlobalFonts();
            syncDrawerState();
            if (window.toastr) {
                window.toastr.info('已还原为酒馆默认字体', 'Font Weaver');
            }
        });
    }

    function syncDrawerState() {
        const root = document.getElementById(DRAWER_ROOT_ID);
        if (!root) return;

        const enabledToggle = root.querySelector('#fw_enabled_toggle');
        if (enabledToggle) enabledToggle.checked = state.settings.enabled;

        const chatFont = getFontById(state.settings.chatFontId);
        const uiFont = getFontById(state.settings.uiFontId);

        const chatVal = root.querySelector('#fw_chip_chat_val');
        const uiVal = root.querySelector('#fw_chip_ui_val');
        if (chatVal) chatVal.textContent = chatFont ? chatFont.name : '酒馆默认';
        if (uiVal) uiVal.textContent = uiFont ? uiFont.name : '酒馆默认';

        root.querySelectorAll('#fw_drawer_mode_group .fw_mode_btn').forEach((btn) => {
            btn.classList.toggle('fw_active', btn.dataset.mode === state.settings.chatMode);
        });
    }

    // =========================================================================
    // Font Workshop Modal (Template Preview + Categorized Library + Adder)
    // =========================================================================

    function ensureModalDom() {
        let backdrop = document.getElementById(MODAL_BACKDROP_ID);
        if (backdrop) return backdrop;

        backdrop = document.createElement('div');
        backdrop.id = MODAL_BACKDROP_ID;
        backdrop.className = 'fw_hidden';
        backdrop.innerHTML = `
            <div id="fw_modal" role="dialog" aria-modal="true" aria-label="织布鸟字体工坊">
                <div class="fw_modal_header">
                    <div class="fw_modal_title">
                        <i class="fa-solid fa-feather-pointed"></i>
                        <span>织布鸟字体工坊</span>
                        <span class="fw_modal_title_sub">先在模板预览，满意再应用</span>
                    </div>
                    <div class="fw_slot_tabs" id="fw_slot_tabs">
                        <button type="button" class="fw_slot_tab" data-slot="chat">
                            <i class="fa-solid fa-pen-nib"></i> 聊天正文
                        </button>
                        <button type="button" class="fw_slot_tab" data-slot="ui">
                            <i class="fa-solid fa-window-maximize"></i> 酒馆原生 UI
                        </button>
                    </div>
                    <button type="button" class="fw_close_btn" id="fw_close_modal_btn" title="关闭 (ESC)">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>

                <div class="fw_modal_body">
                    <!-- Left: Template Preview Stage -->
                    <div class="fw_preview_col">
                        <div class="fw_section_head">
                            <span>预存模板预览框</span>
                            <span class="fw_preview_status" id="fw_preview_status">预览就绪</span>
                        </div>

                        <div class="fw_preview_stage">
                            <div class="fw_mock_ui_bar">
                                <span class="fw_mock_ui_left">
                                    <i class="fa-solid fa-wand-magic-sparkles"></i>
                                    <span>酒馆原生 UI 栏 · 角色设置</span>
                                </span>
                                <button type="button" class="fw_mock_ui_btn">保存预设</button>
                            </div>
                            <div class="fw_mock_mes">
                                <div class="fw_mock_mes_name">Weaver · 预览示例</div>
                                <div class="fw_mock_mes_text">
                                    <p>窗外细雨未停，檐下铜铃轻轻晃了一声。“你确定要把这段字体织进旧纸里吗？”她抬眼看来，语气里带着几分笃定。</p>
                                    <blockquote>The quick brown fox jumps over 0123456789 — 落霞与孤鹜齐飞，秋水共长天一色。</blockquote>
                                    <div class="fw_mock_statusbar">
                                        <div class="fw_mock_statusbar_title"><i class="fa-solid fa-shield-halved"></i> 状态栏组件（自带独立字体）</div>
                                        <div>地点：老钟楼 · 心情：平静 · HP 96/100</div>
                                    </div>
                                    <div class="fw_mock_plain_card">
                                        无字体声明的普通 div 组件（严格保护下保持原样，温和继承下跟随正文）
                                    </div>
                                    <p>等宽代码保护：<code class="fw_mock_code">const safe = true;</code> 与图标 <i class="fa-solid fa-star"></i> 始终不受干扰。</p>
                                </div>
                            </div>
                        </div>

                        <div class="fw_protection_box">
                            <div class="fw_section_head">
                                <span>正文内组件保护策略</span>
                                <div class="fw_mode_group" id="fw_modal_mode_group">
                                    <button type="button" class="fw_mode_btn" data-mode="strict">严格保护</button>
                                    <button type="button" class="fw_mode_btn" data-mode="gentle">温和继承</button>
                                    <button type="button" class="fw_mode_btn" data-mode="force">硬覆盖</button>
                                </div>
                            </div>
                            <div class="fw_mode_hint" id="fw_modal_mode_hint"></div>
                        </div>

                        <div class="fw_preview_footer">
                            <div class="fw_preview_selected_meta">
                                <span class="fw_preview_selected_name" id="fw_preview_meta_name">未选择（酒馆默认）</span>
                                <span class="fw_preview_selected_sub" id="fw_preview_meta_sub">点击右侧任意字体即可在上方模板试看效果</span>
                            </div>
                            <div class="fw_apply_bar">
                                <button type="button" class="fw_btn_primary" id="fw_apply_slot_btn">
                                    <i class="fa-solid fa-check"></i> 应用到当前插槽
                                </button>
                                <button type="button" class="fw_btn_ghost" id="fw_clear_slot_btn" title="将该插槽恢复为酒馆默认字体">
                                    恢复默认
                                </button>
                            </div>
                        </div>
                    </div>

                    <!-- Right: Categorized Font Library & Custom Adder -->
                    <div class="fw_library_col">
                        <div class="fw_toolbar">
                            <input type="text" class="fw_search_input" id="fw_search_input" placeholder="搜索字体名 / 英文名 / 风格..." />
                            <button type="button" class="fw_btn_ghost" id="fw_toggle_adder_btn">
                                <i class="fa-solid fa-plus"></i> 添加字体
                            </button>
                        </div>

                        <div class="fw_adder_panel fw_hidden" id="fw_adder_panel">
                            <div class="fw_row">
                                <div class="fw_mode_group" id="fw_adder_mode_group">
                                    <button type="button" class="fw_mode_btn fw_active" data-adder="zeoseven">ZeoSeven 链接 / ID</button>
                                    <button type="button" class="fw_mode_btn" data-adder="local">本地系统字体</button>
                                </div>
                                <button type="button" class="fw_btn_ghost" id="fw_adder_cancel_btn">收起</button>
                            </div>

                            <div id="fw_adder_zs_row" class="fw_row">
                                <input type="text" class="fw_input" id="fw_adder_url" style="flex:1" placeholder="粘贴 ZeoSeven 字体 ID（如 292）、页面链接或 CSS 链接" />
                                <button type="button" class="fw_btn_ghost" id="fw_adder_parse_btn">
                                    <i class="fa-solid fa-magnifying-glass"></i> 自动解析
                                </button>
                            </div>

                            <div class="fw_adder_grid">
                                <input type="text" class="fw_input" id="fw_adder_name" placeholder="显示名称（如：朱雀仿宋）" />
                                <input type="text" class="fw_input" id="fw_adder_family" placeholder="CSS font-family（解析后自动填入）" />
                            </div>

                            <div class="fw_row">
                                <select class="fw_input" id="fw_adder_cat" style="width:auto;min-width:130px;">
                                    <option value="serif">分类：衬线 / 宋体</option>
                                    <option value="sans">分类：无衬线 / 黑体</option>
                                    <option value="script">分类：楷体 / 手写</option>
                                    <option value="display">分类：风格 / 特色</option>
                                    <option value="mono">分类：等宽 / 代码</option>
                                    <option value="local">分类：系统本地</option>
                                </select>
                                <span class="fw_adder_hint" id="fw_adder_hint" style="flex:1">支持直接填数字 ID 或 ZeoSeven 链接</span>
                                <button type="button" class="fw_btn_primary" id="fw_adder_save_btn" style="flex:0 0 auto;">
                                    加入字体库
                                </button>
                            </div>
                        </div>

                        <div class="fw_cat_bar" id="fw_cat_bar"></div>
                        <div class="fw_card_grid" id="fw_card_grid"></div>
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
            if (e.key === 'Escape' && state.modalOpen) {
                closeModal();
            }
        });

        backdrop.querySelector('#fw_close_modal_btn')?.addEventListener('click', closeModal);

        // Slot switch (chat vs ui)
        backdrop.querySelector('#fw_slot_tabs')?.addEventListener('click', (e) => {
            const tab = e.target.closest('.fw_slot_tab');
            if (!tab) return;
            state.activeSlot = tab.dataset.slot === 'ui' ? 'ui' : 'chat';
            renderModalState();
        });

        // Protection mode switch inside modal (updates preview immediately)
        backdrop.querySelector('#fw_modal_mode_group')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.fw_mode_btn');
            if (!btn) return;
            const mode = btn.dataset.mode;
            if (!CHAT_MODES[mode]) return;
            state.previewChatMode = mode;
            renderModalMode();
            applyPreviewStageFonts();
        });

        // Apply previewed font + protection mode to global settings
        backdrop.querySelector('#fw_apply_slot_btn')?.addEventListener('click', () => {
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
            renderModalCards();
            if (window.toastr) {
                const targetName = state.activeSlot === 'ui' ? '酒馆 UI' : '聊天正文';
                const font = getFontById(state.activeSlot === 'ui' ? state.settings.uiFontId : state.settings.chatFontId);
                window.toastr.success(`已将「${font ? font.name : '酒馆默认'}」应用到${targetName}`, 'Font Weaver');
            }
        });

        // Clear current slot back to ST default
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

        // Search
        backdrop.querySelector('#fw_search_input')?.addEventListener('input', (e) => {
            state.searchQuery = e.target.value.trim().toLowerCase();
            renderModalCards();
        });

        // Category pills
        backdrop.querySelector('#fw_cat_bar')?.addEventListener('click', (e) => {
            const pill = e.target.closest('.fw_cat_pill');
            if (!pill) return;
            state.activeCategory = pill.dataset.cat;
            renderCategoryBar();
            renderModalCards();
        });

        // Font card click (preview in template box; double-click to apply directly)
        const cardGrid = backdrop.querySelector('#fw_card_grid');
        cardGrid?.addEventListener('click', (e) => {
            const delBtn = e.target.closest('.fw_del_btn');
            if (delBtn) {
                e.stopPropagation();
                deleteCustomFont(delBtn.dataset.delId);
                return;
            }
            const card = e.target.closest('.fw_font_card');
            if (!card) return;
            const fontId = card.dataset.fontId;
            if (state.activeSlot === 'ui') {
                state.previewUiId = fontId;
            } else {
                state.previewChatId = fontId;
            }
            renderModalMeta();
            renderModalCards();
            applyPreviewStageFonts();
        });

        cardGrid?.addEventListener('dblclick', (e) => {
            const card = e.target.closest('.fw_font_card');
            if (!card) return;
            const fontId = card.dataset.fontId;
            if (state.activeSlot === 'ui') {
                state.previewUiId = fontId;
                state.settings.uiFontId = fontId;
            } else {
                state.previewChatId = fontId;
                state.settings.chatFontId = fontId;
            }
            state.settings.chatMode = state.previewChatMode;
            state.settings.enabled = true;
            saveSettings();
            applyGlobalFonts();
            syncDrawerState();
            renderModalState();
            applyPreviewStageFonts();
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
            const btn = e.target.closest('.fw_mode_btn');
            if (!btn) return;
            state.adderMode = btn.dataset.adder === 'local' ? 'local' : 'zeoseven';
            syncAdderVisibility();
        });

        backdrop.querySelector('#fw_adder_parse_btn')?.addEventListener('click', handleParseZeoSeven);
        backdrop.querySelector('#fw_adder_save_btn')?.addEventListener('click', handleSaveCustomFont);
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
                ? '本地字体名（如：LXGW WenKai Screen 或 Microsoft YaHei）'
                : 'CSS font-family（点自动解析可自动提取）';
        }

        document.querySelectorAll('#fw_adder_mode_group .fw_mode_btn').forEach((btn) => {
            btn.classList.toggle('fw_active', btn.dataset.adder === state.adderMode);
        });

        setAdderHint(isLocal ? '填写本机已安装字体的准确名称即可，零网络延迟' : '支持粘贴 ZeoSeven 数字 ID、字体页链接或 result.css 链接');
    }

    async function handleParseZeoSeven() {
        const urlInput = document.getElementById('fw_adder_url');
        const nameInput = document.getElementById('fw_adder_name');
        const familyInput = document.getElementById('fw_adder_family');
        const parsed = normalizeZeoSevenInput(urlInput?.value);

        if (!parsed) {
            setAdderHint('请输入有效的 ZeoSeven ID（如 292）或 https:// 开头的 CSS 链接', 'err');
            return;
        }

        setAdderHint('正在请求 CSS 并解析 font-family...');
        try {
            const family = await fetchFontFamilyFromCss(parsed.cssUrl);
            if (familyInput) familyInput.value = family;
            if (nameInput && !nameInput.value.trim()) nameInput.value = family;
            setAdderHint(`解析成功：font-family = "${family}"`, 'ok');
        } catch (err) {
            setAdderHint(`自动解析失败（${err.message}），可手动填入 font-family 后保存`, 'err');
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
            setAdderHint('请先填写或解析出 CSS font-family 名称', 'err');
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

        const fallbackMap = {
            serif: 'serif',
            script: 'serif',
            mono: 'monospace',
        };

        const newFont = {
            id: `custom_${Date.now().toString(36)}`,
            name: displayName || family,
            enName: family,
            family,
            fallback: fallbackMap[category] || 'sans-serif',
            category,
            source,
            zeosevenId,
            cssUrl,
            recommend: '自定义',
            desc: source === 'zeoseven'
                ? `ZeoSeven 自定义字体 (ID: ${zeosevenId || 'URL'})`
                : source === 'local'
                    ? '本地系统自定义字体'
                    : '外部 CSS 自定义字体',
            isCustom: true,
        };

        state.settings.customFonts.push(newFont);
        saveSettings();

        // Clear form & immediately preview the newly added font
        if (urlInput) urlInput.value = '';
        if (nameInput) nameInput.value = '';
        if (familyInput) familyInput.value = '';
        state.adderOpen = false;
        syncAdderVisibility();

        if (state.activeSlot === 'ui') {
            state.previewUiId = newFont.id;
        } else {
            state.previewChatId = newFont.id;
        }

        renderModalState();
        applyPreviewStageFonts();

        if (window.toastr) {
            window.toastr.success(`已将「${newFont.name}」加入字体库并载入预览`, 'Font Weaver');
        }
    }

    function deleteCustomFont(fontId) {
        if (!fontId) return;
        state.settings.customFonts = state.settings.customFonts.filter((f) => f.id !== fontId);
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
        document.querySelectorAll('#fw_slot_tabs .fw_slot_tab').forEach((tab) => {
            tab.classList.toggle('fw_active', tab.dataset.slot === state.activeSlot);
        });
        renderModalMode();
        renderModalMeta();
        renderCategoryBar();
        renderModalCards();
    }

    function renderModalMode() {
        document.querySelectorAll('#fw_modal_mode_group .fw_mode_btn').forEach((btn) => {
            btn.classList.toggle('fw_active', btn.dataset.mode === state.previewChatMode);
        });
        const hintEl = document.getElementById('fw_modal_mode_hint');
        if (hintEl) {
            hintEl.textContent = CHAT_MODES[state.previewChatMode]?.hint || '';
        }
    }

    function renderModalMeta() {
        const previewId = state.activeSlot === 'ui' ? state.previewUiId : state.previewChatId;
        const font = getFontById(previewId);
        const nameEl = document.getElementById('fw_preview_meta_name');
        const subEl = document.getElementById('fw_preview_meta_sub');
        const applyBtn = document.getElementById('fw_apply_slot_btn');

        const slotLabel = state.activeSlot === 'ui' ? '酒馆 UI' : '聊天正文';
        if (applyBtn) {
            applyBtn.innerHTML = `<i class="fa-solid fa-check"></i> 应用到${slotLabel}`;
        }

        if (!font) {
            if (nameEl) nameEl.textContent = `${slotLabel}：酒馆默认字体`;
            if (subEl) subEl.textContent = '点击右侧任意字体即可在上方模板试看效果，双击卡片可直接应用';
            return;
        }

        if (nameEl) nameEl.textContent = `${slotLabel}预览：${font.name}`;
        if (subEl) {
            const srcLabel = font.source === 'zeoseven'
                ? `ZeoSeven #${font.zeosevenId || 'CSS'}`
                : font.source === 'local'
                    ? '本机系统字体'
                    : '外部 CSS';
            subEl.textContent = `${font.family} · ${srcLabel}`;
        }
    }

    function renderCategoryBar() {
        const bar = document.getElementById('fw_cat_bar');
        if (!bar) return;
        bar.innerHTML = CATEGORIES.map((cat) => `
            <button type="button" class="fw_cat_pill ${state.activeCategory === cat.key ? 'fw_active' : ''}" data-cat="${cat.key}">
                ${escapeHtml(cat.label)}
            </button>
        `).join('');
    }

    function renderModalCards() {
        const grid = document.getElementById('fw_card_grid');
        if (!grid) return;

        const q = state.searchQuery;
        const list = getAllFonts().filter((font) => {
            if (state.activeCategory === 'custom' && !font.isCustom) return false;
            if (state.activeCategory !== 'all' && state.activeCategory !== 'custom' && font.category !== state.activeCategory) {
                return false;
            }
            if (!q) return true;
            const hay = `${font.name} ${font.enName || ''} ${font.family} ${font.desc || ''} ${font.recommend || ''}`.toLowerCase();
            return hay.includes(q);
        });

        if (!list.length) {
            grid.innerHTML = '<div class="fw_empty_state">没有匹配的字体，可以点右上角「添加字体」自行扩充。</div>';
            return;
        }

        const currentPreviewId = state.activeSlot === 'ui' ? state.previewUiId : state.previewChatId;

        grid.innerHTML = list.map((font) => {
            const isSelected = font.id === currentPreviewId;
            const isUiActive = font.id === state.settings.uiFontId;
            const isChatActive = font.id === state.settings.chatFontId;
            const sourceBadge = font.source === 'zeoseven'
                ? 'ZeoSeven'
                : font.source === 'local'
                    ? '系统'
                    : '外链';

            return `
                <div class="fw_font_card ${isSelected ? 'fw_selected' : ''}" data-font-id="${escapeHtml(font.id)}">
                    <div class="fw_card_top">
                        <span class="fw_card_name">${escapeHtml(font.name)}</span>
                        ${font.isCustom ? `<button type="button" class="fw_del_btn" data-del-id="${escapeHtml(font.id)}" title="删除自定义字体"><i class="fa-solid fa-trash-can"></i></button>` : ''}
                    </div>
                    <div class="fw_card_desc">${escapeHtml(font.desc || font.family)}</div>
                    <div class="fw_card_badges">
                        <span class="fw_badge">${escapeHtml(sourceBadge)}</span>
                        ${font.recommend ? `<span class="fw_badge">${escapeHtml(font.recommend)}</span>` : ''}
                        ${isChatActive ? '<span class="fw_badge fw_badge_chat">当前正文</span>' : ''}
                        ${isUiActive ? '<span class="fw_badge fw_badge_ui">当前 UI</span>' : ''}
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

        if (renderDrawer()) return;

        // Wait for SillyTavern's extensions drawer container if not mounted yet
        let retries = 0;
        const timer = setInterval(() => {
            retries += 1;
            if (renderDrawer() || retries > 40) {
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
