import { useMemo, useState } from 'react'
import { api } from '../api/client'
import type { TabId } from '../types/api'

type ProfessionId = 'frontend' | 'backend' | 'devops' | 'qa' | 'security' | 'ml' | '1c' | 'analytics'

interface ProfessionInfo {
  id: ProfessionId
  name: string
  tagline: string
  description: string
  stack: string[]
  omskAdvice: string
}

interface QuizOption {
  label: string
  weights: Partial<Record<ProfessionId, number>>
}

interface QuizQuestion {
  id: number
  text: string
  options: QuizOption[]
}

const PROFESSIONS: Record<ProfessionId, ProfessionInfo> = {
  frontend: {
    id: 'frontend',
    name: 'Frontend-разработчик',
    tagline: 'Создаёт живые, быстрые и красивые веб-интерфейсы',
    description:
      'Вы любите видеть мгновенный визуальный результат своей работы, заботитесь об удобстве пользователей и продумываете интерактивность до мелочей.',
    stack: ['TypeScript', 'React / Vue', 'HTML / CSS', 'Vite', 'Figma'],
    omskAdvice:
      'В Омске сильная школа веб-разработки на ФИТиКС ОмГТУ и в локальных студиях (Purrweb, Effective). Начните с вёрстки, TypeScript и pet-проекта на React в GitHub.',
  },
  backend: {
    id: 'backend',
    name: 'Backend-разработчик',
    tagline: 'Проектирует логику, API и архитектуру серверов',
    description:
      'Вам нравится строить надёжные механизмы «под капотом»: базы данных, REST API, алгоритмы и интеграции, от которых зависит работа всего продукта.',
    stack: ['Python (FastAPI)', 'PostgreSQL', 'Go / C#', 'Redis', 'Docker'],
    omskAdvice:
      'Изучайте Python/C# и SQL на кафедрах ОмГТУ, ОмГУ или СибАДИ, соберите свой REST API с PostgreSQL и участвуйте в региональных хакатонах «iTИгры».',
  },
  devops: {
    id: 'devops',
    name: 'DevOps-инженер',
    tagline: 'Автоматизирует инфраструктуру, облака и релизы',
    description:
      'Вам близки системный порядок, Linux, контейнеры и автоматизация — вы делаете так, чтобы код команды запускался стабильно на любом сервере.',
    stack: ['Linux', 'Docker & Compose', 'CI/CD', 'Nginx', 'Prometheus / Grafana'],
    omskAdvice:
      'Начните с Linux (Astra Linux / Ubuntu), Docker Compose и GitHub Actions. В Омске DevOps-стажёров активно ищут продуктовые ИТ-команды и дата-центры.',
  },
  qa: {
    id: 'qa',
    name: 'QA-инженер (Тестировщик)',
    tagline: 'Защищает качество продукта и находит скрытые баги',
    description:
      'У вас внимательный взгляд на детали: вы замечаете граничные случаи, умеете системно проверять гипотезы и писать автотесты до релиза.',
    stack: ['Playwright / Pytest', 'Postman', 'SQL', 'Чек-листы', 'Git'],
    omskAdvice:
      'QA — один из самых быстрых входов в ИТ в Омске: многие омские компании проводят открытые школы тестирования и берут студентов на оплачиваемые стажировки.',
  },
  security: {
    id: 'security',
    name: 'Специалист по информационной безопасности',
    tagline: 'Защищает сети, сервисы и данные от кибератак',
    description:
      'Вас привлекают расследования, анализ сетевого трафика, поиск уязвимостей и построение защищённых систем по стандартам ИБ.',
    stack: ['Wireshark', 'Linux', 'OWASP', 'Сети TCP/IP', '152-ФЗ / ФСТЭК'],
    omskAdvice:
      'Обратите внимание на профильные направления ИБ в ОмГТУ и ОмГУ, тренируйтесь в студенческих CTF-командах («OmCTF») и изучайте сетевую безопасность.',
  },
  ml: {
    id: 'ml',
    name: 'ML / AI-инженер',
    tagline: 'Обучает нейросети и внедряет искусственный интеллект',
    description:
      'Вам интересны математика, алгоритмы, компьютерное зрение и языковые модели — вы хотите учить машины решать сложные интеллектуальные задачи.',
    stack: ['Python', 'PyTorch', 'scikit-learn', 'NLP / CV', 'SQL'],
    omskAdvice:
      'Прокачивайте Python, линейную алгебру и PyTorch; в ОмГТУ и ОмГУ работают исследовательские лаборатории ИИ, а локальные команды внедряют OCR и LLM-агентов.',
  },
  '1c': {
    id: '1c',
    name: 'Разработчик 1С',
    tagline: 'Автоматизирует учёт, логистику и процессы предприятий',
    description:
      'Вы цените понятные бизнес-процессы, стабильность и прикладную пользу: ваши решения напрямую помогают заводам, торговле и организациям.',
    stack: ['1С:Предприятие 8.3', 'Язык запросов 1С', 'СКД', 'PostgreSQL', 'ERP'],
    omskAdvice:
      'В Омской области огромный спрос на специалистов 1С: начните с бесплатной учебной версии «1С:Предприятие», курсов в колледжах/вузах и стажировок у 1С-франчайзи.',
  },
  analytics: {
    id: 'analytics',
    name: 'Аналитик данных',
    tagline: 'Превращает таблицы и метрики в бизнес-решения',
    description:
      'Вы любите искать закономерности в цифрах, строить наглядные графики, проверять гипотезы A/B-тестами и объяснять сложные выводы простым языком.',
    stack: ['SQL', 'Python (pandas)', 'BI-дашборды', 'Статистика', 'A/B-тесты'],
    omskAdvice:
      'Начните с SQL и визуализации данных (Superset / DataLens). Аналитики востребованы в омском ритейле, финтехе, вузах и региональных цифровых проектах.',
  },
}

const QUESTIONS: QuizQuestion[] = [
  {
    id: 1,
    text: 'Какая часть создания нового ИТ-приложения вдохновляет вас больше всего?',
    options: [
      { label: 'Сделать стильный, отзывчивый интерфейс, который приятно открывать', weights: { frontend: 3, qa: 1 } },
      { label: 'Продумать архитектуру базы данных и быстрый серверный API', weights: { backend: 3, '1c': 2, devops: 1 } },
      { label: 'Обучить умный алгоритм или найти скрытые закономерности в данных', weights: { ml: 3, analytics: 2 } },
      { label: 'Настроить серверы, защиту от атак и проверить всё на прочность', weights: { devops: 2, security: 3, qa: 1 } },
    ],
  },
  {
    id: 2,
    text: 'На студенческом хакатоне сайт внезапно начал тормозить за час до финала. Что вы сделаете?',
    options: [
      { label: 'Открою DevTools, проверю рендер, шрифты и размер бандла на клиенте', weights: { frontend: 3, qa: 1 } },
      { label: 'Полезу в логи сервера, Docker и мониторинг, чтобы найти узкое место', weights: { devops: 3, backend: 2, security: 1 } },
      { label: 'Проверю медленные SQL-запросы и индексы в базе данных', weights: { backend: 2, '1c': 3, analytics: 1 } },
      { label: 'Систематично воспроизведу баг на разных устройствах и запишу шаги', weights: { qa: 3, analytics: 1 } },
    ],
  },
  {
    id: 3,
    text: 'Какая задача на практике кажется вам самой увлекательной?',
    options: [
      { label: 'Собрать дашборд с графиками удержания пользователей и воронкой', weights: { analytics: 3, frontend: 1, ml: 1 } },
      { label: 'Настроить распознавание текста на фото документов с помощью нейросети', weights: { ml: 3, backend: 1 } },
      { label: 'Автоматизировать расчёт зарплат и складского учёта для предприятия', weights: { '1c': 3, backend: 1, analytics: 1 } },
      { label: 'Проверить веб-сервис на уязвимости, утечки данных и права доступа', weights: { security: 3, qa: 2, devops: 1 } },
    ],
  },
  {
    id: 4,
    text: 'Как вы относитесь к математике и статистике?',
    options: [
      { label: 'Обожаю! Вероятности, матрицы и графики — моя стихия', weights: { ml: 3, analytics: 3 } },
      { label: 'Предпочитаю прикладную логику, структуры данных и алгоритмы', weights: { backend: 3, security: 2, '1c': 1 } },
      { label: 'Важнее визуальная гармония, логика поведения и удобство для людей', weights: { frontend: 3, qa: 1 } },
      { label: 'Люблю точность, регламенты, схемы систем и пошаговые проверки', weights: { devops: 2, qa: 3, '1c': 2 } },
    ],
  },
  {
    id: 5,
    text: 'Какой инструмент вы бы с интересом изучили прямо на этих выходных?',
    options: [
      { label: 'React + TypeScript и анимации интерфейсов', weights: { frontend: 3 } },
      { label: 'Docker, Linux-терминал и автоматический деплой (CI/CD)', weights: { devops: 3, backend: 1, security: 1 } },
      { label: 'Wireshark, анализ сетевых пакетов и защита от DDoS', weights: { security: 3, devops: 2 } },
      { label: 'Python, SQL и интерактивные отчёты / модели прогнозирования', weights: { analytics: 3, ml: 2, backend: 1 } },
    ],
  },
  {
    id: 6,
    text: 'Что приносит вам наибольшее удовлетворение в работе?',
    options: [
      { label: 'Когда пользователь говорит: «Вау, как красиво и удобно сделано!»', weights: { frontend: 3, qa: 1 } },
      { label: 'Когда нашёл критический баг до релиза и спас команду от провала', weights: { qa: 3, security: 2 } },
      { label: 'Когда сложный бизнес-процесс стал работать в 10 раз быстрее', weights: { '1c': 3, backend: 2, devops: 2 } },
      { label: 'Когда на основе твоих цифр и модели приняли верное стратегическое решение', weights: { analytics: 3, ml: 2 } },
    ],
  },
  {
    id: 7,
    text: 'Какой формат задач вам ближе в повседневной работе?',
    options: [
      { label: 'Проектирование API, интеграции сервисов и работа с базами данных', weights: { backend: 3, '1c': 2 } },
      { label: 'Написание автотестов, проверка крайних случаев и регрессия', weights: { qa: 3, frontend: 1 } },
      { label: 'Исследование данных, эксперименты с моделями и проверка гипотез', weights: { ml: 3, analytics: 2 } },
      { label: 'Администрирование инфраструктуры, мониторинг и безопасность периметра', weights: { devops: 3, security: 3 } },
    ],
  },
  {
    id: 8,
    text: 'Представьте стажировку в омской ИТ-компании. Какой проект выберете?',
    options: [
      { label: 'Редизайн личного кабинета и игрового портала для студентов', weights: { frontend: 3 } },
      { label: 'Внедрение ERP-системы и отчётности для крупного омского завода', weights: { '1c': 3, analytics: 1 } },
      { label: 'Запуск защищённого контура обработки данных по требованиям 152-ФЗ', weights: { security: 3, devops: 2, backend: 1 } },
      { label: 'Построение рекомендательной системы и аналитики активности', weights: { ml: 3, analytics: 2, backend: 1 } },
    ],
  },
  {
    id: 9,
    text: 'Какая суперсила в команде кажется вам самой важной?',
    options: [
      { label: 'Умение всё автоматизировать, чтобы проект поднимался одной командой', weights: { devops: 3, backend: 1 } },
      { label: 'Способность заметить несостыковку там, где остальные её пропустили', weights: { qa: 3, security: 2, analytics: 1 } },
      { label: 'Превращать сложную логику в чистый, понятный интерфейс', weights: { frontend: 3, '1c': 1 } },
      { label: 'Видеть картину целиком через данные, метрики и прогнозы', weights: { analytics: 3, ml: 2 } },
    ],
  },
  {
    id: 10,
    text: 'Какой результат вы хотите показать на защите своего первого проекта?',
    options: [
      { label: 'Безупречно работающий и красивый веб-сервис без единого бага', weights: { frontend: 2, qa: 3 } },
      { label: 'Высоконагруженный сервер с PostgreSQL, кэшем и чистым API', weights: { backend: 3, devops: 2 } },
      { label: 'Умную ИИ-функцию с доказанным ростом точности на реальных данных', weights: { ml: 3, analytics: 2 } },
      { label: 'Надёжную корпоративную систему с аудитом безопасности и учётом', weights: { '1c': 3, security: 2 } },
    ],
  },
]

interface QuizTabProps {
  onNavigateTab: (tab: TabId) => void
}

export function QuizTab({ onNavigateTab }: QuizTabProps) {
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const [finished, setFinished] = useState(false)
  const [startedAtMs, setStartedAtMs] = useState<number>(Date.now())

  const currentQuestion = QUESTIONS[step]
  const totalQuestions = QUESTIONS.length
  const progressPct = Math.round(((finished ? totalQuestions : step) / totalQuestions) * 100)

  const results = useMemo(() => {
    const scores: Record<ProfessionId, number> = {
      frontend: 0,
      backend: 0,
      devops: 0,
      qa: 0,
      security: 0,
      ml: 0,
      '1c': 0,
      analytics: 0,
    }
    QUESTIONS.forEach((q) => {
      const chosenIdx = answers[q.id]
      if (chosenIdx === undefined) return
      const opt = q.options[chosenIdx]
      if (!opt) return
      Object.entries(opt.weights).forEach(([prof, pts]) => {
        scores[prof as ProfessionId] += pts ?? 0
      })
    })

    const maxScore = Math.max(1, ...Object.values(scores))
    const ranked = (Object.keys(scores) as ProfessionId[])
      .map((id) => ({
        profession: PROFESSIONS[id],
        score: scores[id],
        pct: Math.round((scores[id] / maxScore) * 100),
      }))
      .sort((a, b) => b.score - a.score)

    return ranked
  }, [answers])

  const handleChoose = (optionIdx: number) => {
    const nextAnswers = { ...answers, [currentQuestion.id]: optionIdx }
    setAnswers(nextAnswers)
    if (step + 1 < totalQuestions) {
      setStep(step + 1)
    } else {
      setFinished(true)
      const scores: Record<ProfessionId, number> = {
        frontend: 0,
        backend: 0,
        devops: 0,
        qa: 0,
        security: 0,
        ml: 0,
        '1c': 0,
        analytics: 0,
      }
      QUESTIONS.forEach((q) => {
        const idx = nextAnswers[q.id]
        if (idx === undefined) return
        const opt = q.options[idx]
        if (!opt) return
        Object.entries(opt.weights).forEach(([prof, pts]) => {
          scores[prof as ProfessionId] += pts ?? 0
        })
      })
      const topId = (Object.keys(scores) as ProfessionId[]).sort((a, b) => scores[b] - scores[a])[0]
      const elapsed = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000))
      void api
        .completeQuiz({
          profession_id: topId,
          profession_name: PROFESSIONS[topId].name,
          top_score: scores[topId],
          solve_time_sec: elapsed,
        })
        .catch(() => {})
    }
  }

  const handleRestart = () => {
    setStep(0)
    setAnswers({})
    setFinished(false)
    setStartedAtMs(Date.now())
  }

  if (finished) {
    const winner = results[0]
    const top3 = results.slice(0, 3)

    return (
      <div className="stack-lg">
        <div className="page-header-row">
          <div>
            <h2 className="page-title">Результат теста: ваша ИТ-специальность</h2>
            <p className="page-subtitle">Взвешенный расчёт по 10 вопросам и 8 актуальным направлениям ИТ</p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={handleRestart}>
            Пройти ещё раз ↻
          </button>
        </div>

        <section className="panel quiz-winner-card">
          <span className="pill-counter" style={{ marginBottom: '0.75rem', display: 'inline-block' }}>
            Главное совпадение • {winner.pct}%
          </span>
          <h3 className="quiz-winner-title">{winner.profession.name}</h3>
          <p className="quiz-winner-tagline">{winner.profession.tagline}</p>
          <p style={{ margin: '0.75rem 0 1rem', color: 'var(--text)' }}>{winner.profession.description}</p>

          <div className="quiz-stack-row">
            {winner.profession.stack.map((tech) => (
              <span key={tech} className="quiz-tech-badge">
                {tech}
              </span>
            ))}
          </div>

          <div className="alert" style={{ marginTop: '1rem' }}>
            <strong>С чего начать в Омске:</strong> {winner.profession.omskAdvice}
          </div>
        </section>

        <section className="panel">
          <h3 className="panel-title" style={{ marginBottom: '1rem' }}>
            ТОП-3 подходящих направления
          </h3>
          <div className="stack-md">
            {top3.map((item, idx) => (
              <div key={item.profession.id} className="quiz-bar-item">
                <div className="quiz-bar-header">
                  <strong>
                    #{idx + 1} {item.profession.name}
                  </strong>
                  <span className="stat-value--accent">
                    {item.pct}% ({item.score} б.)
                  </span>
                </div>
                <div className="quiz-bar-track">
                  <div className="quiz-bar-fill" style={{ width: `${Math.max(8, item.pct)}%` }} />
                </div>
                <p className="modal-subtitle" style={{ marginTop: '0.25rem' }}>
                  {item.profession.tagline}
                </p>
              </div>
            ))}
          </div>
        </section>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" onClick={() => onNavigateTab('sudoku')}>
            Закрепить в «Сетке 3×3» →
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onNavigateTab('situations')}>
            Попробовать «Ситуации» →
          </button>
          <button type="button" className="btn btn-secondary" onClick={handleRestart}>
            Пройти тест ещё раз
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="stack-lg">
      <div className="page-header-row">
        <div>
          <h2 className="page-title">Тест: «Твоя будущая ИТ-специальность»</h2>
          <p className="page-subtitle">
            10 вопросов со взвешенной оценкой по 8 профессиям — узнайте, какое ИТ-направление подходит именно вам.
          </p>
        </div>
        <span className="pill-counter">
          Вопрос {step + 1} / {totalQuestions}
        </span>
      </div>

      <section className="panel">
        <div className="quiz-bar-track" style={{ marginBottom: '1.25rem' }}>
          <div className="quiz-bar-fill" style={{ width: `${progressPct}%` }} />
        </div>

        <h3 className="panel-title" style={{ fontSize: '1.2rem', marginBottom: '1rem' }}>
          {currentQuestion.id}. {currentQuestion.text}
        </h3>

        <div className="quiz-options">
          {currentQuestion.options.map((opt, idx) => (
            <button
              key={idx}
              type="button"
              className={`quiz-option-btn ${answers[currentQuestion.id] === idx ? 'quiz-option-btn--selected' : ''}`}
              onClick={() => handleChoose(idx)}
            >
              <span className="quiz-option-letter">{String.fromCharCode(65 + idx)}</span>
              <span>{opt.label}</span>
            </button>
          ))}
        </div>

        {step > 0 && (
          <div style={{ marginTop: '1rem' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setStep(step - 1)}>
              ← Назад
            </button>
          </div>
        )}
      </section>
    </div>
  )
}
