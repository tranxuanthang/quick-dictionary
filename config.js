"use strict";

import { getSavedData } from './utils.js';

function saveOptions (event) {
	event.preventDefault();
	if (document.querySelector("#primlang").value != document.querySelector("#secolang").value && document.querySelector("#primlang").value != "") {
		browser.storage.local.set({
			primLang: document.querySelector("#primlang").value,
			secoLang: document.querySelector("#secolang").value,
			quickButton: document.querySelector("input[name=\"quickButton\"]:checked").value,
			appearanceScale: document.querySelector("#appearanceScale").value,
			popupWidth: document.querySelector("#popupWidth").value,
			popupHeight: document.querySelector("#popupHeight").value,
			moreAction: document.querySelector("#moreAction").value,
			followForms: document.querySelector("#followForms").checked,
			showLangTabs: document.querySelector("#showLangTabs").checked,
			useContext: document.querySelector("#useContext").checked,
			dblClick: document.querySelector("#dblClick").checked
		});
		document.getElementById("error").textContent = "";
		document.getElementById("note").textContent = browser.i18n.getMessage("config_success");
		setTimeout(function () { document.getElementById("note").textContent = ""; }, 1800);
	} else if (document.querySelector("#primlang").value != document.querySelector("#secolang").value) {
		document.getElementById("error").textContent = browser.i18n.getMessage("config_error_1");
		document.getElementById("note").textContent = "";
		setTimeout(function () { document.getElementById("error").textContent = ""; }, 1800);
		restoreOptions();
	} else {
		document.getElementById("error").textContent = browser.i18n.getMessage("config_error_2");
		document.getElementById("note").textContent = "";
		setTimeout(function () { document.getElementById("error").textContent = ""; }, 1800);
		restoreOptions();
	}
}

async function restoreOptions() {
	const savedData = await getSavedData();

	document.querySelector("#primlang").value = savedData.primLang;
	document.querySelector("#secolang").value = savedData.secoLang;

	document.querySelector("#appearanceScale").value = savedData.appearanceScale;

	document.querySelector("#popupWidth").value = savedData.popupWidth;
	document.querySelector("#popupHeight").value = savedData.popupHeight;

	document.querySelector("#moreAction").value = savedData.moreAction;
	document.querySelector("#followForms").checked = savedData.followForms;
	document.querySelector("#showLangTabs").checked = savedData.showLangTabs;
	document.querySelector("#useContext").checked = savedData.useContext;
	document.querySelector("#dblClick").checked = savedData.dblClick;

	if (savedData.quickButton == true) {
		document.getElementById("quickButtonYes").checked = savedData.quickButton;
	} else {
		document.getElementById("quickButtonNo").checked = savedData.quickButton;
	}
}

// Shown once, right after the first install
async function showWelcome() {
	const { welcome } = await browser.storage.local.get({ welcome: false });
	if (!welcome) return;
	const box = document.getElementById("welcome");
	box.textContent = browser.i18n.getMessage("config_welcome");
	box.hidden = false;
	browser.storage.local.remove("welcome");
}

document.addEventListener("DOMContentLoaded", function () {
	restoreOptions();
	showWelcome();
	document.getElementById("form").addEventListener("submit", saveOptions);
	document.getElementById("goback").addEventListener("click", function (event) {
		event.preventDefault();
		window.close();
	});
});
