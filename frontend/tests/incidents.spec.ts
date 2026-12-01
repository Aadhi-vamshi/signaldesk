import { expect, type Page, test } from "@playwright/test"

import { createUser } from "./utils/privateApi"
import {
  randomEmail,
  randomIssueDescription,
  randomIssueTitle,
  randomPassword,
} from "./utils/random"
import { logInUser } from "./utils/user"

async function logInAsNewUser(page: Page) {
  const email = randomEmail()
  const password = randomPassword()
  await createUser({ email, password })
  await logInUser(page, email, password)
  return { email, password }
}

async function createIncident(
  page: Page,
  {
    title,
    description,
    severity,
  }: { title: string; description?: string; severity?: string },
) {
  await page.goto("/incidents")
  await page.getByRole("button", { name: "+ Create Incident" }).click()
  await page.getByLabel("Incident title").fill(title)
  if (description) {
    await page.getByLabel("Description").fill(description)
  }
  if (severity) {
    await page.getByLabel("Severity").selectOption(severity)
  }
  await page.getByRole("button", { name: "Create Incident" }).click()
  await expect(page.getByRole("link", { name: title })).toBeVisible()
}

async function openIncident(page: Page, title: string) {
  await page.getByRole("link", { name: title }).click()
  await expect(page.getByRole("heading", { name: title })).toBeVisible()
}

test("Incidents page is accessible and shows correct title", async ({ page }) => {
  await page.goto("/incidents")
  await expect(page.getByRole("heading", { name: "Incidents" })).toBeVisible()
  await expect(
    page.getByText("Monitor, investigate, and resolve service incidents."),
  ).toBeVisible()
})

test("Create Incident button is visible", async ({ page }) => {
  await page.goto("/incidents")
  await expect(
    page.getByRole("button", { name: "+ Create Incident" }),
  ).toBeVisible()
})

test.describe("Incident management", () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test("Create a new incident successfully", async ({ page }) => {
    const title = randomIssueTitle()
    const description = randomIssueDescription()

    await logInAsNewUser(page)
    await createIncident(page, { title, description, severity: "High" })

    await expect(page.getByText(description)).toBeVisible()
    const incidentCard = page
      .locator("div.rounded-lg.border")
      .filter({ hasText: title })
    await expect(incidentCard.getByText("High", { exact: true })).toBeVisible()
    await expect(incidentCard.getByText("Open", { exact: true })).toBeVisible()
  })

  test("Create incident with only required fields", async ({ page }) => {
    const title = randomIssueTitle()

    await logInAsNewUser(page)
    await createIncident(page, { title })

    await expect(page.getByText(title)).toBeVisible()
  })

  test("Cancel incident creation", async ({ page }) => {
    await logInAsNewUser(page)
    await page.goto("/incidents")
    await page.getByRole("button", { name: "+ Create Incident" }).click()

    const formHeading = page.getByRole("heading", {
      name: "Create New Incident",
    })
    await expect(formHeading).toBeVisible()

    await page.locator("form").getByRole("button", { name: "Cancel" }).click()
    await expect(formHeading).not.toBeVisible()
  })

  test("Incident title is required before submitting", async ({ page }) => {
    await logInAsNewUser(page)
    await page.goto("/incidents")
    await page.getByRole("button", { name: "+ Create Incident" }).click()

    const submitButton = page.getByRole("button", { name: "Create Incident" })
    await expect(submitButton).toBeDisabled()

    await page.getByLabel("Incident title").fill(randomIssueTitle())
    await expect(submitButton).toBeEnabled()
  })

  test("Edit an incident successfully", async ({ page }) => {
    const title = randomIssueTitle()
    const updatedTitle = randomIssueTitle()

    await logInAsNewUser(page)
    await createIncident(page, { title })
    await openIncident(page, title)

    await page.getByRole("button", { name: "Edit Incident" }).click()
    await page.getByLabel("Title").fill(updatedTitle)
    await page.getByRole("button", { name: "Save Changes" }).click()

    await expect(
      page.getByRole("heading", { name: updatedTitle }),
    ).toBeVisible()
  })

  test("Update incident status", async ({ page }) => {
    const title = randomIssueTitle()

    await logInAsNewUser(page)
    await createIncident(page, { title })
    await openIncident(page, title)

    const statusSelect = page.getByRole("combobox")
    await statusSelect.selectOption("Investigating")
    await expect(statusSelect).toHaveValue("Investigating")
  })

  test("Add a comment on an incident", async ({ page }) => {
    const title = randomIssueTitle()

    await logInAsNewUser(page)
    await createIncident(page, { title })
    await openIncident(page, title)

    await expect(
      page.getByRole("heading", { name: /^Comments/ }),
    ).toBeVisible()

    const commentText = `Looks good ${Math.random().toString(36).substring(7)}`
    await page.getByPlaceholder("Write a comment...").fill(commentText)
    await page.getByRole("button", { name: "Add Comment" }).click()

    await expect(page.getByText(commentText)).toBeVisible()
  })

  test("Search incidents by title", async ({ page }) => {
    const title = randomIssueTitle()

    await logInAsNewUser(page)
    await createIncident(page, { title })

    const searchInput = page.getByPlaceholder("Search incidents...")
    await searchInput.fill(title)
    await expect(page.getByRole("link", { name: title })).toBeVisible()

    await searchInput.fill("no-such-incident-zzz")
    await expect(page.getByRole("link", { name: title })).not.toBeVisible()
  })

  test("Filtering by status hides incidents in other statuses", async ({
    page,
  }) => {
    const title = randomIssueTitle()

    await logInAsNewUser(page)
    await createIncident(page, { title })

    const statusFilter = page.getByRole("combobox").nth(0)
    await statusFilter.selectOption("Closed")
    await expect(page.getByRole("link", { name: title })).not.toBeVisible()

    await statusFilter.selectOption("all")
    await expect(page.getByRole("link", { name: title })).toBeVisible()
  })

  test("Filtering by severity hides incidents with other severities", async ({
    page,
  }) => {
    const title = randomIssueTitle()

    await logInAsNewUser(page)
    await createIncident(page, { title, severity: "Low" })

    const severityFilter = page.getByRole("combobox").nth(1)
    await severityFilter.selectOption("Critical")
    await expect(page.getByRole("link", { name: title })).not.toBeVisible()

    await severityFilter.selectOption("all")
    await expect(page.getByRole("link", { name: title })).toBeVisible()
  })
})

test.describe("Incidents empty state", () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test("Shows empty state message when filters match no incidents", async ({
    page,
  }) => {
    await logInAsNewUser(page)

    await page.goto("/incidents")
    await page.getByPlaceholder("Search incidents...").fill("no-such-incident-zzz")

    await expect(
      page.getByRole("heading", { name: "No incidents found" }),
    ).toBeVisible()
    await expect(
      page.getByText("Incidents will appear here when they are reported."),
    ).toBeVisible()
  })
})
