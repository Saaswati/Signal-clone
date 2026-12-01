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
    label: "Smileys & People",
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
    label: "Animals & Nature",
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
    label: "Food & Drink",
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
    label: "Travel & Places",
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
  {
    id: "flags",
    label: "Flags",
    icon: "🏳️",
    emoji: [
      "🏁", "🚩", "🎌", "🏴", "🏳️", "🏳️‍🌈", "🏳️‍⚧️", "🏴‍☠️", "🇮🇳", "🇺🇸", "🇬🇧", "🇨🇦", "🇦🇺", "🇳🇿", "🇮🇪", "🇩🇪",
      "🇫🇷", "🇪🇸", "🇮🇹", "🇵🇹", "🇳🇱", "🇧🇪", "🇨🇭", "🇦🇹", "🇸🇪", "🇳🇴", "🇩🇰", "🇫🇮", "🇵🇱", "🇺🇦", "🇬🇷", "🇹🇷",
      "🇯🇵", "🇰🇷", "🇨🇳", "🇸🇬", "🇲🇾", "🇮🇩", "🇹🇭", "🇻🇳", "🇵🇭", "🇱🇰", "🇧🇩", "🇳🇵", "🇵🇰", "🇦🇪", "🇸🇦", "🇮🇱",
      "🇪🇬", "🇿🇦", "🇳🇬", "🇰🇪", "🇧🇷", "🇦🇷", "🇲🇽", "🇨🇴", "🇨🇱", "🇵🇪", "🇯🇲", "🇺🇳", "🇪🇺", "🇷🇺", "🇮🇸", "🇭🇰",
    ],
  },
];

/** Fallback keywords used until the full emoji index has loaded. */
const KEYWORDS: Record<string, string> = {
  "😀": "grinning smile happy", "😃": "smiley happy joy", "😄": "smile happy laugh", "😁": "grin beaming",
  "😆": "laughing satisfied", "😅": "sweat smile relief", "🤣": "rofl rolling laughing", "😂": "joy tears laughing lol",
  "🙂": "slight smile", "🙃": "upside down", "🫠": "melting", "😉": "wink", "😊": "blush smile happy",
  "😇": "innocent halo angel", "🥰": "love hearts adore", "😍": "heart eyes love", "🤩": "star struck excited",
  "😘": "kiss blow", "😗": "kissing", "😋": "yum tasty delicious", "😛": "tongue", "😜": "wink tongue crazy",
  "🤪": "zany crazy", "😝": "squint tongue", "🤑": "money rich", "🤗": "hug hugging", "🤭": "oops giggle",
  "🤫": "shush quiet secret", "🤔": "thinking hmm", "🫡": "salute", "🤐": "zipper mouth secret", "🤨": "raised eyebrow suspicious",
  "😐": "neutral meh", "😑": "expressionless", "😶": "no mouth silent", "😏": "smirk", "😒": "unamused",
  "🙄": "eye roll", "😬": "grimace awkward", "🤥": "lying liar", "😌": "relieved calm", "😔": "pensive sad",
  "😪": "sleepy", "🤤": "drool", "😴": "sleeping sleep tired zzz", "😷": "mask sick", "🤒": "fever sick ill",
  "🤕": "hurt bandage", "🤢": "nauseated sick", "🤮": "vomit sick", "🥵": "hot heat", "🥶": "cold freezing",
  "🥴": "woozy drunk", "😵": "dizzy", "🤯": "mind blown exploding", "🤠": "cowboy", "🥳": "party celebrate birthday",
  "😎": "cool sunglasses", "🤓": "nerd geek", "🧐": "monocle curious", "😕": "confused", "😟": "worried",
  "🙁": "frown sad", "😮": "wow surprised open mouth", "😯": "hushed surprised", "😲": "astonished shocked",
  "😳": "flushed embarrassed", "🥺": "pleading puppy eyes", "🥹": "holding back tears", "😨": "fearful scared",
  "😰": "anxious sweat", "😥": "sad relieved", "😢": "cry sad tear", "😭": "sob crying sad", "😱": "scream fear",
  "😖": "confounded", "😞": "disappointed sad", "😓": "downcast sweat", "😩": "weary tired", "😫": "tired",
  "🥱": "yawn bored tired", "😤": "triumph huff", "😡": "angry mad rage", "😠": "angry mad", "🤬": "cursing swearing",
  "😈": "devil evil", "💀": "skull dead", "💩": "poop", "👋": "wave hello hi bye", "👌": "ok okay perfect",
  "✌️": "peace victory", "🤞": "fingers crossed luck", "🫶": "heart hands love", "🤟": "love you", "🤘": "rock horns",
  "🤙": "call me shaka", "👈": "point left", "👉": "point right", "👆": "point up", "👇": "point down",
  "👍": "thumbs up like yes good", "👎": "thumbs down dislike no bad", "✊": "fist", "👊": "punch fist bump",
  "👏": "clap applause bravo", "🙌": "raising hands hooray celebrate", "🤝": "handshake deal", "🙏": "pray please thanks",
  "💪": "strong muscle flex", "🤦": "facepalm", "🤷": "shrug whatever", "🙋": "raise hand",
  "❤️": "red heart love", "🧡": "orange heart", "💛": "yellow heart", "💚": "green heart", "💙": "blue heart",
  "💜": "purple heart", "🖤": "black heart", "🤍": "white heart", "💔": "broken heart", "💕": "two hearts love",
  "💯": "hundred perfect", "✅": "check done yes", "❌": "cross no wrong", "❓": "question", "❗": "exclamation",
  "🐶": "dog puppy", "🐱": "cat kitten", "🐭": "mouse", "🐰": "rabbit bunny", "🦊": "fox", "🐻": "bear",
  "🐼": "panda", "🐯": "tiger", "🦁": "lion", "🐮": "cow", "🐷": "pig", "🐸": "frog", "🐵": "monkey",
  "🐔": "chicken", "🐧": "penguin", "🐦": "bird", "🦄": "unicorn", "🐝": "bee", "🦋": "butterfly",
  "🐢": "turtle", "🐍": "snake", "🐙": "octopus",
  "🍔": "burger hamburger", "🍕": "pizza", "🍟": "fries", "🌮": "taco", "🍣": "sushi", "🍜": "noodles ramen",
  "🍰": "cake", "🎂": "birthday cake", "🍩": "donut", "🍪": "cookie", "🍫": "chocolate", "🍦": "ice cream",
  "☕": "coffee tea hot", "🍵": "tea", "🍺": "beer", "🍻": "cheers beers", "🍷": "wine", "🥂": "cheers toast champagne",
  "🍎": "apple", "🍌": "banana", "🍉": "watermelon", "🍓": "strawberry", "🥑": "avocado",
  "⚽": "soccer football", "🏀": "basketball", "🏏": "cricket", "🎾": "tennis", "🎮": "game controller gaming",
  "🎉": "party tada celebrate", "🎊": "confetti", "🎁": "gift present", "🏆": "trophy win", "🎵": "music note",
  "🎶": "music notes", "🎧": "headphones music",
  "✈️": "airplane plane flight travel", "🚗": "car drive", "🚕": "taxi cab", "🚌": "bus", "🚲": "bike bicycle",
  "🚀": "rocket launch", "🏠": "house home", "🏖️": "beach", "⛰️": "mountain", "🏔️": "snow mountain trek",
  "🌍": "earth world globe", "🌙": "moon night", "☀️": "sun sunny", "⭐": "star", "🌈": "rainbow",
  "🔥": "fire lit hot", "⚡": "lightning zap", "❄️": "snowflake cold", "🌧️": "rain", "☔": "umbrella rain",
  "💡": "bulb idea", "📱": "phone mobile", "💻": "laptop computer", "📷": "camera photo", "📚": "books study read",
  "✏️": "pencil write", "📌": "pin", "🔒": "lock secure private", "🔑": "key", "💰": "money bag",
  "⏰": "alarm clock time", "📅": "calendar date",
};

interface IndexedEmoji {
  emoji: string;
  /** Lower-case name, e.g. "waving hand". */
  label: string;
  /** Name words plus emojibase tags, for prefix matching. */
  words: string[];
}

let fullIndex: IndexedEmoji[] | null = null;
let loading: Promise<void> | null = null;

/**
 * Load the full emoji name index (emojibase-data, ~1,900 emoji with names
 * and tags). It's a separate chunk fetched the first time someone searches,
 * so it doesn't weigh down the initial page load.
 */
export function loadEmojiIndex(): Promise<void> {
  if (fullIndex) return Promise.resolve();
  loading ??= import("emojibase-data/en/compact.json").then((mod) => {
    const data = (mod.default ?? mod) as { unicode: string; label: string; group?: number; tags?: string[] }[];
    fullIndex = data
      // Skip regional-indicator letters (no group) and skin-tone/hair components (group 2).
      .filter((e) => e.group !== undefined && e.group !== 2)
      .map((e) => {
        const label = e.label.toLowerCase();
        return { emoji: e.unicode, label, words: [...label.split(/[\s:,-]+/), ...(e.tags ?? [])] };
      });
  });
  return loading;
}

/**
 * Emoji matching every word of the query, by name or tag (prefix match).
 * Uses the full emojibase index once loaded; until then, a small built-in
 * keyword list so the first keystroke still shows something.
 */
export function searchEmoji(query: string): string[] {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  if (!fullIndex) {
    return Object.entries(KEYWORDS)
      .filter(([, k]) => words.every((w) => k.split(" ").some((kw) => kw.startsWith(w))))
      .map(([e]) => e);
  }
  const q = words.join(" ");
  return fullIndex
    .filter((e) => words.every((w) => e.words.some((kw) => kw.startsWith(w))))
    // Best matches first: exact name, then name starting with the query.
    .sort((a, b) => rank(a, q) - rank(b, q))
    .slice(0, 240)
    .map((e) => e.emoji);
}

function rank(e: IndexedEmoji, q: string) {
  if (e.label === q) return 0;
  if (e.label.startsWith(q)) return 1;
  if (e.label.includes(q)) return 2;
  return 3;
}
