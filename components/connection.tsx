import { LoaderCircle } from "lucide-react"

export function Connection({ children }: { children: React.ReactNode }) {
  return (
    <div role="status" className="connection">
      <LoaderCircle size={24} aria-hidden="true" />
      {children}
    </div>
  )
}
