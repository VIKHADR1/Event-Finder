import "dotenv/config"
import { hash } from "@node-rs/argon2"
import { eq, sql } from "drizzle-orm"
import { db, pool } from "@/db"
import { users, events, registrations, saved, comments, ledger, type CampusEvent } from "./schema"
import { demoPassword, demoUsers } from "@/lib/demo"
import { attachTags } from "@/lib/domain"
import { dayOffset, localTime } from "@/lib/time"

function uid(kind: number, index: number) {
  return `cafe000${kind}-aa00-4000-b000-${String(index).padStart(12, "0")}`
}

type Activity = [
  title: string,
  photo: string,
  day: number,
  hour: number,
  location: string,
  faculty: string,
  club: string,
  points: number,
  capacity: number | null | "open",
  tags: string,
  summary: string,
  details: string,
]
const activities: Activity[] = [
  [
    "AI & Full-Stack Workshop",
    "workshop",
    1,
    10,
    "Innovation Hub, Room 301",
    "Computer Science",
    "Tech Club",
    10,
    50,
    "AI,web development,workshop",
    "Build an AI-powered web app from the first prompt to a working deployment.",
    "Pair up with a mentor to connect a language model to a React interface and design a useful campus tool. We’ll cover API calls, streaming responses and testing. Bring a laptop with Node.js installed. A starter repository and lunch are provided.",
  ],
  [
    "Freshmen Orientation Volunteer Lead",
    "orientation",
    2,
    9,
    "Student Center, Main Hall",
    "Student Union",
    "Student Union",
    30,
    8,
    "volunteer,leadership,orientation",
    "Help first-year students find their way around campus and meet their new community.",
    "Lead a small group through campus landmarks, answer questions and run a welcome game. Meet the team in the main hall for a briefing and collect a volunteer shirt. Wear comfortable shoes.",
  ],
  [
    "Annual Career Fair",
    "career",
    3,
    11,
    "University Convention Center",
    "Business Administration",
    "Career Services",
    15,
    "open",
    "careers,networking,internships",
    "Meet recruiting teams from more than 50 companies and discover internships.",
    "Bring a few copies of your résumé. Talk to alumni about their first roles and join a short interview practice session at the career desk. Walk in through the east entrance.",
  ],
  [
    "Sustainability Debate Night",
    "debate",
    4,
    18,
    "Green Hall, Auditorium A",
    "Environmental Science",
    "Eco Society",
    10,
    30,
    "debate,climate,environment",
    "Should our campus go car-free? Join two student teams for a lively debate.",
    "Hear opening arguments, challenge the teams during audience questions and vote for the strongest proposal. The winning proposal will go to the campus sustainability committee.",
  ],
  [
    "Photography Walk on Campus",
    "photography",
    5,
    16,
    "Central Library Steps",
    "Arts & Humanities",
    "Photo Society",
    5,
    "open",
    "photography,arts,outdoors",
    "Capture golden hour on a guided walk through the gardens and historic quad.",
    "A student photographer will share ideas for framing architecture, finding texture and using available light. A phone is all you need. Meet at the library steps and bring water.",
  ],
  [
    "Hackathon Logistics & Stage Crew",
    "hackathon",
    6,
    13,
    "Engineering Hall, Stage B",
    "Engineering",
    "Tech Club",
    25,
    16,
    "hackathon,volunteer,technology",
    "Run the stage and keep a student hackathon moving from demos to awards.",
    "Help teams connect their equipment, manage the speaker queue and test the microphone. An AV technician will provide training at the start of the shift.",
  ],
  [
    "Resume Review Clinic",
    "resume",
    7,
    14,
    "Career Center, Room 204",
    "Business Administration",
    "Career Services",
    10,
    20,
    "resume,careers,workshop",
    "Get one-on-one feedback on your résumé from alumni recruiters.",
    "Bring a draft and a job description. Work with a reviewer on your strongest examples, then revise your draft and exchange notes with a classmate.",
  ],
  [
    "Cultural Festival Booth Coordinator",
    "culture",
    8,
    12,
    "North Campus Lawn",
    "Student Affairs",
    "Global Student Network",
    20,
    "open",
    "festival,culture,volunteer",
    "Help student societies set up food and craft stalls for the annual festival.",
    "Collect your booth map at the information tent, check in exhibitors and keep walkways clear. You’ll work with a partner for the whole shift.",
  ],
  [
    "Peer Mentoring Mixer",
    "club",
    10,
    15,
    "Student Center, Café",
    "Computer Science",
    "Peer Network",
    5,
    35,
    "mentoring,social",
    "Meet peer mentors and plan study sessions for the coming term.",
    "Join a small discussion table and swap study tips with senior students. We’ll finish with time to plan your first meetup.",
  ],
  [
    "Stargazing on the Quad",
    "stars",
    12,
    19,
    "Observatory Terrace",
    "Science",
    "Astronomy Club",
    10,
    24,
    "science,astronomy",
    "Discover the night sky with the astronomy club’s telescopes.",
    "Learn to identify the brightest stars, then use the club telescopes in groups. Meet inside the observatory if it rains.",
  ],
  ...(
    [
      ["Community Design Lab", 10],
      ["Alumni Career Panel", 10],
      ["Campus Photography Basics", 15],
      ["Volunteer Team Training", 10],
      ["Open Day Crew", 20],
    ] as const
  ).map(([title, points], i): Activity => [
    title,
    "studio",
    -8 - i * 5,
    10,
    "Learning Center, Room 2",
    "Student Affairs",
    "Student Union",
    points,
    60,
    "community",
    "A practical student-led session for the campus community.",
    "Students joined facilitators for a small-group activity followed by a shared reflection and discussion.",
  ]),
]
async function seed() {
  if (process.env.DEMO_MODE !== "true") throw new Error("Seed only an isolated DEMO_MODE database.")
  const passwordHash = await hash(demoPassword)
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(787358)`)
    await tx
      .insert(users)
      .values(
        demoUsers.map(({ email, name, role, faculty, year, photo }, i) => ({
          id: uid(1, i),
          email,
          name,
          role,
          faculty,
          year,
          passwordHash,
          studentId: year ? "ST202600" + (i + 1) : null,
          avatar: "/people/" + photo + ".jpg",
        })),
      )
      .onConflictDoNothing({ target: users.id })
    const first = [
      "Lily",
      "Noah",
      "Eva",
      "Daniel",
      "Nia",
      "Kai",
      "Emma",
      "Ethan",
      "Sara",
      "Marcus",
      "Mia",
      "James",
    ]
    const last = ["Wong", "Morgan", "Singh", "Tran", "Rossi", "Khan", "Martin", "Lee", "Nguyen", "Ahmed"]
    await tx
      .insert(users)
      .values(
        Array.from({ length: 105 }, (_, i) => ({
          id: uid(2, i),
          name: first[i % 12] + " " + last[Math.floor(i / 12)],
          studentId: "CP" + (1000 + i),
          faculty: "Engineering",
          avatar: "/people/" + (i % 9) + ".jpg",
          email: "attendee" + i + "@example.invalid",
        })),
      )
      .onConflictDoNothing()
    const base = new Date()
    for (const [
      i,
      [
        title,
        photo,
        day,
        hour,
        location,
        faculty,
        club,
        pointsAwarded,
        capacity,
        labels,
        summary,
        description,
      ],
    ] of activities.entries()) {
      const startsAt = localTime(dayOffset(day, base) + "T" + String(hour).padStart(2, "0") + ":00")
      const endsAt = new Date(+startsAt + 1000 * 3600 * (i === 1 ? 4 : 2))
      const pending = i === 8 || i === 9
      const status: CampusEvent["status"] = pending ? "PENDING_REVIEW" : "APPROVED"
      const timing = {
        startsAt,
        endsAt,
        registrationDeadline: capacity === "open" ? null : new Date(+startsAt - 3600000),
      }
      await tx
        .insert(events)
        .values({
          id: uid(3, i),
          title,
          location,
          faculty,
          club,
          pointsAwarded,
          requiresRegistration: capacity !== "open",
          capacity: capacity === "open" ? null : capacity,
          summary,
          description,
          coverImageUrl: "/photos/" + photo + ".jpg",
          ...timing,
          creatorId: uid(1, pending ? i - 7 : 3),
          pointCategory: [1, 5, 7, 13, 14].includes(i) ? "ORGANIZER" : "PARTICIPATION",
          status,
          createdAt: new Date(+base - 86400000 * (i + 1)),
        })
        .onConflictDoUpdate({ target: events.id, set: timing })
      await attachTags(tx, uid(3, i), labels.split(","))
    }
    const counts = [44, 4, 18, 29, 8, 9, 12, 6]
    await tx
      .insert(registrations)
      .values({ eventId: uid(3, 3), userId: uid(1, 2), status: "REGISTERED" })
      .onConflictDoNothing()
    for (const [i, count] of counts.entries()) {
      await tx
        .insert(registrations)
        .values(
          Array.from({ length: count }, (_, j) => ({
            eventId: uid(3, i),
            userId: uid(2, (i * 13 + j) % 105),
            status: "REGISTERED" as const,
            queuedAt: new Date(+base - 500000 + j * 100),
          })),
        )
        .onConflictDoNothing()
    }
    await tx
      .insert(registrations)
      .values([
        { eventId: uid(3, 0), userId: uid(1, 0), status: "REGISTERED" },
        ...[uid(1, 1), uid(2, 90), uid(2, 91)].map((userId, i) => ({
          eventId: uid(3, 3),
          userId,
          status: "WAITLISTED" as const,
          queuedAt: new Date(+base - 100000 + i * 1000),
        })),
      ])
      .onConflictDoNothing()
    for (const [i, person] of [0, 0, 2, 2, 2, 2].entries()) {
      const index = [10, 11, 10, 12, 13, 14][i]
      const [e] = await tx
        .select()
        .from(events)
        .where(eq(events.id, uid(3, index)))
      const userId = uid(1, person)
      await tx
        .insert(registrations)
        .values({
          eventId: e.id,
          userId,
          status: "CHECKED_IN",
          checkedInAt: e.startsAt,
          createdAt: new Date(+e.startsAt - 86400000),
        })
        .onConflictDoNothing()
      await tx
        .insert(ledger)
        .values({
          eventId: e.id,
          userId,
          category: e.pointCategory,
          points: e.pointsAwarded,
          reason: "Attendance verified",
          awardedById: uid(1, 3),
          key: uid(4, i),
          createdAt: e.startsAt,
        })
        .onConflictDoNothing()
    }
    await tx
      .insert(saved)
      .values([1, 3, 5, 7].map((i, j) => ({ eventId: uid(3, i), userId: uid(1, [0, 0, 1, 2][j]) })))
      .onConflictDoNothing()
    const thread: [number, number, string][] = [
      [0, 0, "Should we install anything before the session?"],
      [
        0,
        3,
        "Please bring Node.js 22 or newer and your favorite code editor. We’ll share the starter project here.",
      ],
      [1, 1, "Can I sign up if I haven't led a group before?"],
      [1, 3, "Yes! We’ll run a short training session before the tour."],
      [2, 2, "Will there be companies looking for summer interns?"],
      [3, 1, "Is the audience vote at the end of the debate?"],
      [4, 0, "I’ll bring a spare tripod if anyone needs one."],
      [5, 2, "Can we join the sound crew without prior AV experience?"],
    ]
    await tx
      .insert(comments)
      .values(
        thread.map(([event, person, body], i) => ({
          id: uid(5, i),
          eventId: uid(3, event),
          userId: uid(1, person),
          body,
          createdAt: new Date(+base - 3600000 * (12 - i)),
        })),
      )
      .onConflictDoNothing()
  })
  console.log(
    "Seeded five demo accounts, eight upcoming events, two submissions and attendance history.",
  )
}
seed().finally(() => pool.end())
