# Checkout plan

Status: approved by the owner on 2026-12-23 with SourcingMachines as the seller. Stage 1 is built and works on the local copy only: its code is on the public site, switched off. Each later stage needs its own go-ahead.

Turn it on with `pnpm payments:pretend on`, restart the app, then open a listing in admin and use its **Selling** tab.

## Goal

A buyer can buy a fixed-price product on the site and pay for it. Every other product keeps "Request a quote". Products that can be bought may later be sent to Google Merchant Center.

## The first decision: who sells?

| | A. SourcingMachines sells | B. The supplier sells |
| --- | --- | --- |
| Buyer pays | SourcingMachines | The supplier, through a marketplace payment service |
| Supplier is paid | By a normal business payment, as your purchase | By the payment service, minus your fee |
| Refunds, disputes, faulty goods | Your business | Mostly the supplier, but the payment service may still hold you liable |
| Suppliers in mainland China | No sign-up at the payment service needed | Each must be accepted by the payment service |
| Work on the site | Less | Much more: supplier onboarding, split payments, payouts |

**Chosen: A, with a few products.** You choose products whose price, stock and shipping cost you have agreed with the supplier. Taking money for suppliers and passing it on, without buying and reselling, can need a payment license. A lawyer or accountant must confirm the model in the country of the business.

## Suppliers in mainland China

- Stripe's standard marketplace payouts cover 35 countries. Mainland China and Hong Kong are not among them. Its Global Payouts list China as a private preview, by wire in USD.
- Airwallex documents payouts to mainland China. Local CNY transfers need declaration and order details. A SWIFT transfer does not, but the supplier's bank may ask the supplier for papers.
- Option A avoids most of this, because paying the supplier is separate from the checkout.

Sources, read 2026-12-23: docs.stripe.com/connect/cross-border-payouts, docs.stripe.com/global-payouts/recipient-requirements, airwallex.com/docs (transfers to countries with regulatory requirements). Ask the provider to confirm before signing up.

## What the first version does

1. An administrator marks a product as "can be bought" and sets the final price, currency, stock, countries, shipping cost and delivery time. A supplier cannot do this alone. An indicative price never becomes a selling price by itself.
2. The product page shows the price, availability, shipping, returns and **Buy now**. A buyer can also be a private person.
3. The buyer enters the address, sees the total and pays on the payment service's own page. Card details never reach this site.
4. The site trusts only the signed message from the payment service, not the buyer's return page. The same message twice makes one order.
5. Order states: waiting for payment, paid, preparing, shipped, delivered, cancelled, refunded. Stock is held while someone pays.
6. Buyers see their orders. Administrators manage orders, tracking and refunds, with a reason in the audit log.

Left out at first: a cart with several products, buyer protection or escrow, automatic supplier payouts, paying an accepted quote. The last one suits large machines and could come next, by bank transfer.

## Needed from the owner before real payments

- A registered business, its country, and an account at the payment service in its name.
- An email service. Order confirmations cannot be sent without it, and sign-up on the live site is closed.
- Final prices, stock and shipping costs from suppliers. Today there is one real product, with an indicative price.
- Terms of sale, returns and refunds, privacy text, VAT or sales tax, import duties, and product safety rules for the countries you sell to, checked by a professional.
- Someone who answers buyers, handles returns and pays refunds.

## Stages

| Stage | Result | Needs |
| --- | --- | --- |
| 1 | Selling fields, orders and admin pages, with a pretend payment. Local only | Done |
| 2 | The payment service's test mode, with test cards. Local only | A free test account and the choice of provider |
| 3 | Order emails, terms, returns and tax settings | Email service and checked texts |
| 4 | Real payments on the live site for a few products | Everything above and a separate go-ahead |
| 5 | Google Merchant Center feed for those products | Stage 4 working. Google decides what it shows |

## Before stage 4

The footer, the About page, the home page and the terms say that the site takes no payments. That is true today. Change them together with the first real payment. The product data for search engines must then also show the price and availability.

## How stage 1 works

- **Two switches.** Buying needs `private.payment_settings` in the database and `PAYMENTS_PRETEND_SECRET` on the server. Both are off on the public site.
- **A pretend payment** sends the same kind of signed message as a real service, through the same check. Stage 2 replaces `src/lib/payments/provider.ts` and the format check in `record_payment`.
- **Stock** goes down when an order is paid. An unpaid order holds its part for 30 minutes.
- **Money that arrives late, twice or in another amount** is never dropped. The order gets a note, and an administrator marks it as solved.
- **Refunds** are for the full amount. The administrator's name and reason are written down before the payment service is asked.
- **Suppliers** are not told about orders. You buy from them separately.
- **Shipping** is one amount per piece for all countries. Buying needs an account.

## Safety rules

- Payment keys stay on the server and out of the repository.
- The server calculates every amount. Prices from the browser are ignored.
- An order keeps a copy of the price, product and address, so later edits do not change it.
- A buyer sees only their own orders. The database enforces it.
- No real payment is made before stage 4.
