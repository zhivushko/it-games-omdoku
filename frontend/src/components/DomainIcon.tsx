interface DomainIconProps {
  domain?: string
  size?: number
}

export function DomainIcon({ domain = '', size = 18 }: DomainIconProps) {
  const key = domain.toLowerCase()
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    className: 'domain-svg-icon',
  }

  // Кибербезопасность / ИБ
  if (key.includes('безопас') || key.includes('иб') || key.includes('ddos') || key.includes('sec')) {
    return (
      <svg {...common}>
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="M9 12l2 2 4-4" />
      </svg>
    )
  }

  // ИИ / ML
  if (key.includes('ии') || key.includes('ml') || key.includes('нейро')) {
    return (
      <svg {...common}>
        <rect x="4" y="4" width="16" height="16" rx="3" />
        <rect x="9" y="9" width="6" height="6" />
        <path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3" />
      </svg>
    )
  }

  // 1С / БД / Данные
  if (key.includes('1с') || key.includes('баз') || key.includes('бд') || key.includes('sql')) {
    return (
      <svg {...common}>
        <ellipse cx="12" cy="5" rx="9" ry="3" />
        <path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5" />
        <path d="M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3" />
      </svg>
    )
  }

  // Аналитика данных / Продуктовая аналитика
  if (key.includes('аналит')) {
    return (
      <svg {...common}>
        <path d="M3 3v18h18" />
        <path d="M7 15l4-4 3 3 5-6" />
      </svg>
    )
  }

  // DevOps / Облака / Серверы
  if (key.includes('devops') || key.includes('облак') || key.includes('docker')) {
    return (
      <svg {...common}>
        <rect x="2" y="3" width="20" height="7" rx="2" />
        <rect x="2" y="14" width="20" height="7" rx="2" />
        <path d="M6 6.5h.01M6 17.5h.01" />
      </svg>
    )
  }

  // Геймдев
  if (key.includes('гейм') || key.includes('игр')) {
    return (
      <svg {...common}>
        <rect x="2" y="6" width="20" height="12" rx="4" />
        <path d="M6 12h4M8 10v4M15 11h.01M18 13h.01" />
      </svg>
    )
  }

  // Мобильная разработка
  if (key.includes('мобил')) {
    return (
      <svg {...common}>
        <rect x="6" y="2" width="12" height="20" rx="2.5" />
        <path d="M12 18h.01" />
      </svg>
    )
  }

  // Тестирование (QA)
  if (key.includes('qa') || key.includes('тест')) {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="9" />
        <path d="M9 12l2 2 4-4" />
      </svg>
    )
  }

  // Сети
  if (key.includes('сет')) {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="10" />
        <path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
      </svg>
    )
  }

  // ИТ-образование
  if (key.includes('образ') || key.includes('вуз')) {
    return (
      <svg {...common}>
        <path d="M22 10L12 5 2 10l10 5 10-5z" />
        <path d="M6 12v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5" />
      </svg>
    )
  }

  // По умолчанию: Код / Веб / Backend / Frontend
  return (
    <svg {...common}>
      <polyline points="16 18 22 12 16 6" />
      <polyline points="8 6 2 12 8 18" />
    </svg>
  )
}
