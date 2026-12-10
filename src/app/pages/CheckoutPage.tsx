import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Smartphone,
  XCircle,
  Store,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { checkoutService, payheroService } from "@/services/api";
import { Button } from "@/app/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/app/components/ui/card";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";
import { Separator } from "@/app/components/ui/separator";
import { CartItem } from "../types";
import { buildLoginPath, persistPostLoginRedirect } from "@/lib/authRedirect";
import { formatKesAmount } from "@/lib/currency";

interface CheckoutPageProps {
  cart: CartItem[];
  onClearCart: () => void;
  onRemoveFromCart: (compositionId: string) => void;
}

type PaymentPhase =
  | "idle"
  | "initiating"
  | "waiting"
  | "checking"
  | "success"
  | "submitted"
  | "failed"

export function CheckoutPage({
  cart,
  onClearCart,
  onRemoveFromCart,
}: CheckoutPageProps) {
  const navigate = useNavigate();
  const { appUser, isLoading } = useAuth();
  const [phone, setPhone] = useState("");
  const [mpesaCode, setMpesaCode] = useState("");
  const [manualBatchId, setManualBatchId] = useState<string | null>(null);
  const [payheroReference, setPayheroReference] = useState<string | null>(null);
  const [pollInterval, setPollInterval] = useState<ReturnType<typeof setInterval> | null>(null);
  const PAYBILL_BUSINESS = "400200";
  const PAYBILL_ACCOUNT = "1227918";
  const [phase, setPhase] = useState<PaymentPhase>("idle");
  const [statusMessage, setStatusMessage] = useState("");

  // Cleanup poll on unmount
  useEffect(() => {
    return () => {
      if (pollInterval) clearInterval(pollInterval);
    };
  }, [pollInterval]);

  const stopPolling = () => {
    if (pollInterval) {
      clearInterval(pollInterval);
      setPollInterval(null);
    }
  };

  const startPolling = useCallback((reference: string) => {
    stopPolling();
    const interval = setInterval(async () => {
      try {
        const status = await payheroService.checkStatus(reference);
        const state = String(status?.status || status?.Status || "").toLowerCase();

        if (state === "success" || state === "completed" || state === "paid") {
          stopPolling();
          setPhase("success");
          setStatusMessage("Payment successful! Your arrangements are now available.");
          onClearCart();
        } else if (state === "failed" || state === "cancelled" || state === "declined") {
          stopPolling();
          setPhase("failed");
          setStatusMessage("Payment failed or was cancelled. Please try again.");
        }
        // else still waiting — keep polling
      } catch {
        // Network error — keep polling, don't break the flow
      }
    }, 5000);
    setPollInterval(interval);
  }, [onClearCart]);

  const totalAmount = useMemo(
    () =>
      cart.reduce(
        (sum, item) => sum + Number(item.composition.price || 0) * item.quantity,
        0,
      ),
    [cart],
  );

  useEffect(() => {
    if (isLoading || appUser) return;
    persistPostLoginRedirect("/checkout");
    navigate(buildLoginPath({ nextPath: "/checkout", intent: "purchase" }), {
      replace: true,
    });
  }, [appUser, isLoading, navigate]);

  const handleManualSubmit = async () => {
    if (!appUser) {
      toast.error("Please sign in to continue");
      persistPostLoginRedirect("/checkout");
      navigate(buildLoginPath({ nextPath: "/checkout", intent: "purchase" }));
      return;
    }

    const normalizedCode = mpesaCode.trim().toUpperCase().replace(/\\s+/g, "");
    if (!/^[A-Z0-9]{8,20}$/.test(normalizedCode)) {
      toast.error("Enter a valid M-Pesa transaction code (8–20 letters or numbers).");
      return;
    }

    if (cart.length === 0) {
      toast.error("Your cart is empty");
      return;
    }

    setPhase("initiating");
    setStatusMessage("Submitting your M-Pesa transaction code for review...");

    try {
      const result = await checkoutService.submitManualPayment({
        mpesaCode: normalizedCode,
        items: cart.map((item) => ({
          composition_id: item.composition.id,
        })),
      });

      if (!result.success) {
        setPhase("failed");
        setStatusMessage("Payment submission failed. Please try again.");
        return;
      }

      const submittedCount = result.submitted?.length || 0;
      if (submittedCount === 0) {
        setPhase("failed");
        setStatusMessage("No new items to submit. They may already be owned or awaiting review.");
        return;
      }

      setManualBatchId(result.checkoutBatchId || null);
      setPhase("submitted");
      setStatusMessage("Your M-Pesa transaction code has been submitted. An administrator must verify the payment before your purchases are unlocked.");
      setMpesaCode("");
      onClearCart();
    } catch (err: any) {
      console.error("[checkout] manual payment error:", err);
      setPhase("failed");
      setStatusMessage(err?.message || "Payment submission failed. Please try again.");
    }
  };

  const handlePay = async () => {
    if (!appUser) {
      toast.error("Please sign in to continue");
      persistPostLoginRedirect("/checkout");
      navigate(buildLoginPath({ nextPath: "/checkout", intent: "purchase" }));
      return;
    }

    const normalizedPhone = phone.replace(/[\s-]/g, "");
    if (!/^0[17]\d{8}$/.test(normalizedPhone)) {
      toast.error("Enter a valid Kenyan phone number (07XX XXX XXX or 01XX XXX XXX)");
      return;
    }

    if (cart.length === 0) {
      toast.error("Your cart is empty");
      return;
    }

    setPhase("initiating");
    setStatusMessage("Initiating payment...");

    try {
      const result = await payheroService.initiatePayment({
        phone: normalizedPhone,
        items: cart.map((item) => ({
          composition_id: item.composition.id,
        })),
      });

      if (!result.success) {
        setPhase("failed");
        setStatusMessage(result?.error || "Payment initiation failed.");
        return;
      }

      const ref = result.payheroReference || result.checkoutBatchId;
      if (ref) {
        setPayheroReference(ref);
      }

      const submittedCount = result.submitted?.length || 0;
      if (submittedCount === 0) {
        setPhase("failed");
        setStatusMessage("No new items to purchase. They may already be owned or pending.");
        return;
      }

      setPhase("waiting");
      setStatusMessage(
        `Check your phone — a payment prompt has been sent to ${result.phone}. Enter your M-Pesa PIN to complete.`
      );

      // Start polling for status
      if (ref) {
        startPolling(ref);
      }
    } catch (err: any) {
      console.error("[checkout] payhero error:", err);
      setPhase("failed");
      setStatusMessage(err?.message || "Payment failed. Please try again.");
    }
  };

  const handleRetry = () => {
    setPhase("idle");
    setStatusMessage("");
    setManualBatchId(null);
    setPayheroReference(null);
    stopPolling();
  };

  if (isLoading) {
    return (
      <div className="p-6">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          <span>Preparing checkout...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#f6fbff] via-white to-[#f5f1ff] p-4 dark:from-[#060f1f] dark:via-[#0a1830] dark:to-[#1b1232] sm:p-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <Button variant="ghost" onClick={() => navigate(-1)}>
          <ArrowLeft className="mr-2 size-4" />
          Back
        </Button>

        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">Checkout</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Choose how to pay for your music, then wait for confirmation.

          </p>
        </div>

        {/* Payment Status Banner */}
        {phase !== "idle" && (
          <Card
            className={
              phase === "submitted"
                ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30"
                : phase === "failed"
                  ? "border-rose-300 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30"
                  : "border-blue-300 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/30"
            }
          >
            <CardContent className="flex items-start gap-3 p-4">
              {phase === "initiating" || phase === "checking" ? (
                <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-blue-600" />
              ) : phase === "waiting" ? (
                <Smartphone className="mt-0.5 size-5 shrink-0 text-blue-600" />
              ) : phase === "success" || phase === "submitted" ? (
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" />
              ) : (
                <XCircle className="mt-0.5 size-5 shrink-0 text-rose-600" />
              )}
              <div>
                <p className="font-medium">
                  {phase === "initiating" && "Initiating payment..."}
                  {phase === "waiting" && "Waiting for payment..."}
                  {phase === "checking" && "Checking payment status..."}
                  {phase === "success" && "Payment successful!"}
                  {phase === "submitted" && "Payment submitted for review"}
                  {phase === "failed" && "Payment failed"}
                </p>
                {statusMessage && (
                  <p className="mt-1 text-sm opacity-80">{statusMessage}</p>
                )}
                {phase === "waiting" && payheroReference && (
                  <p className="mt-1 text-xs opacity-60">
                    Reference: {payheroReference}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Manual M-Pesa Card */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Store className="size-5 text-emerald-600" />
              Pay manually via M-Pesa Pay Bill
            </CardTitle>
            <CardDescription>
              No STK prompt needed. Send the exact total to Pay Bill
              <strong>{PAYBILL_BUSINESS}</strong> with account number
              <strong>{PAYBILL_ACCOUNT}</strong>, then enter the confirmation
              code below. An admin approves the purchase before songs unlock.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 text-sm dark:border-emerald-900/60 dark:bg-emerald-950/20">
              <p className="font-semibold text-emerald-800 dark:text-emerald-200">
                Payment guidelines
              </p>
              <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
                <li>Open M-Pesa on your phone and choose <strong>Pay Bills</strong>.</li>
                <li>Select <strong>Pay Bill</strong> (not Buy Goods and Services).</li>
                <li>Enter business number <strong>{PAYBILL_BUSINESS}</strong>.</li>
                <li>Enter account number <strong>{PAYBILL_ACCOUNT}</strong>.</li>
                <li>Enter the exact total: <strong>{formatKesAmount(totalAmount)}</strong>, then confirm with your PIN.</li>
                <li>Enter the M-Pesa confirmation code below and submit.</li>
              </ol>
              <p className="mt-2 text-xs">
                Status: pending until an admin verifies the payment. Access is
                never granted by the code alone.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="mpesa-code">M-Pesa Confirmation Code</Label>
              <Input
                id="mpesa-code"
                value={mpesaCode}
                onChange={(e) => setMpesaCode(e.target.value)}
                placeholder="e.g. QAB7X2Y1KL"
                disabled={phase === "initiating" || phase === "waiting"}
                className="text-lg uppercase"
              />
            </div>

            <Button
              onClick={handleManualSubmit}
              disabled={
                phase === "initiating" ||
                phase === "waiting" ||
                cart.length === 0 ||
                !mpesaCode.trim()
              }
              className="w-full"
              size="lg"
              variant="outline"
            >
              {phase === "initiating" && !manualBatchId ? (
                <>
                  <Loader2 className="mr-2 size-4 animate-spin" /> Submitting...
                </>
              ) : (
                <>Submit M-Pesa code and wait for approval</>
              )}
            </Button>
            {phase === "submitted" && manualBatchId && (
              <p className="text-center text-xs text-muted-foreground">
                Reference: {manualBatchId}
              </p>
            )}
          </CardContent>
        </Card>

        {/* Phone Input + Pay Button */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Smartphone className="size-5 text-emerald-600" />
              Pay with PayHero (STK push)
            </CardTitle>
            <CardDescription>
              Enter the mobile number you use for M-Pesa and press send. You
              will get an STK push prompt; approve it with your PIN to pay.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-lg border border-border/70 bg-muted/30 p-4">
              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-muted-foreground">Business name</p>
                  <p className="font-semibold">Murekefu Music Hub</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Paybill number</p>
                  <p className="font-semibold">400200</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Account number</p>
                  <p className="font-semibold">1227918</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Amount</p>
                  <p className="font-semibold">{formatKesAmount(totalAmount)}</p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="checkout-phone">M-Pesa Mobile Number</Label>
              <Input
                id="checkout-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0712 345 678"
                inputMode="tel"
                disabled={phase === "initiating" || phase === "waiting"}
                autoComplete="tel-national"
                className="text-lg"
              />
              <p className="text-xs text-muted-foreground">
                Use the number you use for M-Pesa. We send the STK prompt here.
              </p>
            </div>

            {phase === "success" ? (
              <div className="space-y-3">
                <Button
                  className="w-full"
                  onClick={() => navigate("/buyer", { replace: true })}
                >
                  View My Purchases
                </Button>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => navigate("/marketplace")}
                >
                  Browse More
                </Button>
              </div>
            ) : phase === "failed" ? (
              <Button className="w-full" onClick={handleRetry}>
                Try Again
              </Button>
            ) : (
              <Button
                onClick={handlePay}
                disabled={
                  phase === "initiating" ||
                  phase === "waiting" ||
                  cart.length === 0 ||
                  !phone.trim()
                }
                className="w-full"
                size="lg"
              >
                {phase === "initiating" || phase === "waiting" ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    {phase === "initiating" ? "Initiating..." : "Waiting for PIN..."}
                  </>
                ) : (
                  <>
                    <Smartphone className="mr-2 size-4" />
                    Send STK Push
                  </>
                )}
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Order Summary */}
        <Card>
          <CardHeader>
            <CardTitle>Order Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {cart.length === 0 ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">Your cart is empty.</p>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => navigate("/marketplace")}
                >
                  Browse Music Hub
                </Button>
              </div>
            ) : (
              <>
                {cart.map((item) => (
                  <div
                    key={item.composition.id}
                    className="flex items-start justify-between gap-3 border-b pb-2"
                  >
                    <div>
                      <p className="font-medium text-sm">
                        {item.composition.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item.composition.composerName}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold">
                        {formatKesAmount(item.composition.price * item.quantity)}
                      </p>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1 text-xs text-destructive"
                        onClick={() => onRemoveFromCart(item.composition.id)}
                        disabled={
                          phase === "initiating" ||
                          phase === "waiting" ||
                          phase === "submitted"
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                ))}
                <Separator />
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Total</span>
                  <span className="text-lg font-bold">
                    {formatKesAmount(totalAmount)}
                  </span>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default CheckoutPage;
