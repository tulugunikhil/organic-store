const steps = ["Cart review", "Delivery address", "Payment", "Confirmation"];

export default function CheckoutStepper({ activeStep }) {
  return (
    <ol className="checkout-stepper" aria-label="Checkout progress">
      {steps.map((step, index) => {
        const complete = index < activeStep;
        const active = index === activeStep;
        return (
          <li
            className={`checkout-step${active ? " is-active" : ""}${complete ? " is-complete" : ""}`}
            aria-current={active ? "step" : undefined}
            key={step}
          >
            <span className="checkout-step-number" aria-hidden="true">{complete ? "✓" : index + 1}</span>
            <span>{step}</span>
          </li>
        );
      })}
    </ol>
  );
}
