# The other music sets

Original music by **Static Music**, a friend of the game's owner, used with permission. **It is not under the repo's MIT license**: do not reuse it elsewhere.
The credit is `CREDIT` in `src/audio/music.js`: the sound mix panel and the menu's credit line show it.

Two sets: this folder (parts of the two songs that no voice was found in; the other three have voices, some buried in the mix: check the
non-repeating part of a recording too, not only the whole mix) and `../lime/` (all cut from one song; its workshop piece is `second/shop`).
One file per place: `menu`, `walk` (set-up area and the great day's scene), `shop` (workshop), `air` (flying), `race` (competitions), `landing` (played once after touchdown).
To swap a piece: replace the file, set its loop points in `SETS` in `src/audio/music.js`, then `npm run site-cards`. Keep the files at about
-18 LUFS and 112 kbit/s, like the first set, and let a looped file run on for a second past its loop's end.
