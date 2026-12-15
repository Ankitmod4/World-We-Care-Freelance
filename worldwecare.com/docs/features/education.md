# Education

Requirement module 4, with section 5 on free and paid classes (Worldwecare New Requirement.pdf): the Education platform. It covers the global learning system, international teachers and subjects, teacher verification, free and paid classes, live classes, and parents and students.

It ships in parts:

| Part | What | Status |
|---|---|---|
| 1 | Subject categories, teacher profiles, courses with class sessions, review by the Education team, the catalogue, enrolment, a teacher's area and "My learning" | **Done** |
| 2 | Parents and children: parent-managed student profiles, enrolling children, communication limits | **Done** |
| 3 | Paid courses and donations to teachers (through the existing Stripe and payout system) | **Done** (no payment keys entered) |
| 4 | Joining classes: a broadcast or meeting link per class, a join window, attendance | **Done** |
| 5 | The two-way live classroom (LiveKit): needs a server | **Pending**, waiting for a server |
| 6 | Learning material: files and links for a course or a class | **Done** |
| 7 | Reviews and ratings; teacher qualifications and experience; directory filters (subject, country, language, works with children); learning outcomes, course length, one-to-one courses | **Done** |
| 8 | Assignments and quizzes: handing in work (text or a file), automatic quiz marking, the teacher's marks and feedback | **Done** |
| 9 | The class page: classroom chat, questions and answers, teacher controls, recorded classes with consent, recordings | **Done** (video and audio both ways wait for part 5) |
| 10 | Progress and completion, learning and payment history, children's learning plans and reports, the teacher's course performance and earnings | **Done** |

## Decisions taken without Robert's answer

Robert has not answered questions 5.1 to 5.11 in `questionsForRobert.md`. We used our suggestions; change them here if he decides otherwise.

| Question | What we built |
|---|---|
| 5.1 Who can be a teacher | A member with an **approved teacher verification** (module 2: ID plus a qualification, 18 or over). Nobody else can create a course. If the verification is suspended, their courses leave the catalogue at once. |
| 5.2 Teaching children | Only teachers who said they will work with children (and so had to send a background check) can create courses for **teenagers, children or all ages**. |
| 5.3 Age groups | Our terms already require account holders to be **18 or over**, so every learner under 18 learns **through a parent's account**. A parent adds a profile for each child (first name and birth year only, ages 3–17, up to 10) and enrols them, ticking a consent box each time. Teens' courses take children aged 13–17, children's courses under 13, "all ages" anyone. Allowing 16- and 17-year-olds their own accounts is a change to the terms, so it is left to Robert and his lawyer. |
| 5.4 Teachers and children | Children have no account, so a teacher **cannot message a child**: the roster shows the child's first name and age with their parent, and "Message parent" is the only contact. The class chat comes with the live classroom (part 4). |
| 5.8 Course approval | **Every new course is reviewed** before it is published. Once published, the teacher can keep editing it and adding classes. Banned words are refused in every edit. |
| 5.10 Languages | Free text on each course ("English", "Mandarin"), so no list has to be agreed first. |
| 5.11 Subject categories | Robert's examples, seeded at launch: Homeschooling, Traditional Medicine, Arts and History, Agriculture and Farming, Literature, Mathematics and Engineering, Programming, Nutrition, Business, plus Other. The Education team can add, rename, reorder and retire them. |

| 5.6 Recording | A teacher marks a class **recorded** before it starts. Learners (a parent for a child) must agree to the recording to join it, and the agreement is kept with their attendance. The recording itself is added afterwards as a link or a file (part 9). |

Question 5.5 (LiveKit) is pending until there is a server. 5.9 (certificates of completion) is not started: the requirement doesn't list it, and "course completion status" is shown instead (part 10).

### Money (part 3), questions 1.1–1.7

| Question | What we built |
|---|---|
| 1.1 Commission on paid courses | **No new commission.** A course fee is credited to the teacher like a donation. The platform takes its cut when the teacher withdraws, at the existing payout fee (Admin → Payments, "payout fee"). Changing it is a settings change, not code. |
| 1.2 Commission on donations | Unchanged. Donations to teachers work like every other donation on the site. |
| 1.3 Payment provider | The existing Stripe integration. **No keys were entered**; Robert's team adds them under Admin → Payments. |
| 1.4 Currencies | **One currency for the whole site:** the one in the payment settings. Teachers set prices in it. |
| 1.5 Refunds | **Option C: the Finance Admin decides**, with the existing refund button on Admin → Donations. Refunding a course fee ends the place it paid for. Leaving a paid course does not refund it, and the course page warns about this first. |
| 1.6 Teacher payouts | The existing payout system: the hold period, the minimum and the payout methods are all in Admin → Payments. |
| 1.7 Buying in the app | **Option A: on the website only.** The app shows the price and opens the course page in the browser. Donations to teachers work in both. |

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

## Parents and children (part 2)

A child has a `StudentProfile`: only their first name and birth year. It belongs to the parent's account and has no login.

**Enrolling:**
- On a course, "Who is this for?" lists the member and each of their children (`me.learners`), with an enrol button or the reason they can't join (wrong age group, full, removed by the teacher).
- Enrolling a child needs the parent's consent tick; `parentConsentAt` is recorded.
- Each enrolment has a `learnerKey` (the child's id, or "self" for the parent), so the parent and each child can be in the same course once each.

**What the teacher sees:** the child's first name, their age this year and the parent, on the roster. Notifications about the child go to the parent.

**Managing children:** `/education/family` (in the app: Education → Family) lists, adds, edits and removes children. Removing a child ends their enrolments.

**Admin:** the admin course page shows how many enrolled students are children.

## Paid courses and donations (part 3)

Course fields:
- `priceCents` (0 = free) must be within the platform's donation limits.
- `acceptsDonations` (default on) turns donations to the teacher on or off.

**Buying a place (website only):**
- "Buy a place" calls `POST /api/user/education/courses/[id]/checkout` with the learner ("self" or a child, with the parent's consent).
- The same checks as a free enrolment run first: age group, course full, already enrolled, the teacher's own course.
- A `Donation` row is created:
  - `purpose: COURSE_FEE`;
  - the course and the learner;
  - the amount is the course's price, never a number from the browser.
- The buyer is sent to Stripe Checkout.

**After payment:**
- When Stripe confirms payment, the webhook credits the teacher exactly like a donation (same hold period, same payout).
- `fulfillCoursePurchase` then enrols the learner:
  - even if the course filled up meanwhile, because someone who paid gets their place;
  - only once, even when Stripe repeats the event.
- The buyer and the teacher are both notified.

**Refunds:** a refund (from Admin → Donations, or from Stripe) cancels the enrolment that fee paid for. A free enrolment on a paid course is refused.

**Donations to the teacher:**
- They go through the existing donation checkout with `courseId`.
- They credit the teacher, with the course title as the cause.
- They're allowed when the course accepts them.

**Statements:** the existing "given" and "received" pages list course fees as "Course: …", with `purpose` on each row.

## Joining classes (part 4)

The two-way classroom Robert described (video and audio both ways, screen sharing, questions) needs a LiveKit server. We suggested LiveKit in question 5.5. Until a server exists, it stays **pending**.

Meanwhile, each class can have:
- **one of the teacher's own broadcasts.** A new **Classes** live category only verified teachers can broadcast in (`VERIFIED_TEACHER`). It has a safety notice about children. Students watch and use the live chat, which posts from their parent's account when a child is attending;
- **and/or an https meeting link** (Zoom, Google Meet, Jitsi…), for two-way lessons now.

Only the teacher and enrolled learners see where a class happens (`classroom` on each class); everyone else gets null.

**A broadcast linked to a class is unlisted.** Linking one of the teacher's broadcasts to a class switches it from public to unlisted, so the lesson never appears in the public live list. Only the teacher and enrolled learners are given its address (requirement 4.4: "restricted access for enrolled students").

**A class broadcast is only for the course's teacher and enrolled learners**, even for someone who has its link (`classStreamRefusal` in `src/lib/course-access.ts`):
- The watch API and its chat refuse anyone else with 403 `CLASS_ONLY`, and so does the recording. The refusal carries `course: {courseSlug, courseTitle}`.
- The website and app watch pages show "This is a class" with a button to the course.
- The video address is signed (`?wwc=…`, valid for the broadcast's time limit plus an hour), and the media server's auth hook refuses a class read without a valid signature. A copied address stops working.
- On the broadcast page the teacher sees "A class of <course> — only the course's enrolled students can watch".

**Screen sharing and slides (requirement 4.4, presentation support).** On the website's broadcast page the teacher can:
- share a screen, window or tab, with a tab's sound mixed with the microphone. PDF or PowerPoint slides are presented this way from their own app;
- present slides saved as images, shown with the camera in a corner. The teacher turns pages with the arrows or the arrow keys.
The picture switches on the same connection, so the broadcast doesn't stop. Phones can't share a screen. Broadcasting from the app sends the camera only.

The Classes category's safety notice is shown to viewers as well as the teacher, so it's written for both: "Classes are for learning. Keep to the lesson and never ask for or share personal details. Outside the class, teachers talk to parents, not children."

**The teacher's own button** opens their broadcast controls (the studio) while the broadcast hasn't ended, not the audience's view. It's named for what it does: **Start class** (broadcast not live yet), **Open studio** (live) or **Open meeting** (a meeting link), never "Join class". With only an ended broadcast there's nothing to open, so it isn't shown. In the app's course management each class has one bar of equal cells: Start class · Attendance · Class page (`ClassActionBar`, `useTeacherStart` in `Mobile/src/features/education/components/Classroom.tsx`).

**A teacher is a member first.** Every teacher keeps their ordinary member profile (posts, rooms, Inspired and Inspirers). Teaching adds a **Teacher** section to that profile, on the website (`src/components/site/profile-teacher.tsx`, on `/u/[id]` and `/profile`) and in the app (`TeacherOnProfile` on `/u/[id]`). It shows their headline, subjects, courses, students and rating, and links to their teacher page; on their own profile it also links to My teaching. The section only appears for a verified teacher (the teacher endpoint answers 404 otherwise). The teacher page links back to the profile, and the teaching page has "View my teacher page" and "View my profile".

**Joining:**
- "Join class" works from 15 minutes before the start until 15 minutes after the end.
- The learner is checked: enrolled, and the right child.
- The join is recorded once as **attendance**.
- The learner is sent to the broadcast if it's live, otherwise to the meeting link.

**Attendance:** the teacher sees who attended each class, with children shown by first name, age and parent.

When the LiveKit server exists, the same join button will open the built-in classroom instead. Nothing else has to change.

## Learning material (part 6)

The requirement says a student's dashboard shows "available learning material". The teacher adds it to a course, and can tie a piece to one class.

**What can be added:**
- a **file**: PDF, photo (JPEG, PNG, WebP), Word, PowerPoint or Excel, up to **20 MB**. The type is checked from the file's contents, not its name. Bigger files, such as videos, are shared as a link;
- a **link** (https), for example a video or a shared folder.

Each piece has a title (from the file name if left empty), an optional note and an optional class. A course can have up to **50** pieces.

**Who sees it:** the teacher, every account with an active place on the course (a student, or the parent of an enrolled child) while it is published or archived, and the Education team. Nobody else, not even signed-in members, can list it or open a file. A student who leaves loses access.

**Files are private.** Paid-course material mustn't be reachable by anyone who has the address, so files are stored the same way as verification documents: encrypted, outside the public folder, using `DOCUMENTS_SECRET`. They open through a link that works for five minutes. PDFs and photos open in the browser; Office files download.

**Notifications:** enrolled learners are told when new material is added to a published course.

**Education team:** the course page in the admin lists the material. An admin can open any file, and can remove a piece with a reason. The teacher is told why, and it's recorded in the course history (`COURSE_MATERIAL_REMOVED`).

**My learning** shows how much material each course has and the ten newest pieces.

## Reviews, ratings and finding teachers (part 7)

**Who can review a course:** anyone who had a place on it (themself or a child), once at least one of its classes has started, even after leaving. Not the teacher, and not someone the teacher removed and who never had another place. One review per account; writing again edits it, and it can be deleted.

**A review** is 1 to 5 stars and optional words (up to 2000 characters, banned words refused). The teacher can reply once, publicly, and is told about each new review. The reviewer is told about the reply.

**Where ratings show:** the average (to one decimal) and the count on course cards, the course page (with a 5-to-1 breakdown) and the teacher's profile and directory card (across all their courses). The catalogue can be sorted by **Top rated**.

**The Education team** sees every review on the admin course page and can hide one with a reason (3+ characters). A hidden review isn't shown or counted, the reviewer is told why, and it's in the admin history (`COURSE_REVIEW_HIDDEN`, `COURSE_REVIEW_RESTORED`). If the author edits a hidden review, the admin page flags it for another look.

**Teacher profiles** now have **qualifications** (one per line) and **years of teaching**. These are what the teacher says; the documents behind them were checked in their verification.

**Teachers directory filters:** subject, **country** (only countries that have teachers are offered), **language** (the profile's languages or a published course's language) and **works with children**.

**Courses** now have:
- **learning outcomes**, one per line ("By the end you'll be able to…");
- the **course length**, worked out from its classes: how many, the total hours, and the first and last dates;
- **one-to-one** courses: a class size of 1. The catalogue filters one-to-one or group courses, and free courses only.

## Assignments and quizzes (part 8)

The teacher sets work for a course, optionally tied to a class, with an optional due date. Enrolled learners (or their parents) are told.

**Written work (ASSIGNMENT):** instructions, optional points (up to 1000; empty means feedback only), and whether a file can be attached. A learner writes an answer and/or attaches a file (the same file types as learning material, up to 20 MB, stored encrypted the same way). They can hand it in again until the teacher marks it. Work handed in after the due date is marked **late**.

**Quizzes (QUIZ):** up to 50 multiple-choice questions, 2 to 6 options each. A quiz is answered once and marked at once. The right answers are shown only after answering. Once anyone has answered, the questions can't change, because that would change marks already given.

**For a family:** each learner on the account (the parent and each enrolled child) hands in their own work. The parent does it for the child.

**The teacher** sees every enrolled learner with their work, opens files through a five-minute link, and gives a mark and/or feedback. Marked work can't change. The learner (or parent) is told. The teacher is told when work is handed in.

## The class page (part 9)

Each class has its own page for the teacher and enrolled learners: the time, where to join, its recordings, and a chat.

**Chat and questions:**
- Learners can write from 15 minutes before the class to 15 minutes after it (the same window as joining). The teacher can write any time.
- A learner can send a message as a **question**. The teacher marks questions answered.
- A parent writes for a child, shown as "Mia (Sam's child)". Children have no account, so they never write themselves.
- **Teacher controls:** close or reopen the chat, hide or show a message. Learners don't see hidden messages.
- Banned words are refused. The apps check for new messages every few seconds while the page is open.

**Recorded classes:** the teacher ticks "Record this class" before it starts (it can't change once the class has started), and learners are told. Joining a recorded class asks the learner, or the parent for a child, to agree to the recording. The answer is kept with the attendance, and the teacher sees who agreed.

**Recordings of a broadcast lesson:** if the teacher turns recording on during the class's broadcast, the class page lists the recording once the broadcast ends. Each recorded part has a signed link that works for 6 hours, checked by the media server's auth hook. Students don't need the broadcast's address to find it. Only the teacher and enrolled learners can open the class page.

**Recordings of other lessons:** after the class has started, the teacher adds the recording as learning material marked as the recording of that class. It's usually a link, because videos are bigger than the 20 MB upload limit. Only classes marked recorded can have one. Learners are told it's ready, and it shows on the class page. Video lessons that aren't class recordings are added as learning material links.

Video and audio both ways come with the built-in classroom (part 5). Until then, the join button opens the broadcast or meeting link. Screen sharing and slides already work in a broadcast lesson (part 4).

## Progress, history and reports (part 10)

**Progress** is worked out for each learner in each course, never stored:
- classes held (a class counts once its end has passed) out of the classes not cancelled;
- classes attended, and the attendance rate;
- assignments and quizzes handed in, and the average mark of marked work with points;
- **status:** not started (no class held yet), in progress, or **completed** once every class has been held.

**My learning** shows each learner's progress on each course. **History** lists every place the account has had, including ended or removed ones with progress, and every payment for a course (course fees and donations to the teacher, with refunds).

**Children (homeschooling):** on the Family page, a parent keeps a **learning plan** for each child (goals, subjects, hours a week from 1 to 60, notes). Each child's **report** shows:
- the plan, and the hours of class booked in the next 7 days, to compare with the plan;
- each course with progress;
- upcoming classes;
- attendance at the latest classes;
- every assignment: to do, handed in, marked (with the mark) or missed.

Only the parent sees a child's plan and report.

**The teacher's course performance:** students (active, ever enrolled, left, removed, children, paid places), classes held, the average attendance and attendance per class, each assignment's hand-ins, marks and average, the course's rating, and **earnings**: course fees and donations for the course after refunds, before the payout fee. Payouts stay in Money → Payouts.

## API

Types are in `docs/api-types.ts` under the namespace `Education`.

| Method | Path | Who | What |
|---|---|---|---|
| GET | `/api/user/education` | Anyone | Home: categories, newest courses, classes starting soon, teacher count, what the viewer is |
| GET | `/api/user/education/courses` | Anyone | Catalogue: `category` (slug), `language`, `level`, `audience`, `teacherId`, `format` one-to-one/group, `free=1`, `q`, `sort` new/soon/popular/rating, `cursor` |
| POST | `/api/user/education/courses` | Verified teachers | Create a draft |
| GET | `/api/user/education/courses/[id]` | Anyone (drafts: the teacher) | Detail by id or slug, with classes and `me` |
| PATCH / DELETE | `/api/user/education/courses/[id]` | The teacher | Edit / delete a never-published course |
| POST | `/api/user/education/courses/[id]/submit` | The teacher | Send for review |
| POST | `/api/user/education/courses/[id]/archive` | The teacher | `{archived}` |
| POST | `/api/user/education/courses/[id]/sessions` | The teacher | Add a class |
| PATCH / POST | `/api/user/education/courses/[id]/sessions/[sessionId]` | The teacher | Edit / `{action:"cancel", reason?}` |
| POST | `/api/user/education/courses/[id]/sessions/[sessionId]/join` | Enrolled learners, the teacher | Record attendance and get where to go (`{url, kind}`), inside the join window. A recorded class needs `recordingConsent: true` (otherwise 409 `RECORDING_CONSENT`) |
| GET | `/api/user/education/courses/[id]/sessions/[sessionId]/classroom` | Teacher and enrolled learners | The class page: time, where to join, recordings, the viewer's learners, attendance (teacher) |
| GET / POST | `/api/user/education/courses/[id]/sessions/[sessionId]/messages` | Teacher and enrolled learners | Chat (`?after=`) / post `{body, kind?: "QUESTION", learner?}` |
| POST | `/api/user/education/courses/[id]/sessions/[sessionId]/moderate` | The teacher | `{action: close/open/hide/show/answered/unanswered, messageId?}` |
| GET / POST / DELETE | `/api/user/education/courses/[id]/reviews` | Anyone / past learners | Reviews with the summary / write or edit `{rating, body?}` / delete mine |
| POST | `/api/user/education/courses/[id]/reviews/[reviewId]/reply` | The teacher | `{reply}` (empty removes it) |
| GET / POST | `/api/user/education/courses/[id]/assignments` | Teacher and enrolled learners / the teacher | List / set work or a quiz |
| PATCH / DELETE | `/api/user/education/courses/[id]/assignments/[assignmentId]` | The teacher | Edit / remove |
| POST | `/api/user/education/courses/[id]/assignments/[assignmentId]/submit` | Enrolled learners | Hand in: JSON `{learner?, text?, answers?}` or multipart with a `file` |
| GET | `/api/user/education/courses/[id]/assignments/[assignmentId]/submissions` | The teacher | Every learner with their work |
| POST | `/api/user/education/courses/[id]/submissions/[submissionId]/review` | The teacher | Mark `{score?, feedback?}` |
| POST | `/api/user/education/courses/[id]/submissions/[submissionId]/link` | The teacher, the account that handed it in | A five-minute link to the file |
| GET | `/api/user/education/courses/[id]/performance` | The teacher | Students, classes, attendance, assignments, rating, earnings |
| GET | `/api/user/education/courses/[id]/sessions/[sessionId]/attendance` | The teacher | Who joined |
| POST | `/api/user/education/courses/[id]/checkout` | Members | Stripe Checkout for a place on a paid course (`{learner, parentConsent}`) → `{url}` |
| POST / DELETE | `/api/user/education/courses/[id]/enroll` | Members | Enrol `{learner: "self" or child id, parentConsent}` / leave `?learner=` |
| GET | `/api/user/education/courses/[id]/roster` | The teacher | Students |
| POST | `/api/user/education/courses/[id]/roster/[enrollmentId]` | The teacher | Remove a student |
| GET | `/api/user/education/teaching` | Members | My courses as a teacher |
| GET | `/api/user/education/learning` | Members | My courses (with `materialCount` and each learner's progress), upcoming classes and the newest material |
| GET | `/api/user/education/learning/history` | Members | Every place held and every course payment |
| GET / POST | `/api/user/education/courses/[id]/materials` | Teacher and enrolled learners / the teacher | List / add a file (multipart `{file, title?, note?, sessionId?, isRecording?}`) or a link (JSON `{title, url, note?, sessionId?, isRecording?}`) |
| PATCH / DELETE | `/api/user/education/courses/[id]/materials/[materialId]` | The teacher | Edit title, note, class, link address / remove |
| POST | `/api/user/education/courses/[id]/materials/[materialId]/link` | Teacher and enrolled learners | A five-minute link to open a file |
| GET | `/api/user/education/teachers`, `/teachers/[userId]` | Anyone | Teachers directory (`q`, `subject`, `country`, `language`, `children=1`; the first page lists `countries`) and profile |
| GET / PUT | `/api/user/education/teacher-profile` | Members / verified teachers | My teacher profile |
| GET / POST | `/api/user/education/students` | Members | My children's profiles / add one (`{name, birthYear}`) |
| PATCH / DELETE | `/api/user/education/students/[id]` | The parent | Edit / remove (ends the child's enrolments) |
| GET | `/api/user/education/students/[id]/report` | The parent | The child's plan, courses with progress, classes, attendance and work |
| PUT | `/api/user/education/students/[id]/plan` | The parent | `{goals?, subjects?, hoursPerWeek?, notes?}` |
| GET | `/api/public/course-categories` | Anyone | Active subjects |
| GET | `/api/admin/education/courses` | `education.manage` | Review queue by status, search, counts |
| GET | `/api/admin/education/courses/[id]` | `education.manage` | Course, teacher's verification, classes, enrolments, history, actions |
| POST | `/api/admin/education/courses/[id]/decision` | `education.manage` | approve / reject (reason) / remove (reason) / restore |
| POST | `/api/admin/education/courses/[id]/materials/[materialId]/link` | `education.manage` | Open a file |
| DELETE | `/api/admin/education/courses/[id]/materials/[materialId]` | `education.manage` | Remove material `{reason}`; the teacher is told |
| GET | `/api/admin/education/courses/[id]/reviews` | `education.manage` | Every review, hidden ones included |
| POST | `/api/admin/education/courses/[id]/reviews/[reviewId]` | `education.manage` | `{action: hide/restore, reason}`; the reviewer is told |
| GET / POST | `/api/admin/course-categories` | `education.manage` | Subjects |
| PATCH / DELETE | `/api/admin/course-categories/[id]` | `education.manage` | Edit / delete an unused subject |

## Screens

| Where | Website | App |
|---|---|---|
| Home | `/education` | Menu → Education |
| Catalogue and course | `/education/courses`, `/education/courses/[slug]` | the same screens |
| Learning material | `/education/courses/[slug]/materials` | the same screen, from the course and from My learning |
| Class page | `/education/courses/[slug]/classes/[sessionId]` | the same screen, from each class on the course |
| Assignments | `/education/courses/[slug]/assignments` | the same screen, from the course and the teaching page |
| Teachers | `/education/teachers`, `/education/teachers/[userId]` | the same screens |
| My learning | `/education/learning` | the same screen |
| Family | `/education/family` | the same screen |
| Teaching | `/education/teach`, `/teach/profile`, `/teach/new`, `/teach/[id]` | the same screens |
| Admin | `/admin/education` (review queue), `/admin/education/courses/[id]`, `/admin/education/categories` | Admin → Education, and Categories → Courses |

## Account deletion and data export

**When a student deletes their account:**
- their enrolments go, including their children's, with the work they handed in (and its files);
- their reviews go, and the courses' ratings are recounted;
- their children's profiles go;
- the class counts are recounted.

**When a teacher deletes their account:**
- their courses and classes go with it, and their material files and the work handed in to them are deleted from the server;
- their students are told the course has ended.

**Data export:** the data export has an `education` section with the teacher profile, courses taught (with their classes), enrolments (with consent times), children's profiles and learning plans, the list of learning material they added (not the files), their reviews, the work they handed in (with marks and feedback, not the files) and their class chat messages.

## Tests

`scratchpad/m5/edu_tests.py`: 112 checks against the local server, all passing (69 for part 1, 16 for part 2, 13 for part 3, 14 for part 4).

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

**Families (part 2):**
- **Child profiles:**
  - an adult's birth year is refused;
  - a name is required;
  - children are private to their parent.
- **Who can join a children's course:**
  - an adult can't join it;
  - an 8-year-old can, a 15-year-old can't;
  - consent is required;
  - another parent can't enrol your child.
- **The teacher's roster:**
  - it shows the child with their age and parent, and never an avatar;
  - the teacher is told when a child is enrolled.
- **Changes:**
  - My learning lists the child;
  - renaming the child updates the roster;
  - the child can leave the course;
  - removing the profile ends the enrolment.
- **Admin:** the admin child count.

**Paid courses (part 3):**
- A price below the minimum is refused, and a teacher can set a price.
- A free enrolment on a paid course is refused.
- Checkout is refused while payments are off (as they are on the development machine) and needs a signed-in member.
- The detail reports whether payments are on.

The parts a real payment would exercise are tested by calling them directly (`scratchpad/m5/pay_unit.ts`):
- the teacher can't buy their own course;
- a child's purchase needs consent;
- the purchase is prepared at the course price;
- a paid fee enrols the child exactly once;
- the same learner can't buy twice;
- an unpaid fee enrols nobody;
- a refund ends the place and recounts the course.

A real Stripe payment has not been tried, because no keys are entered. Do one test purchase in Stripe's test mode once they are.

**Joining classes (part 4):**
- **Meeting links:** an http link is refused. The teacher sees the classroom; the public doesn't.
- **Broadcasts:** linking someone else's broadcast is refused.
- **Enrolled families:** a parent of an enrolled child sees the classroom, also in My learning.
- **Who can join:**
  - someone not enrolled can't join;
  - a parent can't join as themself for their child's course;
  - the child joins and is sent to the meeting link;
  - joining outside the window is refused.
- **Attendance:** it is recorded once and is visible to the teacher only.
- **Classes live category:** members can't broadcast in it; teachers can.

**Learning material** (`scratchpad/m7/mat_tests.py`, 42 checks):
- uploads are checked by content: a web page named `.pdf` and empty or oversized files are refused; Word files are recognised;
- files are stored encrypted (the plain bytes aren't on disk) and open, decrypted, through a five-minute link that can't be tampered with;
- http links and classes from another course are refused;
- signed-out (401), not enrolled (403) and students (can't add or remove) are kept out; a student who leaves loses access;
- the course page and My learning show the count and newest material, and students are told about new material;
- the Education team can open and remove material (reason needed, teacher told, in the history); the Support team can't;
- removing material, or the teacher deleting their account, deletes the files from the server.

Parts 7 to 10: a second script (103 checks, all passing) creates a course with Priya as a verified teacher, enrols Sarah, her child and Mike, moves classes into the past and present, and checks:
- outcomes are tidied, the course length, the recorded flag, and that recording can't be switched off after the start;
- joining a recorded class without agreeing gets 409 `RECORDING_CONSENT`, and the teacher sees who agreed;
- the class page and chat: members not enrolled are refused, a child's question is named after the child, teacher controls (answered, hide, close/open) work, learners can't moderate or post outside the window or in a closed chat;
- recordings only for recorded classes that have started, and learners are told;
- quizzes: answers hidden until answered, marked at once, answered once, questions locked once answered; written work: resubmitting, a real PDF upload (and a fake one refused), the file link for the teacher only, points capped at the maximum, marked work locked, the learner told;
- reviews: none before a class, not by the teacher or strangers, editing changes the average, teacher-only replies, the admin hides (reason needed) and restores, and both are in the history;
- catalogue filters (one-to-one, group with search) and the rating sort; the directory's qualifications, years, rating, countries and filters;
- progress and average marks, history (including a course fee and a refunded donation written directly, without Stripe), a child's plan (limits checked) and report (other accounts refused), the teacher's performance and earnings, and the data export.

**A new teacher, end to end** (a third script, 92 checks, all passing):
- sign-up (with the captcha) and sign-in; before verification, creating a course is refused;
- teacher verification: answers, ID, qualification and background-check documents (asked for because she works with children), submission, admin approval;
- profile, the public teacher page, and being found in the directory by subject, language, country and work with children;
- a children's homeschooling course: classes added and edited, sent back by the admin with a note, fixed, published, in the catalogue;
- enrolment rules: an adult can't take a children's course, and a child needs the parent's consent; the roster shows each child with their parent;
- a **live broadcast lesson**: only verified teachers can broadcast in Classes; linking it to a class unlists it; a wrong publish token is refused; publishing, going live, turning recording on; the teacher's Join class opens her controls; enrolled families join and watch; a member not enrolled is refused; class chat and questions; ending it stops the live address;
- **recordings for students**: the broadcast's recording on the class page and through the live page, the signed link plays, a tampered link is refused; a recording added as material shows on the class page and in the material; not for anyone not enrolled;
- managing the course: a PDF worksheet and a video link, a quiz and written work, marking with feedback, cancelling a class with a reason (parents told) and adding a new date, replying to a review, removing a student (their parent loses access), performance, archiving and restoring, deleting a draft, and refusing to delete a published course.

The broadcast was tested against a stand-in for MediaMTX that answers its control API and asks the site's real auth hook for every publish, read and playback.

**A real broadcast through a real MediaMTX** (a fourth script, 50 checks, all passing, 15 Dec). It used MediaMTX v1.22.1 with the repo's config, and a small proxy in place of nginx:
- Anna goes live from the website's broadcast page in Chrome (its test camera, real WebRTC). MediaMTX receives H.264 video and Opus audio. The page and the server both say LIVE.
- Sarah joins for Mia. The HLS manifest and video parts download, and the watch page plays the video.
- Screen sharing and slides: the picture switches, still H.264 on the same connection. Three slides chosen out of order show as 1 / 3, and the arrows and arrow keys turn the page. Sarah's player switches to the slides, with Anna's camera in the corner.
- Mike, who isn't enrolled, holds the link and gets no video address, no chat, a "This is a class" page and no recording. The video address without its signature, or with a forged one, is refused by MediaMTX itself.
- Anna ends the lesson from the page. MediaMTX lets go of the path, and Sarah's page notices.
- The recording lists for Sarah, downloads as MP4, plays on the stream page and plays from the class page. A tampered link is refused.
Try one lesson on the live server too: its network (UDP 8189, NAT) is different (see deployment.md).

## Reminders

Enrolled learners (or their parents) and the teacher get a reminder the day before and an hour before each class ([notifications.md](notifications.md)).

## Not done yet

- **The two-way live classroom.** It needs a LiveKit server (question 5.5), so it is marked pending. Until then classes use a broadcast or a meeting link (part 4).
- **Certificates of completion (question 5.9).** Not started; the requirement doesn't list them. Completion status is shown (part 10).
