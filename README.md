# qr.cyberhub.am

Static, client-side QR code generator for [CyberHUB](https://cyberhub.am), available in Armenian and English:

- **URL / Website** (`index.html`, `index-en.html`) — auto-normalizes `https://` and validates web links.
- **vCard** (`vcard.html`, `vcard-en.html`) — generates UTF-8 `vCard 3.0` contact cards.
- **Wi-Fi** (`wifi.html`, `wifi-en.html`) — generates `WIFI:` network access codes (`WPA/WPA2/WPA3`, `WEP`, or open networks, plus hidden SSIDs).
- **Text** (`text.html`, `text-en.html`) — encodes multiline plain text and notes.

### Features
- **100% browser-based:** Input links, contacts, Wi-Fi credentials, and text never leave the user's device.
- **Reliable scanning:** Outputs crisp, pixel-aligned PNGs (`200`, `300`, `500`, `1000 px`) with a 4-module white quiet zone and full UTF-8 support (Armenian, URLs, emojis).
- **Zero build step:** Plain HTML, shared CyberHUB `style.css`, and vendored `qrcodejs`.
