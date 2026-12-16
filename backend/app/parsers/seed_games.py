import json
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.models import Opportunity, SituationCase, WordlePuzzle

WORDLE_DATA: list[dict[str, str]] = [
    {
        "word": "ТОКЕН",
        "hint": "Цифровой ключ доступа для авторизации в API и веб-сервисах",
        "explanation": "Токен (например, JWT или OAuth) подтверждает права пользователя при обращении к серверу без повторного ввода пароля.",
        "omsk_fact": "В проектах ИТ Лаборатории «Проектим» JWT-токены применяются для защиты REST API и разделения ролей.",
    },
    {
        "word": "ЛОГИН",
        "hint": "Уникальное имя учётной записи для входа в систему",
        "explanation": "Логин идентифицирует пользователя в информационной системе, а в паре с паролем или OTP-кодом обеспечивает аутентификацию.",
        "omsk_fact": "В сервисах Омской области всё чаще используют беспарольный вход по одноразовому коду на почту или через Госуслуги.",
    },
    {
        "word": "АРХИВ",
        "hint": "Сжатый файл-контейнер для хранения и передачи набора данных (ZIP, TAR)",
        "explanation": "Архивация уменьшает объём данных и используется для резервных копий, сборок релизов и передачи артефактов.",
        "omsk_fact": "Ежедневные резервные копии БД в омских ИТ-компаниях автоматически сжимаются в зашифрованные архивы с RPO ≤ 24 ч.",
    },
    {
        "word": "РЕЛИЗ",
        "hint": "Выпуск новой проверенной версии программного продукта для пользователей",
        "explanation": "Релиз завершает цикл разработки: после код-ревью, автотестов и проверки QA версия выкладывается на продакшен.",
        "omsk_fact": "Команды чемпионата «iTИгры» в Омске собирают релизные Docker-образы, чтобы жюри могло запустить проект одной командой.",
    },
    {
        "word": "БАЙТЫ",
        "hint": "Базовая единица измерения объёма цифровой информации (8 бит)",
        "explanation": "Любые данные в памяти компьютера — текст, изображения, сетевые пакеты — в конечном счёте представлены последовательностью байтов.",
        "omsk_fact": "Оптимизация трафика до килобайтов критична для веб-сервисов, которыми пользуются школьники из районов Омской области.",
    },
]

SITUATIONS_DATA: list[dict[str, Any]] = [
    {
        "title": "DDoS-атака на сайт омского вуза в день приёмной кампании",
        "context": "В последний день подачи документов на сайт приёмной комиссии омского вуза обрушился поток из 40 000 запросов в секунду. Страницы не открываются, абитуриенты не могут загрузить заявления.",
        "slots": [
            {"id": "role", "label": "Кто решает (Роль)"},
            {"id": "tool", "label": "Главный инструмент"},
            {"id": "action", "label": "Первое действие"},
            {"id": "result", "label": "Результат / Метрика"},
        ],
        "cards": [
            {"id": "c1", "text": "Специалист по ИБ / DevOps"},
            {"id": "c2", "text": "WAF + Nginx rate-limiting"},
            {"id": "c3", "text": "Включить фильтрацию трафика и ограничить частоту запросов с одного IP"},
            {"id": "c4", "text": "Восстановление доступности сайта (Uptime 99.9%) и отклик < 500 мс"},
            {"id": "d1", "text": "UI/UX-дизайнер"},
            {"id": "d2", "text": "Перекрасить кнопки формы подачи документов"},
            {"id": "d3", "text": "Удалить базу абитуриентов для снижения нагрузки"},
        ],
        "solution": {"role": "c1", "tool": "c2", "action": "c3", "result": "c4"},
        "explanation": "При DDoS-атаке ключевая задача инженера ИБ и DevOps — быстро отсечь паразитный трафик на периметре с помощью WAF и Nginx rate-limiting, сохранив доступность сервиса для реальных абитуриентов.",
    },
    {
        "title": "Падение продакшена перед защитой студенческого проекта",
        "context": "За 30 минут до защиты в ИТ Лаборатории «Проектим» сервер приложения перестал отвечать и возвращает ошибку 502 Bad Gateway. В команде паника.",
        "slots": [
            {"id": "role", "label": "Кто решает (Роль)"},
            {"id": "tool", "label": "Главный инструмент"},
            {"id": "action", "label": "Первое действие"},
            {"id": "result", "label": "Результат / Метрика"},
        ],
        "cards": [
            {"id": "c1", "text": "DevOps / Backend-разработчик"},
            {"id": "c2", "text": "docker compose logs и healthcheck"},
            {"id": "c3", "text": "Проверить логи упавшего контейнера и откатить последний ломающий коммит"},
            {"id": "c4", "text": "HTTP 200 на /api/health и стабильная работа на защите"},
            {"id": "d1", "text": "Копирайтер"},
            {"id": "d2", "text": "Переписать весь фронтенд на новый фреймворк"},
            {"id": "d3", "text": "Переустановить операционную систему на ноутбуке"},
        ],
        "solution": {"role": "c1", "tool": "c2", "action": "c3", "result": "c4"},
        "explanation": "При ошибке 502 нельзя гадать вслепую: сначала смотрят логи контейнера (`docker compose logs`), находят причину падения процесса и при необходимости делают быстрый откат.",
    },
    {
        "title": "Тормозит база 1С в омской торговой компании перед отчётностью",
        "context": "В конце квартала у 80 бухгалтеров и менеджеров омской дистрибьюторской компании отчёты в 1С формируются по 15 минут, а проведение накладных зависает на блокировках.",
        "slots": [
            {"id": "role", "label": "Кто решает (Роль)"},
            {"id": "tool", "label": "Главный инструмент"},
            {"id": "action", "label": "Первое действие"},
            {"id": "result", "label": "Результат / Метрика"},
        ],
        "cards": [
            {"id": "c1", "text": "Разработчик 1С / Администратор БД"},
            {"id": "c2", "text": "Технологический журнал 1С и EXPLAIN ANALYZE"},
            {"id": "c3", "text": "Найти самые тяжёлые запросы, добавить индексы и убрать лишние блокировки"},
            {"id": "c4", "text": "Время формирования отчёта снизилось с 15 минут до 12 секунд"},
            {"id": "d1", "text": "Геймдизайнер"},
            {"id": "d2", "text": "Запретить бухгалтерам открывать 1С до конца месяца"},
            {"id": "d3", "text": "Сменить обои рабочего стола на сервере"},
        ],
        "solution": {"role": "c1", "tool": "c2", "action": "c3", "result": "c4"},
        "explanation": "Узкие места в 1С и PostgreSQL ищут не наугад, а через технологический журнал и планы запросов (EXPLAIN ANALYZE), оптимизируя индексы и транзакции.",
    },
    {
        "title": "Запуск ML-модели распознавания документов в региональном сервисе",
        "context": "Команда омского стартапа обучила нейросеть для распознавания сканов справок, но на реальных фото со смартфонов модель часто путает поля и ошибается в датах.",
        "slots": [
            {"id": "role", "label": "Кто решает (Роль)"},
            {"id": "tool", "label": "Главный инструмент"},
            {"id": "action", "label": "Первое действие"},
            {"id": "result", "label": "Результат / Метрика"},
        ],
        "cards": [
            {"id": "c1", "text": "ML / AI-инженер"},
            {"id": "c2", "text": "PyTorch + валидационный датасет с аугментацией"},
            {"id": "c3", "text": "Проанализировать матрицу ошибок и дообучить модель на шумных фото со смартфонов"},
            {"id": "c4", "text": "Рост точности (F1-score) с 72% до 94% на реальных документах"},
            {"id": "d1", "text": "Системный администратор принтеров"},
            {"id": "d2", "text": "Попросить пользователей приносить только бумажные оригиналы"},
            {"id": "d3", "text": "Отключить проверку качества и принимать любые ответы модели"},
        ],
        "solution": {"role": "c1", "tool": "c2", "action": "c3", "result": "c4"},
        "explanation": "Разрыв между чистыми сканами и фото со смартфонов (domain shift) решается анализом ошибок, аугментацией данных и контролем качества по F1-score.",
    },
    {
        "title": "Критический баг в оплате за 2 часа до релиза",
        "context": "Перед выкладкой новой версии мобильного приложения обнаружено, что при двойном нажатии на кнопку «Оплатить» с карты пользователя может списаться двойная сумма.",
        "slots": [
            {"id": "role", "label": "Кто решает (Роль)"},
            {"id": "tool", "label": "Главный инструмент"},
            {"id": "action", "label": "Первое действие"},
            {"id": "result", "label": "Результат / Метрика"},
        ],
        "cards": [
            {"id": "c1", "text": "QA-инженер + Backend/Frontend разработчики"},
            {"id": "c2", "text": "Идемпотентность API + E2E-автотест (Playwright)"},
            {"id": "c3", "text": "Заблокировать релиз, добавить ключ идемпотентности и блокировку кнопки на UI"},
            {"id": "c4", "text": "0 двойных списаний, зелёный регрессионный прогон перед выкладкой"},
            {"id": "d1", "text": "SMM-менеджер"},
            {"id": "d2", "text": "Выпустить релиз как есть и написать в FAQ «нажимайте один раз»"},
            {"id": "d3", "text": "Скрыть кнопку оплаты для всех пользователей"},
        ],
        "solution": {"role": "c1", "tool": "c2", "action": "c3", "result": "c4"},
        "explanation": "Финансовый баг — это Blocker: QA останавливает релиз, Backend внедряет idempotency key (защиту от повторного списания), Frontend блокирует повторный клик, а автотест фиксирует исправление.",
    },
]


def seed_wordle(db: Session) -> dict[str, int]:
    """Идемпотентно наполняет таблицу wordle_puzzles (5 ИТ-слов)."""
    created = 0
    for item in WORDLE_DATA:
        existing = db.execute(select(WordlePuzzle).where(WordlePuzzle.word == item["word"])).scalar_one_or_none()
        if existing is None:
            db.add(WordlePuzzle(**item))
            created += 1
        else:
            existing.hint = item["hint"]
            existing.explanation = item["explanation"]
            existing.omsk_fact = item["omsk_fact"]
    db.commit()
    return {"wordle_created": created, "total_wordle": len(WORDLE_DATA)}


def seed_situations(db: Session) -> dict[str, int]:
    """Идемпотентно наполняет таблицу situation_cases (5 ИТ-ситуаций)."""
    created = 0
    for item in SITUATIONS_DATA:
        existing = db.execute(select(SituationCase).where(SituationCase.title == item["title"])).scalar_one_or_none()
        slots_str = json.dumps(item["slots"], ensure_ascii=False)
        cards_str = json.dumps(item["cards"], ensure_ascii=False)
        sol_str = json.dumps(item["solution"], ensure_ascii=False)
        if existing is None:
            db.add(
                SituationCase(
                    title=item["title"],
                    context=item["context"],
                    slots_json=slots_str,
                    cards_json=cards_str,
                    solution_json=sol_str,
                    explanation=item["explanation"],
                )
            )
            created += 1
        else:
            existing.context = item["context"]
            existing.slots_json = slots_str
            existing.cards_json = cards_str
            existing.solution_json = sol_str
            existing.explanation = item["explanation"]
    db.commit()
    return {"situations_created": created, "total_situations": len(SITUATIONS_DATA)}


OPPORTUNITIES_DATA: list[dict[str, Any]] = [
    {
        "title": "Практика в Студенческой ИТ-лаборатории «Проектим»",
        "company": "ИТ-лаборатория «Проектим»",
        "kind": "Практика",
        "direction": "Командная разработка",
        "work_format": "Омск • Очно / Гибрид",
        "stack": ["Python", "React", "Git", "Docker", "QA"],
        "description": "Практико-ориентированный образовательный проект: работа в студенческой команде над реальным ИТ-продуктом от ТЗ до релиза с наставником.",
        "min_rating": 1000,
    },
    {
        "title": "Стажировка: Frontend / Мобильная разработка",
        "company": "Effective",
        "kind": "Стажировка",
        "direction": "Frontend / Mobile",
        "work_format": "Омск • Гибрид",
        "stack": ["TypeScript", "React", "Flutter", "ОС Аврора"],
        "description": "Погружение в коммерческую разработку современных веб- и мобильных приложений (включая кроссплатформенные решения и адаптацию под ОС Аврора).",
        "min_rating": 1025,
    },
    {
        "title": "Junior-разработчик геопорталов (Geometa)",
        "company": "Gems development",
        "kind": "Вакансия",
        "direction": "Backend / Аналитика",
        "work_format": "Омск • Офис / Гибрид",
        "stack": ["PostgreSQL", "Python / C#", "GIS", "REST API"],
        "description": "Разработка публичных карт, геопорталов и картографических сервисов на базе собственной платформы Geometa.",
        "min_rating": 1050,
    },
    {
        "title": "Стажировка: UX/UI, Web-разработка и 1С-интеграции",
        "company": "Аддамант",
        "kind": "Стажировка",
        "direction": "Веб и 1С",
        "work_format": "Омск • Офис / Гибрид",
        "stack": ["UX/UI", "Web", "1С:Предприятие", "Интеграции"],
        "description": "Участие в проектах по созданию корпоративных веб-сервисов, проектированию интерфейсов и интеграции с платформой 1С.",
        "min_rating": 1025,
    },
    {
        "title": "Junior-инженер полного цикла / AI-решения",
        "company": "ИСС Арт / ASmart",
        "kind": "Вакансия",
        "direction": "Fullstack / AI",
        "work_format": "Омск • Гибрид / Удалённо",
        "stack": ["Python", "TypeScript", "ML / ИИ", "Сайты под ключ"],
        "description": "Разработка ПО полного цикла — от анализа требований и ТЗ до развёртывания, а также создание сайтов под ключ и ИТ-решений для роста бизнеса в эпоху ИИ.",
        "min_rating": 1075,
    },
]


def seed_opportunities(db: Session) -> dict[str, int]:
    """Идемпотентно наполняет таблицу opportunities (5 возможностей в Омске)."""
    created = 0
    for item in OPPORTUNITIES_DATA:
        existing = db.execute(select(Opportunity).where(Opportunity.title == item["title"])).scalar_one_or_none()
        stack_str = json.dumps(item["stack"], ensure_ascii=False)
        if existing is None:
            db.add(
                Opportunity(
                    title=item["title"],
                    company=item["company"],
                    kind=item["kind"],
                    direction=item["direction"],
                    work_format=item["work_format"],
                    stack_json=stack_str,
                    description=item["description"],
                    min_rating=item["min_rating"],
                )
            )
            created += 1
        else:
            existing.company = item["company"]
            existing.kind = item["kind"]
            existing.direction = item["direction"]
            existing.work_format = item["work_format"]
            existing.stack_json = stack_str
            existing.description = item["description"]
            existing.min_rating = item["min_rating"]
    db.commit()
    return {"opportunities_created": created, "total_opportunities": len(OPPORTUNITIES_DATA)}
