# Education

Requirement module 5 (Worldwecare New Requirement.pdf): the Education platform. It covers the global learning system, international teachers and subjects, teacher verification, free and paid classes, live classes, and parents and students.

It ships in parts:

| Part | What | Status |
|---|---|---|
| 1 | Subject categories, teacher profiles, courses with class sessions, review by the Education team, the catalogue, enrolment, a teacher's area and "My learning" | **Done** (this document) |
| 2 | Parents and children: parent-managed student profiles, enrolling children, communication limits | Next |
| 3 | Paid courses and donations to teachers (through the existing Stripe and payout system) | Later |
| 4 | The live classroom (two-way video): needs a LiveKit server, so it is **pending** | Waiting for a server |

## Decisions taken without Robert's answer

Robert has not answered questions 5.1 to 5.11 in `questionsForRobert.md`. We used our suggestions; change them here if he decides otherwise.

| Question | What we built |
|---|---|
| 5.1 Who can be a teacher | A member with an **approved teacher verification** (module 2: ID plus a qualification, 18 or over). Nobody else can create a course. If the verification is suspended, their courses leave the catalogue at once. |
| 5.2 Teaching children | Only teachers who said they will work with children (and so had to send a background check) can create courses for **teenagers, children or all ages**. |
| 5.3 Age groups | Part 2. Until then, children's courses can be published but nobody can enrol in them ("parent accounts are coming soon"). |
| 5.8 Course approval | **Every new course is reviewed** before it is published. Once published, the teacher can keep editing it and adding classes. Banned words are refused in every edit. |
| 5.10 Languages | Free text on each course ("English", "Mandarin"), so no list has to be agreed first. |
| 5.11 Subject categories | Robert's examples, seeded at launch: Homeschooling, Traditional Medicine, Arts and History, Agriculture and Farming, Literature, Mathematics and Engineering, Programming, Nutrition, Business, plus Other. The Education team can add, rename, reorder and retire them. |

Questions 5.4 (teacher–child messages), 5.5 (LiveKit), 5.6 (recording), 5.7 (class size) and 5.9 (certificates) belong to later parts.

On class size (5.7), each course has an optional limit (1–1000) set by the teacher.

## How a course works

**Who:**
- A verified teacher fills in their public profile:
  - headline, about, subjects, languages;
  - time zone, website.
- The profile is separate from the verification answers, which only admins see.

**Writing the course:**
- The teacher writes the course. It starts as a draft (`DRAFT`). The fields are:
  - title, summary, description, subject, teaching language;
  - level (beginner, intermediate, advanced, all levels);
  - audience (adults, teens 13–17, children under 13, all ages);
  - cover image, class size, time zone.
- The teacher adds **classes** (sessions). Each class has:
  - a title, an optional description;
  - a start time, a length (15 minutes to 8 hours).

**Review:**
- **Send for review** moves the course to `PENDING`, and the Education team is notified.
- An Education Admin either publishes it (`PUBLISHED`) or sends it back with a note (`REJECTED`). A rejected course can be edited and sent again.

**Students:**
- Members find the course in the catalogue (by subject, level, audience, language, search; newest, starting soon or most popular) and **enrol**.
- The teacher is notified; the student sees it in **My learning** with their next classes.

**Changes to classes:**
- When a class is added, moved or cancelled, enrolled students are notified (`COURSE_UPDATE`).
- The teacher can remove a student (with an optional reason). A removed student can't enrol again.

**Ending a course:**
- The teacher can **archive** a course: it leaves the catalogue, and enrolled students keep it.
- A draft that was never published can be deleted.
- An admin can **take a course down** (`REMOVED`, with a reason), and teacher and students are told. An admin can also restore it.

**Times:**
- Every time is stored in UTC. The apps show times in the viewer's own time zone and mention the teacher's.
- A class is shown as completed once its end has passed.

Nothing is paid yet, and there is no classroom link yet. Classes show "The classroom link will appear here".

## API

Types are in `docs/api-types.ts` under the namespace `Education`.

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/api/user/education` | Anyone | Home: categories, newest courses, classes starting soon, teacher count, what the viewer is |
| GET | `/api/user/education/courses` | Anyone | Catalogue: `category` (slug), `language`, `level`, `audience`, `teacherId`, `q`, `sort` new/soon/popular, `cursor` |
| POST | `/api/user/education/courses` | Verified teachers | Create a draft |
| GET | `/api/user/education/courses/[id]` | Anyone (drafts: the teacher) | Detail by id or slug, with classes and `me` |
| PATCH / DELETE | `/api/user/education/courses/[id]` | The teacher | Edit / delete a never-published course |
| POST | `/api/user/education/courses/[id]/submit` | The teacher | Send for review |
| POST | `/api/user/education/courses/[id]/archive` | The teacher | `{archived}` |
| POST | `/api/user/education/courses/[id]/sessions` | The teacher | Add a class |
| PATCH / POST | `/api/user/education/courses/[id]/sessions/[sessionId]` | The teacher | Edit / `{action:"cancel", reason?}` |
| POST / DELETE | `/api/user/education/courses/[id]/enroll` | Members | Enrol / leave |
| GET | `/api/user/education/courses/[id]/roster` | The teacher | Students |
| POST | `/api/user/education/courses/[id]/roster/[enrollmentId]` | The teacher | Remove a student |
| GET | `/api/user/education/teaching` | Members | My courses as a teacher |
| GET | `/api/user/education/learning` | Members | My courses and upcoming classes |
| GET | `/api/user/education/teachers`, `/teachers/[userId]` | Anyone | Teachers directory and profile |
| GET / PUT | `/api/user/education/teacher-profile` | Members / verified teachers | My teacher profile |
| GET | `/api/public/course-categories` | Anyone | Active subjects |
| GET | `/api/admin/education/courses` | `education.manage` | Review queue by status, search, counts |
| GET | `/api/admin/education/courses/[id]` | `education.manage` | Course, teacher's verification, classes, enrolments, history, actions |
| POST | `/api/admin/education/courses/[id]/decision` | `education.manage` | approve / reject (reason) / remove (reason) / restore |
| GET / POST | `/api/admin/course-categories` | `education.manage` | Subjects |
| PATCH / DELETE | `/api/admin/course-categories/[id]` | `education.manage` | Edit / delete an unused subject |

## Screens

| Where | Website | App |
|---|---|---|
| Home | `/education` | Menu → Education |
| Catalogue and course | `/education/courses`, `/education/courses/[slug]` | the same screens |
| Teachers | `/education/teachers`, `/education/teachers/[userId]` | the same screens |
| My learning | `/education/learning` | the same screen |
| Teaching | `/education/teach`, `/teach/profile`, `/teach/new`, `/teach/[id]` | the same screens |
| Admin | `/admin/education` (review queue), `/admin/education/courses/[id]`, `/admin/education/categories` | Admin → Education, and Categories → Courses |

## Account deletion and data export

**When a student deletes their account:**
- their enrolments go;
- the class counts are recounted.

**When a teacher deletes their account:**
- their courses and classes go with it;
- their students are told the course has ended.

**Data export:** the data export has an `education` section with the teacher profile, courses taught (with their classes) and enrolments.

## Tests

`scratchpad/m5/edu_tests.py`: 69 checks against the local server, all passing.

**Teacher access:**
- Only verified teachers can create a course or save a profile.
- A bad time zone is refused.
- Children's courses need a teacher verified for children.
- Validation is enforced: short summary, remote cover image.

**The course lifecycle:**
- Draft courses are hidden from the public.
- Classes in the past or too short are refused.
- Only the teacher can add classes.
- Review works end to end:
  - the Education Admin is notified;
  - a Rescue Admin gets 403;
  - reject needs a reason, and the teacher sees the note and resubmits;
  - publish is recorded in the history.

**The catalogue:**
- filtering by category, with search;
- "starting soon";
- an unknown category.

**Enrolment:**
- the teacher can't enrol in their own course;
- the class-size limit, including raising it and not lowering it below the enrolled count;
- the teacher is notified;
- My learning;
- the roster is for the teacher only;
- moving and cancelling a class notifies students;
- removing a student, who then can't enrol again;
- leaving a course.

**Profiles and home:** the teacher's public profile and directory search, and the home endpoint.

**Ending courses:**
- an archived course is hidden;
- a suspended teacher's course disappears and they can't create one;
- an admin can take a course down and restore it, and the teacher can't edit while it is down;
- published courses can't be deleted, drafts can.

**Subject categories:** create, retire, delete when unused, refused when used.

**Data:** dashboard count, data export, and account deletion for a student and for a teacher.

## Not done yet

- **Parents and children (part 2).**
- **Paid courses and donations to teachers (part 3).** No payment keys are entered, and the commission is Robert's call (questions 1.1–1.7).
- **The live classroom (part 4).** It needs a LiveKit server (question 5.5), so it is marked pending. Until then a teacher can use the existing one-way live streaming.
- **Not started:** course materials, assignments, quizzes and certificates (5.9).
