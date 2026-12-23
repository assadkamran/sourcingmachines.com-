import { recordPayment } from "@/lib/payments/provider";

// Messages from the payment service. There is no session: the signature is checked in the
// database, and a repeated message changes nothing.
export async function POST(request: Request) {
  const signature =
    request.headers.get("stripe-signature") ??
    request.headers.get("x-payment-signature");
  const payload = await request.text();
  if (!signature || !payload || payload.length > 100_000)
    return new Response(null, { status: 400 });
  const { data, error } = await recordPayment(payload, signature);
  if (error?.code === "42501") return new Response(null, { status: 403 });
  if (error) {
    // The service tries again after an error.
    console.error("A payment message was not recorded", error.message);
    return new Response(null, { status: 503 });
  }
  return Response.json({ outcome: data });
}
