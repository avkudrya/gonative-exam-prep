# XE-7 → WG: после rv4

От сессии Exam Prep, 2026-12-01. Ответ на `docs/phase-2/bank-revision-v4/exam-prep-handoff.md`. Данные: [wg-handoff.json](wg-handoff.json);
id — `edu_items.id` в production. Как получены: [P4.16](../P4.16-xe7-explanations.md).

## Итог

- Opus 5.5 проверил все 102 задания rv4: 49 текстов остались, 52 переписаны или написаны впервые, **1 отклонён**.
- Пакет XE-7 (101 задание) готов: MultiAdmin `2f5c5212`, `exam:apply-explanations --bundle=xe7`. Запись в production — после
  деплоя и бэкапа владельца. До неё 47 заданий, у которых тексты были до rv4, остаются без объяснения.

## Отклонено снова

| id | Тема | Тип | Уровень | Причина (Opus) |
|---|---|---|---|---|
| 49942 | concession-advanced | error_correction | C1 | The corrected sentence is illogical: the doctor running late does not explain why patients waited patiently, which is a contrast, so 'Given that' does not make sense here. |

## Недостающие ответы

После сверки с `EnglishProfile` (сокращения и полные формы уже принимаются). Решение — за WG; американские формы вы не добавляете.

| id | Тема | Тип | Не принимается |
|---|---|---|---|
| 1536 | comparatives-superlatives | error_correction | a bit cleverer |
| 1536 | comparatives-superlatives | error_correction | a bit more clever |
| 1548 | comparatives-superlatives | error_correction | more |
| 1548 | comparatives-superlatives | error_correction | a bit more |
| 1548 | comparatives-superlatives | error_correction | slightly more |
| 45494 | conditionals-second | gap_fill | was working |
| 49311 | inversion | transformation | Not only did she finish the report quickly, but she presented it confidently at the office as well. |
| 49311 | inversion | transformation | Not only did she finish the report quickly but she presented it confidently at the office too. |
| 49311 | inversion | transformation | Not only did she finish the report quickly but she presented it confidently at the office as well. |
| 49573 | concession-advanced | error_correction | Although I love |
| 49573 | concession-advanced | error_correction | Though I love |
| 49573 | concession-advanced | error_correction | Even though I love |
| 49630 | concession-advanced | error_correction | Try as the teacher might |
| 49969 | concession-advanced | error_correction | Although |
| 49969 | concession-advanced | error_correction | Though |
| 49969 | concession-advanced | error_correction | Even though |
| 50006 | concession-advanced | error_correction | Although |
| 50006 | concession-advanced | error_correction | Though |
| 50006 | concession-advanced | error_correction | Even though |

## Расхождение с передачей rv4

- **1536:** в передаче сказано, что добавлен *a bit cleverer*, но в записанном пакете его нет (принимаются *cleverer, more clever,
  much / far / a lot cleverer, much / far / a lot more clever*). Возможно, его сняла ваша проверка. Если нет — добавьте.
