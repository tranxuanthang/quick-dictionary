"use strict";

const QD_MARGIN = 12; // minimum distance between the popup and the screen edge
const QD_GAP = 8; // distance between the selected text and the popup

let qdPopup = null; // { wrapper, iframe, maxHeight }
let qdLastAnchor = null; // last known position of the selection (viewport coordinates)
let qdLastContext = ""; // last words before the selection
let qdSuppressButtonUntil = 0; // no quick button right after a double-click opened the popup
let qdDblClickOpen = false; // option: a double-click on a word opens the popup (cached, read synchronously)

function getPageLangHint() {
	return (document.documentElement.lang || "").slice(0, 2).toLowerCase();
}

function rectToAnchor(rect) {
	return { left: rect.left, top: rect.top, bottom: rect.bottom };
}

// Position of the selection in the viewport; falls back to the last known one
function getAnchor() {
	const sel = getSelection();
	if (sel && sel.rangeCount > 0) {
		const rect = sel.getRangeAt(0).getBoundingClientRect();
		if (rect.width || rect.height) return rectToAnchor(rect);
	}
	if (qdLastAnchor) return qdLastAnchor;
	return { left: window.innerWidth / 2, top: window.innerHeight / 3, bottom: window.innerHeight / 3 };
}

// A few words before the selection in the sentence (helps tell a noun from a verb)
function readContextBefore(range) {
	try {
		const start = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
		const block = start && start.closest("p, li, td, th, dd, dt, h1, h2, h3, h4, h5, h6, blockquote, div, article, section, body");
		if (!block) return "";
		const before = document.createRange();
		before.selectNodeContents(block);
		before.setEnd(range.startContainer, range.startOffset);
		return before.toString().replace(/\s+/g, " ").slice(-40);
	} catch (error) {
		return "";
	}
}

function getContext() {
	const sel = getSelection();
	if (sel && sel.rangeCount > 0 && !sel.isCollapsed) return readContextBefore(sel.getRangeAt(0));
	return qdLastContext;
}

function showQuickButton(pageX, pageY, clientX, clientY, display = true) {
	const txtSel = getSelection().toString();
	const quickButton = document.getElementById("qdExt_quickButton");
	if (!quickButton) return;

	if (!txtSel || txtSel == "") {
		quickButton.setAttribute("style", "display: none;");
		return;
	}

	// Remember where the selection is now: clicking the button will clear it
	const sel = getSelection();
	let anchor = null;
	if (sel.rangeCount > 0) {
		const rect = sel.getRangeAt(0).getBoundingClientRect();
		if (rect.width || rect.height) anchor = rectToAnchor(rect);
	}
	qdLastAnchor = anchor || { left: clientX, top: clientY, bottom: clientY };
	qdLastContext = sel.rangeCount > 0 ? readContextBefore(sel.getRangeAt(0)) : "";

	if (display == true) {
		quickButton.setAttribute("style", `top: ${pageY - 48}px; left: ${pageX - 8}px; background-image: url(${browser.runtime.getURL("/img/icon.png")});`);
	} else {
		quickButton.setAttribute("style", `top: ${pageY - 48}px; left: ${pageX - 8}px; display: none;`);
	}
	quickButton.setAttribute("data-selected-text", txtSel);
}

function closeQuickPopup() {
	window.removeEventListener("message", onPopupMessage);
	window.removeEventListener("keydown", onPopupKeydown, true);
	document.removeEventListener("keydown", onPopupKeydown, true);
	if (qdPopup) {
		qdPopup.wrapper.remove();
		qdPopup = null;
	}
	const cover = document.getElementById("qdExt_cover");
	if (cover) cover.style.display = "none";
}

function onPopupKeydown(event) {
	if (event.key === "Escape") closeQuickPopup();
}

// Messages sent by the popup content (iframe)
function onPopupMessage(event) {
	if (!qdPopup || event.source !== qdPopup.iframe.contentWindow) return;
	const data = event.data;
	if (!data || typeof data !== "object") return;

	if (data.type === "qd_resize" && Number.isFinite(data.height)) {
		// The popup fits its content, never exceeding the available room
		const height = Math.max(96, Math.min(Math.ceil(data.height), qdPopup.maxHeight));
		qdPopup.wrapper.style.height = height + "px";
	} else if (data.type === "qd_close") {
		closeQuickPopup();
	}
}

async function openQuickPopup(selectedText, anchor, before) {
	closeQuickPopup();

	const quickButtonEl = document.getElementById("qdExt_quickButton");
	if (quickButtonEl) quickButtonEl.setAttribute("style", "display: none;");

	const saved = await browser.storage.local.get({ popupWidth: 480, popupHeight: 520 });
	const wantedWidth = Number(saved.popupWidth) || 480;
	const wantedHeight = Number(saved.popupHeight) || 520;

	// Width: never wider than the screen
	const width = Math.min(wantedWidth, Math.max(240, window.innerWidth - 2 * QD_MARGIN));

	// Height: pick the side (below or above) with the most room
	const roomBelow = window.innerHeight - anchor.bottom - QD_GAP - QD_MARGIN;
	const roomAbove = anchor.top - QD_GAP - QD_MARGIN;
	const placeBelow = roomBelow >= Math.min(wantedHeight, 260) || roomBelow >= roomAbove;
	const room = Math.max(120, placeBelow ? roomBelow : roomAbove);
	const maxHeight = Math.min(wantedHeight, room);

	const left = Math.min(Math.max(anchor.left, QD_MARGIN), window.innerWidth - width - QD_MARGIN);

	const cover = document.getElementById("qdExt_cover");
	cover.style.display = "block";

	const wrapper = document.createElement("div");
	wrapper.id = "qdExt_quickPopup_divWrapper";
	wrapper.style.width = width + "px";
	wrapper.style.height = Math.min(maxHeight, 200) + "px"; // initial size, adjusted to the content afterwards
	wrapper.style.left = left + "px";
	if (placeBelow) {
		wrapper.style.top = (anchor.bottom + QD_GAP) + "px";
	} else {
		wrapper.style.bottom = (window.innerHeight - anchor.top + QD_GAP) + "px";
	}

	const iframe = document.createElement("iframe");
	iframe.id = "qdExt_quickPopup";
	const hint = getPageLangHint();
	iframe.src = browser.runtime.getURL("/quickpopup.html")
		+ `#input=${encodeURIComponent(selectedText)}` + (hint ? `&hint=${hint}` : "")
		+ (before ? `&before=${encodeURIComponent(before)}` : "");
	wrapper.appendChild(iframe);
	document.body.appendChild(wrapper);

	qdPopup = { wrapper, iframe, maxHeight };
	window.addEventListener("message", onPopupMessage);
	// Esc must work whether or not the popup has keyboard focus: listen at the window level
	// (runs before the page's own handlers) as well as on the document
	window.addEventListener("keydown", onPopupKeydown, true);
	document.addEventListener("keydown", onPopupKeydown, true);
}

async function smartMeaningShow(selectedText, anchor, before) {
	// Try the sidebar first
	let sent;
	try {
		const isSidebarOpen = await browser.runtime.sendMessage({ type: "is_sidebar_open" });
		if (!isSidebarOpen) {
			throw new Error("sidebar_not_opened");
		}
		sent = await browser.runtime.sendMessage({
			type: "search_for_meaning",
			text: selectedText,
			hint: getPageLangHint(),
			before: before || ""
		});
	} catch (error) {
		sent = false;
	}

	// Otherwise show the small popup near the text
	if (sent != true) {
		await openQuickPopup(selectedText, anchor, before);
	}
}

(function init() {
	// Clean up any elements left by a previous run of the script
	["qdExt_cover", "qdExt_quickButton", "qdExt_quickPopup", "qdExt_quickPopup_divWrapper"].forEach(function (id) {
		const old = document.getElementById(id);
		if (old) old.remove();
	});

	if (!document.body) return;

	// Invisible full-screen layer to detect clicks outside the popup
	const cover = document.createElement("div");
	cover.id = "qdExt_cover";
	cover.style.display = "none";
	document.body.appendChild(cover);

	const quickButton = document.createElement("div");
	quickButton.id = "qdExt_quickButton";
	quickButton.style.display = "none";
	document.body.appendChild(quickButton);

	quickButton.addEventListener("click", function () {
		const selectedText = (quickButton.getAttribute("data-selected-text") || "").trim();
		if (selectedText) smartMeaningShow(selectedText, getAnchor(), getContext());
	});

	cover.addEventListener("click", closeQuickPopup);

	// Option "double-click opens the popup": keep it in memory so it can be read synchronously
	browser.storage.local.get({ dblClick: false }).then(function (saved) {
		qdDblClickOpen = saved.dblClick === true;
	});
	if (browser.storage.onChanged) {
		browser.storage.onChanged.addListener(function (changes, area) {
			if (area === "local" && changes.dblClick) qdDblClickOpen = changes.dblClick.newValue === true;
		});
	}

	document.addEventListener("mouseup", async function (event) {
		// The second click of a double-click opens the popup directly: no quick button in that case
		if (qdDblClickOpen && event.detail === 2) return;
		const savedData = await browser.storage.local.get({ quickButton: true });
		const display = savedData.quickButton != false;
		const coords = { pageX: event.pageX, pageY: event.pageY, clientX: event.clientX, clientY: event.clientY };
		setTimeout(function () {
			// The first click of a double-click schedules this too: do not show the button over the popup
			if (qdPopup || Date.now() < qdSuppressButtonUntil) return;
			showQuickButton(coords.pageX, coords.pageY, coords.clientX, coords.clientY, display);
		}, 50);
	});

	document.addEventListener("dblclick", function (event) {
		if (!qdDblClickOpen) return;
		// Double-clicking inside a text field is for editing, not for looking a word up
		if (event.target.closest && event.target.closest("input, textarea, select, [contenteditable]:not([contenteditable=\"false\"])")) return;
		const selectedText = getSelection().toString().trim();
		if (!selectedText || !/\p{L}/u.test(selectedText)) return;
		qdSuppressButtonUntil = Date.now() + 600;
		smartMeaningShow(selectedText, getAnchor(), getContext());
	});

	// Hotkey or context menu
	browser.runtime.onMessage.addListener(function (request) {
		if (!request || request.type !== "show_meaning") return;
		const selectedText = (request.text || getSelection().toString()).trim();
		if (!selectedText) return;
		smartMeaningShow(selectedText, getAnchor(), getContext());
	});
})();
