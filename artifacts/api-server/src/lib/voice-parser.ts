export interface ParsedCommand {
  understood: boolean;
  response: string;
  action?: string;
  deviceId?: string;
  command?: {
    command: string;
    value?: Record<string, unknown>;
  };
  roomFilter?: string;
  typeFilter?: string;
}

const TURN_ON_PHRASES = [
  "включи", "запали", "вдигни", "пусни", "активирай", "пали", "включете", "пусни",
  "включ", "стартирай", "отвори",
];

const TURN_OFF_PHRASES = [
  "изключи", "загаси", "угаси", "спри", "деактивирай", "гаси", "изключете",
  "изгаси", "изключ", "спрете",
];

const BRIGHTNESS_PHRASES = [
  "яркост", "осветеност", "светлина", "по-ярко", "по-тъмно", "по-ясно",
];

const COLOR_MAP: Record<string, { r: number; g: number; b: number }> = {
  "червено": { r: 255, g: 0, b: 0 },
  "червен": { r: 255, g: 0, b: 0 },
  "синьо": { r: 0, g: 0, b: 255 },
  "зелено": { r: 0, g: 255, b: 0 },
  "зелен": { r: 0, g: 255, b: 0 },
  "жълто": { r: 255, g: 255, b: 0 },
  "жълт": { r: 255, g: 255, b: 0 },
  "бяло": { r: 255, g: 255, b: 255 },
  "бял": { r: 255, g: 255, b: 255 },
  "оранжево": { r: 255, g: 165, b: 0 },
  "оранжев": { r: 255, g: 165, b: 0 },
  "лилаво": { r: 128, g: 0, b: 128 },
  "лилав": { r: 128, g: 0, b: 128 },
  "розово": { r: 255, g: 20, b: 147 },
  "розов": { r: 255, g: 20, b: 147 },
  "тюркоаз": { r: 0, g: 128, b: 128 },
  "тюркоазен": { r: 0, g: 128, b: 128 },
};

const ROOM_MAP: Record<string, string[]> = {
  "хол": ["хол", "дневна", "всекидневна"],
  "спалня": ["спалня", "стая"],
  "кухня": ["кухня", "кухненски"],
  "баня": ["баня", "тоалетна", "санитарен"],
  "коридор": ["коридор", "антре", "антрето"],
  "тераса": ["тераса", "балкон"],
  "гараж": ["гараж"],
  "детска": ["детска"],
};

const DEVICE_TYPE_MAP: Record<string, string[]> = {
  "light": ["светлина", "лампа", "лампи", "осветление", "крушка", "крушките"],
  "switch": ["ключ", "ключа", "ключове", "превключвател"],
  "relay": ["реле", "релето"],
  "socket": ["контакт", "контакта", "щепсел"],
  "curtain": ["завеса", "завеси", "щора", "щори"],
  "fan": ["вентилатор", "вентилатора"],
};

function extractNumber(text: string): number | null {
  const match = text.match(/(\d+)/);
  return match ? parseInt(match[1]) : null;
}

function findColor(text: string): { r: number; g: number; b: number } | null {
  for (const [word, color] of Object.entries(COLOR_MAP)) {
    if (text.toLowerCase().includes(word)) {
      return color;
    }
  }
  return null;
}

function findRoom(text: string): string | null {
  const lower = text.toLowerCase();
  for (const [room, keywords] of Object.entries(ROOM_MAP)) {
    if (keywords.some((kw) => lower.includes(kw))) {
      return room;
    }
  }
  return null;
}

function findDeviceType(text: string): string | null {
  const lower = text.toLowerCase();
  for (const [type, keywords] of Object.entries(DEVICE_TYPE_MAP)) {
    if (keywords.some((kw) => lower.includes(kw))) {
      return type;
    }
  }
  return null;
}

export function parseVoiceCommand(text: string): ParsedCommand {
  const lower = text.toLowerCase().trim();

  const isTurnOn = TURN_ON_PHRASES.some((phrase) => lower.includes(phrase));
  const isTurnOff = TURN_OFF_PHRASES.some((phrase) => lower.includes(phrase));
  const hasBrightness = BRIGHTNESS_PHRASES.some((phrase) => lower.includes(phrase));
  const color = findColor(lower);
  const room = findRoom(lower);
  const deviceType = findDeviceType(lower);

  if (lower.includes("статус") || lower.includes("как е") || lower.includes("информация")) {
    return {
      understood: true,
      response: "Ще проверя статуса на устройствата.",
      action: "get_status",
      roomFilter: room || undefined,
      typeFilter: deviceType || undefined,
    };
  }

  if (color) {
    return {
      understood: true,
      response: `Ще промяна цвета на ${room ? room + "та" : "устройството"}.`,
      action: "set_color",
      command: { command: "set_color", value: color },
      roomFilter: room || undefined,
      typeFilter: deviceType || "rgb_light",
    };
  }

  if (hasBrightness) {
    const num = extractNumber(lower);
    const brightness = num || (lower.includes("по-ярко") ? 80 : lower.includes("по-тъмно") ? 20 : 50);
    return {
      understood: true,
      response: `Ще задам яркост ${brightness}% ${room ? "в " + room + "та" : ""}.`,
      action: "set_brightness",
      command: { command: "set_brightness", value: { brightness } },
      roomFilter: room || undefined,
      typeFilter: deviceType || "light",
    };
  }

  if (isTurnOn && !isTurnOff) {
    const roomText = room ? `в ${room}та` : "";
    const deviceText = deviceType === "light" ? "светлините" : deviceType === "socket" ? "контакта" : "устройствата";
    return {
      understood: true,
      response: `Включвам ${deviceText} ${roomText}.`.trim(),
      action: "turn_on",
      command: { command: "turn_on" },
      roomFilter: room || undefined,
      typeFilter: deviceType || undefined,
    };
  }

  if (isTurnOff && !isTurnOn) {
    const roomText = room ? `в ${room}та` : "";
    const deviceText = deviceType === "light" ? "светлините" : deviceType === "socket" ? "контакта" : "устройствата";
    return {
      understood: true,
      response: `Изключвам ${deviceText} ${roomText}.`.trim(),
      action: "turn_off",
      command: { command: "turn_off" },
      roomFilter: room || undefined,
      typeFilter: deviceType || undefined,
    };
  }

  if (lower.includes("здравей") || lower.includes("здрасти") || lower.includes("добър")) {
    return {
      understood: true,
      response: "Здравейте! Аз съм Мони, вашият умен домашен асистент. Как мога да помогна?",
      action: "greet",
    };
  }

  if (lower.includes("помощ") || lower.includes("помогни") || lower.includes("какво")) {
    return {
      understood: true,
      response:
        "Мога да включвам и изключвам устройства, да регулирам яркостта и цвета на лампите, да отварям и затварям завесите. Просто ми кажете какво да направя!",
      action: "help",
    };
  }

  return {
    understood: false,
    response: `Не разбрах командата "${text}". Моля, опитайте отново. Например: "включи светлините в хола" или "изключи всичко в спалнята". Аз съм Мони и ще направя всичко възможно да помогна!`,
  };
}
