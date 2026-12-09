# Design brief: World We Care mobile app — a fresh, complete UI

## 1. The product

World We Care is a peer-support community app. Its tagline is "People helping people", and a small charity team runs it.

Members use it to:
- share how they're doing
- cheer each other on
- talk one to one and in themed chat rooms
- track recovery and wellbeing streaks
- keep a private journal
- find real-world help nearby
- back good causes: events, petitions, campaigns, donations and celebrating local "town heroes"

The members include people in recovery, people with mental-health struggles, volunteers and everyday kind people. Many of them open the app on a hard day.

**Start from a blank page.** Ignore any existing look. Invent the visual identity, the navigation and the layout of every screen from scratch.

**The goal:** an app that is **attractive and catchy**, one people enjoy opening and want to come back to. It should feel full of life and full of people, with bold, confident design and smooth, delightful motion. It must also feel safe, warm and trustworthy. It must never feel loud, childish or pushy.

## 2. What to deliver

1. **A visual identity and design system.** It must have both a **light theme (the default)** and a **dark theme**, each designed in its own right, not one simply inverted from the other. It covers:
   - colour tokens
   - typography
   - spacing, radius and elevation
   - an icon style
   - illustration and photography direction
   - motion principles
2. **A component library** with every state of each component: default, pressed, disabled, loading, error and empty.
3. **Every screen in section 5, in light and dark.** Each screen needs its filled, empty and loading states.
4. **Responsive variants** of key screens: a small phone, landscape and a tablet.
5. **Motion specs or prototypes** for:
   - navigation
   - screen transitions
   - reactions and other key interactions
   - any ambient or decorative motion you propose

## 3. Platform and hard requirements

- **Platform:** a native mobile app for iOS and Android, built in React Native with Expo.
- **Frames:** design at **360 × 800**. Layouts must adapt from 320-wide phones up to large phones, landscape and tablets: on wide screens, use a centred content column or adapted layouts. Never assume a fixed screen height.
- **Translation:** the app is translated into many languages.
  - Allow for strings **30–40 % longer** than English.
  - Text must **never be cut off or broken mid-word**. Names, titles, labels and stat labels wrap instead of truncating.
- **Accessibility:**
  - Contrast meets WCAG AA: 4.5:1 for body text, 3:1 for large text and icons.
  - Tap targets are at least 44 × 44 pt.
  - Everything works with screen readers and with the phone's text-size settings.
  - When the phone's Reduce Motion setting is on, decorative motion stops.
- **Smoothness everywhere:**
  - Transitions between screens are fluid.
  - Interactions respond instantly.
  - Loading uses content-shaped placeholders instead of blank screens or bare spinners, so each page appears all at once, without jumps or flashes.
- **Icons and emoji:** use one consistent icon style across the interface. Emojis that members type in their own posts and messages stay as they are.
- **Crisis and safety surfaces** are always calm, clear and high-contrast, with no playful motion. These are "having a hard day", "I need help now", hotline information, reporting, blocking and deleting.
- **Readability:** text must always stay readable. Never put body text over busy imagery or animation without a solid backing.

## 4. Design for these features across the app

- **Anonymous posting is core.** Make it easy to choose, and clearly but respectfully shown on the post.
- **Reactions:** six kinds of supportive reaction, shown in this order:
  1. Like
  2. Love
  3. Sending love
  4. You've got this
  5. Proud of you
  6. Same here

  They're used on posts, comments and gratitude entries.
- **Post actions:**
  - react, comment, **repost**, **share**, **save** and a **view count**
  - edit and delete your own posts, report others' posts
  - translate a post into your language
- **Reposts** appear in followers' feeds as "Name reposted", and in a **Reposts** section on the reposter's profile.
- **Comments** support reactions and one level of replies.
- **Content that needs approval** (events, petitions, campaigns, places, heroes) shows its moderation status to the submitter: pending, approved or rejected.
- **Real-time features** need clear states: chat, direct messages, typing indicators, read receipts, unread counts, live streams and viewer counts.
- **Translation:** members can translate the interface and individual pieces of content.
- **Location:** many lists can be filtered by country ("Everywhere" or a specific country).
- **Photography:** the Discover hub and several content areas should use real photography. The client will supply images; use tasteful placeholder photos for now.

## 5. Every screen

Design each screen in light and dark, with its filled, empty and loading states. How these screens are grouped into navigation (tabs, menus, hubs) is your call. Propose the structure that makes the app feel easy and inviting.

### Getting in

1. **Welcome**, a warm and memorable first impression, with Log in and Sign up.
2. **Log in.**
3. **Sign up**, with a simple arithmetic captcha ("What is 3 + 4?").
4. **Check your email / email verified.**
5. **Forgot password** and **Reset password.**
6. **Email change confirmed.**

### Home: community feed

7. **Feed**:
   - a way to start a post (text, photo, video, feeling)
   - a country filter
   - entry points to the Gratitude wall and to "Having a hard day? Free, private help is here"
   - the post list: posts with text, 1–4 photos, video and link previews; featured posts; reposts
8. **New post**:
   - text and an "anonymous" option
   - up to 4 photos, or a video with upload progress
   - feeling and visibility / country
9. **Post detail**, with comments, replies and reactions.
10. **Share** and **Repost**: repost as is, or with your own comment.

### Discover and search

11. **Discover**, a photo-rich hub that leads to every area. The areas are:
    - Gratitude wall
    - Magazine
    - Video library
    - Events
    - Live
    - Chat rooms
    - Petitions
    - Campaigns
    - Places
    - Town heroes
    - Journal
    - Progress
    - Donate
12. **Search**, across members, posts, articles, clips, events, petitions, campaigns and places, with grouped results and recent searches.

### Messages and chat rooms

13. **Inbox** with two lists, Chats and Requests. Each conversation shows the avatar, name, last message, time and an unread count.
14. **New message**: pick a member.
15. **Conversation**:
    - messages and photos
    - read receipts and a typing indicator
    - deleting a message
    - accepting or declining a message request
16. **Chat rooms**: themed rooms with member counts, unread counts and Join.
17. **Chat room**:
    - live messages and reactions
    - editing and reporting messages
    - the member list and leaving the room
    - an **"I need help now"** button that alerts the moderators and shows crisis hotline information
18. **Room members.**

### Notifications

19. **Notifications**:
    - grouped by time
    - one kind for each of these: reactions, comments, replies, follows, message requests, updates on things you joined or submitted, and moderation results
    - mark all read
    - a cheerful "all caught up" state

### Profile and people

20. **My profile**:
    - photo, cover, name and date joined
    - edit profile
    - stats: posts, replies, rooms, followers, following and saved
    - a highlighted streak with badges
    - sections for **Posts**, **Reposts** and **Saved**
21. **Someone else's profile**:
    - Follow, Message and Block
    - their public streaks and badges
    - their posts and reposts
22. **Followers / Following.**
23. **Edit profile**: photo, cover, name, bio, location and privacy.
24. **Members directory**, with search and "who to follow".
25. **Saved**, for posts, articles, clips and places.

### Wellbeing

26. **Progress**:
    - "days since" streaks: sober, meditation, volunteering, journaling or custom
    - each streak shows the current number of days, the best run and public/private, with Edit, Start again, Archive and Delete
    - a **badge collection** with earned and locked badges
27. **Start a streak**: kind, start date, label and "show on my profile".
28. **Journal**:
    - today's **daily reflection** (a quote and a question) with your answer
    - your private entries
29. **Journal entry**: write and edit an entry, and optionally share it as a post.
30. **Gratitude wall**: categories, entries, reactions, comments and replies.
31. **New gratitude entry** and **Gratitude entry detail.**

### Learn and watch

32. **Magazine**: categories, search, and featured and latest articles.
33. **Article**: a reading layout with reactions, Save, comments and Report.
34. **Video library**: themes to follow and a clip feed.
35. **Theme page** and **Clip player**, with reactions, Save and comments.
36. **Live**: streams live now (with viewer counts and categories) and upcoming streams.
37. **Watch a stream**: the video, the viewer count and live comments.
38. **My streams** and **Create a stream**: title, category, visibility and schedule.
39. **Broadcast studio**:
    - camera preview and flip camera
    - go live
    - recording on/off
    - viewer count and live comments
    - end the broadcast

### Act and give

40. **Events**:
    - upcoming and past events
    - search, country filter and categories
    - "my events"
    - a list grouped by month
41. **Event detail**: photo, date and time, place or online link, attendees, and Going / Not going.
42. **Host an event**: photo, date, place, category and capacity.
43. **Petitions**: browse and categories, with progress towards each petition's signature goal.
44. **Petition detail**:
    - the story and the signers
    - Sign and Withdraw
    - reactions
    - the owner can close it
45. **Start a petition** and **My petitions.**
46. **Campaigns**: browse and categories.
47. **Campaign detail**: the story, progress, and Support / Donate.
48. **Submit a campaign** and **My campaigns.**
49. **Donate**:
    - choose an amount, one-off or monthly
    - **Thank you** and **Payment cancelled** screens
50. **Money**:
    - balance
    - giving and receiving history
    - **Withdraw**, with limits and request status
    - **Payout methods**, shown masked

### Local

51. **Places**: a directory of real-world help with 10 types:
    - Recovery program
    - Clinic
    - Counselling
    - Faith group
    - Food bank
    - Animal shelter
    - Shelter or housing
    - Community centre
    - Donating business
    - Other

    It also has search, filters, saved filter sets, and **list and map** views.
52. **Place detail**: photos, address, map and opening info, with Save and Report.
53. **Suggest a place.**
54. **Town heroes**: local people celebrated for kindness, with search, categories and hearts.
55. **Hero detail** and **Nominate a hero.**

### Account

56. **My submissions**: everything I've submitted, with moderation status.
57. **Settings**:
    - appearance (light / dark, plus a choice of colour themes)
    - language
    - email and password
    - preferences
    - daily digest email
    - blocked members
    - deactivate or delete the account
58. **Main menu / navigation**, **Not found** and **Offline.**

### Admin console (for staff)

Use the same design system, but make it denser, calmer and built for efficiency.

59. **Dashboard** with key numbers and a to-do inbox.
60. **List and detail screens** for:
    - users
    - posts
    - gratitude
    - articles and their comments
    - library clips and their comments
    - events
    - petitions
    - campaigns
    - places and place reports
    - town heroes
    - chat rooms
    - live streams
    - reports and comment reports
    - daily reflections
    - donations
    - payments
    - payouts
    - media
    - categories
    - geography
    - banned words
    - team
    - email templates and email logs
    - notifications
    - translations
    - platform settings
61. Design reusable patterns that cover all of these:
    - a **table / list** with search and filters
    - a **detail and moderation** view (approve, reject, ban, internal notes)
    - a **settings form**

## 6. Tone of voice in the interface

The interface speaks warmly, plainly and briefly. It never uses jargon or guilt. Empty states should encourage people ("No messages yet. A kind word goes a long way."). Celebrations should feel genuine: milestones, badges, a first post and signatures adding up. Distress and safety moments stay calm and direct, and always offer help.
