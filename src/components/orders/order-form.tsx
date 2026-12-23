"use client";

import { useState } from "react";
import { ActionForm } from "@/components/forms/action-form";
import { SelectField, TextField } from "@/components/forms/fields";
import type { ListingOffer } from "@/features/listings/types";
import type { FormAction } from "@/lib/actions/result";
import { formatMoney } from "@/lib/utils/format-listing";
import { MAX_QUANTITY } from "@/lib/validation/order";

// Shows the total while the quantity changes. The server works it out again and refuses
// the order when the buyer saw another amount.
export function OrderForm({
  action,
  offer,
  countries,
  name,
  company,
  requestKey,
}: {
  action: FormAction;
  offer: ListingOffer;
  countries: { code: string; name: string }[];
  name: string;
  company: string;
  requestKey: string;
}) {
  const [quantity, setQuantity] = useState("1");
  // In cents, so 0.1 + 0.2 is 0.3.
  const count = /^\d{1,3}$/.test(quantity) ? Number(quantity) : 0;
  const cents =
    Math.round(offer.price * 100) + Math.round(offer.shipping * 100);
  const total = (cents * count) / 100;
  const money = (value: number) => formatMoney(value, offer.currency);
  return (
    <ActionForm
      action={action}
      submitLabel="Continue to payment"
      pendingLabel="Reserving"
    >
      <input type="hidden" name="request_key" value={requestKey} />
      <input type="hidden" name="expected_total" value={total.toFixed(2)} />
      <input type="hidden" name="expected_currency" value={offer.currency} />
      <TextField
        name="quantity"
        label="Quantity"
        type="number"
        inputMode="numeric"
        required
        min={1}
        max={MAX_QUANTITY}
        step={1}
        value={quantity}
        onChange={(event) => setQuantity(event.target.value)}
        className="max-w-40"
      />
      <fieldset className="grid min-w-0 gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-lg font-bold">Delivery address</legend>
        <TextField
          name="ship_name"
          label="Name"
          required
          maxLength={120}
          autoComplete="shipping name"
          defaultValue={name}
        />
        <TextField
          name="ship_company"
          label="Company"
          maxLength={120}
          autoComplete="shipping organization"
          defaultValue={company}
          hint="Optional"
        />
        <TextField
          name="ship_address"
          label="Street and number"
          required
          maxLength={300}
          autoComplete="shipping street-address"
          className="sm:col-span-2"
        />
        <TextField
          name="ship_postcode"
          label="Postcode"
          maxLength={20}
          autoComplete="shipping postal-code"
          hint="If your country uses one"
        />
        <TextField
          name="ship_city"
          label="City"
          required
          maxLength={120}
          autoComplete="shipping address-level2"
        />
        <TextField
          name="ship_region"
          label="State or region"
          maxLength={120}
          autoComplete="shipping address-level1"
          hint="Optional"
        />
        <SelectField
          name="ship_country"
          label="Country"
          required
          autoComplete="shipping country"
          defaultValue={countries.length === 1 ? countries[0]!.code : ""}
        >
          <option value="">Choose</option>
          {countries.map((country) => (
            <option key={country.code} value={country.code}>
              {country.name}
            </option>
          ))}
        </SelectField>
        <TextField
          name="ship_phone"
          label="Phone number"
          type="tel"
          required
          minLength={5}
          maxLength={40}
          autoComplete="shipping tel"
          hint="For the delivery"
        />
      </fieldset>
      <dl
        aria-live="polite"
        className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 border-y border-line py-4"
      >
        <dt>Price</dt>
        <dd className="text-right">{money(offer.price * count)}</dd>
        <dt>Shipping</dt>
        <dd className="text-right">
          {offer.shipping ? money(offer.shipping * count) : "Free"}
        </dd>
        <dt className="text-lg font-bold">Total</dt>
        <dd className="text-right text-lg font-bold">{money(total)}</dd>
      </dl>
    </ActionForm>
  );
}
