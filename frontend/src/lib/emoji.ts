/**
 * Emoji helpers shared by the composer, the reaction bar and the full
 * emoji panel: categories, skin tones (Settings → Chats → Emoji skin tone)
 * and typed-emoticon conversion (":-)" → 🙂).
 */

/** Fitzpatrick modifiers; index 0 = Signal's default yellow (no modifier). */
export const SKIN_TONES = ["", "\u{1F3FB}", "\u{1F3FC}", "\u{1F3FD}", "\u{1F3FE}", "\u{1F3FF}"];

/** Emoji (by base code point) that accept a skin-tone modifier. */
const TONEABLE = new Set(
  [
    "👍", "👎", "👏", "🙏", "💪", "👋", "🤝", "✌", "✋", "🤚", "🖐", "👌", "🤌", "🤞", "🤟", "🤘",
    "🤙", "👈", "👉", "👆", "👇", "☝", "👊", "✊", "🤛", "🤜", "🙌", "👐", "🤲", "✍", "💅", "🤳",
    "👂", "👃", "👶", "🧒", "👦", "👧", "🧑", "👨", "👩", "🧓", "👴", "👵", "🙋", "🙇", "🤦", "🤷",
    "🫶", "🫡",
  ].map((e) => e.codePointAt(0)!),
);

/** Apply the chosen skin tone to an emoji if it supports one. */
export function withSkinTone(emoji: string, tone: number): string {
  if (!tone) return emoji;
  const first = emoji.codePointAt(0)!;
  if (!TONEABLE.has(first)) return emoji;
  // Drop a trailing variation selector (✌️ → ✌) before adding the modifier.
  const base = String.fromCodePoint(first);
  return base + SKIN_TONES[tone] + emoji.slice(base.length).replace(/^️/, "");
}

/** Typed emoticons Signal converts. Longest first so ":-)" wins over ":)". */
const EMOTICONS: [string, string][] = [
  [":'-(", "😢"],
  [":'(", "😢"],
  [">:(", "😠"],
  [":-)", "🙂"],
  [":-(", "🙁"],
  [":-D", "😃"],
  [";-)", "😉"],
  [":-P", "😛"],
  [":-p", "😛"],
  [":-O", "😮"],
  [":-o", "😮"],
  [":-*", "😘"],
  [":-|", "😐"],
  ["</3", "💔"],
  ["<3", "❤️"],
  [":)", "🙂"],
  [":(", "🙁"],
  [":D", "😃"],
  [";)", "😉"],
  [":P", "😛"],
  [":p", "😛"],
  [":O", "😮"],
  [":o", "😮"],
  [":*", "😘"],
  [":|", "😐"],
  ["B-)", "😎"],
  ["^_^", "😊"],
];

const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Only whole tokens: start of text or whitespace before, end or whitespace after.
// That keeps URLs like "http://x" and times like "10:30" untouched.
const EMOTICON_RE = new RegExp(`(^|\\s)(${EMOTICONS.map(([t]) => escape(t)).join("|")})(?=\\s|$)`, "g");
const LOOKUP = new Map(EMOTICONS);

export function convertEmoticons(text: string): string {
  return text.replace(EMOTICON_RE, (_, pre: string, token: string) => pre + (LOOKUP.get(token) ?? token));
}

export interface EmojiCategory {
  id: string;
  label: string;
  icon: string;
  emoji: string[];
}

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: "smileys",
    label: "Smileys & people",
    icon: "😀",
    emoji: [
      "😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂", "🙂", "🙃", "🫠", "😉", "😊", "😇", "🥰", "😍",
      "🤩", "😘", "😗", "😚", "😋", "😛", "😜", "🤪", "😝", "🤑", "🤗", "🤭", "🫢", "🤫", "🤔", "🫡",
      "🤐", "🤨", "😐", "😑", "😶", "😏", "😒", "🙄", "😬", "😮‍💨", "🤥", "😌", "😔", "😪", "🤤", "😴",
      "😷", "🤒", "🤕", "🤢", "🤮", "🥵", "🥶", "🥴", "😵", "🤯", "🤠", "🥳", "🥸", "😎", "🤓", "🧐",
      "😕", "🫤", "😟", "🙁", "😮", "😯", "😲", "😳", "🥺", "🥹", "😦", "😧", "😨", "😰", "😥", "😢",
      "😭", "😱", "😖", "😣", "😞", "😓", "😩", "😫", "🥱", "😤", "😡", "😠", "🤬", "😈", "💀", "💩",
      "👋", "🤚", "🖐️", "✋", "👌", "🤌", "✌️", "🤞", "🫶", "🤟", "🤘", "🤙", "👈", "👉", "👆", "👇",
      "☝️", "👍", "👎", "✊", "👊", "👏", "🙌", "👐", "🤲", "🤝", "🙏", "✍️", "💪", "🙋", "🤦", "🤷",
    ],
  },
  {
    id: "animals",
    label: "Animals & nature",
    icon: "🐶",
    emoji: [
      "🐶", "🐱", "🐭", "🐹", "🐰", "🦊", "🐻", "🐼", "🐨", "🐯", "🦁", "🐮", "🐷", "🐸", "🐵", "🐔",
      "🐧", "🐦", "🐤", "🦆", "🦅", "🦉", "🐺", "🐴", "🦄", "🐝", "🦋", "🐌", "🐞", "🐢", "🐍", "🐙",
      "🐬", "🐳", "🐟", "🦈", "🐘", "🦒", "🐪", "🐕", "🐈", "🌵", "🌲", "🌴", "🌱", "🌿", "🍀", "🍁",
      "🌸", "🌼", "🌻", "🌹", "🌷", "🌎", "🌙", "⭐", "🌟", "☀️", "⛅", "🌈", "❄️", "🔥", "💧", "🌊",
    ],
  },
  {
    id: "food",
    label: "Food & drink",
    icon: "🍔",
    emoji: [
      "🍏", "🍎", "🍐", "🍊", "🍋", "🍌", "🍉", "🍇", "🍓", "🫐", "🍒", "🍑", "🥭", "🍍", "🥥", "🥝",
      "🍅", "🥑", "🥦", "🌽", "🥕", "🥔", "🥐", "🍞", "🧀", "🥚", "🍳", "🥞", "🥓", "🍗", "🍔", "🍟",
      "🍕", "🌭", "🥪", "🌮", "🌯", "🥗", "🍝", "🍜", "🍛", "🍣", "🍱", "🥟", "🍚", "🍦", "🍰", "🎂",
      "🍫", "🍬", "🍩", "🍪", "☕", "🍵", "🧃", "🥤", "🧋", "🍺", "🍷", "🥂", "🍹", "🧉", "🍿", "🧂",
    ],
  },
  {
    id: "activity",
    label: "Activities",
    icon: "⚽",
    emoji: [
      "⚽", "🏀", "🏈", "⚾", "🎾", "🏐", "🏉", "🎱", "🏓", "🏸", "🏏", "🥊", "⛳", "🏹", "🎣", "🤿",
      "🎽", "🛹", "⛸️", "🎿", "🏂", "🏋️", "🧘", "🏄", "🏊", "🚴", "🧗", "🏆", "🥇", "🥈", "🥉", "🏅",
      "🎖️", "🎗️", "🎫", "🎪", "🎭", "🎨", "🎬", "🎤", "🎧", "🎼", "🎹", "🥁", "🎷", "🎺", "🎸", "🎻",
      "🎲", "♟️", "🎯", "🎳", "🎮", "🧩", "🎉", "🎊", "🎈", "🎁", "🪅", "🎆", "🎇", "✨", "🎃", "🎄",
    ],
  },
  {
    id: "travel",
    label: "Travel & places",
    icon: "✈️",
    emoji: [
      "🚗", "🚕", "🚙", "🚌", "🏎️", "🚓", "🚑", "🚒", "🚚", "🚜", "🛵", "🏍️", "🚲", "🛴", "🚂", "🚆",
      "🚇", "🚊", "✈️", "🛫", "🛬", "🚀", "🛸", "🚁", "⛵", "🚤", "🛳️", "⚓", "🗺️", "🧭", "🏔️", "⛰️",
      "🏕️", "🏖️", "🏝️", "🏜️", "🏞️", "🏟️", "🏛️", "🏠", "🏡", "🏢", "🏥", "🏫", "🏰", "🗼", "🗽", "⛪",
      "🕌", "🛕", "⛩️", "🌁", "🌃", "🏙️", "🌄", "🌅", "🌆", "🌇", "🌉", "🎠", "🎡", "🎢", "🚦", "⛽",
    ],
  },
  {
    id: "objects",
    label: "Objects",
    icon: "💡",
    emoji: [
      "⌚", "📱", "💻", "⌨️", "🖥️", "🖨️", "🖱️", "💾", "💿", "📷", "📸", "📹", "🎥", "📞", "☎️", "📺",
      "📻", "🎙️", "⏰", "⌛", "📡", "🔋", "🔌", "💡", "🔦", "🕯️", "💸", "💵", "💳", "💎", "🔧", "🔨",
      "🛠️", "⚙️", "🧲", "🔫", "💣", "🔪", "🛡️", "🔮", "💊", "💉", "🧬", "🌡️", "🧹", "🧺", "🧻", "🛁",
      "🔑", "🗝️", "🚪", "🛋️", "🛏️", "🧸", "🖼️", "🛍️", "🎁", "✉️", "📦", "📝", "📚", "📌", "📎", "✂️",
    ],
  },
  {
    id: "symbols",
    label: "Symbols",
    icon: "❤️",
    emoji: [
      "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "💔", "❣️", "💕", "💞", "💓", "💗", "💖",
      "💘", "💝", "💟", "☮️", "✝️", "☪️", "🕉️", "☯️", "♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏",
      "✅", "☑️", "✔️", "❌", "❎", "➕", "➖", "➗", "✖️", "♾️", "‼️", "⁉️", "❓", "❗", "〰️", "💯",
      "🔴", "🟠", "🟡", "🟢", "🔵", "🟣", "⚫", "⚪", "🟥", "🟧", "🟨", "🟩", "🟦", "🟪", "⬛", "⬜",
    ],
  },
];
