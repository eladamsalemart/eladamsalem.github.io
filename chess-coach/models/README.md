# Maia weights (human-like opponent)

`maia-1100.bin`, `maia-1500.bin`, `maia-1900.bin` are the Maia chess networks
(R. McIlroy-Young, S. Sen, J. Kleinberg, A. Anderson, *Aligning Superhuman AI with Human Behavior: Chess as a Model System*, KDD 2020),
trained on Lichess games of players rated 1100–1199, 1500–1599 and 1900–1999.

- Source: https://github.com/CSSLab/maia-chess — licensed under the **GNU GPL v3.0**.
- Converted from the lc0 ONNX export with `../tools/maia_export.py`: same weights stored as fp16, policy head only
  (the value head is dropped because the app's own engine judges positions).
- Run in the browser by `../js/maia.js` (plain JavaScript forward pass).
