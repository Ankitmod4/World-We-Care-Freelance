/**
 * Builds src/ui/icons.generated.ts: the Phosphor drawings the app uses
 * (https://phosphoricons.com, MIT), as plain SVG paths. Nothing else from the
 * icon set ships with the app.
 *
 * To add an icon, add a line to ICONS (names used in code) or EMOJI (emojis
 * that come from the database or from content config), then run:
 *   npm run icons:build
 *
 * Values are "phosphor-name" (duotone) or "phosphor-name:weight"
 * (regular | bold | fill). Small controls such as arrows use bold.
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const PACKAGE = "@phosphor-icons/core@2.1.1";

const ICONS = {
  // arrows and small controls
  "arrow-back": "arrow-left:bold", "arrow-forward": "arrow-right:bold", "arrow-upward": "arrow-up:bold", "arrow-downward": "arrow-down:bold",
  "chevron-left": "caret-left:bold", "chevron-right": "caret-right:bold", "expand-more": "caret-down:bold", "expand-less": "caret-up:bold",
  "swap-vert": "arrows-down-up:bold", "open-in-new": "arrow-square-out", "zoom-out-map": "arrows-out:bold", fullscreen: "corners-out:bold",
  close: "x:bold", clear: "x:bold", cancel: "x-circle", "highlight-off": "x-circle", add: "plus:bold", remove: "minus:bold", "remove-circle-outline": "minus-circle",
  check: "check:bold", done: "check:bold", "done-all": "checks:bold", "check-circle": "check-circle:fill", "check-circle-outline": "check-circle",
  "check-box": "check-square:fill", "check-box-outline-blank": "square:regular", "radio-button-checked": "radio-button:fill", "radio-button-unchecked": "circle:regular",
  "toggle-on": "toggle-right:fill", "toggle-off": "toggle-left", "more-horiz": "dots-three:bold", "more-vert": "dots-three-vertical:bold", menu: "list:bold",
  reorder: "list:bold", tune: "sliders-horizontal", filter: "funnel", refresh: "arrow-clockwise:bold", sync: "arrows-clockwise", cached: "arrows-clockwise",
  replay: "arrow-counter-clockwise:bold", "restart-alt": "arrow-counter-clockwise:bold", restore: "clock-counter-clockwise", undo: "arrow-u-up-left:bold",
  "fiber-manual-record": "circle:fill", "view-list": "list-bullets",
  // editing
  edit: "pencil-simple", "edit-note": "note-pencil", draw: "signature", delete: "trash", "delete-outline": "trash", "delete-forever": "trash", "delete-sweep": "broom",
  save: "floppy-disk", publish: "upload-simple", "cloud-upload": "cloud-arrow-up", "content-copy": "copy", archive: "archive", "inventory-2": "archive", link: "link", "link-off": "link-break", "add-link": "link",
  "format-bold": "text-b:bold", "format-italic": "text-italic:bold", "strikethrough-s": "text-strikethrough:bold", "format-quote": "quotes", code: "code", "format-list-bulleted": "list-bullets",
  subject: "text-align-left:bold", title: "text-t:bold", label: "tag", list: "list-bullets", mode: "pencil-simple",
  // people
  person: "user:fill", "person-outline": "user", "person-add-alt": "user-plus", "person-remove": "user-minus", group: "users", groups: "users-three", "group-add": "user-plus", "people-outline": "users",
  badge: "identification-badge", "support-agent": "headset", "emoji-people": "hand-waving", "admin-panel-settings": "shield-star", verified: "seal-check", "verified-user": "shield-check",
  // places in the app
  home: "house", feed: "house", explore: "compass", message: "chat-teardrop-text", sms: "chat-teardrop-dots", chat: "chat-circle-dots", "chat-bubble-outline": "chat-circle", comment: "chat-teardrop-text", forum: "chats-circle",
  notifications: "bell:fill", "notifications-none": "bell", "notifications-active": "bell-ringing", settings: "gear-six", search: "magnifying-glass:bold", dashboard: "squares-four",
  event: "calendar-dots", "calendar-today": "calendar-blank", today: "calendar-dot", upcoming: "calendar-dots", "event-available": "calendar-check", "event-busy": "calendar-x", "confirmation-number": "ticket",
  place: "map-pin", room: "map-pin", map: "map-trifold", directions: "signpost", "near-me": "navigation-arrow", "my-location": "gps-fix", "add-location-alt": "map-pin-plus", "edit-location-alt": "map-pin-line", "location-off": "gps-slash", pin: "push-pin",
  campaign: "megaphone", "how-to-vote": "pen-nib", article: "article", "auto-stories": "book-open-text", "menu-book": "book-open", school: "graduation-cap", "video-library": "film-reel", movie: "film-slate", "movie-filter": "film-strip", "emoji-events": "trophy",
  "volunteer-activism": "hand-heart", category: "squares-four", "folder-open": "folder-open", public: "globe-hemisphere-west", language: "globe", translate: "translate", "g-translate": "translate", description: "file-text", poll: "chart-bar", palette: "palette", science: "flask", style: "cards",
  // reactions and saving
  favorite: "heart:fill", "favorite-border": "heart", bookmark: "bookmark-simple:fill", "bookmark-border": "bookmark-simple", "bookmark-add": "bookmark-simple", star: "star:fill", "star-outline": "star", "auto-awesome": "sparkle",
  "thumb-up-off-alt": "thumbs-up", "thumb-up": "thumbs-up:fill", "add-reaction": "smiley-sticker", "emoji-emotions": "smiley", "push-pin": "push-pin:fill", share: "share-network", "ios-share": "export", reply: "arrow-bend-up-left:bold", send: "paper-plane-tilt:fill",
  // media
  photo: "image", image: "image", "photo-library": "images", "photo-camera": "camera", camera: "camera", "add-photo-alternate": "image-square", gif: "gif:bold", videocam: "video-camera", "videocam-off": "video-camera-slash", cameraswitch: "camera-rotate",
  "play-arrow": "play:fill", "play-circle-outline": "play-circle", pause: "pause:fill", "pause-circle-outline": "pause-circle", "stop-circle": "stop-circle", "smart-display": "monitor-play", "live-tv": "television-simple", stream: "broadcast", sensors: "broadcast", hls: "broadcast",
  "volume-up": "speaker-high", "volume-off": "speaker-slash", mic: "microphone", "mic-off": "microphone-slash", album: "vinyl-record", gradient: "gradient",
  // safety and status
  flag: "flag", "outlined-flag": "flag", report: "warning-octagon", block: "prohibit", warning: "warning", "warning-amber": "warning", error: "warning-circle:fill", "error-outline": "warning-circle", info: "info", "info-outline": "info",
  lock: "lock-key:fill", "lock-outline": "lock-key", "lock-open": "lock-key-open", "lock-reset": "password", password: "password", key: "key", "key-off": "lock-key-open", visibility: "eye", "visibility-off": "eye-slash", "privacy-tip": "shield-warning", "gpp-maybe": "shield-warning", "add-moderator": "shield-plus", "remove-moderator": "shield-slash",
  sos: "lifebuoy", emergency: "first-aid", "hourglass-top": "hourglass-medium", "hourglass-empty": "hourglass", pending: "dots-three-circle", schedule: "clock", "network-check": "wifi-high", "wifi-off": "wifi-slash", "settings-input-antenna": "cell-tower",
  // email, phone, accounts
  email: "envelope-simple", "mail-outline": "envelope-simple", "mark-email-read": "envelope-simple-open", "mark-email-unread": "envelope-simple:fill", "alternate-email": "at", drafts: "envelope-open", "outgoing-mail": "paper-plane-tilt", call: "phone", phone: "phone", login: "sign-in:bold", logout: "sign-out:bold",
  android: "android-logo", light: "sun", preview: "eye", storage: "database", api: "plugs-connected", token: "coin-vertical", web: "browser",
  // money
  money: "currency-circle-dollar", paid: "currency-circle-dollar", payments: "money-wavy", "credit-card": "credit-card", "account-balance": "bank", "account-balance-wallet": "wallet", "receipt-long": "receipt",
};

const EMOJI = {
  // hearts, hands, faces
  "❤️": "heart:fill", "♥": "heart:fill", "💛": "hand-heart", "💚": "hand-heart", "💙": "heart", "💜": "heart", "💖": "heart:fill", "🤍": "heart", "💝": "gift", "💌": "envelope-simple-open", "🫶": "hand-heart", "🫀": "heartbeat",
  "🤝": "handshake", "🙌": "hands-clapping", "🙏": "hands-praying", "👍": "thumbs-up", "👋": "hand-waving", "👉": "hand-pointing", "✊": "hand-fist", "💪": "barbell", "🙋": "hand", "🫂": "users", "🤗": "hand-heart", "🙂": "smiley", "😊": "smiley", "😕": "smiley-sad", "😢": "smiley-sad", "🤐": "chat-slash", "🙈": "eye-slash", "👀": "eyes", "🫥": "user-circle-dashed", "🕶️": "sunglasses",
  "👥": "users-three", "👯": "users", "🦸": "shield-star", "🧓": "users", "🧒": "baby", "🗣️": "chat-teardrop-text", "🚶": "person-simple-walk", "🏃": "person-simple-run", "🧘": "flower-lotus", "👣": "footprints", "🦶": "footprints", "♿": "wheelchair",
  // nature and calm
  "🌱": "plant", "🌿": "leaf", "🍃": "leaf", "🌳": "tree", "🌻": "flower", "🌸": "flower-tulip", "🌊": "waves", "💧": "drop", "🔥": "fire", "☀️": "sun", "🌤️": "cloud-sun", "☁️": "cloud", "🌙": "moon-stars", "🌫️": "cloud-fog", "🌬️": "wind", "🕯️": "fire-simple", "🕊️": "bird", "🐾": "paw-print", "🐕": "dog", "🐢": "timer", "🌍": "globe-hemisphere-west", "⚡": "lightning",
  "✨": "sparkle", "⭐": "star", "★": "star:fill", "🌟": "shooting-star", "🎉": "confetti",
  // places
  "📍": "map-pin", "🗺️": "map-trifold", "🧭": "compass", "🏠": "house-line", "🏥": "first-aid-kit", "⛪": "church", "🥫": "bowl-food", "🍲": "bowl-steam", "☕": "coffee", "🏛️": "bank", "🏛": "bank", "🏙️": "buildings", "🛍": "storefront", "🚗": "car", "🚌": "bus", "🚚": "truck", "🚪": "door-open", "🧱": "wall", "🪟": "app-window", "🚧": "traffic-cone",
  // talk and alerts
  "💬": "chat-circle-dots", "💭": "chat-teardrop-dots", "🗣": "chat-teardrop-text", "📣": "megaphone", "📡": "broadcast", "🔔": "bell-ringing", "✉️": "envelope-simple", "📬": "mailbox", "📭": "mailbox", "📨": "paper-plane-tilt", "📤": "tray-arrow-up", "☎️": "phone", "📱": "device-mobile", "💻": "laptop", "🚨": "siren", "🔴": "record:fill", "🟢": "circle:fill",
  // writing and reading
  "📓": "notebook", "📖": "book-open", "📚": "books", "📰": "newspaper", "📄": "file-text", "📜": "scroll", "📝": "note-pencil", "✍️": "pencil-line", "✏️": "pencil-simple", "🧾": "receipt", "🗂️": "folders", "🗃️": "archive", "🏷️": "tag", "🔖": "bookmark-simple", "📌": "push-pin", "🔗": "link", "🎒": "backpack",
  // media
  "🎬": "film-slate", "🎞️": "film-strip", "🎥": "video-camera", "🎙️": "microphone", "📷": "camera", "📸": "camera", "🖼️": "image", "🎨": "palette",
  // time and events
  "📅": "calendar-dots", "🗓️": "calendar-dots", "⏳": "hourglass-medium", "🕰️": "clock-counter-clockwise", "🕘": "clock", "🕒": "clock", "⏱️": "timer", "⏸️": "pause-circle", "🎟️": "ticket", "🎪": "tent", "🏁": "flag-checkered",
  // safety and settings
  "🛡️": "shield-check", "🔒": "lock-key", "🔑": "key", "🚩": "flag", "🚫": "prohibit", "⚠️": "warning", "⚠": "warning", "✅": "check-circle", "✓": "check:bold", "✔": "check:bold", "✕": "x:bold", "❓": "question", "⚙️": "gear-six", "🛠️": "wrench", "🎛️": "faders", "🧹": "broom", "🧪": "flask", "🔍": "magnifying-glass", "🔎": "magnifying-glass", "🔭": "binoculars", "🌐": "globe", "⬆️": "upload-simple", "➕": "plus-circle", "⚖️": "scales", "🧠": "brain", "📦": "package",
  // progress and money
  "🏅": "medal", "🏆": "trophy", "🔄": "arrows-clockwise", "🔓": "lock-key-open", "📊": "chart-bar", "📈": "trend-up", "💸": "money-wavy", "💵": "money", "💰": "coins", "💷": "coins", "💳": "credit-card", "🏦": "bank", "🅿️": "paypal-logo", "🎁": "gift",
  // Cavalry, Education, Confessions, Support, Verification and admin (Dec 2026)
  "🚑": "ambulance", "🛟": "lifebuoy", "🚐": "van", "🌪️": "tornado", "🧥": "coat-hanger", "🩺": "stethoscope", "🪪": "identification-card", "🤫": "eye-slash",
  "🎓": "graduation-cap", "🧑‍🎓": "student", "🧑": "user", "👤": "user", "👪": "users-three", "📂": "folder-open", "🌾": "grains", "💼": "briefcase", "🏡": "house-line",
  "📐": "ruler", "🥗": "bowl-food", "✳️": "asterisk", "🎧": "headset", "📢": "megaphone-simple", "🔧": "wrench", "↩️": "arrow-u-up-left",
  "🌗": "circle-half", "🟧": "square", "🌈": "rainbow", "🔷": "diamonds-four",
};

function packageDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "icons-"));
  execFileSync("npm", ["pack", PACKAGE, "--silent"], { cwd: dir });
  const tgz = fs.readdirSync(dir).find((f) => f.endsWith(".tgz"));
  execFileSync("tar", ["xzf", tgz], { cwd: dir });
  return path.join(dir, "package");
}

const assets = path.join(process.argv[2] ?? packageDir(), "assets");
const shapes = {};

function shape(spec) {
  const [name, weight = "duotone"] = spec.split(":");
  const id = weight === "duotone" ? name : `${name}:${weight}`;
  if (!shapes[id]) {
    const svg = fs.readFileSync(path.join(assets, weight, `${name}${weight === "regular" ? "" : `-${weight}`}.svg`), "utf8");
    const paths = [...svg.matchAll(/<path d="([^"]+)"([^>]*)\/>/g)];
    if (!paths.length || /<(circle|rect|line|polygon|polyline)/.test(svg)) throw new Error(`Unexpected drawing: ${id}`);
    const soft = paths.filter((p) => p[2].includes("opacity")).map((p) => p[1]).join("");
    const solid = paths.filter((p) => !p[2].includes("opacity")).map((p) => p[1]).join("");
    shapes[id] = soft ? [solid, soft] : [solid];
  }
  return id;
}

const table = (map, key) => Object.entries(map).map(([k, v]) => `  ${JSON.stringify(key(k))}: ${JSON.stringify(shape(v))},`).join("\n");
// Emoji are looked up without the invisible "show in colour" mark, so both spellings match.
const plain = (s) => s.replace(/️/g, "");
const icons = table(ICONS, (k) => k);
const emoji = table(Object.fromEntries(Object.entries(EMOJI).map(([k, v]) => [plain(k), v])), (k) => k);

const out = `// Generated by scripts/build-icons.js — do not edit. Icons: Phosphor (MIT), https://phosphoricons.com
/** [solid path, soft tinted path] on a 256 grid. */
export const SHAPES: Readonly<Record<string, readonly [string, string?]>> = {
${Object.entries(shapes).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join("\n")}
};

export const ICONS = {
${icons}
} as const;

export const EMOJI_ICONS: Readonly<Record<string, string>> = {
${emoji}
};
`;
const file = path.join(__dirname, "../src/ui/icons.generated.ts");
fs.writeFileSync(file, out);
console.log(`Wrote ${Object.keys(shapes).length} drawings for ${Object.keys(ICONS).length} icons and ${Object.keys(EMOJI).length} emoji (${Math.round(out.length / 1024)} KB).`);
