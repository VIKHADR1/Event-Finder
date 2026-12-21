import { current, signedIn } from "@/auth"
import { feedSchema } from "@/lib/validation"
import { feed } from "@/lib/feed"
import { Discovery } from "@/components/discovery"

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const filters = feedSchema.parse(await searchParams)
  const user = filters.saved ? await signedIn("/?saved=1") : await current()
  const result = await feed(filters, user?.id)
  return <Discovery filters={filters} {...result} loggedIn={Boolean(user)} />
}
