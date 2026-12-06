// Значения категорий хранятся как в датасете (по-английски, их знает модель),
// а показываются по-русски.
export const EMPLOYMENT = {
  'Full-time': 'Полный день',
  'Part-time': 'Частичная занятость',
  Contract: 'Контракт',
  Temporary: 'Временная работа',
  Other: 'Другое',
}

export const EXPERIENCE = {
  Internship: 'Стажировка',
  'Entry level': 'Без опыта',
  Associate: 'Младший специалист',
  'Mid-Senior level': 'Специалист',
  Director: 'Директор',
  Executive: 'Топ-менеджмент',
  'Not Applicable': 'Опыт не важен',
}

export const EDUCATION = {
  'High School or equivalent': 'Среднее',
  'Associate Degree': 'Колледж',
  "Bachelor's Degree": 'Бакалавр',
  "Master's Degree": 'Магистр',
  Doctorate: 'Доктор наук',
  Certification: 'Сертификат',
  Professional: 'Профессиональное',
  Vocational: 'Среднее специальное',
  'Some College Coursework Completed': 'Неоконченное высшее',
  Unspecified: 'Не важно',
}

export const ROLE_NAMES = { moderator: 'Модератор', employer: 'Работодатель', seeker: 'Соискатель' }

export const label = (dict, value) => dict[value] || value || ''
