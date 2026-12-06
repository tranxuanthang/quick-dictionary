"use strict";

import { getSavedData } from "./utils.js";

const IS_EMBEDDED = window.parent !== window; // true when running inside the small popup (iframe)
let isSidebar = false;
let settings = { moreAction: "inline", followForms: true, showLangTabs: false, useContext: true };
let langs = { prim: "", seco: "" };
let wordLangHint = ""; // language of the page the word was selected on (helps pick the right language section)
let view = null; // Wiktionary result being displayed: { keyword, from, sections, idx }
let expanded = false; // detailed view (inside the small popup)
let searchToken = 0;
let lastPendingTime = 0;
let contextBefore = ""; // words that came before the selection on the page
let currentPos = null; // "noun" | "verb" | null: likely part of speech, guessed from the words before the selection

const $ = (id) => document.getElementById(id);
const msg = (key) => browser.i18n.getMessage(key);

function safeDecode(text) {
	try {
		return decodeURIComponent(text);
	} catch (error) {
		return text;
	}
}

/* ---------- Fetching data ---------- */

async function wiktionary(keyword, language) {
	const url = "https://" + language + ".wiktionary.org/w/api.php?action=parse&format=json&contentmodel=wikitext&redirects=true&prop=text&page=" + encodeURIComponent(keyword);
	const rawResult = await fetch(url);
	const jsonResult = await rawResult.json();
	if (jsonResult.error !== undefined) throw new Error("wiktionary_not_found");

	let htmlResult = jsonResult.parse.text["*"];

	/* Fix URLs */
	const re = new RegExp("\"//" + language + ".wiktionary.org", "g");
	htmlResult = htmlResult.replace(re, "\"https://" + language + ".wiktionary.org");
	htmlResult = htmlResult.replace(/"\/\/upload.wikimedia.org/g, "\"https://upload.wikimedia.org");
	htmlResult = htmlResult.replace(/"\/\/commons.wikimedia.org/g, "\"https://commons.wikimedia.org");
	htmlResult = htmlResult.replace(/"\/static\//g, "\"https://" + language + ".wiktionary.org/static/");
	htmlResult = htmlResult.replace(/"\/wiki\/(.*?)"/g, "\"" + location.pathname + "#input=$1\"");
	htmlResult = htmlResult.replace(/"\/wiki\//g, "\"https://" + language + ".wiktionary.org/wiki/");
	htmlResult = htmlResult.replace(/"\/w\//g, "\"https://" + language + ".wiktionary.org/w/");
	return htmlResult;
}

async function googleTranslate(keyword, language) {
	const url = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=" + language + "&dt=t&q=" + encodeURIComponent(keyword);
	const rawResult = await fetch(url);
	const jsonResult = await rawResult.json();
	return jsonResult[0].map((element) => element[0]).join("");
}

async function getWiktionarySuggestions(keyword, language) {
	const url = `https://${language}.wiktionary.org/w/api.php?action=opensearch&search=${encodeURIComponent(keyword)}&limit=10&namespace=0&format=json`;
	const rawResult = await fetch(url);
	const jsonResult = await rawResult.json();
	return jsonResult[1];
}

/* ---------- Noun or verb? Clues taken from the words before the selection ---------- */

const POS_CUES = {
	fr: {
		noun: ["le", "la", "les", "l", "un", "une", "des", "du", "au", "aux", "ce", "cet", "cette", "ces", "mon", "ma", "mes",
			"ton", "ta", "tes", "son", "sa", "ses", "notre", "nos", "votre", "vos", "leur", "leurs", "quelques", "plusieurs",
			"chaque", "tout", "toute", "tous", "toutes", "aucun", "aucune", "certains", "certaines", "autres", "de", "d"],
		verb: ["je", "j", "tu", "il", "elle", "on", "nous", "vous", "ils", "elles", "ne", "n", "me", "m", "te", "t", "se", "s", "y"]
	},
	en: {
		noun: ["the", "a", "an", "this", "that", "these", "those", "my", "your", "his", "her", "its", "our", "their", "some",
			"any", "each", "every", "many", "several", "few", "no", "of"],
		verb: ["i", "you", "he", "she", "it", "we", "they", "who", "will", "would", "can", "could", "should", "may", "might",
			"must", "shall", "not", "to"]
	}
};

// Returns "noun", "verb" or null when it cannot tell
function guessPos(before, lang) {
	const cues = POS_CUES[lang];
	if (!cues || !before) return null;
	const segment = before.toLowerCase().replace(/[’`´]/g, "'").split(/[.!?;:,()«»"]/).pop();
	const tokens = segment.match(/[\p{L}\p{N}]+'?/gu) || [];
	// Look at the two closest words, the closest one first
	for (const raw of tokens.slice(-2).reverse()) {
		const word = raw.replace(/'$/, "");
		if (/^\p{N}+$/u.test(word) || cues.noun.indexOf(word) !== -1) return "noun";
		if (cues.verb.indexOf(word) !== -1) return "verb";
	}
	return null;
}

// Part of speech of a section title ("Nom commun", "Verbe", "Noun"...)
function posOfTitle(title) {
	const t = title.toLowerCase();
	if (/\bverb|\bverbe|\bverbo|động từ/.test(t)) return "verb";
	if (/\bnoun|\bnom\b|sustantivo|substantivo|substantiv|danh từ/.test(t)) return "noun";
	return null;
}

// Follows the part of speech from heading to heading while reading the page
function makePosTracker() {
	let pos = null;
	let level = 0;
	return function (node) {
		const lvl = headingLevel(node);
		if (lvl > 0) {
			const p = posOfTitle(headingTitle(node));
			if (p) {
				pos = p;
				level = lvl;
			} else if (lvl <= level) {
				pos = null;
				level = 0;
			}
		}
		return pos;
	};
}

/* ---------- Splitting the Wiktionary page into sections (one per language) ---------- */

function headingLevel(el) {
	const tag = /^H([1-6])$/.exec(el.tagName);
	if (tag) return Number(tag[1]);
	const cls = el.className && String(el.className).match(/mw-heading(\d)/);
	return cls ? Number(cls[1]) : 0;
}

function headingTitle(el) {
	const clone = el.cloneNode(true);
	clone.querySelectorAll(".mw-editsection").forEach((n) => n.remove());
	return clone.textContent.trim();
}

function headingId(el) {
	const withId = el.querySelector("[id]");
	return (withId && withId.id) || el.id || "";
}

function parseEntry(html) {
	const doc = new DOMParser().parseFromString(html, "text/html");
	const container = doc.querySelector(".mw-parser-output") || doc.body;
	container.querySelectorAll(".mw-editsection, script").forEach((n) => n.remove());

	const sections = [];
	let current = { title: "", id: "", nodes: [] };
	sections.push(current);
	Array.from(container.children).forEach((el) => {
		if (headingLevel(el) === 2) {
			current = { title: headingTitle(el), id: headingId(el), nodes: [el] };
			sections.push(current);
		} else {
			current.nodes.push(el);
		}
	});

	// Content before the first language heading (table of contents, notices) is only kept when there are no language sections
	const withTitle = sections.filter((s) => s.title !== "" && s.nodes.length);
	if (withTitle.length > 0) return withTitle;
	return sections.filter((s) => s.nodes.length);
}

// Picks the section for the word's language (guessed from the page language), otherwise the first one
function pickSection(sections, edition, hint) {
	if (sections.length <= 1 || !hint) return 0;
	let name = "";
	try {
		name = new Intl.DisplayNames([edition], { type: "language" }).of(hint) || "";
	} catch (error) {
		name = "";
	}
	name = name.toLowerCase();
	const idx = sections.findIndex((s) => s.id.toLowerCase() === hint || (name && s.title.toLowerCase() === name));
	return idx === -1 ? 0 : idx;
}

/* ---------- "Plural of X", "participle of X"...: show the base word directly ---------- */

// Typical beginning of a plain inflected-form definition (fr, en, es, de, it, pt, vi). Avoids mistaking a real definition for a form.
const FORM_CUE_RE = new RegExp("^[\\s(\\[]*(?:" + [
	"pluriel", "singulier", "féminin", "masculin", "forme", "variante", "participe", "première", "deuxième", "troisième",
	"1re", "2e", "3e", "infinitif", "conjugaison", "gérondif", "impératif", "indicatif", "subjonctif", "conditionnel",
	"graphie", "orthographe", "accord", "contraction", "élision",
	"plural", "singular", "feminine", "masculine", "inflection", "form", "variant", "alternative", "simple past", "past",
	"third-person", "second-person", "first-person", "comparative", "superlative", "gerund", "participle", "genitive",
	"dative", "accusative", "nominative", "vocative", "obsolete spelling", "misspelling",
	"plural de", "femenino", "masculino", "forma", "participio", "primera", "segunda", "tercera", "gerundio",
	"plural von", "nominativ", "genitiv", "dativ", "akkusativ", "partizip", "imperativ", "konjugierte", "flexionsform", "gradform", "deklinierte",
	"plurale", "femminile", "maschile", "prima", "seconda", "terza",
	"feminino", "particípio", "primeira", "segunda", "terceira",
	"số nhiều", "dạng"
].join("|") + ")(?!\\p{L})", "iu");

// Returns the base words [{ name, pos }] if ALL the senses of the section are plain inflected forms, otherwise null
function findFormTargets(section) {
	const tracker = makePosTracker();
	const items = [];
	section.nodes.forEach((n) => {
		const pos = tracker(n);
		const lists = [];
		if (n.tagName === "OL") lists.push(n);
		else if (n.querySelectorAll) n.querySelectorAll("ol").forEach((ol) => lists.push(ol));
		lists.filter((ol) => !(ol.parentElement && ol.parentElement.closest("ol"))).forEach((ol) => {
			Array.from(ol.children).forEach((li) => {
				if (li.tagName === "LI") items.push({ li, pos });
			});
		});
	});
	if (items.length === 0) return null;

	const targets = [];
	for (const item of items) {
		const name = formTargetOf(item.li);
		if (!name) return null; // at least one real definition: this is not a plain inflected form
		if (!targets.some((x) => x.name.toLowerCase() === name.toLowerCase())) targets.push({ name, pos: item.pos });
	}
	return targets;
}

function formTargetOf(li) {
	const clone = li.cloneNode(true);
	clone.querySelectorAll("ul, dl, ol, .example, .h-usage-example").forEach((n) => n.remove());
	const text = clone.textContent.trim().replace(/\s+/g, " ");
	if (text.length === 0 || text.length > 200) return null;

	const marked = clone.querySelector(".form-of-definition, .form-of-definition-link") !== null;
	if (!marked && !FORM_CUE_RE.test(text)) return null;

	// The base word is the last link, and it ends the sentence ("... du verbe acter.")
	const links = Array.from(clone.querySelectorAll("a[href*=\"#input=\"]")).filter((a) => !a.classList.contains("new"));
	const link = links[links.length - 1];
	if (!link) return null;
	const linkText = link.textContent.trim();
	const tail = text.replace(/[\s.,;:!?)\]»"”]+$/, "");
	if (!linkText || !tail.endsWith(linkText)) return null;

	const href = link.getAttribute("href");
	const raw = href.slice(href.indexOf("#input=") + 7).split("#")[0];
	const target = safeDecode(raw).replace(/_/g, " ").trim();
	if (!target || target.indexOf(":") !== -1) return null;
	return target;
}

/* ---------- Loading ---------- */

async function loadEntry(keyword, edition, lower) {
	const candidates = [keyword];
	if (lower && keyword.toLowerCase() !== keyword) candidates.unshift(keyword.toLowerCase());

	let lastError;
	for (const candidate of candidates) {
		try {
			const html = await wiktionary(candidate, edition);
			return { keyword: candidate, from: null, sections: parseEntry(html), idx: 0 };
		} catch (error) {
			lastError = error;
		}
	}
	throw lastError;
}

async function loadWithForms(keyword, edition, lower, hint, depth = 0) {
	const entry = await loadEntry(keyword, edition, lower);
	entry.idx = pickSection(entry.sections, edition, hint);

	if (settings.followForms && depth < 2) {
		const targets = (findFormTargets(entry.sections[entry.idx]) || [])
			.filter((t) => t.name.toLowerCase() !== entry.keyword.toLowerCase())
			.slice(0, 3);
		if (targets.length > 0) {
			// A single base word: we may follow one more level; several: stop there
			const nextDepth = targets.length === 1 ? depth + 1 : 2;
			const loaded = await Promise.all(targets.map((t) => loadWithForms(t.name, edition, false, hint, nextDepth)
				.then((part) => {
					part.pos = t.pos; // noun or verb, taken from the heading ("Forme de verbe"...)
					return part;
				})
				.catch(() => null)));
			const parts = [];
			loaded.forEach((part) => {
				if (part && !parts.some((p) => p.keyword.toLowerCase() === part.keyword.toLowerCase())) parts.push(part);
			});
			if (parts.length === 1) {
				parts[0].from = entry.keyword; // remember the word that was originally searched
				return parts[0];
			}
			if (parts.length > 1) {
				entry.parts = parts;
				return entry;
			}
		}
	}
	return entry;
}

/* ---------- Display ---------- */

// "Synonyms" section titles (fr, en, es, de, it, pt, ru, vi, ja, zh)
const SYNONYM_RE = /synonym|sinonim|sinónim|sinônim|синоним|đồng nghĩa|類義|同义|同義/i;
const SYNONYM_LIMIT = 8; // number of synonyms shown in the compact view

function containsList(node) {
	return node.tagName === "OL" || (node.querySelector && node.querySelector("ol") !== null);
}

// For each element of the section: "main" (headings + definitions) or "extra" (etymology, translations, tables...)
function classifyNodes(nodes, preferredPos) {
	const kinds = nodes.map(() => "extra");
	const tracker = makePosTracker();
	const posAt = nodes.map((n) => tracker(n));

	function markRun(start, end) {
		// "Synonyms" section: heading + list, useful to understand a word
		if (headingLevel(nodes[start]) >= 3 && SYNONYM_RE.test(headingTitle(nodes[start]))) {
			kinds[start] = "main";
			for (let i = start + 1; i < end; i++) kinds[i] = "syn";
			return;
		}
		let hasList = false;
		for (let i = start; i < end; i++) {
			if (containsList(nodes[i])) hasList = true;
		}
		if (!hasList) return;
		let seenList = false;
		for (let i = start; i < end; i++) {
			const n = nodes[i];
			if (headingLevel(n) > 0) {
				kinds[i] = "main";
			} else if (containsList(n)) {
				kinds[i] = "main";
				seenList = true;
			} else if (n.tagName === "P" && !seenList) {
				kinds[i] = "main"; // the word's headline (gender, pronunciation...)
			}
		}
	}

	let start = 0;
	for (let i = 1; i <= nodes.length; i++) {
		if (i === nodes.length || headingLevel(nodes[i]) >= 2) {
			markRun(start, i);
			start = i;
		}
	}
	nodes.forEach((n, i) => {
		if (headingLevel(n) === 2) kinds[i] = "main";
	});

	// If the context says "noun" or "verb", set aside (under "Show more") the senses of the other part of speech
	if (preferredPos && nodes.some((n, i) => kinds[i] !== "extra" && posAt[i] === preferredPos)) {
		nodes.forEach((n, i) => {
			if (posAt[i] && posAt[i] !== preferredPos && headingLevel(n) !== 2 && kinds[i] !== "extra") {
				kinds[i] = "extra";
				kinds.posFiltered = true;
			}
		});
	}
	return kinds;
}

function renderView() {
	const result = $("result");
	result.textContent = "";
	result.classList.toggle("qd-compact", IS_EMBEDDED && !expanded);
	$("inputframe").value = view.keyword;

	const addBanner = (text) => {
		const banner = document.createElement("div");
		banner.className = "qd-banner";
		banner.textContent = text;
		result.appendChild(banner);
	};
	if (view.from) addBanner(`${msg("popup_redirected_from")} « ${view.from} »`);
	if (view.parts) addBanner(`${msg("popup_several_bases")} « ${view.keyword} »`);

	let blocks = view.parts ? view.parts.slice() : [view];
	let hasMore = false;

	// Several base words: the one matching the context comes first, the others are folded away
	const hideOtherParts = Boolean(view.parts && currentPos && blocks.some((b) => b.pos === currentPos));
	if (hideOtherParts) {
		blocks = blocks.filter((b) => b.pos === currentPos).concat(blocks.filter((b) => b.pos !== currentPos));
		hasMore = true;
	}
	const kindsList = blocks.map((b) => classifyNodes(b.sections[b.idx].nodes, currentPos));

	if (IS_EMBEDDED && !expanded && currentPos && (hideOtherParts || kindsList.some((k) => k.posFiltered))) {
		addBanner(`${msg("popup_context_guess")} ${msg(currentPos === "verb" ? "popup_pos_verb" : "popup_pos_noun")}`);
	}

	blocks.forEach((block, blockIndex) => {
		let container = result;
		if (view.parts) {
			container = document.createElement("div");
			container.className = "qd-part";
			if (hideOtherParts && block.pos !== currentPos) container.classList.add("qd-extra");
			const title = document.createElement("div");
			title.className = "qd-partitle";
			title.textContent = block.keyword;
			container.appendChild(title);
			result.appendChild(container);
		}

		// Tabs for the other languages of the word (off by default)
		if (!view.parts && settings.showLangTabs && block.sections.length > 1) {
			const tabs = document.createElement("div");
			tabs.className = "qd-tabs";
			block.sections.forEach((section, i) => {
				if (!section.title) return;
				const button = document.createElement("button");
				button.type = "button";
				button.className = "micro" + (i === block.idx ? " primary" : "");
				button.textContent = section.title;
				button.addEventListener("click", () => {
					block.idx = i;
					renderView();
				});
				tabs.appendChild(button);
			});
			container.appendChild(tabs);
		}

		const section = block.sections[block.idx];
		const kinds = kindsList[blockIndex];
		if (kinds.indexOf("extra") !== -1) hasMore = true;
		section.nodes.forEach((node, i) => {
			node.classList.toggle("qd-extra", kinds[i] === "extra");
			node.classList.toggle("qd-syn", kinds[i] === "syn");
			if (kinds[i] === "syn" && node.querySelectorAll("li").length > SYNONYM_LIMIT) hasMore = true;
			if (node.querySelector && node.querySelector("ol li ul, ol li dl")) hasMore = true;
			container.appendChild(node);
		});
	});

	if (IS_EMBEDDED && hasMore) {
		const bar = document.createElement("div");
		bar.className = "qd-morebar";
		const button = document.createElement("button");
		button.type = "button";
		button.className = "micro";
		if (settings.moreAction === "inline") {
			button.textContent = expanded ? msg("popup_less") : msg("popup_more");
			button.addEventListener("click", () => {
				expanded = !expanded;
				renderView();
			});
		} else {
			button.textContent = settings.moreAction === "sidebar" ? msg("popup_open_sidebar") : msg("popup_open_tab");
			button.addEventListener("click", () => openFull(settings.moreAction));
		}
		bar.appendChild(button);
		result.appendChild(bar);
	}

	// External links open in a new tab
	result.querySelectorAll("a[href]").forEach((a) => {
		if (a.hostname !== location.hostname) {
			a.target = "_blank";
			a.rel = "noopener noreferrer";
		}
	});

	$("main").scrollTo(0, 0);
}

function jumpToAnchor(id) {
	id = safeDecode(id);
	if (view) {
		for (const block of (view.parts || [view])) {
			const idx = block.sections.findIndex((s) => s.id === id || s.title === id.replace(/_/g, " "));
			if (idx !== -1) {
				block.idx = idx;
				renderView();
				return;
			}
		}
	}
	let el = document.getElementById(id);
	if (el && el.closest(".qd-extra") && !expanded && IS_EMBEDDED) {
		expanded = true;
		renderView();
		el = document.getElementById(id);
	}
	if (el) el.scrollIntoView();
}

async function applyResult(keyword, language, lower = false, jumpTo = null, before = "") {
	keyword = String(keyword).replace(/_/g, " ").trim();
	currentPos = settings.useContext ? guessPos(before, wordLangHint) : null;
	$("inputframe").value = keyword;

	const result = $("result");
	result.classList.remove("qd-compact");
	result.textContent = msg("popup_getting_result");
	const token = ++searchToken;

	try {
		if (keyword.length < 1) throw new Error("qd_error_text_too_short");
		if (keyword.length > 1500) throw new Error("qd_error_text_too_long");

		let response;
		try {
			response = { type: "wiktionary", entry: await loadWithForms(keyword, language, lower, wordLangHint) };
		} catch (error) {
			// Not in Wiktionary: fall back to machine translation
			response = { type: "gtranslate", text: await googleTranslate(keyword, language) };
		}
		if (token !== searchToken) return; // a more recent search has taken over

		if (response.type === "wiktionary") {
			view = response.entry;
			expanded = false;
			renderView();
			if (jumpTo) jumpToAnchor(jumpTo);
		} else {
			view = null;
			const div = document.createElement("div");
			div.id = "googletranslate";
			div.textContent = response.text;
			result.textContent = "";
			result.appendChild(div);
		}
	} catch (error) {
		if (error.message == "qd_error_text_too_short") {
			result.textContent = `${msg("popup_error_text_too_short")} (${error})`;
		} else if (error.message == "qd_error_text_too_long") {
			result.textContent = `${msg("popup_error_text_too_long")} (${error})`;
		} else if (error.message == "qd_error_unvailable") {
			result.textContent = `${msg("popup_error_unavailable")} (${error})`;
		} else {
			result.textContent = `${msg("popup_error_unknown")} (${error})`;
		}
	}
}

/* ---------- Open the full entry (sidebar or tab) ---------- */

async function openFull(mode) {
	const text = view ? (view.from || view.keyword) : $("inputframe").value;
	const lang = getCurrentLanguage();

	if (mode === "sidebar" && browser.sidebarAction) {
		try {
			// open() must be called straight from the click: do not await anything before it, store the request afterwards
			const opening = browser.sidebarAction.open();
			await browser.storage.local.set({ pendingQuery: { text, lang, hint: wordLangHint, before: contextBefore, t: Date.now() } });
			await opening;
			return;
		} catch (error) {
			// fall back to a tab
		}
	}
	const url = browser.runtime.getURL("/main.html")
		+ `#input=${encodeURIComponent(text)}&lang=${encodeURIComponent(lang)}` + (wordLangHint ? `&hint=${wordLangHint}` : "")
		+ (contextBefore ? `&before=${encodeURIComponent(contextBefore)}` : "");
	browser.tabs.create({ url });
}

function runPending(pending) {
	if (!pending || pending.t === lastPendingTime) return;
	lastPendingTime = pending.t;
	if (pending.lang) setCurrentLanguage(pending.lang);
	wordLangHint = pending.hint || "";
	contextBefore = pending.before || "";
	applyResult(pending.text, getCurrentLanguage(), true, null, pending.before || "");
}

/* ---------- Languages ---------- */

function getCurrentLanguage() {
	return sessionStorage.getItem("currentLanguage");
}

function setCurrentLanguage(lang) {
	if (!lang) return;
	sessionStorage.setItem("currentLanguage", lang);
	$("primlang").classList.toggle("primary", lang === langs.prim);
	$("secolang").classList.toggle("primary", lang === langs.seco);
}

async function submitHandle(event) {
	if (event) event.preventDefault();
	applyResult($("inputframe").value, getCurrentLanguage(), false);
}

async function applySavedData() {
	const savedData = await getSavedData();
	settings = { moreAction: savedData.moreAction, followForms: savedData.followForms, showLangTabs: savedData.showLangTabs, useContext: savedData.useContext };
	langs = { prim: savedData.primLang, seco: savedData.secoLang };

	// Interface scale
	document.documentElement.style.fontSize = savedData.appearanceScale + "%";

	const primLangButton = $("primlang");
	const secoLangButton = $("secolang");
	primLangButton.textContent = savedData.primLang;
	if (savedData.secoLang == "") {
		secoLangButton.textContent = "n/a";
		secoLangButton.setAttribute("disabled", "disabled");
	} else {
		secoLangButton.textContent = savedData.secoLang;
	}

	setCurrentLanguage(savedData.primLang);

	[[primLangButton, savedData.primLang], [secoLangButton, savedData.secoLang]].forEach(([button, lang]) => {
		button.addEventListener("click", function () {
			setCurrentLanguage(lang);
			if ($("inputframe").value != "") submitHandle();
		});
	});
}

/* ---------- Size of the small popup ---------- */

function setupEmbedded() {
	document.body.classList.add("qd-embedded");

	// Tell the host page how much height the content needs
	let pending = false;
	const post = () => {
		pending = false;
		const height = $("header").offsetHeight + $("result").offsetHeight + 2;
		window.parent.postMessage({ type: "qd_resize", height }, "*");
	};
	const schedule = () => {
		if (pending) return;
		pending = true;
		requestAnimationFrame(post);
	};
	new ResizeObserver(schedule).observe($("result"));
	new ResizeObserver(schedule).observe($("header"));

	// Esc closes the popup (the host page cannot see keys typed while this frame has focus)
	window.addEventListener("keydown", (event) => {
		if (event.key === "Escape") window.parent.postMessage({ type: "qd_close" }, "*");
	}, true);

	// Take keyboard focus explicitly: "autofocus" is not reliable inside an iframe
	window.focus();
	$("inputframe").focus({ preventScroll: true });
}

function parseHash() {
	const params = {};
	window.location.hash.substr(1).split("#")[0].split("&").forEach((part) => {
		const i = part.indexOf("=");
		if (i > 0) params[part.slice(0, i)] = safeDecode(part.slice(i + 1));
	});
	return params;
}

async function init() {
	await applySavedData();

	$("searchform").addEventListener("submit", submitHandle);

	// Suggestions while typing
	$("inputframe").addEventListener("keyup", async function (event) {
		if (!$("suggestions")) {
			const sugDataList = document.createElement("datalist");
			sugDataList.setAttribute("id", "suggestions");
			$("sugwarp").appendChild(sugDataList);
		}
		const code = event.keyCode;

		if (event.keyCode == 13 || code < 48 || code > 90) {
			// Enter, or a key that is neither a letter nor a digit
			$("sugwarp").removeChild($("suggestions"));
		} else {
			const suggestionsElement = $("suggestions");
			suggestionsElement.textContent = "";
			try {
				const suggestionsResult = await getWiktionarySuggestions($("inputframe").value, getCurrentLanguage());
				suggestionsResult.forEach(function (item) {
					const suggest = document.createElement("option");
					suggest.setAttribute("value", item);
					suggestionsElement.appendChild(suggest);
				});
			} catch (error) {
				if ($("suggestions")) $("sugwarp").removeChild($("suggestions"));
			}
		}
	});

	// Click on a link in the result: search without reloading the page
	$("result").addEventListener("click", function (event) {
		const a = event.target.closest("a");
		if (!a || a.hostname !== location.hostname) return;
		const href = a.getAttribute("href") || "";
		const idx = href.indexOf("#input=");
		event.preventDefault();
		if (idx !== -1) {
			const parts = href.slice(idx + 7).split("#");
			applyResult(safeDecode(parts[0]), getCurrentLanguage(), false, parts[1] || null);
		} else if (a.hash) {
			jumpToAnchor(a.hash.substr(1));
		}
	});

	$("totop").addEventListener("click", function () {
		$("main").scrollTo(0, 0);
	});

	if (IS_EMBEDDED) {
		setupEmbedded();
	} else {
		let tab;
		try {
			tab = await browser.tabs.getCurrent();
		} catch (error) {
			tab = undefined;
		}
		isSidebar = tab === undefined;
	}

	if (isSidebar) {
		// Search requested from the page (quick button, hotkey, context menu)
		browser.runtime.onMessage.addListener(function (request) {
			if (!request || request.type !== "search_for_meaning") return;
			return browser.windows.getCurrent().then(function (currentWindow) {
				if (!currentWindow.focused) return false;
				wordLangHint = request.hint || "";
				contextBefore = request.before || "";
				applyResult(request.text, getCurrentLanguage(), true, null, contextBefore);
				return true;
			});
		});

		// Search requested from the small popup ("Show more" → sidebar)
		browser.storage.onChanged.addListener(function (changes, area) {
			if (area !== "local" || !changes.pendingQuery || !changes.pendingQuery.newValue) return;
			browser.storage.local.remove("pendingQuery");
			runPending(changes.pendingQuery.newValue);
		});
		const stored = await browser.storage.local.get("pendingQuery");
		if (stored.pendingQuery && Date.now() - stored.pendingQuery.t < 10000) {
			browser.storage.local.remove("pendingQuery");
			runPending(stored.pendingQuery);
		}
	}

	// Search passed in the address (#input=word&lang=fr&hint=en)
	const params = parseHash();
	if (params.hint) wordLangHint = params.hint;
	if (params.before) contextBefore = params.before;
	if (params.lang) setCurrentLanguage(params.lang);
	if (params.input) applyResult(params.input, getCurrentLanguage(), true, null, contextBefore);
}

document.addEventListener("DOMContentLoaded", function () {
	init();
});
