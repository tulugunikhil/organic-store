import { getApiMessage } from "./checkout";

const loadRazorpay = () => new Promise((resolve) => {
  if (window.Razorpay) return resolve(true);

  let script = document.querySelector('script[data-razorpay-checkout]');
  if (script?.dataset.loaded === "true") return resolve(false);

  if (!script) {
    script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.dataset.razorpayCheckout = "true";
  }

  script.addEventListener("load", () => {
    script.dataset.loaded = "true";
    if (!window.Razorpay) script.remove();
    resolve(Boolean(window.Razorpay));
  }, { once: true });
  script.addEventListener("error", () => {
    script.remove();
    resolve(false);
  }, { once: true });

  if (!script.isConnected) document.body.appendChild(script);
});

export async function openRazorpayCheckout({
  orderId,
  token,
  prefill,
  onVerified,
  onError,
  onFinish,
}) {
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    onFinish?.();
  };

  try {
    const scriptLoaded = await loadRazorpay();
    if (!scriptLoaded || !window.Razorpay) {
      throw new Error("Secure payment checkout could not be loaded. Check your connection and try again.");
    }

    const createResponse = await fetch("/api/payment/create-order", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ orderId }),
    });
    const gatewayOrder = await getApiMessage(createResponse, "Could not start secure checkout.");
    const key = gatewayOrder.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID;
    if (!key || !gatewayOrder.orderId) {
      throw new Error("Razorpay is not configured. Enable the development sandbox or add test credentials.");
    }

    const checkout = new window.Razorpay({
      key,
      amount: gatewayOrder.amount,
      currency: gatewayOrder.currency,
      name: "PureHarvest",
      description: "Fresh goods from your local harvest",
      order_id: gatewayOrder.orderId,
      prefill,
      notes: { pureharvestOrderId: orderId },
      theme: { color: "#2f7b43" },
      handler: async (result) => {
        try {
          const verifyResponse = await fetch("/api/payment/verify", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ orderId, ...result }),
          });
          const verifiedOrder = await getApiMessage(verifyResponse, "Payment verification failed.");
          await onVerified(verifiedOrder);
        } catch (error) {
          onError(error.message || "Payment verification failed. Contact support if your bank shows a debit.");
        } finally {
          finish();
        }
      },
      modal: { ondismiss: finish },
    });
    checkout.on("payment.failed", (event) => {
      onError(event.error?.description || "Payment was not completed. You can try again.");
      finish();
    });
    checkout.open();
  } catch (error) {
    onError(error.message || "Could not start payment.");
    finish();
  }
}
