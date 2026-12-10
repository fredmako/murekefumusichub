import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  XCircle,
  Building2,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { checkoutService } from "@/services/api";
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

type PaymentPhase = "idle" | "submitting" | "submitted" | "failed";

export function CheckoutPage({
  cart,
  onClearCart,
  onRemoveFromCart,
}: CheckoutPageProps) {
  const navigate = useNavigate();
  const { appUser, isLoading } = useAuth();
  const [mpesaCode, setMpesaCode] = useState("");
  const [phase, setPhase] = useState<PaymentPhase>("idle");
  const [statusMessage, setStatusMessage] = useState("");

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

  const handlePay = async () => {
    if (!appUser) {
      toast.error("Please sign in to continue");
      persistPostLoginRedirect("/checkout");
      navigate(buildLoginPath({ nextPath: "/checkout", intent: "purchase" }));
      return;
    }

    const normalizedCode = mpesaCode.trim().toUpperCase().replace(/\s+/g, "");
    if (!/^[A-Z0-9]{8,20}$/.test(normalizedCode)) {
      toast.error("Enter a valid M-Pesa transaction code (8–20 letters or numbers).");
      return;
    }

    if (cart.length === 0) {
      toast.error("Your cart is empty");
      return;
    }

    setPhase("submitting");
    setStatusMessage("Submitting your payment for review...");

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

      setPhase("submitted");
      setStatusMessage("Your payment details have been submitted. We’ll review them and update your purchase status.");
      setMpesaCode("");
      onClearCart();
    } catch (err: any) {
      console.error("[checkout] manual payment error:", err);
      setPhase("failed");
      setStatusMessage(err?.message || "Payment submission failed. Please try again.");
    }
  };

  const handleRetry = () => {
    setPhase("idle");
    setStatusMessage("");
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
            Pay by M-Pesa Paybill and submit your transaction code for review.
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
              {phase === "submitting" ? (
                <Loader2 className="mt-0.5 size-5 shrink-0 animate-spin text-blue-600" />
              ) : phase === "submitted" ? (
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" />
              ) : (
                <XCircle className="mt-0.5 size-5 shrink-0 text-rose-600" />
              )}
              <div>
                <p className="font-medium">
                  {phase === "submitting" && "Submitting payment details..."}
                  {phase === "submitted" && "Payment submitted for review"}
                  {phase === "failed" && "Payment failed"}
                </p>
                {statusMessage && (
                  <p className="mt-1 text-sm opacity-80">{statusMessage}</p>
                )}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Phone Input + Pay Button */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="size-5 text-emerald-600" />
              Pay with M-Pesa Paybill
            </CardTitle>
            <CardDescription>
              Send the exact total using the details below, then enter the M-Pesa transaction code.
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
              <Label htmlFor="mpesaCode">M-Pesa Transaction Code</Label>
              <Input
                id="mpesaCode"
                value={mpesaCode}
                onChange={(e) => setMpesaCode(e.target.value.toUpperCase())}
                placeholder="e.g. QWE123ABC"
                disabled={phase === "submitting" || phase === "submitted"}
                autoCapitalize="characters"
                className="text-lg"
              />
              <p className="text-xs text-muted-foreground">
                Use the confirmation code from the M-Pesa message for this payment.
              </p>
            </div>

            {phase === "submitted" ? (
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
                  phase === "submitting" ||
                  phase === "submitted" ||
                  cart.length === 0
                }
                className="w-full"
                size="lg"
              >
                {phase === "submitting" ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Building2 className="mr-2 size-4" />
                    Submit Payment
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
                        disabled={phase === "submitting" || phase === "submitted"}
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
