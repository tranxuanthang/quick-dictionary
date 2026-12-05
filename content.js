"use strict";

const QD_MARGIN = 12; // distance minimale entre la fenêtre et le bord de l'écran
const QD_GAP = 8; // distance entre le texte sélectionné et la fenêtre

let qdPopup = null; // { wrapper, iframe, maxHeight }
let qdLastAnchor = null; // dernière position connue de la sélection (coordonnées de la fenêtre)

function getPageLangHint() {
	return (document.documentElement.lang || "").slice(0, 2).toLowerCase();
}

function rectToAnchor(rect) {
	return { left: rect.left, top: rect.top, bottom: rect.bottom };
}

// Position de la sélection dans la fenêtre ; à défaut, la dernière connue
function getAnchor() {
	const sel = getSelection();
	if (sel && sel.rangeCount > 0) {
		const rect = sel.getRangeAt(0).getBoundingClientRect();
		if (rect.width || rect.height) return rectToAnchor(rect);
	}
	if (qdLastAnchor) return qdLastAnchor;
	return { left: window.innerWidth / 2, top: window.innerHeight / 3, bottom: window.innerHeight / 3 };
}

function showQuickButton(pageX, pageY, clientX, clientY, display = true) {
	const txtSel = getSelection().toString();
	const quickButton = document.getElementById("qdExt_quickButton");
	if (!quickButton) return;

	if (!txtSel || txtSel == "") {
		quickButton.setAttribute("style", "display: none;");
		return;
	}

	// On retient l'emplacement de la sélection maintenant : un clic sur le bouton la fera disparaître
	const sel = getSelection();
	let anchor = null;
	if (sel.rangeCount > 0) {
		const rect = sel.getRangeAt(0).getBoundingClientRect();
		if (rect.width || rect.height) anchor = rectToAnchor(rect);
	}
	qdLastAnchor = anchor || { left: clientX, top: clientY, bottom: clientY };

	if (display == true) {
		quickButton.setAttribute("style", `top: ${pageY - 48}px; left: ${pageX - 8}px; background-image: url(${browser.runtime.getURL("/img/icon.png")});`);
	} else {
		quickButton.setAttribute("style", `top: ${pageY - 48}px; left: ${pageX - 8}px; display: none;`);
	}
	quickButton.setAttribute("data-selected-text", txtSel);
}

function closeQuickPopup() {
	window.removeEventListener("message", onPopupMessage);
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

// Messages envoyés par le contenu de la fenêtre (iframe)
function onPopupMessage(event) {
	if (!qdPopup || event.source !== qdPopup.iframe.contentWindow) return;
	const data = event.data;
	if (!data || typeof data !== "object") return;

	if (data.type === "qd_resize" && Number.isFinite(data.height)) {
		// La fenêtre épouse son contenu, sans jamais dépasser la place disponible
		const height = Math.max(96, Math.min(Math.ceil(data.height), qdPopup.maxHeight));
		qdPopup.wrapper.style.height = height + "px";
	} else if (data.type === "qd_close") {
		closeQuickPopup();
	}
}

async function openQuickPopup(selectedText, anchor) {
	closeQuickPopup();

	const saved = await browser.storage.local.get({ popupWidth: 480, popupHeight: 520 });
	const wantedWidth = Number(saved.popupWidth) || 480;
	const wantedHeight = Number(saved.popupHeight) || 520;

	// Largeur : jamais plus large que l'écran
	const width = Math.min(wantedWidth, Math.max(240, window.innerWidth - 2 * QD_MARGIN));

	// Hauteur : on choisit le côté (dessous ou dessus) où il y a le plus de place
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
	wrapper.style.height = Math.min(maxHeight, 200) + "px"; // taille initiale, ajustée ensuite au contenu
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
		+ `#input=${encodeURIComponent(selectedText)}` + (hint ? `&hint=${hint}` : "");
	wrapper.appendChild(iframe);
	document.body.appendChild(wrapper);

	qdPopup = { wrapper, iframe, maxHeight };
	window.addEventListener("message", onPopupMessage);
	document.addEventListener("keydown", onPopupKeydown, true);
}

async function smartMeaningShow(selectedText, anchor) {
	// On essaie d'abord le panneau latéral
	let sent;
	try {
		const isSidebarOpen = await browser.runtime.sendMessage({ type: "is_sidebar_open" });
		if (!isSidebarOpen) {
			throw new Error("sidebar_not_opened");
		}
		sent = await browser.runtime.sendMessage({
			type: "search_for_meaning",
			text: selectedText,
			hint: getPageLangHint()
		});
	} catch (error) {
		sent = false;
	}

	// Sinon, on affiche la petite fenêtre près du texte
	if (sent != true) {
		await openQuickPopup(selectedText, anchor);
	}
}

(function init() {
	// Nettoyage d'éventuels éléments d'une version précédente du script
	["qdExt_cover", "qdExt_quickButton", "qdExt_quickPopup", "qdExt_quickPopup_divWrapper"].forEach(function (id) {
		const old = document.getElementById(id);
		if (old) old.remove();
	});

	if (!document.body) return;

	// Zone invisible plein écran pour détecter les clics en dehors de la fenêtre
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
		if (selectedText) smartMeaningShow(selectedText, getAnchor());
	});

	cover.addEventListener("click", closeQuickPopup);

	document.addEventListener("mouseup", async function (event) {
		const savedData = await browser.storage.local.get({ quickButton: true });
		const display = savedData.quickButton != false;
		const coords = { pageX: event.pageX, pageY: event.pageY, clientX: event.clientX, clientY: event.clientY };
		setTimeout(function () {
			showQuickButton(coords.pageX, coords.pageY, coords.clientX, coords.clientY, display);
		}, 50);
	});

	// Raccourci clavier ou menu contextuel
	browser.runtime.onMessage.addListener(function (request) {
		if (!request || request.type !== "show_meaning") return;
		const selectedText = (request.text || getSelection().toString()).trim();
		if (!selectedText) return;
		smartMeaningShow(selectedText, getAnchor());
	});
})();
