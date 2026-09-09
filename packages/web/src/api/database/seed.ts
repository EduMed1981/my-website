/**
 * Демо-данные EduMed: коды доступа, курсы, модули и уроки-заглушки.
 * Запуск: cd packages/web && bun --env-file=../../.env src/api/database/seed.ts
 */
import { db } from "./index";
import * as schema from "./schema";

async function main() {
  const existing = await db.select({ id: schema.courses.id }).from(schema.courses).limit(1);
  if (existing.length > 0) {
    console.log("База уже заполнена — пропускаю seed.");
    return;
  }

  await db
    .insert(schema.accessCodes)
    .values([
      { code: "MED-ADMIN", label: "Администратор", role: "admin", maxUses: 100 },
      { code: "MED-2026", label: "Поток 2026, общий", role: "student", maxUses: 100 },
      { code: "MED-DEMO", label: "Демо-доступ", role: "student", maxUses: 100 },
    ])
    .onConflictDoNothing();

  const plan = [
    {
      title: "Анатомия человека",
      subject: "Анатомия",
      description:
        "Базовый курс: системы органов, топография, клинические ориентиры. Основа для физиологии и хирургии.",
      modules: [
        {
          title: "Модуль 1. Введение и терминология",
          lessons: [
            {
              title: "Анатомическая терминология и плоскости тела",
              description:
                "Латинские термины, оси и плоскости, положения и направления. Как читать анатомический атлас.",
              youtubeId: "ih8JlJxdPZg",
              durationMin: 14,
            },
            {
              title: "Костная система: обзор скелета",
              description: "Осевой и добавочный скелет, типы костей, суставы и их классификация.",
              youtubeId: "12Yl_Y2K-dI",
              durationMin: 18,
            },
          ],
        },
        {
          title: "Модуль 2. Сердечно-сосудистая система",
          lessons: [
            {
              title: "Строение сердца и камеры",
              description: "Предсердия, желудочки, клапанный аппарат, перикард. Проводящая система.",
              youtubeId: "iy8LBfYmH8g",
              durationMin: 21,
            },
            {
              title: "Большой и малый круги кровообращения",
              description: "Путь крови, магистральные сосуды, клинические точки пальпации пульса.",
              youtubeId: "",
              durationMin: 16,
            },
          ],
        },
      ],
    },
    {
      title: "Фармакология",
      subject: "Фармакология",
      description:
        "Фармакокинетика и фармакодинамика, основные группы препаратов, дозирование и взаимодействия.",
      modules: [
        {
          title: "Модуль 1. Общая фармакология",
          lessons: [
            {
              title: "Фармакокинетика: ADME",
              description: "Всасывание, распределение, метаболизм, выведение. Период полувыведения.",
              youtubeId: "ih8JlJxdPZg",
              durationMin: 23,
            },
            {
              title: "Фармакодинамика: рецепторы и дозозависимость",
              description: "Агонисты и антагонисты, кривая доза-эффект, терапевтический индекс.",
              youtubeId: "",
              durationMin: 19,
            },
          ],
        },
        {
          title: "Модуль 2. Антибактериальная терапия",
          lessons: [
            {
              title: "Бета-лактамы: пенициллины и цефалоспорины",
              description: "Механизм действия, спектр, резистентность, побочные эффекты.",
              youtubeId: "12Yl_Y2K-dI",
              durationMin: 26,
            },
            {
              title: "Принципы рациональной антибиотикотерапии",
              description: "Эмпирический и этиотропный подход, деэскалация, длительность курса.",
              youtubeId: "",
              durationMin: 17,
            },
          ],
        },
      ],
    },
    {
      title: "Патофизиология",
      subject: "Патофизиология",
      description: "Типовые патологические процессы: воспаление, гипоксия, нарушения гемостаза.",
      modules: [
        {
          title: "Модуль 1. Типовые патологические процессы",
          lessons: [
            {
              title: "Воспаление: стадии и медиаторы",
              description: "Альтерация, экссудация, пролиферация. Клеточные и плазменные медиаторы.",
              youtubeId: "iy8LBfYmH8g",
              durationMin: 24,
            },
            {
              title: "Гипоксия: виды и компенсаторные механизмы",
              description: "Дыхательная, циркуляторная, гемическая, тканевая гипоксия.",
              youtubeId: "",
              durationMin: 20,
            },
          ],
        },
      ],
    },
  ];

  let coursePos = 1;
  for (const c of plan) {
    const [course] = await db
      .insert(schema.courses)
      .values({
        title: c.title,
        subject: c.subject,
        description: c.description,
        position: coursePos++,
      })
      .returning();

    let modulePos = 1;
    for (const m of c.modules) {
      const [mod] = await db
        .insert(schema.modules)
        .values({ courseId: course.id, title: m.title, position: modulePos++ })
        .returning();

      let lessonPos = 1;
      for (const l of m.lessons) {
        await db.insert(schema.lessons).values({
          moduleId: mod.id,
          title: l.title,
          description: l.description,
          youtubeId: l.youtubeId,
          durationMin: l.durationMin,
          position: lessonPos++,
        });
      }
    }
  }

  console.log("Готово: курсы, модули, уроки и коды доступа созданы.");
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
