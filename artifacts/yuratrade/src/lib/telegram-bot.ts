import { levelForBalance, levels } from "./levels.ts";
import { isAdminId } from "./pocket-admin.ts";
import { maintenanceNotice } from "./maintenance-policy.ts";
import { POCKET_OPTION_REFERRAL_URL } from "./pocket-gate-config.ts";
import type { PocketGateVerification } from "./pocket-gate.ts";

export const ALREADY_REGISTERED_CALLBACK_DATA = "already_registered";
const TEAM_CONTACT_URL = "https://t.me/m/ZCTiAEHtMGU6";

export type TelegramLocale = "ru" | "uk" | "en";

const messages: Record<
  TelegramLocale,
  {
    start: string;
    register: string;
    alreadyRegistered: string;
    askId: string;
    invalidId: string;
    notRegistered: string;
    depositRequired: string;
    alreadyLinked: string;
    rateLimited: string;
    unavailable: string;
    adminVerified: string;
    noLevel: string;
    verified: (level: string, limit: string) => string;
    unlimited: string;
    tierNames: Record<"iskra" | "vector" | "apex", string>;
    dailyLimit: (count: number) => string;
    openSignalAI: string;
    chooseLanguage: string;
    instructions: string;
    support: string;
    joinTeam: string;
    rewards: string;
    chooseLanguagePrompt: string;
    languageChanged: string;
    instructionsText: string;
  }
> = {
  ru: {
    start: "Для обычного доступа зарегистрируйтесь в Pocket Option по партнёрской ссылке и внесите депозит. Если у вас настроенный админ-ID, регистрация и депозит не нужны: нажмите «Уже зарегистрирован» и отправьте свой Pocket Option ID.",
    register: "Регистрация в Pocket Option",
    alreadyRegistered: "Уже зарегистрирован",
    askId: "Отправьте Pocket Option ID ответом на это сообщение. Обычные ID состоят из 9 цифр; настроенные админ-ID тоже принимаются.",
    invalidId: "Обычный ID должен состоять ровно из 9 цифр. Нажмите «Уже зарегистрирован» и отправьте ID ещё раз.",
    notRegistered: "По этому ID не найдена регистрация через партнёрскую ссылку PRIME BOT. Сначала зарегистрируйтесь по кнопке /start.",
    depositRequired: "Регистрация найдена, но Pocket Option пока не подтвердил депозит. Попробуйте проверить ID позже.",
    alreadyLinked: "Этот Pocket Option ID или Telegram-аккаунт уже связан с другой учётной записью. Изменить привязку здесь нельзя.",
    rateLimited: "Слишком много попыток проверки. Попробуйте снова через час.",
    unavailable: "Не удалось проверить ID сейчас. Попробуйте позже.",
    adminVerified: "Админ-доступ включён. Дневного лимита нет.",
    noLevel: "Pocket Option ID подтверждён и связан. Депозит найден, но для доступа к сигналам нужен текущий баланс от $50.",
    verified: (level, limit) => `Pocket Option ID подтверждён и связан с этим Telegram-аккаунтом.\nУровень: ${level}.\nДневной лимит: ${limit}.`,
    unlimited: "без дневного лимита",
    tierNames: { iskra: "Базовый", vector: "Профессиональный", apex: "Глубокий" },
    dailyLimit: (count) => `${count} сигналов`,
    openSignalAI: "Открыть SignalAI",
    chooseLanguage: "Выбрать язык",
    instructions: "Инструкция",
    support: "Поддержка",
    joinTeam: "Попасть в команду",
    rewards: "Колесо фортуны",
    chooseLanguagePrompt: "Выберите язык:",
    languageChanged: "Язык изменён.",
    instructionsText: "Как пользоваться SignalAI:\n1. Нажмите «Открыть SignalAI».\n2. Выберите доступную валютную пару и срок сигнала.\n3. Дождитесь окончания таймера и проверьте актуальные котировки перед входом.\n\nСделки выполняются вручную. Сигналы не гарантируют прибыль — торгуйте ответственно.",
  },
  uk: {
    start: "Для звичайного доступу зареєструйтеся в Pocket Option за партнерським посиланням і внесіть депозит. Якщо у вас налаштований адмін-ID, реєстрація та депозит не потрібні: натисніть «Уже зареєстрований» і надішліть свій Pocket Option ID.",
    register: "Реєстрація в Pocket Option",
    alreadyRegistered: "Уже зареєстрований",
    askId: "Надішліть Pocket Option ID у відповідь на це повідомлення. Звичайні ID містять 9 цифр; налаштовані адмін-ID також приймаються.",
    invalidId: "Звичайний ID має містити рівно 9 цифр. Натисніть «Уже зареєстрований» і надішліть ID ще раз.",
    notRegistered: "За цим ID не знайдено реєстрацію за партнерським посиланням PRIME BOT. Спочатку зареєструйтеся кнопкою /start.",
    depositRequired: "Реєстрацію знайдено, але Pocket Option ще не підтвердив депозит. Спробуйте перевірити ID пізніше.",
    alreadyLinked: "Цей Pocket Option ID або Telegram-акаунт уже пов’язаний з іншим обліковим записом. Змінити прив’язку тут не можна.",
    rateLimited: "Забагато спроб перевірки. Спробуйте знову за годину.",
    unavailable: "Зараз не вдалося перевірити ID. Спробуйте пізніше.",
    adminVerified: "Адмін-доступ увімкнено. Денний ліміт не застосовується.",
    noLevel: "Pocket Option ID підтверджено та пов’язано. Депозит знайдено, але для доступу до сигналів потрібен поточний баланс від $50.",
    verified: (level, limit) => `Pocket Option ID підтверджено та пов’язано з цим Telegram-акаунтом.\nРівень: ${level}.\nДенний ліміт: ${limit}.`,
    unlimited: "без денного ліміту",
    tierNames: { iskra: "Базовий", vector: "Професійний", apex: "Глибокий" },
    dailyLimit: (count) => `${count} сигналів`,
    openSignalAI: "Відкрити SignalAI",
    chooseLanguage: "Обрати мову",
    instructions: "Інструкція",
    support: "Підтримка",
    joinTeam: "Приєднатися до команди",
    rewards: "Колесо фортуни",
    chooseLanguagePrompt: "Оберіть мову:",
    languageChanged: "Мову змінено.",
    instructionsText: "Як користуватися SignalAI:\n1. Натисніть «Відкрити SignalAI».\n2. Оберіть доступну валютну пару та строк сигналу.\n3. Дочекайтеся завершення таймера й перевірте актуальні котирування перед входом.\n\nУгоди виконуються вручну. Сигнали не гарантують прибуток — торгуйте відповідально.",
  },
  en: {
    start: "Regular access requires Pocket Option registration through the partner link and a deposit. If you have a configured admin ID, registration and a deposit are not required: tap “Already registered” and send your Pocket Option ID.",
    register: "Register with Pocket Option",
    alreadyRegistered: "Already registered",
    askId: "Reply to this message with your Pocket Option ID. Regular IDs have 9 digits; configured admin IDs are accepted too.",
    invalidId: "A regular ID must contain exactly 9 digits. Tap “Already registered” and send it again.",
    notRegistered: "This ID is not registered through PRIME BOT’s partner link. Register using the button in /start first.",
    depositRequired: "The registration was found, but Pocket Option has not confirmed a deposit yet. Try again later.",
    alreadyLinked: "This Pocket Option ID or Telegram account is already linked to another account. The link cannot be changed here.",
    rateLimited: "Too many verification attempts. Try again in an hour.",
    unavailable: "The ID could not be verified right now. Try again later.",
    adminVerified: "Admin access is enabled. There is no daily signal limit.",
    noLevel: "The Pocket Option ID is verified and linked. A deposit was found, but signals require a current balance of at least $50.",
    verified: (level, limit) => `The Pocket Option ID is verified and linked to this Telegram account.\nLevel: ${level}.\nDaily limit: ${limit}.`,
    unlimited: "unlimited",
    tierNames: { iskra: "Basic", vector: "Professional", apex: "Deep" },
    dailyLimit: (count) => `${count} signals`,
    openSignalAI: "Open SignalAI",
    chooseLanguage: "Choose language",
    instructions: "Instructions",
    support: "Support",
    joinTeam: "Join the team",
    rewards: "Fortune wheel",
    chooseLanguagePrompt: "Choose a language:",
    languageChanged: "Language updated.",
    instructionsText: "How to use SignalAI:\n1. Tap “Open SignalAI”.\n2. Choose an available currency pair and signal expiry.\n3. Wait for the timer to finish and check the latest quote before entering.\n\nTrades are placed manually. Signals do not guarantee profit — trade responsibly.",
  },
};

const SIGNAL_AI_URL = "https://yura-trade-trading-dashboard.replit.app/";
const SUPPORT_URL = "https://t.me/vladosprime1";
export const TELEGRAM_LANGUAGE_CALLBACK_DATA = "primebot:language";
export const TELEGRAM_INSTRUCTIONS_CALLBACK_DATA = "primebot:instructions";
const LOCALE_CALLBACK_PREFIX = "primebot:locale:";
const telegramLocales: TelegramLocale[] = ["ru", "uk", "en"];

export function telegramLocale(languageCode?: string): TelegramLocale {
  const language = languageCode?.toLowerCase() ?? "";
  if (language.startsWith("uk")) return "uk";
  if (language.startsWith("en")) return "en";
  return "ru";
}

export function parseTelegramLocale(value: unknown): TelegramLocale | null {
  return typeof value === "string" &&
      telegramLocales.includes(value as TelegramLocale)
    ? value as TelegramLocale
    : null;
}

export function telegramLocaleCallbackData(locale: TelegramLocale): string {
  return `${LOCALE_CALLBACK_PREFIX}${locale}`;
}

export function parseTelegramLocaleCallbackData(
  value: unknown,
): TelegramLocale | null {
  if (typeof value !== "string" || !value.startsWith(LOCALE_CALLBACK_PREFIX)) {
    return null;
  }
  return parseTelegramLocale(value.slice(LOCALE_CALLBACK_PREFIX.length));
}

export function buildTelegramMainMenuMarkup(languageCode?: string) {
  const copy = messages[telegramLocale(languageCode)];
  return {
    inline_keyboard: [
      [{ text: copy.openSignalAI, web_app: { url: SIGNAL_AI_URL } }],
      [{
        text: copy.chooseLanguage,
        callback_data: TELEGRAM_LANGUAGE_CALLBACK_DATA,
      }],
      [{
        text: copy.instructions,
        callback_data: TELEGRAM_INSTRUCTIONS_CALLBACK_DATA,
      }],
      [{ text: copy.support, url: SUPPORT_URL }],
      [{ text: copy.joinTeam, url: TEAM_CONTACT_URL }],
      [{ text: copy.rewards, web_app: { url: new URL("rewards", SIGNAL_AI_URL).href } }],
    ],
  };
}

export function buildTelegramLanguagePicker(languageCode?: string) {
  const copy = messages[telegramLocale(languageCode)];
  return {
    text: copy.chooseLanguagePrompt,
    reply_markup: {
      inline_keyboard: [[
        { text: "Русский", callback_data: telegramLocaleCallbackData("ru") },
        { text: "Українська", callback_data: telegramLocaleCallbackData("uk") },
        { text: "English", callback_data: telegramLocaleCallbackData("en") },
      ]],
    },
  };
}

export function buildTelegramInstructions(languageCode?: string) {
  return messages[telegramLocale(languageCode)].instructionsText;
}

export function buildTelegramLanguageChanged(languageCode?: string) {
  return messages[telegramLocale(languageCode)].languageChanged;
}

export function isTelegramStartCommand(text: unknown): text is string {
  return typeof text === "string" &&
    /^\/start(?:@[a-z0-9_]+)?(?:\s|$)/i.test(text.trim());
}

export function buildTelegramStartReply(languageCode?: string) {
  const copy = messages[telegramLocale(languageCode)];
  return {
    text: copy.start,
    reply_markup: {
      inline_keyboard: [
        [{ text: copy.register, url: POCKET_OPTION_REFERRAL_URL }],
        [{
          text: copy.alreadyRegistered,
          callback_data: ALREADY_REGISTERED_CALLBACK_DATA,
        }],
        [{ text: copy.joinTeam, url: TEAM_CONTACT_URL }],
      ],
    },
  };
}

export function buildTelegramPocketIdPrompt(languageCode?: string) {
  return messages[telegramLocale(languageCode)].askId;
}

export function isTelegramPocketIdPromptReply(
  replyTo: { text?: unknown; from?: { is_bot?: unknown } } | undefined,
): boolean {
  return replyTo?.from?.is_bot === true &&
    Object.values(messages).some((copy) => copy.askId === replyTo.text);
}

export function formatTelegramVerificationReply(
  result: PocketGateVerification,
  languageCode?: string,
  telegramUserId?: number | string | null,
): { text: string; retryWithId: boolean } {
  const locale = telegramLocale(languageCode);
  const copy = messages[locale];
  if (result.status !== "verified") {
    const responses: Record<
      Exclude<PocketGateVerification["status"], "verified">,
      string
    > = {
      invalid_id: copy.invalidId,
      not_registered: copy.notRegistered,
      deposit_required: copy.depositRequired,
      already_linked: copy.alreadyLinked,
      telegram_required: copy.unavailable,
      rate_limited: copy.rateLimited,
      check_unavailable: copy.unavailable,
      maintenance: maintenanceNotice(locale),
    };
    return {
      text: responses[result.status],
      retryWithId: result.status === "invalid_id",
    };
  }

  if (isAdminId(result.pocketId)) {
    return { text: copy.adminVerified, retryWithId: false };
  }

  const level = result.tierGrantId
    ? levels.find((item) => item.id === result.tierGrantId) ?? null
    : levelForBalance(result.depositAmount);
  if (!level) return { text: copy.noLevel, retryWithId: false };

  const levelName = copy.tierNames[level.id];
  const limit = level.daily === null
    ? copy.unlimited
    : copy.dailyLimit(level.daily);
  return {
    text: copy.verified(levelName, limit),
    retryWithId: false,
  };
}
