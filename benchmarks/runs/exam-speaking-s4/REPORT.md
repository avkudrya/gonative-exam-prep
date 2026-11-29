# Раунд S4 — набор Speaking: 8 тестов `s3`–`s10`

Манифест `benchmarks/datasets/exam-speaking-s4/manifest.json`. «Да» владельца 2026-11-29 («1. Оставляем. 2. да 3. да»):
Sal (xAI) в `s7` остаётся, темы и голоса по плану, лимит $7. Учтено **$2.850** из $7 (по верхним ценам).

## Тесты

| Тест | Экзаменатор | Part 1 | Карточка | Part 3 |
|---|---|---|---|---|
| `s3` | Max, новозеландский, м | Work or studies, Reading, Neighbours | a book or a film that made you think | Books, films and stories, 8 |
| `s4` | Jodi, британский, ж | Your daily routine, Cooking, Sport | a time when you helped someone | Helping others and volunteering, 8 |
| `s5` | Paul, австралийский, м | Where you live, Colours, Sleep | a piece of technology that you find useful | Technology in everyday life, 7 |
| `s6` | Cassandra, новозеландский, ж | Your free time, Gifts, Walking | a celebration or festival that you really enjoyed | Celebrations and traditions, 8 |
| `s7` | Sal, североамериканский, м (xAI) | Work or studies, Clothes, Plants and flowers | a person you admire | Role models and influence, 8 |
| `s8` | Kate, австралийский, ж | Your neighbourhood, Social media, Animals | a goal you worked hard to achieve | Ambition and success, 8 |
| `s9` | Jamie, британский, м | Your home, Public transport, Hobbies | an old object that you have kept for a long time | Possessions and buying new things, 8 |
| `s10` | Jessie, новозеландский, ж | Your studies or job, Food, Mobile phones | a piece of good advice that someone gave you | Advice and making decisions, 8 |

Кроме `s7` все голоса — ElevenLabs.

- **Письмо.** Opus 5.5 (`exam-speak-write-1`): все 8 форм правильные с первой попытки. $0.499 вместе с проверкой.
- **Проверка gpt-5.4:** `s5`, `s9`, `s10` — без замечаний; в остальных пяти тестах 7 замечаний.
  - `s3` p3-stories-2: фраза тяжела на слух → «How are the films that young people like different from the films that older
    people like?»
  - `s4` p1-cooking-4, `s6` p1-walking-4, `s8` p1-animals-4: общие вопросы о мнении в Part 1 заменены на личные.
  - `s7` p1-work-4: вопрос только о работе не подходит студентам → «Do you think you will continue in the same field in the future?»
  - `s7` p2-follow-1: «Have you ever told this person…» не подходит, если человек знаменит → «Do you often talk to other people
    about why you admire this person?»
- **Вычитка (я).**
  - Шесть замен проверяющего приняты как есть.
  - В `s8` p1-animals-4 своя замена: «Did you have any pets when you were a child?» (предложенная «Would you like to have a pet
    in the future?» не стыкуется с p1-animals-1 «Do you have a pet at the moment?»).
  - Названия — «Speaking practice test 3…10», как в v1. Рамки одинаковы во всех тестах.
- **Озвучка.** 247 файлов (31 на тест, в `s5` 30), громкость как в Listening. Все распознаны обратно верно. 8 расхождений
  в одно слово, и все они — американское написание (neighbor, color). $2.351. Файлы для прослушивания — у владельца
  в `~/Desktop/gonative-s4-owner/listen`.
