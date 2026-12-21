export const demoUsers = [
  {
    email: "student2@campus.edu",
    name: "Jamie Chen",
    detail: "Student · 2/3 events",
    faculty: "Business Administration",
    year: 3,
    role: "STUDENT",
    photo: 0,
  },
  {
    email: "student1@campus.edu",
    name: "Alex Rivera",
    detail: "Student · 0/3 events",
    faculty: "Computer Science",
    year: 2,
    role: "STUDENT",
    photo: 1,
  },
  {
    email: "student3@campus.edu",
    name: "Avery Patel",
    detail: "Student · 4/3 events",
    faculty: "Software Engineering",
    year: 4,
    role: "STUDENT",
    photo: 2,
  },
  {
    email: "organizer@campus.edu",
    name: "Leo Park",
    detail: "Organizer · Tech Club",
    faculty: "Student Union",
    year: null,
    role: "ORGANIZER",
    photo: 5,
  },
  {
    email: "admin@campus.edu",
    name: "Maya Wilson",
    detail: "Faculty admin · Engineering",
    faculty: "Engineering",
    year: null,
    role: "FACULTY_ADMIN",
    photo: 4,
  },
] as const
export const demoPassword = "CampusPulse!26"
export const isDemoEmail = (email: string) => demoUsers.some((account) => account.email === email)
