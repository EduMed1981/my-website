import { sqliteTable, text, integer, uniqueIndex, index } from "drizzle-orm/sqlite-core";

/** Инвайт-коды: единственный способ входа. */
export const accessCodes = sqliteTable(
  "access_codes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    code: text("code").notNull(),
    label: text("label"),
    role: text("role").notNull().default("student"), // student | admin
    maxUses: integer("max_uses").notNull().default(1),
    uses: integer("uses").notNull().default(0),
    revoked: integer("revoked", { mode: "boolean" }).notNull().default(false),
    expiresAt: integer("expires_at", { mode: "timestamp" }),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("access_codes_code_idx").on(t.code)],
);

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  role: text("role").notNull().default("student"),
  accessCodeId: integer("access_code_id").references(() => accessCodes.id),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
  lastSeenAt: integer("last_seen_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/**
 * Устройства студента: одно на платформу (браузер + приложение).
 * Вход с третьего устройства запрещён, пока преподаватель не освободит привязку.
 */
export const userDevices = sqliteTable(
  "user_devices",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** web | mobile */
    platform: text("platform").notNull().default("web"),
    deviceId: text("device_id").notNull(),
    /** Читаемая метка устройства для админки: браузер и ОС либо модель телефона. */
    deviceLabel: text("device_label"),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
    lastSeenAt: integer("last_seen_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("user_devices_user_platform_idx").on(t.userId, t.platform)],
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    token: text("token").notNull(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Платформа сессии: вход в приложении не выкидывает браузер и наоборот. */
    platform: text("platform").notNull().default("web"),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("sessions_token_idx").on(t.token)],
);

export const courses = sqliteTable("courses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  subject: text("subject"),
  description: text("description"),
  position: integer("position").notNull().default(0),
  published: integer("published", { mode: "boolean" }).notNull().default(true),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const modules = sqliteTable(
  "modules",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    courseId: integer("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    position: integer("position").notNull().default(0),
  },
  (t) => [index("modules_course_idx").on(t.courseId)],
);

export const lessons = sqliteTable(
  "lessons",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    moduleId: integer("module_id")
      .notNull()
      .references(() => modules.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    youtubeId: text("youtube_id").notNull().default(""),
    durationMin: integer("duration_min").notNull().default(0),
    position: integer("position").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [index("lessons_module_idx").on(t.moduleId)],
);

export const lessonProgress = sqliteTable(
  "lesson_progress",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lessonId: integer("lesson_id")
      .notNull()
      .references(() => lessons.id, { onDelete: "cascade" }),
    completedAt: integer("completed_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("lesson_progress_user_lesson_idx").on(t.userId, t.lessonId)],
);

/** Журнал просмотров: одна запись на каждое открытие урока студентом. */
export const lessonViews = sqliteTable(
  "lesson_views",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    lessonId: integer("lesson_id")
      .notNull()
      .references(() => lessons.id, { onDelete: "cascade" }),
    /** Платформа, с которой открыли урок: web | mobile. */
    platform: text("platform").notNull().default("web"),
    viewedAt: integer("viewed_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [index("lesson_views_user_idx").on(t.userId), index("lesson_views_lesson_idx").on(t.lessonId)],
);

/* ───────────────────────── Prüfungsmodus ───────────────────────── */

/** Stapel von Prüfungscodes: je Erzeugung ein Stapel. */
export const examBatches = sqliteTable("exam_batches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  label: text("label"),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/**
 * Prüfungscode = ein Teilnehmer, ein Gerät, eine Simulation.
 * Zeitfelder in Millisekunden; die Laufzeit zählt nur, solange die Prüfung nicht unterbrochen ist.
 */
export const examCodes = sqliteTable(
  "exam_codes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    batchId: integer("batch_id")
      .notNull()
      .references(() => examBatches.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    /** unused | active | finished */
    status: text("status").notNull().default("unused"),
    deviceId: text("device_id"),
    deviceLabel: text("device_label"),
    /** Nur für die Anrede, hat keinen Einfluss auf den Zugang. */
    participantName: text("participant_name"),
    /** JSON-Array der Fragen-IDs in der Reihenfolge der Simulation. */
    questionIds: text("question_ids"),
    startedAt: integer("started_at"),
    elapsedMs: integer("elapsed_ms").notNull().default(0),
    /** Zeitpunkt, seit dem die Uhr läuft. NULL = unterbrochen. */
    resumedAt: integer("resumed_at"),
    finishedAt: integer("finished_at"),
    score: integer("score"),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [
    uniqueIndex("exam_codes_code_idx").on(t.code),
    index("exam_codes_batch_idx").on(t.batchId),
  ],
);

export const examSessions = sqliteTable(
  "exam_sessions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    token: text("token").notNull(),
    codeId: integer("code_id")
      .notNull()
      .references(() => examCodes.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [uniqueIndex("exam_sessions_token_idx").on(t.token)],
);

/** Fragenbank. options: [{letter,text}], correct: ["A","C"]. */
export const examQuestions = sqliteTable(
  "exam_questions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    stem: text("stem").notNull(),
    options: text("options").notNull(),
    correct: text("correct").notNull(),
    explanation: text("explanation").notNull().default(""),
    position: integer("position").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (t) => [index("exam_questions_position_idx").on(t.position)],
);

/** Bilder zu Fragen (aus dem PDF). data: Base64 ohne Präfix, mime: image/jpeg. */
export const examQuestionImages = sqliteTable(
  "exam_question_images",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    questionId: integer("question_id")
      .notNull()
      .references(() => examQuestions.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    mime: text("mime").notNull().default("image/jpeg"),
    data: text("data").notNull(),
  },
  (t) => [index("exam_question_images_question_idx").on(t.questionId)],
);

/** Antwort je Position in der Simulation. status: answered | dontKnow | postponed. */
export const examAnswers = sqliteTable(
  "exam_answers",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    codeId: integer("code_id")
      .notNull()
      .references(() => examCodes.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    status: text("status").notNull(),
    chosen: text("chosen").notNull().default("[]"),
    answeredAt: integer("answered_at").notNull(),
  },
  (t) => [uniqueIndex("exam_answers_code_pos_idx").on(t.codeId, t.position)],
);
