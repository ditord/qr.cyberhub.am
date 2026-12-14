// QR code generator for URL, vCard, Wi-Fi, and plain text.
// Runs entirely in the browser with qrcodejs (vendor/qrcodejs).
// Updates as you type; Download saves a crisp PNG at the exact chosen pixel size
// with at least a 4-module white quiet-zone border.

const lang = document.documentElement.lang === "hy" ? "hy" : "en";

const MSG = {
  en: {
    empty: "Your QR code will appear here",
    tooLong: "That content is too long for a QR code.",
    badUrl: "Enter a valid website URL (e.g. cyberhub.am).",
    badEmail: "Enter a valid email address.",
    showPassword: "Show password",
    hidePassword: "Hide password",
  },
  hy: {
    empty: "QR կոդը կհայտնվի այստեղ",
    tooLong: "Տվյալները չափազանց երկար են QR կոդի համար։",
    badUrl: "Մուտքագրեք կայքի վավեր հղում (օր․ cyberhub.am)։",
    badEmail: "Մուտքագրեք վավեր էլ․ փոստի հասցե։",
    showPassword: "Ցույց տալ գաղտնաբառը",
    hidePassword: "Թաքցնել գաղտնաբառը",
  },
}[lang];

const form = document.getElementById("qr-form"),
      preview = document.getElementById("qr-preview"),
      download = document.getElementById("qr-download"),
      error = document.getElementById("qr-error"),
      qrType = form.dataset.qrType || "url";

const QUIET_ZONE = 4; // modules of white border, per the QR spec

let timer;

function selectedSize() {
  return parseInt(form.querySelector('input[name="size"]:checked').value, 10);
}

function val(id) {
  const el = document.getElementById(id);
  return el ? el.value : "";
}

// Auto-prepends https:// if no scheme is given; returns null if not a valid web URL.
function normalizeWebUrl(raw) {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

  let candidate = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    candidate = trimmed;
  } else if (
    /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ||
    /^(javascript|data|vbscript|file|mailto|tel):/i.test(trimmed)
  ) {
    return null;
  } else {
    candidate = "https://" + trimmed;
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;

  const host = parsed.hostname;
  if (!host) return null;

  // Allow bracketed IPv6, dotted IPv4, or domain names with a valid TLD.
  if (host.startsWith("[") && host.endsWith("]")) return candidate;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const octetsOk = host.split(".").every((n) => Number(n) <= 255);
    return octetsOk ? candidate : null;
  }
  if (host.startsWith(".") || host.endsWith(".") || host.includes("..")) return null;
  const parts = host.split(".");
  if (parts.length < 2) return null;
  const tld = parts[parts.length - 1];
  if (tld.length < 2 || /^\d+$/.test(tld)) return null;

  return candidate;
}

function escapeVCard(str) {
  return str
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function escapeWifi(str) {
  return str.replace(/([\\;,":])/g, "\\$1");
}

function buildPayload() {
  if (qrType === "url") {
    const raw = val("qr-url").trim();
    if (!raw) return { payload: "" };
    const normalized = normalizeWebUrl(raw);
    if (!normalized) return { error: MSG.badUrl };
    return { payload: normalized };
  }

  if (qrType === "vcard") {
    const first = val("vcard-first").trim(),
          last = val("vcard-last").trim(),
          org = val("vcard-org").trim(),
          title = val("vcard-title").trim(),
          phone = val("vcard-phone").trim(),
          email = val("vcard-email").trim(),
          rawUrl = val("vcard-url").trim();

    if (!first && !last && !org && !title && !phone && !email && !rawUrl) {
      return { payload: "" };
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return { error: MSG.badEmail };
    }

    let website = "";
    if (rawUrl) {
      website = normalizeWebUrl(rawUrl);
      if (!website) return { error: MSG.badUrl };
    }

    const fullName = [first, last].filter(Boolean).join(" ");
    const fn = fullName || org || title || email || phone || website;

    const lines = [
      "BEGIN:VCARD",
      "VERSION:3.0",
      `N:${escapeVCard(last)};${escapeVCard(first)};;;`,
      `FN:${escapeVCard(fn)}`,
    ];
    if (org) lines.push(`ORG:${escapeVCard(org)}`);
    if (title) lines.push(`TITLE:${escapeVCard(title)}`);
    if (phone) lines.push(`TEL;TYPE=CELL:${phone}`);
    if (email) lines.push(`EMAIL;TYPE=INTERNET:${email}`);
    if (website) lines.push(`URL:${website}`);
    lines.push("END:VCARD");

    return { payload: lines.join("\r\n") };
  }

  if (qrType === "wifi") {
    const ssid = val("wifi-ssid").trim(),
          encEl = form.querySelector('input[name="encryption"]:checked'),
          encryption = encEl ? encEl.value : "WPA",
          password = val("wifi-password"),
          hiddenEl = document.getElementById("wifi-hidden"),
          hidden = hiddenEl ? hiddenEl.checked : false;

    if (!ssid) return { payload: "" };
    if (encryption !== "nopass" && password.length === 0) return { payload: "" };

    let payload = `WIFI:T:${encryption};S:${escapeWifi(ssid)};`;
    if (encryption !== "nopass") {
      payload += `P:${escapeWifi(password)};`;
    }
    if (hidden) {
      payload += "H:true;";
    }
    payload += ";";

    return { payload };
  }

  // Regular text
  const rawText = val("qr-text").replace(/\r\n/g, "\n").trim();
  if (!rawText) return { payload: "" };
  return { payload: rawText };
}

function showEmpty() {
  preview.classList.remove("has-code");
  preview.textContent = MSG.empty;
  download.setAttribute("aria-disabled", "true");
  download.removeAttribute("href");
}

function syncWifiFields() {
  if (qrType !== "wifi") return;
  const encEl = form.querySelector('input[name="encryption"]:checked');
  const pwField = document.getElementById("wifi-password-field");
  if (encEl && pwField) {
    pwField.hidden = encEl.value === "nopass";
  }
}

function render() {
  syncWifiFields();
  error.textContent = "";

  const { payload, error: validationError } = buildPayload();
  if (validationError) {
    showEmpty();
    error.textContent = validationError;
    return;
  }
  if (!payload) {
    showEmpty();
    return;
  }

  const size = selectedSize();
  const scratch = document.createElement("div");
  let qr;
  try {
    qr = new QRCode(scratch, {
      text: payload,
      width: 16,
      height: 16,
      correctLevel: QRCode.CorrectLevel.M,
    });
  } catch {
    showEmpty();
    error.textContent = MSG.tooLong;
    return;
  }

  // Draw crisp, integer-sized modules centered inside an exact size x size canvas
  // with at least QUIET_ZONE modules of white border on all sides.
  const model = qr._oQRCode;
  const modules = model.getModuleCount();
  const cell = Math.max(1, Math.floor(size / (modules + QUIET_ZONE * 2)));
  const offset = Math.floor((size - modules * cell) / 2);

  const out = document.createElement("canvas");
  out.width = out.height = size;
  const ctx = out.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#000000";
  for (let r = 0; r < modules; r++) {
    for (let c = 0; c < modules; c++) {
      if (model.isDark(r, c)) {
        ctx.fillRect(offset + c * cell, offset + r * cell, cell, cell);
      }
    }
  }

  preview.replaceChildren(out);
  preview.classList.add("has-code");
  download.href = out.toDataURL("image/png");
  download.download = `qrcode-${qrType}-${size}px.png`;
  download.removeAttribute("aria-disabled");
}

// Show/hide toggle for Wi-Fi password (matches pw.cyberhub.am).
const toggleBtn = form.querySelector(".show_hide");
if (toggleBtn) {
  const pwInput = document.getElementById("wifi-password");
  toggleBtn.addEventListener("click", () => {
    const showing = pwInput.type === "password";
    pwInput.type = showing ? "text" : "password";
    toggleBtn.setAttribute("aria-pressed", String(showing));
    toggleBtn.setAttribute("aria-label", showing ? MSG.hidePassword : MSG.showPassword);
  });
}

form.addEventListener("input", () => {
  clearTimeout(timer);
  timer = setTimeout(render, 200);
});
form.addEventListener("change", () => {
  clearTimeout(timer);
  render();
});
form.addEventListener("submit", (e) => {
  e.preventDefault();
  clearTimeout(timer);
  render();
});

syncWifiFields();
showEmpty();
