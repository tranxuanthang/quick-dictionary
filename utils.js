// Base language code of a locale tag: "fr-FR" -> "fr", "pt_BR" -> "pt", "fil" -> "fil"
function baseLanguage(tag) {
	return String(tag).split(/[-_]/)[0].toLowerCase();
}

// Default languages: the browser's interface language first, then the languages
// the user prefers for reading web pages. Duplicates and invalid codes are dropped.
// Base language code of a locale tag: "fr-FR" -> "fr", "fil-PH" -> "fil"
function baseLangCode(tag) {
	return String(tag).split(/[-_]/)[0].toLowerCase();
}

// Defaults for the Wiktionary languages: the browser interface language first,
// then the preferred page languages, without duplicates
export async function getDefaultLanguages() {
	const candidates = [browser.i18n.getUILanguage(), ...(await browser.i18n.getAcceptLanguages())];
	return [...new Set(candidates.map(baseLangCode).filter((lang) => /^[a-z]{2,3}$/.test(lang)))];
}

export async function getSavedData() {
	let langs = await getDefaultLanguages();
	let primLang = "";
	let secoLang = "";
	if (langs.length >= 2) {
		primLang = langs[0];
		secoLang = langs[1];
	} else if (langs.length === 1) {
		primLang = langs[0];
	}

	return await browser.storage.local.get({
		primLang,
		secoLang,
		quickButton: true,
		appearanceScale: 62.5,
		popupWidth: 480,
		popupHeight: 520,
		moreAction: "inline", // "inline" | "sidebar" | "tab"
		followForms: true, // open the base word directly for "plural of...", "participle of..."
		showLangTabs: false, // tabs for the other languages of the word (French / English...)
		dblClick: false, // a double-click on a word opens the popup
		useContext: true // guess noun/verb from the words before the selection
	});
}
