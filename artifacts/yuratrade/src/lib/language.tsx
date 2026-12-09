import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import restoredCopy from "./language-core.json";

export type Language = "ru" | "uk" | "en";

const copy = {
  ...restoredCopy,
  "language.label": ["Язык", "Мова", "Language"],
  "language.ru": ["Русский", "Російська", "Russian"],
  "language.uk": ["Українська", "Українська", "Ukrainian"],
  "language.en": ["English", "English", "English"],
  "gate.retrying": [
    "Сервис проверки временно занят. Повторим проверку автоматически после паузы — менять ID не нужно.",
    "Сервіс перевірки тимчасово зайнятий. Повторимо перевірку автоматично після паузи — змінювати ID не потрібно.",
    "The verification service is temporarily busy. We will retry automatically after the pause — no need to change your ID.",
  ],
  "gate.retryWaiting": ["Ожидаем повторной проверки…", "Очікуємо повторної перевірки…", "Waiting to retry…"],
  "nav.signals": ["Сигналы", "Сигнали", "Signals"],
  "nav.history": ["История", "Історія", "History"],
  "nav.learn": ["Обучение", "Навчання", "Learn"],
  "nav.profile": ["Профиль", "Профіль", "Profile"],
  "nav.rewards": ["Колесо", "Колесо", "Rewards"],
  "nav.admin": ["Админ", "Адмін", "Admin"],
  "nav.noLevel": ["Без уровня", "Без рівня", "No level"],
  "maintenance.title": ["Технические работы", "Технічні роботи", "Maintenance"],
  "maintenance.body": [
    "До 01:00 3 декабря по Киеву бот временно доступен только администраторам. После окончания работ обычный доступ восстановится автоматически.",
    "До 01:00 3 грудня за Києвом бот тимчасово доступний лише адміністраторам. Після завершення робіт звичайний доступ відновиться автоматично.",
    "Until 01:00 on December 3, Kyiv time, the bot is available to administrators only. Regular access will resume automatically.",
  ],
  "maintenance.once": ["Разовые работы, не ежедневное расписание.", "Разові роботи, не щоденний розклад.", "A one-time window, not a daily schedule."],
  "maintenance.admin": ["Войти с админ-доступом", "Увійти з адмін-доступом", "Administrator access"],
  "maintenance.retry": ["Проверить доступ", "Перевірити доступ", "Check access"],
  "maintenance.back": ["Назад", "Назад", "Back"],
  "maintenance.checkFailed": ["Не удалось проверить доступ. Попробуйте ещё раз.", "Не вдалося перевірити доступ. Спробуйте ще раз.", "Could not check access. Please try again."],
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
    "Доступ открывается автоматически: подтверждённые пополнения за последние 3 дня в сумме от 5 000 ₽ — колесо ×1, от 20 000 ₽ — ×4, от 50 000 ₽ — ×10. Доступ до трёх суток: одна прокрутка за 24 часа, максимум три. Повышение ранга меняет секторы следующих прокруток, но не продлевает доступ и не сбрасывает лимиты.",
    "Доступ відкривається автоматично: підтверджені поповнення за останні 3 дні в сумі від 5 000 ₽ — колесо ×1, від 20 000 ₽ — ×4, від 50 000 ₽ — ×10. Доступ до трьох діб: одне обертання за 24 години, максимум три. Підвищення рангу змінює сектори наступних обертань, але не подовжує доступ і не скидає ліміти.",
    "Access opens automatically: confirmed deposits within the last 3 days totaling ₽5,000 unlock the ×1 wheel, ₽20,000 unlock ×4, and ₽50,000 unlock ×10. Access lasts up to three days: one spin per 24 hours, three total. A higher tier changes the sectors of later spins without extending access or resetting limits.",
  ],
  "rewards.multiplier": ["Ранг ×{n}", "Ранг ×{n}", "Tier ×{n}"],
  "rewards.adminPermanent": ["Постоянный админ-доступ · максимальный ранг ×10", "Постійний адмін-доступ · максимальний ранг ×10", "Permanent administrator access · maximum tier ×10"],
  "rewards.adminRules": [
    "Администратору пополнения не нужны: ранг ×10 постоянный и не зависит от партнёрского API. Общий лимит 700 монет действует и для админов. Одна прокрутка за 24 часа; периоды продлеваются автоматически. Прежние начисления и использованные прокрутки сохраняются.",
    "Адміністратору поповнення не потрібні: ранг ×10 постійний і не залежить від партнерського API. Загальний ліміт 700 монет діє і для адмінів. Одне обертання за 24 години; періоди подовжуються автоматично. Попередні нарахування та використані обертання зберігаються.",
    "Administrators need no deposits: tier ×10 is permanent and independent of the partner API. The 700-coin lifetime cap also applies to admins. One spin per 24 hours; periods renew automatically. Earlier awards and used spins are preserved.",
  ],
  "rewards.autoOpened": ["Доступ открыт автоматически. Активировать ничего не нужно.", "Доступ відкрито автоматично. Нічого активувати не потрібно.", "Access opened automatically. No activation is needed."],
  "rewards.waitingAuto": ["Пополнения проверяются автоматически. Когда API подтвердит нужную сумму, прокрутка станет доступна без нажатия кнопок.", "Поповнення перевіряються автоматично. Коли API підтвердить потрібну суму, обертання стане доступним без натискання кнопок.", "Deposits are checked automatically. Once the API confirms the required amount, spinning becomes available without pressing a verification button."],
  "rewards.schemeTitle": ["Условия программы", "Умови програми", "Program terms"],
  "rewards.period": ["Период доступа {n}", "Період доступу {n}", "Access period {n}"],
  "rewards.periodLater": ["Период 3 и далее", "Період 3 і далі", "Period 3 and later"],
  "rewards.schemeMax": ["", "", ""],
  "rewards.currentPeriod": ["Период {n}", "Період {n}", "Period {n}"],
  "rewards.terminal": [
    "Все дальнейшие прокрутки дают 0 монет.",
    "Усі подальші обертання дають 0 монет.",
    "All further spins give 0 coins.",
  ],
  "rewards.nextPrize": ["", "", ""],
  "rewards.used": ["использовано", "використано", "used"],
  "rewards.next": ["следующий", "наступний", "next"],
  "rewards.wheelLabel": ["Колесо: {list}", "Колесо: {list}", "Wheel: {list}"],
  "rewards.confirmedDeposits": ["Подтверждено за 3 дня: {amount} ₽", "Підтверджено за 3 дні: {amount} ₽", "Confirmed in 3 days: ₽{amount}"],
  "rewards.accessUntil": ["Доступ до {date}. Осталось прокруток: {count}.", "Доступ до {date}. Залишилося обертань: {count}.", "Access until {date}. Spins remaining: {count}."],
  "rewards.nextSpinAt": ["Следующая прокрутка: {date}.", "Наступне обертання: {date}.", "Next spin: {date}."],
  "rewards.noSpinsLeft": ["Повторные 3 вращения будут доступны после нового пополнения от 5000 рублей на ваш аккаунт Pocket Option", "Повторні 3 обертання будуть доступні після нового поповнення від 5000 рублів на ваш акаунт Pocket Option", "Three more spins will be available after a new deposit of at least 5,000 rubles to your Pocket Option account."],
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
    "Сейчас API не подтвердил пополнения. Баланс сохранён, прокрутка временно недоступна. Проверка повторится автоматически; при желании можно проверить сейчас.",
    "Зараз API не підтвердив поповнення. Баланс збережено, обертання тимчасово недоступне. Перевірка повториться автоматично; за бажанням можна перевірити зараз.",
    "The API could not confirm deposits right now. Your balance is saved and spinning is temporarily unavailable. Checks retry automatically; you may also check now.",
  ],
  "rewards.autoChecks": [
    "Пока сервер работает, фоновая очередь проверяет пополнения с целевым интервалом в минуту, даже если Mini App закрыт. Открытый экран обновляется автоматически каждые 15 секунд и при возвращении в приложение.",
    "Поки сервер працює, фонова черга перевіряє поповнення з цільовим інтервалом у хвилину, навіть якщо Mini App закрито. Відкритий екран оновлюється автоматично кожні 15 секунд і при поверненні в застосунок.",
    "While the server runs, queued background checks target a one-minute interval even with the Mini App closed. The open screen refreshes every 15 seconds and when you return.",
  ],
  "rewards.depositToSpin": ["Нет доступа", "Немає доступу", "No access"],
  "rewards.dailyLimit": ["Не чаще одной прокрутки за 24 часа. Повторный запрос не начисляет монеты повторно.", "Не частіше одного обертання за 24 години. Повторний запит не нараховує монети повторно.", "At most one spin per 24 hours. Retrying never credits coins twice."],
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
        const entry = copy[key as MessageKey];
        let result = (entry ? entry[languageIndex[language]] : String(key)) as string;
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
