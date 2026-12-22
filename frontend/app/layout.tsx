import "@fontsource-variable/dm-sans/index.css"
import "@fontsource-variable/manrope/index.css"
import "../../app/globals.css"
import "./static.css"

export const metadata = {
  title: "CampusPulse · Discover events",
  description: "Find campus events and explore activity points.",
  icons: { icon: "/icon.svg" },
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
