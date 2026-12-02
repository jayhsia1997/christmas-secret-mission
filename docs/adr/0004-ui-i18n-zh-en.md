# UI i18n: Traditional Chinese and English

Product UI strings use `react-i18next` with `zh-Hant` and `en`. Default locale follows the browser (`zh*` → zh-Hant, else en), with a manual toggle that persists. Host-authored free text (custom Mission edits, Prize names) is shown as entered and is not machine-translated. Seed Mission copy is bilingual in data (`description_zh` / `description_en`) and picked by the active UI locale.
