import {getFormatter, getTranslations} from 'next-intl/server';
import {Link} from '../i18n/navigation';
import type {ListeningSummary, ProgressOverview, QuestionTypeAccuracy, ReadingSummary} from '../lib/api/schemas';
import {DrillButton} from './drill-button';
import {PracticeButton} from './practice-button';
import {RangeChart} from './range-chart';

const band = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(1));
type Rule = ProgressOverview['rule'];
type Summary = ReadingSummary | ListeningSummary;

/**
 * PLAN 5.1–5.2: Reading or Listening on the progress page — full tests with their approximate range (ADR-003: only a presented
 * estimate, only for a full test; Listening only on the strict timer), accuracy by question type with a drill for a weak type,
 * and the recent attempts.
 */
export async function ObjectiveProgress({skill, data, rule, locale}: {
  skill: 'reading' | 'listening';
  data: {enabled: boolean; attempts: Summary[]; tests: Summary[]; types: QuestionTypeAccuracy[]};
  rule: Rule;
  locale: string;
}) {
  const t = await getTranslations({locale, namespace: 'Progress'});
  const s = await getTranslations({locale, namespace: skill === 'reading' ? 'Reading' : 'Listening'});
  const format = await getFormatter({locale});
  const date = (iso: string | null) => (iso ? format.dateTime(new Date(iso), {day: 'numeric', month: 'short'}) : '—');
  const mode = (a: Summary) => {
    if (a.mode === 'drill') return t('modeDrill', {type: typeName(a.question_type ?? '')});
    if (a.mode === 'test') return t('modeTest');
    return s('part', {n: 'section' in a ? a.section ?? 0 : a.part ?? 0});
  };
  const typeName = (type: string) => (s.has(`types.${type}`) ? s(`types.${type}`) : type);
  const id = `${skill}-title`;
  const points = data.tests.map(a => ({label: date(a.submitted_at), range: a.estimate ? {low: a.estimate.low, high: a.estimate.high} : null}));
  const last = [...data.tests].reverse().find(a => a.estimate)?.estimate;

  return <section id={skill} className="progress-part" aria-labelledby={id}>
    <h2 id={id}>{t(`sections.${skill}`)}</h2>
    {data.attempts.length === 0 ? <div className="notice-block">
      <p>{t(`${skill}Empty`)}</p>
      {data.enabled && <Link className="button" href={`/ielts/${skill}`}>{t(`${skill}Open`)}</Link>}
    </div> : <>
      <h3>{t('testsTitle')}</h3>
      <p className="hint">{t(`${skill}TestsNote`)}</p>
      {data.tests.length === 0 ? <p className="empty">{t('noFullTests')}</p> : <div className="trend-card">
        {last && <p className="range"><span className="range-value">≈ {band(last.low)}–{band(last.high)}</span><span className="range-note">{t('latest')}</span></p>}
        {points.some(p => p.range) && <RangeChart points={points} label={t('testsChartLabel', {part: t(`sections.${skill}`)})}/>}
        <ul className="progress-tests">{data.tests.map(a => <li key={a.uuid}>
          <Link href={`/ielts/${skill}/${a.uuid}`}>{a.test.title}</Link> · {date(a.submitted_at)} · {t('score', {correct: a.correct ?? 0, total: a.total ?? 0})}
          {' · '}{a.estimate ? `≈ ${band(a.estimate.low)}–${band(a.estimate.high)}` : t('noBand')}
        </li>)}</ul>
      </div>}
      <h3>{t('typesTitle')}</h3>
      <p className="hint">{t('typesHint', {window: rule.window, percent: rule.weak_below_percent, min: rule.min_answers})}</p>
      {data.types.length > 0 && <div className="table-wrap"><table className="progress-types">
        <caption className="sr-only">{t('typesCaption', {part: t(`sections.${skill}`)})}</caption>
        <thead><tr><th scope="col">{t('typeColumn')}</th><th scope="col">{t('correctColumn')}</th><th scope="col">{t('shareColumn')}</th><th scope="col"><span className="sr-only">{t('drillColumn')}</span></th></tr></thead>
        <tbody>{data.types.map(row => <tr key={row.type} className={row.weak ? 'weak' : undefined}>
          <th scope="row">{typeName(row.type)}{row.weak && <> <span className="badge weakness">{t('weak')}</span></>}</th>
          <td>{row.correct} / {row.total}</td>
          <td>{row.percent}%</td>
          <td>{row.weak && row.drill && data.enabled && <DrillButton skill={skill} type={row.type} className="text-button" label={t('drill')}/>}</td>
        </tr>)}</tbody>
      </table></div>}
      <h3>{t('recentTitle')}</h3>
      <ul className="progress-attempts">{data.attempts.map(a => <li key={a.uuid}>
        <Link href={`/ielts/${skill}/${a.uuid}`}>{a.test.title}</Link> · {mode(a)} · {date(a.submitted_at)} · {t('score', {correct: a.correct ?? 0, total: a.total ?? 0})}
      </li>)}</ul>
    </>}
  </section>;
}

/** PLAN 5.1: the Speaking history and what its feedback finds most often. No band (ADR-003, P7.12 stage 1). */
export async function SpeakingProgress({data, locale, practice = []}: {data: ProgressOverview['speaking']; locale: string; practice?: string[]}) {
  const t = await getTranslations({locale, namespace: 'Progress'});
  const sp = await getTranslations({locale, namespace: 'Speaking'});
  const format = await getFormatter({locale});
  const date = (iso: string | null) => (iso ? format.dateTime(new Date(iso), {day: 'numeric', month: 'short'}) : '—');
  const category = (key: string) => (t.has(`categories.${key}`) ? t(`categories.${key}`) : key);
  const r = await getTranslations({locale, namespace: 'Result'});
  const skillName = (key: string) => (r.has(`skills.${key}`) ? r(`skills.${key}`) : key);
  const issues = data.skills.filter(x => x.status !== 'ok');

  return <section id="speaking" className="progress-part" aria-labelledby="speaking-title">
    <h2 id="speaking-title">{t('sections.speaking')}</h2>
    <p className="hint">{t('speakingNote')}</p>
    {data.attempts.length === 0 ? <div className="notice-block">
      <p>{t('speakingEmpty')}</p>
      {data.enabled && <Link className="button" href="/ielts/speaking">{t('speakingOpen')}</Link>}
    </div> : <>
      {data.feedback_attempts > 0 && <>
        <h3>{t('mistakesTitle')}</h3>
        <p className="hint">{t('mistakesHint', {count: data.feedback_attempts})}</p>
        {data.mistakes.length === 0 ? <p className="empty">{t('noMistakes')}</p> : <ul className="speaking-mistakes">
          {data.mistakes.map(m => <li key={m.category}>
            <span className="skill-name">{category(m.category)}</span> · {t('times', {count: m.count})}
            <p className="hint">{t('example')}: <q>{m.example.quote}</q> → <q>{m.example.correction}</q></p>
          </li>)}
        </ul>}
        {issues.length > 0 && <>
          <h3>{t('speakingSkillsTitle')}</h3>
          <p className="hint">{t('speakingSkillsHint')}</p>
          <ul className="skills">{issues.map(skill => <li key={skill.skill_key} className={`skill ${skill.status}`}>
            <div className="skill-head">
              <span className="skill-name">{skillName(skill.skill_key)}</span>
              <span className={`badge ${skill.status === 'focus' ? 'error' : 'weakness'}`}>{t(`status.${skill.status}`)}</span>
            </div>
            <p>{t('rateSpoken', {rate: skill.per_100_words.toFixed(1)})}
              {skill.trend !== 'new' && <> · <span className={`trend-word ${skill.trend}`}>{t(`trends.${skill.trend}`)}</span></>}
              {skill.confidence === 'low' && <> · <span className="hint">{t('fewAttempts')}</span></>}
            </p>
            {practice.includes(skill.skill_key) && <PracticeButton skill={skill.skill_key} className="text-button" label={t('practise')}/>}
          </li>)}</ul>
        </>}
        <p>{t('speakingAnswers', {notes: data.vocabulary_notes, off: data.answers.off_topic, undeveloped: data.answers.undeveloped, total: data.answers.total})}</p>
        {data.fluency.length > 0 && <div className="table-wrap"><table className="speaking-pace">
          <caption>{t('paceTitle')}</caption>
          <thead><tr><th scope="col">{t('attemptColumn')}</th>{[1, 2, 3].map(p => <th key={p} scope="col">{sp('part', {n: p})}</th>)}</tr></thead>
          <tbody>{data.fluency.map(f => <tr key={f.uuid}><th scope="row"><Link href={`/ielts/speaking/${f.uuid}`}>{date(f.finished_at)}</Link></th>
            {[1, 2, 3].map(p => {
              const part = f.parts.find(x => x.part === p);
              return <td key={p}>{part?.words_per_minute != null ? t('pace', {wpm: part.words_per_minute, pauses: part.long_pauses}) : '—'}</td>;
            })}</tr>)}</tbody>
        </table></div>}
      </>}
      <h3>{t('speakingHistory')}</h3>
      <ul className="progress-attempts">{data.attempts.map(a => <li key={a.uuid}>
        <Link href={`/ielts/speaking/${a.uuid}`}>{a.test.title}</Link> · {a.mode === 'part' ? sp('part', {n: a.part ?? 0}) : t('modeTest')}
        {' · '}{date(a.finished_at ?? a.submitted_at ?? a.created_at)} · {sp(`status.${a.status}`)}
      </li>)}</ul>
    </>}
  </section>;
}
