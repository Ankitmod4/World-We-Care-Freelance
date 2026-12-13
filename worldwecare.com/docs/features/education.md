# Education

Requirement module 5 (Worldwecare New Requirement.pdf): the Education platform. It covers the global learning system, international teachers and subjects, teacher verification, free and paid classes, live classes, and parents and students.

It ships in parts:

| Part | What | Status |
|---|---|---|
| 1 | Subject categories, teacher profiles, courses with class sessions, review by the Education team, the catalogue, enrolment, a teacher's area and "My learning" | **Done** |
| 2 | Parents and children: parent-managed student profiles, enrolling children, communication limits | **Done** |
| 3 | Paid courses and donations to teachers (through the existing Stripe and payout system) | **Done** (no payment keys entered) |
| 4 | Joining classes: a broadcast or meeting link per class, a join window, attendance | **Done** |
| 5 | The two-way live classroom (LiveKit): needs a server | **Pending**, waiting for a server |
| 6 | Learning material: files and links for a course or a class | **Done** |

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

Question 5.5 (LiveKit) is pending until there is a server. 5.6 (recording) and 5.9 (certificates) are not started.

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
| POST | `/api/user/education/courses/[id]/sessions/[sessionId]/join` | Enrolled learners, the teacher | Record attendance and get where to go (`{url, kind}`), inside the join window |
| GET | `/api/user/education/courses/[id]/sessions/[sessionId]/attendance` | The teacher | Who joined |
| POST | `/api/user/education/courses/[id]/checkout` | Members | Stripe Checkout for a place on a paid course (`{learner, parentConsent}`) → `{url}` |
| POST / DELETE | `/api/user/education/courses/[id]/enroll` | Members | Enrol `{learner: "self" or child id, parentConsent}` / leave `?learner=` |
| GET | `/api/user/education/courses/[id]/roster` | The teacher | Students |
| POST | `/api/user/education/courses/[id]/roster/[enrollmentId]` | The teacher | Remove a student |
| GET | `/api/user/education/teaching` | Members | My courses as a teacher |
| GET | `/api/user/education/learning` | Members | My courses (with `materialCount`), upcoming classes and the newest material |
| GET / POST | `/api/user/education/courses/[id]/materials` | Teacher and enrolled learners / the teacher | List / add a file (multipart `{file, title?, note?, sessionId?}`) or a link (JSON `{title, url, note?, sessionId?}`) |
| PATCH / DELETE | `/api/user/education/courses/[id]/materials/[materialId]` | The teacher | Edit title, note, class, link address / remove |
| POST | `/api/user/education/courses/[id]/materials/[materialId]/link` | Teacher and enrolled learners | A five-minute link to open a file |
| GET | `/api/user/education/teachers`, `/teachers/[userId]` | Anyone | Teachers directory and profile |
| GET / PUT | `/api/user/education/teacher-profile` | Members / verified teachers | My teacher profile |
| GET / POST | `/api/user/education/students` | Members | My children's profiles / add one (`{name, birthYear}`) |
| PATCH / DELETE | `/api/user/education/students/[id]` | The parent | Edit / remove (ends the child's enrolments) |
| GET | `/api/public/course-categories` | Anyone | Active subjects |
| GET | `/api/admin/education/courses` | `education.manage` | Review queue by status, search, counts |
| GET | `/api/admin/education/courses/[id]` | `education.manage` | Course, teacher's verification, classes, enrolments, history, actions |
| POST | `/api/admin/education/courses/[id]/decision` | `education.manage` | approve / reject (reason) / remove (reason) / restore |
| POST | `/api/admin/education/courses/[id]/materials/[materialId]/link` | `education.manage` | Open a file |
| DELETE | `/api/admin/education/courses/[id]/materials/[materialId]` | `education.manage` | Remove material `{reason}`; the teacher is told |
| GET / POST | `/api/admin/course-categories` | `education.manage` | Subjects |
| PATCH / DELETE | `/api/admin/course-categories/[id]` | `education.manage` | Edit / delete an unused subject |

## Screens

| Where | Website | App |
|---|---|---|
| Home | `/education` | Menu → Education |
| Catalogue and course | `/education/courses`, `/education/courses/[slug]` | the same screens |
| Learning material | `/education/courses/[slug]/materials` | the same screen, from the course and from My learning |
| Teachers | `/education/teachers`, `/education/teachers/[userId]` | the same screens |
| My learning | `/education/learning` | the same screen |
| Family | `/education/family` | the same screen |
| Teaching | `/education/teach`, `/teach/profile`, `/teach/new`, `/teach/[id]` | the same screens |
| Admin | `/admin/education` (review queue), `/admin/education/courses/[id]`, `/admin/education/categories` | Admin → Education, and Categories → Courses |

## Account deletion and data export

**When a student deletes their account:**
- their enrolments go, including their children's;
- their children's profiles go;
- the class counts are recounted.

**When a teacher deletes their account:**
- their courses and classes go with it, and their material files are deleted from the server;
- their students are told the course has ended.

**Data export:** the data export has an `education` section with the teacher profile, courses taught (with their classes), enrolments (with consent times), children's profiles, and the list of learning material they added (not the files).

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

## Reminders

Enrolled learners (or their parents) and the teacher get a reminder the day before and an hour before each class ([notifications.md](notifications.md)).

## Not done yet

- **The two-way live classroom.** It needs a LiveKit server (question 5.5), so it is marked pending. Until then classes use a broadcast or a meeting link (part 4).
- **Class recordings (question 5.6).** Not started.
- **Not started:** assignments, quizzes and certificates (5.9). Learning material is done (part 6).
