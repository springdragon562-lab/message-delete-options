import { extension_settings, getContext } from "../../../extensions.js";
import { saveSettingsDebounced } from "../../../../script.js";

const extensionName = "message-delete-options";
const extensionFolderPath = `scripts/extensions/third-party/${extensionName}`;

const defaultSettings = {
    enabled: true
};

function isEnabled() {
    return extension_settings[extensionName]?.enabled !== false;
}

async function loadSettings() {
    extension_settings[extensionName] = extension_settings[extensionName] || {};
    if (Object.keys(extension_settings[extensionName]).length === 0) {
        Object.assign(extension_settings[extensionName], defaultSettings);
    }
    $("#mdo_enabled_checkbox").prop("checked", isEnabled());
}

function onCheckboxChange(event) {
    const value = Boolean($(event.target).prop("checked"));
    extension_settings[extensionName].enabled = value;
    saveSettingsDebounced();
    console.log(`[${extensionName}] Setting saved:`, value);
    toastr.info(`Setting saved: ${value ? "enabled" : "disabled"}`, "Message Delete Options");
    refreshButtons();
}

// ---------- Deleting (uses SillyTavern's own /cut command) ----------

async function runSlash(command) {
    const ctx = getContext();
    if (typeof ctx.executeSlashCommandsWithOptions === "function") {
        return await ctx.executeSlashCommandsWithOptions(command);
    }
    if (typeof ctx.executeSlashCommands === "function") {
        return await ctx.executeSlashCommands(command);
    }
    throw new Error("No slash command runner found in this SillyTavern version");
}

async function deleteOnly(mesId) {
    try {
        await runSlash(`/cut ${mesId}`);
        console.log(`[${extensionName}] Deleted message`, mesId);
        toastr.success("Message deleted", "Message Delete Options");
    } catch (error) {
        console.error(`[${extensionName}] Delete failed:`, error);
        toastr.error("Delete failed. Check console.", "Message Delete Options");
    }
}

async function deleteThisAndAfter(mesId) {
    try {
        const last = getContext().chat.length - 1;
        const command = last > mesId ? `/cut ${mesId}-${last}` : `/cut ${mesId}`;
        await runSlash(command);
        console.log(`[${extensionName}] Ran`, command);
        toastr.success("Messages deleted", "Message Delete Options");
    } catch (error) {
        console.error(`[${extensionName}] Delete failed:`, error);
        toastr.error("Delete failed. Check console.", "Message Delete Options");
    }
}

// ---------- Popup ----------

function closeModal() {
    $("#mdo_overlay").remove();
}

function showModal(mesId) {
    closeModal();
    const total = getContext().chat.length;
    const countFromHere = total - mesId;

    const overlay = $(`
        <div id="mdo_overlay">
            <div class="mdo-modal">
                <h3>Delete message #${mesId}</h3>
                <div class="mdo-buttons">
                    <div id="mdo_btn_one" class="menu_button">Delete this message only</div>
                    <div id="mdo_btn_after" class="menu_button">Delete this and all after it (${countFromHere} total)</div>
                    <div id="mdo_btn_cancel" class="menu_button">Cancel</div>
                </div>
            </div>
        </div>
    `);

    overlay.on("click", (e) => {
        if (e.target.id === "mdo_overlay") closeModal();
    });
    overlay.find("#mdo_btn_cancel").on("click", closeModal);
    overlay.find("#mdo_btn_one").on("click", async () => {
        closeModal();
        await deleteOnly(mesId);
    });
    overlay.find("#mdo_btn_after").on("click", async () => {
        closeModal();
        await deleteThisAndAfter(mesId);
    });

    $("body").append(overlay);
}

// ---------- Toolbar button ----------

function addButtons() {
    if (!isEnabled()) return;
    $("#chat .mes").each(function () {
        const mes = $(this);
        const buttons = mes.find(".mes_buttons").first();
        if (!buttons.length || buttons.find(".mdo_delete_btn").length) return;
        const btn = $(
            `<div class="mes_button mdo_delete_btn fa-solid fa-trash-can interactable" title="Delete options" tabindex="0"></div>`
        );
        buttons.prepend(btn);
    });
}

function removeButtons() {
    $(".mdo_delete_btn").remove();
}

function refreshButtons() {
    if (isEnabled()) addButtons();
    else removeButtons();
}

function startObserver() {
    const chat = document.getElementById("chat");
    if (!chat) {
        console.warn(`[${extensionName}] #chat not found`);
        return;
    }
    const observer = new MutationObserver(() => addButtons());
    observer.observe(chat, { childList: true, subtree: true });
}

jQuery(async () => {
    console.log(`[${extensionName}] Loading...`);

    try {
        const settingsHtml = await $.get(`${extensionFolderPath}/example.html`);
        $("#extensions_settings2").append(settingsHtml);

        $("#mdo_enabled_checkbox").on("input", onCheckboxChange);
        await loadSettings();

        // Delegated click so it works for every message, old and new
        $(document).on("click", ".mdo_delete_btn", function (e) {
            e.stopPropagation();
            const mesId = Number($(this).closest(".mes").attr("mesid"));
            if (Number.isNaN(mesId)) {
                toastr.error("Could not find message ID", "Message Delete Options");
                return;
            }
            showModal(mesId);
        });

        addButtons();
        startObserver();

        console.log(`[${extensionName}] ✅ Loaded successfully`);
    } catch (error) {
        console.error(`[${extensionName}] ❌ Failed to load:`, error);
    }
});
