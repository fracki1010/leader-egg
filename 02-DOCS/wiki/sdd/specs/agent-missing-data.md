---
type: spec
title: Spec — Assistant asks for missing data before preparing
description: The assistant must ask for missing sale, payment and customer data instead of guessing it, and show where each price comes from. Discounts and surcharges stay out.
tags: [sdd, spec, agent, prepare]
topic: sdd
status: approved
date: 2026-11-30
branch: feat/agent-missing-data
---

# Spec — Assistant asks for missing data before preparing

## Problem & why

The assistant prepares sales, payments and customers from a short sentence. Today some missing data is filled in silently: the unit of a sale defaults to maple, and a payment method defaults to cash. The card then shows a total the user did not choose. The rule "ask before preparing" exists only in the system prompt, so the code does not enforce it.

## Cost of not building it

A sale recorded in the wrong unit deducts the wrong stock and changes the amount owed. A payment recorded as cash when it was a transfer breaks the account balance. Both are corrected by hand after the fact.

## The cheapest alternative

Tighten the system prompt only. It already says to ask, and the model still guessed the unit in tests written for this change, so prompt text alone is not enough. Validating in code is cheap: the schema already runs on every prepare call.

## Goals

- A sale without a customer, product, quantity or unit is not prepared; the model receives the question to ask.
- A payment without a method is not prepared.
- The sale card states whether each line uses the list price or a promotion.

## Non-goals / out of scope

- Discounts and surcharges. The order has no field for them and the assistant states that the human adjusts the amount on the card.
- Creating products or loading stock. The assistant has no tool for them.
- Finding products that have no stock record. `list_stock` only lists products with inventory, so those cannot be sold from the assistant yet.
- Changing the default sales channel (`phone`). It is recorded as an assumption below.

## Users & context

The admin who chats with the assistant in the app or over WhatsApp, usually in short messages such as "venta de 1 cajón de castaño".

## What the user can do

Ask the assistant for a sale, a payment or a new customer in one short message. When something is missing, the assistant asks for it and the user answers in the next message.

## What result they get

For a complete request, a confirmation card with the customer, lines (quantity, unit, product, price source), total and the confirm button. For an incomplete request, a question naming the missing item, and no card.

## What it must respect

- Confirmation stays with the human: nothing is stored until the card is confirmed (`whatsapp-agent-turn` spec, prepare then confirm).
- The assistant never changes prices (system prompt, existing rule).
- Only an input the real order service accepts is stored (the guard in `prepareOrderAction`).

## How it proves it

Backend integration tests in `leader-egg-back/src/__tests__/agent.test.ts`, which drive the chat endpoint with a scripted model. Each test checks two things: no pending action row is stored, and the tool result the model receives names the missing item. Run them with `npx vitest run src/__tests__/agent.test.ts` in `leader-egg-back`.

## Behaviour

- `prepare_order`: customer and unit are required. A missing unit fails validation with "Falta la unidad: maple, medio cajón o cajón". A missing or invalid customer fails with "Falta el cliente: ¿para quién es el pedido?" or "No reconozco ese cliente". Each line shows "(precio de lista)" or "(con promoción)".
- `prepare_payment`: method is required. A missing method fails with "Falta el medio de pago: efectivo, transferencia o cheque". The account is still derived from the method.
- Failed validation stores nothing and returns the message as a tool result, so the model asks the user instead of retrying with a guess.

## Acceptance criteria

- AC1: Given a sale line with no unit, when the assistant prepares it, then no pending action is stored and the tool result contains "Falta la unidad".
- AC2: Given a sale with no customer, when the assistant prepares it, then no pending action is stored and the tool result contains "Falta el cliente".
- AC3: Given a payment with no method, when the assistant prepares it, then no pending action is stored and the tool result contains "Falta el medio de pago".
- AC4: Given a complete sale, when the assistant prepares it, then the card says "precio de lista" for a line without a promotion.
- AC5: Given any prepare call that fails validation, when the request is retried by the user, then nothing is stored until all data is present.

## Points to clarify

- **suposición tomada** — the sales channel keeps its default `phone` when the user does not say it. *Base:* most orders come by phone and the channel does not change the stock or the amount. *Riesgo:* a WhatsApp order is recorded as phone.
- **decisión diferida** — discounts and surcharges (option B: a number the user states, shown on the card, confirmed by the human). Out of this cycle on purpose.
- **pregunta abierta** — should products without a stock record appear in `list_stock` so they can be sold? Needs a decision on how the assistant lists them.
- **área no formulable** — creating products and loading stock from the assistant. Not sharp enough to phrase yet.

## Risks and gaps in the harness

- The tests script the model, so they prove the validation and the card, not that a real model asks the right question. A live conversation check is still needed.
