---
type: spec
title: Spec — Password recovery by email
description: Lets a user who forgot their password request a reset link by email and choose a new password through it.
tags: [sdd, spec, auth, tier-2]
topic: sdd
slug: password-reset-email
timestamp: 2026-12-17T00:00:00Z
branch: feat/password-reset-email
status: approved
---

# Spec — Password recovery by email

> Slug: `password-reset-email` · Status: approved by the owner on 2026-12-17 (revised once, re-approved) · Created: 2026-12-17
> Inherits: [constitution](../constitution.md)

## Problem & why

A user who forgets their password has no way back in. Today the only way to change a password is to be logged in already. Each user depends on an administrator to reset it, or cannot get in at all. Users who are locked out lose time, and administrators spend time on resets they should not need to do.

## Cost of not building it

Every forgotten password becomes a manual reset by an administrator, or a user who stops using the app. The cost grows with the number of users and businesses.

## The cheapest alternative

An administrator resets the password by hand from the users screen. This works for a few users but does not scale, and it means the administrator sees or sets a password the user should choose themselves.

## Goals

- A user who forgot their password can get back into their account without an administrator.
- The user chooses their own new password.
- Someone who does not control the email address cannot reset the password of that account.

## Non-goals / out of scope

- Changing a password while logged in. That flow already exists and is not touched.
- Changing the username or the email address of an account.
- Two-factor authentication or any other new login method.
- Resetting the password of platform operators (the team that runs the platform, not a business). Their access stays as it is.
- Notifying other people in the business about the reset.

## Users & context

- Any business user with an account (admin, operator, driver or any other role), who is locked out and has access to the email address on the account.
- The user is not logged in. They are on the login screen and cannot get in.

## What the user can do

- On the login screen, request a reset by entering the email address on their account.
- Open the link in the email and choose a new password.
- Only the person who controls the email address can complete the reset.
- Anyone can ask for a reset of any address. Only the owner of the mailbox can use the link.

## What result they get

- After requesting a reset, the user sees the same confirmation message whether or not the address has an account.
- The email arrives with a link. Opening it shows a form to set a new password.
- After a successful reset, the user can log in with the new password and the old one no longer works.
- *Reference to approve:* the login screen with the new "forgot password" entry, the confirmation message, the reset form. Screenshots to be approved by the owner before build.

## What it must respect

- Login keeps working for existing users with their current passwords.
- Passwords stay protected at rest. The app never stores or sends a password in plain text.
- The login rate limit that protects the login endpoint keeps protecting it.
- Each business's data stays separate. A reset never exposes data of another business.
- Prior decision: the team phone link and the users screen do not change.

## How it proves it

- Automated checks cover: request for a known and an unknown address (same answer), link works once, expired link is refused, new password works and old one is refused.
- A manual run on the staging environment, with a real email delivered and the full flow completed by hand, before the change ships.
- Evidence kept: the test results and the staging run notes, attached to the pull request.

## Behaviour

- Main path: the user asks for a reset, receives one email with one link, opens the link, sets a new password, and can log in with it.
- Edge cases: the user asks for a reset several times (the earlier links stop working or expire); the link is opened after it expired; the link is opened twice; the new password is too weak. An address belongs to at most one account on the platform, so there is never more than one account to choose from.
- Error paths: an expired or used link shows a clear message and offers to request a new one. The request screen never reveals whether an address has an account. If the email cannot be sent, the user is told to try again later, and nothing is revealed about the account.

## Acceptance criteria

- Given a user with a known address, When they request a reset, Then they receive one email with one link for their account.
- Given an address that has no account, When someone requests a reset, Then they see the same confirmation message as for a known address and no email is sent.
- Given a valid link, When the user sets a new password that meets the rules, Then the password changes and they can log in with it.
- Given a link that was already used or has expired, When it is opened, Then the reset is refused with a clear message and no password changes.
- Given a password was reset, When someone tries to log in with the old password, Then the login is refused.
- Given many reset requests from the same address in a short time, When they continue, Then further requests are refused for a while.

## Points to clarify

- **suposición tomada** — The link is valid for 30 minutes and works once. *Base:* common practice for reset links, short enough to limit misuse. *Riesgo:* if the owner wants longer validity, the duration changes.
- **suposición tomada** — Requests are limited per address with a limit separate from the login limit (for example a handful per hour). *Base:* the login limit counts only failed responses, so a reset request that always answers the same way would never be limited. *Riesgo:* the exact number is a tuning value.
- **pregunta abierta** — Should the user get a confirmation email after the password is changed?
- **pregunta abierta** — Does the reset also apply to the operators of the platform, or only to business users? The non-goals currently exclude them.
- **decisión diferida** — Customising the email's design and wording beyond a plain, correct message.
