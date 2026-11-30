# XE-6 → WG: отклонённые задания и недостающие ответы

От сессии Exam Prep, 2026-11-30. Ответ на записку WG про артикли в Grammar Practice. Данные: [wg-handoff.json](wg-handoff.json)
(`xe6-wg-handoff/1`); id — это `edu_items.id` в production. Как получены: [P4.15](../P4.15-xe6-explanations.md).

## Что уже сделано

- В production записаны объяснения en / ru / uk к **10 182** грамматическим заданиям (`reason = explanations_xe6`, MultiAdmin
  `2013d40f`, команда `exam:apply-explanations --bundle=xe6`):
  - **A, 2300:** наши тексты XE-1…XE-5 в девяти темах, которым раунды N5, C1, C1p2 и C1v дали новые версии правил. Opus 5.5
    перепроверил их по текущим правилам: 2268 оставлены, 32 переписаны;
  - **B, 7882:** новые задания раундов N2–C1v. Haiku 5.5 писал или правил черновик WG, Opus 5.5 проверил каждое задание.
- `exam:explanations-coverage` после записи: текущие объяснения у **19 689 из 19 849** показываемых грамматических заданий на
  каждом языке. `grammar-practice:coverage`: articles есть на A1–B2 для en, ru и uk.
- Задания и правила тем мы не меняли.

## Что нужно от WG

| Список | Сколько | Что не так | Что сделать |
|---|---|---|---|
| Отклонённые (`rejected`) | 153 | Ключ неверен или защитим второй ответ. Причина — в столбце «Причина» | Исправить ключ, сделать ответ однозначным или снять задание |
| Недостающие ответы (`accepted_missing`) | 77 | Верный ответ, который проверка не принимает | Добавить в `accepted` (в закрытых типах — по решению WG) |
| Прежние отказы | 7 | Отклонены в XE-1, XE-2 или XE-4, с тех пор не менялись | Решение WG: починить или снять |

Без объяснения эти задания не попадают ни в Grammar Practice, ни в практику Exams. Из отклонённых **77** — задания формы
Grammar Practice (четыре типа, конечная тема).

### Что чаще всего не так

- **`ordering`, 31:** из фишек складывается второе грамматичное предложение. Обычно подлежащее и дополнение
  меняются местами, или переносится обстоятельство времени или места. 23 таких задания — в complex-sentences и relative-clauses.
- **Открытый пропуск `gap_fill` с другим подходящим словом:** 'another' / 'one' / 'her' / 'his' вместо артикля, 'per' / 'every'.
  Это та же пара, которую WG уже закрыл для новой генерации.
- **Артикли, 13:** обобщение ('a bus' / 'the bus'); 'hospital' и 'church' по B2-правилу в заданиях A2–B1; ноль или 'the' перед
  'clouds'; 'fish' без числа.
- **Времена и условные без маркера времени:** present simple и present continuous для расписания, смешанное и третье условное
  без слова времени, 'will' и 'going to' вне диалога.
- **Исправление ошибки:** правка, которая ломает предложение (1079), или второе равноправное исправление ('so as' / 'in order').

## Важно при правке

- **Правка задания или новая версия правил темы скрывает объяснения.** Отпечаток ревью включает текущее задание и последнюю
  действующую версию правил темы. Поэтому после N5–C1v скрылись все наши тексты в articles, comparatives-superlatives и ещё семи
  темах, а исправленное задание потеряет свой текст.
- **Исправленные задания** объясним в следующей волне XE. Пришлите id, когда закончите.
- **После каждого раунда** запускайте `php artisan exam:explanations-coverage` (только чтение, MultiAdmin `c895394b`) и
  присылайте итог. Он показывает по темам и языкам, сколько показываемых заданий без текущего объяснения и почему:
  `no_text`, `spec_newer`, `item_newer`. Рост — повод для новой волны XE.
- **До записи новой версии правил** называйте в предпросмотре, сколько наших проверенных объяснений скроется (как в rv1).
- **Объяснения не правьте сами.** Новая версия текста без нового ревью не покажется.
- **Пакет XE-6 попал в ваш коммит.** Наши файлы (пакет, класс, ветку команды, тест) захватил коммит `2013d40f` «Grammar
  practice topics». Содержимое верное, но в MultiAdmin, пожалуйста, коммитьте по явным путям.

## Отклонённые задания (153)

По темам: complex-sentences 24, articles 13, relative-clauses 13, future-continuous-perfect 12, question-forms 11, be-get-used-to 7, prepositions-time 7, reflexive-pronouns 5, future-forms 4, indefinite-pronouns 4, inversion 4, used-to-would 4, conditionals 3, future-in-the-past 3, question-tags 3, reported-questions 3, formal-informal-register 2, gerund-infinitive 2, gerund-infinitive-meaning 2, modal-deduction 2, past-continuous 2, present-simple-vs-continuous 2, subject-verb-agreement 2, wish-if-only 2, adverbs-manner 1, causative 1, comparatives-superlatives 1, conditionals-second 1, conjunctions 1, had-better-would-rather 1, modal-verbs 1, past-perfect 1, prepositions-movement 1, prepositions-place 1, present-continuous 1, present-perfect 1, pronouns-possessives 1, reported-statements 1, so-such 1, verb-patterns 1, word-formation 1.

Часть: A — у задания были наши тексты XE-1…XE-5, B — новое задание. GP — форма Grammar Practice. Причины — формулировки
Opus, по-английски.

| id | Тема | Тип | Уровень | Часть | GP | Причина |
|---|---|---|---|---|---|---|
| 44380 | adverbs-manner | gap_fill | A2 | B | да | The cue and key 'friendly' is an adjective ending in -ly, which the topic excludes as a key or cue, so the item does not test the topic properly. |
| 377 | articles | gap_fill | A2 | A | да | Gaps 3 and 4 test generic singular nouns ('a bus' / 'the bus'), which the specification says must not be tested because a and the both fit. |
| 399 | articles | gap_fill | B1 | A | да | 'the London Business School' is also widely used, so the second gap is not limited to the zero article. |
| 400 | articles | gap_fill | A2 | A | да | In this open gap 'his' fits as well as 'the' ('He is not in his office'). |
| 428 | articles | gap_fill | A2 | A | да | The sentence does not state the reason for going (e.g. to pray), so 'the church' for a known church building is also defensible, and church is a B2 use, not A2. |
| 461 | articles | gap_fill | A1 | A | да | In the second gap the zero article ('behind clouds', some clouds) is also defensible, but only 'the' is accepted. |
| 477 | articles | error_correction | A2 | A |  | The plural correction 'oceans' (Whales live only in oceans) is an equally correct, clearly different answer that is not accepted. |
| 3133 | articles | gap_fill | A2 | A | да | The open gaps also accept other words: 'per' or 'every' fits gap 1 and 'my' fits gap 2 ('on my English'), so the key is not the only answer. |
| 7484 | articles | gap_choice | B1 | A | да | Both 'a' and 'the' are offered for the hospital building and the context does not rule out 'a', British English is not stated, and hospital use is now a B2 point in a B1 item. |
| 7940 | articles | gap_fill | A1 | A | да | In this open gap 'another' ('He bought another umbrella because it was raining') fits as well as 'an'. |
| 8290 | articles | gap_fill | A1 | A | да | In this open gap 'another' ('I want to read another interesting book tonight') fits as well as 'an'. |
| 8337 | articles | error_correction | A1 | A |  | Without more context 'near a beach' is also a defensible correction, so 'near the beach' is not the only correct answer. |
| 27750 | articles | gap_choice | A2 | A | да | With 'yesterday' the afternoon is a specific one, so the natural article is 'the', which is not offered, and 'an afternoon ... yesterday' is unnatural. |
| 28481 | articles | gap_choice | A1 | A | да | 'Fish' has the same plural form, so 'He caught big fish' (zero article, plural meaning) is also correct and nothing in the sentence shows that only one fish is meant. |
| 39941 | be-get-used-to | multiple_choice | B1 | B | да | 'is used to' is also defensible: the neighbour can be accustomed now, with 'it took a few weeks to adjust' as past background. |
| 40324 | be-get-used-to | multiple_choice | B2 | B | да | The item offers 'have got used to' together with 'am used to', which the ambiguity rules forbid, since both can describe being accustomed here. |
| 41022 | be-get-used-to | multiple_choice | B2 | B | да | With no past time marker (the match may still be going on), 'has got used to' is also defensible alongside 'got used to'. |
| 41133 | be-get-used-to | multiple_choice | B1 | B | да | 'last year' belongs to 'after many trips', so 'They are used to the long train journey after many trips last year' (a present state) is also defensible. |
| 48129 | be-get-used-to | gap_choice | B2 | B | да | Without a definite past time, 'has got used to' is also defensible ('she has got used to the noise quickly, even though it was loud at first'). |
| 48301 | be-get-used-to | gap_choice | B2 | B | да | 'got used to' is also defensible: a past change ('she got used to flying abroad frequently') can explain why this trip doesn't feel strange now. |
| 48360 | be-get-used-to | gap_choice | B2 | B | да | The contrast 'but he started only last week' fits 'is used to' or 'has got used to' (already accustomed despite starting recently) at least as well as 'is getting used to', so the key is not uniquely correct. |
| 48154 | causative | error_correction | B2 | B |  | 'Clean' can be read as an adjective (have + object + adjective: her boots were clean before the match), so the marked part is not clearly wrong. |
| 39740 | comparatives-superlatives | gap_choice | A2 | B | да | 'More happy' is also an accepted comparative of the two-syllable adjective 'happy' per the specification, so 'happier' is not the only correct option. |
| 26885 | complex-sentences | ordering | B1 | A |  | The tiles 'the' and 'her' can be swapped to give another grammatical sentence: 'Despite her noise, she concentrated on the painting.' |
| 26886 | complex-sentences | ordering | B1 | A |  | The subjects of the two clauses can be swapped ('Because the match was raining, it was postponed'), which the ordering-swap rule excludes because subject-verb fit alone must not fix the order. |
| 27114 | complex-sentences | ordering | B1 | A |  | The movable tile 'town' gives further grammatical orders such as 'During the festival, many town people visited the centre.', so the tiles do not fix one sentence. |
| 27258 | complex-sentences | ordering | B1 | A |  | The subjects can be swapped to give another grammatical arrangement ('While the phone was reading, I rang.'), which the ordering-swap rule excludes. |
| 27305 | complex-sentences | ordering | B2 | A |  | The tiles also give another grammatical sentence with 'the' and 'his' swapped: 'Having heard his news, he called the family immediately.' |
| 27347 | complex-sentences | ordering | B1 | A |  | The two subjects can be swapped to give another grammatical arrangement ('Because the wait was busy, the nurse was very long.'), which the ordering-swap rule excludes. |
| 27352 | complex-sentences | ordering | B1 | A |  | The subjects can be swapped to give another grammatical sentence: 'Because I was delayed, the train missed my appointment.' |
| 27438 | complex-sentences | ordering | B2 | A |  | The same tiles also give the grammatical 'Having explored the town early, we arrived before the festival.', and 'before the festival' is a movable time phrase. |
| 27482 | complex-sentences | error_correction | B2 | A |  | The error is the verb form after despite (excluded from this topic), and several correct repairs such as 'In spite of the fact that she had a summer job' or 'In spite of her summer job' are not accepted. |
| 27560 | complex-sentences | ordering | B1 | A |  | The tiles also give another grammatical sentence ('During the new workshop, participants learned skills.'), so the ordering is ambiguous and must be excluded. |
| 27571 | complex-sentences | ordering | B1 | A |  | The tiles also form another grammatical sentence, e.g. 'Because of the beginning of the heavy traffic, I missed the play.' |
| 27605 | complex-sentences | ordering | B1 | A |  | The object and subject tiles can be swapped ('We cancelled the weather because the trip was bad.'), which is grammatical, and the current ordering rule excludes such items. |
| 27673 | complex-sentences | ordering | B1 | A |  | The tile 'late' can move ('I arrived at the supermarket late'), giving a second grammatical order, and the current ordering rule excludes items with movable time or place phrases. |
| 30835 | complex-sentences | ordering | B2 | A |  | The movable adverb 'finally' also gives other grammatical orders, e.g. 'Despite finally experiencing technical issues, the computer restarted.' |
| 30896 | complex-sentences | ordering | B2 | A |  | The tiles also give another grammatical sentence ('Despite the muddy farm ground, the visit was enjoyable.'), so the ordering rule requires excluding the item. |
| 37892 | complex-sentences | gap_choice | B2 | B |  | 'During the rain falling heavily' is also a grammatical noun phrase with a time meaning, and the item only tests a B1 point though marked B2. |
| 38397 | complex-sentences | gap_choice | B2 | B |  | Conjunction + -ing ('While cooking') is never a key in this topic, and 'Despite cooking' is also grammatical before -ing. |
| 38406 | complex-sentences | gap_choice | B2 | B |  | Conjunction + -ing ('While eating') is never a key in this topic, and 'Despite eating' is also grammatical before -ing. |
| 38849 | complex-sentences | gap_choice | B2 | B |  | 'While' + -ing is a reduced clause that is never a key here, and 'Despite cycling' is also grammatical before the -ing form. |
| 41458 | complex-sentences | gap_choice | B2 | B |  | 'although' also takes a clause and is grammatical in the gap, so two options take the same structure and the choice depends only on meaning. |
| 41605 | complex-sentences | gap_choice | B2 | B |  | 'Despite her summer job' is also grammatical (a noun phrase follows), giving a different but possible meaning, so 'despite' is not clearly ruled out. |
| 41619 | complex-sentences | gap_choice | B2 | B |  | 'Despite visiting' is also grammatical before -ing, and 'While' + -ing is a reduced clause the topic never uses as a key. |
| 41671 | complex-sentences | gap_choice | B2 | B |  | 'whereas' does not give a natural contrast of two parallel facts here (both clauses have the subject 'I'); the sentence needs 'but' or 'although', so the key is doubtful. |
| 46331 | complex-sentences | ordering | B2 | B |  | The verbs can be swapped: 'Having started the emails, she finished the meeting on time.' is also grammatical with these tiles. |
| 7302 | conditionals | multiple_choice | B2 | A |  | With no time context, 'had been / wouldn't have taken' is also a correct third conditional about a past decision. |
| 7734 | conditionals | gap_fill | B2 | A |  | Without a time word, 'had practised' (mixed conditional: past condition, present result 'would win more games') is also defensible. |
| 28073 | conditionals | multiple_choice | B2 | A |  | The result clause has no time word, so 'had won / would feel' (a mixed conditional with a present result: I would feel proud now) is also defensible, and the spec forbids testing third vs mixed without such a word. |
| 38231 | conditionals-second | gap_fill | B1 | B | да | Winning a race tomorrow is still a real possibility, so the first conditional 'If I win ..., I will be very happy, but I don't expect to win' is equally natural and is not accepted. |
| 39719 | conjunctions | gap_choice | A2 | B | да | 'so' also fits, because taking a break to rest can be a result of dancing ('We danced together so then we took a short break to rest'). |
| 38476 | formal-informal-register | multiple_choice | B1 | B | да | 'Request information about whether you offer vegetarian options' is also grammatical and formal, so two options fit. |
| 45921 | formal-informal-register | multiple_choice | B2 | B | да | 'Tell' is also correct here ('tell me of the outcome' is grammatical and neutral, acceptable in a formal letter), so the item has two answers. |
| 38075 | future-continuous-perfect | gap_fill | B2 | B | да | After 'by the time' without 'already' or 'by then', 'will complete' and 'will be completing' are also defensible in an open gap. |
| 38648 | future-continuous-perfect | gap_fill | B2 | B | да | Without 'already' or 'by then', 'will analyse' and 'will be analysing' are also defensible after 'by the time' in an open gap. |
| 38692 | future-continuous-perfect | gap_fill | B2 | B | да | Without 'already' or 'by then', 'will catch' is also defensible after 'by the time' in an open gap. |
| 38759 | future-continuous-perfect | gap_fill | B2 | B | да | Without 'already' or 'by then', 'will improve' is also defensible after 'by the time' in an open gap. |
| 46230 | future-continuous-perfect | error_correction | B1 | B |  | 'During the zoo visit tomorrow afternoon' is a period, not a moment the action surrounds, so the correction 'will feed' is equally correct. |
| 47079 | future-continuous-perfect | gap_fill | B2 | B | да | Without 'already' or 'by then', 'will see' is also defensible after 'by the time', so 'will have seen' is not the only answer. |
| 47092 | future-continuous-perfect | gap_fill | B2 | B | да | After 'By 5 pm tomorrow' without 'already', 'will finish' is also correct, so 'will have finished' is not the only answer. |
| 48086 | future-continuous-perfect | gap_fill | B2 | B | да | Without 'already' or 'by then', 'will finish' is also defensible after 'by the time', so 'will have finished' is not the only answer. |
| 48107 | future-continuous-perfect | gap_fill | B2 | B | да | Without 'already' or 'by then', 'will finalise' is also defensible after 'by the time', so 'will have finalised' is not the only answer. |
| 48250 | future-continuous-perfect | gap_fill | B2 | B | да | With 'by 8 am' and no 'already' or 'by then', 'will be having' (and 'will have') are also defensible for this open gap, so 'will have had' is not the only answer. |
| 48391 | future-continuous-perfect | gap_fill | B2 | B | да | After 'By 9 o'clock tomorrow' with no 'already' or 'by then', 'will install' is also correct but is not accepted. |
| 48392 | future-continuous-perfect | gap_fill | B2 | B | да | Without 'already' or 'by then', 'will learn' is also defensible after 'By the time the driving lesson finishes' but is not accepted. |
| 6626 | future-forms | gap_fill | A2 | A |  | Outside a two-line exchange 'am going to take' (and 'I'm taking') is also defensible here, but only 'will take' is accepted. |
| 6711 | future-forms | multiple_choice | A2 | A |  | The item tests present simple against present continuous alone for a scheduled event, where 'Does he come tomorrow?' can also be right. |
| 8419 | future-forms | multiple_choice | A2 | A |  | For a scheduled event the specification accepts the present continuous as well ('is showing' for the film's current run), so 'shows' is not the only defensible option. |
| 44381 | future-forms | gap_choice | A2 | B |  | Will vs going to is tested outside a two-line exchange, and 'am going to help' is also defensible once the speaker has just decided. |
| 39821 | future-in-the-past | gap_choice | B2 | B | да | Nothing shows the interview is already over, so 'will' after 'thought' is also defensible for an event still in the future. |
| 40287 | future-in-the-past | multiple_choice | B2 | B | да | 'He thought the bakery opened early on Sunday, but it opened late instead' is also grammatical and natural (a belief about its opening time), so 'opened' is defensible too. |
| 40985 | future-in-the-past | gap_choice | B2 | B | да | Nothing shows the play is already past, so 'will' is also defensible after 'thought' if the play is still ahead. |
| 4154 | gerund-infinitive | error_correction | B1 | A |  | Replacing 'order' with 'so as' ('so as to fill the Treasury') is an equally correct purpose construction, and it is not accepted. |
| 4155 | gerund-infinitive | error_correction | B2 | A |  | Replacing 'to as' with 'in order to' ('stopped in order to concentrate') is equally correct, and it is not accepted. |
| 38502 | gerund-infinitive-meaning | gap_fill | B2 | B | да | Without context showing a previous activity or a continuing one, 'went on to talk about ... for hours' (moving on to a new topic) is also defensible beside 'talking'. |
| 46749 | gerund-infinitive-meaning | multiple_choice | B2 | B | да | The context is contradictory: the history talk finished and the guide moved to local traditions, which suggests 'to talk' (a new activity), while 'without changing the subject' suggests 'talking'. |
| 41144 | had-better-would-rather | gap_choice | B2 | B |  | 'earlier today' can point to a past action, which would need 'had left' (C1), so the meaning of 'left' here is unclear. |
| 43234 | indefinite-pronouns | multiple_choice | A2 | B | да | 'I saw nobody resting on a bench under a tree' is also grammatical (no- with an affirmative verb) and nothing in the context excludes it. |
| 43380 | indefinite-pronouns | gap_choice | A2 | B | да | 'I saw no one moving the furniture carefully' is also grammatical (no- with an affirmative verb), and nothing in the context excludes it. |
| 43382 | indefinite-pronouns | multiple_choice | A2 | B | да | 'Nobody was sitting alone at a table near the window' is also grammatical and makes sense, as the context does not say a person was there. |
| 43909 | indefinite-pronouns | multiple_choice | A2 | B | да | 'Nobody was sitting on the bench reading a book quietly' is also grammatical, and nothing in the context rules it out. |
| 48801 | inversion | multiple_choice | C1 | B | да | Because 'set' is both the past participle and the base form, 'Hardly did the fishermen set out when…' is also defensible, so 'did' competes with 'had'. |
| 48952 | inversion | multiple_choice | C1 | B | да | 'did' is also grammatical because 'set' is also the base form: 'No sooner did we set up camp than it started to rain' is correct English. |
| 49162 | inversion | ordering | C1 | B | да | The loose word 'also' can also go before the subject ('but also we saw many birds'), which is grammatical, so the parts admit more than one order. |
| 49414 | inversion | ordering | C1 | B | да | The parts also form the grammatical order 'Such was the excitement that at the grandparents' visit the children couldn't sleep.', so the order is not unique. |
| 45299 | modal-deduction | error_correction | B1 | B |  | With 'now' and evidence of an action in progress, 'must explain' reads as obligation, not deduction; only 'must be explaining' gives the deduction meaning. |
| 48325 | modal-deduction | gap_choice | B1 | B | да | The sentence gives evidence but no marker of certainty, so 'might' is also defensible, and 'must react' here reads more like a general fact or obligation than a deduction about now. |
| 5848 | modal-verbs | multiple_choice | B2 | A |  | Both options are grammatical modal perfects of possibility/deduction; 'may have gone' is a weaker but still defensible choice, and B2 items must not contrast modals that can both fit. |
| 38608 | past-continuous | ordering | B1 | B | да | The tiles 'dinner' and 'the meal' can swap places ('He was cooking the meal when the power went out, so he couldn't finish dinner'), so the sentence has two natural orders. |
| 38726 | past-continuous | ordering | B1 | B | да | Another natural order is possible: 'They were swimming when the water in the pool suddenly turned very cold, so they got out early.' |
| 45723 | past-perfect | error_correction | B1 | B |  | With only 'before' as a signal, the past simple 'didn't write' is an equally correct fix, so 'hadn't written' is not the only correction. |
| 43250 | prepositions-movement | multiple_choice | A2 | B | да | The context is contradictory: 'at the last stop' points to 'off' (the specification's own example), while 'to avoid missing it' points to boarding, so the sentence does not fix one direction. |
| 43266 | prepositions-place | gap_choice | A2 | B | да | 'on' and 'under' are opposites and nothing in the sentence rules out the cup being under the table. |
| 38346 | prepositions-time | gap_fill | A1 | B | да | In an open gap 'during the morning' also fits, as the specification itself notes, but only 'in' is accepted. |
| 38792 | prepositions-time | gap_fill | A1 | B | да | In this open gap 'until' also fits: 'The science exhibition is open only until Monday this week.' |
| 45274 | prepositions-time | gap_fill | B1 | B | да | 'at 3 pm at the latest' is also natural English, so 'at' fits the open gap as well as 'by'. |
| 45709 | prepositions-time | gap_fill | A2 | B | да | In an open gap 'during early summer' is also defensible, so 'in' is not the only correct answer. |
| 46400 | prepositions-time | gap_fill | A1 | B | да | In an open gap 'during the afternoon' fits as well as 'in the afternoon'. |
| 46554 | prepositions-time | gap_fill | A1 | B | да | In an open gap 'during the afternoon' is also defensible, so 'in' is not the only answer. |
| 47063 | prepositions-time | gap_fill | A1 | B | да | 'The morning before leaving' is one specific morning, so 'on the morning before leaving' is also correct, and 'during' fits as well. |
| 43951 | present-continuous | gap_choice | A2 | B | да | With the future time 'tomorrow afternoon', the present simple 'talks' can also be defended for a scheduled meeting, and the specification forbids deciding between the tenses with a future time. |
| 46159 | present-perfect | gap_fill | B1 | B | да | With 'before today' the past perfect 'had never read' is also natural (today's reading as the past reference point), so 'have' is not the only correct answer. |
| 45275 | present-simple-vs-continuous | error_correction | A2 | B |  | There is no time marker, so the habitual correction 'warm' (The players warm up before the match starts) is equally correct. |
| 47262 | present-simple-vs-continuous | multiple_choice | B1 | B | да | This is a future-meaning item, which the topic excludes, and with only 'this afternoon' a scheduled appointment 'I see the doctor this afternoon' is also defensible. |
| 43590 | pronouns-possessives | multiple_choice | A2 | B |  | The owners belong to the dog, not to the neighbours (who are themselves the owners), so 'Their owners' is illogical and the sensible answer 'Its' is not among the options. |
| 43403 | question-forms | gap_choice | A2 | B |  | 'Who did give the driving lesson yesterday?' is a grammatical emphatic subject question, so 'did give' is also defensible. |
| 43426 | question-forms | multiple_choice | A2 | B |  | 'Who does water the garden every Saturday?' is a grammatical emphatic subject question, so 'does water' is also defensible. |
| 43427 | question-forms | error_correction | A2 | B |  | The marked 'does want' is not wrong: 'Who does want to borrow this book?' is a grammatical emphatic subject question. |
| 43678 | question-forms | error_correction | A2 | B |  | 'Which neighbour does live next door?' is a grammatical emphatic subject question, so the marked part is not clearly wrong; the specification excludes subject questions from error_correction. |
| 43739 | question-forms | error_correction | A2 | B |  | The marked 'Who you saw' can be corrected either to 'Who did you see' or to the subject question 'Who saw you', and subject vs object questions must not be tested in error_correction. |
| 43995 | question-forms | error_correction | A2 | B |  | 'Who did play the guitar?' is a grammatical emphatic subject question, so the marked part is not an error. |
| 44050 | question-forms | multiple_choice | A2 | B |  | The gap is the main verb, so 'did' works only as the verb 'do', and the emphatic 'did do' is also grammatical; the item does not test question forms clearly. |
| 44338 | question-forms | error_correction | A2 | B |  | 'Who does feed the chickens?' is a grammatical emphatic subject question, so the marked part is not a clear error. |
| 47113 | question-forms | error_correction | A2 | B |  | 'Who does want to join...?' is a grammatical emphatic subject question, so the marked part is not a clear error. |
| 48146 | question-forms | error_correction | A2 | B |  | 'Who did sing at the concert?' is a grammatical emphatic subject question, so the marked part is not an error. |
| 48276 | question-forms | error_correction | A2 | B |  | 'Who does clean the office every day?' is a grammatical emphatic subject question, so the marked part is not a clear error. |
| 38276 | question-tags | gap_choice | B2 | B | да | 'am I' is an affirmative same-polarity tag after an affirmative statement, a defensible surprise reaction that the rules forbid as a distractor. |
| 46184 | question-tags | error_correction | B1 | B |  | An affirmative statement with an affirmative tag ('will she?') is a defensible same-polarity tag of surprise, so it must not be used as the error in error_correction. |
| 47294 | question-tags | gap_fill | B2 | B | да | After an imperative, 'will you', 'can you' and 'could you' are as correct as 'would you', and imperative tags must not appear in gap_fill. |
| 40179 | reflexive-pronouns | gap_choice | B1 | B | да | 'The students helped themselves by dividing the tasks fairly' is also natural (they made the work easier for themselves), so the context does not rule out 'themselves'. |
| 40842 | reflexive-pronouns | error_correction | B1 | B |  | 'Kissed' with no pronoun is also correct ('the bride and groom kissed after the ceremony') and is not accepted. |
| 40970 | reflexive-pronouns | multiple_choice | A2 | B | да | 'She made the cake all herself' is also acceptable as an emphatic reflexive, so 'herself' competes with 'by herself'. |
| 46288 | reflexive-pronouns | multiple_choice | B1 | B | да | With a plain plural 'they' in a class and no cue of mutual help, 'they helped themselves learn the new steps faster' is also defensible. |
| 46948 | reflexive-pronouns | gap_choice | B1 | B | да | 'Themselves' is also possible (each friend gave himself a present on his birthday); nothing in the sentence fixes the mutual meaning. |
| 1079 | relative-clauses | error_correction | B1 | A |  | The accepted answer 'on which I put the cake' replaces the marked part to give the ungrammatical 'The plate which on which I put the cake', and the real error ('which on') is not what is marked. |
| 40226 | relative-clauses | ordering | B2 | B |  | The specification forbids B2 ordering items with preposition + which, since the preposition could also stand at the end of the clause. |
| 40276 | relative-clauses | ordering | B2 | B |  | The specification forbids B2 ordering items with preposition + which, since the preposition could also stand at the end of the clause. |
| 40692 | relative-clauses | multiple_choice | B1 | B |  | 'When' also works as a time conjunction ('I had to wait at the hospital when my friend was having an operation'), so the sentence has two defensible answers. |
| 40694 | relative-clauses | ordering | B2 | B |  | Ordering items must not test preposition + which, because the preposition can also stand at the end of the clause. |
| 40840 | relative-clauses | ordering | B2 | B |  | Ordering items must not test preposition + which, since the preposition can also stand at the end ('The path which we walked along'). |
| 40871 | relative-clauses | ordering | B2 | B |  | Ordering items must not test preposition + which, since 'The room which we slept in' is equally correct. |
| 40951 | relative-clauses | ordering | B2 | B |  | Ordering items must not test preposition + which, since 'The computer which I bought new software for' is equally correct. |
| 40964 | relative-clauses | gap_choice | B1 | B |  | 'The moment' here works as a conjunction ('The moment she started cooking, ...'), so adding 'when' gives an unnatural sentence and no relative clause after a noun is really tested. |
| 41093 | relative-clauses | ordering | B2 | B |  | Ordering items with preposition + which are excluded by the topic rules because the preposition can also stand at the end. |
| 41189 | relative-clauses | ordering | B2 | B |  | Ordering items with preposition + which are excluded by the topic rules because the preposition can also stand at the end. |
| 46220 | relative-clauses | gap_fill | B1 | B |  | 'Where' also fits the open gap ('The bakery, where bread is freshly baked every morning, ...'), so 'whose' is not the only correct answer. |
| 46917 | relative-clauses | multiple_choice | B2 | B |  | With 'waiting' already after the gap, 'standing waiting' is awkward, and British colloquial 'stood waiting' is also defensible, so the item has no single clean answer. |
| 38547 | reported-questions | ordering | B1 | B | да | 'He asked last week what kind of bread the bakery sold' is an equally correct order with a different meaning, and it is not accepted. |
| 45613 | reported-questions | transformation | B1 | B |  | Nothing shows the neighbour's moving in is no longer pending, so the unshifted 'has moved in yet' is also defensible but is not accepted. |
| 47166 | reported-questions | transformation | B1 | B |  | The computer may still not be working, so the unshifted 'why the computer is not working' is also defensible but is not accepted. |
| 45452 | reported-statements | ordering | B1 | B | да | 'She said that morning that the bus to work was late' is also a correct order but is not accepted. |
| 40021 | so-such | multiple_choice | B1 | B | да | 'such a noise' (noise as a countable sound) is also correct here, so 'such a' is a second defensible answer. |
| 45420 | subject-verb-agreement | gap_fill | B1 | B | да | 'today' does not fix the tense, so 'were' (earlier today) is as defensible as 'are'. |
| 45668 | subject-verb-agreement | gap_fill | B1 | B | да | 'today' does not exclude the past, so 'was' (The news ... was exciting to hear today) is as correct as 'is'. |
| 43354 | used-to-would | multiple_choice | A2 | B |  | The verb is 'live', which the specification excludes as a state for the used to / would contrast, and 'she told me that she would live in this city' also reads as grammatical future-in-the-past reported speech, so 'would' is defensible. |
| 43525 | used-to-would | multiple_choice | A2 | B |  | The verb 'live' is excluded by the specification from the used to / would contrast, so 'would live' is not clearly ruled out. |
| 43785 | used-to-would | gap_choice | A2 | B |  | In reported speech 'they said they would have a big garden when they lived in the countryside' is a grammatical future-in-the-past reading, so 'would' is also defensible. |
| 44191 | used-to-would | multiple_choice | A2 | B |  | 'live' is not a pure state verb, so 'would live' is not clearly wrong and the specification forbids offering would against used to with 'live'. |
| 47111 | verb-patterns | error_correction | B1 | B |  | The marked part is 'to meet', so replacing it with 'meeting' gives the wrong sentence 'looking forward meeting'; the correct replacement is 'to meeting'. |
| 45633 | wish-if-only | ordering | B2 | B | да | 'If only I had remembered yesterday to bring my medical records to the doctor' is also a natural order and is not accepted. |
| 45697 | wish-if-only | ordering | B2 | B | да | 'now' can stand in several places (e.g. 'She wishes she knew now how to bake…'), and the key's final position is awkward. |
| 45489 | word-formation | gap_fill | B2 | B | да | Nothing in the sentence rules out the negative 'unimpressive', which fits 'gave an ___ performance' equally well. |

## Недостающие ответы (77)

Уже принимаемые проверкой варианты (сокращения и полные формы, `EnglishProfile`) отсеяны.

| id | Тема | Тип | Не принимается |
|---|---|---|---|
| 1536 | comparatives-superlatives | error_correction | a lot cleverer |
| 1536 | comparatives-superlatives | error_correction | a bit cleverer |
| 1536 | comparatives-superlatives | error_correction | much more clever |
| 1536 | comparatives-superlatives | error_correction | far more clever |
| 1536 | comparatives-superlatives | error_correction | a lot more clever |
| 1548 | comparatives-superlatives | error_correction | much more |
| 1548 | comparatives-superlatives | error_correction | a lot more |
| 2158 | comparatives-superlatives | word_forms | the handsomest |
| 7642 | future-forms | error_correction | going |
| 7863 | conditionals | error_correction | would have gotten |
| 8923 | modal-verbs | gap_fill | managed to |
| 28128 | modal-verbs | error_correction | couldn't hear |
| 37870 | gerund-infinitive-meaning | error_correction | having seen |
| 37902 | gerund-infinitive-meaning | error_correction | having met |
| 38440 | gerund-infinitive-meaning | error_correction | having bought |
| 38573 | gerund-infinitive-meaning | error_correction | having visited |
| 38661 | gerund-infinitive-meaning | error_correction | having locked |
| 43192 | modal-obligation-advice | error_correction | have to buy |
| 43221 | modal-obligation-advice | error_correction | ought to arrive |
| 43279 | present-continuous | error_correction | I'm cooking |
| 43308 | present-continuous | error_correction | they're fishing |
| 43320 | modal-obligation-advice | error_correction | ought to stay |
| 43328 | modal-obligation-advice | error_correction | have to buy |
| 43476 | countable-quantifiers | error_correction | the information |
| 43509 | present-continuous | error_correction | it's raining |
| 43521 | modal-obligation-advice | error_correction | ought to check |
| 43596 | modal-obligation-advice | error_correction | have to pay |
| 43671 | modal-obligation-advice | error_correction | ought to practise |
| 43671 | modal-obligation-advice | error_correction | should practice |
| 43689 | modal-obligation-advice | error_correction | have to stay |
| 43834 | present-continuous | gap_fill | 's explaining |
| 43835 | present-continuous | error_correction | 's moving |
| 44009 | present-continuous | gap_fill | 's painting |
| 44126 | present-continuous | error_correction | 's running |
| 44313 | present-continuous | gap_fill | 's preparing |
| 45262 | passive-advanced | transformation | We were being told about new books. |
| 45345 | complex-sentences | error_correction | In spite of the fact that the bride was nervous |
| 45345 | complex-sentences | error_correction | In spite of the bride being nervous |
| 45433 | complex-sentences | error_correction | In spite of the fact that the flowers were beautiful |
| 45433 | complex-sentences | error_correction | In spite of the flowers being beautiful |
| 45452 | reported-statements | ordering | She said that morning that the bus to work was late |
| 45494 | conditionals-second | gap_fill | were working |
| 45638 | gerund-infinitive-meaning | error_correction | having met |
| 46050 | word-formation | gap_fill | improvements |
| 46249 | modal-obligation-advice | error_correction | have to practise |
| 46249 | modal-obligation-advice | error_correction | must practice |
| 46358 | wish-if-only | error_correction | was able to |
| 46358 | wish-if-only | error_correction | were able to |
| 46386 | modal-obligation-advice | error_correction | don't need to |
| 46447 | passive-advanced | transformation | The injured animals were looked after carefully. |
| 46750 | present-continuous | gap_fill | 's looking |
| 46899 | wish-if-only | error_correction | was able to |
| 46899 | wish-if-only | error_correction | were able to |
| 47142 | wish-if-only | error_correction | would work |
| 47230 | present-perfect | gap_fill | 's |
| 47266 | wish-if-only | error_correction | was able to |
| 47266 | wish-if-only | error_correction | were able to |
| 47287 | present-continuous | gap_fill | 's preparing |
| 48135 | conditionals-zero-first | error_correction | practice |
| 48790 | passive-complex | transformation | The school trip is said to have been organized by the teachers last month |
| 48922 | passive-complex | error_correction | made to practice |
| 49091 | inversion | transformation | Only after I arrived at the reception desk did I realize the hotel was fully booked. |
| 49224 | cleft-sentences | transformation | It was last year that I traveled to Spain for my holiday. |
| 49245 | cleft-sentences | transformation | It was last year that I traveled abroad on holiday. |
| 49311 | inversion | transformation | Not only did she finish the report quickly, but also presented it confidently at the office. |
| 49311 | inversion | transformation | Not only did she finish the report quickly, but she presented it confidently at the office too. |
| 49380 | cleft-sentences | transformation | It was yesterday that she practiced guitar for two hours. |
| 49538 | passive-complex | transformation | The chess club is said to have been organized by the teacher last month. |
| 49573 | concession-advanced | error_correction | As much as I love |
| 49596 | concession-advanced | error_correction | Hard though he tried |
| 49630 | concession-advanced | error_correction | Hard though the teacher tried |
| 49931 | concession-advanced | error_correction | Hard though he tried |
| 49942 | concession-advanced | error_correction | Given the doctor was running late |
| 49969 | concession-advanced | error_correction | As much as |
| 49996 | concession-advanced | error_correction | As much as |
| 50006 | concession-advanced | error_correction | As much as |
| 50011 | concession-advanced | error_correction | Given he had prepared thoroughly |

## Прежние отказы (7)

Отклонены в XE-1, XE-2 или XE-4, не менялись, по-прежнему показываются без объяснения. Причины — в
`docs/phase-4/xe1/`, `xe2/` и `xe4/wg-handoff.json` (Exam Prep).

8724, 8742, 8908, 22869, 23182, 28118, 28649.
