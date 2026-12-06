# Changelog

[English](#english) · [Français](#français) · [Tiếng Việt](#tiếng-việt)

---

## English

### 2.1.0

Fork of quick-dictionary by tranxuanthang (no longer maintained).

**Popup**
- Always stays inside the screen; opens above the selection when there is no room below.
- Height fits the content. The height set in the options is now a maximum. New defaults: 480 wide, 520 high at most.
- No more dark overlay over the page; rounded corners and a shadow instead.
- `Esc` closes the popup.

**Content**
- Compact view: only definitions and synonyms (8 at most). A "Show more" button reveals the rest.
- "Show more" can expand in place, open the sidebar or open a new tab (option).
- Inflected forms ("plural of X", "participle of X"...) open the base word directly (option). If several base words exist (French "actions" = *action* + *acter*), all are shown.
- The two words before the selection are used to guess noun or verb (French and English). The matching reading is shown first, the other one is folded under "Show more". A short notice says what was chosen (option).
- Tabs for the other languages of a word (French / English...), off by default (option).
- Double-click on a word opens the popup directly, without the quick button (option, off by default). Ignored inside text fields and on words without letters.

**First run**
- On first install, the options page opens so the user can check the Wiktionary languages. They are pre-filled from the browser: interface language first, then preferred page languages. A welcome note is shown once. Nothing opens on updates.
- Three-letter language codes (e.g. `fil`) are no longer cut to two letters.

**Fixes**
- Words containing `&`, `#` or `%` no longer break the search.
- The hotkey works when nothing is selected.
- `Esc` closes the popup even if you never clicked inside it: the popup takes keyboard focus by itself, and the key is also caught at the window level.
- An old, slow result can no longer overwrite a newer search.
- Lowercase lookup first for selected text, then the exact text.

**Project**
- French translation added, Vietnamese translation completed.
- The author's page is no longer opened on install or update.
- Code comments and README are in English.
- Still Manifest V2 (needed for the Firefox sidebar).

---

## Français

### 2.1.0

Fork de quick-dictionary de tranxuanthang (qui n'est plus maintenu).

**Fenêtre rapide**
- Reste toujours dans l'écran ; s'ouvre au-dessus de la sélection s'il n'y a pas de place en dessous.
- La hauteur s'adapte au contenu. La hauteur réglée dans les options devient un maximum. Nouvelles valeurs par défaut : 480 de large, 520 de haut au maximum.
- Plus de voile sombre sur la page : coins arrondis et ombre à la place.
- `Échap` ferme la fenêtre.

**Contenu**
- Vue compacte : seulement les définitions et les synonymes (8 au maximum). Un bouton « Voir plus » affiche le reste.
- « Voir plus » peut déplier sur place, ouvrir le panneau latéral ou ouvrir un nouvel onglet (option).
- Les formes fléchies (« pluriel de X », « participe de X »…) ouvrent directement le mot de base (option). S'il y en a plusieurs (« actions » = *action* + *acter*), tous sont affichés.
- Les deux mots avant la sélection servent à deviner nom ou verbe (français et anglais). Le sens correspondant s'affiche en premier, l'autre est replié sous « Voir plus ». Un court bandeau indique ce qui a été choisi (option).
- Onglets des autres langues d'un mot (Français / Anglais…), désactivés par défaut (option).
- Le double-clic sur un mot ouvre directement la fenêtre rapide, sans passer par le bouton rapide (option, désactivée par défaut). Ignoré dans les champs de texte et sur les mots sans lettre.

**Premier lancement**
- À la première installation, la page d'options s'ouvre pour vérifier les langues du Wiktionnaire. Elles sont préremplies d'après le navigateur : langue de l'interface d'abord, puis langues de lecture des pages. Un message de bienvenue s'affiche une seule fois. Rien ne s'ouvre lors des mises à jour.
- Les codes de langue à trois lettres (ex. `fil`) ne sont plus tronqués à deux lettres.

**Corrections**
- Les mots contenant `&`, `#` ou `%` ne cassent plus la recherche.
- Le raccourci clavier fonctionne quand rien n'est sélectionné.
- `Échap` ferme la fenêtre même sans avoir cliqué dedans : la fenêtre prend elle-même le focus clavier, et la touche est aussi interceptée au niveau de la fenêtre du navigateur.
- Un ancien résultat lent ne peut plus écraser une recherche plus récente.
- Pour un texte sélectionné, recherche d'abord en minuscules, puis le texte exact.

**Projet**
- Traduction française ajoutée, traduction vietnamienne complétée.
- La page de l'auteur n'est plus ouverte à l'installation ni à la mise à jour.
- Commentaires du code et README en anglais.
- Toujours en Manifest V2 (nécessaire pour le panneau latéral de Firefox).

---

## Tiếng Việt

### 2.1.0

Bản fork của quick-dictionary (tác giả tranxuanthang), do dự án gốc không còn được duy trì.

**Popup nhanh**
- Luôn nằm trong màn hình; mở phía trên phần đã chọn nếu phía dưới không đủ chỗ.
- Chiều dài tự điều chỉnh theo nội dung. Giá trị trong cài đặt giờ là mức tối đa. Mặc định mới: rộng 480, dài tối đa 520.
- Bỏ lớp phủ tối trên trang; thay bằng góc bo tròn và đổ bóng.
- Nhấn `Esc` để đóng popup.

**Nội dung**
- Chế độ xem gọn: chỉ hiện định nghĩa và từ đồng nghĩa (tối đa 8). Nút "Xem thêm" hiện phần còn lại.
- "Xem thêm" có thể mở rộng ngay trong popup, mở thanh bên hoặc mở tab mới (tùy chọn).
- Với các dạng biến cách ("số nhiều của X", "phân từ của X"...), hiển thị thẳng từ gốc (tùy chọn). Nếu có nhiều từ gốc (tiếng Pháp "actions" = *action* + *acter*), hiển thị tất cả.
- Dùng hai từ đứng trước phần đã chọn để đoán danh từ hay động từ (tiếng Pháp và tiếng Anh). Nghĩa phù hợp hiện trước, nghĩa còn lại nằm dưới "Xem thêm". Một dòng thông báo ngắn cho biết đã chọn gì (tùy chọn).
- Tab cho các ngôn ngữ khác của một từ (tiếng Pháp / tiếng Anh...), mặc định tắt (tùy chọn).
- Nhấp đúp vào một từ để mở thẳng Popup Nhanh, không cần nút nhanh (tùy chọn, mặc định tắt). Bỏ qua trong ô nhập văn bản và với từ không có chữ cái.

**Lần chạy đầu tiên**
- Khi cài đặt lần đầu, trang tùy chọn tự mở để kiểm tra ngôn ngữ Wiktionary. Các ngôn ngữ được điền sẵn theo trình duyệt: ngôn ngữ giao diện trước, sau đó đến ngôn ngữ ưu tiên của trang web. Lời chào chỉ hiện một lần. Không mở gì khi cập nhật.
- Mã ngôn ngữ 3 ký tự (vd. `fil`) không còn bị cắt còn 2 ký tự.

**Sửa lỗi**
- Từ chứa `&`, `#` hoặc `%` không còn làm hỏng tìm kiếm.
- Phím tắt hoạt động khi chưa chọn văn bản nào.
- `Esc` đóng popup ngay cả khi chưa nhấp vào bên trong: popup tự nhận tiêu điểm bàn phím, và phím này cũng được bắt ở cấp cửa sổ.
- Kết quả cũ, chậm không còn ghi đè lên lần tìm mới hơn.
- Với văn bản được chọn, tra chữ thường trước, rồi mới đến đúng văn bản gốc.

**Dự án**
- Thêm bản dịch tiếng Pháp, bổ sung bản dịch tiếng Việt.
- Không còn tự mở trang của tác giả khi cài đặt hoặc cập nhật.
- Chú thích trong mã nguồn và README bằng tiếng Anh.
- Vẫn dùng Manifest V2 (cần cho thanh bên của Firefox).
