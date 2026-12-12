# WorldWeCare: Questions for Robert Before Development

We have read the new requirements document and the notes from our discussion. Before we start building, we need your decisions on the points below. Many of them come with our suggestion; you can simply reply "agree" or tell us what you would like instead.

Short answers are fine. Where a question has options, just pick one.

---

## 1. Payments and money

**1.1 Platform commission on paid courses**
What percentage should WorldWeCare keep from each paid course? (For example: 10%, 15%, 20%.)

**1.2 Commission on donations**
When a student donates to a teacher after a free class, or someone donates to a rescue activity, should the platform keep a share, or should 100% go to the teacher or activity (minus payment processing fees)?

**1.3 Payment provider**
Which payment provider should we use for international payments? (For example: Stripe, PayPal, or another provider you already have an account with.) We will need you to create or confirm the account; we will not set up payment accounts or enter payment keys ourselves.

**1.4 Currencies**
Should all prices be in one currency (for example USD), or should teachers be able to set prices in their own currency?

**1.5 Refunds and cancellations**
What should happen when a student wants a refund for a paid course?
- Option A: Full refund within a fixed number of days (for example 7 days) if they have not attended many sessions.
- Option B: Each teacher sets their own refund rule.
- Option C: No automatic refunds; the Finance Admin decides case by case.

What happens if a teacher cancels a class? (Our suggestion: students are refunded automatically for that session.)

**1.6 Teacher payouts**
How often should teachers be able to withdraw their earnings (any time, weekly, monthly), and is there a minimum amount before they can withdraw?

**1.7 Buying courses inside the phone app**
Apple (iPhone) and Google (Android) usually require their own in-app payment system when people buy digital content, such as online courses, inside a phone app, and they keep 15–30% of each sale. Donations are treated differently and are not affected. How should paid courses be bought?
- Option A: Paid courses are bought on the WorldWeCare website. The phone app shows the course and lets students join classes they have already bought, but the purchase happens on the website. (Our suggestion: no app-store fee, and simplest to build.)
- Option B: Paid courses can be bought inside the app through Apple and Google payments, accepting their fee (prices may need to be higher in the app).

---

## 2. Confession Wall

**2.1 Anonymous identity**
Anonymous confessions will hide the poster's name from all other members. Should administrators be able to see who posted an anonymous confession?
- Our suggestion: Yes, but only when a confession is reported for serious misuse (threats, harassment, illegal content), and every time an admin views it, it is recorded in the admin log.

**2.2 Approval before publishing**
Should new confessions appear immediately, or should a moderator approve each one first?
- Option A: Appear immediately; moderators act on reports.
- Option B: Every confession is approved first (safer, but slower and needs active moderators).
- Option C: Appear immediately, but posts containing flagged words are held for review. (Our suggestion.)

**2.3 Naming people**
Should members be allowed to name real people, businesses or organisations in a confession? Naming people creates legal risk (false accusations, defamation). Our suggestion: not allowed for private individuals; allowed for public institutions.

**2.4 Categories**
Which confession categories would you like at launch? (For example: Personal, Family, Work, School, Health, Injustice, Gratitude, Other.)

---

## 3. Cavalry, Rescue and First Responders

**3.1 What Cavalry is**
Today, "Cavalry" exists in the app only as a private chat-room level for verified members. It is not yet a full section. Please confirm what you want Cavalry to be:
- Option A: The name of the whole section that contains both Rescue and First Responders (our understanding from the document).
- Option B: A separate group of verified members, different from Rescue and First Responders.

**3.2 Who can go live in Rescue**
Can any member start a Rescue live stream (for example someone feeding homeless people), or only verified members and organisations?

**3.3 Who can go live in First Responders**
Our suggestion: only verified and approved responders can start a live stream in First Responders. Ordinary members can still report an incident and ask for help, but cannot broadcast in this category. Do you agree?

**3.4 Responder verification**
What should a responder provide to be approved? For example:
- Government ID
- Proof of training or qualification (for example a first-aid certificate, military discharge papers, a firefighter or paramedic licence)
- Organisation they belong to, if any
- References

Is there a minimum age for responders? (Our suggestion: 18.)

**3.5 Rescue donations**
Should members be able to donate to a Rescue activity? If yes, should only verified organisations and members be allowed to receive donations, to prevent fake fundraising? (Our suggestion: yes, only verified.)

**3.6 Volunteers**
When a Rescue request needs volunteers, can any member sign up, or only members who have been approved as volunteers?

**3.7 Emergency numbers**
When someone reports an emergency, we will show the local emergency number. Should we also allow members to send an alert to verified responders near them, or only show the emergency number?

---

## 4. Raw and uncensored content

You mentioned you need time to think about this area and want to avoid legal problems. These rules should be reviewed by a lawyer before the Rescue and First Responders sections go live. We will build the tools; you decide the rules.

**4.1 Graphic content**
Should streams and posts that show violence, injuries or accidents be allowed if they carry a warning ("Sensitive content, tap to view")?

**4.2 Age limit**
Should sensitive content be hidden from members under 18?

**4.3 Faces and private information**
Should people be allowed to show faces of victims, children or bystanders, house numbers or car plates in live streams? (Our suggestion: not allowed for children and victims without consent; streams that do this can be removed.)

**4.4 Content policy text**
Will you provide the final content policy and liability disclaimer text (reviewed by your lawyer), or should we write a first draft for your lawyer to review?

---

## 5. Education platform

**5.1 Who can be a teacher**
What should a teacher provide to be approved? For example:
- Government ID
- Qualifications or certificates
- Proof of experience (CV, portfolio, references)
- A short introduction video

**5.2 Teachers working with children**
For teachers who want to teach children, what extra checks should we require? For example a police or background-check certificate from their country. Note: these certificates differ in every country, so an admin will need to review them manually.

**5.3 Age groups and parents**
Below what age must a student be managed by a parent account? (Our suggestion: under 16 must have a parent account; under 13 can only use the platform through a parent.)

**5.4 Teacher and child communication**
Our suggestion for child safety:
- Teachers cannot send private messages to children. Messages go to the parent, or are visible to the parent.
- Children can only chat inside the class chat, which the teacher moderates.
Do you agree?

**5.5 Live classroom technology**
Our current live streaming is one-way: one person broadcasts and others watch. A classroom needs two-way video and audio, screen sharing, presentations and questions. We suggest using LiveKit, an open-source video system we can run on our own server, so there is no monthly per-minute fee to a third party. It does need a server with enough capacity, which may mean a larger server or an extra one as classes grow. Do you agree with this approach?

**5.6 Recording classes**
Should classes be recorded so students can watch later? If yes:
- Should the teacher decide per class?
- Should students (or parents, for children) be told and asked for consent before a class is recorded?

**5.7 Class size**
Is there a maximum number of students in one live class (for example 25, 50 or 100)? Larger classes need more server capacity.

**5.8 Course approval**
After a teacher is approved, should every new course they create also be reviewed by the Education Admin before it is published, or only the teacher's first course?

**5.9 Certificates**
Should students receive a certificate when they complete a course? If yes, should it be a WorldWeCare certificate, a teacher certificate, or both?

**5.10 Languages**
Which languages should be available for courses at launch? Teachers will tag each course with its teaching language either way.

**5.11 Subject categories**
Which subject categories would you like at launch? From your examples: Homeschooling, Traditional Medicine, Arts and History, Agriculture and Farming, Literature, Mathematics and Engineering, Programming, Nutrition, Business. Please add or remove.

---

## 6. Administrators and roles

**6.1 Who will manage each area**
The document lists nine admin roles: Super Admin, Community Moderator, Confession Moderator, Rescue Admin, First Responders Admin, Education Admin, Finance Admin, Live Streaming Moderator and Customer Support Admin. Will different people hold these roles at launch, or will one or two people hold most of them? This does not change what we build, but it helps us decide which areas need the most attention first.

**6.2 One person, several roles**
Should one admin be able to hold more than one role (for example Confession Moderator and Community Moderator)? (Our suggestion: yes.)

---

## 7. Launch and membership

**7.1 Controlled community**
You mentioned starting with a smaller, controlled community. Which of these do you mean?
- Option A: Anyone can sign up and use the normal community; only teachers, responders and organisations need approval. (Our suggestion.)
- Option B: Every new member must be approved by an admin before they can use the platform.
- Option C: Invite-only. New members need an invitation from an existing member.

**7.2 Countries**
Should the new sections (Education, Rescue, First Responders) be open in every country from day one, or start in a few countries first?

---

## 8. Priorities

**8.1 Order of development**
Our planned order is:
1. Audit of the existing platform (including a clear report on Cavalry).
2. Admin roles and permissions.
3. Confession Wall, Rescue and First Responders.
4. Education platform.
5. Finance, notifications, reports and security.
6. Testing and launch.

Is this order right for you, or is there a section you want first, for example Education?

**8.2 Must-have for the first release**
If you had to choose, which parts of the Education platform must be in the first release, and which can come later? For example: teacher profiles, courses and live classes first; assignments, quizzes and certificates later.
