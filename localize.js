window.addEventListener("load", function () {
	const m = (key) => browser.i18n.getMessage(key);
	const set = (id, prop, key) => {
		const el = document.getElementById(id);
		if (el !== null) el[prop] = m(key);
	};

	set("inputframe", "placeholder", "popup_input_placeholder");
	set("submitbutton", "value", "popup_input_submit");
	set("configLink", "textContent", "popup_config_link");
	set("quickButtonDesc", "textContent", "config_quickButton_desc");
	set("textQuickButtonYes", "textContent", "config_yes");
	set("textQuickButtonNo", "textContent", "config_no");
	set("wiktionaryLangDesc", "textContent", "config_wiktionary_language_desc");
	set("wiktionaryLang1", "textContent", "config_wiktionary_language_1");
	set("wiktionaryLang2", "textContent", "config_wiktionary_language_2");
	set("submit", "textContent", "config_submit");
	set("goback", "textContent", "config_goback");
	set("nothing", "textContent", "popup_nothing_here");
	set("configTitle", "textContent", "config_title");
	set("appearanceScaleDesc", "textContent", "config_appearance_scale_desc");
	set("globalSizeDesc", "textContent", "config_global_size_desc");
	set("popupWidthDesc", "textContent", "config_popup_width_desc");
	set("popupHeightDesc", "textContent", "config_popup_height_desc");
	set("moreActionDesc", "textContent", "config_more_action_desc");
	set("moreActionInline", "textContent", "config_more_inline");
	set("moreActionSidebar", "textContent", "config_more_sidebar");
	set("moreActionTab", "textContent", "config_more_tab");
	set("followFormsDesc", "textContent", "config_follow_forms");
	set("showLangTabsDesc", "textContent", "config_show_lang_tabs");
	set("useContextDesc", "textContent", "config_use_context");
	set("dblClickDesc", "textContent", "config_dblclick");
});
