# Базовые проверки всех ДД-специализаций

Все 20 ДД-специализаций — по алфавиту русского названия класса и спека. Для каждого есть отдельный базовый набор и тесты. Это не полный аудит ротации: ресурс, GCD, дальность, точный потерянный DPS и тактические назначения не угадываются.

Базовый снимок офлайн-проверки: 98 сохранённых пакетов рейдовых боёв I SHO, 14 специализаций представлены живыми данными. Строка баланса обновлена отдельно: ещё 27 готовых пакетов, всего 42 уникальные попытки этого спека; подробности в [mentor-balance.md](mentor-balance.md). Строка ММ также перепроверена на расширенном кэше: 233 записи пяти игроков; [условия и примеры](mentor-mm.md). «Записи / игроки» — записи конкретного спека в боях / уникальные имена в этом наборе, убийства и вайпы вместе. Это не объём всего актуального кэша сайта и не число независимых игроков топ-20.

| Класс · специализация | Базовые правила | Записи / игроки | Результат проверки | Источник |
| --- | --- | --- | --- | --- |
| Воин · Неистовство | Продолжает атаковать без «Боевого крика»; За бой не использована «Кровожадность»; За бой не использован «Вихрь»; Использует младший ранг уже применённой способности | 138 / 7 | Продолжает атаковать без «Боевого крика» — Bagaboom Badabing, Hadory Voin | [Method](https://www.method.gg/wow-forever/class-guides/fury-warrior/rotation-and-playstyle) |
| Воин · Оружие | Атаки без «Кровопускания»; Атаки без «Боевого крика»; Перезаписан неиспользованный Bloodthrill; За бой не использован «Смертельный удар»; За бой на одной цели не использован «Мощный удар»; Применяет младший ранг после старшего | 44 / 2 | Атаки без «Боевого крика» — Skula Ka | [Method](https://www.method.gg/wow-forever/class-guides/arms-warrior/rotation-and-playstyle) |
| Друид · Баланс | Касты без Moonfire / Insect Swarm после явного снятия; Starfire без Eclipse на начале каста | 42 / 1 | Starfire без Eclipse — Benzylin Solaris (3 каста / 2 попытки) | [Method](https://www.method.gg/wow-forever/class-guides/balance-druid/rotation-and-playstyle) |
| Друид · Сила зверя | Разрывы «Глубокой раны»; Разрывы «Разорвать»; Слишком рано обновляет «Глубокую рану» | 72 / 3 | Слишком рано обновляет «Глубокую рану» — Ya Skorost, Entorek Onlyclaws, Меффисто Фель | [Method](https://www.method.gg/wow-forever/class-guides/feral-dps-druid/rotation-and-playstyle) |
| Жрец · Тьма | Разрывы «Слова Тьмы: Боль»; Разрывы «Всепожирающей чумы» | 82 / 5 | Повторяющихся эпизодов по этим правилам не найдено | [Method](https://www.method.gg/wow-forever/class-guides/shadow-priest/rotation-and-playstyle) |
| Маг · Лёд | Долго атакует без эффекта «Ледяной преграды» | 31 / 2 | Повторяющихся эпизодов по этим правилам не найдено | [Method](https://www.method.gg/wow-forever/class-guides/frost-mage/rotation-and-playstyle) |
| Маг · Огонь | Разрывы «Уязвимости к огню» | 49 / 1 | Повторяющихся эпизодов по этим правилам не найдено | [Method](https://www.method.gg/wow-forever/class-guides/fire-mage/rotation-and-playstyle) |
| Маг · Тайная магия | Истёк «Заградительный обстрел» без «Чародейских стрел» | 59 / 2 | Повторяющихся эпизодов по этим правилам не найдено | [Method](https://www.method.gg/wow-forever/class-guides/arcane-mage/rotation-and-playstyle) |
| Охотник · Выживание | Истёк Expose Prey без Mongoose Bite; Перезаписан неиспользованный Expose Prey; Атаки без «Метки охотника» | 0 / 0 | Тесты есть; нет живых примеров в выборке | [Method](https://www.method.gg/wow-forever/class-guides/survival-hunter/rotation-and-playstyle) |
| Охотник · Повелитель зверей | Разрывы автовыстрела; Атаки без «Метки охотника» | 2 / 1 | Повторяющихся эпизодов по этим правилам не найдено | [Method](https://www.method.gg/wow-forever/class-guides/beast-mastery-hunter/rotation-and-playstyle) |
| Охотник · Стрельба | Автовыстрел; метка и Trueshot Aura; полные пропуски Arcane / пары Aimed+Multi / взятого Sniper; младшие ранги | 233 / 5 | Нет метки — Luna Nightwhisper, Destiny Can, Solo Pack; нет ауры — Camaejl Ua, Destiny Can. Ответственный за общие эффекты не назначается | [Method](https://www.method.gg/wow-forever/class-guides/marksmanship-hunter/rotation-and-playstyle) |
| Паладин · Воздаяние | Печати и приоритет Unsealed Wrath; другие варианты частично | 117 / 4 | Расходует «Отголосок повиновения» до 3 стаков — Ula Thesilent, Reinhard Brightbeam; Освящение отодвигает «Священный удар» на одной цели — Ula Thesilent | [Method](https://www.method.gg/wow-forever/class-guides/retribution-paladin/rotation-and-playstyle) |
| Разбойник · Бой | Разрывы «Мясорубки» | 0 / 0 | Тесты есть; нет живых примеров в выборке | [Method](https://www.method.gg/wow-forever/class-guides/combat-rogue/rotation-and-playstyle) |
| Разбойник · Ликвидация | Разрывы «Мясорубки» | 0 / 0 | Тесты есть; нет живых примеров в выборке | [Method](https://www.method.gg/wow-forever/class-guides/assassination-rogue/rotation-and-playstyle) |
| Разбойник · Скрытность | Разрывы «Мясорубки» | 114 / 3 | Повторяющихся эпизодов по этим правилам не найдено | [Method](https://www.method.gg/wow-forever/class-guides/subtlety-rogue/rotation-and-playstyle) |
| Чернокнижник · Демонология | Разрывы «Жертвенного огня»; Разрывы «Порчи» | 0 / 0 | Тесты есть; нет живых примеров в выборке | [Method](https://www.method.gg/wow-forever/class-guides/demonology-warlock/rotation-and-playstyle) |
| Чернокнижник · Колдовство | Разрывы «Порчи»; Разрывы «Вытягивания жизни»; Разрывы «Жертвенного огня»; Слишком рано обновляет «Порчу»; Слишком рано обновляет «Вытягивание жизни»; Слишком рано обновляет «Жертвенный огонь» | 58 / 3 | Повторяющихся эпизодов по этим правилам не найдено | [Method](https://www.method.gg/wow-forever/class-guides/affliction-warlock/rotation-and-playstyle) |
| Чернокнижник · Разрушение | Разрывы «Жертвенного огня»; Разрывы «Порчи» | 0 / 0 | Тесты есть; нет живых примеров в выборке | [Method](https://www.method.gg/wow-forever/class-guides/destruction-warlock/rotation-and-playstyle) |
| Шаман · Совершенствование | Разрывы «Огненного шока» | 53 / 2 | Повторяющихся эпизодов по этим правилам не найдено | [Method](https://www.method.gg/wow-forever/class-guides/enhancement-shaman/rotation-and-playstyle) |
| Шаман · Стихии | Разрывы «Огненного шока» | 19 / 2 | Разрывы «Огненного шока» — Beagles Quickhands | [Method](https://www.method.gg/wow-forever/class-guides/elemental-shaman/rotation-and-playstyle) |

## Как читать список

- Готовый базовый набор означает, что перечисленные сценарии включены и протестированы. Полный приоритет каждого спека ещё не проверяется.
- Нет найденных эпизодов ≠ правильная ротация. У правила может не быть подходящих событий. Это видно во вкладке «Как считается».
- Повторяемость — минимум 3 эпизода в 2 уникальных боях одного игрока. Сводка сайта зависит от выбранного КД и фильтра убийств/вайпов.
- У Survival, Beast Mastery, Combat, Assassination, Demonology и Destruction пока нет живых примеров в этом локальном наборе. Их нельзя объявлять откалиброванными на I SHO.
- Раннее повторное наложение Rake проверено отдельно по требованию Method не обновлять действующий Rake. Для Affliction аналогично проверяются собственные повторные касты DoT; автоматические продления без совпадающего каста отбрасываются.
- Проки и отсутствие эффектов показываются как записанные факты. Причина и возможность сыграть иначе без ресурса не доказываются; ответственный за групповой бафф не назначается автоматически.

## Армс

Отдельный модуль проверяет полное отсутствие Mortal Strike или Slam в достаточно длинной активной попытке и младшие ранги после уже записанных старших. Для Slam исключены танкование, смерть, дополнительные цели и Execute. Общие наблюдения: потеря Rend, потеря Battle Shout, перезапись Bloodthrill без Overpower при строгом контексте. Автоатаки под Sweeping Strikes и одиночные задержки не объявляются ошибками.

В расширенной выборке 44 записей двух армсов подтверждены 3 эпизода без Battle Shout у Skula Ka: [Ониксия, 18 декабря](https://forever.warcraftlogs.com/reports/v8qrDdP2YbKNFQkC#fight=4), [Chillhowl, 19 декабря](https://forever.warcraftlogs.com/reports/r1VyKaB7cFQnHzCh#fight=8) и [вайп Ravus and Darlissa, 24 декабря](https://forever.warcraftlogs.com/reports/bBGdNzYmKj6whx7a#fight=52). Это повторяемость за все КД и все попытки: только два из них — убийства, а в текущем КД один эпизод. Один дополнительный эпизод есть у Потужнич Надпотужного на [вайпе Council of Thorns](https://forever.warcraftlogs.com/reports/AtrTvkFgZ6YPH8W2#fight=69). Остальные базовые проверки повторяющихся нарушений не выделили. Ответственный за групповой крик не устанавливается.

## Повторить проверку

`node scripts/audit-mentors.mjs --seed .cache/retri-lab/seed.json --packets .cache/retri-lab/public/data/guild --out .cache/mentor-coverage.json`

Скрипт работает без сети и ключей WCL. Полный JSON содержит исходные времена и примеры; рабочие логи не публикуются вместе с интерфейсом. Для нового правила обязательны источник Forever и проверки неполного пакета, чужого источника, экземпляра NPC, смерти, смены целей, автоматического обновления эффекта и поддержки рейда.
