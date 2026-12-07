// COdesign office list (from the Quick Directory).
// Any @co.design Google account can sign in; on first sign-in it picks its name from this list (once).
// Optional: add someone's email as a third item to link them automatically (no picking), e.g.
//   ['Shykat Raha', 'Software Engineer (Front-End)', 'shykat@co.design'],
// The app links listed emails at sign-in; `npm run seed` does it ahead of time and can fix a wrong pick.
export interface Employee {
  id: string
  name: string
  role: string
  email?: string
}

const raw: [name: string, role: string, email?: string][] = [
  ['Abu Eusha Talukder', 'Senior Designer'],
  ['Alfred Michael Bishwas', '3D & Motion Designer'],
  ['Amit Richard', 'Managing Director/CEO'],
  ['Ashfaq Uddin Faisal', 'Account Manager'],
  ['Ashik-E-Rabbi', 'Assistant Project Manager'],
  ['Avipsu Das Gupta', 'Chief Growth Officer'],
  ['Fahim Murshed', 'Tech Lead'],
  ['Haymontee Khan', 'Project & Operations Lead, Tech'],
  ['Ishraq Bashar', 'Senior Copywriter'],
  ['Jannatul Ferdous Shova', 'Front End Developer'],
  ['Juhaina Bint Mizan', 'Copywriter'],
  ['Mahfuzur Rahman', 'Designer'],
  ['Maliha Nowshin Mishi', 'Visualizer'],
  ['Martas', 'Office Assistant'],
  ['Md Rahad Kabir', 'UX/UI Designer'],
  ['Md Riaj', 'Senior Software Engineer'],
  ['Md. Hasan Ali', 'Office Assistant'],
  ['Md. Moniruzzaman', 'Senior Executive, Finance & Admin'],
  ['Md. Rafsan Al Azim', 'Senior UX/UI Designer'],
  ['Md. Sabbir Ahmed', 'Visual Designer'],
  ['Md. Sohel Rana', 'Head of Finance & Admin'],
  ['Md. Mansorol Islam', 'QA Engineer'],
  ['Nadia Afrin Prionty', 'Manager - People & Culture'],
  ['Priya Priththi Paromita', 'Account Manager'],
  ['Safwan Yusuf', 'Art Director'],
  ['Savera Hossain Richard', 'Director'],
  ['Sayeada Ummal Fatema', 'UX/UI Designer'],
  ['Shykat Raha', 'Software Engineer (Front-End)'],
  ['Tahmina Islam Ajanta', 'Senior Account Manager'],
  ['Tonmoy Rahman', 'Senior Designer & Team Lead'],
]

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')

export const EMPLOYEES: Employee[] = raw.map(([name, role, email]) => ({ id: slug(name), name, role, ...(email ? { email } : {}) }))

export const byId = (id: string) => EMPLOYEES.find((e) => e.id === id)

/** Initials like the directory: up to 3 letters, skipping "Md". */
export function initials(name: string) {
  const parts = name.replace(/[.\-]/g, ' ').split(/\s+/).filter((p) => p && !/^md$/i.test(p))
  return parts.slice(0, 3).map((p) => p[0].toUpperCase()).join('')
}

/** Short display name: first name, or second word when the first is "Md". */
export function shortName(name: string) {
  const parts = name.replace(/\./g, ' ').split(/\s+/).filter(Boolean)
  return /^md$/i.test(parts[0]) && parts[1] ? parts[1] : parts[0]
}
