import type { SupabaseClient } from "@supabase/supabase-js";
import { ActionForm } from "@/components/forms/action-form";
import {
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/forms/fields";
import { PretendNotice } from "@/components/orders/order-facts";
import { saveOffer } from "@/features/orders/actions";
import { saleCurrencies } from "@/lib/validation/order";
import type { Database } from "@/types/database";

export async function SellingForm({
  supabase,
  listingId,
}: {
  supabase: SupabaseClient<Database>;
  listingId: string;
}) {
  const { data: offer, error } = await supabase
    .from("listing_offers")
    .select("*")
    .eq("listing_id", listingId)
    .maybeSingle();
  if (error) throw error;
  return (
    <div className="grid gap-5">
      <PretendNotice />
      <ActionForm
        // A sale changes the stock, so the form starts again from the new number.
        key={offer?.updated_at}
        action={saveOffer.bind(null, listingId)}
        submitLabel="Save selling details"
      >
        <input type="hidden" name="expected_stock" value={offer?.stock ?? ""} />
        <label className="flex min-h-11 items-center gap-3 font-semibold">
          <input
            type="checkbox"
            name="is_active"
            defaultChecked={offer?.is_active}
            className="size-5"
          />
          Buyers can buy this product
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            name="price"
            label="Price for one"
            inputMode="decimal"
            required
            defaultValue={offer?.price.toFixed(2)}
            hint="The final price, not a guide"
          />
          <SelectField
            name="currency"
            label="Currency"
            required
            defaultValue={offer?.currency ?? "USD"}
          >
            {saleCurrencies.map((currency) => (
              <option key={currency}>{currency}</option>
            ))}
          </SelectField>
          <TextField
            name="shipping_cost"
            label="Shipping for one"
            inputMode="decimal"
            required
            defaultValue={offer?.shipping_cost.toFixed(2)}
            hint="The same for every country below. Enter 0 if it is free"
          />
          <TextField
            name="stock"
            label="Number in stock"
            type="number"
            inputMode="numeric"
            required
            min={0}
            max={100000}
            defaultValue={offer?.stock}
            hint="Goes down by itself when an order is paid. Buyers do not see it"
          />
          <TextAreaField
            name="countries"
            label="Countries you send it to"
            required
            rows={2}
            defaultValue={offer?.countries.join(", ")}
            hint="Two-letter codes, such as DE, FR, US"
            className="sm:col-span-2"
          />
          <TextField
            name="delivery_time"
            label="Delivery time"
            required
            maxLength={200}
            defaultValue={offer?.delivery_time}
            hint="For example: 4 to 6 weeks after payment"
            className="sm:col-span-2"
          />
          <TextAreaField
            name="tax_note"
            label="Taxes and duties"
            required
            rows={2}
            maxLength={500}
            defaultValue={offer?.tax_note}
            hint="What is included and what the buyer may still have to pay"
            className="sm:col-span-2"
          />
          <TextAreaField
            name="returns_policy"
            label="Returns"
            required
            rows={4}
            maxLength={2000}
            defaultValue={offer?.returns_policy}
            className="sm:col-span-2"
          />
          <TextAreaField
            name="reason"
            label="Reason"
            required
            rows={2}
            maxLength={2000}
            hint="For the audit log. For example: price agreed with the supplier"
            className="sm:col-span-2"
          />
        </div>
      </ActionForm>
    </div>
  );
}
