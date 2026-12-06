browser.browserAction.onClicked.addListener(function() {
	browser.sidebarAction.open();
});

// On first install only: open the options page so the user can check the languages
// (they are pre-filled from the browser language). Nothing is opened on updates.
browser.runtime.onInstalled.addListener(async function (details) {
	if (details.reason !== "install") return;
	await browser.storage.local.set({ welcome: true });
	browser.runtime.openOptionsPage();
});

browser.menus.create({
	id: "context_find_meaning",
	title: chrome.i18n.getMessage("translate")+" %s",
	contexts: ["selection"]
});

// for right click menu
browser.menus.onClicked.addListener(function (info, tab) {
	if (info.menuItemId == "context_find_meaning") {
		browser.tabs.sendMessage(
			tab.id,
			{type: "show_meaning", from: "menu", text: info.selectionText}
		);
	}
});

// for hotkey presses
browser.commands.onCommand.addListener(async function (cmd) {
	let tab = await browser.tabs.query({currentWindow: true, active: true});
	if (cmd == "show_meaning") {
		browser.tabs.sendMessage(
			tab[0].id,
			{type: "show_meaning", from: "hotkey"}
		);
	}
});

browser.runtime.onMessage.addListener(function (request) {
	if (request.type == "is_sidebar_open") {
		return browser.windows.getCurrent({populate: false})
			.then((currentWindow) => browser.sidebarAction.isOpen({ windowId: currentWindow.id }));
	}
});
