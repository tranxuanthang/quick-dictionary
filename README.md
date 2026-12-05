# quick-dictionary (fork 2.1)

Extension Firefox : sélectionnez un mot sur une page web pour voir sa définition
(Wiktionnaire) dans une petite fenêtre ou dans le panneau latéral. Plusieurs
langues de Wiktionnaire peuvent être configurées et on passe de l'une à l'autre
en un clic.

Fork de [quick-dictionary](https://github.com/tranxuanthang/quick-dictionary)
de **tranxuanthang**, qui n'est plus maintenu. Licence **GPLv3** (voir `LICENSE`) :
les modifications restent sous la même licence.

## Changements de la version 2.1

- La fenêtre rapide reste toujours dans l'écran et s'ouvre au-dessus du texte s'il n'y a pas de place en dessous.
- Sa hauteur s'adapte au contenu (la hauteur réglée dans les options devient un maximum).
- Vue compacte (définitions seulement) avec un bouton « Voir plus », dont l'action se règle dans les options : déplier sur place, ouvrir le panneau latéral ou ouvrir un onglet.
- Les synonymes s'affichent dans la vue compacte (8 au maximum, tous en vue dépliée).
- Option : onglets des autres langues du mot (Français / Anglais…), désactivés par défaut. La langue de la page sert à choisir la section affichée.
- « Pluriel de X », « participe de X »… : la définition de X s'affiche directement (désactivable). Si une forme renvoie à plusieurs mots (ex. « actions » = action + acter), tous sont affichés.
- Fermeture avec Échap, plus de voile sombre sur la page, apparence rafraîchie.
- Corrections : mots contenant `&`, `#` ou `%`, raccourci clavier sans sélection, résultats périmés qui écrasaient une recherche plus récente.
- Ajout du français ; l'ouverture du site de l'auteur à l'installation a été retirée.

## Installer pour tester

Firefox → `about:debugging#/runtime/this-firefox` → « Charger un module complémentaire temporaire » → choisir `manifest.json`.
