import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Language = "ru" | "uk" | "en";

const copy = {
  "language.label": ["Язык", "Мова", "Language"],
  "language.ru": ["Русский", "Російська", "Russian"],
  "language.uk": ["Українська", "Українська", "Ukrainian"],
  "language.en": ["English", "English", "English"],
  "nav.signals": ["Сигналы", "Сигнали", "Signals"],
  "nav.history": ["История", "Історія", "History"],
  "nav.learn": ["Обучение", "Навчання", "Learn"],
  "nav.profile": ["Профиль", "Профіль", "Profile"],
  "nav.rewards": ["Колесо", "Колесо", "Rewards"],
  "rewards.club": ["Бонусная программа", "Бонусна програма", "Bonus program"],
  "rewards.title": ["Колесо бонусов", "Колесо бонусів", "Bonus wheel"],
  "rewards.intro": [
    "Крутите колесо фортуны и получайте бонусные монеты.",
    "Крутіть колесо фортуни та отримуйте бонусні монети.",
    "Spin the fortune wheel and earn bonus coins.",
  ],
  "rewards.balance": ["Баланс монет", "Баланс монет", "Coin balance"],
  "rewards.notMoney": ["Монеты", "Монети", "Coins"],
  "rewards.points": ["монет", "монет", "coins"],
  "rewards.spin": ["Прокрутить", "Прокрутити", "Spin"],
  "rewards.spinZero": ["Прокрутить · начисление 0 монет", "Прокрутити · нарахування 0 монет", "Spin · award 0 coins"],
  "rewards.remainingAllowance": ["Осталось по общему лимиту: {remaining} из {limit} монет.", "Залишилося за загальним лімітом: {remaining} із {limit} монет.", "Remaining allowance: {remaining} of {limit} coins."],
  "rewards.capReached": [
    "Лимит монет на аккаунт исчерпан.",
    "Ліміт монет на акаунт вичерпано.",
    "Account coin limit reached.",
  ],
  "rewards.spinning": ["Колесо крутится…", "Колесо крутиться…", "Spinning…"],
  "rewards.tomorrow": ["Ждём следующую прокрутку", "Чекаємо наступне обертання", "Waiting for next spin"],
  "rewards.finished": ["Доступ завершён", "Доступ завершено", "Access finished"],
  "rewards.result": ["Начислено: {prize} монет.", "Нараховано: {prize} монет.", "Credited: {prize} coins."],
  "rewards.resultZero": ["Выпало 0 монет.", "Випало 0 монет.", "You got 0 coins."],
  "rewards.history": ["История прокруток", "Історія обертань", "Spin history"],
  "rewards.empty": ["Пока нет прокруток.", "Поки немає обертань.", "No spins yet."],
  "rewards.accessTitle": ["Доступ и статус", "Доступ і статус", "Access and status"],
  "rewards.rules": [
    "Доступ открывается автоматически: подтверждённые пополнения за последние 3 дня в сумме от 5 000 ₽ — колесо ×1, от 20 000 ₽ — ×4, от 50 000 ₽ — ×10. Доступ до трёх суток: одна прокрутка за 24 часа, максимум три.",
    "Доступ відкривається автоматично: підтверджені поповнення за останні 3 дні в сумі від 5 000 ₽ — колесо ×1, від 20 000 ₽ — ×4, від 50 000 ₽ — ×10. Доступ до трьох діб: одне обертання за 24 години, максимум три.",
    "Access opens automatically: confirmed deposits within the last 3 days totaling ₽5,000 unlock ×1, ₽20,000 unlock ×4, ₽50,000 unlock ×10. Access lasts up to three days: one spin per 24 hours, three total.",
  ],
  "rewards.multiplier": ["Ранг ×{n}", "Ранг ×{n}", "Tier ×{n}"],
  "rewards.adminPermanent": ["Постоянный админ-доступ · максимальный ранг ×10", "Постійний адмін-доступ · максимальний ранг ×10", "Permanent administrator access · maximum tier ×10"],
  "rewards.adminRules": [
    "Администратору пополнения не нужны: ранг ×10 постоянный. Одна прокрутка за 24 часа; периоды продлеваются автоматически.",
    "Адміністратору поповнення не потрібні: ранг ×10 постійний. Одне обертання за 24 години; періоди подовжуються автоматично.",
    "Administrators need no deposits: tier ×10 is permanent. One spin per 24 hours; periods renew automatically.",
  ],
  "rewards.autoOpened": ["Доступ открыт автоматически. Активировать ничего не нужно.", "Доступ відкрито автоматично. Нічого активувати не потрібно.", "Access opened automatically. No activation is needed."],
  "rewards.waitingAuto": ["Пополнения проверяются автоматически. Когда API подтвердит нужную сумму, прокрутка станет доступна.", "Поповнення перевіряються автоматично. Коли API підтвердить потрібну суму, обертання стане доступним.", "Deposits are checked automatically. Once confirmed, spinning becomes available."],
  "rewards.currentPeriod": ["Период {n}", "Період {n}", "Period {n}"],
  "rewards.terminal": [
    "Все дальнейшие прокрутки дают 0 монет.",
    "Усі подальші обертання дають 0 монет.",
    "All further spins give 0 coins.",
  ],
  "rewards.wheelLabel": ["Колесо: {list}", "Колесо: {list}", "Wheel: {list}"],
  "rewards.confirmedDeposits": ["Подтверждено за 3 дня: {amount} ₽", "Підтверджено за 3 дні: {amount} ₽", "Confirmed in 3 days: ₽{amount}"],
  "rewards.accessUntil": ["Доступ до {date}. Осталось прокруток: {count}.", "Доступ до {date}. Залишилося обертань: {count}.", "Access until {date}. Spins remaining: {count}."],
  "rewards.nextSpinAt": ["Следующая прокрутка: {date}.", "Наступне обертання: {date}.", "Next spin: {date}."],
  "rewards.noSpinsLeft": ["Прокрутки этого доступа закончились.", "Обертання цього доступу закінчились.", "No spins left in this access period."],
  "rewards.locked": ["Доступ закрыт: нет нового подтверждённого пополнения от 5 000 ₽.", "Доступ закрито: немає нового підтвердженого поповнення від 5 000 ₽.", "Access closed: no new confirmed deposit of at least ₽5,000."],
  "rewards.checking": ["Проверяем пополнения…", "Перевіряємо поповнення…", "Checking deposits…"],
  "rewards.refresh": ["Проверить сейчас", "Перевірити зараз", "Check now"],
  "rewards.checkedAt": ["Последняя успешная проверка: {date}.", "Остання успішна перевірка: {date}.", "Last successful check: {date}."],
  "rewards.fixedTerms": [
    "Первый доступ: ×1 даёт 50, затем 100, затем 0; ×4 — 500, затем 0, затем 0; ×10 — 700, затем 0, затем 0. Со второго доступа все прокрутки дают 0. Общий лимит 700 монет на аккаунт.",
    "Перший доступ: ×1 дає 50, потім 100, потім 0; ×4 — 500, потім 0, потім 0; ×10 — 700, потім 0, потім 0. З другого доступу всі обертання дають 0. Загальний ліміт 700 монет на акаунт.",
    "First access: ×1 pays 50, then 100, then 0; ×4 pays 500, then 0, then 0; ×10 pays 700, then 0, then 0. From the second access onward every spin pays 0. Lifetime cap is 700 coins per account.",
  ],
  "rewards.retryCheck": ["Ждём автоматическую проверку", "Чекаємо автоматичної перевірки", "Waiting for automatic check"],
  "rewards.checkUnavailable": [
    "Сейчас API не подтвердил пополнения. Баланс сохранён, прокрутка временно недоступна.",
    "Зараз API не підтвердив поповнення. Баланс збережено, обертання тимчасово недоступне.",
    "The API could not confirm deposits right now. Your balance is saved and spinning is temporarily unavailable.",
  ],
  "rewards.autoChecks": [
    "Пока сервер работает, фоновая очередь проверяет пополнения.",
    "Поки сервер працює, фонова черга перевіряє поповнення.",
    "While the server runs, background checks process deposits.",
  ],
  "rewards.depositToSpin": ["Нет доступа", "Немає доступу", "No access"],
  "rewards.dailyLimit": ["Не чаще одной прокрутки за 24 часа.", "Не частіше одного обертання за 24 години.", "At most one spin per 24 hours."],
  "rewards.disclaimer": [
    "Начисления и лимиты хранятся на сервере для вашего Pocket Option ID.",
    "Нарахування та ліміти зберігаються на сервері для вашого Pocket Option ID.",
    "Awards and limits are stored on the server for your Pocket Option ID.",
  ],
  "rewards.serverError": ["Ошибка сервера. Попробуйте позже.", "Помилка сервера. Спробуйте пізніше.", "Server error. Try again later."],
  "rewards.trackingNote": ["Проверка пополнений идёт автоматически.", "Перевірка поповнень іде автоматично.", "Deposit checks run automatically."],
  "rewards.legacyPoints": ["Старые очки на устройстве: {amount}", "Старі очки на пристрої: {amount}", "Legacy device points: {amount}"],
  "gate.loadingAccess": ["Загрузка…", "Завантаження…", "Loading…"],
  "common.ok": ["OK", "OK", "OK"],
} as const;

type MessageKey = keyof typeof copy;
type ContextValue = {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: MessageKey, values?: Record<string, string | number>) => string;
};

const LanguageContext = createContext<ContextValue | null>(null);
const STORAGE_KEY = "prime_bot_language";
const languageIndex: Record<Language, number> = { ru: 0, uk: 1, en: 2 };

function isLanguage(value: string | null): value is Language {
  return value === "ru" || value === "uk" || value === "en";
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>("ru");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (isLanguage(saved)) setLanguage(saved);
    } catch {
      // Keep Russian as the default if storage is unavailable.
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      window.localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // The selector remains usable for the current session without storage.
    }
  }, [language]);

  const value = useMemo<ContextValue>(
    () => ({
      language,
      setLanguage,
      t: (key, values) => {
        let result = (copy[key]?.[languageIndex[language]] ?? String(key)) as string;
        for (const [name, value] of Object.entries(values ?? {})) {
          result = result.replaceAll(`{${name}}`, String(value));
        }
        return result;
      },
    }),
    [language],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage must be used inside LanguageProvider");
  return value;
}

export function formatExpiryForLanguage(seconds: number, language: Language) {
  if (seconds === 30) {
    return language === "en" ? "30 sec" : language === "uk" ? "30 с" : "30 сек";
  }
  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const hourUnit = language === "en" ? "h" : language === "uk" ? "год" : "ч";
  const minuteUnit = language === "en" ? "min" : language === "uk" ? "хв" : "мин";
  if (hours && minutes) return `${hours} ${hourUnit} ${minutes} ${minuteUnit}`;
  if (hours) return `${hours} ${hourUnit}`;
  return `${totalMinutes} ${minuteUnit}`;
}
