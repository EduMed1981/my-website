# EduMed — защита контента (текущая задача)

Пользователь выбрал: водяной знак + одна активная сессия, в свободном поле написал «все»
→ делаю все четыре пункта.

## Сделано

- [x] `schema.ts` — таблица `lesson_views` (userId, lessonId, viewedAt + 2 индекса)
- [x] `bun run db:push` — применено успешно
- [x] `middleware/auth.ts` — `SessionUser.code` (leftJoin accessCodes), нужен для водяного знака
- [x] `routes/auth.ts` — один код = один студент (привязка к первому вошедшему,
      возврат по тому же имени без расхода uses, чужое имя → FORBIDDEN);
      одна активная сессия (delete sessions по userId перед вставкой нового токена);
      убрал ранний `uses >= maxUses` (блокировал возврат студента), проверка теперь в else-ветке
- [x] `routes/catalog.ts` — запись в `lesson_views` при открытии урока
- [x] `routes/admin.ts` — `unbindStudent` (удалить студента + сбросить uses кода), `views` (журнал, 300 записей)

## В работе

- [ ] `components/player.tsx` — водяной знак: импорт `useMe` добавлен, сам оверлей ещё НЕТ.
      План: `useMe()` → name + code, div поверх видео (z выше слоя-кнопки, `pointer-events-none`),
      текст `${name} · ${code}`, ~35% прозрачности, медленная анимация перемещения (keyframes в styles.css)

## Осталось

- [ ] `styles.css` — keyframes `drift` для водяного знака
- [ ] `queries/admin.ts` — хуки `useViews`, `useUnbindStudent`
- [ ] `pages/admin.tsx` — таб «Журнал просмотров», кнопка «Отвязать» в табе Студенты
- [ ] `bun run lint` + `bun run build`
- [ ] `python3 /tmp/check.py` — e2e; учесть: MED-DEMO уже привязан к «Иван Петров» из прошлых тестов,
      MED-ADMIN — к «Преподаватель Смирнов». Входить теми же именами, иначе FORBIDDEN
- [ ] `deliver` (website, /home/user/edumed, порт 4200) + сказать про пуш в GitHub (нужен новый токен, старый отозван)

## Важно помнить

- Порт 4200 фиксирован, файлы `__*` не трогать
- Пользователь уже опубликовал сайт на Runable; база продакшена та же Turso → изменения схемы уже применены
- Старый GitHub-токен отозван, файл `/home/user/.secrets/github.env` удалён

## 2026-09-09 — защита контента: готово и проверено
- Водяной знак (имя · код) поверх плеера — виден, не мешает управлению.
- Один код = один студент: чужое имя по коду → отклонено.
- Одна активная сессия: старый токен → 401 после входа с другого устройства.
- Журнал просмотров в админке заполняется; кнопка «Отвязать» в Студентах работает.
- lint 0 ошибок, build успешно.
- Решение пользователя: тестовые записи студентов НЕ удалять (отвяжет сам), демо-коды НЕ отзывать.

## 2026-09-09 — водяной знак: режим показа изменён
- Постоянное перемещение (drift) убрано — мешало смотреть.
- Теперь: 5 с в начале ролика, затем 5 с каждые 15 минут воспроизведения, плавное появление 600 мс.
- Позиция меняется по кругу: 5 точек кадра (WATERMARK_SPOTS в player.tsx).
- Проверено e2e: t=2 c → opacity 1; t=8 c → 0; после перемотки t=901..905 → 1; t=906 → 0.

## 2026-09-09 — интерфейс переведён на немецкий
- Все страницы, админка, aria-подписи, сообщения об ошибках API — на немецком.
- index.html: lang="de", title и meta description переведены.
- Даты в админке: Intl.DateTimeFormat("de-DE").
- С формы входа убрана подсказка с демо-кодами MED-DEMO / MED-ADMIN (админ-код был виден публично).
- Не переведён api/database/seed.ts (демо-контент на русском, не выполняется — база уже заполнена).

## 2026-09-09 — длительность видео убрана из интерфейса
- Каталог курсов: снят суммарный хронометраж, остался только счётчик уроков.
- Страница курса, страница урока (описание и оглавление), поиск: время не показывается.
- Админка: убрана колонка длительности в списке уроков и поле «Dauer in Minuten» в форме.
- Колонка duration_min в базе оставлена (миграция не требуется), просто нигде не отображается.

## 2026-09-09 — привязка к устройству (второй девайс заблокирован)
- Причина: пользователь смог войти одним кодом и одним именем с двух устройств.
  Раньше «одна сессия» лишь гасила старый токен, но старое устройство узнавало об этом
  только при следующем запросе (страница из кеша, видео крутится без обращений к серверу).
- schema.ts → users: добавлены device_id, device_label (bun run db:push выполнен).
- auth.login: принимает deviceId + deviceLabel. Тот же devideId → вход разрешён;
  другой → FORBIDDEN «Dieser Zugang ist an ein anderes Gerät gebunden…». Первый вход привязывает устройство.
- web/lib/api.ts: getDeviceId() (localStorage `edumed_device`, uuid) и getDeviceLabel() (браузер · ОС).
- queries/auth.ts: useMe с refetchInterval 20 с (в фоне тоже) → при 401 токен стирается,
  queryClient.clear(), плеер размонтируется (видео останавливается), на форме входа
  показывается takeKickedNotice(): «Die Sitzung wurde beendet, weil dieser Zugang auf einem anderen Gerät verwendet wurde.»
- admin.releaseDevice (id) — снимает привязку и сессии, прогресс сохраняется.
  В админке колонка «Gerät» и кнопка «Gerät freigeben» (иконка Smartphone) рядом с «Trennen».
- students теперь возвращает hasDevice + deviceLabel.
- Проверено: A-первый вход ok, A-повторный ok, B → 403, releaseDevice → B ok;
  e2e в браузере — выкидывает через ~16-20 с, iframe плеера исчезает, ошибок в консоли нет.
- Тестовые данные удалены, uses кодов сброшены, у user 5 привязка снята. lint 0, build ok.

## 2026-09-11 — «Не защищено» в адресной строке: принудительный HTTPS
- Причина: http://www.edu-med.net отдавал сайт со статусом 200 без редиректа на https.
  Если вбить домен без схемы, браузер сначала идёт по http → надпись «Не защищено»
  (Chrome сам апгрейдит через пару секунд, отсюда «исчезает»).
- Серверный редирект невозможен: статику отдаёт __server.ts (template-managed), Hono получает только /api.
- index.html: инлайн-скрипт в <head> — при protocol === "http:" сразу location.replace на https
  (исключения: localhost, 127.0.0.1, 0.0.0.0, ::1 — dev не ломается).
- api/index.ts: обёртка app.fetch добавляет Strict-Transport-Security (max-age=1 год, includeSubDomains)
  на каждый API-ответ, пришедший по https (по x-forwarded-proto). После первого визита
  браузер сам переписывает http → https, до сети открытый запрос не уходит.
- Проверено: HSTS в ответе при x-forwarded-proto: https, локально по http заголовка нет,
  /api/rpc/ping работает, страница на localhost открывается без редирект-петли. lint 0, build ok.

## 2026-09-11 — Android-приложение (Expo, packages/mobile): экраны готовы и проверены
- Экраны: вход по коду (platform "mobile"), табы Kurse / Suche / Zugang, курс `/courses/[id]`,
  урок `/lessons/[id]` с плеером, оглавлением, отметкой прогресса и навигацией prev/next.
- SessionProvider — гейт авторизации (useAuthToken + useMe), сплэш, ScreenGuard (expo-screen-capture,
  no-op на web), шрифты Poppins + Source Serif 4 через useFonts.
- app.json: name EduMed, slug edumed, package com.edumed_k7q2.runable, userInterfaceStyle light,
  splash/adaptiveIcon background #FBFBF9.
- Исправлены два реальных бага плеера:
  1) `<VideoFrame>` рендерился без `ref={frame}` → play/pause/seek/скорость вообще не работали.
  2) Перемотка тягой срабатывала лишь иногда: дочерние View леера (trackBase/trackFill/knob) перехватывали
     касание и завершение вне леера уходило в onPanResponderTerminate без seek. Теперь у них
     pointerEvents="none", а pendingRef хранит последнюю позицию и применяется и при release, и при terminate.
  3) Добавлена видимая подложка прогресс-бара (trackBase).
- Проверено e2e в Expo web-превью (mb): вход, список курсов, курс, урок, воспроизведение (0:00 → идёт),
  ±10 с, скорость 1×→1.25×, перемотка тягой (три позиции, погрешность < 2 с), водяной знак —
  opacity 0.75 ровно на 15:00–15:05 и 0 вне окна, конец ролика → постер вернулся, время 0:00,
  урок автоматически отмечен в lesson_progress; кнопка «Als abgeschlossen markieren» → запись в БД;
  поиск («Herz» → релевантные уроки, переход по результату); экран Zugang (имя, код, устройство,
  прогресс); Abmelden → форма входа; повторный вход с тем же устройством ok, прогресс сохранён.
- YouTube-интерфейс не виден: постер до старта и после конца, оверлей глотает касания.
  (В момент, когда плеер был раскрыт без воспроизведения, брендинг YouTube просматривался — после
  фикса ref такого состояния не возникает: раскрытие идёт только вместе с началом воспроизведения.)
- Тестовый код MED-APPTEST и пользователь «App Tester» удалены из базы после проверки.
- mobile typecheck (tsc --noEmit) чисто, lint 0 ошибок.
- Не проверено (требует реального Android-устройства): блокировка скриншотов expo-screen-capture,
  воспроизведение в нативном WebView (buildPlayerHtml), сборка APK через Expo.

## 2026-09-11 — APK: Vollbild (полноэкранный режим) и поворот экрана
- Жалобы с реального устройства: нет полноэкранного режима, экран не переворачивается.
- Ориентация: `npx expo install expo-screen-orientation`; app.json → `orientation: "default"`,
  плагин `["expo-screen-orientation", { "initialOrientation": "DEFAULT" }]`.
- `app/lessons/[id].tsx`: локальный стейт `fullscreen`.
  - Вход в fullscreen → `ScreenOrientation.lockAsync(LANDSCAPE)`, выход → `unlockAsync()`
    (в try/catch, на web пропускается по `Platform.OS`); unlock и при размонтировании экрана.
  - Смена урока сбрасывает fullscreen.
  - Android BackHandler: аппаратная «Назад» сначала выходит из fullscreen, а не с экрана.
  - `<StatusBar hidden={fullscreen} />`, SafeAreaView edges=[] и чёрный фон, скролл выключен,
    весь контент под плеером (заголовок, описание, кнопка прогресса, prev/next, оглавление) не рендерится.
- `components/lesson-player.tsx`: кнопка «Vollbild»/«Vollbild beenden» (expand/contract) в панели,
  `shellFull`/`stageFull` — плеер растягивается на весь экран (без aspectRatio 16:9).
- Побочный баг, найденный при проверке: постер снимался оптимистично по клику, поэтому при сбое
  воспроизведения из-под него был виден голый интерфейс YouTube. Теперь `covered` снимается только
  в `handleState` при `state === 1` (реальный старт). Добавлены состояния `starting` (спиннер)
  и `failed` (сообщение «Das Video lässt sich gerade nicht starten…»).
- Сигнал ошибки доведён до UI: `FrameProps.onError` в обоих фреймах — нативный WebView прокидывает
  `{type:"error"}` из player-html, web-фрейм использует событие `onError` YouTube-плеера;
  плюс таймаут 8 с после `play()` без реального старта → `failed`.
- Проверено в web-превью (mb): постер непрозрачный, YouTube не проглядывает; при блокировке
  воспроизведения (YouTube режет IP песочницы) через 8 с появляется немецкое сообщение об ошибке;
  кнопка Vollbild → iframe 1024×642, контент под плеером скрыт, повторное нажатие возвращает обратно.
- mobile typecheck чисто, lint 0 ошибок. Тестовый код MED-FSTEST и пользователь «FS Tester» удалены.
- Не проверено (только на реальном устройстве после новой сборки EAS): поворот в landscape,
  аппаратная «Назад», скрытие статус-бара, реальное воспроизведение видео.

## 2026-09-11 — Landscape: пропадала панель с таймлайном
- Причина: `edgeToEdgeEnabled: true` — приложение рисует под системными панелями Android.
  В fullscreen SafeAreaView шёл с `edges={[]}`, поэтому панель управления (прогресс-бар, бегунок,
  play/±10 с, скорость) уходила под навигационную панель системы и в альбомной ориентации не была видна.
- `lesson-player.tsx`: в fullscreen панель стала оверлеем поверх видео (`controlsFull`: absolute bottom,
  фон rgba(0,0,0,0.65)) с отступами из `useSafeAreaInsets()` — bottom/left/right, так что системные
  панели и вырез камеры её больше не перекрывают. Полоса выше (`trackFullscreen: height 26`),
  бегунок крупнее (`knobFull` 18 px с тёмной обводкой) — попадать пальцем в альбомной ориентации.
- `app/lessons/[id].tsx`: добавлен `expo-navigation-bar` — в fullscreen системная панель навигации
  скрывается (`setVisibilityAsync("hidden")`), при выходе и размонтировании возвращается.
  Всё в try/catch: если скрыть не удалось, панель всё равно видна благодаря safe-area отступам.
- Проверено в web-превью (mb, 1024×768): в fullscreen видео на весь экран, панель с полосой и бегунком
  видна поверх кадра; перетаскивание бегунка с 30 px до 620 px дало 34:18 из 56:21 (ожидалось ~34:17);
  выход из fullscreen вернул обычную раскладку, воспроизведение продолжилось.
- typecheck чисто, lint 0. Тестовый код MED-LSTEST и пользователь «LS Tester» удалены.

## 2026-09-11 — Вход только под именем, указанным в админке
- Было: код проверялся, имя — любое; кто первый вошёл, за тем код и закреплялся.
- Стало (`api/routes/auth.ts`): если у кода одна выдача (`max_uses = 1`) и заполнено поле «Vergeben an»,
  войти можно только под этим именем. Иначе — 403 «Dieser Zugangscode ist auf einen anderen Namen
  ausgestellt…». Коды на несколько входов (поток, демо) и коды без имени работают как раньше.
- Сравнение через `normalizeName`/`namesMatch`: без регистра, без диакритики, без лишних знаков,
  слова сортируются — «Leyla Ali» = «ali  leyla» = «ALİ LEYLA», но «Anna Schmidt» не пройдёт.
  Та же функция теперь и в проверке «код уже закреплён за другим участником».
- Имя пользователя сохраняется в написании из админки (а не как набрал студент) — водяной знак
  и списки выглядят одинаково.
- UI: в админке подпись поля «Vergeben an: Vor- und Nachname des Teilnehmers» + пояснение правила;
  на формах входа (веб и приложение) подсказка «Genau so, wie der Name beim Dozenten hinterlegt ist.»
- Проверено curl-запросами к /api/rpc/auth/login: чужое имя → 403, верное имя в другом регистре
  и порядке слов → токен, имя сохранено как «Max Mustermann»; код на много входов (MED-DEMO) →
  по-прежнему принимает любое имя. lint 0, typecheck чисто. Тестовый код MED-NAMETEST удалён,
  счётчик MED-DEMO сброшен.

## 2026-09-11 — iPhone: полноэкранный режим в браузере (Safari/Chrome iOS)
- Симптом: на Android в Chrome «Vollbild» работает, на iPhone — нет.
- Причина: WebKit на iPhone не поддерживает Fullscreen API для произвольных элементов
  (`Element.requestFullscreen` отсутствует, `document.fullscreenEnabled === false`);
  Chrome на iOS использует тот же WebKit. Видео у нас в iframe YouTube, поэтому
  `video.webkitEnterFullscreen()` тоже недоступен.
- Решение (`web/components/player.tsx`): резервный «Ersatz-Vollbild» — состояние `pseudoFull`,
  плеер становится `fixed inset-0 z-50` с `height: 100dvh`, область видео `flex-1`,
  панель управления `shrink-0` с отступами `env(safe-area-inset-*)` (вырез и home-bar).
  `toggleFullscreen` сначала пробует нативный API (включая `webkitRequestFullscreen`),
  при его отсутствии или ошибке promise — переключает `pseudoFull`.
- Пока активен Ersatz-Vollbild: прокрутка страницы заблокирована (`body overflow hidden`),
  Escape выходит, на body висит класс `player-fullscreen`.
- Важная деталь: анимация появления `.rise` оставляет `transform` на родителе, а
  трансформированный предок становится точкой отсчёта для `position: fixed` — плеер
  вставал не в угол экрана (смещение 24×105 px). В `styles.css` добавлено правило
  `body.player-fullscreen .rise { animation: none; transform: none; }`.
- Мелочи: в полноэкранном режиме (обоих) полоса прогресса выше (h-2.5) и бегунок крупнее
  (size-5) — удобнее пальцем; иконка и aria-label кнопки учитывают оба режима;
  слушатель `webkitfullscreenchange` добавлен к `fullscreenchange`.
- Проверено в headless Chrome: с эмуляцией iOS (удалены `Element.prototype.requestFullscreen`
  и `webkitRequestFullscreen`, `fullscreenEnabled = false`) клик «Vollbild» даёт оверлей
  ровно 1024×768 в точке (0,0), панель видна, перетаскивание бегунка с 40 до 700 px дало
  39:10 из 56:22 (ожидалось ~38:47), Escape вышел и вернул body в исходное состояние.
  Без эмуляции нативный fullscreen по-прежнему работает (`document.fullscreenElement` есть),
  видео теперь заполняет экран целиком (раньше оставалась чёрная полоса под панелью).
- Пересборка APK не нужна: правка только в веб-плеере. lint 0, tsc чисто.
  Тестовый код MED-FSTEST и его пользователь удалены из БД.

## 2026-09-11 — iPhone: альбомная ориентация в полноэкранном режиме
- Симптом: Ersatz-Vollbild заработал, но при повороте телефона кадр остаётся вертикальным.
- Причина: iOS не даёт веб-странице ни `screen.orientation.lock()`, ни какого-либо аналога;
  а если у пользователя включена системная блокировка поворота, страница вообще не
  поворачивается при наклоне устройства. Средствами веба ориентацию не переключить.
- Решение (`web/components/player.tsx`): в Ersatz-Vollbild плеер сам разворачивается на 90°,
  когда вьюпорт вертикальный. Состояние `portrait` (слушатели `resize` + `orientationchange`,
  снимаются при выходе), флаг `rotated = pseudoFull && portrait`. Стиль при повороте:
  `width: 100dvh; height: 100vw; transform-origin: 0 0; transform: translate(100vw,0) rotate(90deg)`
  — прямоугольник размером «экран наоборот» поворачивается вокруг левого верхнего угла
  и сдвигается обратно в экран, точно закрывая вьюпорт. Без поворота — `100vw × 100dvh`.
- Если пользователь физически повернёт телефон и iOS повернёт страницу, `portrait` станет
  false и поворот снимется — в обоих случаях итог альбомный, двойного поворота нет.
- Проверено в headless Chrome с эмуляцией iOS: при вертикальном вьюпорте элемент получает
  `matrix(0, 1, -1, 0, 1024, 0)`, размеры меняются местами (768×1024), а его bounding box
  ровно 0,0 1024×768 — весь экран. Скриншот при вьюпорте 420×900 показал повёрнутый плеер
  с панелью управления вдоль края. Клики сквозь трансформацию попадают верно: нажатие по
  месту кнопки Pause в повёрнутых координатах переключило состояние на «Abspielen»,
  нажатие «Vollbild beenden» вернуло обычную раскладку и очистило body.
- lint 0, tsc чисто. Тестовый код MED-ROTTEST и его пользователь удалены.

## Prüfungsmodus (/pruefung) — Stand

- Server: Tabellen `examBatches/examCodes/examSessions/examQuestions/examAnswers`, PDF-Parser
  `lib/exam-pdf.ts` (pdf2json), Logik `lib/exam-core.ts`, Middleware `middleware/exam.ts`,
  Routen `routes/exam.ts` (Teilnehmer) und `routes/exam-admin.ts` (Verwaltung).
- Web: Seite `pages/exam.tsx` (Anmeldung, Simulation, Ergebnis), Komponente `components/exam-runner.tsx`,
  Admin-Tab „Prüfung“ (`pages/admin-exam.tsx`, `components/exam-import.tsx`), Queries in `queries/exam*.ts`.
- Token der Prüfung: localStorage `edumed_exam_token`, Header `x-exam-token`.
- Geprüft: lint 0, tsc 0, build 0. Ende-zu-Ende über RPC mit Beispiel-PDF (10 Fragen + 1 Mehrfachfrage):
  Import, Charge, Anmeldung, richtig/falsch/Nicht wissen/Markieren, Sperre nach Antwort, Unterbrechen
  und Fortsetzen am selben Gerät, Sperre für fremdes Gerät, Ergebnis 7/11 (wie erwartet), Ablauf der
  Zeit beendet die Prüfung. Anmeldeseite im Browser gerendert (Screenshot ok, keine Konsolenfehler).
- Nicht im Browser geprüft: Ablauf der Simulation und Admin-Tab in der Oberfläche.
- Test-Charge, Testfragen und Testsitzungen wurden aus der DB entfernt.
