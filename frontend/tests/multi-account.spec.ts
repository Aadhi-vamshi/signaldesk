import { expect, test } from "@playwright/test"

import { createUser } from "./utils/privateApi"
import { randomEmail, randomPassword } from "./utils/random"
import { logInUser } from "./utils/user"

test.describe("Multi-account switching", () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test("Switching accounts changes the active account", async ({ page }) => {
    const passwordA = randomPassword()
    const passwordB = randomPassword()
    const emailA = randomEmail()
    const emailB = randomEmail()

    await createUser({ email: emailA, password: passwordA })
    await createUser({ email: emailB, password: passwordB })

    await logInUser(page, emailA, passwordA)

    await page.goto("/settings")
    await page.getByRole("tab", { name: "Accounts" }).click()
    await page.getByRole("button", { name: "Add account" }).click()

    const dialog = page.getByRole("dialog")
    await dialog.getByLabel("Email").fill(emailB)
    await dialog.getByPlaceholder("Password").fill(passwordB)
    await dialog.getByRole("button", { name: "Add account" }).click()

    await expect(
      page.getByText("Account added. You can switch to it anytime"),
    ).toBeVisible()
    await expect(dialog).not.toBeVisible()

    const accountARow = page.locator("div.rounded-lg.border").filter({
      hasText: emailA,
    })
    const accountBRow = page.locator("div.rounded-lg.border").filter({
      hasText: emailB,
    })

    await expect(accountARow.getByText("Currently active")).toBeVisible()
    await expect(
      accountBRow.getByRole("button", { name: "Switch to this account" }),
    ).toBeVisible()

    await accountBRow
      .getByRole("button", { name: "Switch to this account" })
      .click()
    await page.waitForURL("/dashboard")
    await expect(
      page.getByText("Here's an overview of your service incidents."),
    ).toBeVisible()

    await page.goto("/settings")
    await page.getByRole("tab", { name: "Accounts" }).click()
    await expect(page.getByTestId("user-menu").getByText(emailB)).toBeVisible()
    await expect(accountBRow.getByText("Currently active")).toBeVisible()

    await accountARow
      .getByRole("button", { name: "Switch to this account" })
      .click()
    await page.waitForURL("/dashboard")

    await page.goto("/settings")
    await page.getByRole("tab", { name: "Accounts" }).click()
    await expect(page.getByTestId("user-menu").getByText(emailA)).toBeVisible()
    await expect(accountARow.getByText("Currently active")).toBeVisible()
  })
})
