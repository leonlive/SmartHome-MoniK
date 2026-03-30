// ─────────────────────────────────────────────────────────────────────────────
// Мони — Bulgarian voice command parser
// Handles all inflected forms, word order variants and device types
// ─────────────────────────────────────────────────────────────────────────────

export interface ParsedCommand {
  understood: boolean;
  response: string;
  action?: string;
  deviceId?: string;
  command?: { command: string; value?: Record<string, unknown> };
  roomFilter?: string;
  typeFilter?: string;
  debug?: string;
}

// ── Normalise ──────────────────────────────────────────────────────────────
function normalise(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")               // decompose accented chars
    .replace(/[\u0300-\u036f]/g, "") // strip combining diacritics (just in case)
    .replace(/[.,!?;:'"]/g, " ")     // strip punctuation
    .replace(/\s+/g, " ")
    .trim();
}

// ── TURN-ON / TURN-OFF keywords ────────────────────────────────────────────
const ON_WORDS = [
  "включи", "включете", "включи ми", "включи го", "включи ги",
  "запали", "запалете", "запали ми",
  "пусни", "пуснете", "пусни ми",
  "пали", "палете",
  "активирай", "активирайте",
  "стартирай", "стартирайте",
  "вдигни",
  "отвори",                          // for curtains / door
  "отворете",
  "вдигни",
  "пусни",
];

const OFF_WORDS = [
  "изключи", "изключете", "изключи го", "изключи ги",
  "загаси", "загасете", "загаси ми",
  "угаси", "угасете",
  "изгаси", "изгасете",
  "спри", "спрете",
  "деактивирай", "деактивирайте",
  "изключ",
  "затвори",                         // curtains / door
  "затворете",
  "спусни",                          // blinds
  "спуснете",
];

// ── CURTAIN specific ───────────────────────────────────────────────────────
const CURTAIN_OPEN_WORDS  = ["отвори", "отворете", "вдигни", "вдигнете", "изтегли нагоре", "качи"];
const CURTAIN_CLOSE_WORDS = ["затвори", "затворете", "спусни", "спуснете", "свали", "спусни надолу"];
const CURTAIN_STOP_WORDS  = ["спри", "спрете", "стоп"];

// ── BRIGHTNESS / DIM ───────────────────────────────────────────────────────
const BRIGHT_UP_WORDS   = ["по-ярко", "по-светло", "увеличи яркостта", "по ярко", "по светло", "по-силно", "усили светлината"];
const BRIGHT_DOWN_WORDS = ["по-тъмно", "намали яркостта", "по тъмно", "намали светлината", "приглуши", "заглуши"];
const BRIGHT_WORDS      = ["яркост", "осветеност", "светлина", "димер"];

// ── TEMPERATURE ────────────────────────────────────────────────────────────
const TEMP_SET_WORDS = [
  "задай температура", "задай температурата", "сложи температура",
  "постави температура", "настрой температура", "температура на",
  "загрей до", "охлади до", "задай на",
];
const TEMP_UP_WORDS   = ["увеличи температурата", "затопли", "по-топло", "качи температурата", "вдигни температурата"];
const TEMP_DOWN_WORDS = ["намали температурата", "охлади", "по-студено", "свали температурата"];

// ── STATUS ─────────────────────────────────────────────────────────────────
const STATUS_WORDS = [
  "провери", "провери ми", "провери какво", "провери дали",
  "покажи", "покажи ми", "покажи какво",
  "какво е", "как е", "какъв е", "какви са",
  "статус", "информация", "справка",
  "онлайн ли", "работи ли", "включено ли",
  "колко е температурата", "каква е температурата",
  "колко е влажността", "каква е влажността",
];

// ── SCENES / MODES ─────────────────────────────────────────────────────────
const SCENE_WORDS: Record<string, string> = {
  "за вечер": "evening",
  "вечерен": "evening",
  "за четене": "reading",
  "четене": "reading",
  "романтично": "romantic",
  "романтична": "romantic",
  "будилник": "morning",
  "сутринта": "morning",
  "парти": "party",
  "дискотека": "party",
  "релакс": "relax",
  "кино": "movie",
  "филм": "movie",
};

// ── COLORS ─────────────────────────────────────────────────────────────────
const COLOR_MAP: Record<string, { r: number; g: number; b: number }> = {
  "червен":  { r: 255, g: 0,   b: 0   },
  "червена": { r: 255, g: 0,   b: 0   },
  "червено": { r: 255, g: 0,   b: 0   },
  "синьо":   { r: 0,   g: 100, b: 255 },
  "синя":    { r: 0,   g: 100, b: 255 },
  "зелен":   { r: 0,   g: 255, b: 80  },
  "зелена":  { r: 0,   g: 255, b: 80  },
  "зелено":  { r: 0,   g: 255, b: 80  },
  "жълт":    { r: 255, g: 220, b: 0   },
  "жълта":   { r: 255, g: 220, b: 0   },
  "жълто":   { r: 255, g: 220, b: 0   },
  "бял":     { r: 255, g: 255, b: 255 },
  "бяла":    { r: 255, g: 255, b: 255 },
  "бяло":    { r: 255, g: 255, b: 255 },
  "оранжев": { r: 255, g: 140, b: 0   },
  "оранжева":{ r: 255, g: 140, b: 0   },
  "оранжево":{ r: 255, g: 140, b: 0   },
  "лилав":   { r: 148, g: 0,   b: 211 },
  "лилава":  { r: 148, g: 0,   b: 211 },
  "лилаво":  { r: 148, g: 0,   b: 211 },
  "розов":   { r: 255, g: 20,  b: 147 },
  "розова":  { r: 255, g: 20,  b: 147 },
  "розово":  { r: 255, g: 20,  b: 147 },
  "тюркоаз": { r: 0,   g: 200, b: 200 },
  "циан":    { r: 0,   g: 255, b: 255 },
  "магента": { r: 255, g: 0,   b: 255 },
};

// ── ROOMS — all word forms (base → definite article form for display) ───────
// value[0] = база за филтър, value[1] = форма за показване в отговор
const ROOM_KEYWORDS: Array<{ key: string; label: string; words: string[] }> = [
  { key: "хол",      label: "хола",       words: ["хол", "хола", "дневна", "дневната", "всекидневна", "всекидневната", "хол-", "холо"] },
  { key: "спалня",   label: "спалнята",   words: ["спалня", "спалнята", "спалнята", "стая", "стаята", "легло"] },
  { key: "кухня",    label: "кухнята",    words: ["кухня", "кухнята", "кухненски", "кухненска"] },
  { key: "баня",     label: "банята",     words: ["баня", "банята", "тоалет", "тоалетна", "тоалетната", "бания", "санитар"] },
  { key: "коридор",  label: "коридора",   words: ["коридор", "коридора", "антре", "антрето", "вход", "входа", "предверие"] },
  { key: "тераса",   label: "терасата",   words: ["тераса", "терасата", "балкон", "балкона"] },
  { key: "гараж",    label: "гаража",     words: ["гараж", "гаража"] },
  { key: "детска",   label: "детската",   words: ["детска", "детската", "детска стая", "децата"] },
  { key: "офис",     label: "офиса",      words: ["офис", "офиса", "кабинет", "кабинета", "работна стая"] },
  { key: "мазе",     label: "мазето",     words: ["мазе", "мазето", "изба", "избата"] },
  { key: "таван",    label: "тавана",     words: ["таван", "тавана", "таванско", "таванската"] },
];

// ── DEVICE TYPES — all Bulgarian word forms ────────────────────────────────
const DEVICE_KEYWORDS: Array<{ key: string; label: string; words: string[] }> = [
  { key: "light",        label: "светлините",    words: ["светлина", "светлините", "лампа", "лампата", "лампите", "осветление", "осветлението", "крушка", "крушката", "крушките", "светлото", "осветлението"] },
  { key: "rgb_light",    label: "RGB лампата",   words: ["rgb", "цветна лампа", "цветните лампи", "led лампа", "шарена"] },
  { key: "switch",       label: "ключа",         words: ["ключ", "ключа", "ключове", "ключовете", "превключвател"] },
  { key: "relay",        label: "релето",        words: ["реле", "релето", "контролер"] },
  { key: "socket",       label: "контакта",      words: ["контакт", "контакта", "контакти", "контактите", "щепсел", "щепсела", "розетка"] },
  { key: "curtain",      label: "завесите",      words: ["завеса", "завесата", "завеси", "завесите", "щора", "щората", "щори", "щорите", "ролетна", "ролетни", "жалузи"] },
  { key: "fan",          label: "вентилатора",   words: ["вентилатор", "вентилатора", "вентилатори", "вентилаторите", "климатик"] },
  { key: "thermostat",   label: "термостата",    words: ["термостат", "термостата", "парно", "парното", "отопление", "отоплението"] },
  { key: "temperature_sensor", label: "термометъра", words: ["термометър", "температура", "температурата", "градуси", "топлина"] },
  { key: "camera",       label: "камерата",      words: ["камера", "камерата", "камери", "видеонаблюдение"] },
  { key: "alarm",        label: "алармата",      words: ["аларма", "алармата", "сирена", "охрана"] },
  { key: "lock",         label: "ключалката",    words: ["ключалка", "ключалката", "брава", "бравата", "врата", "вратата"] },
  { key: "ir_blaster",   label: "дистанционното", words: ["дистанционно", "ir", "телевизор", "телевизора"] },
  { key: "vacuum",       label: "прахосмукачката", words: ["прахосмукачка", "прахосмукачката", "робот", "робота"] },
  { key: "humidifier",   label: "овлажнителя",   words: ["овлажнител", "овлажнителя"] },
  { key: "air_purifier", label: "пречиствателя", words: ["пречиствател", "пречиствателя", "въздух"] },
];

// ── ALL DEVICES keyword ────────────────────────────────────────────────────
const ALL_DEVICES_WORDS = ["всичко", "всички", "всичките", "целия апартамент", "цялата", "навсякъде", "всички устройства"];

// ── Helpers ────────────────────────────────────────────────────────────────
function hasAny(text: string, words: string[]): boolean {
  return words.some(w => text.includes(w));
}

function extractNumber(text: string): number | null {
  const match = text.match(/(\d+([.,]\d+)?)/);
  if (!match) return null;
  return parseFloat(match[1].replace(",", "."));
}

function findRoom(text: string): { key: string; label: string } | null {
  for (const room of ROOM_KEYWORDS) {
    if (room.words.some(w => text.includes(w))) return room;
  }
  return null;
}

function findDeviceType(text: string): { key: string; label: string } | null {
  for (const dt of DEVICE_KEYWORDS) {
    if (dt.words.some(w => text.includes(w))) return dt;
  }
  return null;
}

function findColor(text: string): { r: number; g: number; b: number } | null {
  for (const [word, color] of Object.entries(COLOR_MAP)) {
    if (text.includes(word)) return color;
  }
  return null;
}

function findScene(text: string): string | null {
  for (const [phrase, scene] of Object.entries(SCENE_WORDS)) {
    if (text.includes(phrase)) return scene;
  }
  return null;
}

// ── Main parser ────────────────────────────────────────────────────────────
export function parseVoiceCommand(rawText: string): ParsedCommand {
  const text = normalise(rawText);

  const room       = findRoom(text);
  const devType    = findDeviceType(text);
  const color      = findColor(text);
  const scene      = findScene(text);
  const isAllDevs  = hasAny(text, ALL_DEVICES_WORDS);

  const roomLabel  = room    ? room.label    : null;
  const devLabel   = devType ? devType.label : (isAllDevs ? "всички устройства" : "устройствата");

  // ── Greeting ─────────────────────────────────────────────────────────────
  if (hasAny(text, ["здравей", "здрасти", "добър ден", "добро утро", "добър вечер", "ало мони", "хей мони", "мони", "привет"])) {
    return { understood: true, action: "greet", response: "Здравейте! Аз съм Мони — вашият умен домашен асистент. С какво мога да помогна?" };
  }

  // ── Help ──────────────────────────────────────────────────────────────────
  if (hasAny(text, ["помощ", "помогни", "какво можеш", "какви команди", "как да", "инструкции"])) {
    return {
      understood: true, action: "help",
      response: "Мога да: включвам/изключвам устройства, регулирам яркост и цвят на лампи, отварям/затварям завеси, задавам температура, проверявам статус. Примери: \"включи лампите в хола\", \"задай температура 22 градуса\", \"по-тъмно в спалнята\".",
    };
  }

  // ── Status / check ────────────────────────────────────────────────────────
  if (hasAny(text, STATUS_WORDS)) {
    const where = roomLabel ? ` в ${roomLabel}` : "";
    const what  = devLabel  ? ` на ${devLabel}` : "";
    return {
      understood: true, action: "get_status",
      response: `Проверявам статуса${what}${where}.`,
      roomFilter: room?.key,
      typeFilter: devType?.key,
    };
  }

  // ── Color ─────────────────────────────────────────────────────────────────
  if (color) {
    const where = roomLabel ? ` в ${roomLabel}` : "";
    return {
      understood: true, action: "set_color",
      response: `Сменям цвета на ${devType?.label ?? "лампите"}${where}.`,
      command: { command: "set_color", value: color },
      roomFilter: room?.key,
      typeFilter: devType?.key ?? "rgb_light",
    };
  }

  // ── Scene ─────────────────────────────────────────────────────────────────
  if (scene) {
    return {
      understood: true, action: "set_scene",
      response: `Задавам режим "${scene}" на осветлението.`,
      command: { command: "set_scene", value: { scene } },
      typeFilter: "rgb_light",
    };
  }

  // ── Brightness up ─────────────────────────────────────────────────────────
  if (hasAny(text, BRIGHT_UP_WORDS)) {
    const where = roomLabel ? ` в ${roomLabel}` : "";
    return {
      understood: true, action: "set_brightness",
      response: `Увеличавам яркостта${where}.`,
      command: { command: "set_brightness", value: { brightness: 90 } },
      roomFilter: room?.key, typeFilter: devType?.key ?? "light",
    };
  }

  // ── Brightness down ───────────────────────────────────────────────────────
  if (hasAny(text, BRIGHT_DOWN_WORDS)) {
    const where = roomLabel ? ` в ${roomLabel}` : "";
    return {
      understood: true, action: "set_brightness",
      response: `Намалявам яркостта${where}.`,
      command: { command: "set_brightness", value: { brightness: 20 } },
      roomFilter: room?.key, typeFilter: devType?.key ?? "light",
    };
  }

  // ── Brightness with number ────────────────────────────────────────────────
  if (hasAny(text, BRIGHT_WORDS)) {
    const num   = extractNumber(text);
    const brt   = num ?? 50;
    const where = roomLabel ? ` в ${roomLabel}` : "";
    return {
      understood: true, action: "set_brightness",
      response: `Задавам яркост ${brt}%${where}.`,
      command: { command: "set_brightness", value: { brightness: brt } },
      roomFilter: room?.key, typeFilter: devType?.key ?? "light",
    };
  }

  // ── Temperature SET (with number) ─────────────────────────────────────────
  if (hasAny(text, TEMP_SET_WORDS) || (text.includes("температур") && extractNumber(text) !== null)) {
    const num  = extractNumber(text);
    const temp = num ?? 22;
    const where = roomLabel ? ` в ${roomLabel}` : "";
    return {
      understood: true, action: "set_temperature",
      response: `Задавам температура ${temp}°C${where}.`,
      command: { command: "set_temperature", value: { temperature: temp } },
      roomFilter: room?.key, typeFilter: devType?.key ?? "thermostat",
    };
  }

  // ── Temperature UP ────────────────────────────────────────────────────────
  if (hasAny(text, TEMP_UP_WORDS)) {
    return {
      understood: true, action: "set_temperature",
      response: "Увеличавам температурата.",
      command: { command: "set_temperature", value: { temperature: 25 } },
      typeFilter: "thermostat",
    };
  }

  // ── Temperature DOWN ──────────────────────────────────────────────────────
  if (hasAny(text, TEMP_DOWN_WORDS)) {
    return {
      understood: true, action: "set_temperature",
      response: "Намалявам температурата.",
      command: { command: "set_temperature", value: { temperature: 18 } },
      typeFilter: "thermostat",
    };
  }

  // ── Curtain OPEN ──────────────────────────────────────────────────────────
  if (hasAny(text, CURTAIN_OPEN_WORDS) && (devType?.key === "curtain" || hasAny(text, ["завес", "щор", "ролет", "жалузи"]))) {
    const where = roomLabel ? ` в ${roomLabel}` : "";
    return {
      understood: true, action: "open",
      response: `Отварям завесите${where}.`,
      command: { command: "open" },
      roomFilter: room?.key, typeFilter: "curtain",
    };
  }

  // ── Curtain CLOSE ─────────────────────────────────────────────────────────
  if (hasAny(text, CURTAIN_CLOSE_WORDS) && (devType?.key === "curtain" || hasAny(text, ["завес", "щор", "ролет", "жалузи"]))) {
    const where = roomLabel ? ` в ${roomLabel}` : "";
    return {
      understood: true, action: "close",
      response: `Затварям завесите${where}.`,
      command: { command: "close" },
      roomFilter: room?.key, typeFilter: "curtain",
    };
  }

  // ── TURN ON ───────────────────────────────────────────────────────────────
  if (hasAny(text, ON_WORDS) && !hasAny(text, OFF_WORDS)) {
    const where = roomLabel ? ` в ${roomLabel}` : "";
    return {
      understood: true, action: "turn_on",
      response: `Включвам ${devLabel}${where}.`,
      command: { command: "turn_on" },
      roomFilter: room?.key,
      typeFilter: isAllDevs ? undefined : devType?.key,
    };
  }

  // ── TURN OFF ──────────────────────────────────────────────────────────────
  if (hasAny(text, OFF_WORDS) && !hasAny(text, ON_WORDS)) {
    const where = roomLabel ? ` в ${roomLabel}` : "";
    return {
      understood: true, action: "turn_off",
      response: `Изключвам ${devLabel}${where}.`,
      command: { command: "turn_off" },
      roomFilter: room?.key,
      typeFilter: isAllDevs ? undefined : devType?.key,
    };
  }

  // ── Fan speed ─────────────────────────────────────────────────────────────
  if (devType?.key === "fan") {
    const speed = text.includes("ниска") || text.includes("тихо") ? "1"
      : text.includes("висока") || text.includes("максимум") || text.includes("пълна") ? "3"
      : "2";
    return {
      understood: true, action: "fan_speed",
      response: `Задавам скорост на вентилатора.`,
      command: { command: "set_fan_speed", value: { speed } },
      roomFilter: room?.key, typeFilter: "fan",
    };
  }

  // ── Vacuum ────────────────────────────────────────────────────────────────
  if (devType?.key === "vacuum" || hasAny(text, ["прахосмукачк", "почисти", "изчисти", "засмучи"])) {
    const isStop = hasAny(text, OFF_WORDS) || hasAny(text, ["върни", "зарядна"]);
    return {
      understood: true, action: isStop ? "turn_off" : "turn_on",
      response: isStop ? "Изпращам прахосмукачката на зарядната." : "Стартирам прахосмукачката.",
      command: { command: isStop ? "turn_off" : "turn_on" },
      typeFilter: "vacuum",
    };
  }

  // ── Not understood — give helpful hint ───────────────────────────────────
  return {
    understood: false,
    response: `Не разбрах: „${rawText}". Опитайте: „включи светлините в хола", „задай температура 22 градуса", „изключи всичко в спалнята", „отвори завесите".`,
    debug: `normalized="${text}" room=${room?.key ?? "none"} type=${devType?.key ?? "none"}`,
  };
}
