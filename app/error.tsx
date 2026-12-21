"use client"
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <section className="panel empty mt-10">
      <h1>We couldn’t load this page</h1>
      <p>Please try again in a moment.</p>
      <button onClick={reset} className="btn">
        Try again
      </button>
    </section>
  )
}
