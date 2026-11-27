-- MEMORYA CEFR Level Metadata Seed
INSERT INTO public.cefr_levels (
  code,
  sort_order,
  name_en,
  name_uz,
  name_ru,
  description_en,
  description_uz,
  description_ru,
  target_vocabulary_size
) VALUES
  (
    'A1',
    1,
    'Beginner',
    'Boshlang''ich',
    'Начальный',
    'Everyday expressions and basic concrete vocabulary for immediate needs.',
    'Kundalik iboralar va eng zarur asosiy so''zlar.',
    'Повседневные выражения и базовая лексика для простых ситуаций.',
    500
  ),
  (
    'A2',
    2,
    'Elementary',
    'Elementar',
    'Элементарный',
    'Frequently used phrases for personal details, routines, shopping, and local geography.',
    'Kundalik hayot, ish, xarid va oddiy suhbatlar uchun zarur so''zlar.',
    'Часто используемые фразы для быта, работы, покупок и простого общения.',
    1000
  ),
  (
    'B1',
    3,
    'Intermediate',
    'O''rta',
    'Средний',
    'Clear standard language on work, study, travel, and personal experiences.',
    'O''qish, ish, sayohat va fikr bildirish uchun asosiy o''rta daraja.',
    'Уверенное владение лексикой для учебы, работы, путешествий и описания событий.',
    2000
  ),
  (
    'B2',
    4,
    'Upper-Intermediate',
    'O''rtadan yuqori',
    'Выше среднего',
    'Abstract topics, technical discussions, nuanced arguments, and fluent interaction.',
    'Murakkab mavzular, bahs-munozaralar va professional muloqot so''zlari.',
    'Абстрактные темы, аргументация, профессиональные дискуссии и беглая речь.',
    4000
  ),
  (
    'C1',
    5,
    'Advanced',
    'Yuqori',
    'Продвинутый',
    'Complex academic, professional, and idiomatic vocabulary with subtle distinctions.',
    'Akademik, ilmiy va nozik ma''no farqlariga ega ilg''or lug''at.',
    'Сложная академическая, деловая и идиоматическая лексика с точными оттенками.',
    8000
  ),
  (
    'C2',
    6,
    'Proficiency',
    'Mukammal',
    'Владение в совершенстве',
    'Near-native precision, literary register, rare collocations, and nuanced shades of meaning.',
    'Ona tili darajasidagi aniqlik, adabiy uslub va murakkab iboralar.',
    'Точность уровня носителя, литературный регистр и тонкие смысловые нюансы.',
    12000
  )
ON CONFLICT (code) DO UPDATE SET
  sort_order = EXCLUDED.sort_order,
  name_en = EXCLUDED.name_en,
  name_uz = EXCLUDED.name_uz,
  name_ru = EXCLUDED.name_ru,
  description_en = EXCLUDED.description_en,
  description_uz = EXCLUDED.description_uz,
  description_ru = EXCLUDED.description_ru,
  target_vocabulary_size = EXCLUDED.target_vocabulary_size;
