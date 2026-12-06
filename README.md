# Quick Dictionary (fork 2.1)

A Firefox extension: select a word on any web page to see its definition
(from Wiktionary) in a small popup near the text or in the sidebar. You can
configure two Wiktionary languages and switch between them with one click.
When a word is not in Wiktionary, it falls back to machine translation.

This is a fork of [quick-dictionary](https://github.com/tranxuanthang/quick-dictionary)
by **tranxuanthang**, which is no longer maintained. All credit for the original
extension goes to the original author.

## Features

- Quick button above the selection, hotkey (`Ctrl+E`, `Command+E` on macOS) and right-click menu.
- Two configurable Wiktionary languages, switchable from the popup.
- Search box with suggestions, links between entries without leaving the popup.
- Sidebar view (full entry) and small popup (compact entry).

## What's new in 2.1

- The popup always stays inside the screen, opens above the text when there is no room below, and fits its content (the height in the options is now a maximum).
- Compact view (definitions and synonyms only) with a "Show more" button. The button can expand in place, open the sidebar or open a tab (option).
- Inflected forms ("plural of X", "participle of X"...) show the base word directly. When a form points to several words (e.g. French "actions" = *action* + *acter*), all of them are shown.
- The words before the selection are used to guess noun or verb (French and English); the other reading stays under "Show more". Can be turned off.
- Optional tabs for the other languages of a word (off by default).
- Optional: a double-click on a word opens the popup directly (off by default).
- Esc closes the popup, the dark overlay is gone, refreshed look.
- On first install, the options page opens with the Wiktionary languages pre-filled from the browser language (interface language first, then preferred page languages). Nothing opens on updates. Three-letter codes such as `fil` are supported.
- Bug fixes: words containing `&`, `#` or `%`, hotkey without a selection, stale results overwriting a newer search.
- Added a French translation and completed the Vietnamese one. The page of the original author is no longer opened on install. Code comments are in English.

The full list is in [CHANGELOG.md](CHANGELOG.md), in English, French and Vietnamese.

## Options

Open the extension options to set: the two languages, the quick button, the popup size
(width, and maximum height), what the "Show more" button does, whether inflected forms
open the base word, whether a double-click opens the popup, whether other-language tabs are shown, and whether the context is used
to guess noun or verb. Settings saved by an older version keep their old popup size
(360x240) until you change them.

## Try it

Firefox → `about:debugging#/runtime/this-firefox` → "Load Temporary Add-on..." → pick `manifest.json`.

The extension stays on Manifest V2 because the Firefox sidebar (`sidebar_action`) needs it.

## License

GNU GPLv3, see [LICENSE](LICENSE). Modified versions must stay under the same license.
