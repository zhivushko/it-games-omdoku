import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import type { TabId } from '../types/api'

interface HomeTabProps {
  onNavigateTab: (tab: TabId) => void
}

const GAME_MODES: {
  id: TabId
  icon: string
  tag: string
  title: string
  desc: string
  cta: string
}[] = [
  {
    id: 'sudoku',
    icon: '🧩',
    tag: '5 сеток • 30 фактов',
    title: 'Сетка 3×3',
    desc: 'Расставляйте 9 ИТ-карточек на пересечении категорий. Закрытая строка или столбец открывает факт про ИТ-сферу и компании Омска.',
    cta: 'Собрать сетку →',
  },
  {
    id: 'wordle',
    icon: '🔤',
    tag: '5 слов • словарь РФ',
    title: 'Wordle: ИТ-слово',
    desc: 'Угадайте зашифрованный 5-буквенный ИТ-термин за 6 попыток. Режим проверяет реальные русские слова и объясняет термин после партии.',
    cta: 'Угадать слово →',
  },
  {
    id: 'situations',
    icon: '⚡',
    tag: '5 реальных кейсов',
    title: 'ИТ-Ситуации',
    desc: 'Авария перед защитой, тормозит 1С или DDoS на сайт вуза? Подберите роль, инструмент, первое действие и метрику из колоды.',
    cta: 'Разобрать кейс →',
  },
  {
    id: 'quiz',
    icon: '🧭',
    tag: '10 вопросов • 8 ролей',
    title: 'Тест: ИТ-специальность',
    desc: 'Взвешенная профориентация по 8 направлениям: от Frontend и ИБ до ML и 1С. Покажет Топ-3 профессии и совет, с чего начать в Омске.',
    cta: 'Пройти тест →',
  },
  {
    id: 'profile',
    icon: '🚀',
    tag: 'Статистика • Стажировки',
    title: 'Профиль и «Мои возможности»',
    desc: 'Отслеживайте общий рейтинг интеллекта по всем играм и изучайте подборку стажировок, практик и junior-вакансий омских компаний.',
    cta: 'Открыть профиль →',
  },
]

const ECOSYSTEM_PARTNERS = [
  'Effective',
  'Gems Development (Geometa)',
  'Addamant',
  'ИСС Арт',
  'ASmart',
  'Ассоциация «Омская цифра»',
  'ИТ-лаборатория «Проектим»',
  'ОС Аврора 5.2.1',
]

const RANDOM_PLAYABLE: { id: TabId; label: string }[] = [
  { id: 'sudoku', label: 'Сетка 3×3' },
  { id: 'wordle', label: 'Wordle' },
  { id: 'situations', label: 'Ситуации' },
  { id: 'quiz', label: 'Тест: ИТ-специальность' },
]

function CyberRobotSvg({ accent = '#ffd60a' }: { accent?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
      {/* Антенна */}
      <line x1="32" y1="6" x2="32" y2="14" stroke={accent} strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="5" r="3.5" fill={accent} />
      {/* Голова */}
      <rect x="16" y="14" width="32" height="22" rx="7" fill="#3b1794" stroke={accent} strokeWidth="2.5" />
      {/* Визор */}
      <rect x="21" y="19" width="22" height="10" rx="4" fill="#18054a" />
      <circle className="robot-eye" cx="27" cy="24" r="2.6" fill={accent} />
      <circle className="robot-eye" cx="37" cy="24" r="2.6" fill="#ff2e93" />
      {/* Корпус */}
      <rect x="20" y="38" width="24" height="15" rx="5" fill="#4c1d95" stroke="#c084fc" strokeWidth="2" />
      <rect x="27" y="42" width="10" height="5" rx="2" fill={accent} opacity="0.85" />
      {/* Бегущие ноги */}
      <path d="M25 53 L20 60" stroke={accent} strokeWidth="3.5" strokeLinecap="round" />
      <path d="M39 53 L45 59" stroke="#ff2e93" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  )
}

function CyberMonitorSvg({ accent = '#ffd60a' }: { accent?: string }) {
  return (
    <svg viewBox="0 0 120 96" fill="none" aria-hidden="true">
      <rect x="6" y="6" width="108" height="68" rx="10" fill="#1e0854" stroke="#a78bfa" strokeWidth="2.5" />
      <rect className="monitor-screen-glow" x="14" y="14" width="92" height="52" rx="6" fill="#2c0d75" />
      <rect className="monitor-line" x="22" y="24" width="46" height="5" rx="2.5" fill={accent} />
      <rect className="monitor-line monitor-line--2" x="22" y="35" width="68" height="5" rx="2.5" fill="#ff2e93" />
      <rect className="monitor-line monitor-line--3" x="22" y="46" width="54" height="5" rx="2.5" fill="#818cf8" />
      <circle cx="96" cy="22" r="3" fill={accent} />
      <path d="M46 74 L42 88 H78 L74 74" fill="#3b1794" stroke="#a78bfa" strokeWidth="2" />
      <line x1="34" y1="89" x2="86" y2="89" stroke={accent} strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

export function HomeTab({ onNavigateTab }: HomeTabProps) {
  const { isAuthenticated, loginWithYandex } = useAuth()
  const stageRef = useRef<HTMLDivElement>(null)
  const [diceKey, setDiceKey] = useState(0)
  const [rolling, setRolling] = useState(false)
  const [rolledLabel, setRolledLabel] = useState<string | null>(null)

  useEffect(() => {
    let rafId = 0
    let targetPx = 0
    let targetPy = 0
    let targetSy = window.scrollY || 0

    const applyVars = () => {
      rafId = 0
      const el = stageRef.current
      if (!el) return
      el.style.setProperty('--px', targetPx.toFixed(3))
      el.style.setProperty('--py', targetPy.toFixed(3))
      el.style.setProperty('--sy', targetSy.toFixed(1))
    }

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(applyVars)
    }

    const onMouseMove = (e: MouseEvent) => {
      targetPx = (e.clientX / window.innerWidth - 0.5) * 2
      targetPy = (e.clientY / window.innerHeight - 0.5) * 2
      schedule()
    }

    const onScroll = () => {
      targetSy = window.scrollY || 0
      schedule()
    }

    window.addEventListener('mousemove', onMouseMove, { passive: true })
    window.addEventListener('scroll', onScroll, { passive: true })
    schedule()

    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('scroll', onScroll)
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [])

  const handleRollDice = () => {
    if (rolling) return
    setRolling(true)
    setRolledLabel(null)
    setDiceKey((k) => k + 1)

    const pick = RANDOM_PLAYABLE[Math.floor(Math.random() * RANDOM_PLAYABLE.length)]
    window.setTimeout(() => {
      setRolling(false)
      setRolledLabel(`Выпал режим: ${pick.label}!`)
      window.setTimeout(() => {
        onNavigateTab(pick.id)
      }, 650)
    }, 900)
  }

  return (
    <div ref={stageRef} className="home-stage">
      {/* Живой анимированный фон: параллакс-сферы, мигающие мониторы и бегающие роботы */}
      <div className="home-ambient-bg" aria-hidden="true">
        <div className="parallax-orb parallax-orb--1" />
        <div className="parallax-orb parallax-orb--2" />
        <div className="parallax-orb parallax-orb--3" />

        <div className="cyber-monitor cyber-monitor--left">
          <CyberMonitorSvg accent="#ffd60a" />
        </div>
        <div className="cyber-monitor cyber-monitor--right">
          <CyberMonitorSvg accent="#ff2e93" />
        </div>
        <div className="cyber-monitor cyber-monitor--bottom">
          <CyberMonitorSvg accent="#ffd60a" />
        </div>

        <div className="robot-track robot-track--top">
          <div className="cyber-robot cyber-robot--1">
            <CyberRobotSvg accent="#ffd60a" />
          </div>
        </div>
        <div className="robot-track robot-track--mid">
          <div className="cyber-robot cyber-robot--2">
            <CyberRobotSvg accent="#ff2e93" />
          </div>
        </div>
        <div className="robot-track robot-track--bottom">
          <div className="cyber-robot cyber-robot--3">
            <CyberRobotSvg accent="#ffd60a" />
          </div>
        </div>
      </div>

      {/* Hero-блок с параллаксом и падающей вращающейся 3D-костью */}
      <section className="home-hero">
        <div className="home-hero-content">
          <span className="home-eyebrow">⚡ Игровая ИТ-профориентация • Омск</span>
          <h2 className="home-hero-title">
            Выбери свой путь в ИТ вместе с{' '}
            <span className="home-hero-title-accent">«ОмДоку»</span>
          </h2>
          <p className="home-hero-desc">
            Четыре интерактивные игры вместо скучных презентаций: собирай логические сетки 3×3,
            угадывай ИТ-термины в Wordle, решай реальные аварийные кейсы и проходи профориентационный
            тест. Узнавай о ведущих ИТ-компаниях Омска и открывай стажировки в профиле.
          </p>

          <div className="home-hero-actions">
            <button type="button" className="btn btn-yellow" onClick={() => onNavigateTab('sudoku')}>
              Начать играть →
            </button>
            <button type="button" className="btn btn-primary" onClick={handleRollDice} disabled={rolling}>
              {rolling ? 'Бросаем кость...' : '🎲 Случайная игра'}
            </button>
            {!isAuthenticated && (
              <button type="button" className="btn btn-secondary" onClick={loginWithYandex}>
                Войти через Яндекс ID
              </button>
            )}
          </div>

          <div className="home-hero-metrics">
            <div className="home-metric">
              <span className="home-metric-val">4 режима</span>
              <span className="home-metric-lbl">логика, слова, кейсы и тест</span>
            </div>
            <div className="home-metric">
              <span className="home-metric-val">30 фактов</span>
              <span className="home-metric-lbl">об ИТ-сфере и Омске</span>
            </div>
            <div className="home-metric">
              <span className="home-metric-val">Без барьеров</span>
              <span className="home-metric-lbl">играй гостем или копи рейтинг</span>
            </div>
          </div>
        </div>

        {/* Падающая и вращающаяся 3D игральная кость */}
        <div className="dice-stage">
          <div key={diceKey} className="dice-dropper">
            <div className="dice-floater">
              <div
                className={`dice-cube ${rolling ? 'dice-cube--rolling' : ''}`}
                onClick={handleRollDice}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') handleRollDice()
                }}
                title="Нажмите, чтобы бросить кость и открыть случайную игру"
                aria-label="Бросить 3D игральную кость"
              >
                {/* Грань 1 */}
                <div className="dice-face dice-face--1">
                  <span />
                  <span />
                  <span />
                  <span />
                  <span className="dice-pip dice-pip--pink" />
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                {/* Грань 2 */}
                <div className="dice-face dice-face--2">
                  <span className="dice-pip" />
                  <span />
                  <span />
                  <span />
                  <span />
                  <span />
                  <span />
                  <span />
                  <span className="dice-pip" />
                </div>
                {/* Грань 3 */}
                <div className="dice-face dice-face--3">
                  <span className="dice-pip" />
                  <span />
                  <span />
                  <span />
                  <span className="dice-pip dice-pip--pink" />
                  <span />
                  <span />
                  <span />
                  <span className="dice-pip" />
                </div>
                {/* Грань 4 */}
                <div className="dice-face dice-face--4">
                  <span className="dice-pip" />
                  <span />
                  <span className="dice-pip" />
                  <span />
                  <span />
                  <span />
                  <span className="dice-pip" />
                  <span />
                  <span className="dice-pip" />
                </div>
                {/* Грань 5 */}
                <div className="dice-face dice-face--5">
                  <span className="dice-pip" />
                  <span />
                  <span className="dice-pip" />
                  <span />
                  <span className="dice-pip dice-pip--pink" />
                  <span />
                  <span className="dice-pip" />
                  <span />
                  <span className="dice-pip" />
                </div>
                {/* Грань 6 */}
                <div className="dice-face dice-face--6">
                  <span className="dice-pip" />
                  <span />
                  <span className="dice-pip" />
                  <span className="dice-pip" />
                  <span />
                  <span className="dice-pip" />
                  <span className="dice-pip" />
                  <span />
                  <span className="dice-pip" />
                </div>
              </div>
            </div>
          </div>

          <div className="dice-shadow" aria-hidden="true" />
          <div className="dice-caption">
            {rolledLabel ? (
              <strong style={{ color: 'var(--yellow-bright)' }}>{rolledLabel}</strong>
            ) : (
              <>Кликни по кости — она подбросится и выберет игру за тебя!</>
            )}
          </div>
        </div>
      </section>

      {/* Карточки всех режимов */}
      <section>
        <div className="home-section-header" style={{ marginBottom: '1rem' }}>
          <div>
            <h3 className="home-section-title">Игровые режимы и профиль</h3>
            <p className="home-section-sub">
              Все игры засчитываются в общий рейтинг интеллекта при входе через Яндекс ID.
            </p>
          </div>
          <span className="badge badge--yellow">★ 5 активностей на платформе</span>
        </div>

        <div className="home-modes-grid">
          {GAME_MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              className="home-mode-card"
              onClick={() => onNavigateTab(mode.id)}
            >
              <div className="home-mode-top">
                <span className="home-mode-icon" aria-hidden="true">
                  {mode.icon}
                </span>
                <span className="home-mode-tag">{mode.tag}</span>
              </div>
              <h4 className="home-mode-title">{mode.title}</h4>
              <p className="home-mode-desc">{mode.desc}</p>
              <span className="home-mode-cta">{mode.cta}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Блок об ИТ-экосистеме Омска */}
      <section className="home-ecosystem-card">
        <div>
          <span className="badge badge--yellow" style={{ marginBottom: '0.6rem', display: 'inline-block' }}>
            Омская ИТ-экосистема
          </span>
          <h3 className="home-section-title" style={{ marginBottom: '0.5rem' }}>
            От первой игры — к реальной практике в Омске
          </h3>
          <p className="home-section-sub" style={{ margin: 0, lineHeight: 1.6 }}>
            Внутри игр «ОмДоку» собраны реальные технологии, кейсы и факты о продуктовых и сервисных
            компаниях региона, студенческих лабораториях и российских платформах — включая 1С и ОС Аврора.
          </p>
        </div>

        <div className="home-partner-chips">
          {ECOSYSTEM_PARTNERS.map((partner) => (
            <span key={partner} className="home-partner-chip">
              {partner}
            </span>
          ))}
        </div>
      </section>
    </div>
  )
}
