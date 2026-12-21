import "dotenv/config"
import { test } from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { spawn, execFileSync } from "node:child_process"
import { once } from "node:events"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"
import postgres from "postgres"
import { chromium, type Page } from "playwright-core"
import { dayOffset } from "@/lib/time"

test("production browser workflows on isolated demo data", { timeout: 150000 }, async (t) => {
  const url = new URL(process.env.DATABASE_URL || "")
  assert(["localhost", "127.0.0.1"].includes(url.hostname), "Use local Compose for browser tests.")
  const admin = postgres(url.href, { max: 1 })
  const name = "campuspulse_ui_" + randomUUID().replaceAll("-", "")
  await admin`CREATE DATABASE ${admin(name)}`
  t.after(async () => {
    await admin`DROP DATABASE ${admin(name)} WITH (FORCE)`
    await admin.end()
  })
  url.pathname = "/" + name
  const origin = "http://localhost:3182"
  const ownerPassword = randomUUID()
  const mediaDirectory = await mkdtemp(join(tmpdir(), "campuspulse-media-"))
  t.after(() => rm(mediaDirectory, { recursive: true, force: true }))
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV: "production",
    DATABASE_URL: url.href,
    DIRECT_URL: url.href,
    AUTH_SECRET: randomUUID(),
    AUTH_URL: origin,
    UNIVERSITY_DOMAIN: "mfu.ac.th",
    DEMO_MODE: "true",
    DEMO_ACCESS_PASSWORD: ownerPassword,
    COVER_STORAGE: "postgres",
    S3_BUCKET: "",
    OIDC_ISSUER: "",
  }
  env.LOCAL_STORAGE_PATH = mediaDirectory
  for (const file of ["db/migrate.ts", "db/seed.ts", "db/seed.ts"])
    execFileSync(process.execPath, ["--import", "tsx", file], { env, windowsHide: true })
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || "chrome",
    headless: true,
  })
  const server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3182"],
    { env, windowsHide: true, stdio: ["ignore", "pipe", "inherit"] },
  )
  try {
    for (let attempt = 0; attempt < 50; attempt++) {
      if (server.exitCode !== null) throw new Error("Test server exited")
      if (
        await fetch(origin + "/healthz")
          .then((res) => res.ok)
          .catch(() => false)
      )
        break
      await delay(300)
    }
    for (const path of ["/", "/login", "/api/auth/session", "/photos/club.jpg"]) {
      const result = await fetch(origin + path)
      assert.equal(result.status, 200, path)
    }
    const visitor = await browser.newPage()
    await visitor.goto(origin + "/login")
    assert.equal(await visitor.locator(".demo").count(), 0)
    await visitor.fill("[name=email]", "admin@campus.edu")
    await visitor.fill("[name=password]", "CampusPulse!26")
    await visitor.locator("form button.btn").first().click()
    await visitor.getByText("Incorrect email or password.").waitFor()
    await visitor.getByText("Create a student account").click()
    await visitor.fill("[name=name]", "Student Tester")
    await visitor.fill("[name=email]", "tester@mfu.ac.th")
    await visitor.fill("[name=password]", randomUUID())
    await visitor.getByRole("button", { name: "Create account", exact: true }).click()
    await visitor.waitForURL("**/dashboard")
    await visitor.goto(origin + "/admin")
    assert(visitor.url().endsWith("/dashboard"))
    const login = async (account: string) => {
      const page = await browser.newPage()
      page.setDefaultTimeout(12000)
      await page.goto(origin + "/login")
      await page.fill("[name=email]", account + "@campus.edu")
      await page.fill("[name=password]", ownerPassword)
      await page.locator("form button.btn").first().click()
      await page.waitForURL("**/dashboard")
      return page
    }
    const action = async (page: Page, data: Record<string, unknown>) =>
      page.request.post(origin + "/api/actions", { data, headers: { origin } })
    const student = await login("student2")
    const staff = await login("admin")
    const host = await login("organizer")
    const user1 = await login("student1")
    const user3 = await login("student3")
    assert.match(await student.innerText(".progress-value"), /2 \/ 3/)
    assert.match(await user3.innerText(".progress-value"), /4 \/ 3/)
    assert.match(await user1.innerText(".progress-value"), /0 \/ 3/)
    await student.getByText("View code", { exact: false }).click()
    const code = await student.innerText(".check-code strong")
    const id = student.url().split("/").at(-1)
    assert.equal((await student.request.get(origin + "/api/report/" + id)).status(), 403)
    assert.equal(
      (await action(student, { action: "settings", minimum: 80, autoApprove: true })).status(),
      403,
    )
    await host.goto(origin + "/admin/" + id)
    await host.getByLabel("Student check-in code").fill(code)
    await host.getByRole("button", { name: "Check in", exact: true }).first().click()
    await host.getByText("Attendance verified", { exact: true }).waitFor()
    await student.goto(origin + "/dashboard")
    assert.match(await student.innerText(".progress-value"), /3 \/ 3/)
    const report = await host.request.get(origin + "/api/report/" + id)
    assert.equal(report.status(), 200)
    assert(
      (await report.text())
        .split("\n")
        .some(
          (row) =>
            row.includes("student2@campus.edu") && row.includes("CHECKED_IN") && row.includes('"10"'),
        ),
    )
    await user3.getByText("View code", { exact: false }).click()
    user3.once("dialog", (dialog) => dialog.accept())
    await user3.getByRole("button", { name: "Cancel RSVP" }).click()
    await user3.getByRole("button", { name: "Join waitlist" }).waitFor()
    await user1.reload()
    await user1.getByText("View code", { exact: false }).waitFor()
    await user1.goto(origin + "/events/new")
    const fill = async (field: string, value: string) =>
      user1.locator('form [name="' + field + '"]').fill(value)
    await fill("title", "New student activity")
    await fill("club", "Film society")
    await fill("summary", "Meet students in the film society")
    await fill("description", "Watch a short film and discuss it over dinner.")
    await fill("location", "Auditorium")
    await fill("startsAt", dayOffset(4) + "T12:00")
    await fill("endsAt", dayOffset(4) + "T14:00")
    await user1.locator('input[type="file"]').setInputFiles("public/photos/club.jpg")
    await user1.getByRole("button", { name: "Submit for review" }).click()
    await user1.getByText("Pending review", { exact: true }).waitFor()
    const newEvent = user1.url()
    const photo = await user1.locator(".hero img").getAttribute("src")
    assert(photo?.startsWith("/api/media/"))
    assert.equal((await fetch(origin + photo)).status, 200)
    const uploaded = await user1.request.get(origin + photo)
    assert.equal(uploaded.headers()["content-type"], "image/webp")
    assert.equal((await uploaded.body()).toString("ascii", 8, 12), "WEBP")
    await staff.goto(newEvent)
    await staff.getByRole("button", { name: "Approve", exact: true }).click()
    await staff.getByText("Event information").waitFor()
    await student.goto(newEvent)
    await student.getByRole("button", { name: "Save event" }).click()
    await student.getByRole("button", { name: "Register", exact: true }).click()
    await student.locator(".check-code").waitFor()
    await student.getByLabel("Your comment").fill("Question about dinner")
    await student.getByRole("button", { name: "Post comment" }).click()
    await student.getByText("Question about dinner", { exact: true }).waitFor()
    await user1.reload()
    await user1.getByRole("button", { name: "Report", exact: true }).click()
    await user1.getByRole("button", { name: "Reported", exact: true }).waitFor()
    await staff.goto(origin + "/admin")
    await staff.getByRole("button", { name: "Hide", exact: true }).click()
    await staff.getByText("No open reports.").waitFor()
    await student.reload()
    assert.equal(await student.getByText("Question about dinner").count(), 0)
    await student.goto(origin + "/?saved=1")
    await student.getByText("New student activity", { exact: true }).waitFor()
    await student.setViewportSize({ width: 390, height: 850 })
    await student.goto(origin)
    await student.getByRole("button", { name: "Organizer", exact: true }).click()
    await student.waitForURL("**/*category=ORGANIZER*")
    assert.equal(await student.locator("article").count(), 3)
    await student.getByLabel("Search events").fill("hackathon")
    await student.waitForURL("**/*q=hackathon*")
    assert.equal(await student.locator("article").count(), 1)
    assert(await student.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  } finally {
    await browser.close()
    if (server.exitCode === null) {
      const exited = once(server, "exit")
      server.kill()
      await exited
    }
  }
})
