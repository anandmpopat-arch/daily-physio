# Daily Physio

A small web app that walks through a daily set of physiotherapy exercises, hands-free: tap Start once and
follow the voice, sounds and diagrams to the end. Made for one person's own use. It is not medical advice.

- Plain HTML, CSS and JavaScript. No framework, no build step, no accounts, no server.
- Everything you enter stays on your device.
- Add it to the Home Screen of an iPhone or iPad from Safari. It then works offline.

## Publishing a change

    node tools/release.mjs https://USERNAME.github.io/daily-physio/

This refreshes the version number in `sw.js`, which is what tells installed copies to update. Then push to `main`.

`tools/make_sounds.py` rebuilds the spoken cues and tones, and `tools/make_images.mjs` the icons and splash screens.

## Credits

Spoken cues were made with [Piper](https://github.com/OHF-Voice/piper1-gpl) and its `en_GB-cori-high` voice, trained on
public domain LibriVox recordings.
