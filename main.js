"use strict";

import { getSavedData } from "./utils.js";

const IS_EMBEDDED = window.parent !== window; // vrai quand on est dans la petite fenêtre
let isSidebar = false;
let settings = { moreAction: "inline", followForms: true, showLangTabs: false };
let langs = { prim: "", seco: "" };
let wordLangHint = ""; // langue de la page où le mot a été sélectionné (aide à choisir la bonne section)
let view = null; // résultat Wiktionary affiché : { keyword, from, sections, idx }
let expanded = false; // vue détaillée (dans la petite fenêtre)
let searchToken = 0;
let lastPendingTime = 0;

const $ = (id) => document.getElementById(id);
const msg = (key) => browser.i18n.getMessage(key);

function safeDecode(text) {
	try {
		return decodeURIComponent(text);
	} catch (error) {
		return text;
	}
}

/* ---------- Récupération des données ---------- */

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

/* ---------- Découpage de la page Wiktionary en sections (une par langue) ---------- */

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

	// Le contenu avant le premier titre de langue (sommaire, bandeaux) n'est gardé que s'il n'y a pas de sections
	const withTitle = sections.filter((s) => s.title !== "" && s.nodes.length);
	if (withTitle.length > 0) return withTitle;
	return sections.filter((s) => s.nodes.length);
}

// Choisit la section de la langue du mot (déduite de la langue de la page), sinon la première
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

/* ---------- « Pluriel de X », « participe de X »… : on affiche directement le mot de base ---------- */

// Début de phrase typique d'une simple forme (fr, en, es, de, it, pt, vi). Évite de confondre avec un vrai sens.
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

// Retourne la liste des mots de base si TOUS les sens de la section sont de simples formes, sinon null
function findFormTargets(section) {
	const lists = [];
	section.nodes.forEach((n) => {
		if (n.tagName === "OL") lists.push(n);
		else if (n.querySelectorAll) n.querySelectorAll("ol").forEach((ol) => lists.push(ol));
	});
	const topLists = lists.filter((ol) => !(ol.parentElement && ol.parentElement.closest("ol")));
	const items = [];
	topLists.forEach((ol) => {
		Array.from(ol.children).forEach((li) => {
			if (li.tagName === "LI") items.push(li);
		});
	});
	if (items.length === 0) return null;

	const targets = [];
	for (const li of items) {
		const t = formTargetOf(li);
		if (!t) return null; // au moins un vrai sens : ce n'est pas une simple forme
		if (!targets.some((x) => x.toLowerCase() === t.toLowerCase())) targets.push(t);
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

	// Le mot de base est le dernier lien, et il termine la phrase (« … du verbe acter. »)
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

/* ---------- Chargement ---------- */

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
			.filter((t) => t.toLowerCase() !== entry.keyword.toLowerCase())
			.slice(0, 3);
		if (targets.length > 0) {
			// Un seul mot de base : on peut encore suivre un cran de plus ; plusieurs : on s'arrête là
			const nextDepth = targets.length === 1 ? depth + 1 : 2;
			const loaded = await Promise.all(targets.map((t) => loadWithForms(t, edition, false, hint, nextDepth).catch(() => null)));
			const parts = [];
			loaded.forEach((part) => {
				if (part && !parts.some((p) => p.keyword.toLowerCase() === part.keyword.toLowerCase())) parts.push(part);
			});
			if (parts.length === 1) {
				parts[0].from = entry.keyword; // on se souvient du mot cherché au départ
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

/* ---------- Affichage ---------- */

// Titres de sections « synonymes » (fr, en, es, de, it, pt, ru, vi, ja, zh)
const SYNONYM_RE = /synonym|sinonim|sinónim|sinônim|синоним|đồng nghĩa|類義|同义|同義/i;
const SYNONYM_LIMIT = 8; // nombre de synonymes montrés dans la vue compacte

function containsList(node) {
	return node.tagName === "OL" || (node.querySelector && node.querySelector("ol") !== null);
}

// Pour chaque élément de la section : "main" (titres + définitions) ou "extra" (étymologie, traductions, tableaux…)
function classifyNodes(nodes) {
	const kinds = nodes.map(() => "extra");

	function markRun(start, end) {
		// Section « Synonymes » : titre + liste, utiles pour comprendre un mot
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
				kinds[i] = "main"; // la ligne de présentation du mot (genre, prononciation…)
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

	const blocks = view.parts || [view];
	let hasMore = false;

	blocks.forEach((block) => {
		let container = result;
		if (view.parts) {
			container = document.createElement("div");
			container.className = "qd-part";
			const title = document.createElement("div");
			title.className = "qd-partitle";
			title.textContent = block.keyword;
			container.appendChild(title);
			result.appendChild(container);
		}

		// Onglets des autres langues du mot (désactivés par défaut)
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
		const kinds = classifyNodes(section.nodes);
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

	// Liens externes dans un nouvel onglet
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

async function applyResult(keyword, language, lower = false, jumpTo = null) {
	keyword = String(keyword).replace(/_/g, " ").trim();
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
			// Pas dans Wiktionary : on tente une traduction automatique
			response = { type: "gtranslate", text: await googleTranslate(keyword, language) };
		}
		if (token !== searchToken) return; // une recherche plus récente a pris le relais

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

/* ---------- Ouvrir la version complète (panneau latéral ou onglet) ---------- */

async function openFull(mode) {
	const text = view ? (view.from || view.keyword) : $("inputframe").value;
	const lang = getCurrentLanguage();

	if (mode === "sidebar" && browser.sidebarAction) {
		try {
			// open() doit être appelé directement depuis le clic : on ne l'attend pas avant d'enregistrer la demande
			const opening = browser.sidebarAction.open();
			await browser.storage.local.set({ pendingQuery: { text, lang, hint: wordLangHint, t: Date.now() } });
			await opening;
			return;
		} catch (error) {
			// on retombe sur l'onglet
		}
	}
	const url = browser.runtime.getURL("/main.html")
		+ `#input=${encodeURIComponent(text)}&lang=${encodeURIComponent(lang)}` + (wordLangHint ? `&hint=${wordLangHint}` : "");
	browser.tabs.create({ url });
}

function runPending(pending) {
	if (!pending || pending.t === lastPendingTime) return;
	lastPendingTime = pending.t;
	if (pending.lang) setCurrentLanguage(pending.lang);
	wordLangHint = pending.hint || "";
	applyResult(pending.text, getCurrentLanguage(), true);
}

/* ---------- Langues ---------- */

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
	settings = { moreAction: savedData.moreAction, followForms: savedData.followForms, showLangTabs: savedData.showLangTabs };
	langs = { prim: savedData.primLang, seco: savedData.secoLang };

	// Échelle de l'interface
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

/* ---------- Taille de la petite fenêtre ---------- */

function setupEmbedded() {
	document.body.classList.add("qd-embedded");

	// On indique à la page la hauteur dont le contenu a besoin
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

	document.addEventListener("keydown", (event) => {
		if (event.key === "Escape") window.parent.postMessage({ type: "qd_close" }, "*");
	});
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

	// Suggestions pendant la frappe
	$("inputframe").addEventListener("keyup", async function (event) {
		if (!$("suggestions")) {
			const sugDataList = document.createElement("datalist");
			sugDataList.setAttribute("id", "suggestions");
			$("sugwarp").appendChild(sugDataList);
		}
		const code = event.keyCode;

		if (event.keyCode == 13 || code < 48 || code > 90) {
			// Entrée ou touche qui n'est ni une lettre ni un chiffre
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

	// Clic sur un lien du résultat : on cherche sans recharger la page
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
		// Recherche demandée depuis la page (bouton rapide, raccourci, menu)
		browser.runtime.onMessage.addListener(function (request) {
			if (!request || request.type !== "search_for_meaning") return;
			return browser.windows.getCurrent().then(function (currentWindow) {
				if (!currentWindow.focused) return false;
				wordLangHint = request.hint || "";
				applyResult(request.text, getCurrentLanguage(), true);
				return true;
			});
		});

		// Recherche demandée depuis la petite fenêtre (« Voir plus » → panneau latéral)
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

	// Recherche passée dans l'adresse (#input=mot&lang=fr&hint=en)
	const params = parseHash();
	if (params.hint) wordLangHint = params.hint;
	if (params.lang) setCurrentLanguage(params.lang);
	if (params.input) applyResult(params.input, getCurrentLanguage(), true);
}

document.addEventListener("DOMContentLoaded", function () {
	init();
});
