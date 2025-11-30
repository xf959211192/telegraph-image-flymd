const DOMAIN_ENV_KEY = "TELEGRAPH_IMAGE_BASE_URL";
const DEFAULT_UPLOAD_PATH = "/upload";
const DEFAULT_FIELD_NAME = "file";

// 全局状态，便于在 deactivate 时清理
const state = {
    context: null,
    cleanupFns: [],
    config: null,
};

/**
 * 尝试从全局/环境变量读取域名，便于免配置体验
 */
function resolveEnvBaseUrl() {
    if (typeof globalThis !== "undefined" && globalThis.TELEGRAPH_IMAGE_BASE_URL) {
        return globalThis.TELEGRAPH_IMAGE_BASE_URL;
    }
    if (typeof process !== "undefined" && process.env?.[DOMAIN_ENV_KEY]) {
        return process.env[DOMAIN_ENV_KEY];
    }
    return "";
}

function normalizeBaseUrl(baseUrl) {
    if (!baseUrl) throw new Error("缺少图床域名，请先配置");
    return baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
}

function normalizePath(path) {
    if (!path) return "";
    return path.startsWith("/") ? path : `/${path}`;
}

function toPublicUrl(baseUrl, src) {
    if (!src) throw new Error("接口未返回 src 字段");
    if (/^https?:\/\//i.test(src)) return src;
    const cleanBase = normalizeBaseUrl(baseUrl);
    const cleanSrc = src.startsWith("/") ? src : `/${src}`;
    return `${cleanBase}${cleanSrc}`;
}

async function loadConfig(context) {
    const stored = {
        baseUrl: (await context.storage?.get("baseUrl")) || "",
        uploadPath: (await context.storage?.get("uploadPath")) || "",
        fieldName: (await context.storage?.get("fieldName")) || "",
    };

    return {
        baseUrl: stored.baseUrl || resolveEnvBaseUrl() || "",
        uploadPath: stored.uploadPath || DEFAULT_UPLOAD_PATH,
        fieldName: stored.fieldName || DEFAULT_FIELD_NAME,
    };
}

async function saveConfig(context, config) {
    await context.storage?.set("baseUrl", config.baseUrl);
    await context.storage?.set("uploadPath", config.uploadPath);
    await context.storage?.set("fieldName", config.fieldName);
    state.config = config;
}

function buildUploadUrl(config) {
    return `${normalizeBaseUrl(config.baseUrl)}${normalizePath(config.uploadPath)}`;
}

async function uploadImage(context, file) {
    if (!file) throw new Error("未找到需要上传的文件");
    const config = state.config;
    if (!config?.baseUrl) throw new Error("请先在插件中设置 Telegraph-Image 域名");

    const uploadUrl = buildUploadUrl(config);
    const formData = new FormData();
    formData.append(config.fieldName, file, file.name || "image.png");

    const resp = await context.http.fetch(uploadUrl, {
        method: "POST",
        body: formData,
    });

    if (!resp || !resp.ok) {
        throw new Error(`上传失败，HTTP 状态码 ${resp?.status}`);
    }

    const payload = await resp.json();
    if (!Array.isArray(payload) || !payload[0]?.src) {
        throw new Error("上传成功但响应格式异常，未找到 src 字段");
    }

    const publicUrl = toPublicUrl(config.baseUrl, payload[0].src);
    return publicUrl;
}

function insertMarkdownLink(context, url, fileName = "image") {
    const alt = (fileName || "image").replace(/\r?\n/g, " ").trim() || "image";
    const markdown = `![${alt}](${url})\n`;

    if (typeof context.insertAtCursor === "function") {
        context.insertAtCursor(markdown);
        return;
    }

    // 兜底：直接追加到文末
    const current = context.getEditorValue?.() || "";
    context.setEditorValue?.(current + markdown);
}

function handleError(context, error) {
    const message = error?.message || String(error);
    context.ui?.showNotification?.(message, { type: "error", duration: 3500 }) ||
        context.ui?.notice?.(message, "err", 3500);
    console.error("[telegraph-image-flymd] upload error", error);
}

function handleSuccess(context, url) {
    context.ui?.showNotification?.("上传成功", { type: "success", duration: 2000 }) ||
        context.ui?.notice?.("上传成功", "ok", 2000);
    console.info("[telegraph-image-flymd] uploaded:", url);
}

function bindPasteAndDrop(context) {
    const hasImage = (list) => Array.from(list || []).some((f) => f.type?.startsWith("image/"));

    const processFiles = async (fileList) => {
        const files = Array.from(fileList || []).filter((f) => f.type?.startsWith("image/"));
        if (!files.length) return;

        for (const file of files) {
            try {
                const noticeId =
                    context.ui?.showNotification?.(`正在上传 ${file.name || "图片"}...`, {
                        type: "info",
                        duration: 0,
                    }) || null;

                const url = await uploadImage(context, file);
                insertMarkdownLink(context, url, file.name);
                handleSuccess(context, url);

                if (noticeId) context.ui?.hideNotification?.(noticeId);
            } catch (error) {
                handleError(context, error);
            }
        }
    };

    const onPaste = (event) => {
        if (!event.clipboardData?.files || !hasImage(event.clipboardData.files)) return;
        event.preventDefault();
        processFiles(event.clipboardData.files);
    };

    const onDrop = (event) => {
        if (!event.dataTransfer?.files || !hasImage(event.dataTransfer.files)) return;
        event.preventDefault();
        event.stopPropagation();
        processFiles(event.dataTransfer.files);
    };

    const onDragOver = (event) => {
        if (!event.dataTransfer?.items || !hasImage(event.dataTransfer.items)) return;
        event.preventDefault();
    };

    window.addEventListener("paste", onPaste);
    window.addEventListener("drop", onDrop);
    window.addEventListener("dragover", onDragOver);

    return () => {
        window.removeEventListener("paste", onPaste);
        window.removeEventListener("drop", onDrop);
        window.removeEventListener("dragover", onDragOver);
    };
}

function triggerFilePicker(context) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.multiple = true;
    input.style.display = "none";
    document.body.appendChild(input);

    input.addEventListener("change", (event) => {
        const files = event.target?.files;
        if (files?.length) {
            bindTemporaryUploader(context, files);
        }
        input.remove();
    });

    input.click();
}

function bindTemporaryUploader(context, files) {
    (async () => {
        for (const file of Array.from(files)) {
            try {
                const url = await uploadImage(context, file);
                insertMarkdownLink(context, url, file.name);
                handleSuccess(context, url);
            } catch (error) {
                handleError(context, error);
            }
        }
    })();

    // 返回空清理函数，保持接口统一
    return () => {};
}

async function ensureConfig(context) {
    state.config = await loadConfig(context);
    if (!state.config.baseUrl) {
        context.ui.notice?.("请先在 Telegraph 图床插件中设置域名", "err", 2600);
    }
}

async function configure(context) {
    const current = state.config || (await loadConfig(context));
    const baseUrl = prompt("请输入 Telegraph-Image 域名（含协议）", current.baseUrl || "https://");
    if (baseUrl === null) return;

    const uploadPath = prompt("上传路径（留空使用 /upload）", current.uploadPath);
    if (uploadPath === null) return;

    const fieldName = prompt("表单字段名（留空使用 file）", current.fieldName);
    if (fieldName === null) return;

    const trimmedBase = baseUrl.trim();
    if (!trimmedBase) {
        context.ui.notice?.("域名不能为空，请重新输入", "err", 2600);
        return;
    }

    const newConfig = {
        baseUrl: trimmedBase,
        uploadPath: (uploadPath || DEFAULT_UPLOAD_PATH).trim() || DEFAULT_UPLOAD_PATH,
        fieldName: (fieldName || DEFAULT_FIELD_NAME).trim() || DEFAULT_FIELD_NAME,
    };

    await saveConfig(context, newConfig);
    context.ui.notice?.("图床配置已保存", "ok", 2000);
}

export async function activate(context) {
    state.context = context;
    await ensureConfig(context);

    const unbind = bindPasteAndDrop(context);
    state.cleanupFns.push(unbind);

    context.addMenuItem({
        label: "Telegraph 图床",
        children: [
            {
                label: "上传本地图片并插入链接",
                onClick: () => {
                    try {
                        triggerFilePicker(context);
                    } catch (error) {
                        handleError(context, error);
                    }
                },
            },
            {
                label: "配置域名/路径/字段名",
                onClick: () => configure(context),
            },
            {
                label: state.config?.baseUrl ? `当前域名：${state.config.baseUrl}` : "尚未配置域名",
                disabled: true,
            },
        ],
    });

    context.ui.notice?.("Telegraph 图床插件已启用（支持粘贴/拖拽自动上传）", "ok", 2000);
}

export function deactivate() {
    state.cleanupFns.forEach((fn) => {
        try {
            fn?.();
        } catch (error) {
            console.warn("[telegraph-image-flymd] cleanup error", error);
        }
    });
    state.cleanupFns = [];
    state.context = null;
}

export async function openSettings(context) {
    await configure(context);
}
