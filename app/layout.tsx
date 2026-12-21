import type { Metadata } from "next"
import "@fontsource-variable/dm-sans/index.css"
import "@fontsource-variable/manrope/index.css"
import "./globals.css"
import { current } from "@/auth"
import { Header } from "@/components/header"
export const metadata: Metadata = {
  title: { default: "CampusPulse · Discover events", template: "%s · CampusPulse" },
  description: "Find events, meet your campus community and track your activity points.",
}
export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await current()
  return (
    <html lang="en">
      <body>
        <Header user={user} />
        <main className="shell">{children}</main>
      </body>
    </html>
  )
}
